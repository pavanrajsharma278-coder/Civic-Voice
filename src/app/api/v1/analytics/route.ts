import { NextRequest } from "next/server";
import { getPublicAnalytics } from "@/server/services/analytics";
import { handleApiError, ok } from "@/server/security/api-helpers";

export async function GET(req: NextRequest) {
  try {
    const includeDemo = req.nextUrl.searchParams.get("includeDemo") !== "false";
    const data = await getPublicAnalytics({ includeDemo });
    return ok(data);
  } catch (err) {
    return handleApiError(err);
  }
}
