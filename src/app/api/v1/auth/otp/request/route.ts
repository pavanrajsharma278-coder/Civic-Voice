import { NextRequest } from "next/server";
import { prisma } from "@/server/db/prisma";
import { otpRequestSchema } from "@/lib/validators/auth";
import { isValidEmail, normalizeIndianPhone } from "@/lib/utils";
import { generateNumericOtp, hashIp, hashOtp } from "@/server/security/crypto";
import { checkRateLimit } from "@/server/security/rate-limit";
import { assertSameOrigin, getClientIp } from "@/server/security/session";
import { deliverOtp } from "@/server/providers/otp-provider";
import { fail, handleApiError, ok } from "@/server/security/api-helpers";

export async function POST(req: NextRequest) {
  try {
    if (!assertSameOrigin(req)) return fail("Invalid request origin.", 403);

    const body = await req.json();
    const parsed = otpRequestSchema.parse(body);

    const identifier =
      parsed.channel === "EMAIL"
        ? parsed.identifier.trim().toLowerCase()
        : normalizeIndianPhone(parsed.identifier);

    if (parsed.channel === "EMAIL" && !isValidEmail(identifier)) {
      return fail("Please enter a valid email address.", 400);
    }
    if (parsed.channel === "SMS" && !/^\+\d{10,15}$/.test(identifier)) {
      return fail("Please enter a valid 10-digit Indian mobile number or E.164 phone number.", 400);
    }

    const ip = await getClientIp(req);
    const ipLimit = await checkRateLimit(`otp:req:ip:${ip}`, 20, 15 * 60 * 1000);
    if (!ipLimit.allowed) {
      return fail(`Too many OTP requests. Retry in ${ipLimit.retryAfterSeconds}s.`, 429);
    }

    const idLimit = await checkRateLimit(`otp:req:id:${identifier}`, 5, 10 * 60 * 1000);
    if (!idLimit.allowed) {
      return fail(`Please wait ${idLimit.retryAfterSeconds}s before requesting another OTP.`, 429);
    }

    // 60-second cooldown on active unconsumed OTPs for same identifier+purpose
    const recent = await prisma.otpRecord.findFirst({
      where: {
        identifier,
        purpose: parsed.purpose,
        consumedAt: null,
        createdAt: { gt: new Date(Date.now() - 30 * 1000) },
      },
      orderBy: { createdAt: "desc" },
    });
    if (recent) {
      return fail("An OTP was just issued. Please wait 30 seconds before requesting again.", 429);
    }

    const code = generateNumericOtp();
    const delivery = await deliverOtp({
      channel: parsed.channel,
      identifier,
      code,
      purpose: parsed.purpose,
    });

    await prisma.otpRecord.create({
      data: {
        identifier,
        channel: parsed.channel,
        purpose: parsed.purpose,
        codeHash: hashOtp(code, identifier, parsed.purpose),
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        ipHash: hashIp(ip),
      },
    });

    return ok({
      identifier,
      channel: parsed.channel,
      purpose: parsed.purpose,
      provider: delivery.provider,
      notice: delivery.notice,
      expiresInSeconds: 600,
      ...(delivery.devCode ? { devCode: delivery.devCode } : {}),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
