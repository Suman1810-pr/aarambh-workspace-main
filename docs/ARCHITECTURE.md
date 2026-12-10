# Architecture

How AarambhGrow Performance OS is put together. This is the design the code in Phase 1 onwards follows. Nothing here is built yet.

## 1. Shape of the system

Two processes share one codebase and one database:

- **Web** — a Next.js app (App Router). Renders pages on the server and serves the API.
- **Worker** — a small Node.js process that runs background jobs from a database table.

```mermaid
flowchart LR
  browser[Browser] --> nginx[NginxOnCloudPanel]
  nginx --> web[NextWebProcess]
  web --> db[(Database)]
  worker[WorkerProcess] --> db
  web --> disk[UploadFolder]
  worker --> disk
```

Production database is MySQL. Local development uses a SQLite file. See section 9.

## 2. Layers

Every request passes through the same five steps, in this order. No step is skipped.

```mermaid
flowchart LR
  ui[ServerComponents] --> route[RouteOrAction]
  route --> zod[ZodValidation]
  zod --> policy[canUserActionResource]
  policy --> service[Services]
  service --> repo[PrismaRepository]
  service --> audit[AuditLogAppendOnly]
  service --> jobs[JobTable]
  worker[WorkerProcess] --> jobs
  worker --> service
```

| Layer | Does | Never does |
| --- | --- | --- |
| Route Handler or Server Action | Reads the session, parses input, calls one service, shapes the response. | Business rules. Database calls. |
| Validation (Zod) | Checks shape, types, lengths, and enum values. The same schema is used by the form. | Permission checks. |
| Policy | Answers `can(user, action, resource)`. Deny by default. | Loading data on its own; the service passes it the resource. |
| Service | Business rules, state machines, calculations, transactions, audit. | Reading the request or cookies. |
| Repository | Prisma queries, always filtered by the caller's scope. | Deciding who may see what. |

Server Components read through services too. A component never imports Prisma.

The worker calls the same services with a system actor, so a job obeys the same rules as a person.

## 3. Folder layout (created in Phase 1)

```text
app/
  (auth)/                 login, forced password change
  (app)/                  authenticated shell: dashboard, tasks, time, attendance, ...
  api/                    route handlers, including /api/health
  design-system/          every component in both themes
components/
  ui/                     shadcn/ui primitives
  layout/                 sidebar, top bar, timer dock, mobile tab bar
  charts/                 our wrappers around Recharts
  tasks/ timesheets/ quality/ attendance/ performance/ dashboard/
lib/
  auth/                   sessions, password hashing, throttling
  permissions/            permission keys, role table, can()
  validation/             shared Zod schemas
  prisma.ts               one client, driver chosen by DATABASE_PROVIDER
  env.ts                  environment validation
  audit.ts                the shared audit wrapper
  storage/                file storage interface and the disk implementation
  time/                   timezone and duration helpers
services/
  employee/ project/ task/ timesheet/ attendance/ leave/
  quality/ performance/ appraisal/ notification/ report/
prisma/
  schema.prisma           MySQL, source of truth
  migrations/             MySQL SQL, committed
  sqlite/schema.prisma    generated, git-ignored
  seed.ts                 development and demo data only
worker/                   job runner and job handlers
scripts/                  schema generation, admin:create, backup
tests/                    unit, integration, e2e
design/                   tokens and static prototypes (Phase 0)
docs/
```

## 4. Authentication

- Passwords are hashed with Argon2id. bcrypt is the fallback only if the native module will not build on the server.
- A session is a database row. The cookie holds a random token; the database stores only its hash.
- Cookie flags: `httpOnly`, `Secure`, `SameSite=Lax`.
- A new session is issued on every login, and the old one is revoked.
- Failed logins are counted per account and per IP address. After a configurable number of failures the account locks for a configurable time. Every attempt is written to `LoginHistory`.
- First login can force a password change.
- Deactivating an employee revokes all their sessions in the same transaction.
- There are no JWT-only sessions.

## 5. Authorisation

- A permission is a `resource:action` string, such as `timesheet:approve`.
- A role is a set of permissions, each with a scope: `own`, `department`, or `all`.
- One function decides everything: `can(user, action, resource)`.
- The check has two parts. First, does the role hold the permission? Second, does the resource fall inside the scope: is it the user's own, in a department the user leads, or anything?
- Extra rules sit on top of scope and are written once in the policy: nobody approves their own record, and a reviewer is never an assignee.
- List queries apply the scope in the database query, so a user cannot receive rows they may not see.
- A resource outside the user's scope returns "not found", not "forbidden", so its existence is not revealed.

The matrix is in `PERMISSIONS.md`. A test is generated from it in Phase 1.

## 6. Data conventions

| Concern | Rule |
| --- | --- |
| Primary keys | ULID strings. |
| Time | Stored in UTC. Rendered in the company timezone (`Asia/Kolkata`). Calendar dates (work date, leave date) are stored as dates in the company timezone. |
| Hours | `Decimal(7,2)`. |
| Scores | `Decimal(5,2)`. |
| Rounding | Half-up to 2 places, in the service, before every write. |
| Timestamps | `createdAt` and `updatedAt` on every table. |
| Deletion | Soft deletion (`deletedAt`) for business records. History tables have no delete path. |
| Concurrency | A `version` column on tasks and timesheets. An update with a stale version is rejected. |
| Transactions | Around every write that touches more than one table. |
| History | Deadlines, estimates, reviews, timesheet entries, targets, adjustments, and appraisals are append-only or versioned. |

Writes wrapped in a single transaction:

- Timer start and stop.
- Review approval and rework creation.
- Estimate revision approval.
- Leave approval with its ledger entry.
- Recurring task generation.
- Appraisal approval and publication.

## 7. Audit

Every mutating service function runs inside one shared wrapper. The wrapper records who, what, which record, the values before and after, the request ID, and the time, in the same transaction as the change.

- A developer cannot forget to audit. Services get a database client that can write only from inside the wrapper; outside it they hold a read-only one.
- The application has no code path that updates or deletes an `AuditLog` row.
- Phase 8 also removes `UPDATE` and `DELETE` on that table from the production database user, if the server's MySQL setup allows per-table grants.

## 8. Background jobs

Jobs live in a `Job` table. The worker polls it.

- **Claiming.** The worker claims a job with one conditional update: set status to running where the ID matches and the status is still pending. If no row changed, another worker took it.
- **Idempotency.** Each job has a unique `dedupeKey`, for example `month-close:2026-11`. Scheduling the same job twice is a no-op. Each handler is safe to run twice.
- **Retries.** Failed jobs retry with a growing delay, up to a limit, then stop and are reported.
- **Stuck jobs.** A job running longer than its timeout is returned to pending.

| Job | When | Does |
| --- | --- | --- |
| Deadline reminders | Hourly | Notifies assignees of approaching and overdue deadlines. |
| Recurring tasks | Daily | Creates the next instance from each template, skipping weekly offs and holidays when asked. |
| Forgotten timers | Every 10 minutes | Stops timers past the maximum, flags them, and asks the employee to confirm the real end time. |
| Month-end snapshot | First day of the month | Calculates every employee's evaluation for the month just ended. |
| Notification outbox | Every minute | Delivers queued notifications through each channel adapter. |

## 9. Two databases, one codebase

Production is MySQL. Local development is a SQLite file. A Prisma schema file is tied to one database type, so:

| File | Role |
| --- | --- |
| `prisma/schema.prisma` | MySQL. The source of truth. Edited by hand. |
| `prisma/migrations/` | MySQL migration SQL. Committed. Applied on the server by `prisma migrate deploy`. |
| `prisma/sqlite/schema.prisma` | Generated from the MySQL schema by a script: provider swapped, MySQL-only `@db.*` types removed. Never edited by hand. Git-ignored. |
| `prisma/dev.db` | The local database. Created by `prisma db push`. Git-ignored. |
| `prisma.config.ts` | Prisma config for MySQL. |
| `prisma.sqlite.config.ts` | Prisma config for the local SQLite file. |

`lib/prisma.ts` chooses the driver from `DATABASE_PROVIDER`: the better-sqlite3 adapter locally, the MariaDB adapter (which also speaks MySQL) in production. Environment validation refuses `sqlite` when `NODE_ENV` is `production`.

MySQL migration SQL is produced on this machine without a MySQL server, by comparing the previous schema snapshot with the current schema (`prisma migrate diff --from-schema ... --to-schema ... --script`). Phase 1 confirms this works offline before anything depends on it.

Rules that keep the code correct on both:

1. No raw SQL in services.
2. Hours and scores are rounded to 2 places before writing. SQLite does not enforce `Decimal(7,2)`.
3. Enum values and text lengths are checked by Zod against the MySQL column sizes. SQLite enforces neither.
4. Emails and codes are lower-cased or upper-cased on write. The two databases compare text case differently.
5. Jobs are claimed with a conditional update, not `SELECT ... FOR UPDATE`.
6. Lists of simple values (for example weekdays) are stored as JSON, which both support.

What SQLite cannot show: MySQL column-length errors, and MySQL locking behaviour when two requests write at the same moment. Both are covered by rerunning the integration suite against MySQL on the server in Phase 8.

## 10. Files

- Uploads go through a storage interface with one implementation today: local disk. An S3 implementation can replace it without touching callers.
- Files are stored outside the web root under a random name. The original name is kept in the database only.
- The type is decided by inspecting the file's bytes, not its extension. Only allow-listed types are accepted. Size limits apply.
- Images are re-encoded, which strips metadata and anything hidden in the file.
- Downloads go through a route that checks permission on the record the file belongs to.

## 11. API standards

Error shape, the same for every endpoint:

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "Some fields need attention.",
    "fields": { "estimatedHours": "Must be greater than 0." },
    "requestId": "01JE3K8Q9V7R6T5S4W3X2Y1Z0A"
  }
}
```

- Lists are paginated, filtered, and sorted on the server.
- Critical writes (timer start and stop, approvals, publication) accept an idempotency key. Repeating the request returns the first result.
- Expected errors (validation, permission, conflict) carry a stable code. Unexpected errors are logged with the request ID and return a generic message.

## 12. Security

- Every mutating request is checked for a same-origin `Origin` header.
- Security headers on every response, including a Content Security Policy.
- All output is encoded by React. User-supplied rich text is not rendered as HTML.
- Secrets live in environment variables only and are validated at startup. The app refuses to start with a missing or weak value.
- Object-level permission is checked on every read and write. IDOR tests attempt cross-employee access on every endpoint.

## 13. Observability

- Structured JSON logs. Every line carries the request ID.
- `/api/health` reports whether the app can reach the database and when the worker last ran a job.
- The error screen shows the request ID so a report can be matched to a log line.

## 14. Performance approach

- Server Components by default; client components only where there is interaction.
- Suspense streaming so the shell paints before slow data arrives.
- Charts are loaded lazily.
- Tables page on the server and virtualise rows beyond about 200.
- Budgets: LCP under 2.0 s and CLS under 0.1 on a mid-range device. Measured in Phase 8.
