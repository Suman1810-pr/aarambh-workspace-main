import fs from "node:fs/promises";
import path from "node:path";
import type { Prisma } from "@/generated/prisma/client";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";

function isServerlessFs(): boolean {
  return process.env.VERCEL === "1" || process.env.VERCEL === "true";
}

type BlobClient = Pick<Prisma.TransactionClient, "fileAssetBlob">;

/**
 * Persist uploaded file bytes.
 * On Vercel serverless (ephemeral/read-only FS), store in FileAssetBlob in MySQL.
 * On local/CloudPanel, write under UPLOAD_DIR on disk.
 */
export async function saveUploadedFile(
  fileAssetId: string,
  storageKey: string,
  bytes: Buffer,
  client: BlobClient = prisma,
): Promise<void> {
  if (isServerlessFs()) {
    const content = Uint8Array.from(bytes);
    await client.fileAssetBlob.upsert({
      where: { fileAssetId },
      create: { fileAssetId, content },
      update: { content },
    });
    return;
  }

  const absPath = path.resolve(env.UPLOAD_DIR, storageKey);
  await fs.mkdir(path.dirname(absPath), { recursive: true });
  await fs.writeFile(absPath, bytes);
}

/** Read uploaded file bytes from FileAssetBlob if present, otherwise from UPLOAD_DIR. */
export async function readUploadedFile(
  fileAssetId: string,
  storageKey: string,
): Promise<Buffer> {
  const blob = await prisma.fileAssetBlob.findUnique({
    where: { fileAssetId },
    select: { content: true },
  });
  if (blob) {
    return Buffer.from(blob.content);
  }
  const absPath = path.resolve(env.UPLOAD_DIR, storageKey);
  return fs.readFile(absPath);
}
