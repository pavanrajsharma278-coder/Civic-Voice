import { NextRequest } from "next/server";
import { z } from "zod";
import { assertSameOrigin, getClientIp, requireRole } from "@/server/security/session";
import { hashIp } from "@/server/security/crypto";
import {
  processDispatchRecord,
  processDueDispatches,
  recordGovernmentAcknowledgement,
  recordManualGovernmentForwarding,
} from "@/server/services/routing";
import { fail, handleApiError, ok } from "@/server/security/api-helpers";

const dispatchActionSchema = z.object({
  action: z.enum(["RETRY", "MANUAL_FORWARD", "RECORD_ACKNOWLEDGEMENT"]).default("RETRY"),
  dispatchId: z.string().min(1).optional(),
  targetPortal: z.string().trim().min(2).max(160).optional(),
  externalReferenceId: z.string().trim().min(2).max(120).optional(),
  note: z.string().trim().max(600).optional(),
  acknowledgementNote: z.string().trim().min(3).max(600).optional(),
});

export async function POST(req: NextRequest) {
  try {
    if (!assertSameOrigin(req)) return fail("Invalid request origin.", 403);
    const actor = await requireRole(["PLATFORM_ADMIN", "DEPARTMENT_ADMIN", "OFFICER"]);
    const raw = await req.json().catch(() => ({}));
    const parsed = dispatchActionSchema.parse(raw);
    const ipHash = hashIp(await getClientIp(req));

    if (parsed.action === "MANUAL_FORWARD") {
      if (!parsed.dispatchId || !parsed.targetPortal || !parsed.externalReferenceId) {
        return fail("dispatchId, targetPortal, and externalReferenceId are required.", 400);
      }
      const record = await recordManualGovernmentForwarding({
        dispatchId: parsed.dispatchId,
        actor,
        targetPortal: parsed.targetPortal,
        externalReferenceId: parsed.externalReferenceId,
        note: parsed.note,
        ipHash,
      });
      return ok({ record });
    }

    if (parsed.action === "RECORD_ACKNOWLEDGEMENT") {
      if (!parsed.dispatchId || !parsed.acknowledgementNote) {
        return fail("dispatchId and acknowledgementNote are required.", 400);
      }
      const record = await recordGovernmentAcknowledgement({
        dispatchId: parsed.dispatchId,
        actor,
        acknowledgementNote: parsed.acknowledgementNote,
        externalReferenceId: parsed.externalReferenceId,
        ipHash,
      });
      return ok({ record });
    }

    if (actor.role === "OFFICER") {
      return fail("Only admins may trigger dispatch queue retries.", 403);
    }

    if (parsed.dispatchId) {
      const result = await processDispatchRecord(parsed.dispatchId);
      return ok({ record: result });
    }

    const processed = await processDueDispatches();
    return ok({ retriedCount: processed.length });
  } catch (err) {
    return handleApiError(err);
  }
}
