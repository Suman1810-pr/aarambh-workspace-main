# Phase 4 plan — Timesheets, evidence, submit-for-review

**Status:** Approved for continuous execution (C-14 cadence).  
**Date:** 2026-12-01  
**Depends on:** Phase 3 signed off (C-14).

Sources: `docs/ERD.md` (Time + EvidenceItem), `docs/STATE-MACHINES.md` §1 + §3, `docs/PERMISSIONS.md`, Phase 3 app.

---

## Goal

Employees submit weekly timesheets; Management approves/rejects/requests correction; Team Leaders comment. Manual timesheet entries work. Assignees upload evidence and **submit for review** when preconditions pass (evidence, mandatory checklist, no open timer, no unfinished deps). Quality scoring stays in Phase 5.

---

## Confirmed defaults

| Item | Choice |
| --- | --- |
| Scope | Full timesheet workflow + EvidenceItem + submit-for-review |
| Quality scoring / rework / Approved | Phase 5 |
| Slot-2 timer | Deferred |
| Local / MySQL | SQLite + offline MySQL migration; no CloudPanel |
| Honesty | Never claim a test passed unless run |

---

## Workstreams

1. **Schema** — `TimesheetApproval`, `TimesheetEntryRevision`, `EvidenceItem`; migration + seed
2. **Permissions** — wire `timesheet:submit|approve|comment`, correction keys, `evidence:upload`, `task:submit`
3. **Services** — timesheet mutate/submit/approve/reject/correction/comment/manual entry; evidence add; unlock `submitted_for_review` transition
4. **UI** — interactive `/timesheets`, Mgmt pending inbox, task evidence + Submit for review
5. **Tests + report** — unit/integration/e2e; `PHASE-4-REPORT.md`

## Gate

Build; migrations; timesheet state machine under policy; evidence + submit; tests recorded; MySQL unused.

## Non-goals

Quality review UI, rework, KPI, attendance, CloudPanel, git commit unless asked.
