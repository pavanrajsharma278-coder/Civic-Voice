import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/server/db/prisma";
import { assertSameOrigin, requireRole } from "@/server/security/session";
import { transitionComplaintStatus } from "@/server/services/lifecycle";
import { fail, handleApiError, ok } from "@/server/security/api-helpers";

const contractorUpdateSchema = z.object({
  workAssignmentId: z.string().min(1),
  action: z.enum(["START_WORK", "UPDATE_PROGRESS", "SUBMIT_COMPLETION"]),
  progressNotes: z.string().trim().min(5).max(1000),
  beforeMediaIds: z.array(z.string()).max(4).default([]),
  afterMediaIds: z.array(z.string()).max(4).default([]),
});

export async function GET() {
  try {
    const user = await requireRole(["CONTRACTOR", "PLATFORM_ADMIN"]);

    const where =
      user.role === "CONTRACTOR" && user.contractorProfile
        ? { contractorId: user.contractorProfile.id }
        : {};

    const workOrders = await prisma.workAssignment.findMany({
      where,
      orderBy: { deadlineAt: "asc" },
      include: {
        complaint: {
          include: {
            category: { select: { name: true, slug: true } },
            ward: { select: { name: true, wardNumber: true } },
            department: { select: { name: true, code: true } },
            media: {
              select: { id: true, stage: true, mimeType: true, originalFilename: true },
            },
          },
        },
        project: { select: { title: true, budgetLabel: true } },
        contractor: { select: { companyName: true } },
      },
    });

    const completed = workOrders.filter((w) =>
      ["COMPLETED_PENDING_VERIFICATION", "VERIFIED"].includes(w.status)
    );
    const onTime = completed.filter(
      (w) => w.completedAt && w.completedAt.getTime() <= w.deadlineAt.getTime()
    );

    return ok({
      workOrders: workOrders.map((w) => ({
        ...w,
        complaint: {
          ...w.complaint,
          media: w.complaint.media.map((m) => ({
            ...m,
            url: `/api/v1/media/${m.id}`,
          })),
        },
      })),
      analytics: {
        totalAssigned: workOrders.length,
        inProgress: workOrders.filter((w) => w.status === "IN_PROGRESS" || w.status === "ASSIGNED").length,
        completedCount: completed.length,
        verifiedCount: workOrders.filter((w) => w.status === "VERIFIED").length,
        onTimeRate: completed.length > 0 ? Math.round((onTime.length / completed.length) * 100) : 100,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!assertSameOrigin(req)) return fail("Invalid request origin.", 403);
    const user = await requireRole(["CONTRACTOR", "PLATFORM_ADMIN"]);
    const parsed = contractorUpdateSchema.parse(await req.json());

    const assignment = await prisma.workAssignment.findUnique({
      where: { id: parsed.workAssignmentId },
      include: { complaint: true },
    });
    if (!assignment) return fail("Work assignment not found.", 404);

    if (
      user.role === "CONTRACTOR" &&
      assignment.contractorId !== user.contractorProfile?.id
    ) {
      return fail("Work order belongs to another contractor.", 403);
    }

    // Attach before/after media
    if (parsed.beforeMediaIds.length > 0) {
      await prisma.complaintMedia.updateMany({
        where: {
          id: { in: parsed.beforeMediaIds },
          uploadedById: user.id,
          complaintId: null,
        },
        data: { complaintId: assignment.complaintId, stage: "ACTION_BEFORE" },
      });
    }
    if (parsed.afterMediaIds.length > 0) {
      await prisma.complaintMedia.updateMany({
        where: {
          id: { in: parsed.afterMediaIds },
          uploadedById: user.id,
          complaintId: null,
        },
        data: {
          complaintId: assignment.complaintId,
          stage: parsed.action === "SUBMIT_COMPLETION" ? "RESOLUTION" : "ACTION_AFTER",
        },
      });
    }

    const now = new Date();
    const newWorkStatus =
      parsed.action === "SUBMIT_COMPLETION"
        ? "COMPLETED_PENDING_VERIFICATION"
        : "IN_PROGRESS";

    await prisma.workAssignment.update({
      where: { id: assignment.id },
      data: {
        status: newWorkStatus,
        progressNotes: parsed.progressNotes,
        startedAt: assignment.startedAt ?? now,
        ...(parsed.action === "SUBMIT_COMPLETION" ? { completedAt: now } : {}),
      },
    });

    if (
      parsed.action === "START_WORK" &&
      ["OFFICER_ASSIGNED", "INVESTIGATION_STARTED"].includes(assignment.complaint.status)
    ) {
      await transitionComplaintStatus({
        complaintId: assignment.complaintId,
        toStatus: "ACTION_INITIATED",
        actor: user,
        note: `Contractor mobilized: ${parsed.progressNotes}`,
      });
    } else if (
      parsed.action === "SUBMIT_COMPLETION" &&
      assignment.complaint.status === "ACTION_INITIATED"
    ) {
      await transitionComplaintStatus({
        complaintId: assignment.complaintId,
        toStatus: "RESOLUTION_SUBMITTED",
        actor: user,
        note: `Contractor completion submitted: ${parsed.progressNotes}`,
      });
    }

    return ok({ updated: true, status: newWorkStatus });
  } catch (err) {
    return handleApiError(err);
  }
}
