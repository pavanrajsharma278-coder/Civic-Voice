import { NextRequest } from "next/server";
import { getEnv } from "@/lib/env";
import { prisma } from "@/server/db/prisma";
import { getCurrentUser } from "@/server/security/session";
import { sweepOverdueComplaints } from "@/server/services/sla";
import { processDueDispatches } from "@/server/services/routing";
import { fail, handleApiError, ok } from "@/server/security/api-helpers";

async function handleSweep(req: NextRequest) {
  try {
    const env = getEnv();
    const cronHeader = req.headers.get("x-cron-secret");
    const authHeader = req.headers.get("authorization");
    const bearerSecret = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const user = await getCurrentUser();

    const authorizedBySecret = Boolean(
      env.cronSecret && (cronHeader === env.cronSecret || bearerSecret === env.cronSecret)
    );
    const authorizedByAdmin = user?.role === "PLATFORM_ADMIN";

    if (!authorizedBySecret && !authorizedByAdmin) {
      return fail("Unauthorized cron trigger.", 401);
    }

    const now = new Date();
    const otpCutoff = new Date(now.getTime() - 24 * 3600 * 1000);
    const sessionCutoff = new Date(now.getTime() - 7 * 24 * 3600 * 1000);

    const [slaSweep, retriedDispatches, prunedOtps, prunedSessions, prunedBuckets] =
      await Promise.all([
        sweepOverdueComplaints(),
        processDueDispatches(),
        prisma.otpRecord.deleteMany({ where: { expiresAt: { lt: otpCutoff } } }),
        prisma.session.deleteMany({
          where: {
            OR: [{ expiresAt: { lt: sessionCutoff } }, { revokedAt: { lt: sessionCutoff } }],
          },
        }),
        prisma.rateLimitBucket.deleteMany({ where: { resetAt: { lt: now } } }),
      ]);

    return ok({
      slaSweep,
      retriedDispatches: retriedDispatches.length,
      retentionCleanup: {
        prunedOtps: prunedOtps.count,
        prunedSessions: prunedSessions.count,
        prunedRateLimitBuckets: prunedBuckets.count,
      },
      executedAt: now.toISOString(),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function GET(req: NextRequest) {
  return handleSweep(req);
}

export async function POST(req: NextRequest) {
  return handleSweep(req);
}
