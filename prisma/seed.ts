import "dotenv/config";
import path from "node:path";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../generated/prisma/client";
import { hashPassword } from "../lib/auth/password";
import { newId } from "../lib/id";
import { PERMISSIONS, ROLE_MATRIX, type RoleKey } from "../lib/permissions/keys";
import { mariaPoolConfig } from "../lib/prisma-mariadb";

const provider = process.env.DATABASE_PROVIDER || "sqlite";
const databaseUrl = process.env.DATABASE_URL || "file:./prisma/dev.db";
const prisma =
  provider === "sqlite"
    ? new PrismaClient({
        adapter: new PrismaBetterSqlite3({
          url: databaseUrl.startsWith("file:")
            ? path.resolve(process.cwd(), databaseUrl.replace(/^file:/, ""))
            : databaseUrl,
        }),
      })
    : new PrismaClient({ adapter: new PrismaMariaDb(mariaPoolConfig(databaseUrl)) });

const ROLE_NAMES: Record<RoleKey, string> = {
  super_admin: "Super Admin",
  management: "Management",
  team_leader: "Team Leader",
  employee: "Employee",
};

async function seedRolesAndPermissions() {
  const permissionIds = new Map<string, string>();
  for (const key of PERMISSIONS) {
    const id = newId();
    const row = await prisma.permission.upsert({
      where: { key },
      create: { id, key },
      update: {},
    });
    permissionIds.set(key, row.id);
  }

  const roleIds = new Map<RoleKey, string>();
  for (const key of Object.keys(ROLE_NAMES) as RoleKey[]) {
    const id = newId();
    const row = await prisma.role.upsert({
      where: { key },
      create: { id, key, name: ROLE_NAMES[key], isSystem: true },
      update: { name: ROLE_NAMES[key] },
    });
    roleIds.set(key, row.id);

    await prisma.rolePermission.deleteMany({ where: { roleId: row.id } });
    const grants = ROLE_MATRIX[key];
    for (const [perm, scope] of Object.entries(grants)) {
      const permissionId = permissionIds.get(perm);
      if (!permissionId || !scope) continue;
      await prisma.rolePermission.create({
        data: { roleId: row.id, permissionId, scope },
      });
    }
  }
  return roleIds;
}

async function seedDemoData(roleIds: Map<RoleKey, string>) {
  const webDept = await prisma.department.upsert({
    where: { code: "WEB" },
    create: { id: newId(), code: "WEB", name: "Web Development", isActive: true },
    update: { name: "Web Development", isActive: true },
  });
  const mktDept = await prisma.department.upsert({
    where: { code: "MKT" },
    create: { id: newId(), code: "MKT", name: "Digital Marketing", isActive: true },
    update: { name: "Digital Marketing", isActive: true },
  });

  const webDev = await prisma.designation.upsert({
    where: { departmentId_name: { departmentId: webDept.id, name: "Web Developer" } },
    create: { id: newId(), departmentId: webDept.id, name: "Web Developer" },
    update: {},
  });
  const engMgr = await prisma.designation.upsert({
    where: { departmentId_name: { departmentId: webDept.id, name: "Engineering Manager" } },
    create: { id: newId(), departmentId: webDept.id, name: "Engineering Manager" },
    update: {},
  });
  await prisma.designation.upsert({
    where: { departmentId_name: { departmentId: mktDept.id, name: "Marketing Executive" } },
    create: { id: newId(), departmentId: mktDept.id, name: "Marketing Executive" },
    update: {},
  });

  const passwordHash = await hashPassword("ChangeMe!123");

  async function upsertPerson(opts: {
    email: string;
    fullName: string;
    code: string;
    role: RoleKey;
    departmentId: string;
    designationId: string;
    joiningDate: string;
  }) {
    const employee =
      (await prisma.employee.findUnique({ where: { email: opts.email } })) ??
      (await prisma.employee.create({
        data: {
          id: newId(),
          employeeCode: opts.code,
          fullName: opts.fullName,
          email: opts.email,
          joiningDate: new Date(opts.joiningDate),
          departmentId: opts.departmentId,
          designationId: opts.designationId,
          status: "active",
        },
      }));

    await prisma.employeePosition.deleteMany({ where: { employeeId: employee.id } });
    await prisma.employeePosition.create({
      data: {
        id: newId(),
        employeeId: employee.id,
        departmentId: opts.departmentId,
        designationId: opts.designationId,
        status: "active",
        effectiveFrom: new Date(opts.joiningDate),
        changeReason: "Seed",
      },
    });

    const user =
      (await prisma.user.findUnique({ where: { email: opts.email } })) ??
      (await prisma.user.create({
        data: {
          id: newId(),
          email: opts.email,
          passwordHash,
          roleId: roleIds.get(opts.role)!,
          employeeId: employee.id,
          status: "active",
          mustChangePassword: false,
        },
      }));

    if (user.roleId !== roleIds.get(opts.role) || user.employeeId !== employee.id) {
      await prisma.user.update({
        where: { id: user.id },
        data: {
          roleId: roleIds.get(opts.role)!,
          employeeId: employee.id,
          passwordHash,
        },
      });
    }

    return employee;
  }

  const anita = await upsertPerson({
    email: "anita@aarambhgrow.local",
    fullName: "Anita Mehra",
    code: "AG-001",
    role: "management",
    departmentId: webDept.id,
    designationId: engMgr.id,
    joiningDate: "2022-01-10",
  });

  const kavya = await upsertPerson({
    email: "kavya@aarambhgrow.local",
    fullName: "Kavya Nair",
    code: "AG-002",
    role: "team_leader",
    departmentId: webDept.id,
    designationId: engMgr.id,
    joiningDate: "2023-03-01",
  });

  const rohan = await upsertPerson({
    email: "rohan@aarambhgrow.local",
    fullName: "Rohan Deshmukh",
    code: "AG-003",
    role: "employee",
    departmentId: webDept.id,
    designationId: webDev.id,
    joiningDate: "2024-06-15",
  });

  const mktExec = await prisma.designation.upsert({
    where: { departmentId_name: { departmentId: mktDept.id, name: "Marketing Executive" } },
    create: { id: newId(), departmentId: mktDept.id, name: "Marketing Executive" },
    update: {},
  });
  const mktLead = await prisma.designation.upsert({
    where: { departmentId_name: { departmentId: mktDept.id, name: "Marketing Lead" } },
    create: { id: newId(), departmentId: mktDept.id, name: "Marketing Lead" },
    update: {},
  });

  // Additional demo employees (no login) to reach ~15 people across both departments.
  const extraPeople: {
    email: string;
    fullName: string;
    code: string;
    departmentId: string;
    designationId: string;
    joiningDate: string;
  }[] = [
    {
      email: "neha@aarambhgrow.local",
      fullName: "Neha Kapoor",
      code: "AG-004",
      departmentId: webDept.id,
      designationId: webDev.id,
      joiningDate: "2024-02-01",
    },
    {
      email: "vikram@aarambhgrow.local",
      fullName: "Vikram Shah",
      code: "AG-005",
      departmentId: webDept.id,
      designationId: webDev.id,
      joiningDate: "2023-11-12",
    },
    {
      email: "isha@aarambhgrow.local",
      fullName: "Isha Patel",
      code: "AG-006",
      departmentId: webDept.id,
      designationId: webDev.id,
      joiningDate: "2025-01-08",
    },
    {
      email: "arjun@aarambhgrow.local",
      fullName: "Arjun Reddy",
      code: "AG-007",
      departmentId: webDept.id,
      designationId: engMgr.id,
      joiningDate: "2022-08-20",
    },
    {
      email: "meera@aarambhgrow.local",
      fullName: "Meera Iyer",
      code: "AG-008",
      departmentId: webDept.id,
      designationId: webDev.id,
      joiningDate: "2024-09-03",
    },
    {
      email: "sahil@aarambhgrow.local",
      fullName: "Sahil Khan",
      code: "AG-009",
      departmentId: mktDept.id,
      designationId: mktExec.id,
      joiningDate: "2023-05-15",
    },
    {
      email: "priya@aarambhgrow.local",
      fullName: "Priya Menon",
      code: "AG-010",
      departmentId: mktDept.id,
      designationId: mktLead.id,
      joiningDate: "2022-04-01",
    },
    {
      email: "dev@aarambhgrow.local",
      fullName: "Dev Malhotra",
      code: "AG-011",
      departmentId: mktDept.id,
      designationId: mktExec.id,
      joiningDate: "2024-07-22",
    },
    {
      email: "ananya@aarambhgrow.local",
      fullName: "Ananya Bose",
      code: "AG-012",
      departmentId: mktDept.id,
      designationId: mktExec.id,
      joiningDate: "2025-03-10",
    },
    {
      email: "kabir@aarambhgrow.local",
      fullName: "Kabir Joshi",
      code: "AG-013",
      departmentId: mktDept.id,
      designationId: mktExec.id,
      joiningDate: "2023-12-01",
    },
    {
      email: "riya@aarambhgrow.local",
      fullName: "Riya Sen",
      code: "AG-014",
      departmentId: webDept.id,
      designationId: webDev.id,
      joiningDate: "2025-06-01",
    },
    {
      email: "omar@aarambhgrow.local",
      fullName: "Omar Siddiqui",
      code: "AG-015",
      departmentId: mktDept.id,
      designationId: mktExec.id,
      joiningDate: "2024-10-18",
    },
  ];

  for (const person of extraPeople) {
    const existing =
      (await prisma.employee.findUnique({ where: { email: person.email } })) ??
      (await prisma.employee.findUnique({ where: { employeeCode: person.code } }));
    if (existing) {
      await prisma.employee.update({
        where: { id: existing.id },
        data: {
          fullName: person.fullName,
          email: person.email,
          departmentId: person.departmentId,
          designationId: person.designationId,
          status: "active",
          deletedAt: null,
        },
      });
      continue;
    }
    const emp = await prisma.employee.create({
      data: {
        id: newId(),
        employeeCode: person.code,
        fullName: person.fullName,
        email: person.email,
        joiningDate: new Date(person.joiningDate),
        departmentId: person.departmentId,
        designationId: person.designationId,
        status: "active",
      },
    });
    await prisma.employeePosition.create({
      data: {
        id: newId(),
        employeeId: emp.id,
        departmentId: person.departmentId,
        designationId: person.designationId,
        status: "active",
        effectiveFrom: new Date(person.joiningDate),
        changeReason: "Seed",
      },
    });
  }

  // Pure Super Admin (no employee record)
  const saRole = roleIds.get("super_admin")!;
  const saEmail = "admin@aarambhgrow.local";
  const existingSa = await prisma.user.findUnique({ where: { email: saEmail } });
  if (!existingSa) {
    await prisma.user.create({
      data: {
        id: newId(),
        email: saEmail,
        passwordHash,
        roleId: saRole,
        status: "active",
        mustChangePassword: false,
      },
    });
  } else {
    await prisma.user.update({
      where: { id: existingSa.id },
      data: { passwordHash, roleId: saRole, status: "active" },
    });
  }

  const existingKavyaLead = await prisma.departmentLead.findFirst({
    where: { departmentId: webDept.id, employeeId: kavya.id, effectiveTo: null },
  });
  if (!existingKavyaLead) {
    await prisma.departmentLead.create({
      data: {
        id: newId(),
        departmentId: webDept.id,
        employeeId: kavya.id,
        effectiveFrom: new Date("2023-03-01"),
      },
    });
  }

  const existingPolicy = await prisma.attendancePolicy.findFirst({
    orderBy: { effectiveFrom: "asc" },
  });
  if (!existingPolicy) {
    await prisma.attendancePolicy.create({
      data: {
        id: newId(),
        effectiveFrom: new Date("2026-01-01"),
        startTime: "09:30",
        endTime: "18:00",
        expectedHours: "8.00",
        graceMinutes: 15,
        breakMinutes: 30,
        halfDayThresholdHours: "4.00",
        weekdays: [1, 2, 3, 4, 5, 6],
        version: 1,
      },
    });
  }

  await prisma.systemSetting.upsert({
    where: { key: "app.name" },
    create: { key: "app.name", value: "AarambhGrow Performance OS", version: 1 },
    update: { value: "AarambhGrow Performance OS" },
  });
  await prisma.systemSetting.upsert({
    where: { key: "timer.maxOpenHours" },
    create: { key: "timer.maxOpenHours", value: 10, version: 1 },
    update: { value: 10 },
  });
  await prisma.systemSetting.upsert({
    where: { key: "timesheet.expectedDailyHours" },
    create: { key: "timesheet.expectedDailyHours", value: 8, version: 1 },
    update: { value: 8 },
  });

  const { TIME_CATEGORY_DEFS } = await import("../lib/time/categories");
  for (const def of TIME_CATEGORY_DEFS) {
    await prisma.timeCategory.upsert({
      where: { key: def.key },
      create: {
        id: newId(),
        key: def.key,
        name: def.name,
        isProductive: def.isProductive,
        requiresTask: def.requiresTask,
      },
      update: {
        name: def.name,
        isProductive: def.isProductive,
        requiresTask: def.requiresTask,
      },
    });
  }

  const defaultCriteria = [
    "Accuracy and correctness",
    "Requirements fulfilled",
    "Presentation and professionalism",
    "Technical standards",
  ];
  // Soft-deactivate legacy demo names if present
  for (const legacy of ["Correctness", "Completeness", "Clarity"]) {
    await prisma.qualityCriterion.updateMany({
      where: { name: legacy, departmentId: null, deletedAt: null },
      data: { isActive: false },
    });
  }
  for (const name of defaultCriteria) {
    const existing = await prisma.qualityCriterion.findFirst({
      where: { name, departmentId: null, deletedAt: null },
    });
    if (!existing) {
      await prisma.qualityCriterion.create({
        data: { id: newId(), name, isActive: true },
      });
    } else if (!existing.isActive) {
      await prisma.qualityCriterion.update({
        where: { id: existing.id },
        data: { isActive: true },
      });
    }
  }

  const leaveTypeDefs: {
    key: string;
    isPaid: boolean;
    halfDayAllowed: boolean;
    documentRequired: boolean;
    accrualDaysPerYear: string;
    carryForwardMax: string | null;
  }[] = [
    {
      key: "casual",
      isPaid: true,
      halfDayAllowed: true,
      documentRequired: false,
      accrualDaysPerYear: "12.00",
      carryForwardMax: "0.00",
    },
    {
      key: "sick",
      isPaid: true,
      halfDayAllowed: true,
      documentRequired: true,
      accrualDaysPerYear: "10.00",
      carryForwardMax: "0.00",
    },
    {
      key: "earned",
      isPaid: true,
      halfDayAllowed: false,
      documentRequired: false,
      accrualDaysPerYear: "18.00",
      carryForwardMax: "30.00",
    },
    {
      key: "unpaid",
      isPaid: false,
      halfDayAllowed: true,
      documentRequired: false,
      accrualDaysPerYear: "0.00",
      carryForwardMax: null,
    },
  ];
  const leaveTypeIds = new Map<string, string>();
  for (const def of leaveTypeDefs) {
    const row = await prisma.leaveType.upsert({
      where: { key: def.key },
      create: {
        id: newId(),
        key: def.key,
        isPaid: def.isPaid,
        halfDayAllowed: def.halfDayAllowed,
        documentRequired: def.documentRequired,
        accrualDaysPerYear: def.accrualDaysPerYear,
        carryForwardMax: def.carryForwardMax,
      },
      update: {
        isPaid: def.isPaid,
        halfDayAllowed: def.halfDayAllowed,
        documentRequired: def.documentRequired,
        accrualDaysPerYear: def.accrualDaysPerYear,
        carryForwardMax: def.carryForwardMax,
      },
    });
    leaveTypeIds.set(def.key, row.id);
  }

  const sampleHolidays: { date: string; name: string }[] = [
    { date: "2026-01-26", name: "Republic Day" },
    { date: "2026-03-17", name: "Holi" },
    { date: "2026-08-15", name: "Independence Day" },
    { date: "2026-10-02", name: "Gandhi Jayanti" },
    { date: "2026-12-25", name: "Christmas" },
  ];
  for (const h of sampleHolidays) {
    const holidayDate = new Date(`${h.date}T00:00:00.000Z`);
    const existing = await prisma.holiday.findFirst({
      where: { holidayDate, name: h.name },
    });
    if (!existing) {
      await prisma.holiday.create({
        data: { id: newId(), holidayDate, name: h.name, isOptional: false },
      });
    }
  }

  // Opening ledger credits for demo employees (paid types)
  for (const emp of [anita, kavya, rohan]) {
    for (const [key, days] of [
      ["casual", "12.00"],
      ["sick", "10.00"],
      ["earned", "18.00"],
    ] as const) {
      const leaveTypeId = leaveTypeIds.get(key)!;
      const existing = await prisma.leaveLedger.findFirst({
        where: {
          employeeId: emp.id,
          leaveTypeId,
          reason: "Opening balance 2026",
        },
      });
      if (!existing) {
        await prisma.leaveLedger.create({
          data: {
            id: newId(),
            employeeId: emp.id,
            leaveTypeId,
            entryType: "credit",
            days,
            reason: "Opening balance 2026",
            createdById: anita.id,
          },
        });
      }
    }
  }

  const complexities: { key: string; multiplier: string }[] = [
    { key: "S", multiplier: "0.75" },
    { key: "M", multiplier: "1.00" },
    { key: "L", multiplier: "1.50" },
    { key: "XL", multiplier: "2.00" },
  ];
  const complexityIds = new Map<string, string>();
  for (const c of complexities) {
    const row = await prisma.complexityLevel.upsert({
      where: { key: c.key },
      create: { id: newId(), key: c.key, multiplier: c.multiplier, isActive: true },
      update: { multiplier: c.multiplier, isActive: true },
    });
    complexityIds.set(c.key, row.id);
  }

  const featureCat = await prisma.taskCategory.upsert({
    where: { departmentId_name: { departmentId: webDept.id, name: "Feature" } },
    create: { id: newId(), departmentId: webDept.id, name: "Feature" },
    update: {},
  });
  await prisma.taskCategory.upsert({
    where: { departmentId_name: { departmentId: webDept.id, name: "Bugfix" } },
    create: { id: newId(), departmentId: webDept.id, name: "Bugfix" },
    update: {},
  });

  let project = await prisma.project.findUnique({ where: { code: "PRJ-DEMO" } });
  if (!project) {
    project = await prisma.project.create({
      data: {
        id: newId(),
        code: "PRJ-DEMO",
        name: "Performance OS Demo",
        type: "internal",
        status: "active",
        departmentId: webDept.id,
        ownerId: anita.id,
        startDate: new Date("2026-01-01"),
        estimatedHours: "120.00",
      },
    });
  }
  for (const emp of [anita, kavya, rohan]) {
    const existing = await prisma.projectMember.findUnique({
      where: { projectId_employeeId: { projectId: project.id, employeeId: emp.id } },
    });
    if (!existing) {
      await prisma.projectMember.create({
        data: {
          id: newId(),
          projectId: project.id,
          employeeId: emp.id,
          joinedOn: new Date("2026-01-01"),
        },
      });
    }
  }

  async function upsertTask(opts: {
    code: string;
    title: string;
    status: string;
    creatorId: string;
    assigneeId?: string;
    estimate?: string;
    deadline?: string;
  }) {
    let task = await prisma.task.findUnique({ where: { code: opts.code } });
    if (!task) {
      task = await prisma.task.create({
        data: {
          id: newId(),
          code: opts.code,
          title: opts.title,
          description: "Seeded Phase 2 task",
          departmentId: webDept.id,
          projectId: project!.id,
          categoryId: featureCat.id,
          complexityLevelId: complexityIds.get("M"),
          status: opts.status,
          priority: "medium",
          creatorId: opts.creatorId,
          isProposal: false,
          originalEstimateHours: opts.estimate ?? "8.00",
          currentEstimateHours: opts.estimate ?? "8.00",
          startDate: new Date("2026-11-01"),
          originalDeadline: opts.deadline ? new Date(opts.deadline) : new Date("2026-12-15"),
          currentDeadline: opts.deadline ? new Date(opts.deadline) : new Date("2026-12-15"),
        },
      });
    }
    if (opts.assigneeId) {
      await prisma.taskAssignment.deleteMany({ where: { taskId: task.id } });
      await prisma.taskAssignment.create({
        data: {
          id: newId(),
          taskId: task.id,
          employeeId: opts.assigneeId,
          allocatedHours: opts.estimate ?? "8.00",
          contributionShare: "1.0000",
        },
      });
    }
    return task;
  }

  await upsertTask({
    code: "TSK-001",
    title: "Design employee shell",
    status: "new",
    creatorId: kavya.id,
  });
  await upsertTask({
    code: "TSK-002",
    title: "Implement My Day lite",
    status: "assigned",
    creatorId: kavya.id,
    assigneeId: rohan.id,
    estimate: "12.00",
  });
  await upsertTask({
    code: "TSK-003",
    title: "Wire project list filters",
    status: "in_progress",
    creatorId: anita.id,
    assigneeId: rohan.id,
    estimate: "6.00",
  });

  let clientProject = await prisma.project.findUnique({ where: { code: "PRJ-CLIENT" } });
  if (!clientProject) {
    clientProject = await prisma.project.create({
      data: {
        id: newId(),
        code: "PRJ-CLIENT",
        name: "AarambhGrow Website Refresh",
        type: "client",
        status: "active",
        departmentId: mktDept.id,
        ownerId: anita.id,
        startDate: new Date("2026-02-01"),
        estimatedHours: "80.00",
      },
    });
    await prisma.projectMember.create({
      data: {
        id: newId(),
        projectId: clientProject.id,
        employeeId: anita.id,
        joinedOn: new Date("2026-02-01"),
      },
    });
  }

  let proposal = await prisma.task.findUnique({ where: { code: "TSK-PROP-001" } });
  if (!proposal) {
    proposal = await prisma.task.create({
      data: {
        id: newId(),
        code: "TSK-PROP-001",
        title: "Employee proposes landing page copy review",
        description: "Seeded proposal awaiting approval",
        departmentId: webDept.id,
        projectId: project.id,
        categoryId: featureCat.id,
        status: "pending_approval",
        priority: "medium",
        creatorId: rohan.id,
        isProposal: true,
        currentEstimateHours: "4.00",
        currentDeadline: new Date("2026-12-20"),
      },
    });
  }

  const tsk002 = await prisma.task.findUnique({ where: { code: "TSK-002" } });
  if (tsk002) {
    const checklistCount = await prisma.taskChecklistItem.count({
      where: { taskId: tsk002.id },
    });
    if (checklistCount === 0) {
      await prisma.taskChecklistItem.create({
        data: {
          id: newId(),
          taskId: tsk002.id,
          label: "Write acceptance criteria",
          isMandatory: true,
          sortOrder: 0,
        },
      });
      await prisma.subtask.create({
        data: {
          id: newId(),
          taskId: tsk002.id,
          title: "Sketch My Day layout",
          sortOrder: 0,
        },
      });
    }
    if (!tsk002.originalEstimateHours) {
      await prisma.task.update({
        where: { id: tsk002.id },
        data: {
          originalEstimateHours: "12.00",
          currentEstimateHours: "12.00",
          originalDeadline: new Date("2026-12-15"),
          currentDeadline: new Date("2026-12-15"),
        },
      });
    }
    const estCount = await prisma.taskEstimateRevision.count({ where: { taskId: tsk002.id } });
    if (estCount === 0 && kavya.id) {
      await prisma.taskEstimateRevision.create({
        data: {
          id: newId(),
          taskId: tsk002.id,
          originalValue: "12.00",
          previousValue: "12.00",
          newValue: "14.00",
          reasonCategory: "scope",
          reason: "Seeded estimate revision sample",
          requestedById: rohan.id,
          status: "requested",
        },
      });
    }
    const dlCount = await prisma.taskDeadlineRevision.count({ where: { taskId: tsk002.id } });
    if (dlCount === 0) {
      await prisma.taskDeadlineRevision.create({
        data: {
          id: newId(),
          taskId: tsk002.id,
          originalValue: new Date("2026-12-15"),
          previousValue: new Date("2026-12-15"),
          newValue: new Date("2026-12-22"),
          reasonCategory: "client",
          reason: "Seeded deadline revision sample",
          requestedById: rohan.id,
          status: "requested",
        },
      });
    }
  }

  const anitaUser = await prisma.user.findUnique({ where: { email: "anita@aarambhgrow.local" } });
  if (anitaUser) {
    await prisma.savedView.upsert({
      where: {
        userId_module_name: {
          userId: anitaUser.id,
          module: "tasks",
          name: "My open work",
        },
      },
      create: {
        id: newId(),
        userId: anitaUser.id,
        module: "tasks",
        name: "My open work",
        config: {
          status: ["assigned", "in_progress", "on_hold"],
          view: "table",
        },
      },
      update: {
        config: {
          status: ["assigned", "in_progress", "on_hold"],
          view: "table",
        },
      },
    });
  }

  const tsk003 = await prisma.task.findUnique({ where: { code: "TSK-003" } });
  if (tsk003) {
    const existingRecurrence = await prisma.taskRecurrence.findUnique({
      where: { taskId: tsk003.id },
    });
    if (!existingRecurrence) {
      await prisma.taskRecurrence.create({
        data: {
          id: newId(),
          taskId: tsk003.id,
          frequency: "weekly",
          intervalCount: 1,
          nextRunAt: new Date("2026-12-08T09:00:00.000Z"),
          isActive: true,
        },
      });
    }
  }

  // --- Phase 6 KPI definitions + default weight set ---
  const kpiDefs: {
    key: string;
    name: string;
    slot: string;
    source: string;
    direction: string;
    normMin: string;
    normMax: string;
    minSample: number;
  }[] = [
    {
      key: "task_target",
      name: "Task target achievement",
      slot: "task_target",
      source: "credited_tasks",
      direction: "higher",
      normMin: "0",
      normMax: "1",
      minSample: 0,
    },
    {
      key: "work_quality",
      name: "Work quality",
      slot: "work_quality",
      source: "review_cycles",
      direction: "higher",
      normMin: "0",
      normMax: "100",
      minSample: 3,
    },
    {
      key: "deadline",
      name: "Deadline adherence",
      slot: "deadline",
      source: "credited_tasks",
      direction: "higher",
      normMin: "0",
      normMax: "1",
      minSample: 3,
    },
    {
      key: "timesheet_compliance",
      name: "Timesheet submission compliance",
      slot: "timesheet_estimation",
      source: "timesheets",
      direction: "higher",
      normMin: "0",
      normMax: "1",
      minSample: 0,
    },
    {
      key: "estimation_accuracy",
      name: "Estimation accuracy",
      slot: "timesheet_estimation",
      source: "task_hours",
      direction: "higher",
      normMin: "0",
      normMax: "1",
      minSample: 3,
    },
    {
      key: "rework",
      name: "Employee-caused rework",
      slot: "rework",
      source: "rework_records",
      direction: "lower",
      normMin: "0",
      normMax: "0.5",
      minSample: 3,
    },
    {
      key: "communication",
      name: "Communication and discipline",
      slot: "communication",
      source: "manager_rating",
      direction: "higher",
      normMin: "1",
      normMax: "5",
      minSample: 0,
    },
  ];
  const kpiIds = new Map<string, string>();
  for (const d of kpiDefs) {
    const row = await prisma.kPIDefinition.upsert({
      where: { key: d.key },
      create: {
        id: newId(),
        key: d.key,
        name: d.name,
        slot: d.slot,
        source: d.source,
        direction: d.direction,
        normMin: d.normMin,
        normMax: d.normMax,
        minSample: d.minSample,
        formulaVersion: "v1",
        isActive: true,
      },
      update: {
        name: d.name,
        slot: d.slot,
        direction: d.direction,
        normMin: d.normMin,
        normMax: d.normMax,
        minSample: d.minSample,
        isActive: true,
      },
    });
    kpiIds.set(d.key, row.id);
  }

  const defaultWeights: Record<string, string> = {
    task_target: "25.00",
    work_quality: "25.00",
    deadline: "20.00",
    timesheet_compliance: "7.50",
    estimation_accuracy: "7.50",
    rework: "10.00",
    communication: "5.00",
  };
  let defaultSet = await prisma.kPIWeightSet.findFirst({
    where: { name: "Default global", departmentId: null, designationId: null },
  });
  if (!defaultSet) {
    defaultSet = await prisma.kPIWeightSet.create({
      data: {
        id: newId(),
        name: "Default global",
        effectiveFrom: new Date("2026-01-01"),
        version: 1,
      },
    });
  }
  for (const [key, weight] of Object.entries(defaultWeights)) {
    const defId = kpiIds.get(key)!;
    const existing = await prisma.kPIWeightItem.findUnique({
      where: {
        weightSetId_kpiDefinitionId: {
          weightSetId: defaultSet.id,
          kpiDefinitionId: defId,
        },
      },
    });
    if (!existing) {
      await prisma.kPIWeightItem.create({
        data: {
          id: newId(),
          weightSetId: defaultSet.id,
          kpiDefinitionId: defId,
          weight,
        },
      });
    }
  }

  // Marketing override set (fixture 8)
  let mktSet = await prisma.kPIWeightSet.findFirst({
    where: { name: "Digital Marketing override", departmentId: mktDept.id },
  });
  if (!mktSet) {
    mktSet = await prisma.kPIWeightSet.create({
      data: {
        id: newId(),
        name: "Digital Marketing override",
        departmentId: mktDept.id,
        effectiveFrom: new Date("2026-01-01"),
        version: 1,
      },
    });
    const mktWeights: Record<string, string> = {
      task_target: "20.00",
      work_quality: "30.00",
      deadline: "20.00",
      timesheet_compliance: "5.00",
      estimation_accuracy: "5.00",
      rework: "15.00",
      communication: "5.00",
    };
    for (const [key, weight] of Object.entries(mktWeights)) {
      await prisma.kPIWeightItem.create({
        data: {
          id: newId(),
          weightSetId: mktSet.id,
          kpiDefinitionId: kpiIds.get(key)!,
          weight,
        },
      });
    }
  }

  const kraTitle = "Deliver quality digital outcomes";
  let kra = await prisma.kRA.findFirst({
    where: { departmentId: webDept.id, title: kraTitle },
  });
  if (!kra) {
    kra = await prisma.kRA.create({
      data: {
        id: newId(),
        departmentId: webDept.id,
        title: kraTitle,
        description: "Seeded Web Development KRA",
        isActive: true,
      },
    });
  }
  for (const emp of [anita, kavya, rohan]) {
    await prisma.employeeKRA.upsert({
      where: { employeeId_kraId: { employeeId: emp.id, kraId: kra.id } },
      create: { employeeId: emp.id, kraId: kra.id },
      update: {},
    });
  }

  for (const [key, value] of [
    ["kpi.creditMonth", "approval"],
    ["kpi.achievementDisplayCap", 1.2],
    ["kpi.minCreditedTasks", 3],
    ["kpi.minReviewedTasks", 3],
    ["kpi.coverageThreshold", 70],
    ["kpi.reworkMax", 0.5],
    ["kpi.blendAttendance", false],
  ] as const) {
    await prisma.systemSetting.upsert({
      where: { key },
      create: { key, value, version: 1 },
      update: { value },
    });
  }

  // Sample locked target for Rohan current-ish month demo
  const periodMonth = "2026-11";
  const existingTarget = await prisma.kPITarget.findFirst({
    where: {
      employeeId: rohan.id,
      kpiDefinitionId: kpiIds.get("task_target")!,
      periodMonth,
      status: { in: ["approved", "locked"] },
    },
  });
  if (!existingTarget) {
    await prisma.kPITarget.create({
      data: {
        id: newId(),
        employeeId: rohan.id,
        kpiDefinitionId: kpiIds.get("task_target")!,
        periodMonth,
        targetType: "numeric",
        baseValue: "120.0000",
        status: "locked",
        proposedById: kavya.id,
        approvedById: anita.id,
        revisionNo: 1,
      },
    });
  }

  console.log("Demo seed complete.");
  console.log("Logins (password ChangeMe!123):");
  console.log("  admin@aarambhgrow.local  — Super Admin");
  console.log("  anita@aarambhgrow.local  — Management");
  console.log("  kavya@aarambhgrow.local  — Team Leader");
  console.log("  rohan@aarambhgrow.local  — Employee");
}

async function main() {
  console.log(`Seeding… (provider=${provider})`);
  await seedRolesAndPermissions().then(async (roleIds) => {
    if (process.env.NODE_ENV === "production") {
      console.log("Roles and permissions seeded.");
      console.log("Create the first Super Admin with:");
      console.log("  npm run admin:create -- <email> <password>");
      return;
    }
    await seedDemoData(roleIds);
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
