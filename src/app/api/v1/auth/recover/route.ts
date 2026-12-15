import { NextRequest } from "next/server";
import { prisma } from "@/server/db/prisma";
import { recoverySchema } from "@/lib/validators/auth";
import { hashPassword } from "@/server/security/crypto";
import { assertSameOrigin } from "@/server/security/session";
import { verifyAndConsumeOtp } from "@/server/services/otp";
import { fail, handleApiError, ok } from "@/server/security/api-helpers";

export async function POST(req: NextRequest) {
  try {
    if (!assertSameOrigin(req)) return fail("Invalid request origin.", 403);
    const parsed = recoverySchema.parse(await req.json());

    const otpResult = await verifyAndConsumeOtp({
      identifier: parsed.identifier,
      channel: parsed.channel,
      purpose: "PASSWORD_RESET",
      code: parsed.otpCode,
    });
    if (!otpResult.valid) return fail(otpResult.error, 400);

    const user = await prisma.user.findFirst({
      where:
        parsed.channel === "EMAIL"
          ? { email: otpResult.normalizedId }
          : { phone: otpResult.normalizedId },
    });
    if (!user) return fail("Account not found.", 404);

    const passwordHash = await hashPassword(parsed.newPassword);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { passwordHash },
      }),
      // Revoke all existing sessions on password recovery
      prisma.session.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
      prisma.auditLog.create({
        data: {
          actorId: user.id,
          actorRole: user.role,
          action: "PASSWORD_RECOVERED",
          entityType: "User",
          entityId: user.id,
        },
      }),
    ]);

    return ok({ recovered: true });
  } catch (err) {
    return handleApiError(err);
  }
}
