# Permissions

Who may do what. This table is the single source for the role seed and for the permission-matrix test generated in Phase 1.

## 1. How a decision is made

Every route and service asks one function: `can(user, action, resource)`.

1. **Deny by default.** No matching permission means no.
2. **Permission.** Does the user's role hold `resource:action`?
3. **Scope.** Is the record inside the scope granted with it?
4. **Guards.** Does a rule in section 4 forbid it anyway?

| Scope | Symbol | The record qualifies when |
| --- | --- | --- |
| Own | **O** | It belongs to the user: their task assignment, timesheet, leave, attendance, or appraisal. |
| Department | **D** | It belongs to a department the user currently leads (from `DepartmentLead`). Also includes everything in Own. |
| All | **A** | Always. |
| None | — | Never. |

A record outside the user's scope is reported as "not found", so its existence is not revealed.

## 2. Roles

| Role | Summary |
| --- | --- |
| Super Admin | Everything, including system configuration, roles, departments, and designations. |
| Management | All departments and employees. Approves timesheets, targets, and appraisals. Sees live KPI scores. |
| Team Leader | Their own department or departments. Assigns and reviews work. Sees operational metrics, not draft scores. |
| Employee | Their own data, and their own published appraisals. |

Each user has exactly one role.

## 3. Matrix

### System and organisation

| Permission | Super Admin | Management | Team Leader | Employee |
| --- | --- | --- | --- | --- |
| `system:configure` | A | — | — | — |
| `role:manage` | A | — | — | — |
| `department:manage` | A | — | — | — |
| `designation:manage` | A | — | — | — |
| `audit:read` | A | A | — | — |
| `employee:read` | A | A | D | O |
| `employee:create` | A | A | — | — |
| `employee:update` | A | A | — | — |
| `employee:deactivate` | A | A | — | — |
| `profile:update` (own photo, mobile, password) | O | O | O | O |
| `user:password_reset` (update password access for any role and employee) | A | — | — | — |

### Projects and tasks

| Permission | Super Admin | Management | Team Leader | Employee |
| --- | --- | --- | --- | --- |
| `project:read` | A | A | D | O (member) |
| `project:create` | A | A | D | — |
| `project:update` | A | A | D | — |
| `project:archive` | A | A | — | — |
| `task:read` | A | A | D | O (assignee or creator) |
| `task:create` | A | A | D | — |
| `task:propose` | — | — | — | O |
| `task:approve_proposal` | A | A | D | — |
| `task:assign` | A | A | D | — |
| `task:update` | A | A | D | O (progress, checklist, subtasks) |
| `task:cancel` | A | A | D | — |
| `task:comment` | A | A | D | O |
| `deadline_revision:request` | A | A | D | O |
| `deadline_revision:approve` | A | A | D | — |
| `estimate_revision:request` | A | A | D | O |
| `estimate_revision:approve` | A | A | D | — |
| `evidence:upload` (as an assignee) | O | O | O | O |
| `task:submit` (as an assignee) | O | O | O | O |

### Quality

| Permission | Super Admin | Management | Team Leader | Employee |
| --- | --- | --- | --- | --- |
| `review:create` | A | A | D | — |
| `review:read` | A | A | D | O |
| `rework_cause:override` | A | A | — | — |
| `quality_criteria:manage` | A | A | — | — |

### Time

| Permission | Super Admin | Management | Team Leader | Employee |
| --- | --- | --- | --- | --- |
| `timer:use` | O | O | O | O |
| `timesheet:write` | O | O | O | O |
| `timesheet:submit` | O | O | O | O |
| `timesheet:read` | A | A | D | O |
| `timesheet:comment` | A | A | D | — |
| `timesheet:approve` | A | A | — | — |
| `timesheet_correction:request` | O | O | O | O |
| `timesheet_correction:approve` | A | A | — | — |
| `time_category:manage` | A | A | — | — |

### Attendance and leave

| Permission | Super Admin | Management | Team Leader | Employee |
| --- | --- | --- | --- | --- |
| `attendance:check` | O | O | O | O |
| `attendance:read` | A | A | D | O |
| `attendance_correction:request` | O | O | O | O |
| `attendance_correction:approve` | A | A | D | — |
| `leave:apply` | O | O | O | O |
| `leave:read` | A | A | D | O |
| `leave:approve` | A | A | D | — |
| `leave:cancel_started` | A | A | — | — |
| `leave_ledger:adjust` | A | A | — | — |
| `policy:manage` (attendance, leave, holidays, working days) | A | A | — | — |

### Performance

| Permission | Super Admin | Management | Team Leader | Employee |
| --- | --- | --- | --- | --- |
| `kpi:configure` (KRAs, definitions, weights, grades) | A | A | — | — |
| `target:read` | A | A | D | O |
| `target:propose` | — | — | D | — |
| `target:set` | A | A | — | — |
| `target:approve` | A | A | — | — |
| `manager_rating:set` | A | A | — | — |
| `metrics:operational` (counts, queues, quality averages, workload) | A | A | D | — |
| `kpi:read_live` (unpublished scores) | A | A | — | — |
| `appraisal:calculate` | A | A | — | — |
| `appraisal:adjust` | A | A | — | — |
| `appraisal:approve` | A | A | — | — |
| `appraisal:publish` | A | A | — | — |
| `appraisal:read_published` | A | A | O | O |
| `appraisal:acknowledge` | O | O | O | O |
| `improvement_plan:manage` | A | A | — | — |
| `improvement_plan:add_feedback` | A | A | D | — |
| `improvement_plan:read_own` (visible parts only) | O | O | O | O |

### Reports, files, notifications

| Permission | Super Admin | Management | Team Leader | Employee |
| --- | --- | --- | --- | --- |
| `report:operational` | A | A | D | O |
| `report:performance` (KPI, appraisal) | A | A | — | O (published only) |
| `report:export` | A | A | D | O |
| `notification:read` | O | O | O | O |
| `file:download` | Follows the record the file belongs to | | | |

An export applies the same permission and scope as the screen it comes from.

## 4. Guards on top of the matrix

These hold even when the matrix says yes.

| # | Rule |
| --- | --- |
| G1 | Nobody approves, rejects, or decides their own timesheet, timesheet correction, leave, attendance correction, task proposal, deadline or estimate revision, target, or appraisal. |
| G2 | A reviewer is never an assignee of the task they review. |
| G3 | A Team Leader's own requests (leave, corrections, revisions on their own tasks) are decided by Management. |
| G4 | A target proposed by a Team Leader is inactive until Management approves it. |
| G5 | A task proposed by an employee counts toward KPI only after it is approved and its final review has passed. |
| G6 | The last active Super Admin cannot be deactivated, demoted, or have `role:manage` removed. |
| G7 | A deactivated user cannot sign in, and all their sessions are revoked. |
| G8 | A published appraisal is frozen for everyone. |
| G9 | An approved timesheet entry is changed only through an approved correction. |
| G10 | Employee screens never contain another employee's scores, rankings, or comparisons, whatever the permission. |

When there is only one Management user, their own records are decided by a Super Admin (G1).

## 5. What employees can never reach

Stated as test cases, because these are what the IDOR suite attempts on every endpoint:

- Another employee's tasks, timesheets, attendance, leave, evidence, reviews, files, or appraisals, by changing an ID in a URL or request body.
- Any unpublished score, their own included.
- Any list, count, average, or chart that includes another employee.
- An export containing rows outside their scope.

For Team Leaders the same attempts are made against employees outside their department, and against draft appraisal scores inside it.

## 6. Open points

Assumptions in this matrix that the brief does not settle (see `DECISIONS.md`):

- Leave and attendance corrections are approved by Team Leaders for their department (A-04).
- Policies and holidays are managed by Super Admin and Management (A-05).
- Team Leaders cannot see their team's published appraisals (A-06).
- The audit log is readable by Management as well as Super Admin (A-14).
