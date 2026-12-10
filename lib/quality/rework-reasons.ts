export const REWORK_REASON_CODES = [
  "employee_mistake",
  "requirement_not_followed",
  "poor_quality",
  "incomplete_work",
  "client_change",
  "management_change",
  "other",
] as const;

export type ReworkReasonCode = (typeof REWORK_REASON_CODES)[number];

export const REWORK_REASON_LABELS: Record<ReworkReasonCode, string> = {
  employee_mistake: "Employee mistake",
  requirement_not_followed: "Requirement not followed",
  poor_quality: "Poor quality",
  incomplete_work: "Incomplete work",
  client_change: "Client change",
  management_change: "Management change",
  other: "Other",
};

const EMPLOYEE_CAUSED_DEFAULT: ReadonlySet<ReworkReasonCode> = new Set([
  "employee_mistake",
  "requirement_not_followed",
  "poor_quality",
  "incomplete_work",
]);

const NEVER_EMPLOYEE_CAUSED: ReadonlySet<ReworkReasonCode> = new Set([
  "client_change",
  "management_change",
]);

export function isReworkReasonCode(v: string): v is ReworkReasonCode {
  return (REWORK_REASON_CODES as readonly string[]).includes(v);
}

/** Derive employeeCaused from reason; `other` requires explicit flag. */
export function classifyEmployeeCaused(
  code: ReworkReasonCode,
  otherEmployeeCaused?: boolean,
): boolean {
  if (NEVER_EMPLOYEE_CAUSED.has(code)) return false;
  if (EMPLOYEE_CAUSED_DEFAULT.has(code)) return true;
  // other
  if (typeof otherEmployeeCaused !== "boolean") {
    throw new Error("OTHER_FLAG_REQUIRED");
  }
  return otherEmployeeCaused;
}
