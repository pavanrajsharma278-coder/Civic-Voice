import type { DispatchChannel, DispatchStatus } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { getEnv } from "@/lib/env";
import { signWebhookPayload } from "@/server/security/crypto";
import { sendTransactionalEmail } from "@/server/providers/otp-provider";

export async function routeAndEnqueueComplaint(complaintId: string) {
  const complaint = await prisma.complaint.findUnique({
    where: { id: complaintId },
    include: {
      category: true,
      ward: true,
    },
  });
  if (!complaint) throw new Error("Complaint not found for routing.");

  // 1. Check specific ward + category rule first, then city + category rule
  const rule =
    (complaint.wardId
      ? await prisma.routingRule.findFirst({
          where: {
            cityId: complaint.cityId,
            categoryId: complaint.categoryId,
            wardId: complaint.wardId,
            isActive: true,
          },
          orderBy: { priority: "asc" },
          include: { department: true },
        })
      : null) ??
    (await prisma.routingRule.findFirst({
      where: {
        cityId: complaint.cityId,
        categoryId: complaint.categoryId,
        wardId: null,
        isActive: true,
      },
      orderBy: { priority: "asc" },
      include: { department: true },
    }));

  const department =
    rule?.department ??
    (await prisma.department.findFirst({
      where: {
        cityId: complaint.cityId,
        code: complaint.category.defaultDepartmentCode,
      },
    }));

  if (!department) {
    return null;
  }

  const channel: DispatchChannel = rule?.autoDispatchChannel ?? "INTERNAL_QUEUE";

  const updated = await prisma.$transaction(async (tx) => {
    const c = await tx.complaint.update({
      where: { id: complaint.id },
      data: {
        departmentId: department.id,
        status: "ROUTING_INITIATED",
      },
    });

    await tx.complaintStatusHistory.create({
      data: {
        complaintId: complaint.id,
        fromStatus: complaint.status,
        toStatus: "ROUTING_INITIATED",
        note: `Routed internally to ${department.name} (${department.code}). Pending external dispatch confirmation.`,
        isSystemGenerated: true,
      },
    });

    const dispatch = await tx.dispatchRecord.create({
      data: {
        complaintId: complaint.id,
        departmentId: department.id,
        channel,
        status: "PENDING",
        nextRetryAt: new Date(),
        payloadSnapshot: {
          complaintCode: complaint.complaintCode,
          title: complaint.title,
          category: complaint.category.name,
          areaName: complaint.areaName,
          wardNumber: complaint.ward?.wardNumber ?? null,
          latitude: complaint.latitude,
          longitude: complaint.longitude,
          submittedAt: complaint.createdAt.toISOString(),
        },
      },
    });

    return { complaint: c, dispatch, department };
  });

  // Attempt immediate delivery without falsely claiming success if channel is unconfigured
  await processDispatchRecord(updated.dispatch.id);
  return updated;
}

export async function processDispatchRecord(dispatchId: string) {
  const record = await prisma.dispatchRecord.findUnique({
    where: { id: dispatchId },
    include: {
      department: true,
      complaint: true,
    },
  });
  if (!record || record.status === "ACKNOWLEDGED" || record.status === "DELIVERY_CONFIRMED") {
    return record;
  }

  const env = getEnv();
  const attempt = record.attemptCount + 1;
  let newStatus: DispatchStatus = "SENT";
  let providerResponse = "";
  let externalReferenceId: string | null = null;
  let lastError: string | null = null;
  let deliveredAt: Date | null = null;

  try {
    if (record.channel === "WEBHOOK" && record.department.webhookUrl) {
      const payloadStr = JSON.stringify(record.payloadSnapshot);
      const signature = record.department.webhookSecretHash
        ? signWebhookPayload(payloadStr, record.department.webhookSecretHash)
        : "unsigned";
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), env.defaultWebhookTimeoutMs);
      const res = await fetch(record.department.webhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CivicVoice-Signature": signature,
        },
        body: payloadStr,
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (res.ok) {
        newStatus = "DELIVERY_CONFIRMED";
        deliveredAt = new Date();
        providerResponse = `Webhook accepted (${res.status})`;
        externalReferenceId = `WH-${Date.now()}`;
      } else {
        throw new Error(`Webhook returned HTTP ${res.status}`);
      }
    } else if (record.channel === "EMAIL" && record.department.officialEmail) {
      const emailRes = await sendTransactionalEmail({
        to: record.department.officialEmail,
        subject: `[Civic Voice Dispatch] ${record.complaint.complaintCode} — ${record.complaint.title}`,
        html: `<p>New civic grievance routed to ${record.department.name}. Code: <strong>${record.complaint.complaintCode}</strong>.</p>`,
      });
      if (emailRes.sent) {
        newStatus = "DELIVERY_CONFIRMED";
        deliveredAt = new Date();
        providerResponse = `Email accepted by ${emailRes.provider}`;
      } else {
        // Honest fallback: queued internally for department portal / export batch
        newStatus = "PENDING";
        providerResponse = "External email provider not configured; held in department portal queue.";
      }
    } else {
      // INTERNAL_QUEUE or DEV_SANDBOX or EXPORT_BATCH: honest internal queue state
      newStatus = record.channel === "DEV_SANDBOX" ? "DELIVERY_CONFIRMED" : "PENDING";
      deliveredAt = record.channel === "DEV_SANDBOX" ? new Date() : null;
      providerResponse =
        record.channel === "DEV_SANDBOX"
          ? "Local Sandbox Dispatch logged (non-production simulation)."
          : "Queued internally in department portal & export batch; awaiting external integration or officer login.";
    }
  } catch (err) {
    newStatus = "FAILED";
    lastError = err instanceof Error ? err.message : "Dispatch failed";
  }

  const backoffMinutes = Math.min(240, Math.pow(2, attempt) * 2);
  const nextRetryAt =
    newStatus === "FAILED" && attempt < record.maxAttempts
      ? new Date(Date.now() + backoffMinutes * 60 * 1000)
      : null;

  const updated = await prisma.dispatchRecord.update({
    where: { id: record.id },
    data: {
      attemptCount: attempt,
      status: newStatus,
      providerResponse,
      externalReferenceId,
      deliveredAt,
      lastError,
      nextRetryAt,
    },
  });

  // Only advance complaint to DEPARTMENT_DELIVERY_CONFIRMED if external delivery was genuinely confirmed
  if (
    newStatus === "DELIVERY_CONFIRMED" &&
    record.complaint.status === "ROUTING_INITIATED"
  ) {
    await prisma.$transaction([
      prisma.complaint.update({
        where: { id: record.complaint.id },
        data: { status: "DEPARTMENT_DELIVERY_CONFIRMED" },
      }),
      prisma.complaintStatusHistory.create({
        data: {
          complaintId: record.complaint.id,
          fromStatus: "ROUTING_INITIATED",
          toStatus: "DEPARTMENT_DELIVERY_CONFIRMED",
          note: providerResponse,
          isSystemGenerated: true,
        },
      }),
    ]);
  }

  return updated;
}

export async function processDueDispatches() {
  const due = await prisma.dispatchRecord.findMany({
    where: {
      status: "FAILED",
      nextRetryAt: { lte: new Date() },
    },
    take: 25,
  });

  const results = [];
  for (const rec of due) {
    results.push(await processDispatchRecord(rec.id));
  }
  return results;
}
