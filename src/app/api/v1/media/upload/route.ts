import { NextRequest } from "next/server";
import { prisma } from "@/server/db/prisma";
import { checkRateLimit } from "@/server/security/rate-limit";
import { assertSameOrigin, requireAuth } from "@/server/security/session";
import { saveValidatedUpload } from "@/server/security/upload";
import { fail, handleApiError, ok } from "@/server/security/api-helpers";

export async function POST(req: NextRequest) {
  try {
    if (!assertSameOrigin(req)) return fail("Invalid request origin.", 403);
    const user = await requireAuth();

    const rl = await checkRateLimit(`media:upload:${user.id}`, 30, 10 * 60 * 1000);
    if (!rl.allowed) return fail("Upload rate limit exceeded. Try again shortly.", 429);

    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return fail("No file uploaded.", 400);
    }
    const isPrivate = formData.get("isPrivate") === "true";

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const saved = await saveValidatedUpload(buffer, file.name, { isPrivate });
    const media = await prisma.complaintMedia.create({
      data: {
        uploadedById: user.id,
        mimeType: saved.mimeType,
        fileSizeBytes: saved.fileSizeBytes,
        storageKey: saved.storageKey,
        originalFilename: saved.originalFilename,
        isPrivate: saved.isPrivate,
      },
      select: {
        id: true,
        mimeType: true,
        fileSizeBytes: true,
        originalFilename: true,
        isPrivate: true,
        createdAt: true,
      },
    });

    return ok({ media, url: `/api/v1/media/${media.id}` }, undefined, 201);
  } catch (err) {
    if (err instanceof Error && err.message.includes("Unsupported")) {
      return fail(err.message, 400);
    }
    if (err instanceof Error && err.message.includes("exceeds maximum")) {
      return fail(err.message, 413);
    }
    return handleApiError(err);
  }
}
