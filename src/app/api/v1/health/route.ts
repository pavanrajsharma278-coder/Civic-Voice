import { prisma } from "@/server/db/prisma";
import { getEnv } from "@/lib/env";
import { ok, fail } from "@/server/security/api-helpers";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    const env = getEnv();
    return ok({
      status: "healthy",
      database: "connected",
      otpMode:
        env.smtpConfigured || env.resendConfigured || env.twilioConfigured
          ? "provider"
          : env.devOtpMode
          ? "local_dev_mode"
          : "unconfigured",
      smtpConfigured: env.smtpConfigured,
      resendConfigured: env.resendConfigured,
      twilioConfigured: env.twilioConfigured,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[Health Check Failed]", err);
    return fail("Database unreachable", 503);
  }
}
