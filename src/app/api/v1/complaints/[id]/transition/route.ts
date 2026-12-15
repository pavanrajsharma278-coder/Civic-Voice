import { NextRequest } from "next/server";
import type { ComplaintStatus } from "@prisma/client";
import { transitionComplaintSchema } from "@/lib/validators/complaint";
import {
  assertSameOrigin,
  getClientIp,
  requireAuth,
} from "@/server/security/session";
import { hashIp } from "@/server/security/crypto";
import { transitionComplaintStatus } from "@/server/services/lifecycle";
import { fail, handleApiError, ok } from "@/server/security/api-helpers";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!assertSameOrigin(req)) return fail("Invalid request origin.", 403);
    const user = await requireAuth();
    const { id } = await context.params;
    const parsed = transitionComplaintSchema.parse(await req.json());
    const ip = await getClientIp(req);

    const updated = await transitionComplaintStatus({
      complaintId: id,
      toStatus: parsed.toStatus as ComplaintStatus,
      actor: user,
      note: parsed.note,
      assignedOfficerId: parsed.assignedOfficerId,
      assignedContractorId: parsed.assignedContractorId,
      projectId: parsed.projectId,
      workInstructions: parsed.workInstructions,
      workDeadlineHours: parsed.workDeadlineHours,
      mediaIds: parsed.mediaIds,
      ipHash: hashIp(ip),
    });

    return ok({ complaint: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
