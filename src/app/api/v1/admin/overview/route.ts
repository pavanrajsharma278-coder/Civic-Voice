import { prisma } from "@/server/db/prisma";
import { getEnv } from "@/lib/env";
import { requireRole } from "@/server/security/session";
import { handleApiError, ok } from "@/server/security/api-helpers";

export async function GET() {
  try {
    const actor = await requireRole(["PLATFORM_ADMIN", "DEPARTMENT_ADMIN"]);
    const env = getEnv();
    const isMasterAdmin = actor.role === "PLATFORM_ADMIN";

    const [
      users,
      departments,
      wards,
      categories,
      slaPolicies,
      routingRules,
      moderationReports,
      dispatchRecords,
      auditLogs,
    ] = await Promise.all([
      prisma.user.findMany({
        where: isMasterAdmin
          ? undefined
          : {
              role: { in: ["OFFICER", "DEPARTMENT_ADMIN"] },
              officerProfile: actor.officerProfile
                ? { departmentId: actor.officerProfile.departmentId }
                : undefined,
            },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          fullName: true,
          displayName: true,
          email: isMasterAdmin,
          phone: isMasterAdmin,
          role: true,
          isActive: true,
          isDemo: true,
          createdAt: true,
        },
      }),
      prisma.department.findMany({ orderBy: { name: "asc" } }),
      prisma.ward.findMany({ orderBy: { wardNumber: "asc" } }),
      prisma.category.findMany({ orderBy: { name: "asc" } }),
      prisma.sLAPolicy.findMany({
        include: { category: { select: { name: true, slug: true } } },
        orderBy: { category: { name: "asc" } },
      }),
      prisma.routingRule.findMany({
        include: {
          category: { select: { name: true } },
          department: { select: { name: true, code: true } },
          ward: { select: { name: true } },
        },
      }),
      prisma.moderationReport.findMany({
        orderBy: { createdAt: "desc" },
        take: 50,
        include: {
          reporter: { select: { displayName: true } },
          complaint: { select: { id: true, complaintCode: true, title: true, isHidden: true } },
          comment: { select: { id: true, body: true, isHidden: true } },
        },
      }),
      prisma.dispatchRecord.findMany({
        where:
          isMasterAdmin || !actor.officerProfile
            ? undefined
            : { departmentId: actor.officerProfile.departmentId },
        orderBy: { createdAt: "desc" },
        take: 50,
        include: {
          complaint: { select: { complaintCode: true, title: true } },
          department: { select: { name: true, code: true } },
        },
      }),
      prisma.auditLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 60,
        include: {
          actor: { select: { displayName: true } },
        },
      }),
    ]);

    return ok({
      users,
      departments,
      wards,
      categories,
      slaPolicies,
      routingRules,
      moderationReports,
      dispatchRecords,
      auditLogs,
      integrations: {
        resendConfigured: env.resendConfigured,
        twilioConfigured: env.twilioConfigured,
        msg91Configured: env.msg91Configured,
        devOtpMode: env.devOtpMode,
        storageDriver: env.storageDriver,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
