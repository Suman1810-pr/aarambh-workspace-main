import { cn } from "@/lib/utils";

const GRADES = {
  "A+": { name: "Outstanding", token: "aplus" },
  A: { name: "Excellent", token: "a" },
  B: { name: "Good", token: "b" },
  C: { name: "Fair", token: "c" },
  D: { name: "Needs work", token: "d" },
} as const;

export type GradeLetter = keyof typeof GRADES;

export function GradeBadge({
  grade,
  className,
}: {
  grade: GradeLetter;
  className?: string;
}) {
  const meta = GRADES[grade];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border px-2 h-7 text-xs font-medium",
        className,
      )}
      style={{
        color: `var(--grade-${meta.token}-fg)`,
        background: `var(--grade-${meta.token}-bg)`,
        borderColor: `var(--grade-${meta.token}-border)`,
      }}
    >
      <span className="font-mono font-semibold">{grade}</span>
      <span>{meta.name}</span>
    </span>
  );
}
