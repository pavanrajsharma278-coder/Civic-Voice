import { getCurrentUser } from "@/server/security/session";
import { ok } from "@/server/security/api-helpers";

export async function GET() {
  const user = await getCurrentUser();
  return ok({ user });
}
