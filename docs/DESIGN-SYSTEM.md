# Design system

The visual language of AarambhGrow Performance OS, and the inventory of components Phase 1 builds.

- Tokens: `design/tokens.css`
- Static prototypes: `design/prototypes/index.html`
- Token checks: `node design/check-tokens.mjs`

## 1. Intent

"Calm mission control." A precise, quiet workspace where dense information stays easy to scan.

- Structure comes from hairline borders and spacing, not from shadows or colour blocks.
- One accent colour. It marks the primary action, the current location, and focus. Nothing else.
- Numbers are set in a monospaced face with tabular figures, so columns line up and values do not jitter.
- Motion appears only where it explains a change.
- Performance data is sensitive. The interface is respectful and exact, never gamified or punitive.

## 2. Foundations

### Colour

Defined in OKLCH. Light is the default; dark applies with `data-theme="dark"` on the root element.

| Group | Tokens | Use |
| --- | --- | --- |
| Canvas and surfaces | `--bg`, `--surface-1`, `--surface-2`, `--surface-3` | Page, cards, table headers and hover, pressed and selected. Dark has three elevations above a near-black canvas. |
| Borders | `--border`, `--border-strong`, `--border-control` | Hairlines, heavier dividers, and form controls (3:1 against the canvas). |
| Text | `--text`, `--text-muted`, `--text-subtle` | Primary, secondary, and the smallest secondary text. |
| Accent "Signal" | `--accent`, `--accent-hover`, `--accent-text`, `--accent-soft`, `--ring` | Primary button, active navigation, links, focus ring. |
| Cyan companion | `--accent-2`, `--gradient-signal` | Gradients on three hero elements only: the score ring, the active timer, and primary button hover. |
| Semantic | `--success-*`, `--warning-*`, `--danger-*`, `--info-*` | Each has text, tint, border, and solid values. |
| Grades | `--grade-aplus-*` to `--grade-d-*` | Teal-emerald, green, blue, amber, rose. |
| Charts | `--chart-1` to `--chart-8` | Categorical series. |
| Heatmap | `--heat-0` to `--heat-4`, each with a `-fg` | One sequential scale, with the text colour to use on each step. |

Rules:

- Colour is never the only signal. A status has a label and a dot; a trend has an arrow and a number; a grade has its letter and its name.
- No gradient text. No neon glow. No heavy glass effect.
- Semantic colours are for meaning, not decoration.

Checked by `design/check-tokens.mjs` on 2026-12-01:

| Check | Result |
| --- | --- |
| Text pairs at 4.5:1 and control pairs at 3:1, both themes | 56 of 56 pass in each theme |
| All colours inside sRGB | Yes, both themes |
| Closest two chart colours, normal vision | 0.120 light, 0.118 dark (OKLab distance) |
| Closest two under simulated protanopia | 0.072 light, 0.070 dark |
| Closest two under simulated deuteranopia | 0.091 light, 0.087 dark |
| Closest two under simulated tritanopia | 0.075 light, 0.073 dark |

The script's threshold for chart colours is 0.06. The simulation is a standard approximation, not a test with people. Charts still carry direct labels and a data-table alternative.

### Type

| Token | Size | Use |
| --- | --- | --- |
| `--text-12` | 12px | Labels, table headers, captions |
| `--text-13` | 13px | Secondary text, dense table cells |
| `--text-14` | 14px | Base |
| `--text-16` | 16px | Card titles, inputs on mobile |
| `--text-20` | 20px | Page title |
| `--text-24` | 24px | Key metric |
| `--text-32` | 32px | Hero figure (score, timer) |

- Sans: Geist. Mono: Geist Mono. Both are self-hosted with `next/font` in Phase 1. The prototypes use the system font stack, so they look slightly different.
- Weights 400, 500, 600 only.
- Headings have slightly tight tracking.
- Every number uses `tabular-nums`. Timers, IDs, hours, and scores use the mono face.

### Space, shape, icons

- 4px grid: 4, 8, 12, 16, 20, 24, 32, 40, 48.
- Radius: 8 for controls, 12 for cards, 16 for sheets and dialogs.
- Icons: Lucide, 1.5 stroke, 16 or 20px. An icon-only button always has an accessible name.
- Touch targets are at least 44px on touch layouts.

### Motion

| Token | Duration | Use |
| --- | --- | --- |
| `--dur-fast` | 120ms | Hover, press |
| `--dur-overlay` | 200ms | Drawers, popovers, dialogs |
| `--dur-page` | 320ms | Page-level changes |

- Ease-out curve. Transform and opacity only.
- `prefers-reduced-motion` sets every duration to zero.
- No bounce, parallax, or looping decoration. No animated counters on live dashboards. The one exception is a single count-up when an employee first opens a published appraisal.

### Atmosphere

A faint grid or noise texture is allowed on the login screen and on empty-state heroes. Content screens stay clean.

## 3. App shell

| Part | Behaviour |
| --- | --- |
| Sidebar | Collapses to an icon rail. Navigation is grouped and depends on role. A clear active marker. Live counts for approvals, reviews, and notifications. User menu at the bottom. |
| Top bar | Breadcrumbs, global search and command palette (Ctrl or Cmd + K), notifications, theme toggle. |
| Page header | Title, one-line description, one primary action. Then a sticky filter bar whose state lives in the URL. |
| Timer Dock | Shown on every page while a timer runs: task, elapsed time in mono, pause, stop, switch. Bottom-right on desktop, a sticky pill on mobile. Time is computed from server timestamps. |
| Mobile employee shell | Bottom tab bar (Today, Tasks, Time, Attendance, Me) and a floating quick action. Dialogs become bottom sheets. |

## 4. Component inventory

Every component is built with all the states in its row. "Loading" is a skeleton that matches the final layout.

| Component | Variants | States |
| --- | --- | --- |
| Button | Primary, secondary, ghost, danger; default and small; icon-only | Default, hover, focus, pressed, disabled, loading |
| Input, textarea | Text, number, duration, search | Default, hover, focus, disabled, read-only, error with message |
| Select, combobox | Single, multi, searchable | Default, open, focus, disabled, error, empty result |
| Date and time picker | Date, date range, time | Default, focus, disabled, error; fully keyboard operable |
| Checkbox, radio, switch | | Default, hover, focus, checked, indeterminate (checkbox), disabled |
| Star rating | 1 to 5, per criterion | Default, hover, focus, selected, read-only; keys 1 to 5 |
| Status pill | Neutral, info, success, warning, danger | Static. Tinted background, 1px border, dot, and label. |
| Grade badge | A+, A, B, C, D | Static. Always letter and name. |
| Avatar | Photo, initials fallback | Default, loading |
| Card | Plain, interactive | Default, hover and focus (interactive), loading |
| Metric | Value, label, change against previous period, sparkline | Default, loading, no data |
| Table | Sticky header, column visibility, density toggle, saved filters, server paging and sorting, bulk actions, row actions, export | Default, loading, empty, error, row hover, row selected; stacked cards on small screens |
| Tabs | Underline | Default, hover, focus, active, disabled |
| Drawer | Right side on desktop, bottom sheet on mobile | Open, closing, loading |
| Dialog | Confirm with consequence summary, type-to-confirm for irreversible actions | Open, submitting, error. Never one dialog on top of another. |
| Popover, dropdown menu, tooltip | | Open, focus within |
| Command palette | Tasks, employees, projects, actions | Empty query, results, no results, loading |
| Toast | Info, success, error; optional Undo | Enter, exit |
| Revision chip | Deadline, estimate | Static: old value, new value, reason |
| Progress bar | Plain, with target marker | Default, over target |
| Ring | Score ring, time ring, leave balance ring | Default, loading, no data |
| Heatmap | Workload, attendance calendar | Default, loading, empty; each cell has a text value |
| Chart wrapper | Bar, line, stacked bar | Default, loading, empty, error; text summary and data-table alternative |
| Timeline | Activity, adjustments | Default, loading, empty |
| Evidence item | Image, document, link, repository | Default, hover, focus, loading, failed to load |
| Timer Dock | Running, paused | Default, switching task |
| Week grid cell | Timer, manual (hatched), unallocated | Default, hover, focus, editing, locked after approval |
| Empty state | With primary action | Static |
| Error state | With retry and request ID | Static |
| Permission-denied state | | Static, visibly different from an error |
| Skeleton | Text line, block, table row | Static |

## 5. Interaction standards

- **Forms.** React Hook Form with the same Zod schema the server uses. Inline validation with clear error text. Long text (work descriptions, reviews) autosaves as a draft.
- **Critical actions.** Approve, publish, reject, deactivate, and adjust score show a consequence summary first.
- **Feedback.** Optimistic updates roll back on failure. Toasts offer Undo where it is safe.
- **Time.** Relative time with the exact time in a tooltip. Live data carries a "last updated" marker.
- **Keyboard.** `?` opens the shortcut sheet. `C` creates a task. `T` toggles the timer. `G` then `D` goes to the dashboard. `/` focuses search.
- **Focus.** A visible 2px ring on every focusable element, in both themes.

## 6. Responsiveness

| Width | Layout |
| --- | --- |
| 1280px and above | Management screens are optimised here. |
| 1024px | Usable. The sidebar is the icon rail. |
| Tablet | Supported. |
| Phone | Every employee flow works: timer, check-in, leave, task updates, evidence upload. Tables become stacked cards. |

## 7. Not allowed

Heavy glassmorphism or neon glows. Gradient text as a style. Emoji as interface. A stock admin-template look. Status shown by colour alone. Icon buttons without a name. Animated counters on live dashboards. A dialog on top of a dialog. Leaderboards or peer comparison in employee views.

## 8. Prototypes

Six static HTML screens that share the tokens. They contain sample content and no application logic.

| File | Screen | Shows |
| --- | --- | --- |
| `command-center.html` | Management Command Center | Metric strip, needs-attention queue, department comparison, workload heatmap, project health |
| `my-day.html` | Employee My Day | Check-in, today's tasks, time ring, deadlines, requests, mobile tab bar |
| `task-drawer.html` | Task workspace with drawer | Task table, drawer tabs, revision chips |
| `review-workspace.html` | Review Workspace | Evidence, criterion stars, feedback, approve or request rework |
| `score-anatomy.html` | Score Anatomy | Score ring, expandable KPI rows, coverage, adjustment timeline |
| `timesheet-week.html` | Timesheet week grid | Week grid, manual entries, unallocated time, day timeline, submission summary |

The Score Anatomy figures are fixture 7 from `KPI-SPEC.md`.
