import { NextRequest } from "next/server";
import { assertSameOrigin, requireRole } from "@/server/security/session";
import { processDispatchRecord, processDueDispatches } from "@/server/services/routing";
import { fail, handleApiError, ok } from "@/server/security/api-helpers";

export async function POST(req: NextRequest) {
  try {
    if (!assertSameOrigin(req)) return fail("Invalid request origin.", 403);
    await requireRole(["PLATFORM_ADMIN", "DEPARTMENT_ADMIN"]);

    const body = await req.json().catch(() => ({}));
    if (typeof body.dispatchId === "string") {
      const result = await processDispatchRecord(body.dispatchId);
      return ok({ record: result });
    }

    const processed = await processDueDispatches();
    return ok({ retriedCount: processed.length });
  } catch (err) {
    return handleApiError(err);
  }
}
