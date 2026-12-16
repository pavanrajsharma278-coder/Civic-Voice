import { NextRequest } from "next/server";
import { prisma } from "@/server/db/prisma";
import { checkRateLimit } from "@/server/security/rate-limit";
import { assertSameOrigin, requireAuth } from "@/server/security/session";
import { recomputeAndPersistCvi } from "@/server/services/cvi";
import { fail, handleApiError, ok } from "@/server/security/api-helpers";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!assertSameOrigin(req)) return fail("Invalid request origin.", 403);
    const user = await requireAuth();
    const { id } = await context.params;

    const rl = await checkRateLimit(`support:${user.id}`, 40, 5 * 60 * 1000);
    if (!rl.allowed) return fail("Too many support toggles. Please slow down.", 429);

    const complaint = await prisma.complaint.findUnique({ where: { id } });
    if (!complaint || complaint.isHidden) return fail("Complaint not found.", 404);

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.complaintSupport.findUnique({
        where: { complaintId_userId: { complaintId: id, userId: user.id } },
      });

      if (existing) {
        await tx.complaintSupport.delete({ where: { id: existing.id } });
        const updated = await tx.complaint.update({
          where: { id },
          data: { supportCount: { decrement: 1 } },
          select: { id: true, supportCount: true },
        });
        return { supported: false, supportCount: Math.max(0, updated.supportCount) };
      } else {
        await tx.complaintSupport.create({
          data: { complaintId: id, userId: user.id },
        });
        const updated = await tx.complaint.update({
          where: { id },
          data: { supportCount: { increment: 1 } },
          select: { id: true, supportCount: true },
        });
        return { supported: true, supportCount: updated.supportCount };
      }
    });

    const cvi = await recomputeAndPersistCvi(id);

    return ok({
      ...result,
      voiceIndexScore: cvi?.score ?? complaint.voiceIndexScore,
      escalationLevel: cvi?.escalationLevel ?? complaint.escalationLevel,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
