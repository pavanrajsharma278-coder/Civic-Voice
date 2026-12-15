import { prisma } from "@/server/db/prisma";
import { normalizeIndianPhone } from "@/lib/utils";
import { hashOtp, safeCompareHex } from "@/server/security/crypto";

export async function verifyAndConsumeOtp(params: {
  identifier: string;
  channel: "EMAIL" | "SMS";
  purpose: "REGISTER" | "LOGIN" | "PASSWORD_RESET" | "PHONE_VERIFY" | "EMAIL_VERIFY";
  code: string;
}) {
  const normalizedId =
    params.channel === "EMAIL"
      ? params.identifier.trim().toLowerCase()
      : normalizeIndianPhone(params.identifier);

  const record = await prisma.otpRecord.findFirst({
    where: {
      identifier: normalizedId,
      channel: params.channel,
      purpose: params.purpose,
      consumedAt: null,
    },
    orderBy: { createdAt: "desc" },
  });

  if (!record) {
    return { valid: false as const, error: "No active OTP found. Please request a new code." };
  }
  if (record.expiresAt <= new Date()) {
    return { valid: false as const, error: "OTP has expired. Please request a new code." };
  }
  if (record.attempts >= record.maxAttempts) {
    return { valid: false as const, error: "Maximum OTP attempts exceeded. Request a new OTP." };
  }

  const expectedHash = hashOtp(params.code, normalizedId, params.purpose);
  if (!safeCompareHex(expectedHash, record.codeHash)) {
    await prisma.otpRecord.update({
      where: { id: record.id },
      data: { attempts: { increment: 1 } },
    });
    const remaining = record.maxAttempts - (record.attempts + 1);
    return {
      valid: false as const,
      error: `Invalid OTP code. ${Math.max(0, remaining)} attempts remaining.`,
    };
  }

  await prisma.otpRecord.update({
    where: { id: record.id },
    data: { consumedAt: new Date() },
  });

  return { valid: true as const, normalizedId };
}
