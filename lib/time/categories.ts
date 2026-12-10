/** Productive-hour helpers for reports, My Day ring, and category rules. */

export const TIME_CATEGORY_KEYS = [
  "productive",
  "internal_meeting",
  "training",
  "administrative",
  "other_approved",
  "break",
] as const;

export type TimeCategoryKey = (typeof TIME_CATEGORY_KEYS)[number];

export const TIME_CATEGORY_DEFS: {
  key: TimeCategoryKey;
  name: string;
  isProductive: boolean;
  requiresTask: boolean;
}[] = [
  { key: "productive", name: "Productive work", isProductive: true, requiresTask: true },
  {
    key: "internal_meeting",
    name: "Internal meeting",
    isProductive: true,
    requiresTask: false,
  },
  { key: "training", name: "Training", isProductive: true, requiresTask: false },
  {
    key: "administrative",
    name: "Administrative",
    isProductive: true,
    requiresTask: false,
  },
  {
    key: "other_approved",
    name: "Other approved",
    isProductive: true,
    requiresTask: false,
  },
  { key: "break", name: "Break", isProductive: false, requiresTask: false },
];

export function isProductiveCategory(cat: {
  key?: string;
  isProductive?: boolean;
}): boolean {
  if (typeof cat.isProductive === "boolean") return cat.isProductive;
  return cat.key !== "break";
}

export const EXPECTED_DAILY_HOURS_KEY = "timesheet.expectedDailyHours";
export const DEFAULT_EXPECTED_DAILY_HOURS = 8;
