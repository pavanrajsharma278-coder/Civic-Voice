import { NextRequest } from "next/server";
import { getEnv } from "@/lib/env";
import { getPublicAnalytics } from "@/server/services/analytics";
import { handleApiError, ok } from "@/server/security/api-helpers";

export async function GET(req: NextRequest) {
  try {
    const param = req.nextUrl.searchParams.get("includeDemo");
    const includeDemo = param !== null ? param === "true" : getEnv().defaultIncludeDemo;
    const data = await getPublicAnalytics({ includeDemo });
    return ok(data);
  } catch (err) {
    return handleApiError(err);
  }
}
