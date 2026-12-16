import type { DispatchChannel, DispatchStatus } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { getEnv } from "@/lib/env";
import { getOfficialChannelForDepartment } from "@/lib/bengaluru-channels";
import { signWebhookPayload } from "@/server/security/crypto";
import { sendTransactionalEmail } from "@/server/providers/otp-provider";
import { notifyDepartmentOfficers, notifyUser } from "@/server/services/notifications";
import type { AuthenticatedUser } from "@/server/security/session";

function buildPreparedGovernmentPacket(params: {
  complaintId: string;
  complaintCode: string;
  title: string;
  description: string;
  categoryName: string;
  areaName: string;
  landmark: string | null;
  wardNumber: number | null;
  wardName: string | null;
  latitude: number;
  longitude: number;
  departmentCode: string;
  departmentName: string;
  createdAt: Date;
}) {
  const env = getEnv();
  const channel = getOfficialChannelForDepartment(params.departmentCode);
  const trackingUrl = `${env.appUrl.replace(/\/$/, "")}/complaints/${params.complaintId}`;

  return [
    `=== CIVIC VOICE OFFICIAL GRIEVANCE PACKET ===`,
    `Tracking ID: ${params.complaintCode}`,
    `Target Agency: ${channel.agencyName} (${params.departmentName})`,
    `Recommended Portal: ${channel.portalName} (${channel.portalUrl})`,
    `Helpline: ${channel.helpline}`,
    `Category: ${params.categoryName}`,
    `Ward / Area: ${params.wardName ? `Ward ${params.wardNumber} (${params.wardName})` : "Bengaluru"} — ${params.areaName}`,
    `Landmark: ${params.landmark ?? "Not specified"}`,
    `GPS Coordinates: ${params.latitude.toFixed(6)}, ${params.longitude.toFixed(6)}`,
    `Submitted At (UTC): ${params.createdAt.toISOString()}`,
    `Summary: ${params.title}`,
    `Details: ${params.description}`,
    `Public Audit Link: ${trackingUrl}`,
    `Escalation Channel: ${channel.escalationPortal} (Helpline: ${channel.escalationHelpline})`,
  ].join("\n");
}

export async function routeAndEnqueueComplaint(complaintId: string) {
  const complaint = await prisma.complaint.findUnique({
    where: { id: complaintId },
    include: {
      category: true,
      ward: true,
    },
  });
  if (!complaint) throw new Error("Complaint not found for routing.");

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
  const forwardingMethod =
    channel === "WEBHOOK" && department.webhookUrl
      ? "WEBHOOK"
      : channel === "EMAIL" && department.officialEmail
      ? "EMAIL"
      : "MANUAL_PORTAL";

  const preparedPayloadText = buildPreparedGovernmentPacket({
    complaintId: complaint.id,
    complaintCode: complaint.complaintCode,
    title: complaint.title,
    description: complaint.description,
    categoryName: complaint.category.name,
    areaName: complaint.areaName,
    landmark: complaint.landmark,
    wardNumber: complaint.ward?.wardNumber ?? null,
    wardName: complaint.ward?.name ?? null,
    latitude: complaint.latitude,
    longitude: complaint.longitude,
    departmentCode: department.code,
    departmentName: department.name,
    createdAt: complaint.createdAt,
  });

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
        note: `Routed internally to ${department.name} (${department.code}). Official government forwarding packet prepared; awaiting external delivery confirmation.`,
        isSystemGenerated: true,
      },
    });

    const dispatch = await tx.dispatchRecord.create({
      data: {
        complaintId: complaint.id,
        departmentId: department.id,
        channel,
        forwardingMethod,
        status: "PENDING",
        nextRetryAt: new Date(),
        preparedPayloadText,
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

  await notifyDepartmentOfficers({
    departmentId: department.id,
    wardId: complaint.wardId,
    complaintId: complaint.id,
    type: "ASSIGNMENT",
    title: `New Grievance Routed (${complaint.complaintCode})`,
    body: `${complaint.category.name} in ${complaint.areaName}: ${complaint.title}`,
  });

  // Attempt immediate external delivery only if an authorized webhook or email channel is configured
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
  let newStatus: DispatchStatus = "PENDING";
  let providerResponse = "";
  let externalReferenceId: string | null = record.externalReferenceId;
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
        providerResponse = `Authorized webhook accepted (${res.status})`;
        externalReferenceId = `WH-${Date.now()}`;
      } else {
        throw new Error(`Webhook returned HTTP ${res.status}`);
      }
    } else if (record.channel === "EMAIL" && record.department.officialEmail) {
      const emailRes = await sendTransactionalEmail({
        to: record.department.officialEmail,
        subject: `[Civic Voice Dispatch] ${record.complaint.complaintCode} — ${record.complaint.title}`,
        html: `<pre style="font-family:monospace;white-space:pre-wrap;">${
          record.preparedPayloadText ?? JSON.stringify(record.payloadSnapshot, null, 2)
        }</pre>`,
      });
      if (emailRes.sent) {
        newStatus = "DELIVERY_CONFIRMED";
        deliveredAt = new Date();
        providerResponse = `Official email accepted by ${emailRes.provider}`;
        externalReferenceId = emailRes.messageId ?? `EMAIL-${Date.now()}`;
      } else {
        newStatus = "PENDING";
        providerResponse =
          "Email provider not configured; packet ready in Admin Dispatch Outbox for manual portal forwarding.";
      }
    } else {
      const channelInfo = getOfficialChannelForDepartment(record.department.code);
      newStatus = "PENDING";
      deliveredAt = null;
      providerResponse = `No authorized automated API configured for ${record.department.code}. Packet ready for manual forwarding to ${channelInfo.portalName}.`;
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
          note: `${providerResponse}${externalReferenceId ? ` (Ref: ${externalReferenceId})` : ""}`,
          isSystemGenerated: true,
        },
      }),
    ]);

    await notifyUser({
      userId: record.complaint.reporterId,
      complaintId: record.complaint.id,
      type: "STATUS_UPDATE",
      title: `Forwarded to ${record.department.name} (${record.complaint.complaintCode})`,
      body: `Delivery confirmed (${externalReferenceId ?? "Logged"}).`,
    });
  }

  return updated;
}

export async function recordManualGovernmentForwarding(params: {
  dispatchId: string;
  actor: AuthenticatedUser;
  targetPortal: string;
  externalReferenceId: string;
  note?: string;
  ipHash?: string | null;
}) {
  const record = await prisma.dispatchRecord.findUnique({
    where: { id: params.dispatchId },
    include: { complaint: true, department: true },
  });
  if (!record) throw new Error("Dispatch record not found.");

  const now = new Date();
  const summary = `Manually forwarded to ${params.targetPortal} (Govt Ref: ${params.externalReferenceId})${
    params.note ? ` — ${params.note}` : ""
  }`;

  const updated = await prisma.$transaction(async (tx) => {
    const disp = await tx.dispatchRecord.update({
      where: { id: record.id },
      data: {
        forwardingMethod: "MANUAL_PORTAL",
        status: record.status === "ACKNOWLEDGED" ? "ACKNOWLEDGED" : "DELIVERY_CONFIRMED",
        externalReferenceId: params.externalReferenceId,
        manualSubmittedById: params.actor.id,
        manualSubmittedAt: now,
        deliveredAt: record.deliveredAt ?? now,
        providerResponse: summary,
        lastError: null,
        nextRetryAt: null,
      },
    });

    if (record.complaint.status === "ROUTING_INITIATED") {
      await tx.complaint.update({
        where: { id: record.complaint.id },
        data: { status: "DEPARTMENT_DELIVERY_CONFIRMED" },
      });
      await tx.complaintStatusHistory.create({
        data: {
          complaintId: record.complaint.id,
          fromStatus: "ROUTING_INITIATED",
          toStatus: "DEPARTMENT_DELIVERY_CONFIRMED",
          changedById: params.actor.id,
          actorRole: params.actor.role,
          note: summary,
          isSystemGenerated: false,
        },
      });
    }

    await tx.auditLog.create({
      data: {
        actorId: params.actor.id,
        actorRole: params.actor.role,
        action: "MANUAL_GOVT_FORWARDING_RECORDED",
        entityType: "DispatchRecord",
        entityId: record.id,
        metadata: {
          targetPortal: params.targetPortal,
          externalReferenceId: params.externalReferenceId,
        },
        ipHash: params.ipHash ?? null,
      },
    });

    return disp;
  });

  await notifyUser({
    userId: record.complaint.reporterId,
    complaintId: record.complaint.id,
    type: "STATUS_UPDATE",
    title: `Forwarded to ${params.targetPortal} (${record.complaint.complaintCode})`,
    body: `Official docket/reference recorded: ${params.externalReferenceId}.`,
  });

  return updated;
}

export async function recordGovernmentAcknowledgement(params: {
  dispatchId: string;
  actor: AuthenticatedUser;
  acknowledgementNote: string;
  externalReferenceId?: string;
  ipHash?: string | null;
}) {
  const record = await prisma.dispatchRecord.findUnique({
    where: { id: params.dispatchId },
    include: { complaint: true, department: true },
  });
  if (!record) throw new Error("Dispatch record not found.");

  const now = new Date();
  const ref = params.externalReferenceId?.trim() || record.externalReferenceId;

  const updated = await prisma.$transaction(async (tx) => {
    const disp = await tx.dispatchRecord.update({
      where: { id: record.id },
      data: {
        status: "ACKNOWLEDGED",
        acknowledgedAt: now,
        acknowledgementNote: params.acknowledgementNote,
        ...(ref ? { externalReferenceId: ref } : {}),
        deliveredAt: record.deliveredAt ?? now,
      },
    });

    if (
      record.complaint.status === "ROUTING_INITIATED" ||
      record.complaint.status === "DEPARTMENT_DELIVERY_CONFIRMED"
    ) {
      await tx.complaint.update({
        where: { id: record.complaint.id },
        data: {
          status: "DEPARTMENT_ACKNOWLEDGED",
          acknowledgedAt: now,
        },
      });
      await tx.complaintStatusHistory.create({
        data: {
          complaintId: record.complaint.id,
          fromStatus: record.complaint.status,
          toStatus: "DEPARTMENT_ACKNOWLEDGED",
          changedById: params.actor.id,
          actorRole: params.actor.role,
          note: `Department acknowledgement recorded${ref ? ` (Ref: ${ref})` : ""}: ${params.acknowledgementNote}`,
          isSystemGenerated: false,
        },
      });
    }

    await tx.auditLog.create({
      data: {
        actorId: params.actor.id,
        actorRole: params.actor.role,
        action: "GOVT_ACKNOWLEDGEMENT_RECORDED",
        entityType: "DispatchRecord",
        entityId: record.id,
        metadata: {
          externalReferenceId: ref ?? null,
          acknowledgementNote: params.acknowledgementNote,
        },
        ipHash: params.ipHash ?? null,
      },
    });

    return disp;
  });

  await notifyUser({
    userId: record.complaint.reporterId,
    complaintId: record.complaint.id,
    type: "STATUS_UPDATE",
    title: `Department Acknowledged (${record.complaint.complaintCode})`,
    body: `${record.department.name} acknowledged your grievance${ref ? ` (Ref: ${ref})` : ""}: ${params.acknowledgementNote}`,
  });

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
