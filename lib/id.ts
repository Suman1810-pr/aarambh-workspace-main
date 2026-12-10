import { ulid } from "ulid";

export function newId(): string {
  return ulid();
}

/** Generate the next sequential code like `PRJ-001` or `AG-023` without colliding on deleted gaps. */
export function nextSeqCode(prefix: string, existingCodes: string[], pad = 3): string {
  const re = new RegExp(`^${prefix}-(\\d+)$`);
  let maxSeq = 0;
  for (const code of existingCodes) {
    const m = re.exec(code);
    if (m) maxSeq = Math.max(maxSeq, Number(m[1]));
  }
  return `${prefix}-${String(maxSeq + 1).padStart(pad, "0")}`;
}
