import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { put } from "@vercel/blob";
import { getEnv } from "@/lib/env";

export type DetectedFileType = {
  mimeType: string;
  extension: string;
  kind: "image" | "video";
};

export function detectMagicBytes(buffer: Buffer): DetectedFileType | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: "image/jpeg", extension: "jpg", kind: "image" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { mimeType: "image/png", extension: "png", kind: "image" };
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { mimeType: "image/webp", extension: "webp", kind: "image" };
  }

  // MP4 / MOV: ....ftyp
  if (buffer.subarray(4, 8).toString("ascii") === "ftyp") {
    return { mimeType: "video/mp4", extension: "mp4", kind: "video" };
  }

  // WebM: 1A 45 DF A3
  if (
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    return { mimeType: "video/webm", extension: "webm", kind: "video" };
  }

  return null;
}

export async function saveValidatedUpload(buffer: Buffer, originalName: string) {
  const env = getEnv();
  const detected = detectMagicBytes(buffer);
  if (!detected) {
    throw new Error(
      "Unsupported or invalid file signature. Allowed formats: JPEG, PNG, WebP, MP4, WebM."
    );
  }

  const maxSize =
    detected.kind === "image" ? env.maxImageSizeBytes : env.maxVideoSizeBytes;
  if (buffer.byteLength > maxSize) {
    throw new Error(
      `File exceeds maximum allowed size (${Math.round(maxSize / (1024 * 1024))} MB).`
    );
  }

  const filenameKey = `${crypto.randomUUID()}.${detected.extension}`;

  if (env.storageDriver === "vercel-blob" || env.blobToken) {
    if (!env.blobToken) {
      throw new Error(
        "Vercel Blob storage is selected but BLOB_READ_WRITE_TOKEN is not configured."
      );
    }
    const blob = await put(`uploads/${filenameKey}`, buffer, {
      access: "public",
      contentType: detected.mimeType,
      token: env.blobToken,
    });
    return {
      storageKey: blob.url,
      mimeType: detected.mimeType,
      fileSizeBytes: buffer.byteLength,
      originalFilename: path.basename(originalName).slice(0, 120),
    };
  }

  if (env.isVercel) {
    throw new Error(
      "Local disk uploads are disabled on Vercel because serverless storage is temporary. Connect a free Vercel Blob store (BLOB_READ_WRITE_TOKEN)."
    );
  }

  const baseDir = path.resolve(process.cwd(), env.localUploadDir);
  await fs.mkdir(baseDir, { recursive: true });
  await fs.writeFile(path.join(baseDir, filenameKey), buffer);

  return {
    storageKey: filenameKey,
    mimeType: detected.mimeType,
    fileSizeBytes: buffer.byteLength,
    originalFilename: path.basename(originalName).slice(0, 120),
  };
}

export async function readStoredMedia(storageKey: string): Promise<Buffer | null> {
  if (storageKey.startsWith("https://")) {
    try {
      const res = await fetch(storageKey);
      if (!res.ok) return null;
      return Buffer.from(await res.arrayBuffer());
    } catch {
      return null;
    }
  }

  const safeKey = path.basename(storageKey);
  if (safeKey !== storageKey) return null;
  const env = getEnv();

  const uploadPath = path.resolve(process.cwd(), env.localUploadDir, safeKey);
  try {
    return await fs.readFile(uploadPath);
  } catch {
    // Also check seeded demo assets directory
    const demoPath = path.resolve(process.cwd(), "storage", "demo", safeKey);
    try {
      return await fs.readFile(demoPath);
    } catch {
      return null;
    }
  }
}
