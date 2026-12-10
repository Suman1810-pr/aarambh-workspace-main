# KPI and appraisal specification

The exact maths behind every score. Phase 6 implements this as pure functions in the performance service, and the eight fixtures in section 9 become its unit tests.

Formula version: `v1`. Every stored evaluation records the version it was calculated with.

## 1. What the maths must guarantee

1. **Hours are not an input to any score.** Total hours worked appear nowhere below. Only hours on a specific task, compared with that task's estimate, are used.
2. **Every number is traceable.** Each score stores its raw value, its normalised value, its weight, its contribution, and the IDs of the tasks and reviews behind it.
3. **Missing data is not zero.** A metric without enough data is left out and the remaining weights are rescaled.
4. **Things outside the employee's control are not penalised.** Client, management, and dependency changes are recorded and excluded.
5. **Nothing is overwritten.** Recalculating adds a version.

## 2. Terms

| Term | Meaning |
| --- | --- |
| Evaluation month | A calendar month in the company timezone (`Asia/Kolkata`). |
| Credited task | A task whose final approval falls in the evaluation month. Setting `kpi.creditMonth`, default `approval`. |
| Share | An assignee's contribution share of a task, from 0 to 1. The shares on a task total 1. A sole assignee has share 1. |
| Share-adjusted estimate | Original estimated hours × share. Used as the weight of a task for one employee. |
| Effective deadline | The original deadline, moved by every approved deadline revision that is **not** employee-caused. Employee-caused revisions do not move it. |
| First submission | The first time the task entered Submitted for Review. Recorded once. |
| Counted actual hours | The employee's logged hours on the task, **minus** hours logged against rework that was not employee-caused. |
| Effective estimate | Share-adjusted estimate, plus the employee's share of every approved estimate revision that is not employee-caused. |
| Tasks reviewed in the month | Tasks with at least one review cycle completed in the month, whether or not they were approved in it. |
| Working day | A date in the attendance policy's weekdays, or a special working day, that is not a holiday. |
| Available days | Working days inside the employee's employment window in the month, minus approved leave (a half day counts 0.5). |

Employee-caused means the reason is employee mistake, requirement not followed, poor quality, or incomplete work. Client and management changes are never employee-caused. For "other", the reviewer decides and Management can override with a justification.

## 3. From raw value to final score

```text
normalised = clamp((raw − min) / (max − min), 0, 1) × 100        higher is better
normalised = (1 − clamp((raw − min) / (max − min), 0, 1)) × 100  lower is better

coverage   = sum of the weights of the metrics that were scored
final      = sum(weight × normalised) / coverage
```

- **Leaf metrics.** A slot can contain several sub-metrics. Each sub-metric's weight is the slot weight times its sub-weight. Scoring, dropping, and rescaling all happen at this level.
- **States.** A metric is `scored`, `not_applicable` (it does not apply this month, for example no target was set), or `insufficient` (it applies but has too few records).
- **Coverage** is shown with every score. Below the threshold (default 70%) the evaluation is flagged for manual review, the score and grade are labelled provisional, and an approver must record why the result stands before it can be approved.
- **Contribution** of a metric is `weight × normalised / coverage`. Contributions add up to the final score.
- **Rounding.** Calculations run at full precision. Raw values are stored to 4 decimals, scores and contributions to 2, half-up. Displayed contributions can differ from the final score by 0.01 because each is rounded on its own.
- **Grade** is read from the final score after rounding to 2 decimals.

| Score | Grade | Name |
| --- | --- | --- |
| 90.00 to 100.00 | A+ | Exceptional |
| 80.00 to 89.99 | A | Excellent |
| 70.00 to 79.99 | B | Good |
| 60.00 to 69.99 | C | Needs Improvement |
| below 60.00 | D | Poor Performance |

## 4. Default weights

| Slot | Weight | Leaf metrics |
| --- | --- | --- |
| Task target achievement | 25 | Weighted output against target (25) |
| Work quality | 25 | Final review quality (25) |
| Deadline adherence | 20 | On-time share (20) |
| Timesheet and estimation accuracy | 15 | Submission compliance (7.5), estimation accuracy (7.5) |
| Employee-caused rework | 10 | Rework rate (10) |
| Communication and discipline | 5 | Manager rating (5) |
| **Total** | **100** | |

A weight set is versioned and effective-dated. It must total 100. A set can be overridden per department or per designation; the most specific set in force on the last day of the month is used.

## 5. Metric definitions

### 5.1 Task target achievement

```text
weighted output = sum over credited tasks of
                  original estimated hours × complexity multiplier × share
raw             = weighted output / pro-rated target
normalised      = clamp(raw, 0, 1) × 100            (min 0, max 1)
```

- Meeting the target scores 100. Output above it does not raise the score. The percentage shown is capped at 120% (`kpi.achievementDisplayCap`).
- The original estimate is used, so revising an estimate upwards does not create output.
- A raw task count is never used.
- `not_applicable` when the pro-rated target is zero: no approved target, or no available days.
- A target above zero with no credited tasks scores 0. That is a real result, not missing data.

### 5.2 Work quality

```text
cycle score = average of the criterion stars × 20          (1 star = 20, 5 stars = 100)
raw         = sum(final cycle score × share-adjusted estimate)
              / sum(share-adjusted estimate)               over credited tasks
normalised  = raw                                          (min 0, max 100)
```

- The final review cycle is used. The first-pass score is kept separately and reported as first-pass yield.
- `insufficient` with fewer than 3 credited tasks.

### 5.3 Deadline adherence

```text
on time    = first submission ≤ effective deadline
raw        = sum(share-adjusted estimate of on-time credited tasks)
             / sum(share-adjusted estimate of credited tasks)
normalised = raw × 100                                     (min 0, max 1)
```

- An employee-caused extension does not move the effective deadline, so the task still counts as late.
- A client, management, or dependency extension moves it.
- `insufficient` with fewer than 3 credited tasks.

### 5.4 Timesheet and estimation accuracy

Two leaves, half the slot each (`kpi.timesheetBlend`, default 50/50).

**Submission compliance**

```text
raw        = available days with a submitted timesheet / available days
normalised = raw × 100                                     (min 0, max 1)
```

- A day counts when it has at least one entry and its week is Submitted or Approved at the time of calculation.
- `not_applicable` when there are no available days.

**Estimation accuracy**

```text
task accuracy = 1 − min(|counted actual hours − effective estimate| / effective estimate, 1)
raw           = sum(task accuracy × share-adjusted estimate)
                / sum(share-adjusted estimate)             over credited tasks
normalised    = raw × 100                                  (min 0, max 1)
```

- Accuracy is per task, so an overrun on one task is not cancelled by an underrun on another.
- Overrunning the estimate lowers it. So does finishing far under it. Total hours in the month are not an input.
- `insufficient` with fewer than 3 credited tasks.

### 5.5 Employee-caused rework

```text
cycle rate = employee-caused rework cycles completed in the month
             / tasks reviewed in the month
hour rate  = hours logged in the month on employee-caused rework
             / share-adjusted estimate of the tasks reviewed in the month
raw        = 0.5 × cycle rate + 0.5 × hour rate
normalised = (1 − clamp(raw / 0.50, 0, 1)) × 100           (lower is better, min 0, max 0.50)
```

- Client and management rework is stored, shown, and left out of both rates.
- This metric is dated by when the rework happened, not by when the task is finally approved.
- On a task with several assignees, a cycle counts for the assignees the reviewer attributes it to (all of them by default).
- `insufficient` with fewer than 3 tasks reviewed in the month.
- **Deviation from the brief.** The brief divides rework hours by productive hours. With that, logging more hours shrinks the ratio and lifts the score, which breaks guarantee 1. Estimated hours are used underneath instead. See V-04 in `DECISIONS.md`.

### 5.6 Communication and discipline

```text
raw        = monthly manager rating, 1 to 5
normalised = (raw − 1) / 4 × 100                           (min 1, max 5)
```

- Attendance regularity is not blended in (`kpi.blendAttendance`, default off).
- `not_applicable` when no rating was given.

## 6. Targets and pro-rating

- A target is set before the month, approved by Management, and locked when the month starts. A later change is a revision with a reason.
- The default task target is in weighted hours.

```text
pro-rated target = base target × available days / working days in the month
```

- Working days in the month already exclude weekly offs and holidays, so holidays never reduce a score.
- Approved leave and a mid-month joining date reduce available days, and the target with them.

## 7. Department-specific metrics

Department metrics plug into the six slots as leaf metrics with their own sub-weights. Different designations get different targets; a target is always set per employee.

| Department | Metric | Slot | Source | In v1 |
| --- | --- | --- | --- | --- |
| Web Development | Approved task completion | Task target achievement | Credited tasks | Active |
| Web Development | Code quality | Work quality | Review cycles, using the department's criteria | Active |
| Web Development | Estimation accuracy | Timesheet and estimation | Task hours | Active |
| Web Development | Bug rate | Work quality | Defects found after approval | Defined, inactive. v1 has no defect records. |
| Digital Marketing | Creative, content, SEO, and campaign delivery | Task target achievement | Credited tasks, with a separate target per task category | Active |
| Digital Marketing | Revision rate | Employee-caused rework | Review cycles | Active |
| Digital Marketing | Qualified leads or campaign objective | Task target achievement | Numeric target; the actual is entered by Management | Active only when a target is set |

An inactive or unset metric is `not_applicable`, and its weight is redistributed like any other.

## 8. What an evaluation stores

One evaluation per employee per month, as a versioned snapshot:

- Formula version and the weight set used.
- Every input: targets, available days, credited task IDs, review IDs, timesheet totals, the manager rating.
- For every metric: state, raw value, normalised value, weight, contribution, and the source record IDs.
- Coverage, final score, grade, and the manual-review flag.

Recalculating creates the next version. A published appraisal points at one version and is frozen.

An adjustment is a separate record: previous score, revised score, reason, author, time, per metric or overall. The calculated values stay untouched beneath it.

## 9. Fixtures

Each fixture was calculated by hand and cross-checked with a throwaway script on 2026-12-01. They become unit tests in Phase 6.

### Shared setup

| Setting | Value |
| --- | --- |
| Month | November 2026 |
| Working week | Monday to Saturday |
| Sundays | 1, 8, 15, 22, 29 |
| Holiday | Tuesday 10 November (one company holiday, for the fixture) |
| Working days in the month | 30 − 5 Sundays − 1 holiday = **24** |
| Base target (Web Development) | 120 weighted hours |
| Complexity | S 0.75, M 1.00, L 1.50, XL 2.00 |
| Weights | Default, unless stated |

Column key: **Est** original estimated hours. **Cx** complexity. **Out** weighted output. **Q** final quality score. **Act** counted actual hours. **Acc** task accuracy.

### Fixture 1 — a month with no tasks

Full month, no leave. No credited tasks and no tasks reviewed. Timesheets submitted on 24 of 24 days. Manager rating 4.

**1A: target of 120 set**

| Metric | State | Raw | Score | Weight | Contribution |
| --- | --- | --- | --- | --- | --- |
| Task target achievement | scored | 0 / 120 = 0.0000 | 0.00 | 25 | 0.00 |
| Work quality | insufficient | | | | |
| Deadline adherence | insufficient | | | | |
| Submission compliance | scored | 24 / 24 = 1.0000 | 100.00 | 7.5 | 20.00 |
| Estimation accuracy | insufficient | | | | |
| Employee-caused rework | insufficient | | | | |
| Communication | scored | 4 | 75.00 | 5 | 10.00 |

```text
coverage = 25 + 7.5 + 5 = 37.5%
final    = (25 × 0 + 7.5 × 100 + 5 × 75) / 37.5 = 1125 / 37.5 = 30.00   D, provisional
```

Coverage is below 70%, so it is flagged for manual review.

**1B: no target set**

Task target achievement is `not_applicable`.

```text
coverage = 7.5 + 5 = 12.5%
final    = (7.5 × 100 + 5 × 75) / 12.5 = 1125 / 12.5 = 90.00   A+, provisional
```

Flagged for manual review. This case is why a low-coverage grade is never treated as final: 12.5% of the weight would otherwise produce an A+.

### Fixture 2 — leave-heavy month

Approved leave on 12 working days (16 to 21 and 23 to 28 November). Timesheets submitted on 12 of 12 available days. No rework. Rating 4.

```text
available days   = 24 − 12 = 12
pro-rated target = 120 × 12 / 24 = 60
```

| Task | Est | Cx | Out | Q | On time | Act | Acc |
| --- | --- | --- | --- | --- | --- | --- | --- |
| T1 | 16 | M | 16 | 80 | yes | 18 | 1 − 2/16 = 0.875 |
| T2 | 20 | L | 30 | 100 | yes | 20 | 1.000 |
| T3 | 8 | S | 6 | 80 | no | 6 | 1 − 2/8 = 0.750 |
| Total | 44 | | 52 | | | | |

| Metric | Calculation | Score | Weight | Contribution |
| --- | --- | --- | --- | --- |
| Task target achievement | 52 / 60 = 0.8667 | 86.67 | 25 | 21.67 |
| Work quality | (16×80 + 20×100 + 8×80) / 44 = 3920 / 44 | 89.09 | 25 | 22.27 |
| Deadline adherence | (16 + 20) / 44 = 0.8182 | 81.82 | 20 | 16.36 |
| Submission compliance | 12 / 12 | 100.00 | 7.5 | 7.50 |
| Estimation accuracy | (16×0.875 + 20×1 + 8×0.75) / 44 = 40 / 44 | 90.91 | 7.5 | 6.82 |
| Employee-caused rework | 0 | 100.00 | 10 | 10.00 |
| Communication | (4 − 1) / 4 | 75.00 | 5 | 3.75 |

**Coverage 100%. Final 88.37. Grade A.**

Without pro-rating, achievement would be 52 / 120 = 43.33 and the final 77.54 (B). Approved leave must not cost the employee a grade.

### Fixture 3 — mid-month joiner

Joined Monday 16 November. Timesheets submitted on 12 of 13 available days. No rating yet.

```text
available days   = 6 (16 to 21) + 6 (23 to 28) + 1 (30) = 13
pro-rated target = 120 × 13 / 24 = 65
```

| Task | Est | Cx | Out | Q | On time | Act | Acc |
| --- | --- | --- | --- | --- | --- | --- | --- |
| T1 | 12 | M | 12 | 80 | yes | 12 | 1.000 |
| T2 | 16 | M | 16 | 60 | yes | 20 | 1 − 4/16 = 0.750 |
| T3 | 10 | L | 15 | 80 | yes | 9 | 1 − 1/10 = 0.900 |
| Total | 38 | | 43 | | | | |

T2 had one employee-caused rework cycle with 3 rework hours.

| Metric | Calculation | Score | Weight | Contribution |
| --- | --- | --- | --- | --- |
| Task target achievement | 43 / 65 = 0.6615 | 66.15 | 25 | 17.41 |
| Work quality | (960 + 960 + 800) / 38 = 2720 / 38 | 71.58 | 25 | 18.84 |
| Deadline adherence | 38 / 38 | 100.00 | 20 | 21.05 |
| Submission compliance | 12 / 13 = 0.9231 | 92.31 | 7.5 | 7.29 |
| Estimation accuracy | (12 + 12 + 9) / 38 = 33 / 38 | 86.84 | 7.5 | 6.86 |
| Employee-caused rework | 0.5 × 1/3 + 0.5 × 3/38 = 0.2061; 1 − 0.2061 / 0.5 | 58.77 | 10 | 6.19 |
| Communication | not applicable | | | |

**Coverage 95%. Final 77.63. Grade B.**

The displayed contributions add to 77.64; the difference is rounding (section 3).

### Fixture 4 — long hours, low quality

Full month. 260 hours logged in total, 183 of them on the five tasks below. Timesheets submitted on 24 of 24 days. Four employee-caused rework cycles, 36 rework hours. Rating 3.

| Task | Est | Cx | Out | Q | On time | Act | Acc |
| --- | --- | --- | --- | --- | --- | --- | --- |
| T1 | 30 | L | 45 | 40 | no | 55 | 1 − 25/30 = 0.1667 |
| T2 | 24 | M | 24 | 60 | yes | 40 | 1 − 16/24 = 0.3333 |
| T3 | 20 | M | 20 | 40 | no | 38 | 1 − 18/20 = 0.1000 |
| T4 | 16 | M | 16 | 60 | yes | 30 | 1 − 14/16 = 0.1250 |
| T5 | 12 | S | 9 | 60 | yes | 20 | 1 − 8/12 = 0.3333 |
| Total | 102 | | 114 | | | 183 | |

| Metric | Calculation | Score | Weight | Contribution |
| --- | --- | --- | --- | --- |
| Task target achievement | 114 / 120 = 0.9500 | 95.00 | 25 | 23.75 |
| Work quality | (1200 + 1440 + 800 + 960 + 720) / 102 = 5120 / 102 | 50.20 | 25 | 12.55 |
| Deadline adherence | (24 + 16 + 12) / 102 = 0.5098 | 50.98 | 20 | 10.20 |
| Submission compliance | 24 / 24 | 100.00 | 7.5 | 7.50 |
| Estimation accuracy | (5 + 8 + 2 + 2 + 4) / 102 = 21 / 102 | 20.59 | 7.5 | 1.54 |
| Employee-caused rework | 0.5 × 4/5 + 0.5 × 36/102 = 0.5765; above the 0.50 maximum | 0.00 | 10 | 0.00 |
| Communication | (3 − 1) / 4 | 50.00 | 5 | 2.50 |

**Coverage 100%. Final 58.04. Grade D.**

The 260 hours do not appear in any formula. Logging 160 or 300 hours with the same task records gives the same 58.04.

### Fixture 5 — client-caused rework

Full month. Timesheets submitted on 24 of 24 days. Rating 5.

| Task | Est | Cx | Out | Q | On time | Act | Acc |
| --- | --- | --- | --- | --- | --- | --- | --- |
| T1 | 40 | L | 60 | 100 | yes | 38 | 1 − 2/40 = 0.950 |
| T2 | 30 | M | 30 | 80 | yes | 33 | 1 − 3/30 = 0.900 |
| T3 | 24 | M | 24 | 80 | yes | 24 | 1.000 |
| T4 | 10 | S | 7.5 | 100 | yes | 9 | 1 − 1/10 = 0.900 |
| Total | 104 | | 121.5 | | | | |

- **T1** was first submitted on 13 November against a 14 November deadline and scored 80. The client then changed the requirement. The reviewer requested rework with the reason "client requirement change". The employee logged 10 rework hours and the second cycle scored 100. Logged hours are 48; counted actual hours are 48 − 10 = 38.
- **T2** had its deadline moved from 18 to 21 November by an approved client revision. It was first submitted on 20 November: late against the original, on time against the effective deadline.

| Metric | Calculation | Score | Weight | Contribution |
| --- | --- | --- | --- | --- |
| Task target achievement | 121.5 / 120 = 1.0125, shown as 101.25% | 100.00 | 25 | 25.00 |
| Work quality | (4000 + 2400 + 1920 + 1000) / 104 = 9320 / 104 | 89.62 | 25 | 22.40 |
| Deadline adherence | 104 / 104 | 100.00 | 20 | 20.00 |
| Submission compliance | 24 / 24 | 100.00 | 7.5 | 7.50 |
| Estimation accuracy | (38 + 27 + 24 + 9) / 104 = 98 / 104 | 94.23 | 7.5 | 7.07 |
| Employee-caused rework | 0 employee-caused cycles, 0 hours | 100.00 | 10 | 10.00 |
| Communication | (5 − 1) / 4 | 100.00 | 5 | 5.00 |

**Coverage 100%. Final 96.97. Grade A+.**

The client rework cycle and its 10 hours are stored and visible on the task. If the three client-caused items were wrongly treated as the employee's, rework would be 65.38, deadline adherence 71.15, estimation accuracy 88.46, and the final 87.31. A test asserts the two results differ.

### Fixture 6 — task approved after month end

Full month. Timesheets submitted on 24 of 24 days. No rework. Rating 4.

| Task | Est | Cx | Out | Q | On time | Act | Acc | Final approval |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| T1 | 30 | M | 30 | 80 | yes | 30 | 1.000 | 12 November |
| T2 | 40 | L | 60 | 80 | yes | 44 | 0.900 | 24 November |
| T3 | 20 | M | 20 | 100 | yes | 18 | 0.900 | 27 November |
| T4 | 24 | L | 36 | 80 | yes | 25 | | **2 December** |

T4 was submitted on 28 November and approved on 2 December. It is credited to December. November uses T1 to T3 only (Est 90, Out 110).

| Metric | Calculation | Score | Weight | Contribution |
| --- | --- | --- | --- | --- |
| Task target achievement | 110 / 120 = 0.9167 | 91.67 | 25 | 22.92 |
| Work quality | (2400 + 3200 + 2000) / 90 = 7600 / 90 | 84.44 | 25 | 21.11 |
| Deadline adherence | 90 / 90 | 100.00 | 20 | 20.00 |
| Submission compliance | 24 / 24 | 100.00 | 7.5 | 7.50 |
| Estimation accuracy | (30 + 36 + 18) / 90 = 84 / 90 | 93.33 | 7.5 | 7.00 |
| Employee-caused rework | 3 tasks reviewed in November, 0 cycles | 100.00 | 10 | 10.00 |
| Communication | (4 − 1) / 4 | 75.00 | 5 | 3.75 |

**November: coverage 100%. Final 92.28. Grade A+.**

T4's output, quality, deadline result, and accuracy all appear in December's evaluation. A test asserts T4 is absent from November and present in December. With `kpi.creditMonth` set to `submission`, T4 would move to November.

### Fixture 7 — multi-assignee task

Employee A, full month. Timesheets submitted on 23 of 24 days. Rating 4.

Task X is 40 hours, XL, shared 60% to A and 40% to B.

| Task | Est | Cx | Share | Share-adjusted est | Out | Q | On time | Act | Acc |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| X | 40 | XL | 0.6 | 24 | 40 × 2 × 0.6 = 48 | 80 | yes | 26 | 1 − 2/24 = 0.9167 |
| T2 | 30 | M | 1 | 30 | 30 | 100 | yes | 30 | 1.000 |
| T3 | 20 | L | 1 | 20 | 30 | 80 | no | 22 | 1 − 2/20 = 0.900 |
| Total | | | | 74 | 108 | | | | |

T3 had one employee-caused rework cycle with 4 rework hours.

| Metric | Calculation | Score | Weight | Contribution |
| --- | --- | --- | --- | --- |
| Task target achievement | 108 / 120 = 0.9000 | 90.00 | 25 | 22.50 |
| Work quality | (24×80 + 30×100 + 20×80) / 74 = 6520 / 74 | 88.11 | 25 | 22.03 |
| Deadline adherence | (24 + 30) / 74 = 0.7297 | 72.97 | 20 | 14.59 |
| Submission compliance | 23 / 24 = 0.9583 | 95.83 | 7.5 | 7.19 |
| Estimation accuracy | (22 + 30 + 18) / 74 = 70 / 74 | 94.59 | 7.5 | 7.09 |
| Employee-caused rework | 0.5 × 1/3 + 0.5 × 4/74 = 0.1937; 1 − 0.1937 / 0.5 | 61.26 | 10 | 6.13 |
| Communication | (4 − 1) / 4 | 75.00 | 5 | 3.75 |

**Coverage 100%. Final 83.28. Grade A.**

B receives 40 × 2 × 0.4 = 32 weighted hours for X. A's 48 and B's 32 total 80, which is 40 × 2: shared credit never exceeds the task. The Score Anatomy prototype uses this fixture's numbers.

### Fixture 8 — department weight override

A Digital Marketing employee, full month. Base target 100 weighted hours. Timesheets submitted on 22 of 24 days. Rating 4.

Digital Marketing weight set: achievement 20, quality 30, deadline 20, timesheet and estimation 10 (5 + 5), rework 15, communication 5. Total 100.

| Task | Est | Cx | Out | Q | On time | Act | Acc |
| --- | --- | --- | --- | --- | --- | --- | --- |
| T1 creative set | 24 | M | 24 | 100 | yes | 22 | 1 − 2/24 = 0.9167 |
| T2 SEO audit | 30 | L | 45 | 80 | yes | 36 | 1 − 6/30 = 0.800 |
| T3 campaign setup | 16 | M | 16 | 60 | no | 16 | 1.000 |
| T4 content batch | 12 | S | 9 | 80 | yes | 12 | 1.000 |
| Total | 82 | | 94 | | | | |

T3 had one employee-caused rework cycle with 3 rework hours.

| Metric | Calculation | Score | Override weight | Contribution |
| --- | --- | --- | --- | --- |
| Task target achievement | 94 / 100 = 0.9400 | 94.00 | 20 | 18.80 |
| Work quality | (2400 + 2400 + 960 + 960) / 82 = 6720 / 82 | 81.95 | 30 | 24.59 |
| Deadline adherence | (24 + 30 + 12) / 82 = 0.8049 | 80.49 | 20 | 16.10 |
| Submission compliance | 22 / 24 = 0.9167 | 91.67 | 5 | 4.58 |
| Estimation accuracy | (22 + 24 + 16 + 12) / 82 = 74 / 82 | 90.24 | 5 | 4.51 |
| Employee-caused rework | 0.5 × 1/4 + 0.5 × 3/82 = 0.1433; 1 − 0.1433 / 0.5 | 71.34 | 15 | 10.70 |
| Communication | (4 − 1) / 4 | 75.00 | 5 | 3.75 |

**Coverage 100%. Final 83.03. Grade A.**

With the default weights the same inputs give 84.61. A test asserts the override set was used, by expecting 83.03 and not 84.61.

### Summary

| # | Fixture | Coverage | Final | Grade | Flagged |
| --- | --- | --- | --- | --- | --- |
| 1A | No tasks, target set | 37.5% | 30.00 | D | Yes |
| 1B | No tasks, no target | 12.5% | 90.00 | A+ | Yes |
| 2 | Leave-heavy month | 100% | 88.37 | A | No |
| 3 | Mid-month joiner | 95% | 77.63 | B | No |
| 4 | Long hours, low quality | 100% | 58.04 | D | No |
| 5 | Client-caused rework | 100% | 96.97 | A+ | No |
| 6 | Approved after month end | 100% | 92.28 | A+ | No |
| 7 | Multi-assignee | 100% | 83.28 | A | No |
| 8 | Department weight override | 100% | 83.03 | A | No |

## 10. Settings and defaults

| Key | Default | Meaning |
| --- | --- | --- |
| `kpi.creditMonth` | `approval` | Month a task counts in: `approval` or `submission`. |
| `kpi.achievementDisplayCap` | `1.20` | Highest achievement percentage shown. |
| `kpi.minCreditedTasks` | `3` | Minimum for quality, deadline adherence, and estimation accuracy. |
| `kpi.minReviewedTasks` | `3` | Minimum for rework. |
| `kpi.coverageThreshold` | `70` | Below this, an evaluation is flagged. |
| `kpi.timesheetBlend` | `0.5 / 0.5` | Compliance against estimation accuracy. |
| `kpi.reworkBlend` | `0.5 / 0.5` | Cycle rate against hour rate. |
| `kpi.reworkMax` | `0.50` | Raw rework value that scores 0. |
| `kpi.blendAttendance` | `false` | Whether attendance feeds communication and discipline. |
| `kpi.grades` | See section 3 | Grade bands. |
| Complexity multipliers | S 0.75, M 1.00, L 1.50, XL 2.00 | Stored in `ComplexityLevel`. |

Changing a setting does not change a stored evaluation. It applies from the next calculation, which records the values it used.

## 11. Points for your confirmation

1. **Rework denominator** (section 5.5). Estimated hours instead of productive hours, so that hours cannot lift a score.
2. **Quality score** (section 5.2). The average of the stars times 20, not rounded to a whole star.
3. **Communication scale** (section 5.6). A rating of 3 scores 50 and a rating of 4 scores 75. If a 3 should mean "meets expectations" at a higher score, the minimum can be set to 0, which makes a 3 score 60 and a 4 score 80.
4. **Target unit.** 120 weighted hours for a full month is a placeholder. Real targets per designation are set by you.
5. **No-tasks month** (fixture 1A). A set target with nothing approved scores 0 on achievement and is flagged for review, not hidden.
