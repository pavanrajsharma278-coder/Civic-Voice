import { prisma } from "@/server/db/prisma";
import { haversineDistanceMeters } from "@/lib/utils";

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "near", "from", "that", "this", "have", "been",
  "there", "here", "road", "area", "main", "cross", "bengaluru", "bangalore",
  "issue", "problem", "please", "urgent", "days", "since",
]);

function tokenize(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return new Set(words);
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const w of a) {
    if (b.has(w)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export async function findSimilarComplaints(params: {
  categorySlug?: string;
  subcategory?: string;
  latitude: number;
  longitude: number;
  wardId?: string;
  queryText?: string;
  excludeComplaintId?: string;
  radiusMeters?: number;
  limit?: number;
}) {
  const radiusMeters = params.radiusMeters ?? 3500;
  const limit = params.limit ?? 6;
  // ~0.035 degrees covers ~3.8 km in Bengaluru latitude
  const latDelta = (radiusMeters / 111000) * 1.15;
  const lngDelta = (radiusMeters / 108000) * 1.15;

  const candidates = await prisma.complaint.findMany({
    where: {
      isHidden: false,
      id: params.excludeComplaintId ? { not: params.excludeComplaintId } : undefined,
      status: { not: "CLOSED" },
      latitude: {
        gte: params.latitude - latDelta,
        lte: params.latitude + latDelta,
      },
      longitude: {
        gte: params.longitude - lngDelta,
        lte: params.longitude + lngDelta,
      },
    },
    include: {
      category: { select: { slug: true, name: true } },
      ward: { select: { id: true, name: true, wardNumber: true } },
      department: { select: { name: true, code: true } },
    },
    orderBy: [{ supportCount: "desc" }, { createdAt: "desc" }],
    take: 60,
  });

  const queryTokens = tokenize(params.queryText ?? "");

  const scored = candidates
    .map((c) => {
      const distanceMeters = haversineDistanceMeters(
        params.latitude,
        params.longitude,
        c.latitude,
        c.longitude
      );
      if (distanceMeters > radiusMeters) return null;

      let score = 0;
      const reasons: string[] = [];

      if (params.categorySlug && c.category.slug === params.categorySlug) {
        score += 35;
        reasons.push("Same category");
      }
      if (
        params.subcategory &&
        c.subcategory &&
        c.subcategory.toLowerCase() === params.subcategory.toLowerCase()
      ) {
        score += 15;
        reasons.push("Same subcategory");
      }

      const proximityScore = Math.max(0, 25 * (1 - distanceMeters / radiusMeters));
      score += proximityScore;
      reasons.push(`${distanceMeters < 1000 ? `${distanceMeters}m` : `${(distanceMeters / 1000).toFixed(1)}km`} away`);

      if (params.wardId && c.wardId === params.wardId) {
        score += 10;
        reasons.push("Same ward");
      }

      if (queryTokens.size > 0) {
        const candidateTokens = tokenize(`${c.title} ${c.description} ${c.areaName} ${c.landmark ?? ""}`);
        const sim = jaccardSimilarity(queryTokens, candidateTokens);
        if (sim > 0.05) {
          score += Math.min(15, sim * 45);
          reasons.push("Matching description keywords");
        }
      }

      if (score < 22) return null;

      return {
        id: c.id,
        complaintCode: c.complaintCode,
        title: c.title,
        status: c.status,
        areaName: c.areaName,
        landmark: c.landmark,
        category: c.category,
        ward: c.ward,
        department: c.department,
        supportCount: c.supportCount,
        similarCount: c.similarCount,
        voiceIndexScore: c.voiceIndexScore,
        isOverdue: c.isOverdue,
        isDemo: c.isDemo,
        createdAt: c.createdAt,
        distanceMeters,
        matchScore: Math.round(score),
        reasons,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => b.matchScore - a.matchScore)
    .slice(0, limit);

  return scored;
}
