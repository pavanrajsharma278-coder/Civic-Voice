import { NextRequest } from "next/server";
import { findSimilarComplaints } from "@/server/services/matching";
import { fail, handleApiError, ok } from "@/server/security/api-helpers";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const lat = Number(sp.get("lat"));
    const lng = Number(sp.get("lng"));
    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      return fail("Valid lat and lng query parameters are required.", 400);
    }

    const matches = await findSimilarComplaints({
      categorySlug: sp.get("category") ?? undefined,
      subcategory: sp.get("subcategory") ?? undefined,
      latitude: lat,
      longitude: lng,
      wardId: sp.get("wardId") ?? undefined,
      queryText: sp.get("q") ?? undefined,
      excludeComplaintId: sp.get("excludeId") ?? undefined,
      radiusMeters: sp.get("radius") ? Number(sp.get("radius")) : 3500,
    });

    return ok({ matches });
  } catch (err) {
    return handleApiError(err);
  }
}
