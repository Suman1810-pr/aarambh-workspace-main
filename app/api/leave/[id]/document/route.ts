import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getLeaveDocumentForDownload } from "@/services/leave/crud";
import { readUploadedFile } from "@/lib/files/storage";
import { AppError } from "@/lib/errors";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  try {
    const file = await getLeaveDocumentForDownload(user, id);
    const bytes = await readUploadedFile(file.id, file.storageKey);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": file.mimeType,
        "Content-Disposition": `attachment; filename="${file.originalName.replace(/"/g, "")}"`,
      },
    });
  } catch (e) {
    if (e instanceof AppError) {
      return NextResponse.json({ error: e.message, code: e.code }, { status: e.status });
    }
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
}
