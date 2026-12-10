# State machines

The allowed status changes for each workflow, and who may make them. The server rejects any change not listed here. The UI offers only the changes the server would accept.

"Lead" means a Team Leader of the record's department. "Mgmt" means Management or Super Admin. The guards in `PERMISSIONS.md` (no self-approval, reviewer is never the assignee) apply to every row.

## 1. Task

```mermaid
stateDiagram-v2
  [*] --> New: created by Lead or Mgmt
  [*] --> PendingApproval: proposed by employee
  PendingApproval --> Assigned: proposal approved
  PendingApproval --> Cancelled: proposal rejected or withdrawn
  New --> Assigned: assigned
  Assigned --> InProgress: work starts
  Assigned --> OnHold: put on hold
  InProgress --> OnHold: put on hold
  OnHold --> Assigned: resumed
  OnHold --> InProgress: resumed
  InProgress --> SubmittedForReview: submitted
  SubmittedForReview --> Approved: review passed
  SubmittedForReview --> ReworkRequired: rework requested
  ReworkRequired --> InProgress: rework starts
  New --> Cancelled: cancelled
  Assigned --> Cancelled: cancelled
  InProgress --> Cancelled: cancelled
  OnHold --> Cancelled: cancelled
  ReworkRequired --> Cancelled: cancelled
  Approved --> [*]
  Cancelled --> [*]
```

| From | To | Who | Conditions |
| --- | --- | --- | --- |
| (none) | New | Lead, Mgmt | Title, description, department, category, priority. |
| (none) | Pending Approval | Employee | Same fields, plus a proposed estimate and deadline. |
| Pending Approval | Assigned | Lead, Mgmt (not the proposer) | Approver confirms estimate, complexity, and assignee. The task becomes an official KPI target from here. |
| Pending Approval | Cancelled | Lead, Mgmt, or the proposer | Reason required. |
| New | Assigned | Lead, Mgmt | Assignee or assignees, shares totalling 100%, estimate, complexity, start date, and deadline are set. |
| Assigned | In Progress | Assignee | Happens automatically when the assignee starts a timer on the task. A warning is shown if a dependency is unfinished. |
| Assigned, In Progress | On Hold | Assignee, Lead, Mgmt | Reason required. A running timer on the task is stopped. |
| On Hold | Assigned or In Progress | Assignee, Lead, Mgmt | Returns to the status it was in before the hold. |
| In Progress | Submitted for Review | Assignee | At least one evidence item. Every mandatory checklist item done. No unfinished dependency. No timer running on the task. |
| Submitted for Review | Approved | Lead, Mgmt (not an assignee) | Every quality criterion rated. Creates an immutable review cycle. |
| Submitted for Review | Rework Required | Lead, Mgmt (not an assignee) | Every criterion rated, a rework reason, and comments. Creates the review cycle and a rework record. |
| Rework Required | In Progress | Assignee | Automatic on timer start. Time logged from here is linked to the rework record. |
| New, Assigned, In Progress, On Hold, Rework Required | Cancelled | Lead, Mgmt | Reason required. |

Rules that are not transitions:

- **Approved and Cancelled are final.** Follow-up work is a new task linked to the old one.
- **A submission cannot be withdrawn.** The first submission time is recorded once and is what deadline adherence reads. Allowing a withdrawal would let a placeholder submission beat a deadline.
- **Dependencies.** Adding a dependency that would create a loop is rejected.
- **Timer.** A timer can be started on a task only in Assigned, In Progress, or Rework Required.
- **Edits.** Title and description can be edited until Approved. Estimate and deadline change only through revisions. Every change is written to the activity log.
- **Version.** An update carrying a stale `version` is rejected with a conflict, and the UI shows what changed.

### Deadline and estimate revisions

```mermaid
stateDiagram-v2
  [*] --> Requested
  Requested --> ApprovedRev: approved
  Requested --> RejectedRev: rejected
  ApprovedRev --> [*]
  RejectedRev --> [*]
```

| From | To | Who | Conditions |
| --- | --- | --- | --- |
| (none) | Requested | Assignee, Lead, Mgmt | New value, reason category (employee, client, management, dependency, other), and a written reason. For "other" the approver marks whether it is employee-caused. |
| Requested | Approved | Lead, Mgmt (not the requester) | The task's current value changes. The original value never does. |
| Requested | Rejected | Lead, Mgmt (not the requester) | Reason required. |

A deadline revision made directly by a Lead or Mgmt on someone else's task is recorded as requested and approved in one step. An estimate revision always needs a second person.

## 2. Timer

```mermaid
stateDiagram-v2
  [*] --> Running: start
  Running --> Paused: pause
  Paused --> Running: resume
  Running --> Stopped: stop
  Paused --> Stopped: stop
  Running --> AutoStopped: exceeded maximum
  Paused --> AutoStopped: exceeded maximum
  AutoStopped --> Stopped: employee confirms end time
  Stopped --> [*]
```

| From | To | Who | Conditions |
| --- | --- | --- | --- |
| (none) | Running | Employee | No other open timer (enforced by the database). Task is in a status that allows time. A work description may be added now or at stop. |
| Running | Paused | Employee | Closes the current segment at the server's time. |
| Paused | Running | Employee | Opens a new segment at the server's time. |
| Running, Paused | Stopped | Employee | Work description required. Writes one timesheet entry per segment per calendar day. |
| Running, Paused | Auto-stopped | Worker job | Open longer than the configured maximum (default 10 hours). The entry is flagged. |
| Auto-stopped | Stopped | Employee | Confirms or corrects the real end time. The correction is audited. |

- Elapsed time is always the sum of segments from server timestamps. The browser only displays it.
- A segment that crosses midnight in the company timezone is split at midnight.
- A new entry that overlaps an existing one for the same employee is rejected.

## 3. Timesheet (weekly)

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Submitted: submit
  Submitted --> ApprovedTs: approve
  Submitted --> RejectedTs: reject
  Submitted --> CorrectionRequested: request correction
  RejectedTs --> Submitted: resubmit
  CorrectionRequested --> Submitted: resubmit
  ApprovedTs --> ApprovedTs: approved correction adds a revision
```

| From | To | Who | Conditions |
| --- | --- | --- | --- |
| Draft | Submitted | Employee | No open timer in that week. No overlapping entries. Every manual entry has a reason. A summary is shown first. |
| Submitted | Approved | Mgmt (not the owner) | Entries become immutable. |
| Submitted | Rejected | Mgmt (not the owner) | Reason required. The whole week is returned. |
| Submitted | Correction Requested | Mgmt (not the owner) | Names the entries to fix, with a comment on each. |
| Rejected, Correction Requested | Submitted | Employee | After editing. |
| Approved | Approved (new revision) | Employee requests, Mgmt approves | Reason required. The old values are kept in `TimesheetEntryRevision`. |

Team Leaders can read and comment at every stage. They cannot change the status.

## 4. Attendance

A day's status is computed, not chosen. The first matching rule wins.

| # | Condition | Status |
| --- | --- | --- |
| 1 | The date is a holiday and not a special working day | Holiday |
| 2 | The weekday is not in the policy's working days and the date is not a special working day | Weekly Off |
| 3 | Approved full-day leave | On Leave |
| 4 | No check-in | Absent |
| 5 | Approved half-day leave, or worked hours below the half-day threshold (4.00) | Half Day |
| 6 | Check-in after start time plus grace (09:45) | Late |
| 7 | Otherwise | Present |

- Worked hours are check-out minus check-in, minus the policy break (30 minutes).
- A day with a check-in and no check-out is shown with rule 6 or 7 and flagged "check-out missing". It is settled by a correction.
- Check-in and check-out take the server's time. A past date cannot be entered.
- A day before the joining date or after the exit date has no status.
- Late arrivals are counted and shown to managers. Nothing is deducted automatically.
- The policy in force on the date is used, so a policy change does not rewrite past days.

Attendance correction:

| From | To | Who | Conditions |
| --- | --- | --- | --- |
| (none) | Pending | Employee | Date, requested times, and a reason. |
| Pending | Approved | Lead, Mgmt (not the requester) | The day is recomputed. The original times are kept. |
| Pending | Rejected | Lead, Mgmt (not the requester) | Reason required. |

## 5. Leave

```mermaid
stateDiagram-v2
  [*] --> Pending: applied
  Pending --> ApprovedLv: approved
  Pending --> RejectedLv: rejected
  Pending --> ClarificationRequested: clarification requested
  ClarificationRequested --> Pending: resubmitted
  Pending --> CancelledLv: cancelled by employee
  ClarificationRequested --> CancelledLv: cancelled by employee
  ApprovedLv --> CancelledLv: cancelled
  RejectedLv --> [*]
  CancelledLv --> [*]
```

| From | To | Who | Conditions |
| --- | --- | --- | --- |
| (none) | Pending | Employee | Does not overlap the employee's other leave. Enough balance for paid types. Document attached when the type needs one. Weekly offs and holidays are left out of the day count. A warning is shown when teammates are away on the same days. |
| Pending | Approved | Lead, Mgmt (not the applicant) | A debit is written to the leave ledger in the same transaction. |
| Pending | Rejected | Lead, Mgmt (not the applicant) | Reason required. |
| Pending | Clarification Requested | Lead, Mgmt | Question required. |
| Clarification Requested | Pending | Employee | With an answer or changed dates. |
| Pending, Clarification Requested | Cancelled | Employee | Any time before a decision. |
| Approved | Cancelled | Employee before the start date; Mgmt after it | A matching credit is written to the ledger. The debit stays. |

Approved leave marks the days On Leave in attendance and reduces that month's KPI target in proportion.

## 6. KPI target

```mermaid
stateDiagram-v2
  [*] --> Proposed: proposed by Team Leader
  [*] --> ApprovedTg: set by Mgmt
  Proposed --> ApprovedTg: approved by Mgmt
  Proposed --> RejectedTg: rejected
  ApprovedTg --> Locked: month starts
  Locked --> Locked: revision with reason
  RejectedTg --> [*]
```

| From | To | Who | Conditions |
| --- | --- | --- | --- |
| (none) | Proposed | Lead | For an employee in their department, for a future month. Inactive until approved. |
| (none), Proposed | Approved | Mgmt (not the target's owner) | |
| Proposed | Rejected | Mgmt | Reason required. |
| Approved | Locked | Worker job | On the first day of the month. |
| Locked | Locked (new revision) | Mgmt | Reason required. The earlier value is kept as a previous revision. |

A month that starts with no approved target has no target. Task target achievement is then "not applicable" for that employee, not zero.

## 7. Appraisal

```mermaid
stateDiagram-v2
  [*] --> CollectingData
  CollectingData --> Calculated: month closed
  Calculated --> UnderReview: review opened
  UnderReview --> Adjusted: adjustment recorded
  Adjusted --> Adjusted: further adjustment
  UnderReview --> Calculated: recalculated
  Adjusted --> Calculated: recalculated
  UnderReview --> ApprovedAp: approved
  Adjusted --> ApprovedAp: approved
  ApprovedAp --> Published: published
  Published --> Acknowledged: employee acknowledges
  Acknowledged --> [*]
```

| From | To | Who | Conditions |
| --- | --- | --- | --- |
| Collecting Data | Calculated | Worker job or Mgmt | The month has ended. The month-close checklist lists pending timesheets and tasks still awaiting review. It warns; it does not block. |
| Calculated | Under Management Review | Mgmt | |
| Under Review | Adjusted | Mgmt | Per KPI or overall. Previous score, revised score, and a reason are recorded. |
| Adjusted | Adjusted | Mgmt | Each adjustment is a new record. |
| Under Review, Adjusted | Calculated | Mgmt | Recalculation creates a new evaluation version. Earlier versions and adjustments stay on record. |
| Under Review, Adjusted | Approved | Mgmt (not the appraisee) | When coverage is below the threshold, the approver must record why the result stands. |
| Approved | Published | Mgmt | A consequence summary is shown first. The appraisal is frozen from here. |
| Published | Acknowledged | The employee | An optional comment is stored. Neither changes the score. |

Visibility by status:

| Status | Management, Super Admin | Team Leader | Employee |
| --- | --- | --- | --- |
| Collecting Data to Approved | Full live calculation | Operational metrics only | Nothing |
| Published, Acknowledged | Everything | Own appraisal only | Score, grade, KPI breakdown, manager comments, improvement areas, history |

## 8. Performance improvement plan

| From | To | Who | Conditions |
| --- | --- | --- | --- |
| (none) | Draft | Mgmt | The system may suggest one after two consecutive months at C or D. It never opens one itself. |
| Draft | Active | Mgmt | Targets, review dates, and the summary the employee will see. |
| Active | Completed | Mgmt | Outcome recorded. |
| Active | Closed Early | Mgmt | Reason required. |

No status of a plan triggers anything else in the system.

## 9. Project

| From | To | Who |
| --- | --- | --- |
| Planning | Active, Cancelled | Lead, Mgmt |
| Active | On Hold, Completed, Cancelled | Lead, Mgmt |
| On Hold | Active, Cancelled | Lead, Mgmt |

- Completed needs every task Approved or Cancelled.
- Completed and Cancelled are final. Tasks cannot be added to them.

## 10. Job

| From | To | When |
| --- | --- | --- |
| Pending | Running | A worker claims it with a conditional update. |
| Running | Done | The handler finished. |
| Running | Pending | The handler failed and attempts remain, or the job ran past its timeout. |
| Running | Failed | The handler failed and no attempts remain. Reported on the health screen. |
