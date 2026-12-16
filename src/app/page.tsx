import React from "react";
import { getEnv } from "@/lib/env";
import { prisma } from "@/server/db/prisma";
import { getPublicAnalytics } from "@/server/services/analytics";
import { getMarkerColor } from "@/lib/utils";
import { LandingClient } from "@/components/home/LandingClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const includeDemo = getEnv().defaultIncludeDemo;
  const baseWhere = includeDemo ? { isHidden: false } : { isHidden: false, isDemo: false };

  const [analytics, trendingRows, mapRows] = await Promise.all([
    getPublicAnalytics({ includeDemo }),
    prisma.complaint.findMany({
      where: baseWhere,
      orderBy: [{ voiceIndexScore: "desc" }, { supportCount: "desc" }],
      take: 6,
      include: {
        category: { select: { slug: true, name: true, iconName: true } },
        ward: { select: { name: true, wardNumber: true } },
        department: { select: { name: true, code: true } },
        media: { take: 1, select: { id: true } },
      },
    }),
    prisma.complaint.findMany({
      where: baseWhere,
      take: 150,
      orderBy: { voiceIndexScore: "desc" },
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
    }),
  ]);

  const trending = trendingRows.map((r) => ({
    id: r.id,
    complaintCode: r.complaintCode,
    title: r.title,
    description: r.description,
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
    resolutionDueAt: r.resolutionDueAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
    category: r.category,
    ward: r.ward,
    department: r.department,
    thumbnailUrl: r.media[0] ? `/api/v1/media/${r.media[0].id}` : null,
  }));

  const mapMarkers = mapRows.map((r) => ({
    ...r,
    createdAt: r.createdAt.toISOString(),
    markerColor: getMarkerColor(r.status, r.isOverdue),
  }));

  return (
    <LandingClient
      stats={analytics.summary}
      trendingComplaints={trending}
      mapMarkers={mapMarkers}
    />
  );
}
