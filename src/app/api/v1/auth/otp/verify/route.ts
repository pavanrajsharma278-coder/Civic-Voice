import { NextRequest } from "next/server";
import { otpVerifySchema } from "@/lib/validators/auth";
import { checkRateLimit } from "@/server/security/rate-limit";
import { assertSameOrigin, getClientIp } from "@/server/security/session";
import { verifyAndConsumeOtp } from "@/server/services/otp";
import { fail, handleApiError, ok } from "@/server/security/api-helpers";

export async function POST(req: NextRequest) {
  try {
    if (!assertSameOrigin(req)) return fail("Invalid request origin.", 403);
    const ip = await getClientIp(req);
    const rl = await checkRateLimit(`otp:verify:${ip}`, 30, 15 * 60 * 1000);
    if (!rl.allowed) return fail("Too many verification attempts.", 429);

    const parsed = otpVerifySchema.parse(await req.json());
    const result = await verifyAndConsumeOtp(parsed);
    if (!result.valid) {
      return fail(result.error, 400);
    }

    return ok({ verified: true, identifier: result.normalizedId });
  } catch (err) {
    return handleApiError(err);
  }
}
