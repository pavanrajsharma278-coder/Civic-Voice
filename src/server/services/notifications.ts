import { prisma } from "@/server/db/prisma";
import { sendTransactionalEmail, sendTransactionalSms } from "@/server/providers/otp-provider";

function escapeHtml(str: string): string {
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export async function notifyUser(params: {
  userId: string;
  complaintId?: string;
  type: "STATUS_UPDATE" | "COMMENT" | "OVERDUE" | "ASSIGNMENT" | "CVI_ESCALATION" | "SYSTEM";
  title: string;
  body: string;
}) {
  const user = await prisma.user.findUnique({
    where: { id: params.userId },
    include: { notificationPreference: true },
  });
  if (!user || !user.isActive) return;

  const pref = user.notificationPreference;
  const allowInApp = pref ? pref.inAppEnabled : true;
  if (
    pref &&
    ((params.type === "STATUS_UPDATE" && !pref.statusUpdates) ||
      (params.type === "COMMENT" && !pref.commentAlerts) ||
      (params.type === "OVERDUE" && !pref.overdueAlerts))
  ) {
    return;
  }

  if (allowInApp) {
    await prisma.notification.create({
      data: {
        userId: params.userId,
        complaintId: params.complaintId ?? null,
        type: params.type,
        channel: "IN_APP",
        deliveryStatus: "SENT",
        title: params.title,
        body: params.body,
      },
    });
  }

  if (pref?.emailEnabled && user.email) {
    const emailRes = await sendTransactionalEmail({
      to: user.email,
      subject: `[Civic Voice] ${params.title}`,
      html: `
        <div style="font-family:Inter,Arial,sans-serif;padding:20px;background:#0f172a;color:#f8fafc;border-radius:12px;">
          <h3 style="margin:0 0 8px;color:#60a5fa;">${escapeHtml(params.title)}</h3>
          <p style="margin:0;color:#e2e8f0;line-height:1.5;">${escapeHtml(params.body)}</p>
        </div>
      `,
    });
    if (emailRes.provider !== "UNCONFIGURED") {
      await prisma.notification.create({
        data: {
          userId: params.userId,
          complaintId: params.complaintId ?? null,
          type: params.type,
          channel: "EMAIL",
          deliveryStatus: emailRes.sent ? "SENT" : "FAILED",
          providerMessageId: emailRes.messageId ?? null,
          errorMessage: emailRes.error?.slice(0, 400) ?? null,
          title: params.title,
          body: params.body,
          isRead: true,
        },
      });
    }
  }

  if (pref?.smsEnabled && user.phone) {
    const smsRes = await sendTransactionalSms({
      to: user.phone,
      body: `Civic Voice: ${params.title} — ${params.body}`,
    });
    if (smsRes.provider !== "UNCONFIGURED") {
      await prisma.notification.create({
        data: {
          userId: params.userId,
          complaintId: params.complaintId ?? null,
          type: params.type,
          channel: "SMS",
          deliveryStatus: smsRes.sent ? "SENT" : "FAILED",
          providerMessageId: smsRes.messageId ?? null,
          errorMessage: smsRes.error?.slice(0, 400) ?? null,
          title: params.title,
          body: params.body,
          isRead: true,
        },
      });
    }
  }
}

export async function notifyDepartmentOfficers(params: {
  departmentId: string;
  wardId?: string | null;
  complaintId: string;
  title: string;
  body: string;
  type?: "STATUS_UPDATE" | "OVERDUE" | "ASSIGNMENT" | "SYSTEM";
}) {
  const officers = await prisma.officerProfile.findMany({
    where: {
      departmentId: params.departmentId,
      OR: params.wardId ? [{ wardId: params.wardId }, { wardId: null }] : undefined,
      user: { isActive: true },
    },
    select: { userId: true },
    take: 10,
  });

  for (const off of officers) {
    await notifyUser({
      userId: off.userId,
      complaintId: params.complaintId,
      type: params.type ?? "ASSIGNMENT",
      title: params.title,
      body: params.body,
    });
  }
}
