import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { readStoredMedia } from "@/server/security/upload";
import { getCurrentUser } from "@/server/security/session";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const media = await prisma.complaintMedia.findUnique({
    where: { id },
    include: { complaint: { select: { isHidden: true, reporterId: true } } },
  });

  if (!media) {
    return new NextResponse("Not Found", { status: 404 });
  }

  if (media.complaint?.isHidden) {
    const user = await getCurrentUser();
    if (!user || (user.role !== "PLATFORM_ADMIN" && user.id !== media.complaint.reporterId)) {
      return new NextResponse("Forbidden", { status: 403 });
    }
  }

  if (media.storageKey.startsWith("https://")) {
    return NextResponse.redirect(media.storageKey, {
      status: 307,
      headers: {
        "Cache-Control": "public, max-age=86400",
      },
    });
  }

  const buffer = await readStoredMedia(media.storageKey);
  if (!buffer) {
    return new NextResponse("File Missing", { status: 404 });
  }

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": media.mimeType,
      "Content-Length": String(buffer.byteLength),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
