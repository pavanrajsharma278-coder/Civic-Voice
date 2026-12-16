import { NextRequest } from "next/server";
import { prisma } from "@/server/db/prisma";
import { loginOtpSchema, loginPasswordSchema } from "@/lib/validators/auth";
import { isValidEmail, normalizeIndianPhone } from "@/lib/utils";
import { verifyPassword } from "@/server/security/crypto";
import { checkRateLimit } from "@/server/security/rate-limit";
import { assertSameOrigin, createSession, getClientIp } from "@/server/security/session";
import { verifyAndConsumeOtp } from "@/server/services/otp";
import { fail, handleApiError, ok } from "@/server/security/api-helpers";

export async function POST(req: NextRequest) {
  try {
    if (!assertSameOrigin(req)) return fail("Invalid request origin.", 403);

    const ip = await getClientIp(req);
    const rl = await checkRateLimit(`auth:login:${ip}`, 25, 15 * 60 * 1000);
    if (!rl.allowed) return fail("Too many login attempts. Try again shortly.", 429);

    const body = await req.json();

    let userId: string | null = null;

    if (body.otpCode) {
      const parsed = loginOtpSchema.parse(body);
      const otpResult = await verifyAndConsumeOtp({
        identifier: parsed.identifier,
        channel: parsed.channel,
        purpose: "LOGIN",
        code: parsed.otpCode,
      });
      if (!otpResult.valid) {
        return fail(otpResult.error, 400);
      }

      const user = await prisma.user.findFirst({
        where:
          parsed.channel === "EMAIL"
            ? { email: otpResult.normalizedId }
            : { phone: otpResult.normalizedId },
      });
      if (!user) return fail("No account found for this identifier. Please register first.", 404);
      if (!user.isActive) return fail("This account is currently deactivated.", 403);
      if (parsed.channel === "EMAIL" && !user.emailVerifiedAt) {
        await prisma.user.update({
          where: { id: user.id },
          data: { emailVerifiedAt: new Date() },
        });
      }
      userId = user.id;
    } else {
      const parsed = loginPasswordSchema.parse(body);
      const normalized = isValidEmail(parsed.identifier)
        ? parsed.identifier.trim().toLowerCase()
        : normalizeIndianPhone(parsed.identifier);

      const user = await prisma.user.findFirst({
        where: isValidEmail(parsed.identifier) ? { email: normalized } : { phone: normalized },
      });
      if (!user || !user.passwordHash) {
        return fail("Invalid credentials or password not set for this account.", 401);
      }
      if (!user.isActive) return fail("This account is currently deactivated.", 403);
      const validPw = await verifyPassword(parsed.password, user.passwordHash);
      if (!validPw) return fail("Invalid credentials.", 401);
      userId = user.id;
    }

    await createSession(userId, req);

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        displayName: true,
        email: true,
        phone: true,
        role: true,
        officerProfile: { select: { id: true, departmentId: true, wardId: true, designation: true } },
        contractorProfile: { select: { id: true, companyName: true } },
      },
    });

    return ok({ user });
  } catch (err) {
    return handleApiError(err);
  }
}
