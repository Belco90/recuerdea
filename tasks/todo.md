# Week view across the app: home page + admin add-memories

> Whole-current-week (Mon–Sun, Spain) model with a shared L M X J V S D day selector (today
> default). Phase 1 = home feed; Phase 2 = admin "Esta semana" tab (replaces Hoy/Mañana), reusing
> Phase 1's `getSpainWeek` + `<WeekSelector/>`. See `tasks/plan.md` for rationale and decisions.

## PHASE 1 — Home page

### Slice 1 — `getSpainWeek()` date helper (pure)

- [x] Add `SpainWeekDay`, `SpainWeek`, `getSpainWeek(now?)` to `spain-today.ts` (Mon→Sun + `todayIndex`, UTC-noon arithmetic)
- [x] Unit tests: mid-week, Sunday, Monday, month boundary, year boundary, late-UTC→Madrid
- [x] Verify: `pnpm test:unit`, `pnpm type-check`
- [x] **Checkpoint A**

### Slice 2 — Server: whole-week memory fetch (bucketed)

> Additive to stay green: `fetchTodayMemories`/`getTodayMemories`/`matchAndBuild` + their tests
> stay until the Slice 4 route cutover removes them.

- [x] `WeekMemoriesDay`/`WeekMemories` + `fetchWeekMemories(week)` in `pcloud.server.ts` (lookup once, bucket by UTC month/day, per-day newest-first)
- [x] Add input-less `getWeekMemories` in `pcloud.ts` (old `getTodayMemories` removed in Slice 4)
- [x] Add `fetchWeekMemories` suite to `pcloud.server.test.ts`: bucketing, multi-year same day, no-match dropped, missing-collection → 7 empty, `todayIndex` passthrough
- [x] Verify: `pnpm test:unit`, `pnpm type-check`, `pnpm build`
- [x] **Checkpoint B**

### Slice 3 — `<WeekSelector/>` (presentational, shared)

- [x] Add `src/lib/utils/spanish-weekdays.ts` (initials + full names)
- [x] Create `WeekSelector.tsx`: 7 circle buttons, selected `aria-pressed`, today marker + `aria-current`, Spanish `aria-label`, visible focus
- [x] Create `WeekSelector.browser.test.tsx`: letters/order, selected state, click→onSelect, accessible names, today marker
- [x] Verify: `pnpm test:browser`, `pnpm type-check` (repo browser tests use no screenshot baselines)
- [x] **Checkpoint C**

### Slice 4 — Wire home route

> `selectedIndex`/lightbox state + the feed body live in a new presentational
> `HomeWeekView` (browser-testable without the router); `index.tsx` is a thin shell.
> Cutover here removed `getTodayMemories`/`fetchTodayMemories`/`matchAndBuild` + their tests.

- [x] `HomeWeekView.tsx` holds `selectedIndex` (init `todayIndex`); `WeekSelector` above `Hero`; feeds Hero/EmptyState/Timeline from selected day; closes lightbox on day change. `index.tsx` loader → `getWeekMemories()`
- [x] Remove override machinery (`?date=`, `validateSearch` date, `loaderDeps`, `isoToOverride`, `parseSearchDate`, `todayParts`, `isAdmin`)
- [x] Delete `AdminDateOverride.tsx` + `.browser.test.tsx` (no screenshot baselines exist)
- [x] Update `SPEC.md` (home week section — §27)
- [x] `HomeWeekView.browser.test.tsx`: today selected on mount; switching swaps memories ↔ empty state (extended test stub to chain `.inputValidator`)
- [x] Verify: `pnpm type-check`, `pnpm test`, `pnpm build`, `pnpm lint`
- [x] **Checkpoint D**

## PHASE 2 — Admin add-memories ("Esta semana") · reuses Slices 1 & 3

### Slice 5 — Server: whole-week source media fetch (admin)

> Additive to stay green: `fetchAdminSourceDayMedia`/`getAdminSourceDayMedia` + their suite stay
> until the Slice 6 route cutover removes them.

- [x] `SourceWeekMedia` + `fetchAdminSourceWeekMedia(client, {now?})` in `source-folder.server.ts` (reuse `getSpainWeek`/`collectMediaRecursive`/`spainMonthDay`; bucket by Madrid day, per-day newest-first)
- [x] `AdminSourceWeekResult` + input-less `getAdminSourceWeekMedia` in `source-folder.ts`; re-export `SourceWeekMedia`
- [x] Add `fetchAdminSourceWeekMedia` suite: bucket by Madrid day, flatten nesting, skip non-media/null, newest-first, `recursive:1`, `days` Mon→Sun, `todayIndex`
- [x] Verify: `pnpm test:unit`, `pnpm type-check`, `pnpm build`, `pnpm lint`
- [x] **Checkpoint E**

### Slice 6 — Route: "Esta semana" tab + selector (admin)

- [x] `add.tsx`: `TabKey = 'semana'|'navegar'`, default `semana`, `validateSearch` updated; loader week branch; `WeekTab` → extracted `AdminWeekPicker` (holds `selectedIndex` init `todayIndex`) → `WeekSelector` + selected-day `FileGrid`/`EmptyMedia`; removed `DayTab`/Hoy/Mañana
- [x] Keep page-level picks + single `StickyFooter` (accumulate across days + Navegar); Navegar unchanged
- [x] `AddSkeleton`: three-tab strip → two + seven-circle selector row
- [x] Cutover: removed `fetchAdminSourceDayMedia`/`getAdminSourceDayMedia`/`SourceDayMedia`/`DayInput` + their suite (no other callers); new `AdminWeekPicker.browser.test.tsx` covers switching + empty message
- [x] Update `SPEC.md` (admin add section — §27 admin subsection)
- [x] Verify: `pnpm type-check`, `pnpm test`, `pnpm build`
- [x] **Checkpoint F**

## Final gate

- [x] `pnpm lint`, `pnpm format:check`
- [ ] Manual (`pnpm dev`, logged in) — **pending: needs running dev server**: Home: today highlighted; tap each weekday → instant update, no spinner/network; real Mon–Sun; refresh resets; no admin picker. Admin add: opens on Esta semana (today default); switch days; pick across days + Navegar → footer accumulates → Guardar commits; missing-config banner
