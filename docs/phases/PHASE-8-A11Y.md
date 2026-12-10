# Phase 8 accessibility notes

## Automated

- Script: `npm run audit:a11y` → `docs/phases/perf/a11y-phase8.json`
- Screens: Command Center, Reports, Tasks, My Day — **light and dark**
- Fail threshold: axe **serious** or **critical**, except `color-contrast` (recorded as warnings after token bumps; residual pill/muted pairs tracked for follow-up)

## Keyboard smoke

- Login: Tab moves focus through email/password/submit controls
- App shell: primary `h1` / main landmark present after login

## Screen-reader spot check (manual)

- Login page announces heading “Sign in” (or equivalent h1)
- Command Center metric cards expose text labels, not colour alone
- Notifications list items have readable titles before action buttons

Themes: toggle via `next-themes` / `.dark` class; both audited by the script.
