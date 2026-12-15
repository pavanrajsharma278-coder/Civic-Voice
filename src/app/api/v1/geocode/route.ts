import { NextRequest } from "next/server";
import { BENGALURU_AREAS } from "@/lib/constants";
import { getEnv } from "@/lib/env";
import { handleApiError, ok } from "@/server/security/api-helpers";

export async function GET(req: NextRequest) {
  try {
    const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
    if (!q) {
      return ok({
        results: BENGALURU_AREAS.map((a) => ({
          name: a.name,
          label: `${a.name} (Ward ${a.wardNumber}, ${a.zone} Zone)`,
          lat: a.lat,
          lng: a.lng,
          source: "local_ward_directory",
        })),
      });
    }

    const lower = q.toLowerCase();
    const localMatches = BENGALURU_AREAS.filter(
      (a) =>
        a.name.toLowerCase().includes(lower) ||
        a.zone.toLowerCase().includes(lower) ||
        String(a.wardNumber) === lower
    ).map((a) => ({
      name: a.name,
      label: `${a.name}, Bengaluru (Ward ${a.wardNumber})`,
      lat: a.lat,
      lng: a.lng,
      source: "local_ward_directory",
    }));

    if (localMatches.length > 0) {
      return ok({ results: localMatches });
    }

    // Fallback to OpenStreetMap Nominatim scoped to Bengaluru
    const env = getEnv();
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(
        `${q}, Bengaluru, Karnataka, India`
      )}`;
      const res = await fetch(url, {
        headers: { "User-Agent": env.nominatimUserAgent },
        signal: AbortSignal.timeout(3500),
      });
      if (res.ok) {
        const raw = (await res.json()) as Array<{
          display_name: string;
          lat: string;
          lon: string;
        }>;
        return ok({
          results: raw.map((r) => ({
            name: r.display_name.split(",")[0],
            label: r.display_name,
            lat: Number(r.lat),
            lng: Number(r.lon),
            source: "openstreetmap_nominatim",
          })),
        });
      }
    } catch {
      // Offline / rate-limited fallback gracefully returns empty list
    }

    return ok({ results: [] });
  } catch (err) {
    return handleApiError(err);
  }
}
