import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { readStoredMedia } from "@/server/security/upload";
import { assertJurisdiction, getCurrentUser } from "@/server/security/session";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const media = await prisma.complaintMedia.findUnique({
    where: { id },
    include: {
      complaint: {
        select: {
          isHidden: true,
          reporterId: true,
          departmentId: true,
          wardId: true,
          assignedOfficerId: true,
          assignedContractorId: true,
        },
      },
    },
  });

  if (!media) {
    return new NextResponse("Not Found", { status: 404 });
  }

  const requiresAuth = Boolean(media.isPrivate || media.complaint?.isHidden);
  if (requiresAuth) {
    const user = await getCurrentUser();
    if (!user) {
      return new NextResponse("Unauthorized", { status: 401 });
    }
    const isOwner = user.id === media.uploadedById || user.id === media.complaint?.reporterId;
    let hasOfficialAccess = user.role === "PLATFORM_ADMIN";
    if (!hasOfficialAccess && !media.complaint?.isHidden && media.complaint) {
      try {
        assertJurisdiction(user, media.complaint);
        hasOfficialAccess = true;
      } catch {
        hasOfficialAccess = false;
      }
    }
    if (!isOwner && !hasOfficialAccess) {
      return new NextResponse("Forbidden", { status: 403 });
    }
  }

  if (!requiresAuth && media.storageKey.startsWith("https://")) {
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
      "Cache-Control": requiresAuth ? "private, no-store" : "public, max-age=86400",
    },
  });
}
