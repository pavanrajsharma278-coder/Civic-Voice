import { NextRequest } from "next/server";
import { getEnv } from "@/lib/env";
import { prisma } from "@/server/db/prisma";
import { registerSchema } from "@/lib/validators/auth";
import { hashPassword } from "@/server/security/crypto";
import { assertSameOrigin, createSession } from "@/server/security/session";
import { notifyUser } from "@/server/services/notifications";
import { verifyAndConsumeOtp } from "@/server/services/otp";
import { fail, handleApiError, ok } from "@/server/security/api-helpers";

export async function POST(req: NextRequest) {
  try {
    if (!assertSameOrigin(req)) return fail("Invalid request origin.", 403);
    const parsed = registerSchema.parse(await req.json());

    const otpResult = await verifyAndConsumeOtp({
      identifier: parsed.identifier,
      channel: parsed.channel,
      purpose: "REGISTER",
      code: parsed.otpCode,
    });
    if (!otpResult.valid) {
      return fail(otpResult.error, 400);
    }

    const existing = await prisma.user.findFirst({
      where:
        parsed.channel === "EMAIL"
          ? { email: otpResult.normalizedId }
          : { phone: otpResult.normalizedId },
    });
    if (existing) {
      return fail("An account with this email or mobile number already exists.", 409);
    }

    const city = await prisma.city.findUnique({ where: { slug: "bengaluru" } });
    if (!city) return fail("Default city not initialized.", 500);

    const passwordHash = parsed.password ? await hashPassword(parsed.password) : null;
    const displayName =
      parsed.displayName?.trim() ||
      parsed.fullName.trim().split(/\s+/)[0];

    const env = getEnv();
    const user = await prisma.user.create({
      data: {
        fullName: parsed.fullName,
        displayName,
        email: parsed.channel === "EMAIL" ? otpResult.normalizedId : null,
        phone: parsed.channel === "SMS" ? otpResult.normalizedId : null,
        passwordHash,
        role: "CITIZEN",
        cityId: city.id,
        emailVerifiedAt: parsed.channel === "EMAIL" ? new Date() : null,
        phoneVerifiedAt: parsed.channel === "SMS" ? new Date() : null,
        consentAcceptedAt: new Date(),
        consentVersion: env.privacyPolicyVersion,
        notificationPreference: {
          create: {
            inAppEnabled: true,
            emailEnabled: parsed.channel === "EMAIL",
            smsEnabled: parsed.channel === "SMS",
          },
        },
      },
      select: {
        id: true,
        fullName: true,
        displayName: true,
        email: true,
        phone: true,
        role: true,
      },
    });

    await createSession(user.id, req);

    await prisma.auditLog.create({
      data: {
        actorId: user.id,
        actorRole: user.role,
        action: "CITIZEN_REGISTERED",
        entityType: "User",
        entityId: user.id,
        metadata: { channel: parsed.channel },
      },
    });

    await notifyUser({
      userId: user.id,
      type: "SYSTEM",
      title: "Welcome to Civic Voice — Account Verified",
      body: `Hello ${user.fullName}, your Civic Voice Bengaluru citizen account is now verified and active.`,
    });

    return ok({ user }, undefined, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
