import { cookies, headers } from "next/headers";
import type { NextRequest } from "next/server";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { generateSessionToken, hashIp, hashToken } from "./crypto";

export const SESSION_COOKIE_NAME = "cv_session";
const SESSION_TTL_DAYS = 14;

export type AuthenticatedUser = {
  id: string;
  fullName: string;
  displayName: string;
  email: string | null;
  phone: string | null;
  role: UserRole;
  cityId: string;
  isActive: boolean;
  isDemo: boolean;
  emailVerifiedAt: Date | null;
  phoneVerifiedAt: Date | null;
  officerProfile: {
    id: string;
    departmentId: string;
    wardId: string | null;
    designation: string;
  } | null;
  contractorProfile: {
    id: string;
    companyName: string;
  } | null;
};

export async function getClientIp(req?: NextRequest): Promise<string> {
  if (req) {
    const fwd = req.headers.get("x-forwarded-for");
    if (fwd) return fwd.split(",")[0].trim();
    return req.headers.get("x-real-ip") ?? "127.0.0.1";
  }
  const h = await headers();
  const fwd = h.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return h.get("x-real-ip") ?? "127.0.0.1";
}

export async function createSession(
  userId: string,
  req?: NextRequest
): Promise<{ rawToken: string; expiresAt: Date }> {
  const rawToken = generateSessionToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);
  const ip = await getClientIp(req);
  const userAgent = req
    ? req.headers.get("user-agent")?.slice(0, 255)
    : (await headers()).get("user-agent")?.slice(0, 255);

  await prisma.session.create({
    data: {
      userId,
      tokenHash,
      ipHash: hashIp(ip),
      userAgent: userAgent ?? null,
      expiresAt,
    },
  });

  const isHttps = req
    ? req.headers.get("x-forwarded-proto") === "https" || req.nextUrl.protocol === "https:"
    : false;

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    expires: expiresAt,
  });

  return { rawToken, expiresAt };
}

export async function revokeCurrentSession() {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (rawToken) {
    await prisma.session.updateMany({
      where: { tokenHash: hashToken(rawToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getCurrentUser(): Promise<AuthenticatedUser | null> {
  try {
    const cookieStore = await cookies();
    const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!rawToken) return null;

    const session = await prisma.session.findUnique({
      where: { tokenHash: hashToken(rawToken) },
      include: {
        user: {
          include: {
            officerProfile: {
              select: {
                id: true,
                departmentId: true,
                wardId: true,
                designation: true,
              },
            },
            contractorProfile: {
              select: {
                id: true,
                companyName: true,
              },
            },
          },
        },
      },
    });

    if (!session || session.revokedAt || session.expiresAt <= new Date()) {
      return null;
    }

    if (!session.user.isActive) return null;

    const u = session.user;
    return {
      id: u.id,
      fullName: u.fullName,
      displayName: u.displayName,
      email: u.email,
      phone: u.phone,
      role: u.role,
      cityId: u.cityId,
      isActive: u.isActive,
      isDemo: u.isDemo,
      emailVerifiedAt: u.emailVerifiedAt,
      phoneVerifiedAt: u.phoneVerifiedAt,
      officerProfile: u.officerProfile,
      contractorProfile: u.contractorProfile,
    };
  } catch {
    return null;
  }
}

export async function requireAuth(): Promise<AuthenticatedUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new AuthError("Authentication required.", 401);
  }
  return user;
}

export async function requireRole(allowedRoles: UserRole[]): Promise<AuthenticatedUser> {
  const user = await requireAuth();
  if (!allowedRoles.includes(user.role)) {
    throw new AuthError("You do not have permission to perform this action.", 403);
  }
  return user;
}

export function assertJurisdiction(
  user: AuthenticatedUser,
  complaint: {
    departmentId: string | null;
    wardId: string | null;
    assignedOfficerId: string | null;
    assignedContractorId: string | null;
    reporterId: string;
  }
) {
  if (user.role === "PLATFORM_ADMIN") return;

  if (user.role === "DEPARTMENT_ADMIN") {
    if (!user.officerProfile || complaint.departmentId !== user.officerProfile.departmentId) {
      throw new AuthError("Complaint is outside your department jurisdiction.", 403);
    }
    return;
  }

  if (user.role === "OFFICER") {
    if (!user.officerProfile) {
      throw new AuthError("Officer profile not configured.", 403);
    }
    const sameDept = complaint.departmentId === user.officerProfile.departmentId;
    const sameWard =
      !user.officerProfile.wardId || complaint.wardId === user.officerProfile.wardId;
    const directlyAssigned = complaint.assignedOfficerId === user.officerProfile.id;

    if (!directlyAssigned && !(sameDept && sameWard)) {
      throw new AuthError("Complaint is outside your ward/department jurisdiction.", 403);
    }
    return;
  }

  if (user.role === "CONTRACTOR") {
    if (
      !user.contractorProfile ||
      complaint.assignedContractorId !== user.contractorProfile.id
    ) {
      throw new AuthError("Work order is not assigned to your contractor account.", 403);
    }
    return;
  }

  if (complaint.reporterId !== user.id) {
    throw new AuthError("Forbidden.", 403);
  }
}

export function assertSameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  const forwardedHost = req.headers.get("x-forwarded-host");
  if (!origin || (!host && !forwardedHost)) return true;
  try {
    const parsedOrigin = new URL(origin);
    return (
      (host !== null && parsedOrigin.host === host) ||
      (forwardedHost !== null && parsedOrigin.host === forwardedHost)
    );
  } catch {
    return false;
  }
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}
