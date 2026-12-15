import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/server/db/prisma";
import { assertSameOrigin, requireRole } from "@/server/security/session";
import { fail, handleApiError, ok } from "@/server/security/api-helpers";

const userUpdateSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(["CITIZEN", "OFFICER", "DEPARTMENT_ADMIN", "CONTRACTOR", "PLATFORM_ADMIN"]).optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    if (!assertSameOrigin(req)) return fail("Invalid request origin.", 403);
    const admin = await requireRole(["PLATFORM_ADMIN"]);
    const parsed = userUpdateSchema.parse(await req.json());

    const updated = await prisma.user.update({
      where: { id: parsed.userId },
      data: {
        ...(parsed.role ? { role: parsed.role } : {}),
        ...(parsed.isActive !== undefined ? { isActive: parsed.isActive } : {}),
      },
      select: { id: true, role: true, isActive: true },
    });

    // Revoke sessions if deactivated or role changed
    await prisma.session.updateMany({
      where: { userId: parsed.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await prisma.auditLog.create({
      data: {
        actorId: admin.id,
        actorRole: admin.role,
        action: "ADMIN_USER_UPDATED",
        entityType: "User",
        entityId: parsed.userId,
        metadata: parsed,
      },
    });

    return ok({ user: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
