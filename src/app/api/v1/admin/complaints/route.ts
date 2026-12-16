import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/server/db/prisma";
import { assertSameOrigin, getClientIp, requireRole } from "@/server/security/session";
import { hashIp } from "@/server/security/crypto";
import { fail, handleApiError, ok } from "@/server/security/api-helpers";

const complaintAdminPatchSchema = z.object({
  complaintId: z.string().min(1),
  departmentId: z.string().min(1).optional(),
  isHidden: z.boolean().optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    if (!assertSameOrigin(req)) return fail("Invalid request origin.", 403);
    const admin = await requireRole(["PLATFORM_ADMIN", "DEPARTMENT_ADMIN"]);
    const parsed = complaintAdminPatchSchema.parse(await req.json());
    const ipHash = hashIp(await getClientIp(req));

    const updated = await prisma.complaint.update({
      where: { id: parsed.complaintId },
      data: {
        ...(parsed.departmentId ? { departmentId: parsed.departmentId } : {}),
        ...(parsed.isHidden !== undefined ? { isHidden: parsed.isHidden } : {}),
      },
      select: {
        id: true,
        complaintCode: true,
        departmentId: true,
        isHidden: true,
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: admin.id,
        actorRole: admin.role,
        action: "ADMIN_COMPLAINT_UPDATED",
        entityType: "Complaint",
        entityId: parsed.complaintId,
        metadata: parsed,
        ipHash,
      },
    });

    return ok({ complaint: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
