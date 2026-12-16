import { prisma } from "@/server/db/prisma";
import { isValidEmail, normalizeIndianPhone } from "@/lib/utils";
import { generateNumericOtp, hashIp, hashOtp, safeCompareHex } from "@/server/security/crypto";
import { checkRateLimit } from "@/server/security/rate-limit";
import { deliverOtp, type OtpEmailAdapter } from "@/server/providers/otp-provider";

export const OTP_EXPIRY_SECONDS = 5 * 60; // 5 minutes
export const OTP_COOLDOWN_SECONDS = 60; // 60 seconds
export const OTP_MAX_ATTEMPTS = 5;

export type OtpPurposeType =
  | "REGISTER"
  | "LOGIN"
  | "PASSWORD_RESET"
  | "PHONE_VERIFY"
  | "EMAIL_VERIFY";

export class OtpRateLimitError extends Error {
  status: number;
  retryAfterSeconds: number;
  constructor(message: string, retryAfterSeconds: number) {
    super(message);
    this.status = 429;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export function normalizeOtpIdentifier(channel: "EMAIL" | "SMS", identifier: string): string {
  return channel === "EMAIL" ? identifier.trim().toLowerCase() : normalizeIndianPhone(identifier);
}

export async function issueOtp(params: {
  identifier: string;
  channel: "EMAIL" | "SMS";
  purpose: OtpPurposeType;
  ip: string;
  emailAdapter?: OtpEmailAdapter;
  skipRateLimits?: boolean;
}) {
  const normalizedId = normalizeOtpIdentifier(params.channel, params.identifier);

  if (params.channel === "EMAIL" && !isValidEmail(normalizedId)) {
    throw new Error("Please enter a valid email address.");
  }
  if (params.channel === "SMS" && !/^\+\d{10,15}$/.test(normalizedId)) {
    throw new Error("Please enter a valid 10-digit Indian mobile number or E.164 phone number.");
  }

  if (!params.skipRateLimits) {
    const ipLimit = await checkRateLimit(`otp:req:ip:${params.ip}`, 30, 15 * 60 * 1000);
    if (!ipLimit.allowed) {
      throw new OtpRateLimitError(
        `Too many OTP requests from this IP. Retry in ${ipLimit.retryAfterSeconds}s.`,
        ipLimit.retryAfterSeconds
      );
    }

    const idLimit = await checkRateLimit(`otp:req:id:${normalizedId}`, 8, 15 * 60 * 1000);
    if (!idLimit.allowed) {
      throw new OtpRateLimitError(
        `Too many OTP requests for this email. Retry in ${idLimit.retryAfterSeconds}s.`,
        idLimit.retryAfterSeconds
      );
    }
  }

  // Atomic 60-second cooldown lock per identifier + purpose (prevents concurrent resend races)
  const cooldownLock = await checkRateLimit(
    `otp:cooldown:${params.purpose}:${normalizedId}`,
    1,
    OTP_COOLDOWN_SECONDS * 1000
  );
  if (!cooldownLock.allowed) {
    throw new OtpRateLimitError(
      `Please wait ${cooldownLock.retryAfterSeconds} seconds before requesting another OTP.`,
      cooldownLock.retryAfterSeconds
    );
  }

  const code = generateNumericOtp();

  let delivery;
  try {
    delivery = await deliverOtp({
      channel: params.channel,
      identifier: normalizedId,
      code,
      purpose: params.purpose,
      expiryMinutes: OTP_EXPIRY_SECONDS / 60,
      emailAdapter: params.emailAdapter,
    });
  } catch (err) {
    // Release cooldown lock if provider rejected delivery so user isn't penalized for a config/delivery error
    await prisma.rateLimitBucket
      .delete({ where: { key: `otp:cooldown:${params.purpose}:${normalizedId}` } })
      .catch(() => {});
    throw err;
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + OTP_EXPIRY_SECONDS * 1000);

  await prisma.$transaction([
    // Invalidate all previous unconsumed OTPs for this identifier + channel + purpose
    prisma.otpRecord.updateMany({
      where: {
        identifier: normalizedId,
        channel: params.channel,
        purpose: params.purpose,
        consumedAt: null,
      },
      data: { consumedAt: now },
    }),
    prisma.otpRecord.create({
      data: {
        identifier: normalizedId,
        channel: params.channel,
        purpose: params.purpose,
        codeHash: hashOtp(code, normalizedId, params.purpose),
        maxAttempts: OTP_MAX_ATTEMPTS,
        expiresAt,
        ipHash: hashIp(params.ip),
      },
    }),
  ]);

  return {
    identifier: normalizedId,
    channel: params.channel,
    purpose: params.purpose,
    provider: delivery.provider,
    notice: delivery.notice,
    expiresInSeconds: OTP_EXPIRY_SECONDS,
    cooldownSeconds: OTP_COOLDOWN_SECONDS,
    ...(delivery.devCode ? { devCode: delivery.devCode } : {}),
  };
}

export async function verifyAndConsumeOtp(params: {
  identifier: string;
  channel: "EMAIL" | "SMS";
  purpose: OtpPurposeType;
  code: string;
}) {
  const normalizedId = normalizeOtpIdentifier(params.channel, params.identifier);

  return prisma.$transaction(async (tx) => {
    const record = await tx.otpRecord.findFirst({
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

    const now = new Date();
    if (record.expiresAt <= now) {
      await tx.otpRecord.updateMany({
        where: { id: record.id, consumedAt: null },
        data: { consumedAt: now },
      });
      return { valid: false as const, error: "OTP has expired (5-minute limit). Please request a new code." };
    }

    if (record.attempts >= record.maxAttempts) {
      return {
        valid: false as const,
        error: "Maximum OTP attempts (5) exceeded. Please request a new OTP.",
      };
    }

    const expectedHash = hashOtp(params.code.trim(), normalizedId, params.purpose);
    if (!safeCompareHex(expectedHash, record.codeHash)) {
      const updated = await tx.otpRecord.updateMany({
        where: {
          id: record.id,
          consumedAt: null,
          attempts: { lt: record.maxAttempts },
        },
        data: { attempts: { increment: 1 } },
      });
      if (updated.count === 0) {
        return {
          valid: false as const,
          error: "Maximum OTP attempts (5) exceeded. Please request a new OTP.",
        };
      }
      const remaining = Math.max(0, record.maxAttempts - (record.attempts + 1));
      return {
        valid: false as const,
        error: `Invalid OTP code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`,
      };
    }

    // Atomic conditional consume prevents concurrent replay of the same OTP
    const consumed = await tx.otpRecord.updateMany({
      where: {
        id: record.id,
        consumedAt: null,
        expiresAt: { gt: now },
        attempts: { lt: record.maxAttempts },
      },
      data: { consumedAt: now },
    });

    if (consumed.count !== 1) {
      return {
        valid: false as const,
        error: "OTP has already been used or expired. Please request a new code.",
      };
    }

    return { valid: true as const, normalizedId };
  }, { maxWait: 10000, timeout: 15000 });
}
