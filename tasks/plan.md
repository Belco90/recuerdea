# Week view across the app: home page + admin add-memories

> Replaces the previous (merged) add-tabs plan. Old content lives in git history
> (commits `81caa73`, `73b2d98`).

Two related changes that roll out a **whole-current-week (Mon–Sun, Spain)** model with a shared
day selector:

- **Phase 1 — Home page.** Replace the single "today" feed with a week view: a day selector
  (**L M X J V S D**, today selected by default) at the top; tapping a day swaps the timeline to
  that day's "on this day" memories.
- **Phase 2 — Admin add-memories.** Replace the **Hoy** and **Mañana** tabs on
  `/admin/collection/add` with a single **Esta semana** tab that mirrors the home selector:
  the same L M X J V S D control (today default) switches which day's *source-tree* media is shown
  for picking. **Navegar** is untouched.

Phase 2 **reuses** Phase 1's `getSpainWeek()` (Slice 1) and `<WeekSelector/>` (Slice 3), so Phase 1
lands first.

## Confirmed product decisions

**Phase 1 (home):**
1. **Switching = instant (load the whole week up front).** One server pass fetches all seven days'
   memories; selection is client state → no spinner, no re-fetch. Server cost stays ~one collection
   scan (each curated item looked up once, bucketed into its day).
2. **No URL state for the selected day.** Local React state, initialised to today; refresh resets
   to today.
3. **Remove the admin date picker.** `?date=` override and `AdminDateOverride` are removed; home
   always shows the real current week. `AdminDateOverride.tsx` + its test are deleted.

**Phase 2 (admin):**
4. **"Esta semana" mirrors the home selector.** The tab contains the L M X J V S D control
   (today default); picking a day shows that day's recursive source media. Picks accumulate across
   days **and** the Navegar tab (the existing item-based `handleToggle`), committed by the one
   sticky footer. No URL state for the selected day (resets to today, like home).

## Key facts that constrain the design

- **Home bucketing is server-side & UTC-matched.** `matchAndBuild` matches capture dates with
  **UTC** components (`pcloud.server.ts:112`). The browser's timezone would bucket differently, so
  per-day assignment runs on the server, preserving the exact UTC rule (not "fixed" here — out of
  scope).
- **Admin matches in Madrid (`spainMonthDay`).** The existing admin Hoy/Mañana matcher uses
  `spainMonthDay(created)` (Europe/Madrid) — a documented, intentional divergence from the home
  UTC matcher. Phase 2 keeps admin on `spainMonthDay`, unchanged in spirit.
- **Each week day carries its own `{year, month, day}`** so a week straddling a month or year
  boundary (e.g. 29 Dec→4 Jan) keeps each day's correct year for the Hero / `yearsAgo` / selector
  labels.
- **Monday-first is the app convention** (`startOfWeek={1}`). Letters `L M X J V S D` → indices 0–6.
- **Test harnesses already fit.** `pcloud.server.test.ts` mocks cache stores and calls
  `fetchTodayMemories({month,day})`; `source-folder.server.test.ts` mocks a pCloud client for
  `fetchAdminSourceDayMedia`. Both convert directly to week versions. `spain-today.test.ts` exists.
- **Sole callers confirmed.** `getTodayMemories` → only `routes/index.tsx`;
  `getAdminSourceDayMedia`/`fetchAdminSourceDayMedia` → only `routes/admin/collection/add.tsx`. All
  replaceable.

## Dependency graph

```
PHASE 1 — Home
  Slice 1: getSpainWeek()                       [spain-today.ts]      ← foundation
     ├──► Slice 2: getWeekMemories() server      [pcloud.ts / .server.ts]
     │
  Slice 3: <WeekSelector/> + spanish-weekdays    [components / utils]  ← parallel w/ Slice 2
     │
     └──► Slice 4: wire home route               [routes/index.tsx]    ← needs 1,2,3

PHASE 2 — Admin add (reuses Slice 1 + Slice 3)
  Slice 5: getAdminSourceWeekMedia() server      [source-folder.ts / .server.ts] ← needs 1
     └──► Slice 6: "Esta semana" tab + selector   [admin/collection/add.tsx]      ← needs 1,3,5
```

Build order: 1 → (2 ∥ 3) → 4, then 5 → 6. Phase 2 may begin once Slices 1 and 3 are green (it does
**not** depend on the home server fn or the home route wiring).

## PHASE 1 — Home page

### Slice 1 — `getSpainWeek()` date helper (pure, unit-tested first)

**Modify `src/lib/utils/spain-today.ts`** — reuse the existing `Europe/Madrid` `spainFullDateFormatter`:

- `export type SpainWeekDay = { year: number; month: number; day: number }`
- `export type SpainWeek = { days: readonly SpainWeekDay[]; todayIndex: number }` — `days` length 7,
  **Monday→Sunday**; `todayIndex` is today's 0–6 position (the default selection).
- `export function getSpainWeek(now: Date = new Date()): SpainWeek`:
  - Read Madrid's full Y-M-D for `now` (same pattern as `getTomorrowInSpain`).
  - `dow = new Date(Date.UTC(year, month-1, day, 12)).getUTCDay()` (0=Sun…6=Sat);
    `mondayIdx = (dow + 6) % 7`.
  - For `i` in 0…6: `d = new Date(Date.UTC(year, month-1, day + (i - mondayIdx), 12))`; push
    `{ year: d.getUTCFullYear(), month: d.getUTCMonth()+1, day: d.getUTCDate() }`.
  - `todayIndex = mondayIdx`.

**Modify `src/lib/utils/spain-today.test.ts`** — `describe('getSpainWeek')` with fixed `now`:
mid-week (`todayIndex===2`, 7 consecutive Mon→Sun, `days[todayIndex]`=today), Sunday
(`todayIndex===6`), Monday (`todayIndex===0`), month-boundary rollover, year-boundary (differing
`year` per day), late-evening UTC instant that is next day in Madrid (anchor reflects Madrid).

**Acceptance:** all cases green; `days.length===7`; `0≤todayIndex≤6`; existing tests still pass.
**Verify:** `pnpm test:unit`, `pnpm type-check`.

**Checkpoint A** — foundation helper proven.

### Slice 2 — Server: whole-week memory fetch (one pass, bucketed)

**Modify `src/lib/memories/pcloud.server.ts`:**
- `export type WeekMemoriesDay = { year: number; month: number; day: number; memories: MemoryItem[] }`
- `export type WeekMemories = { days: WeekMemoriesDay[]; todayIndex: number }`
- `export async function fetchWeekMemories(week: SpainWeek): Promise<WeekMemories>`: look up the
  collection once (same boot-state warn / empty handling; missing → 7 empty days, `todayIndex`
  preserved); look up each uuid's media **once**; bucket each match into the day whose `{month,day}`
  equals the capture's **UTC** month/day (identical rule to `matchAndBuild`); per-day sort
  newest-year-first, `fileid` tiebreak; map via `buildMemoryItem`. Replace
  `fetchTodayMemories`/`matchAndBuild`; keep `buildMemoryItem`/`tryParseDate`/`Match`.

**Modify `src/lib/memories/pcloud.ts`:** replace `getTodayMemories` with input-less
`getWeekMemories = createServerFn({ method: 'GET' })` — drop `inputValidator`/`DateOverride`/
`parseOverrideInput`/`realToday`; keep the auth gate; `const week = getSpainWeek()`; dynamic-import
`fetchWeekMemories(week)`.

**Modify `src/lib/memories/pcloud.server.test.ts`:** convert the `fetchTodayMemories` suite to
`fetchWeekMemories` (reuse `makeCollectionStore`/`makeMediaStore`/fixtures, fixed `SpainWeek`):
correct day bucketing, no-match dropped, same-day multi-year ordering, missing-collection → 7 empty
days, `todayIndex` passthrough; a curated set equal to a current "today" run yields the **same
items** in `days[todayIndex]`.

**Verify:** `pnpm test:unit`, `pnpm type-check`.

**Checkpoint B** — home data contract frozen.

### Slice 3 — `<WeekSelector/>` (presentational, browser-tested) — shared by both phases

**Create `src/lib/utils/spanish-weekdays.ts`** (mirrors `spanish-months.ts`):
`SPANISH_WEEKDAY_INITIALS = ['L','M','X','J','V','S','D']` (Mon→Sun);
`SPANISH_WEEKDAYS = ['lunes','martes','miércoles','jueves','viernes','sábado','domingo']`.

**Create `src/components/WeekSelector.tsx`:** props
`{ days: readonly SpainWeekDay[]; selectedIndex: number; todayIndex: number; onSelect: (i: number) => void }`.
Seven circular `<button>`s showing the initials; selected → filled + `aria-pressed={true}` (others
`false`); today (when not selected) → subtle marker + `aria-current="date"`; per-button `aria-label`
= `` `${SPANISH_WEEKDAYS[i]} ${days[i].day} de ${spanishMonth(days[i].month-1)}` `` (+ `" (hoy)"`
for `todayIndex`); visible focus ring. Presentational only — no internal state, no fetching. Built
generic so both the home feed and the admin tab reuse it.

**Create `src/components/WeekSelector.browser.test.tsx`:** 7 letters in order; selected
`aria-pressed`; click → `onSelect(i)`; Spanish accessible names; today marker / `aria-current`.

**Verify:** `pnpm test:browser`, `pnpm type-check`; review the new screenshot baseline.

**Checkpoint C** — selector works in isolation; ready for both consumers.

### Slice 4 — Wire the home route (integrating slice)

**Modify `src/routes/index.tsx`:** remove override machinery (`ISO_DATE`, `HomeSearch`,
`parseSearchDate`, `isoToOverride`, `todayParts`, `validateSearch` date, `loaderDeps`,
`AdminDateOverride` usage, `isAdmin`); keep `beforeLoad` auth. Loader →
`async () => ({ week: await getWeekMemories() })`. `Home`: `const { week } = Route.useLoaderData()`;
`const [selectedIndex, setSelectedIndex] = useState(week.todayIndex)`; `const day =
week.days[selectedIndex]`; feed `Hero`/`EmptyState`/`Timeline` from `day` (Hero
`totalItems={day.memories.length}`, `groupMemoriesByYear(day.memories, day)`); render
`<WeekSelector .../>` at the top of the `Container`. **Close the lightbox on day change** (its
`yearIndex` indexes the selected day's groups).

**Delete** `src/components/AdminDateOverride.tsx` + `AdminDateOverride.browser.test.tsx` (+ any
orphan screenshot baseline).

**Update `SPEC.md`** — new versioned section (head is v16): home serves the whole current week
(Mon–Sun, Spain), client-side day selector with today default, instant switch from one up-front
fetch, admin override removed; note the preserved UTC match quirk.

**Home coverage:** add a browser test if the harness allows mounting `Home` with mocked loader data
(today selected on load; switching day swaps memories + Hero); else rely on Slice 3 coverage +
manual, and say so.

**Verify:** `pnpm type-check`, `pnpm test`, `pnpm build`.

**Checkpoint D** — home feature integrated; run the home portion of end-to-end verification.

## PHASE 2 — Admin add-memories ("Esta semana" tab)

### Slice 5 — Server: whole-week source media fetch (admin)

**Modify `src/lib/admin/source-folder.server.ts`** — reuse `getSpainWeek`, `collectMediaRecursive`,
`spainMonthDay`, `toIso`, `buildFiles`, `assertSourceFolderId`, `ListfolderResponse`:
- `export type SourceWeekMedia = { days: ReadonlyArray<{ year: number; month: number; day: number; files: ReadonlyArray<SourceFileItem> }>; todayIndex: number }`
- `export async function fetchAdminSourceWeekMedia(client, opts: { now?: Date }): Promise<SourceWeekMedia>`:
  `sourceRoot = assertSourceFolderId()`; `week = getSpainWeek(opts.now)`; one
  `listfolder { folderid: sourceRoot, recursive: 1, noshares: 1 }`; `collectMediaRecursive`; bucket
  each media file by `spainMonthDay(toIso(f.created))` into the matching week day (compare
  month+day); per-day sort newest-first (`Date.parse(b.created) - Date.parse(a.created)`); map via
  `buildFiles`. Comment: Madrid-matched (like the old Hoy/Mañana), unlike the browser-local Navegar
  filter; always starts at root (no breadcrumbs / no `FolderNotPermittedError`).
- **Remove** `fetchAdminSourceDayMedia`, `SourceDayMedia`, `collectMediaRecursive` stays.

**Modify `src/lib/admin/source-folder.ts`:**
- `export type AdminSourceWeekResult = { status: 'ok'; week: SourceWeekMedia } | { status: 'source-folder-id-missing' }`
- `getAdminSourceWeekMedia = createServerFn({ method: 'GET' })` — no input; `gateAdmin`,
  `makeClient`, dynamic-import `fetchAdminSourceWeekMedia`, map `SourceFolderIdMissingError` →
  missing-config status. Re-export `SourceWeekMedia`.
- **Remove** `getAdminSourceDayMedia`, `AdminSourceDayResult`, `DayInput`, `parseDayInput`, and the
  `SourceDayMedia` re-export.

**Modify `src/lib/admin/source-folder.server.test.ts`** — replace the `fetchAdminSourceDayMedia`
suite with `fetchAdminSourceWeekMedia` (reuse `makeClient`/`makeFolder`/`makeFile`): nested tree,
fixed `now`; assert each file lands in the day matching its `created` (Madrid), flattened across
nesting, non-media skipped, null/unparseable `created` dropped, per-day newest-first, `recursive:1`
called once, `days` align Mon→Sun, `todayIndex` correct.

**Verify:** `pnpm test:unit`, `pnpm type-check`.

**Checkpoint E** — admin week data contract frozen.

### Slice 6 — Route: "Esta semana" tab with day selector (admin)

**Modify `src/routes/admin/collection/add.tsx`:**
- `type TabKey = 'semana' | 'navegar'`; `TAB_KEYS = new Set(['semana','navegar'])`;
  `DEFAULT_TAB = 'semana'`; update `validateSearch`.
- `loaderDeps` unchanged shape (`folderid`, `tab ?? 'semana'`). Loader:
  `tab === 'semana'` → `{ mode: 'week' as const, week: await getAdminSourceWeekMedia() }`; else the
  existing navigate branch.
- Tabs: two triggers — `Esta semana` / `Navegar`. `Tabs.Content value="semana"` renders the week
  body only when active; `navegar` unchanged.
- **Replace `DayTab` with `WeekTab`** — a child component so its `selectedIndex` state mounts fresh
  (resets to today) each time the tab opens:
  - props: `{ week: AdminSourceWeekResult; picked; blocked; onToggle }`.
  - if `week.status === 'source-folder-id-missing'` → `SourceFolderMissingBanner`.
  - `const [selectedIndex, setSelectedIndex] = useState(week.week.todayIndex)`;
    `const day = week.week.days[selectedIndex]`.
  - render `<WeekSelector days={week.week.days} selectedIndex={selectedIndex}
    todayIndex={week.week.todayIndex} onSelect={setSelectedIndex} />` then, for `day.files`,
    `FileGrid` (picked/blocked/onToggle) or `EmptyMedia` with
    `` `No hay fotos ni vídeos de ${SPANISH_WEEKDAYS[selectedIndex]} en todo el archivo.` ``.
- Keep page-level `picked`/`saving`/`blocked`, item-based `handleToggle`, and the single
  `StickyFooter` exactly as-is (picks accumulate across the selector days and the Navegar tab).
- **`AddSkeleton`** (`RouteSkeletons.tsx`): update the tab strip from three to two tabs; optionally
  add a selector-row placeholder.

**Update `SPEC.md`** — extend the admin add-content section: Hoy/Mañana replaced by a single
**Esta semana** tab carrying the shared L M X J V S D selector (today default, Madrid-matched),
Navegar unchanged.

**Tests:** update/replace any add-page or skeleton tests referencing the Hoy/Mañana tabs (grep
`hoy`/`manana`/`Mañana` under `src/routes/admin` and `src/components` first). Add a component/route
test for `WeekTab` if the harness supports mocked loader data (today selected on load; switching day
swaps the grid; picks persist across days); else rely on `WeekSelector` + `AdminMediaGrid` coverage
+ manual, and say so. Regenerate/review screenshot baselines for the changed tab strip.

**Verify:** `pnpm type-check`, `pnpm test`, `pnpm build`.

**Checkpoint F** — admin feature integrated.

## Critical files

**Phase 1:** `src/lib/utils/spain-today.ts` · `src/lib/memories/pcloud.server.ts` ·
`src/lib/memories/pcloud.ts` · `src/lib/utils/spanish-weekdays.ts` (new) ·
`src/components/WeekSelector.tsx` (new) · `src/routes/index.tsx` ·
`src/components/AdminDateOverride.tsx` (+ test, **deleted**) · `SPEC.md`

**Phase 2:** `src/lib/admin/source-folder.server.ts` · `src/lib/admin/source-folder.ts` ·
`src/routes/admin/collection/add.tsx` · `src/components/RouteSkeletons.tsx` (AddSkeleton) ·
`SPEC.md` (reuses `WeekSelector`, `getSpainWeek`, `spanish-weekdays`)

## End-to-end verification

1. `pnpm type-check` — clean across both phases.
2. `pnpm test:unit` — `getSpainWeek`, `fetchWeekMemories`, `fetchAdminSourceWeekMedia` green.
3. `pnpm test:browser` — `WeekSelector` (new) + updated admin tab tests; review screenshots; no
   orphan `AdminDateOverride` baseline.
4. `pnpm lint` (oxlint) and `pnpm format:check` (oxfmt).
5. `pnpm build` — `.server.ts` dynamic-import boundaries keep server-only code out of the client.
6. **Manual** (`pnpm dev`, logged in):
   - **Home `/`:** seven buttons L M X J V S D, today highlighted, today's memories (identical to
     before); tapping each day updates Hero + timeline/empty instantly (no spinner, no network);
     real Mon–Sun week; refresh resets to today; no admin date picker.
   - **Admin `/admin/collection/add`:** opens on **Esta semana** with the same selector (today
     default), showing that day's recursive source media; switch days → grid updates; pick across
     several days + the Navegar tab → footer count accumulates; `Guardar (N)` commits all; Navegar
     unchanged; unset `PCLOUD_SOURCE_FOLDER_ID` → missing-config banner on Esta semana.

## Risks & mitigations

- **Lightbox indexes the selected day's groups (home).** Close it on day change. (Slice 4)
- **Up-front week volume.** 7 days at once is more items than 1, but still a single scan/listing;
  thumbnails are `loading="lazy"`. Acceptable for a single-user archive; revisit only if it bites.
  The admin recursive `listfolder` is unchanged in cost (one `recursive:1` call, just bucketed).
- **Year-boundary weeks.** Days carry their own `year`; `getSpainWeek` tests cover 31 Dec→1 Jan.
- **TZ divergence is intentional.** Home matches UTC, admin matches Madrid — both preserved as-is
  and documented; do not "unify" in this change.
- **Screenshot churn.** New `WeekSelector` baseline, removed `AdminDateOverride` baseline, changed
  admin tab strip — regenerate and review.
- **SPEC drift.** Update both the home and admin sections so neither still states the old behaviour.
