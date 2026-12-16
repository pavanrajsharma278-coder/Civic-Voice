import { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { getEnv } from "@/lib/env";
import { prisma } from "@/server/db/prisma";
import { createComplaintSchema } from "@/lib/validators/complaint";
import { haversineDistanceMeters } from "@/lib/utils";
import { checkRateLimit } from "@/server/security/rate-limit";
import {
  assertSameOrigin,
  getClientIp,
  getCurrentUser,
  requireAuth,
} from "@/server/security/session";
import { hashIp } from "@/server/security/crypto";
import { computeSlaDeadlines } from "@/server/services/sla";
import { calculateCommunityVoiceIndex } from "@/server/services/cvi";
import { notifyUser } from "@/server/services/notifications";
import { routeAndEnqueueComplaint } from "@/server/services/routing";
import { fail, handleApiError, ok } from "@/server/security/api-helpers";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const q = sp.get("q")?.trim();
    const category = sp.get("category")?.trim();
    const statusGroup = sp.get("statusGroup")?.trim(); // UNRESOLVED | IN_PROGRESS | RESOLVED | OVERDUE
    const status = sp.get("status")?.trim();
    const wardId = sp.get("wardId")?.trim();
    const area = sp.get("area")?.trim();
    const sort = sp.get("sort")?.trim() || "recent"; // trending | nearby | supported | recent | overdue | resolved
    const env = getEnv();
    const includeDemoParam = sp.get("includeDemo");
    const includeDemo =
      includeDemoParam !== null ? includeDemoParam === "true" : env.defaultIncludeDemo;
    const mine = sp.get("mine") === "true";
    const lat = sp.get("lat") ? Number(sp.get("lat")) : null;
    const lng = sp.get("lng") ? Number(sp.get("lng")) : null;
    const page = Math.max(1, Number(sp.get("page") ?? "1"));
    const limit = Math.min(50, Math.max(1, Number(sp.get("limit") ?? "12")));

    const currentUser = await getCurrentUser();

    const where: Prisma.ComplaintWhereInput = {
      isHidden: false,
      ...(!includeDemo ? { isDemo: false } : {}),
    };

    if (mine) {
      if (!currentUser) return fail("Authentication required for personal complaints.", 401);
      where.reporterId = currentUser.id;
    }

    if (q) {
      where.OR = [
        { complaintCode: { contains: q, mode: "insensitive" } },
        { title: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
        { areaName: { contains: q, mode: "insensitive" } },
        { landmark: { contains: q, mode: "insensitive" } },
      ];
    }

    if (category && category !== "ALL") {
      where.category = { slug: category as never };
    }
    if (wardId && wardId !== "ALL") {
      where.wardId = wardId;
    }
    if (area && area !== "ALL") {
      where.areaName = { contains: area, mode: "insensitive" };
    }
    if (status && status !== "ALL") {
      where.status = status as never;
    } else if (statusGroup === "UNRESOLVED") {
      where.status = {
        in: ["SUBMITTED", "RECEIVED_BY_CIVIC_VOICE", "ROUTING_INITIATED", "DEPARTMENT_DELIVERY_CONFIRMED"],
      };
    } else if (statusGroup === "IN_PROGRESS") {
      where.status = {
        in: [
          "DEPARTMENT_ACKNOWLEDGED",
          "OFFICER_ASSIGNED",
          "INVESTIGATION_STARTED",
          "ACTION_INITIATED",
          "RESOLUTION_SUBMITTED",
          "CITIZEN_VERIFICATION",
        ],
      };
    } else if (statusGroup === "RESOLVED") {
      where.status = "CLOSED";
    } else if (statusGroup === "OVERDUE") {
      where.isOverdue = true;
      where.status = { not: "CLOSED" };
    }

    const timeframe = sp.get("timeframe");
    if (timeframe === "24h") {
      where.createdAt = { gte: new Date(Date.now() - 24 * 3600 * 1000) };
    } else if (timeframe === "7d") {
      where.createdAt = { gte: new Date(Date.now() - 7 * 24 * 3600 * 1000) };
    } else if (timeframe === "30d") {
      where.createdAt = { gte: new Date(Date.now() - 30 * 24 * 3600 * 1000) };
    }

    if (sort === "overdue") {
      where.isOverdue = true;
      where.status = { not: "CLOSED" };
    } else if (sort === "resolved") {
      where.status = { in: ["RESOLUTION_SUBMITTED", "CITIZEN_VERIFICATION", "CLOSED"] };
    }

    let orderBy: Prisma.ComplaintOrderByWithRelationInput[] = [{ createdAt: "desc" }];
    if (sort === "trending") {
      orderBy = [{ voiceIndexScore: "desc" }, { supportCount: "desc" }, { createdAt: "desc" }];
    } else if (sort === "supported") {
      orderBy = [{ supportCount: "desc" }, { createdAt: "desc" }];
    } else if (sort === "overdue") {
      orderBy = [{ voiceIndexScore: "desc" }, { createdAt: "asc" }];
    } else if (sort === "resolved") {
      orderBy = [{ resolvedAt: "desc" }, { createdAt: "desc" }];
    }

    const [total, rows] = await Promise.all([
      prisma.complaint.count({ where }),
      prisma.complaint.findMany({
        where,
        orderBy,
        skip: sort === "nearby" && lat && lng ? 0 : (page - 1) * limit,
        take: sort === "nearby" && lat && lng ? 60 : limit,
        include: {
          category: { select: { slug: true, name: true, iconName: true } },
          ward: { select: { id: true, wardNumber: true, name: true, zone: true } },
          department: { select: { id: true, code: true, name: true } },
          reporter: { select: { displayName: true } },
          media: {
            take: 1,
            orderBy: { createdAt: "asc" },
            select: { id: true, mimeType: true, stage: true },
          },
          supports: currentUser
            ? { where: { userId: currentUser.id }, select: { id: true } }
            : false,
        },
      }),
    ]);

    let items = rows.map((r) => ({
      id: r.id,
      complaintCode: r.complaintCode,
      title: r.title,
      description: r.description,
      subcategory: r.subcategory,
      latitude: r.latitude,
      longitude: r.longitude,
      areaName: r.areaName,
      landmark: r.landmark,
      status: r.status,
      supportCount: r.supportCount,
      commentCount: r.commentCount,
      similarCount: r.similarCount,
      voiceIndexScore: r.voiceIndexScore,
      escalationLevel: r.escalationLevel,
      isOverdue: r.isOverdue,
      isDemo: r.isDemo,
      acknowledgementDueAt: r.acknowledgementDueAt,
      resolutionDueAt: r.resolutionDueAt,
      createdAt: r.createdAt,
      category: r.category,
      ward: r.ward,
      department: r.department,
      reporterDisplayName: r.reporter.displayName,
      thumbnailUrl: r.media[0] ? `/api/v1/media/${r.media[0].id}` : null,
      viewerSupported: Array.isArray(r.supports) && r.supports.length > 0,
      distanceMeters:
        lat !== null && lng !== null && !Number.isNaN(lat) && !Number.isNaN(lng)
          ? haversineDistanceMeters(lat, lng, r.latitude, r.longitude)
          : null,
    }));

    if (sort === "nearby" && lat !== null && lng !== null && !Number.isNaN(lat) && !Number.isNaN(lng)) {
      items = items
        .sort((a, b) => (a.distanceMeters ?? 999999) - (b.distanceMeters ?? 999999))
        .slice((page - 1) * limit, page * limit);
    }

    return ok(items, {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!assertSameOrigin(req)) return fail("Invalid request origin.", 403);
    const user = await requireAuth();

    const rl = await checkRateLimit(`complaint:create:${user.id}`, 10, 15 * 60 * 1000);
    if (!rl.allowed) return fail("Complaint submission rate limit reached. Try again later.", 429);

    const parsed = createComplaintSchema.parse(await req.json());
    const ip = await getClientIp(req);

    const city = await prisma.city.findUnique({ where: { slug: "bengaluru" } });
    const category = await prisma.category.findUnique({
      where: { slug: parsed.categorySlug as never },
    });
    if (!city || !category) return fail("City or category configuration missing.", 400);

    // Resolve nearest ward if wardId not explicitly selected
    let resolvedWardId = parsed.wardId || null;
    if (!resolvedWardId) {
      const wards = await prisma.ward.findMany({ where: { cityId: city.id } });
      let bestDist = Infinity;
      for (const w of wards) {
        const d = haversineDistanceMeters(parsed.latitude, parsed.longitude, w.centerLat, w.centerLng);
        if (d < bestDist) {
          bestDist = d;
          resolvedWardId = w.id;
        }
      }
    }

    const sla = await computeSlaDeadlines(city.id, category.id);
    const initialCvi = calculateCommunityVoiceIndex({
      supportCount: 1,
      similarCount: 0,
      distinctWardsOrCells: 1,
      ageHours: 0,
      overdueHours: 0,
      severityWeight: category.severityWeight,
      isAcknowledged: false,
      isClosed: false,
    });

    const complaint = await prisma.$transaction(async (tx) => {
      const count = await tx.complaint.count();
      const complaintCode = `CV-BLR-${new Date().getFullYear()}-${String(count + 1).padStart(6, "0")}`;

      const created = await tx.complaint.create({
        data: {
          complaintCode,
          cityId: city.id,
          reporterId: user.id,
          categoryId: category.id,
          subcategory: parsed.subcategory ?? null,
          title: parsed.title,
          description: parsed.description,
          latitude: parsed.latitude,
          longitude: parsed.longitude,
          addressText: parsed.addressText ?? `${parsed.areaName}, Bengaluru`,
          areaName: parsed.areaName,
          landmark: parsed.landmark ?? null,
          wardId: resolvedWardId,
          status: "RECEIVED_BY_CIVIC_VOICE",
          linkedClusterId: parsed.linkedClusterId ?? null,
          supportCount: 1,
          voiceIndexScore: initialCvi.score,
          escalationLevel: initialCvi.escalationLevel,
          acknowledgementDueAt: sla.acknowledgementDueAt,
          inspectionDueAt: sla.inspectionDueAt,
          resolutionDueAt: sla.resolutionDueAt,
          isDemo: false,
        },
      });

      await tx.complaintSupport.create({
        data: { complaintId: created.id, userId: user.id },
      });

      if (parsed.mediaIds.length > 0) {
        await tx.complaintMedia.updateMany({
          where: {
            id: { in: parsed.mediaIds },
            uploadedById: user.id,
            complaintId: null,
          },
          data: {
            complaintId: created.id,
            stage: "EVIDENCE",
          },
        });
      }

      if (parsed.linkedClusterId) {
        await tx.complaint.update({
          where: { id: parsed.linkedClusterId },
          data: { similarCount: { increment: 1 } },
        });
      }

      await tx.complaintStatusHistory.createMany({
        data: [
          {
            complaintId: created.id,
            fromStatus: null,
            toStatus: "SUBMITTED",
            changedById: user.id,
            actorRole: user.role,
            note: "Citizen submitted grievance with exact location coordinates.",
            isSystemGenerated: false,
          },
          {
            complaintId: created.id,
            fromStatus: "SUBMITTED",
            toStatus: "RECEIVED_BY_CIVIC_VOICE",
            changedById: user.id,
            actorRole: user.role,
            note: "Validated, assigned tracking ID and indicative SLA targets.",
            isSystemGenerated: true,
          },
        ],
      });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          actorRole: user.role,
          action: "COMPLAINT_CREATED",
          entityType: "Complaint",
          entityId: created.id,
          metadata: { complaintCode, category: parsed.categorySlug, areaName: parsed.areaName },
          ipHash: hashIp(ip),
        },
      });

      await tx.user.updateMany({
        where: { id: user.id, consentAcceptedAt: null },
        data: {
          consentAcceptedAt: new Date(),
          consentVersion: getEnv().privacyPolicyVersion,
        },
      });

      return created;
    });

    // Notify citizen of successful registration
    await notifyUser({
      userId: user.id,
      complaintId: complaint.id,
      type: "STATUS_UPDATE",
      title: `Grievance Registered (${complaint.complaintCode})`,
      body: `Your ${category.name} report in ${parsed.areaName} has been recorded with tracking ID ${complaint.complaintCode}.`,
    });

    // Execute department routing & outbox dispatch
    await routeAndEnqueueComplaint(complaint.id);

    const fresh = await prisma.complaint.findUnique({
      where: { id: complaint.id },
      include: {
        category: true,
        ward: true,
        department: true,
      },
    });

    return ok({ complaint: fresh }, undefined, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
