# Phase 6 report — KPI maths foundation

**Date:** 2026-12-01 · Continuous cadence

## Built (lite)

`lib/kpi/math.ts` — normalise higher/lower, coverage rescale, grades, review star→score.  
`lib/kpi/fixtures.ts` — KPI-SPEC §9 fixtures **1A** (30.00 D provisional) and **1B** (90.00 A+ provisional).  
Unit tests: `tests/unit/kpi-math.test.ts`, `tests/unit/kpi-fixtures.test.ts`.

## Gaps (pre full §7 delivery)

Persisted `KPIEvaluation` month-close job, weight-set admin UI, remaining KPI-SPEC fixtures 2–8, appraisal publication screens.

---

## Master Prompt §7 full delivery addendum (MySQL)

**Date:** 2026-12-01 · Formula version `v1`

### Schema / permissions

- Migration `20261201223000_phase6_kpi_appraisal`: KRA, EmployeeKRA, KPIDefinition, KPIWeightSet/Item, KPITarget, ManagerRating, KPIEvaluation, KPIScoreComponent, MonthlyAppraisal, AppraisalAdjustment/Feedback, PIP + reviews.
- Permissions: `kpi:configure`, `kpi:read_live`, `appraisal:calculate|adjust|approve|publish|read_published|acknowledge`.

### Engine

- Pure metrics in `lib/kpi/metrics.ts` + fixtures **1A–8** golden tests.
- Orchestrator `services/performance/evaluate.ts`: weight-set resolution (designation → dept → global), available-day pro-rate, credited tasks by `finalApprovedAt`, versioned immutable snapshots.

### Appraisal

- Workflow collecting → calculated → under_review → adjusted → approved → published → acknowledged.
- Append-only adjustments; self-approve blocked; publish freezes recalculation; PIP create/flag only.
- Month-close checklist on `/appraisals`.

### UI

- `/settings/kpi`, `/appraisals`, `/appraisals/[id]` Score Anatomy, `/appraisals/targets`, `/my-appraisal` (published only).

### Tests

- Unit: fixtures 1–8 hand-calculated finals.
- Integration: unpublished IDOR, append-only adjustments, freeze after publish, self-approve.
- Playwright: calculate → adjust → approve → publish → acknowledge.

**Status:** Waiting for approval before further phase execute.
