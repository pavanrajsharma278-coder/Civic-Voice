import { prisma } from "@/server/db/prisma";
import { sendTransactionalEmail } from "@/server/providers/otp-provider";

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
  if (!user) return;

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
        title: params.title,
        body: params.body,
      },
    });
  }

  if (pref?.emailEnabled && user.email) {
    await sendTransactionalEmail({
      to: user.email,
      subject: `[Civic Voice] ${params.title}`,
      html: `<p>${params.body}</p>`,
    });
  }
}
