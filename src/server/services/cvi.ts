import type { EscalationLevel } from "@prisma/client";
import { prisma } from "@/server/db/prisma";

export type CviBreakdown = {
  score: number;
  escalationLevel: EscalationLevel;
  factors: {
    supporterPoints: number;
    clusterPoints: number;
    spatialSpreadPoints: number;
    ageOverduePoints: number;
    severityPoints: number;
    responsivenessPoints: number;
  };
};

export function calculateCommunityVoiceIndex(input: {
  supportCount: number;
  similarCount: number;
  distinctWardsOrCells: number;
  ageHours: number;
  overdueHours: number;
  severityWeight: number;
  isAcknowledged: boolean;
  isClosed: boolean;
}): CviBreakdown {
  if (input.isClosed) {
    return {
      score: Math.min(100, Math.round(10 + Math.log2(Math.max(1, input.supportCount)) * 4)),
      escalationLevel: "NORMAL",
      factors: {
        supporterPoints: Math.round(Math.log2(Math.max(1, input.supportCount)) * 4),
        clusterPoints: 0,
        spatialSpreadPoints: 0,
        ageOverduePoints: 0,
        severityPoints: Math.round(input.severityWeight),
        responsivenessPoints: 0,
      },
    };
  }

  // Logarithmic diminishing returns on unique supporters (max 30 pts)
  const supporterPoints = Math.min(
    30,
    Math.round(Math.log2(Math.max(1, input.supportCount) + 1) * 6)
  );

  // Genuine linked similar reports (max 18 pts)
  const clusterPoints = Math.min(18, input.similarCount * 4.5);

  // Geographical spread across blocks/wards (max 12 pts)
  const spatialSpreadPoints = Math.min(12, Math.max(1, input.distinctWardsOrCells) * 3);

  // Age + Overdue pressure (max 22 pts)
  const agePts = Math.min(8, Math.floor(input.ageHours / 24) * 1.5);
  const overduePts = input.overdueHours > 0 ? Math.min(14, 5 + Math.floor(input.overdueHours / 12) * 2) : 0;
  const ageOverduePoints = Math.round(agePts + overduePts);

  // Category severity (max 10 pts)
  const severityPoints = Math.min(10, Math.max(1, input.severityWeight));

  // Unacknowledged responsiveness penalty (max 8 pts)
  const responsivenessPoints = !input.isAcknowledged && input.ageHours > 18 ? 8 : !input.isAcknowledged ? 3 : 0;

  const rawScore =
    supporterPoints +
    clusterPoints +
    spatialSpreadPoints +
    ageOverduePoints +
    severityPoints +
    responsivenessPoints;

  const score = Math.min(100, Math.round(rawScore));

  let escalationLevel: EscalationLevel = "NORMAL";
  if (score >= 78 || (input.overdueHours >= 48 && input.supportCount >= 10)) {
    escalationLevel = "ESCALATED";
  } else if (input.overdueHours > 0) {
    escalationLevel = "OVERDUE";
  } else if (score >= 56 || input.supportCount >= 15) {
    escalationLevel = "HIGH_COMMUNITY_ATTENTION";
  } else if (score >= 35 || input.supportCount >= 5) {
    escalationLevel = "ATTENTION_REQUIRED";
  }

  return {
    score,
    escalationLevel,
    factors: {
      supporterPoints,
      clusterPoints: Math.round(clusterPoints),
      spatialSpreadPoints,
      ageOverduePoints,
      severityPoints,
      responsivenessPoints,
    },
  };
}

export async function recomputeAndPersistCvi(complaintId: string): Promise<CviBreakdown | null> {
  const complaint = await prisma.complaint.findUnique({
    where: { id: complaintId },
    include: {
      category: { select: { severityWeight: true } },
      clusteredReports: { select: { wardId: true } },
    },
  });
  if (!complaint) return null;

  const ageHours = Math.max(0, (Date.now() - complaint.createdAt.getTime()) / (1000 * 60 * 60));
  const overdueHours =
    complaint.isOverdue && complaint.resolutionDueAt
      ? Math.max(1, (Date.now() - complaint.resolutionDueAt.getTime()) / (1000 * 60 * 60))
      : complaint.isOverdue
      ? 12
      : 0;

  const uniqueWards = new Set(
    [complaint.wardId, ...complaint.clusteredReports.map((r) => r.wardId)].filter(Boolean)
  ).size;

  const result = calculateCommunityVoiceIndex({
    supportCount: complaint.supportCount,
    similarCount: complaint.similarCount,
    distinctWardsOrCells: Math.max(1, uniqueWards),
    ageHours,
    overdueHours,
    severityWeight: complaint.category.severityWeight,
    isAcknowledged: Boolean(complaint.acknowledgedAt),
    isClosed: complaint.status === "CLOSED",
  });

  const prevLevel = complaint.escalationLevel;
  await prisma.complaint.update({
    where: { id: complaint.id },
    data: {
      voiceIndexScore: result.score,
      escalationLevel: result.escalationLevel,
    },
  });

  // Notify authorized department officers if escalation rises to HIGH_COMMUNITY_ATTENTION or ESCALATED
  if (
    prevLevel !== result.escalationLevel &&
    (result.escalationLevel === "HIGH_COMMUNITY_ATTENTION" ||
      result.escalationLevel === "ESCALATED") &&
    complaint.departmentId
  ) {
    const officers = await prisma.officerProfile.findMany({
      where: { departmentId: complaint.departmentId },
      select: { userId: true },
      take: 5,
    });
    if (officers.length > 0) {
      await prisma.notification.createMany({
        data: officers.map((o) => ({
          userId: o.userId,
          complaintId: complaint.id,
          type: "CVI_ESCALATION",
          title: `Community Voice Alert: ${complaint.complaintCode}`,
          body: `Issue "${complaint.title}" reached ${result.escalationLevel.replaceAll("_", " ")} (CVI ${result.score}/100).`,
        })),
      });
    }
  }

  return result;
}
