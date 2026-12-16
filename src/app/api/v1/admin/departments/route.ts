import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/server/db/prisma";
import { assertSameOrigin, getClientIp, requireRole } from "@/server/security/session";
import { hashIp } from "@/server/security/crypto";
import { fail, handleApiError, ok } from "@/server/security/api-helpers";

const departmentPatchSchema = z.object({
  departmentId: z.string().min(1),
  officialEmail: z.string().trim().email().or(z.literal("")).optional(),
  officialPhone: z.string().trim().max(30).optional(),
  webhookUrl: z.string().trim().url().or(z.literal("")).optional(),
  verificationStatus: z.enum(["VERIFIED", "UNVERIFIED", "DEMO_SAMPLE"]).optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    if (!assertSameOrigin(req)) return fail("Invalid request origin.", 403);
    const admin = await requireRole(["PLATFORM_ADMIN"]);
    const parsed = departmentPatchSchema.parse(await req.json());
    const ipHash = hashIp(await getClientIp(req));

    const updated = await prisma.department.update({
      where: { id: parsed.departmentId },
      data: {
        ...(parsed.officialEmail !== undefined
          ? { officialEmail: parsed.officialEmail || null }
          : {}),
        ...(parsed.officialPhone !== undefined
          ? { officialPhone: parsed.officialPhone || null }
          : {}),
        ...(parsed.webhookUrl !== undefined
          ? { webhookUrl: parsed.webhookUrl || null }
          : {}),
        ...(parsed.verificationStatus
          ? { verificationStatus: parsed.verificationStatus }
          : {}),
      },
      select: {
        id: true,
        code: true,
        name: true,
        officialEmail: true,
        officialPhone: true,
        webhookUrl: true,
        verificationStatus: true,
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: admin.id,
        actorRole: admin.role,
        action: "ADMIN_DEPARTMENT_UPDATED",
        entityType: "Department",
        entityId: parsed.departmentId,
        metadata: parsed,
        ipHash,
      },
    });

    return ok({ department: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
