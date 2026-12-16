import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/server/db/prisma";
import { assertJurisdiction, assertSameOrigin, getClientIp, requireAuth } from "@/server/security/session";
import { hashIp } from "@/server/security/crypto";
import { notifyDepartmentOfficers, notifyUser } from "@/server/services/notifications";
import { fail, handleApiError, ok } from "@/server/security/api-helpers";

const evidenceUpdateSchema = z.object({
  mediaIds: z.array(z.string().trim().min(1)).min(1).max(6),
  note: z.string().trim().max(600).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!assertSameOrigin(req)) return fail("Invalid request origin.", 403);
    const user = await requireAuth();
    const { id } = await context.params;
    const parsed = evidenceUpdateSchema.parse(await req.json());
    const ip = await getClientIp(req);

    const complaint = await prisma.complaint.findUnique({
      where: { id },
      select: {
        id: true,
        complaintCode: true,
        status: true,
        reporterId: true,
        departmentId: true,
        wardId: true,
        assignedOfficerId: true,
        assignedContractorId: true,
      },
    });
    if (!complaint) return fail("Complaint not found.", 404);

    if (user.role === "CITIZEN") {
      if (complaint.reporterId !== user.id) {
        return fail("Only the reporter or assigned official can attach evidence updates.", 403);
      }
    } else {
      assertJurisdiction(user, complaint);
    }

    const stage = user.role === "CITIZEN" ? "EVIDENCE" : "INVESTIGATION";
    const noteText =
      parsed.note?.trim() ||
      (user.role === "CITIZEN"
        ? "Citizen uploaded follow-up evidence media."
        : "Department official uploaded follow-up inspection media.");

    const updated = await prisma.$transaction(async (tx) => {
      const attached = await tx.complaintMedia.updateMany({
        where: {
          id: { in: parsed.mediaIds },
          uploadedById: user.id,
          complaintId: null,
        },
        data: {
          complaintId: complaint.id,
          stage,
        },
      });

      if (attached.count === 0) {
        throw new Error("No valid unattached media files found for your account.");
      }

      await tx.complaintStatusHistory.create({
        data: {
          complaintId: complaint.id,
          fromStatus: complaint.status,
          toStatus: complaint.status,
          changedById: user.id,
          actorRole: user.role,
          note: `${noteText} (${attached.count} file${attached.count > 1 ? "s" : ""})`,
          isSystemGenerated: false,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          actorRole: user.role,
          action: "COMPLAINT_EVIDENCE_ADDED",
          entityType: "Complaint",
          entityId: complaint.id,
          metadata: { count: attached.count, note: noteText },
          ipHash: hashIp(ip),
        },
      });

      return attached.count;
    });

    if (user.id !== complaint.reporterId) {
      await notifyUser({
        userId: complaint.reporterId,
        complaintId: complaint.id,
        type: "STATUS_UPDATE",
        title: `New Official Media on ${complaint.complaintCode}`,
        body: noteText,
      });
    } else if (complaint.departmentId) {
      await notifyDepartmentOfficers({
        departmentId: complaint.departmentId,
        wardId: complaint.wardId,
        complaintId: complaint.id,
        type: "STATUS_UPDATE",
        title: `Follow-Up Evidence on ${complaint.complaintCode}`,
        body: noteText,
      });
    }

    return ok({ attachedCount: updated }, undefined, 201);
  } catch (err) {
    if (err instanceof Error && err.message.includes("No valid unattached media")) {
      return fail(err.message, 400);
    }
    return handleApiError(err);
  }
}
