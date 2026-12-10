import { NextResponse } from "next/server";
import { z } from "zod";
import { login } from "@/services/auth/login";
import { AppError } from "@/lib/errors";

const bodySchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(128),
});

export async function POST(request: Request) {
  try {
    const json = await request.json();
    const body = bodySchema.parse(json);
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
    const result = await login({ ...body, ipAddress: ip });
    return NextResponse.json({ data: result });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json(err.toJSON(), { status: err.status });
    }
    if (err instanceof z.ZodError) {
      const fieldErrors: Record<string, string[]> = {};
      for (const issue of err.issues) {
        const key = issue.path.join(".") || "_";
        fieldErrors[key] = fieldErrors[key] ?? [];
        fieldErrors[key]!.push(issue.message);
      }
      const e = new AppError("VALIDATION", "Invalid input", 400, fieldErrors);
      return NextResponse.json(e.toJSON(), { status: 400 });
    }
    console.error(err);
    const msg =
      err instanceof Error && err.message.startsWith("Invalid environment:")
        ? "Server configuration error. Check DATABASE_URL and AUTH_SECRET in Vercel."
        : "Something went wrong";
    const e = new AppError("INTERNAL", msg, 500);
    return NextResponse.json(e.toJSON(), { status: 500 });
  }
}
