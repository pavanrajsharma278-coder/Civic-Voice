import { NextRequest } from "next/server";
import { prisma } from "@/server/db/prisma";
import { assertJurisdiction, getCurrentUser } from "@/server/security/session";
import { calculateCommunityVoiceIndex } from "@/server/services/cvi";
import { findSimilarComplaints } from "@/server/services/matching";
import { fail, handleApiError, ok } from "@/server/security/api-helpers";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const currentUser = await getCurrentUser();

    const complaint = await prisma.complaint.findFirst({
      where: {
        OR: [{ id }, { complaintCode: id }],
      },
      include: {
        category: true,
        ward: true,
        department: {
          select: {
            id: true,
            code: true,
            name: true,
            description: true,
            officialEmail: true,
            officialPhone: true,
            verificationStatus: true,
            isDemo: true,
          },
        },
        assignedOfficer: {
          select: {
            id: true,
            designation: true,
            employeeCode: true,
            officialEmail: true,
            officialPhone: true,
            verificationStatus: true,
            isDemo: true,
            user: { select: { displayName: true, fullName: true } },
          },
        },
        assignedContractor: {
          select: {
            id: true,
            companyName: true,
            registrationNo: true,
            contactPerson: true,
            officialEmail: true,
            verificationStatus: true,
            isDemo: true,
          },
        },
        project: true,
        reporter: { select: { id: true, displayName: true } },
        media: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            stage: true,
            mimeType: true,
            fileSizeBytes: true,
            originalFilename: true,
            isPrivate: true,
            uploadedById: true,
            createdAt: true,
          },
        },
        statusHistory: {
          orderBy: { createdAt: "asc" },
          include: {
            changedBy: { select: { displayName: true } },
          },
        },
        dispatchRecords: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            channel: true,
            status: true,
            attemptCount: true,
            providerResponse: true,
            externalReferenceId: true,
            deliveredAt: true,
            acknowledgedAt: true,
            lastError: true,
            createdAt: true,
          },
        },
        workAssignments: {
          orderBy: { createdAt: "desc" },
          include: {
            contractor: { select: { companyName: true, verificationStatus: true, isDemo: true } },
          },
        },
        comments: {
          where: { isHidden: false, parentId: null },
          orderBy: { createdAt: "desc" },
          include: {
            author: { select: { id: true, displayName: true, role: true } },
            replies: {
              where: { isHidden: false },
              orderBy: { createdAt: "asc" },
              include: {
                author: { select: { id: true, displayName: true, role: true } },
              },
            },
          },
        },
        supports: currentUser
          ? { where: { userId: currentUser.id }, select: { id: true } }
          : false,
      },
    });

    if (!complaint) return fail("Complaint not found.", 404);
    if (
      complaint.isHidden &&
      currentUser?.role !== "PLATFORM_ADMIN" &&
      currentUser?.id !== complaint.reporterId
    ) {
      return fail("Complaint is hidden under moderation.", 404);
    }

    const slaPolicy = await prisma.sLAPolicy.findUnique({
      where: {
        cityId_categoryId: {
          cityId: complaint.cityId,
          categoryId: complaint.categoryId,
        },
      },
    });

    const ageHours = Math.max(0, (Date.now() - complaint.createdAt.getTime()) / 3600000);
    const overdueHours =
      complaint.isOverdue && complaint.resolutionDueAt
        ? Math.max(1, (Date.now() - complaint.resolutionDueAt.getTime()) / 3600000)
        : complaint.isOverdue
        ? 12
        : 0;

    const cviBreakdown = calculateCommunityVoiceIndex({
      supportCount: complaint.supportCount,
      similarCount: complaint.similarCount,
      distinctWardsOrCells: 1,
      ageHours,
      overdueHours,
      severityWeight: complaint.category.severityWeight,
      isAcknowledged: Boolean(complaint.acknowledgedAt),
      isClosed: complaint.status === "CLOSED",
    });

    const similarComplaints = await findSimilarComplaints({
      categorySlug: complaint.category.slug,
      subcategory: complaint.subcategory ?? undefined,
      latitude: complaint.latitude,
      longitude: complaint.longitude,
      wardId: complaint.wardId ?? undefined,
      queryText: `${complaint.title} ${complaint.description}`,
      excludeComplaintId: complaint.id,
      limit: 4,
    });

    const latestDispatch = complaint.dispatchRecords[0] ?? null;

    let hasOfficialMediaAccess = currentUser?.role === "PLATFORM_ADMIN";
    if (!hasOfficialMediaAccess && currentUser && currentUser.role !== "CITIZEN") {
      try {
        assertJurisdiction(currentUser, complaint);
        hasOfficialMediaAccess = true;
      } catch {
        hasOfficialMediaAccess = false;
      }
    }

    const visibleMedia = complaint.media
      .filter(
        (m) =>
          !m.isPrivate ||
          currentUser?.id === complaint.reporterId ||
          currentUser?.id === m.uploadedById ||
          hasOfficialMediaAccess
      )
      .map((m) => ({
        id: m.id,
        stage: m.stage,
        mimeType: m.mimeType,
        fileSizeBytes: m.fileSizeBytes,
        originalFilename: m.originalFilename,
        isPrivate: m.isPrivate,
        createdAt: m.createdAt,
        url: `/api/v1/media/${m.id}`,
      }));

    return ok({
      complaint: {
        ...complaint,
        viewerSupported: Array.isArray(complaint.supports) && complaint.supports.length > 0,
        isViewerReporter: currentUser?.id === complaint.reporterId,
        supports: undefined,
        reporterId: undefined,
        reporter: { displayName: complaint.reporter.displayName },
        media: visibleMedia,
      },
      slaPolicy,
      cviBreakdown,
      similarComplaints,
      routingTruth: {
        storedInCivicVoice: true,
        routedInternally: Boolean(complaint.departmentId),
        sentExternally:
          latestDispatch !== null &&
          latestDispatch.channel !== "INTERNAL_QUEUE" &&
          ["SENT", "DELIVERY_CONFIRMED", "ACKNOWLEDGED"].includes(latestDispatch.status),
        externalDeliveryConfirmed:
          latestDispatch !== null &&
          ["DELIVERY_CONFIRMED", "ACKNOWLEDGED"].includes(latestDispatch.status),
        departmentOfficiallyAcknowledged: Boolean(complaint.acknowledgedAt),
        latestDispatch,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
