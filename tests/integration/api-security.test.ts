import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/server/db/prisma";
import { findSimilarComplaints } from "@/server/services/matching";
import { getPublicAnalytics } from "@/server/services/analytics";
import { transitionComplaintStatus, LifecycleTransitionError } from "@/server/services/lifecycle";

describe("Civic Voice Database & Authorization Integration", () => {
  beforeAll(async () => {
    await prisma.$queryRaw`SELECT 1`;
  });
  it("contains all 17 categories and 10 Bengaluru seeded wards", async () => {
    const [categories, wards, complaints] = await Promise.all([
      prisma.category.count(),
      prisma.ward.count(),
      prisma.complaint.count({ where: { isDemo: true } }),
    ]);

    expect(categories).toBe(17);
    expect(wards).toBeGreaterThanOrEqual(10);
    expect(complaints).toBeGreaterThanOrEqual(20);
  });

  it("discovers similar garbage complaints near Jayanagar", async () => {
    const matches = await findSimilarComplaints({
      categorySlug: "GARBAGE_DISPOSAL",
      latitude: 12.931,
      longitude: 77.5815,
      queryText: "garbage dumping market waste",
    });

    expect(matches.length).toBeGreaterThan(0);
    expect(matches[0].areaName).toBe("Jayanagar");
  });

  it("enforces strict 11-stage lifecycle & jurisdiction authorization", async () => {
    const complaint = await prisma.complaint.findFirst({
      where: { status: "SUBMITTED" },
    });
    const officerEast = await prisma.user.findUnique({
      where: { email: "officer.east@civicvoice.local" },
      include: { officerProfile: true, contractorProfile: true },
    });
    const citizen = await prisma.user.findUnique({
      where: { email: "citizen@civicvoice.local" },
      include: { officerProfile: true, contractorProfile: true },
    });

    expect(complaint).toBeTruthy();
    expect(officerEast).toBeTruthy();
    expect(citizen).toBeTruthy();

    // Citizen cannot transition SUBMITTED -> CLOSED
    await expect(
      transitionComplaintStatus({
        complaintId: complaint!.id,
        toStatus: "CLOSED",
        actor: citizen!,
      })
    ).rejects.toBeInstanceOf(LifecycleTransitionError);

    // Officer cannot skip SUBMITTED -> DEPARTMENT_ACKNOWLEDGED directly without valid transition OR jurisdiction
    await expect(
      transitionComplaintStatus({
        complaintId: complaint!.id,
        toStatus: "DEPARTMENT_ACKNOWLEDGED",
        actor: officerEast!,
      })
    ).rejects.toBeInstanceOf(LifecycleTransitionError);
  });

  it("computes public accountability analytics directly from PostgreSQL", async () => {
    const analytics = await getPublicAnalytics({ includeDemo: true });
    expect(analytics.summary.totalComplaints).toBeGreaterThanOrEqual(20);
    expect(analytics.wardPerformance.length).toBeGreaterThanOrEqual(10);
    expect(analytics.categoryDistribution.length).toBeGreaterThan(5);
  });
});
