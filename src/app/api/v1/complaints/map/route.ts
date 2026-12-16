import { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { getEnv } from "@/lib/env";
import { prisma } from "@/server/db/prisma";
import { getMarkerColor } from "@/lib/utils";
import { handleApiError, ok } from "@/server/security/api-helpers";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const category = sp.get("category");
    const statusFilter = sp.get("markerColor"); // RED | YELLOW | GREEN
    const wardId = sp.get("wardId");
    const timeframe = sp.get("timeframe");
    const includeDemoParam = sp.get("includeDemo");
    const includeDemo =
      includeDemoParam !== null
        ? includeDemoParam === "true"
        : getEnv().defaultIncludeDemo;

    const where: Prisma.ComplaintWhereInput = {
      isHidden: false,
      ...(!includeDemo ? { isDemo: false } : {}),
    };

    if (category && category !== "ALL") {
      where.category = { slug: category as never };
    }
    if (wardId && wardId !== "ALL") {
      where.wardId = wardId;
    }
    if (timeframe === "24h") {
      where.createdAt = { gte: new Date(Date.now() - 24 * 3600 * 1000) };
    } else if (timeframe === "7d") {
      where.createdAt = { gte: new Date(Date.now() - 7 * 24 * 3600 * 1000) };
    } else if (timeframe === "30d") {
      where.createdAt = { gte: new Date(Date.now() - 30 * 24 * 3600 * 1000) };
    }

    const rows = await prisma.complaint.findMany({
      where,
      select: {
        id: true,
        complaintCode: true,
        title: true,
        latitude: true,
        longitude: true,
        areaName: true,
        landmark: true,
        status: true,
        isOverdue: true,
        isDemo: true,
        supportCount: true,
        voiceIndexScore: true,
        escalationLevel: true,
        createdAt: true,
        category: { select: { slug: true, name: true } },
        ward: { select: { id: true, name: true, wardNumber: true } },
        department: { select: { name: true, code: true } },
      },
      orderBy: { voiceIndexScore: "desc" },
      take: 500,
    });

    const markers = rows
      .map((r) => ({
        ...r,
        markerColor: getMarkerColor(r.status, r.isOverdue),
      }))
      .filter((m) => !statusFilter || statusFilter === "ALL" || m.markerColor === statusFilter);

    const heatmapPoints = markers.map((m) => [
      m.latitude,
      m.longitude,
      Math.min(1, Math.max(0.25, m.voiceIndexScore / 100)),
    ]);

    return ok({ markers, heatmapPoints });
  } catch (err) {
    return handleApiError(err);
  }
}
