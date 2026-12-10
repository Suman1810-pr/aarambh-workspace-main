import { detectMimeFromBuffer } from "@/lib/files/magic";

/**
 * Re-encode image uploads to strip EXIF / polyglot payloads.
 * Uses sharp when available; otherwise returns original buffer after magic check.
 */
export async function hardenUploadBuffer(buf: Buffer): Promise<{
  buffer: Buffer;
  mimeType: string;
  extension: string;
}> {
  const detected = detectMimeFromBuffer(buf);
  if (detected.kind !== "image") {
    return { buffer: buf, mimeType: detected.mimeType, extension: detected.extension };
  }

  try {
    const sharp = (await import("sharp")).default;
    const out = await sharp(buf)
      .rotate()
      .toFormat(detected.extension === "png" ? "png" : "jpeg", { quality: 90 })
      .toBuffer();
    const mimeType = detected.extension === "png" ? "image/png" : "image/jpeg";
    const extension = detected.extension === "png" ? "png" : "jpg";
    return { buffer: out, mimeType, extension };
  } catch {
    // sharp missing or decode failed — keep original after magic allow-list
    return { buffer: buf, mimeType: detected.mimeType, extension: detected.extension };
  }
}
