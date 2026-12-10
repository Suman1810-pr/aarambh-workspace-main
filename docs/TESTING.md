# Testing

How AGPM is verified (Master Prompt §12 / Phase 8).

## Suites

| Suite | Command | Covers |
| --- | --- | --- |
| Unit | `npm test -- tests/unit` | Permissions matrix (generated), KPI maths, env, time helpers |
| Integration | `npm test -- tests/integration` | IDOR sweep, lockout, job claim, domain workflows (MySQL) |
| E2E | `npm run test:e2e` | Playwright chromium (+ axe on key screens) |
| A11y Phase 8 | `npm run audit:a11y` | Light/dark axe + keyboard smoke |
| Perf Phase 8 | `npm run audit:lighthouse` | LCP/CLS budgets on key URLs |
| Deps / secrets | `npm run audit:deps` / `npm run audit:secrets` | npm audit + secret scan |

## Permission matrix

`tests/unit/permissions-matrix.generated.test.ts` iterates every `RoleKey` × `PERMISSIONS` against `ROLE_MATRIX` / `can()`.

## IDOR coverage map

| Resource family | Test | Attempts |
| --- | --- | --- |
| Tasks | `idor-sweep`, `project-task-idor` | Other assignee task id; TL out-of-dept |
| Timesheets | `idor-sweep`, `timesheet-gapclose` | Other employee sheet |
| Leave documents | `idor-sweep`, attendance-leave | Other employee's file |
| Evidence | `quality` / evidence routes | Authz on `/api/evidence/[id]/file` |
| Appraisals / KPI | `idor-sweep`, `kpi-appraisal-gapclose` | Unpublished / live scores |
| Reports / exports | `idor-sweep`, `reports-export` | Employee → mgmt-only export |

Endpoint inventory constant: `ENDPOINT_INVENTORY` in `tests/integration/idor-sweep.test.ts` (API routes + `app/actions/*`).

## Local MySQL

Integration tests expect seeded demo users (`anita@`, `kavya@`, `rohan@`) on `DATABASE_PROVIDER=mysql`.
