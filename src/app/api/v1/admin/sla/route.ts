import { NextRequest } from "next/server";
import { prisma } from "@/server/db/prisma";
import { slaUpdateSchema } from "@/lib/validators/complaint";
import { assertSameOrigin, requireRole } from "@/server/security/session";
import { fail, handleApiError, ok } from "@/server/security/api-helpers";

export async function PATCH(req: NextRequest) {
  try {
    if (!assertSameOrigin(req)) return fail("Invalid request origin.", 403);
    const admin = await requireRole(["PLATFORM_ADMIN"]);
    const parsed = slaUpdateSchema.parse(await req.json());

    const updated = await prisma.sLAPolicy.updateMany({
      where: { categoryId: parsed.categoryId },
      data: {
        acknowledgementHours: parsed.acknowledgementHours,
        inspectionHours: parsed.inspectionHours,
        resolutionHours: parsed.resolutionHours,
        ...(parsed.disclaimerText ? { disclaimerText: parsed.disclaimerText } : {}),
        updatedById: admin.id,
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: admin.id,
        actorRole: admin.role,
        action: "SLA_POLICY_UPDATED",
        entityType: "SLAPolicy",
        entityId: parsed.categoryId,
        metadata: parsed,
      },
    });

    return ok({ updatedCount: updated.count });
  } catch (err) {
    return handleApiError(err);
  }
}
