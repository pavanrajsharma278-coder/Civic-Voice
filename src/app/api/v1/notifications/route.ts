import { NextRequest } from "next/server";
import { prisma } from "@/server/db/prisma";
import { assertSameOrigin, requireAuth } from "@/server/security/session";
import { fail, handleApiError, ok } from "@/server/security/api-helpers";

export async function GET() {
  try {
    const user = await requireAuth();
    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId: user.id, channel: "IN_APP" },
        orderBy: { createdAt: "desc" },
        take: 40,
      }),
      prisma.notification.count({
        where: { userId: user.id, channel: "IN_APP", isRead: false },
      }),
    ]);
    return ok({ notifications, unreadCount });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    if (!assertSameOrigin(req)) return fail("Invalid request origin.", 403);
    const user = await requireAuth();
    const body = await req.json();

    if (body.markAll) {
      await prisma.notification.updateMany({
        where: { userId: user.id, channel: "IN_APP", isRead: false },
        data: { isRead: true, readAt: new Date() },
      });
    } else if (typeof body.id === "string") {
      await prisma.notification.updateMany({
        where: { id: body.id, userId: user.id, channel: "IN_APP" },
        data: { isRead: true, readAt: new Date() },
      });
    }

    const unreadCount = await prisma.notification.count({
      where: { userId: user.id, channel: "IN_APP", isRead: false },
    });
    return ok({ unreadCount });
  } catch (err) {
    return handleApiError(err);
  }
}
