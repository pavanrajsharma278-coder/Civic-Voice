import { NextRequest } from "next/server";
import { otpRequestSchema } from "@/lib/validators/auth";
import { assertSameOrigin, getClientIp } from "@/server/security/session";
import { issueOtp, OtpRateLimitError } from "@/server/services/otp";
import { fail, handleApiError, ok } from "@/server/security/api-helpers";

export async function POST(req: NextRequest) {
  try {
    if (!assertSameOrigin(req)) return fail("Invalid request origin.", 403);

    const body = await req.json();
    const parsed = otpRequestSchema.parse(body);
    const ip = await getClientIp(req);

    const result = await issueOtp({
      identifier: parsed.identifier,
      channel: parsed.channel,
      purpose: parsed.purpose,
      ip,
    });

    return ok(result);
  } catch (err) {
    if (err instanceof OtpRateLimitError) {
      return fail(err.message, err.status, { retryAfterSeconds: err.retryAfterSeconds });
    }
    if (err instanceof Error && err.message.startsWith("Please enter a valid")) {
      return fail(err.message, 400);
    }
    return handleApiError(err);
  }
}
