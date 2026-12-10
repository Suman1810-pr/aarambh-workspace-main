import { prisma } from "@/lib/prisma";
import { newId } from "@/lib/id";
import { withAudit } from "@/lib/audit";
import { can, type AuthUser } from "@/lib/permissions/can";
import { AppError, forbidden } from "@/lib/errors";
import { hashPassword } from "@/lib/auth/password";
import type { RoleKey } from "@/lib/permissions/keys";

export type CsvEmployeeRow = {
  employeeCode: string;
  fullName: string;
  email: string;
  departmentCode: string;
  designationName: string;
  joiningDate: string;
  role?: RoleKey | "";
  mobile?: string;
};

export type ImportResult = {
  dryRun: boolean;
  created: number;
  skipped: number;
  errors: { line: number; message: string }[];
  preview: CsvEmployeeRow[];
};

function parseCsv(text: string): string[][] {
  const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n").filter((l) => l.trim());
  return lines.map((line) => {
    const cells: string[] = [];
    let cur = "";
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]!;
      if (ch === '"') {
        inQ = !inQ;
        continue;
      }
      if (ch === "," && !inQ) {
        cells.push(cur.trim());
        cur = "";
        continue;
      }
      cur += ch;
    }
    cells.push(cur.trim());
    return cells;
  });
}

const HEADER = [
  "employeeCode",
  "fullName",
  "email",
  "departmentCode",
  "designationName",
  "joiningDate",
  "role",
  "mobile",
] as const;

export function parseEmployeeCsv(text: string): { rows: CsvEmployeeRow[]; errors: ImportResult["errors"] } {
  const table = parseCsv(text);
  const errors: ImportResult["errors"] = [];
  if (table.length < 2) {
    return { rows: [], errors: [{ line: 1, message: "CSV needs a header and at least one data row" }] };
  }
  const header = table[0]!.map((h) => h.replace(/^\uFEFF/, ""));
  for (const required of ["employeeCode", "fullName", "email", "departmentCode", "designationName", "joiningDate"]) {
    if (!header.includes(required)) {
      errors.push({ line: 1, message: `Missing column ${required}` });
    }
  }
  if (errors.length) return { rows: [], errors };

  const idx = (name: string) => header.indexOf(name);
  const rows: CsvEmployeeRow[] = [];
  for (let i = 1; i < table.length; i++) {
    const cells = table[i]!;
    const row: CsvEmployeeRow = {
      employeeCode: cells[idx("employeeCode")] ?? "",
      fullName: cells[idx("fullName")] ?? "",
      email: (cells[idx("email")] ?? "").toLowerCase(),
      departmentCode: cells[idx("departmentCode")] ?? "",
      designationName: cells[idx("designationName")] ?? "",
      joiningDate: cells[idx("joiningDate")] ?? "",
      role: (cells[idx("role")] ?? "") as RoleKey | "",
      mobile: cells[idx("mobile")] || undefined,
    };
    if (!row.employeeCode || !row.fullName || !row.email) {
      errors.push({ line: i + 1, message: "employeeCode, fullName, email are required" });
      continue;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.joiningDate)) {
      errors.push({ line: i + 1, message: "joiningDate must be YYYY-MM-DD" });
      continue;
    }
    rows.push(row);
  }
  return { rows, errors };
}

export async function importEmployeesCsv(
  user: AuthUser,
  text: string,
  opts: { dryRun: boolean; createUsers?: boolean; tempPassword?: string },
): Promise<ImportResult> {
  if (!can(user, "employee:create")) throw forbidden();

  const { rows, errors } = parseEmployeeCsv(text);
  if (errors.length) {
    return { dryRun: opts.dryRun, created: 0, skipped: 0, errors, preview: rows.slice(0, 20) };
  }

  let created = 0;
  let skipped = 0;
  const runErrors: ImportResult["errors"] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    const line = i + 2;
    const existing = await prisma.employee.findFirst({
      where: {
        OR: [{ employeeCode: row.employeeCode }, { email: row.email }],
        deletedAt: null,
      },
    });
    if (existing) {
      skipped += 1;
      continue;
    }

    const dept = await prisma.department.findUnique({ where: { code: row.departmentCode } });
    if (!dept) {
      runErrors.push({ line, message: `Unknown departmentCode ${row.departmentCode}` });
      continue;
    }
    let designation = await prisma.designation.findUnique({
      where: {
        departmentId_name: { departmentId: dept.id, name: row.designationName },
      },
    });
    if (!designation) {
      if (opts.dryRun) {
        runErrors.push({
          line,
          message: `Designation ${row.designationName} missing in ${row.departmentCode} (will create on commit if allowed)`,
        });
        continue;
      }
      designation = await prisma.designation.create({
        data: { id: newId(), departmentId: dept.id, name: row.designationName },
      });
    }

    if (opts.dryRun) {
      created += 1;
      continue;
    }

    const empId = newId();
    const joining = new Date(`${row.joiningDate}T00:00:00.000Z`);
    await withAudit(
      {
        actorUserId: user.id,
        action: "employee.import",
        entityType: "Employee",
        entityId: empId,
        after: { ...row },
      },
      async (tx) => {
        await tx.employee.create({
          data: {
            id: empId,
            employeeCode: row.employeeCode,
            fullName: row.fullName,
            email: row.email,
            mobile: row.mobile ?? null,
            joiningDate: joining,
            departmentId: dept.id,
            designationId: designation!.id,
            status: "active",
          },
        });
        if (opts.createUsers && row.role && ["employee", "team_leader", "management"].includes(row.role)) {
          const role = await tx.role.findUnique({ where: { key: row.role } });
          if (!role) throw new AppError("ROLE_MISSING", `Role ${row.role} missing`, 400);
          const password = opts.tempPassword || `Temp!${row.employeeCode.slice(-6)}Aa`;
          await tx.user.create({
            data: {
              id: newId(),
              email: row.email,
              passwordHash: await hashPassword(password),
              roleId: role.id,
              employeeId: empId,
              status: "active",
              mustChangePassword: true,
            },
          });
        }
      },
    );
    created += 1;
  }

  return {
    dryRun: opts.dryRun,
    created,
    skipped,
    errors: runErrors,
    preview: rows.slice(0, 20),
  };
}

export const EMPLOYEE_CSV_TEMPLATE = HEADER.join(",") + "\n";
