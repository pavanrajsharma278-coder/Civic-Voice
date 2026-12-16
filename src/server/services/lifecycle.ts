import type { ComplaintStatus, UserRole } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { assertJurisdiction, type AuthenticatedUser } from "@/server/security/session";
import { recomputeAndPersistCvi } from "./cvi";
import { notifyUser } from "./notifications";

const ALLOWED_TRANSITIONS: Record<ComplaintStatus, ComplaintStatus[]> = {
  SUBMITTED: ["RECEIVED_BY_CIVIC_VOICE"],
  RECEIVED_BY_CIVIC_VOICE: ["ROUTING_INITIATED"],
  ROUTING_INITIATED: ["DEPARTMENT_DELIVERY_CONFIRMED", "DEPARTMENT_ACKNOWLEDGED", "REJECTED"],
  DEPARTMENT_DELIVERY_CONFIRMED: ["DEPARTMENT_ACKNOWLEDGED", "REJECTED"],
  DEPARTMENT_ACKNOWLEDGED: ["OFFICER_ASSIGNED", "INVESTIGATION_STARTED", "INFO_REQUESTED", "REJECTED"],
  OFFICER_ASSIGNED: ["INVESTIGATION_STARTED", "ACTION_INITIATED", "INFO_REQUESTED", "REJECTED"],
  INVESTIGATION_STARTED: ["ACTION_INITIATED", "RESOLUTION_SUBMITTED", "INFO_REQUESTED", "REJECTED"],
  ACTION_INITIATED: ["RESOLUTION_SUBMITTED", "INFO_REQUESTED"],
  INFO_REQUESTED: ["INVESTIGATION_STARTED", "ACTION_INITIATED", "RESOLUTION_SUBMITTED", "REJECTED"],
  RESOLUTION_SUBMITTED: ["CITIZEN_VERIFICATION", "ACTION_INITIATED"],
  CITIZEN_VERIFICATION: ["CLOSED", "INVESTIGATION_STARTED"],
  CLOSED: [],
  REJECTED: [],
};

const ROLE_REQUIREMENTS: Record<ComplaintStatus, UserRole[]> = {
  SUBMITTED: ["CITIZEN", "PLATFORM_ADMIN"],
  RECEIVED_BY_CIVIC_VOICE: ["PLATFORM_ADMIN"],
  ROUTING_INITIATED: ["PLATFORM_ADMIN", "DEPARTMENT_ADMIN"],
  DEPARTMENT_DELIVERY_CONFIRMED: ["PLATFORM_ADMIN", "DEPARTMENT_ADMIN"],
  DEPARTMENT_ACKNOWLEDGED: ["OFFICER", "DEPARTMENT_ADMIN", "PLATFORM_ADMIN"],
  OFFICER_ASSIGNED: ["OFFICER", "DEPARTMENT_ADMIN", "PLATFORM_ADMIN"],
  INVESTIGATION_STARTED: ["OFFICER", "DEPARTMENT_ADMIN", "PLATFORM_ADMIN"],
  ACTION_INITIATED: ["OFFICER", "CONTRACTOR", "DEPARTMENT_ADMIN", "PLATFORM_ADMIN"],
  INFO_REQUESTED: ["OFFICER", "DEPARTMENT_ADMIN", "PLATFORM_ADMIN"],
  RESOLUTION_SUBMITTED: ["OFFICER", "CONTRACTOR", "DEPARTMENT_ADMIN", "PLATFORM_ADMIN"],
  CITIZEN_VERIFICATION: ["OFFICER", "DEPARTMENT_ADMIN", "PLATFORM_ADMIN"],
  CLOSED: ["CITIZEN", "OFFICER", "DEPARTMENT_ADMIN", "PLATFORM_ADMIN"],
  REJECTED: ["OFFICER", "DEPARTMENT_ADMIN", "PLATFORM_ADMIN"],
};

export class LifecycleTransitionError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function transitionComplaintStatus(params: {
  complaintId: string;
  toStatus: ComplaintStatus;
  actor: AuthenticatedUser;
  note?: string;
  assignedOfficerId?: string;
  assignedContractorId?: string;
  projectId?: string;
  workInstructions?: string;
  workDeadlineHours?: number;
  mediaIds?: string[];
  ipHash?: string | null;
}) {
  const complaint = await prisma.complaint.findUnique({
    where: { id: params.complaintId },
    include: { department: true },
  });
  if (!complaint) {
    throw new LifecycleTransitionError("Complaint not found.", 404);
  }

  const allowedNext = ALLOWED_TRANSITIONS[complaint.status];
  if (!allowedNext.includes(params.toStatus)) {
    throw new LifecycleTransitionError(
      `Invalid status transition from ${complaint.status} to ${params.toStatus}.`,
      409
    );
  }

  const allowedRoles = ROLE_REQUIREMENTS[params.toStatus];
  if (!allowedRoles.includes(params.actor.role)) {
    throw new LifecycleTransitionError(
      `Role ${params.actor.role} cannot transition a complaint to ${params.toStatus}.`,
      403
    );
  }

  // Jurisdiction & ownership verification
  if (params.actor.role === "CITIZEN") {
    if (complaint.reporterId !== params.actor.id) {
      throw new LifecycleTransitionError(
        "Only the original citizen reporter or an authorized official can verify and close this complaint.",
        403
      );
    }
  } else {
    assertJurisdiction(params.actor, complaint);
  }

  const now = new Date();
  const updateData: Record<string, unknown> = {
    status: params.toStatus,
  };

  if (params.toStatus === "DEPARTMENT_ACKNOWLEDGED") {
    updateData.acknowledgedAt = now;
  }
  if (params.toStatus === "OFFICER_ASSIGNED") {
    const officerId = params.assignedOfficerId ?? params.actor.officerProfile?.id;
    if (!officerId) {
      throw new LifecycleTransitionError("assignedOfficerId is required.", 400);
    }
    updateData.assignedOfficerId = officerId;
  }
  if (params.toStatus === "ACTION_INITIATED" && params.assignedContractorId) {
    updateData.assignedContractorId = params.assignedContractorId;
  }
  if (params.projectId) {
    updateData.projectId = params.projectId;
  }
  if (params.toStatus === "REJECTED") {
    if (!params.note || params.note.trim().length < 5) {
      throw new LifecycleTransitionError(
        "A clear rejection reason (at least 5 characters) is required when rejecting a complaint.",
        400
      );
    }
    updateData.isOverdue = false;
    updateData.closedAt = now;
  }
  if (params.toStatus === "INFO_REQUESTED") {
    if (!params.note || params.note.trim().length < 5) {
      throw new LifecycleTransitionError(
        "Please specify what additional information or evidence is requested from the citizen.",
        400
      );
    }
  }
  if (params.toStatus === "RESOLUTION_SUBMITTED") {
    updateData.resolvedAt = now;
    updateData.isOverdue = false;
  }
  if (params.toStatus === "CLOSED") {
    updateData.closedAt = now;
    updateData.isOverdue = false;
  }

  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.complaint.update({
      where: { id: complaint.id },
      data: updateData,
    });

    await tx.complaintStatusHistory.create({
      data: {
        complaintId: complaint.id,
        fromStatus: complaint.status,
        toStatus: params.toStatus,
        changedById: params.actor.id,
        actorRole: params.actor.role,
        note: params.note ?? null,
        isSystemGenerated: false,
      },
    });

    // Mark dispatch record acknowledged when department acknowledges
    if (params.toStatus === "DEPARTMENT_ACKNOWLEDGED") {
      await tx.dispatchRecord.updateMany({
        where: { complaintId: complaint.id, acknowledgedAt: null },
        data: { status: "ACKNOWLEDGED", acknowledgedAt: now },
      });
    }

    // Create contractor work assignment if contractor assigned
    if (
      params.assignedContractorId &&
      (params.actor.officerProfile || params.actor.role === "PLATFORM_ADMIN")
    ) {
      const officerId =
        params.actor.officerProfile?.id ?? complaint.assignedOfficerId;
      if (officerId) {
        await tx.workAssignment.create({
          data: {
            complaintId: complaint.id,
            contractorId: params.assignedContractorId,
            assignedByOfficerId: officerId,
            projectId: params.projectId ?? complaint.projectId,
            instructions:
              params.workInstructions ??
              params.note ??
              "Execute site inspection and remediation with before/after photo verification.",
            deadlineAt: new Date(
              now.getTime() + (params.workDeadlineHours ?? 72) * 3600 * 1000
            ),
            status: "ASSIGNED",
          },
        });
      }
    }

    // Attach uploaded stage media if supplied
    if (params.mediaIds && params.mediaIds.length > 0) {
      const stage =
        params.toStatus === "INVESTIGATION_STARTED"
          ? "INVESTIGATION"
          : params.toStatus === "ACTION_INITIATED"
          ? "ACTION_BEFORE"
          : params.toStatus === "RESOLUTION_SUBMITTED"
          ? "RESOLUTION"
          : "EVIDENCE";

      await tx.complaintMedia.updateMany({
        where: {
          id: { in: params.mediaIds },
          uploadedById: params.actor.id,
          complaintId: null,
        },
        data: {
          complaintId: complaint.id,
          stage,
        },
      });
    }

    await tx.auditLog.create({
      data: {
        actorId: params.actor.id,
        actorRole: params.actor.role,
        action: `COMPLAINT_TRANSITION_${params.toStatus}`,
        entityType: "Complaint",
        entityId: complaint.id,
        metadata: {
          fromStatus: complaint.status,
          toStatus: params.toStatus,
          note: params.note ?? null,
        },
        ipHash: params.ipHash ?? null,
      },
    });

    return saved;
  });

  await recomputeAndPersistCvi(complaint.id);

  // Notify original reporter with clear context
  if (complaint.reporterId !== params.actor.id) {
    const titleByStatus: Partial<Record<ComplaintStatus, string>> = {
      DEPARTMENT_ACKNOWLEDGED: `Department Acknowledged ${complaint.complaintCode}`,
      INFO_REQUESTED: `Additional Information Requested (${complaint.complaintCode})`,
      RESOLUTION_SUBMITTED: `Resolution Submitted for ${complaint.complaintCode}`,
      CITIZEN_VERIFICATION: `Please Verify Resolution (${complaint.complaintCode})`,
      CLOSED: `Complaint Closed (${complaint.complaintCode})`,
      REJECTED: `Complaint Rejected (${complaint.complaintCode})`,
    };
    await notifyUser({
      userId: complaint.reporterId,
      complaintId: complaint.id,
      type: "STATUS_UPDATE",
      title: titleByStatus[params.toStatus] ?? `Update on ${complaint.complaintCode}`,
      body: `Status moved to ${params.toStatus.replaceAll("_", " ")}${
        params.note ? `: ${params.note}` : "."
      }`,
    });
  }

  return updated;
}
