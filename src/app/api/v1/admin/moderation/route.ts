import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/server/db/prisma";
import { assertSameOrigin, requireRole } from "@/server/security/session";
import { fail, handleApiError, ok } from "@/server/security/api-helpers";

const moderationActionSchema = z.object({
  reportId: z.string().min(1),
  action: z.enum(["HIDE_TARGET", "DISMISS"]),
});

export async function PATCH(req: NextRequest) {
  try {
    if (!assertSameOrigin(req)) return fail("Invalid request origin.", 403);
    const admin = await requireRole(["PLATFORM_ADMIN", "DEPARTMENT_ADMIN"]);
    const parsed = moderationActionSchema.parse(await req.json());

    const report = await prisma.moderationReport.findUnique({
      where: { id: parsed.reportId },
    });
    if (!report) return fail("Moderation report not found.", 404);

    await prisma.$transaction(async (tx) => {
      await tx.moderationReport.update({
        where: { id: report.id },
        data: {
          status: parsed.action === "HIDE_TARGET" ? "REVIEWED_HIDDEN" : "REVIEWED_DISMISSED",
          reviewedById: admin.id,
          reviewedAt: new Date(),
        },
      });

      if (parsed.action === "HIDE_TARGET") {
        if (report.commentId) {
          await tx.comment.update({
            where: { id: report.commentId },
            data: { isHidden: true },
          });
        } else if (report.complaintId) {
          await tx.complaint.update({
            where: { id: report.complaintId },
            data: { isHidden: true },
          });
        }
      }

      await tx.auditLog.create({
        data: {
          actorId: admin.id,
          actorRole: admin.role,
          action: `MODERATION_${parsed.action}`,
          entityType: "ModerationReport",
          entityId: report.id,
        },
      });
    });

    return ok({ updated: true });
  } catch (err) {
    return handleApiError(err);
  }
}
