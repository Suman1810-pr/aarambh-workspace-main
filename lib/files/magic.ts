import { createHash } from "node:crypto";
import { AppError } from "@/lib/errors";

export type DetectedFile = {
  mimeType: string;
  extension: string;
  kind: "image" | "pdf" | "document";
};

/** Detect MIME from magic bytes — never trust the client extension alone. */
export function detectMimeFromBuffer(buf: Buffer): DetectedFile {
  if (buf.length < 4) {
    throw new AppError("INVALID_FILE", "File too small or empty", 400);
  }
  // PNG
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return { mimeType: "image/png", extension: "png", kind: "image" };
  }
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mimeType: "image/jpeg", extension: "jpg", kind: "image" };
  }
  // GIF
  if (buf.subarray(0, 6).toString("ascii") === "GIF87a" ||
      buf.subarray(0, 6).toString("ascii") === "GIF89a") {
    return { mimeType: "image/gif", extension: "gif", kind: "image" };
  }
  // WEBP (RIFF....WEBP)
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.length >= 12 &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { mimeType: "image/webp", extension: "webp", kind: "image" };
  }
  // PDF
  if (buf.subarray(0, 5).toString("ascii") === "%PDF-") {
    return { mimeType: "application/pdf", extension: "pdf", kind: "pdf" };
  }
  // ZIP-based Office (docx) — PK
  if (buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 0x03 || buf[2] === 0x05 || buf[2] === 0x07)) {
    return {
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      extension: "docx",
      kind: "document",
    };
  }

  throw new AppError(
    "INVALID_FILE",
    "Unrecognized or disallowed file type (magic bytes do not match a supported format)",
    400,
  );
}

/** Reject when client filename extension contradicts detected type. */
export function assertExtensionMatches(
  originalName: string,
  detected: DetectedFile,
) {
  const ext = originalName.includes(".")
    ? originalName.split(".").pop()!.toLowerCase()
    : "";
  const allowed =
    detected.extension === "jpg"
      ? new Set(["jpg", "jpeg"])
      : new Set([detected.extension]);
  // Also allow .png claimed as screenshot when detected png, etc.
  if (ext && !allowed.has(ext)) {
    // Fake extension: e.g. evil.exe renamed to .png but magic is not png — already failed detect.
    // Or text file named .png — detect fails.
    // If magic says png but name is .txt — reject mismatch.
    throw new AppError(
      "EXTENSION_MISMATCH",
      `File extension .${ext} does not match detected type ${detected.mimeType}`,
      400,
    );
  }
}

export function sha256Hex(buf: Buffer): string {
  return createHash("sha256").update(buf).digest("hex");
}
