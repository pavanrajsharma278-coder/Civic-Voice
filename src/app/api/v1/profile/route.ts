import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/server/db/prisma";
import {
  assertSameOrigin,
  getClientIp,
  requireAuth,
  revokeCurrentSession,
} from "@/server/security/session";
import { hashIp } from "@/server/security/crypto";
import { fail, handleApiError, ok } from "@/server/security/api-helpers";

const profilePatchSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  displayName: z.string().trim().min(2).max(60).optional(),
  preferences: z
    .object({
      inAppEnabled: z.boolean().optional(),
      emailEnabled: z.boolean().optional(),
      smsEnabled: z.boolean().optional(),
      statusUpdates: z.boolean().optional(),
      commentAlerts: z.boolean().optional(),
      overdueAlerts: z.boolean().optional(),
    })
    .optional(),
});

export async function GET() {
  try {
    const authUser = await requireAuth();
    const profile = await prisma.user.findUnique({
      where: { id: authUser.id },
      select: {
        id: true,
        fullName: true,
        displayName: true,
        email: true,
        phone: true,
        role: true,
        createdAt: true,
        notificationPreference: true,
      },
    });
    return ok({ profile });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    if (!assertSameOrigin(req)) return fail("Invalid request origin.", 403);
    const authUser = await requireAuth();
    const parsed = profilePatchSchema.parse(await req.json());

    if (parsed.fullName || parsed.displayName) {
      await prisma.user.update({
        where: { id: authUser.id },
        data: {
          ...(parsed.fullName ? { fullName: parsed.fullName } : {}),
          ...(parsed.displayName ? { displayName: parsed.displayName } : {}),
        },
      });
    }

    if (parsed.preferences) {
      await prisma.notificationPreference.upsert({
        where: { userId: authUser.id },
        update: parsed.preferences,
        create: { userId: authUser.id, ...parsed.preferences },
      });
    }

    return ok({ updated: true });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    if (!assertSameOrigin(req)) return fail("Invalid request origin.", 403);
    const authUser = await requireAuth();
    const ip = await getClientIp(req);
    const now = new Date();

    await prisma.$transaction([
      prisma.user.update({
        where: { id: authUser.id },
        data: {
          fullName: "Deleted Citizen",
          displayName: "Deleted Citizen",
          email: null,
          phone: null,
          passwordHash: null,
          isActive: false,
          deletedAt: now,
        },
      }),
      prisma.session.updateMany({
        where: { userId: authUser.id, revokedAt: null },
        data: { revokedAt: now },
      }),
      prisma.auditLog.create({
        data: {
          actorId: authUser.id,
          actorRole: authUser.role,
          action: "USER_ACCOUNT_ANONYMIZED",
          entityType: "User",
          entityId: authUser.id,
          ipHash: hashIp(ip),
        },
      }),
    ]);

    await revokeCurrentSession();
    return ok({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
