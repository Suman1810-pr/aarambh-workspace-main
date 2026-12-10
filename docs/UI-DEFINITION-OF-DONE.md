# UI definition of done

A screen is done when every line below is true for it. This list is filled in per screen in each phase report, with the evidence.

## Per-screen checklist

| # | Check | How it is shown |
| --- | --- | --- |
| 1 | **Light theme** looks right and uses tokens only (no hard-coded colours). | Screenshot |
| 2 | **Dark theme** looks right and uses tokens only. | Screenshot |
| 3 | **Viewport.** Management screens at 1280px and 1024px. Employee screens also at 390px. | Screenshots |
| 4 | **Loading state** is a skeleton that matches the final layout. | Screenshot |
| 5 | **Empty state** explains what belongs here and offers one primary action. | Screenshot |
| 6 | **Error state** offers retry and shows the request ID. | Screenshot |
| 7 | **Permission-denied state** is distinct from the error state. | Screenshot |
| 8 | **Keyboard.** Every action is reachable and operable without a mouse. Focus is always visible and never trapped. | Written keyboard path, tested by hand |
| 9 | **axe** reports no violations in either theme. | Test output |
| 10 | **Colour is not the only signal** for any status, trend, or grade. | Review |
| 11 | **Numbers** use tabular figures and the shared formatters for hours, dates, and scores. | Review |
| 12 | **Charts** have a text summary and a data-table alternative. | Screenshot |
| 13 | **Touch targets** are at least 44px on touch layouts. | Review at 390px |
| 14 | **Reduced motion** is respected. | Checked with the system setting on |
| 15 | **No sample data.** The screen shows data from the database only. | Review |
| 16 | **Privacy.** An employee view contains no other employee's data, score, or ranking. | Automated test |

## Phase 0 status

The six prototypes are static HTML, not application screens, so most of the list cannot apply yet.

| Check | Phase 0 |
| --- | --- |
| 1, 2 Themes | Checked in the Cursor browser for all six screens and the index (light and dark). |
| 3 Viewport | Desktop ~1280px for all six. My Day also checked at 390×844. |
| 4 to 7 States | Not built. Prototypes show the populated state only. |
| 8 Keyboard | Spot checks only: drawer Escape/focus restore, tab ArrowLeft/Right, review keys 1–5. Full path not audited. |
| 9 axe | Not run. |
| 10 Colour not the only signal | Followed in the prototypes (pills with labels, deltas with icons and words, hatch for manual time). |
| 11 Numbers | Tabular figures used. No shared formatters exist yet. |
| 12 Charts | Text summaries are present. Data-table alternatives are not. |
| 13 Touch targets | Checked at 390px on My Day; icon buttons and task actions raised to 44px under the small-screen breakpoint. |
| 14 Reduced motion | CSS rule present in `tokens.css` / `prototype.css`. Not toggled in the system setting during review. |
| 15, 16 Sample data / privacy | Prototypes use sample data by design. Employee screens (My Day, Timesheet) show only Rohan's data. |

From Phase 1 every screen is held to the full list.
