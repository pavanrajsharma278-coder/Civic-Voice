import { prisma } from "@/server/db/prisma";
import { notifyDepartmentOfficers, notifyUser } from "./notifications";

export async function computeSlaDeadlines(
  cityId: string,
  categoryId: string,
  submittedAt: Date = new Date()
) {
  const policy = await prisma.sLAPolicy.findUnique({
    where: { cityId_categoryId: { cityId, categoryId } },
  });

  const ackHours = policy?.acknowledgementHours ?? 24;
  const inspHours = policy?.inspectionHours ?? 48;
  const resHours = policy?.resolutionHours ?? 120;

  return {
    acknowledgementDueAt: new Date(submittedAt.getTime() + ackHours * 3600 * 1000),
    inspectionDueAt: new Date(submittedAt.getTime() + inspHours * 3600 * 1000),
    resolutionDueAt: new Date(submittedAt.getTime() + resHours * 3600 * 1000),
  };
}

export function evaluateOverdue(complaint: {
  status: string;
  acknowledgedAt: Date | null;
  acknowledgementDueAt: Date | null;
  resolutionDueAt: Date | null;
  resolvedAt: Date | null;
}): boolean {
  if (
    complaint.status === "CLOSED" ||
    complaint.status === "REJECTED" ||
    complaint.status === "RESOLUTION_SUBMITTED" ||
    complaint.status === "CITIZEN_VERIFICATION"
  ) {
    return false;
  }

  const now = Date.now();
  if (complaint.resolutionDueAt && complaint.resolutionDueAt.getTime() < now) {
    return true;
  }
  if (
    !complaint.acknowledgedAt &&
    complaint.acknowledgementDueAt &&
    complaint.acknowledgementDueAt.getTime() < now
  ) {
    return true;
  }
  return false;
}

export async function sweepOverdueComplaints() {
  const now = new Date();
  const candidates = await prisma.complaint.findMany({
    where: {
      status: {
        notIn: ["RESOLUTION_SUBMITTED", "CITIZEN_VERIFICATION", "CLOSED", "REJECTED"],
      },
      OR: [
        { resolutionDueAt: { lt: now } },
        { AND: [{ acknowledgedAt: null }, { acknowledgementDueAt: { lt: now } }] },
      ],
    },
      select: {
        id: true,
        complaintCode: true,
        title: true,
        reporterId: true,
        wardId: true,
        isOverdue: true,
        escalationLevel: true,
        departmentId: true,
        assignedOfficerId: true,
      },
  });

  let updatedCount = 0;
  for (const item of candidates) {
    if (!item.isOverdue || item.escalationLevel === "NORMAL" || item.escalationLevel === "ATTENTION_REQUIRED") {
      await prisma.complaint.update({
        where: { id: item.id },
        data: {
          isOverdue: true,
          escalationLevel:
            item.escalationLevel === "ESCALATED" ? "ESCALATED" : "OVERDUE",
        },
      });
      updatedCount += 1;

      await notifyUser({
        userId: item.reporterId,
        complaintId: item.id,
        type: "OVERDUE",
        title: `SLA Target Exceeded (${item.complaintCode})`,
        body: `Your grievance "${item.title}" has exceeded its indicative Civic Voice target window and has been flagged as OVERDUE.`,
      });

      if (item.departmentId) {
        await notifyDepartmentOfficers({
          departmentId: item.departmentId,
          wardId: item.wardId,
          complaintId: item.id,
          type: "OVERDUE",
          title: `Overdue Escalation: ${item.complaintCode}`,
          body: `"${item.title}" requires immediate department review.`,
        });
      }
    }
  }

  return { scanned: candidates.length, newlyFlagged: updatedCount };
}
