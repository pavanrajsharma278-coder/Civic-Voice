import { NextRequest } from "next/server";
import { prisma } from "@/server/db/prisma";
import {
  assertSameOrigin,
  getCurrentUser,
  revokeCurrentSession,
} from "@/server/security/session";
import { fail, handleApiError, ok } from "@/server/security/api-helpers";

export async function POST(req: NextRequest) {
  try {
    if (!assertSameOrigin(req)) return fail("Invalid request origin.", 403);
    const body = await req.json().catch(() => ({}));
    const current = await getCurrentUser();

    if (body?.allDevices && current) {
      await prisma.session.updateMany({
        where: { userId: current.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await revokeCurrentSession();
    return ok({ loggedOut: true });
  } catch (err) {
    return handleApiError(err);
  }
}
