import { NextRequest } from "next/server";
import { prisma } from "@/server/db/prisma";
import { moderationReportSchema } from "@/lib/validators/complaint";
import { checkRateLimit } from "@/server/security/rate-limit";
import { assertSameOrigin, requireAuth } from "@/server/security/session";
import { fail, handleApiError, ok } from "@/server/security/api-helpers";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!assertSameOrigin(req)) return fail("Invalid request origin.", 403);
    const user = await requireAuth();
    const { id } = await context.params;

    const rl = await checkRateLimit(`report:${user.id}`, 10, 15 * 60 * 1000);
    if (!rl.allowed) return fail("Too many reports submitted.", 429);

    const parsed = moderationReportSchema.parse(await req.json());

    const report = await prisma.moderationReport.create({
      data: {
        reporterId: user.id,
        complaintId: parsed.commentId ? null : id,
        commentId: parsed.commentId ?? null,
        reason: parsed.reason,
        details: parsed.details ?? null,
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: user.id,
        actorRole: user.role,
        action: "MODERATION_REPORT_CREATED",
        entityType: parsed.commentId ? "Comment" : "Complaint",
        entityId: parsed.commentId ?? id,
        metadata: { reason: parsed.reason },
      },
    });

    return ok({ report }, undefined, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
