import { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { requireRole } from "@/server/security/session";
import { handleApiError, ok } from "@/server/security/api-helpers";

export async function GET(req: NextRequest) {
  try {
    const user = await requireRole(["OFFICER", "DEPARTMENT_ADMIN", "PLATFORM_ADMIN"]);
    const sp = req.nextUrl.searchParams;
    const filter = sp.get("filter") ?? "ALL"; // ALL | ASSIGNED | NEW | PRIORITY | OVERDUE
    const category = sp.get("category")?.trim();
    const area = sp.get("area")?.trim();
    const status = sp.get("status")?.trim();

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
      where.status = { notIn: ["CLOSED", "REJECTED"] };
    } else if (filter === "OVERDUE") {
      where.isOverdue = true;
      where.status = { notIn: ["CLOSED", "REJECTED"] };
    }

    if (category && category !== "ALL") {
      where.category = { slug: category as never };
    }
    if (area && area !== "ALL") {
      where.areaName = { contains: area, mode: "insensitive" };
    }
    if (status && status !== "ALL") {
      where.status = status as never;
    }

    const [complaints, contractors, officers, categories, wards] = await Promise.all([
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
      prisma.category.findMany({
        where: { isActive: true },
        orderBy: { name: "asc" },
        select: { slug: true, name: true },
      }),
      prisma.ward.findMany({
        orderBy: { name: "asc" },
        select: { name: true },
      }),
    ]);

    const stats = {
      total: complaints.length,
      assignedToMe: user.officerProfile
        ? complaints.filter((c) => c.assignedOfficerId === user.officerProfile!.id).length
        : 0,
      newUnacknowledged: complaints.filter((c) => !c.acknowledgedAt).length,
      overdue: complaints.filter((c) => c.isOverdue && c.status !== "CLOSED" && c.status !== "REJECTED").length,
      highPriority: complaints.filter((c) => c.voiceIndexScore >= 55 && c.status !== "CLOSED" && c.status !== "REJECTED").length,
    };

    return ok({
      complaints,
      stats,
      contractors,
      officers,
      categories,
      areas: wards.map((w) => w.name),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
