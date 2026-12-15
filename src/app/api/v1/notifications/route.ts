import { NextRequest } from "next/server";
import { prisma } from "@/server/db/prisma";
import { assertSameOrigin, requireAuth } from "@/server/security/session";
import { fail, handleApiError, ok } from "@/server/security/api-helpers";

export async function GET() {
  try {
    const user = await requireAuth();
    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        take: 40,
      }),
      prisma.notification.count({
        where: { userId: user.id, isRead: false },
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
        where: { userId: user.id, isRead: false },
        data: { isRead: true, readAt: new Date() },
      });
    } else if (typeof body.id === "string") {
      await prisma.notification.updateMany({
        where: { id: body.id, userId: user.id },
        data: { isRead: true, readAt: new Date() },
      });
    }

    const unreadCount = await prisma.notification.count({
      where: { userId: user.id, isRead: false },
    });
    return ok({ unreadCount });
  } catch (err) {
    return handleApiError(err);
  }
}
