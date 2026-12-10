"use server";

import { runFormAction } from "@/lib/actions/run-form-action";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { AppError } from "@/lib/errors";
import {
  checkIn,
  checkOut,
  requestCorrection,
  decideCorrection,
} from "@/services/attendance/crud";
import {
  createPolicyVersion,
  upsertHoliday,
  deleteHoliday,
  upsertSpecialWorkingDay,
  deleteSpecialWorkingDay,
} from "@/services/attendance/policy";
import { parseWorkDate } from "@/lib/attendance/status";

export async function checkInAction() {
  await runFormAction("/attendance", async () => {
    const user = await requireUser();
    await checkIn(user);
    revalidatePath("/attendance");
    revalidatePath("/my-day");
    revalidatePath("/dashboard");
  });
}

export async function checkOutAction() {
  await runFormAction("/attendance", async () => {
    const user = await requireUser();
    await checkOut(user);
    revalidatePath("/attendance");
    revalidatePath("/my-day");
    revalidatePath("/dashboard");
  });
}

export async function requestCorrectionAction(formData: FormData) {
  await runFormAction("/attendance", async () => {
    const user = await requireUser();
    const parsed = z
      .object({
        workDate: z.string().min(1),
        proposedCheckInAt: z.string().optional(),
        proposedCheckOutAt: z.string().optional(),
        reason: z.string().min(1),
      })
      .parse({
        workDate: formData.get("workDate"),
        proposedCheckInAt: String(formData.get("proposedCheckInAt") ?? "") || undefined,
        proposedCheckOutAt: String(formData.get("proposedCheckOutAt") ?? "") || undefined,
        reason: formData.get("reason"),
      });
    const proposedCheckInAt = parsed.proposedCheckInAt
      ? new Date(parsed.proposedCheckInAt)
      : null;
    if (proposedCheckInAt && Number.isNaN(proposedCheckInAt.getTime())) {
      throw new AppError("INVALID_DATE", "Check-in time is invalid", 400);
    }
    const proposedCheckOutAt = parsed.proposedCheckOutAt
      ? new Date(parsed.proposedCheckOutAt)
      : null;
    if (proposedCheckOutAt && Number.isNaN(proposedCheckOutAt.getTime())) {
      throw new AppError("INVALID_DATE", "Check-out time is invalid", 400);
    }
    await requestCorrection(user, {
      workDate: parseWorkDate(parsed.workDate),
      proposedCheckInAt,
      proposedCheckOutAt,
      reason: parsed.reason,
    });
    revalidatePath("/attendance");
  });
}

export async function decideCorrectionAction(formData: FormData) {
  await runFormAction("/attendance", async () => {
    const user = await requireUser();
    const id = String(formData.get("id") ?? "");
    const decision = String(formData.get("decision") ?? "") as "approved" | "rejected";
    const decisionNote = String(formData.get("decisionNote") ?? "") || undefined;
    await decideCorrection(user, { id, decision, decisionNote });
    revalidatePath("/attendance");
  });
}

export async function createPolicyAction(formData: FormData) {
  await runFormAction("/settings/attendance", async () => {
    const user = await requireUser();
    const weekdaysRaw = String(formData.get("weekdays") ?? "1,2,3,4,5,6");
    const weekdays = weekdaysRaw
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
    const expectedHours = Number(formData.get("expectedHours") ?? 8);
    const graceMinutes = Number(formData.get("graceMinutes") ?? 15);
    const breakMinutes = Number(formData.get("breakMinutes") ?? 30);
    const halfDayThresholdHours = Number(formData.get("halfDayThresholdHours") ?? 4);
    if (
      !Number.isFinite(expectedHours) ||
      !Number.isFinite(graceMinutes) ||
      !Number.isFinite(breakMinutes) ||
      !Number.isFinite(halfDayThresholdHours)
    ) {
      throw new AppError("VALIDATION", "Policy hour and minute values must be valid numbers", 400);
    }
    await createPolicyVersion(user, {
      effectiveFrom: parseWorkDate(String(formData.get("effectiveFrom"))),
      effectiveTo: formData.get("effectiveTo")
        ? parseWorkDate(String(formData.get("effectiveTo")))
        : null,
      startTime: String(formData.get("startTime") ?? "09:30"),
      endTime: String(formData.get("endTime") ?? "18:00"),
      expectedHours,
      graceMinutes,
      breakMinutes,
      halfDayThresholdHours,
      weekdays,
    });
    revalidatePath("/settings/attendance");
  });
}

export async function upsertHolidayAction(formData: FormData) {
  await runFormAction("/attendance", async () => {
    const user = await requireUser();
    await upsertHoliday(user, {
      holidayDate: parseWorkDate(String(formData.get("holidayDate"))),
      name: String(formData.get("name") ?? ""),
      isOptional: formData.get("isOptional") === "on",
    });
    revalidatePath("/settings/attendance");
  });
}

export async function deleteHolidayAction(formData: FormData) {
  await runFormAction("/attendance", async () => {
    const user = await requireUser();
    await deleteHoliday(user, String(formData.get("id") ?? ""));
    revalidatePath("/settings/attendance");
  });
}

export async function upsertSpecialDayAction(formData: FormData) {
  await runFormAction("/attendance", async () => {
    const user = await requireUser();
    await upsertSpecialWorkingDay(user, {
      workDate: parseWorkDate(String(formData.get("workDate"))),
      note: String(formData.get("note") ?? "") || undefined,
    });
    revalidatePath("/settings/attendance");
  });
}

export async function deleteSpecialDayAction(formData: FormData) {
  await runFormAction("/attendance", async () => {
    const user = await requireUser();
    await deleteSpecialWorkingDay(user, String(formData.get("id") ?? ""));
    revalidatePath("/settings/attendance");
  });
}
