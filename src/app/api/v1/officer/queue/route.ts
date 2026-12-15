import { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { requireRole } from "@/server/security/session";
import { handleApiError, ok } from "@/server/security/api-helpers";

export async function GET(req: NextRequest) {
  try {
    const user = await requireRole(["OFFICER", "DEPARTMENT_ADMIN", "PLATFORM_ADMIN"]);
    const filter = req.nextUrl.searchParams.get("filter") ?? "ALL"; // ALL | ASSIGNED | NEW | PRIORITY | OVERDUE

    const where: Prisma.ComplaintWhereInput = { isHidden: false };

    if (user.role === "OFFICER" && user.officerProfile) {
      where.OR = [
        { assignedOfficerId: user.officerProfile.id },
        {
          departmentId: user.officerProfile.departmentId,
          ...(user.officerProfile.wardId ? { wardId: user.officerProfile.wardId } : {}),
        },
      ];
    } else if (user.role === "DEPARTMENT_ADMIN" && user.officerProfile) {
      where.departmentId = user.officerProfile.departmentId;
    }

    if (filter === "ASSIGNED" && user.officerProfile) {
      where.assignedOfficerId = user.officerProfile.id;
    } else if (filter === "NEW") {
      where.status = {
        in: ["SUBMITTED", "RECEIVED_BY_CIVIC_VOICE", "ROUTING_INITIATED", "DEPARTMENT_DELIVERY_CONFIRMED"],
      };
    } else if (filter === "PRIORITY") {
      where.voiceIndexScore = { gte: 50 };
      where.status = { not: "CLOSED" };
    } else if (filter === "OVERDUE") {
      where.isOverdue = true;
      where.status = { not: "CLOSED" };
    }

    const [complaints, contractors, officers] = await Promise.all([
      prisma.complaint.findMany({
        where,
        orderBy: [{ isOverdue: "desc" }, { voiceIndexScore: "desc" }, { createdAt: "desc" }],
        take: 100,
        include: {
          category: { select: { name: true, slug: true } },
          ward: { select: { name: true, wardNumber: true } },
          department: { select: { name: true, code: true } },
          assignedOfficer: {
            select: { id: true, designation: true, user: { select: { displayName: true } } },
          },
          assignedContractor: { select: { id: true, companyName: true } },
        },
      }),
      prisma.contractorProfile.findMany({
        select: { id: true, companyName: true, specialties: true, verificationStatus: true },
      }),
      prisma.officerProfile.findMany({
        where:
          user.role === "PLATFORM_ADMIN"
            ? undefined
            : user.officerProfile
            ? { departmentId: user.officerProfile.departmentId }
            : undefined,
        select: {
          id: true,
          designation: true,
          ward: { select: { name: true } },
          user: { select: { displayName: true } },
        },
      }),
    ]);

    const stats = {
      total: complaints.length,
      assignedToMe: user.officerProfile
        ? complaints.filter((c) => c.assignedOfficerId === user.officerProfile!.id).length
        : 0,
      newUnacknowledged: complaints.filter((c) => !c.acknowledgedAt).length,
      overdue: complaints.filter((c) => c.isOverdue && c.status !== "CLOSED").length,
      highPriority: complaints.filter((c) => c.voiceIndexScore >= 55 && c.status !== "CLOSED").length,
    };

    return ok({ complaints, stats, contractors, officers });
  } catch (err) {
    return handleApiError(err);
  }
}
