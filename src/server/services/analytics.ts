import { prisma } from "@/server/db/prisma";

export async function getPublicAnalytics(options?: { includeDemo?: boolean }) {
  const includeDemo = options?.includeDemo ?? true;
  const whereClause = includeDemo ? { isHidden: false } : { isHidden: false, isDemo: false };

  const [
    totalComplaints,
    resolvedComplaints,
    overdueComplaints,
    demoCount,
    complaints,
    wards,
    departments,
    categories,
  ] = await Promise.all([
    prisma.complaint.count({ where: whereClause }),
    prisma.complaint.count({
      where: {
        ...whereClause,
        status: { in: ["RESOLUTION_SUBMITTED", "CITIZEN_VERIFICATION", "CLOSED"] },
      },
    }),
    prisma.complaint.count({
      where: { ...whereClause, isOverdue: true, status: { not: "CLOSED" } },
    }),
    prisma.complaint.count({ where: { isHidden: false, isDemo: true } }),
    prisma.complaint.findMany({
      where: whereClause,
      select: {
        id: true,
        status: true,
        categoryId: true,
        wardId: true,
        departmentId: true,
        supportCount: true,
        voiceIndexScore: true,
        isOverdue: true,
        createdAt: true,
        resolvedAt: true,
      },
    }),
    prisma.ward.findMany({ select: { id: true, name: true, wardNumber: true, zone: true } }),
    prisma.department.findMany({ select: { id: true, name: true, code: true } }),
    prisma.category.findMany({ select: { id: true, name: true, slug: true } }),
  ]);

  const pendingComplaints = totalComplaints - resolvedComplaints;
  const totalSupports = complaints.reduce((acc, c) => acc + c.supportCount, 0);

  // Average resolution hours
  const resolvedWithTime = complaints.filter((c) => c.resolvedAt);
  const avgResolutionHours =
    resolvedWithTime.length > 0
      ? Math.round(
          resolvedWithTime.reduce(
            (acc, c) => acc + (c.resolvedAt!.getTime() - c.createdAt.getTime()) / 3600000,
            0
          ) / resolvedWithTime.length
        )
      : 0;

  // Category distribution
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const categoryCounts = new Map<string, number>();
  for (const c of complaints) {
    const name = catMap.get(c.categoryId) ?? "Other";
    categoryCounts.set(name, (categoryCounts.get(name) ?? 0) + 1);
  }
  const categoryDistribution = Array.from(categoryCounts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  // Ward performance
  const wardPerformance = wards
    .map((w) => {
      const wardItems = complaints.filter((c) => c.wardId === w.id);
      const resolved = wardItems.filter((c) =>
        ["RESOLUTION_SUBMITTED", "CITIZEN_VERIFICATION", "CLOSED"].includes(c.status)
      ).length;
      const overdue = wardItems.filter((c) => c.isOverdue && c.status !== "CLOSED").length;
      return {
        wardName: w.name,
        wardNumber: w.wardNumber,
        zone: w.zone,
        total: wardItems.length,
        resolved,
        pending: wardItems.length - resolved,
        overdue,
      };
    })
    .sort((a, b) => b.total - a.total);

  // Department performance
  const departmentPerformance = departments
    .map((d) => {
      const deptItems = complaints.filter((c) => c.departmentId === d.id);
      const resolved = deptItems.filter((c) =>
        ["RESOLUTION_SUBMITTED", "CITIZEN_VERIFICATION", "CLOSED"].includes(c.status)
      ).length;
      const overdue = deptItems.filter((c) => c.isOverdue && c.status !== "CLOSED").length;
      const avgCvi =
        deptItems.length > 0
          ? Math.round(deptItems.reduce((a, b) => a + b.voiceIndexScore, 0) / deptItems.length)
          : 0;
      return {
        code: d.code,
        name: d.name,
        total: deptItems.length,
        resolved,
        overdue,
        avgCvi,
      };
    })
    .sort((a, b) => b.total - a.total);

  // Monthly trends (grouped by YYYY-MM from actual createdAt)
  const monthBuckets = new Map<string, { month: string; submitted: number; resolved: number }>();
  for (const c of complaints) {
    const key = c.createdAt.toISOString().slice(0, 7);
    const entry = monthBuckets.get(key) ?? { month: key, submitted: 0, resolved: 0 };
    entry.submitted += 1;
    if (["RESOLUTION_SUBMITTED", "CITIZEN_VERIFICATION", "CLOSED"].includes(c.status)) {
      entry.resolved += 1;
    }
    monthBuckets.set(key, entry);
  }
  const monthlyTrends = Array.from(monthBuckets.values()).sort((a, b) =>
    a.month.localeCompare(b.month)
  );

  return {
    hasDemoRecords: demoCount > 0,
    includeDemo,
    summary: {
      totalComplaints,
      resolvedComplaints,
      pendingComplaints,
      overdueComplaints,
      totalSupports,
      avgResolutionHours,
    },
    categoryDistribution,
    wardPerformance,
    departmentPerformance,
    monthlyTrends,
  };
}
