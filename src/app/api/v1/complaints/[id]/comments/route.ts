import { NextRequest } from "next/server";
import { prisma } from "@/server/db/prisma";
import { commentCreateSchema } from "@/lib/validators/complaint";
import { checkRateLimit } from "@/server/security/rate-limit";
import { assertSameOrigin, requireAuth } from "@/server/security/session";
import { notifyUser } from "@/server/services/notifications";
import { fail, handleApiError, ok } from "@/server/security/api-helpers";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const comments = await prisma.comment.findMany({
      where: { complaintId: id, isHidden: false, parentId: null },
      orderBy: { createdAt: "desc" },
      include: {
        author: { select: { id: true, displayName: true, role: true } },
        replies: {
          where: { isHidden: false },
          orderBy: { createdAt: "asc" },
          include: { author: { select: { id: true, displayName: true, role: true } } },
        },
      },
    });
    return ok({ comments });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!assertSameOrigin(req)) return fail("Invalid request origin.", 403);
    const user = await requireAuth();
    const { id } = await context.params;

    const rl = await checkRateLimit(`comment:${user.id}`, 20, 10 * 60 * 1000);
    if (!rl.allowed) return fail("Comment rate limit exceeded.", 429);

    const parsed = commentCreateSchema.parse(await req.json());
    const complaint = await prisma.complaint.findUnique({ where: { id } });
    if (!complaint || complaint.isHidden) return fail("Complaint not found.", 404);

    if (parsed.parentId) {
      const parent = await prisma.comment.findFirst({
        where: { id: parsed.parentId, complaintId: id },
      });
      if (!parent) return fail("Parent comment not found.", 404);
    }

    const comment = await prisma.$transaction(async (tx) => {
      const c = await tx.comment.create({
        data: {
          complaintId: id,
          authorId: user.id,
          parentId: parsed.parentId ?? null,
          body: parsed.body,
        },
        include: {
          author: { select: { id: true, displayName: true, role: true } },
        },
      });

      await tx.complaint.update({
        where: { id },
        data: { commentCount: { increment: 1 } },
      });

      return c;
    });

    if (complaint.reporterId !== user.id) {
      await notifyUser({
        userId: complaint.reporterId,
        complaintId: complaint.id,
        type: "COMMENT",
        title: `New comment on ${complaint.complaintCode}`,
        body: `${user.displayName} commented: "${parsed.body.slice(0, 90)}"`,
      });
    }

    return ok({ comment }, undefined, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
