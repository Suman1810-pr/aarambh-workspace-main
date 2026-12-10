# Data model

Entity-relationship diagrams, one per domain. The diagrams show keys and the columns that carry a rule; routine columns are listed under "Every table" and not repeated.

This is the model `prisma/schema.prisma` is written from in Phase 1. Tables added to the brief's list are marked **added** with the reason.

## Every table

- `id` — ULID string primary key.
- `createdAt`, `updatedAt` — UTC.
- Business records also have `deletedAt` (soft deletion).
- History tables (revisions, reviews, ledger, audit, activity) have no update or delete path.

Types used below: `decimal72` is `Decimal(7,2)` for hours, `decimal52` is `Decimal(5,2)` for scores.

## 1. Identity and access

```mermaid
erDiagram
  User ||--o| Employee : "is"
  User }o--|| Role : "has"
  Role ||--o{ RolePermission : "grants"
  Permission ||--o{ RolePermission : "granted_by"
  User ||--o{ Session : "owns"
  User ||--o{ LoginHistory : "attempts"

  User {
    string id PK
    string email UK
    string passwordHash
    string roleId FK
    string employeeId FK "nullable, unique"
    string status "active or disabled"
    boolean mustChangePassword
    int failedLoginCount
    datetime lockedUntil
  }
  Role {
    string id PK
    string key UK "super_admin, management, team_leader, employee"
    boolean isSystem
  }
  Permission {
    string id PK
    string key UK "resource:action"
  }
  RolePermission {
    string roleId FK
    string permissionId FK
    string scope "own, department, all"
  }
  Session {
    string id PK
    string userId FK
    string tokenHash UK
    datetime expiresAt
    datetime revokedAt
  }
  LoginHistory {
    string id PK
    string userId FK "nullable"
    string emailTried
    boolean success
    string failureReason
    string ipAddress
  }
```

- A user without an employee record is possible (a pure administrator).
- `RolePermission` is unique on `(roleId, permissionId)`.

## 2. Organisation

```mermaid
erDiagram
  Department ||--o{ Designation : "has"
  Department ||--o{ DepartmentLead : "led_by"
  Employee ||--o{ DepartmentLead : "leads"
  Employee ||--o{ EmployeePosition : "history"
  Department ||--o{ EmployeePosition : "in"
  Designation ||--o{ EmployeePosition : "as"
  Employee ||--o{ EmployeeSkill : "has"
  Skill ||--o{ EmployeeSkill : "rated"

  Department {
    string id PK
    string code UK
    string name
    boolean isActive
  }
  Designation {
    string id PK
    string departmentId FK
    string name
  }
  DepartmentLead {
    string id PK
    string departmentId FK
    string employeeId FK
    date effectiveFrom
    date effectiveTo "nullable"
  }
  Employee {
    string id PK
    string employeeCode UK "generated pattern"
    string fullName
    string email
    string mobile
    string photoFileId FK
    date joiningDate
    date exitDate "nullable"
    string departmentId FK "current, copied from position"
    string designationId FK "current"
    string managerId FK "current"
    string status "current"
  }
  EmployeePosition {
    string id PK
    string employeeId FK
    string departmentId FK
    string designationId FK
    string managerId FK
    string status
    date effectiveFrom
    date effectiveTo "nullable"
    string changeReason
  }
  Skill {
    string id PK
    string name UK
  }
  EmployeeSkill {
    string employeeId FK
    string skillId FK
    int proficiency "1 to 5"
  }
```

- `EmployeePosition` is the truth for department, designation, manager, and status on any past date. Reports and appraisals read it by date.
- The "current" columns on `Employee` are a copy for fast filtering, updated in the same transaction as the position row.
- **Added: `DepartmentLead`.** Lets one person lead several departments and keeps the history of who led when. Department scope is resolved from it.
- **Added: `Skill`.** A shared list, so skills are not free text spelled three ways.

## 3. Work

```mermaid
erDiagram
  Project ||--o{ ProjectMember : "has"
  Employee ||--o{ ProjectMember : "member"
  Project ||--o{ Task : "contains"
  Department ||--o{ Task : "owns"
  TaskCategory ||--o{ Task : "classifies"
  ComplexityLevel ||--o{ Task : "weights"
  TaskRecurrence ||--o{ Task : "generates"
  Task ||--o{ TaskAssignment : "assigned"
  Employee ||--o{ TaskAssignment : "works"
  Task ||--o{ Subtask : "has"
  Task ||--o{ TaskChecklistItem : "has"
  Task ||--o{ TaskDependency : "blocked_by"
  Task ||--o{ TaskComment : "has"
  Task ||--o{ TaskAttachment : "has"
  Task ||--o{ TaskActivity : "logs"
  Task ||--o{ TaskDeadlineRevision : "revised"
  Task ||--o{ TaskEstimateRevision : "revised"

  Project {
    string id PK
    string code UK "generated pattern"
    string name
    string type "client or internal"
    string status "planning, active, on_hold, completed, cancelled"
    string departmentId FK
    string ownerId FK
    date startDate
    date endDate
    decimal72 estimatedHours
    int version
  }
  ProjectMember {
    string projectId FK
    string employeeId FK
    date joinedOn
    date leftOn "nullable"
  }
  TaskCategory {
    string id PK
    string departmentId FK "nullable"
    string name
  }
  ComplexityLevel {
    string id PK
    string key UK "S, M, L, XL"
    decimal multiplier
    boolean isActive
  }
  Task {
    string id PK
    string code UK
    string title
    string departmentId FK
    string projectId FK "nullable"
    string categoryId FK
    string complexityLevelId FK "set at approval"
    string status
    string priority
    string creatorId FK
    boolean isProposal
    string approvedById FK
    decimal72 originalEstimateHours "never changes"
    decimal72 currentEstimateHours
    date startDate
    datetime originalDeadline "never changes"
    datetime currentDeadline
    datetime firstSubmittedAt "set once"
    datetime finalApprovedAt
    string holdReason
    string recurrenceId FK "nullable"
    int version
  }
  TaskAssignment {
    string id PK
    string taskId FK
    string employeeId FK
    decimal72 allocatedHours
    decimal contributionShare "0 to 1, shares total 1"
    datetime assignedAt
    datetime unassignedAt "nullable"
  }
  Subtask {
    string id PK
    string taskId FK
    string title
    boolean isDone
  }
  TaskChecklistItem {
    string id PK
    string taskId FK
    string label
    boolean isMandatory
    boolean isDone
  }
  TaskDependency {
    string taskId FK
    string dependsOnTaskId FK
  }
  TaskComment {
    string id PK
    string taskId FK
    string authorId FK
    string body
    json mentions
  }
  TaskAttachment {
    string id PK
    string taskId FK
    string fileAssetId FK
  }
  TaskActivity {
    string id PK
    string taskId FK
    string actorId FK
    string type
    json data
  }
  TaskRecurrence {
    string id PK
    string frequency "daily, weekly, monthly"
    boolean skipNonWorkingDays
    date nextRunOn
    date lastGeneratedFor
    json template
  }
  TaskDeadlineRevision {
    string id PK
    string taskId FK
    datetime originalValue
    datetime previousValue
    datetime newValue
    string reasonCategory "employee, client, management, dependency, other"
    boolean employeeCaused
    string reason
    string requestedById FK
    string approvedById FK
    string status
  }
  TaskEstimateRevision {
    string id PK
    string taskId FK
    decimal72 originalValue
    decimal72 previousValue
    decimal72 newValue
    string reasonCategory
    boolean employeeCaused
    string reason
    string requestedById FK
    string approvedById FK
    string status
  }
```

- `originalEstimateHours`, `originalDeadline`, and `firstSubmittedAt` are written once. The KPI engine reads these, not the current values.
- Reassignment history is the set of `TaskAssignment` rows with `unassignedAt` filled in.
- `TaskDependency` is unique on the pair. The service rejects a new edge that would close a loop.
- A generated recurring task is unique on `(recurrenceId, the date it was generated for)`, which is what makes generation safe to repeat.
- **Added: `ComplexityLevel`.** The brief requires configurable multipliers, so they cannot be an enum in code.

## 4. Time

```mermaid
erDiagram
  Employee ||--o{ TimerSession : "runs"
  TimerSession ||--o{ TimerSegment : "split_into"
  Task ||--o{ TimerSession : "timed"
  Employee ||--o{ Timesheet : "submits"
  Timesheet ||--o{ TimesheetEntry : "contains"
  Timesheet ||--o{ TimesheetApproval : "decisions"
  TimeCategory ||--o{ TimesheetEntry : "classifies"
  Task ||--o{ TimesheetEntry : "logged_on"
  TimerSession ||--o{ TimesheetEntry : "produces"
  TimesheetEntry ||--o{ TimesheetEntryRevision : "revised"

  TimeCategory {
    string id PK
    string key UK
    string name
    boolean isProductive "break is false"
    boolean requiresTask
  }
  TimerSession {
    string id PK
    string employeeId FK
    string taskId FK "nullable"
    string timeCategoryId FK
    string status "running, paused, stopped, auto_stopped"
    int activeSlot "1 while open, NULL when closed"
    datetime startedAt
    datetime endedAt
    boolean autoStopped
    datetime confirmedEndAt
    string exceptionGrantedById FK
  }
  TimerSegment {
    string id PK
    string timerSessionId FK
    datetime startedAt "server time"
    datetime endedAt "server time"
  }
  Timesheet {
    string id PK
    string employeeId FK
    date weekStart
    string status "draft, submitted, approved, rejected, correction_requested"
    datetime submittedAt
    int version
  }
  TimesheetEntry {
    string id PK
    string timesheetId FK
    string employeeId FK
    date workDate
    string taskId FK "nullable"
    string timeCategoryId FK
    string reworkRecordId FK "nullable"
    datetime startAt
    datetime endAt
    decimal72 durationHours
    string source "timer or manual"
    string manualReason "required when manual"
    string description
    int revisionNo
  }
  TimesheetEntryRevision {
    string id PK
    string entryId FK
    int revisionNo
    json before
    json after
    string reason
    string changedById FK
    string approvedById FK
  }
  TimesheetApproval {
    string id PK
    string timesheetId FK
    string action "submitted, approved, rejected, correction_requested, comment"
    string actorId FK
    string comment
  }
```

- **One active timer.** `TimerSession` has a unique key on `(employeeId, activeSlot)`. An open timer holds slot 1; closing it sets the slot to NULL. A second open timer for the same employee is refused by the database. An authorised exception uses slot 2.
- **Added: `TimerSegment`.** Pause and resume need more than one start and end. Elapsed time is the sum of segments, each stamped by the server.
- Stopping a timer writes one `TimesheetEntry` per segment per calendar day, which handles pauses and midnight crossing.
- `Timesheet` is unique on `(employeeId, weekStart)`.
- An entry linked to a `ReworkRecord` is rework time.
- An approved entry is never edited. A correction adds a `TimesheetEntryRevision` and bumps `revisionNo`.

## 5. Quality

```mermaid
erDiagram
  Task ||--o{ EvidenceItem : "proves"
  Task ||--o{ QualityReview : "reviewed_in"
  QualityReview ||--o{ QualityReviewScore : "rates"
  QualityCriterion ||--o{ QualityReviewScore : "against"
  QualityReview ||--o| ReworkRecord : "may_require"
  ReworkRecord ||--o{ ReworkAttribution : "attributed_to"
  Employee ||--o{ ReworkAttribution : "responsible"

  QualityCriterion {
    string id PK
    string departmentId FK "nullable"
    string designationId FK "nullable"
    string name
    boolean isActive
  }
  EvidenceItem {
    string id PK
    string taskId FK
    int cycleNo
    string type "image, document, url, repository, design, report"
    string fileAssetId FK "nullable"
    string url
    string addedById FK
  }
  QualityReview {
    string id PK
    string taskId FK
    int cycleNo
    string reviewerId FK
    string decision "approved or rework"
    decimal overallStars
    decimal52 overallScore
    boolean isFirstPass
    string feedback
    datetime submittedAt
    datetime reviewedAt
  }
  QualityReviewScore {
    string reviewId FK
    string criterionId FK
    int stars "1 to 5"
  }
  ReworkRecord {
    string id PK
    string reviewId FK "unique"
    string taskId FK
    string reason
    boolean employeeCaused
    string causeOverriddenById FK
    string overrideJustification
    datetime requestedAt
    datetime resubmittedAt
    decimal72 reworkHours
  }
  ReworkAttribution {
    string reworkRecordId FK
    string employeeId FK
  }
```

- `QualityReview` is unique on `(taskId, cycleNo)` and is never edited. A task has as many cycles as it takes.
- The first cycle has `isFirstPass` true. First-pass yield is reported from it; the KPI uses the final cycle.
- `employeeCaused` is set from the reason. For "Other" the reviewer sets it. Management can override it, with a justification.
- **Added: `ReworkAttribution`.** On a task with several assignees the reviewer names who the rework belongs to. Default is all of them.

## 6. Attendance and leave

```mermaid
erDiagram
  AttendancePolicy ||--o{ Attendance : "applied_to"
  Employee ||--o{ Attendance : "records"
  Attendance ||--o{ AttendanceCorrection : "corrected_by"
  LeaveType ||--o{ LeavePolicy : "governed_by"
  LeaveType ||--o{ LeaveLedger : "tracks"
  Employee ||--o{ LeaveLedger : "balance"
  Employee ||--o{ LeaveApplication : "applies"
  LeaveType ||--o{ LeaveApplication : "of_type"
  LeaveApplication ||--o{ LeaveLedger : "posts"

  AttendancePolicy {
    string id PK
    date effectiveFrom
    date effectiveTo "nullable"
    string startTime "09:30"
    string endTime "18:00"
    decimal72 expectedHours "8.00"
    int graceMinutes "15"
    int breakMinutes "30"
    decimal72 halfDayThresholdHours "4.00"
    json weekdays "1 to 6 means Monday to Saturday"
    json lateRules
    int version
  }
  SpecialWorkingDay {
    string id PK
    date workDate UK
    string note
  }
  Holiday {
    string id PK
    date holidayDate
    string name
    boolean isOptional
  }
  Attendance {
    string id PK
    string employeeId FK
    date workDate
    datetime checkInAt "server time"
    datetime checkOutAt "server time"
    decimal72 workedHours
    string status
    int lateMinutes
    boolean missingCheckout
    string policyId FK
  }
  AttendanceCorrection {
    string id PK
    string attendanceId FK
    datetime requestedCheckInAt
    datetime requestedCheckOutAt
    string reason
    string status "pending, approved, rejected"
    string decidedById FK
  }
  LeaveType {
    string id PK
    string key UK
    boolean isPaid
    boolean halfDayAllowed
    boolean documentRequired
  }
  LeavePolicy {
    string id PK
    string leaveTypeId FK
    date effectiveFrom
    decimal annualQuota
    string accrual "none or monthly"
    decimal carryForwardCap
  }
  LeaveLedger {
    string id PK
    string employeeId FK
    string leaveTypeId FK
    string entryType "credit or debit"
    decimal days
    string reason
    string leaveApplicationId FK "nullable"
    string createdById FK
  }
  LeaveApplication {
    string id PK
    string employeeId FK
    string leaveTypeId FK
    date startDate
    date endDate
    boolean startHalfDay
    boolean endHalfDay
    decimal dayCount
    string status
    string decidedById FK
    string documentFileId FK
  }
```

- **Working days are configurable.** `AttendancePolicy.weekdays` holds the working weekdays. The default is Monday to Saturday.
- **Added: `SpecialWorkingDay`.** Turns one date that would be a weekly off or holiday into a working day, for example a working Sunday.
- A date is a working day when it is in the policy's weekdays or is a special working day, and is not a holiday (a special working day wins over a holiday).
- A policy is never edited once it has been applied. A change creates a new row with a new `effectiveFrom`.
- `Attendance` is unique on `(employeeId, workDate)`. Check-in and check-out take the server's clock.
- A leave balance is the sum of `LeaveLedger` rows. Nothing overwrites a balance.

## 7. Performance

```mermaid
erDiagram
  KRA ||--o{ EmployeeKRA : "held_as"
  Employee ||--o{ EmployeeKRA : "holds"
  KPIWeightSet ||--o{ KPIWeightItem : "weights"
  KPIDefinition ||--o{ KPIWeightItem : "weighted"
  KPIDefinition ||--o{ KPITarget : "targeted"
  Employee ||--o{ KPITarget : "assigned"
  Employee ||--o{ ManagerRating : "rated"
  Employee ||--o{ KPIEvaluation : "evaluated"
  KPIWeightSet ||--o{ KPIEvaluation : "used_by"
  KPIEvaluation ||--o{ KPIScoreComponent : "made_of"
  KPIDefinition ||--o{ KPIScoreComponent : "scores"
  Employee ||--o{ MonthlyAppraisal : "appraised"
  KPIEvaluation ||--o| MonthlyAppraisal : "frozen_in"
  MonthlyAppraisal ||--o{ AppraisalAdjustment : "adjusted"
  MonthlyAppraisal ||--o{ AppraisalFeedback : "feedback"
  Employee ||--o{ PerformanceImprovementPlan : "supported_by"
  PerformanceImprovementPlan ||--o{ ImprovementPlanReview : "reviewed"

  KRA {
    string id PK
    string departmentId FK
    string designationId FK "nullable"
    string title
  }
  EmployeeKRA {
    string employeeId FK
    string kraId FK
  }
  KPIDefinition {
    string id PK
    string key UK
    string slot "one of the six"
    string source
    string direction "higher or lower"
    decimal normMin
    decimal normMax
    int minSample
    string formulaVersion
  }
  KPIWeightSet {
    string id PK
    string departmentId FK "nullable"
    string designationId FK "nullable"
    date effectiveFrom
    date effectiveTo "nullable"
    int version
  }
  KPIWeightItem {
    string weightSetId FK
    string kpiDefinitionId FK
    decimal52 weight "items total 100"
  }
  KPITarget {
    string id PK
    string employeeId FK
    string kpiDefinitionId FK
    string periodMonth "YYYY-MM"
    string targetType "numeric, percentage, checklist"
    decimal baseValue
    string status "proposed, approved, locked"
    string proposedById FK
    string approvedById FK
    int revisionNo
    string revisionReason
  }
  ManagerRating {
    string id PK
    string employeeId FK
    string periodMonth
    int rating "1 to 5"
    string notes
    string ratedById FK
  }
  KPIEvaluation {
    string id PK
    string employeeId FK
    string periodMonth
    int version
    string formulaVersion
    string weightSetId FK
    decimal52 finalScore
    string grade
    decimal52 coveragePct
    boolean needsManualReview
    json inputs
    datetime calculatedAt
  }
  KPIScoreComponent {
    string id PK
    string evaluationId FK
    string kpiDefinitionId FK
    string state "scored, not_applicable, insufficient"
    decimal rawValue
    decimal52 normalisedScore
    decimal52 weight
    decimal52 contribution
    json sources "task and review ids"
  }
  MonthlyAppraisal {
    string id PK
    string employeeId FK
    string periodMonth
    string status
    string evaluationId FK
    decimal52 finalScore
    string grade
    string approvedById FK
    datetime publishedAt
    datetime acknowledgedAt
    string employeeComment
  }
  AppraisalAdjustment {
    string id PK
    string appraisalId FK
    string kpiDefinitionId FK "nullable means overall"
    decimal52 previousScore
    decimal52 revisedScore
    string reason
    string authorId FK
  }
  AppraisalFeedback {
    string id PK
    string appraisalId FK
    string kind "strength, improvement, comment"
    string body
    boolean visibleToEmployee
  }
  PerformanceImprovementPlan {
    string id PK
    string employeeId FK
    string status
    date startDate
    date endDate
    string employeeVisibleSummary
    string outcome
  }
  ImprovementPlanReview {
    string id PK
    string planId FK
    date reviewDate
    string feedback
    boolean visibleToEmployee
  }
```

- `KPIEvaluation` is unique on `(employeeId, periodMonth, version)`. Recalculating adds a version; it never overwrites.
- `KPIScoreComponent.sources` lists the exact task and review records behind the number. That is what Score Anatomy drills into.
- `MonthlyAppraisal` is unique on `(employeeId, periodMonth)` and points at the one evaluation version it froze.
- A target revision is a new `KPITarget` row with a higher `revisionNo` and a reason. The earlier row stays.
- **Added: `KPIWeightItem`.** The six weights of a set, one row each, so a set can be checked to total 100.
- **Added: `ManagerRating`.** The monthly 1 to 5 rating behind communication and discipline.
- **Added: `EmployeeKRA`.** An employee can hold several KRAs.

## 8. Platform

```mermaid
erDiagram
  User ||--o{ Notification : "receives"
  User ||--o{ NotificationPreference : "sets"
  User ||--o{ SavedView : "saves"
  User ||--o{ AuditLog : "acts"
  User ||--o{ FileAsset : "uploads"

  Notification {
    string id PK
    string userId FK
    string type
    string title
    string link
    datetime readAt
  }
  NotificationOutbox {
    string id PK
    string eventType
    string channel "in_app now, email and whatsapp later"
    string userId FK
    json payload
    string status
    int attempts
    string dedupeKey UK
  }
  NotificationPreference {
    string userId FK
    string eventType
    string channel
    boolean enabled
  }
  Job {
    string id PK
    string type
    json payload
    datetime runAt
    string status "pending, running, done, failed"
    int attempts
    string lockedBy
    datetime lockedAt
    string dedupeKey UK
    string lastError
  }
  FileAsset {
    string id PK
    string storageKey UK "random name on disk"
    string originalName
    string mimeType "from file contents"
    int sizeBytes
    string sha256
    string ownerType
    string ownerId
    string uploadedById FK
  }
  AuditLog {
    string id PK
    string actorUserId FK
    string action
    string entityType
    string entityId
    json before
    json after
    string requestId
    string ipAddress
  }
  SystemSetting {
    string key PK
    json value
    int version
    string updatedById FK
  }
  IdempotencyKey {
    string key PK
    string userId FK
    string route
    json response
  }
  SavedView {
    string id PK
    string userId FK
    string module
    string name
    json config
  }
```

- `AuditLog` is insert-only.
- `FileAsset.ownerType` and `ownerId` name the record a file belongs to. A download is allowed when the user may read that record.
- **Added: `NotificationPreference`.** Per-user, per-channel switches, required by the brief.
- **Added: `IdempotencyKey`.** Stores the first response to a critical write so a repeat returns it.
- **Added: `SavedView`.** Saved table filters and task views.

## Indexes

Every foreign key is indexed. In addition:

| Table | Index | For |
| --- | --- | --- |
| Task | `(departmentId, status)`, `(projectId, status)`, `(currentDeadline)`, `(finalApprovedAt)` | Task lists, overdue queue, monthly KPI |
| TaskAssignment | `(employeeId, unassignedAt)` | "My tasks" |
| TimesheetEntry | `(employeeId, workDate)`, `(taskId)`, `(timesheetId)` | Week grid, task hours |
| Timesheet | `(status, weekStart)` | Approval queue |
| QualityReview | `(reviewerId, reviewedAt)`, `(taskId, cycleNo)` | Review queue, cycles |
| Attendance | `(employeeId, workDate)` unique, `(workDate, status)` | Calendar, daily report |
| LeaveApplication | `(employeeId, startDate)`, `(status)` | Overlap check, approvals |
| LeaveLedger | `(employeeId, leaveTypeId)` | Balance |
| KPIEvaluation | `(employeeId, periodMonth, version)` unique | History |
| Notification | `(userId, readAt)` | Unread count |
| Job | `(status, runAt)` | Worker poll |
| AuditLog | `(entityType, entityId)`, `(actorUserId, createdAt)` | Record history |
| EmployeePosition | `(employeeId, effectiveFrom)` | "As of" lookups |
