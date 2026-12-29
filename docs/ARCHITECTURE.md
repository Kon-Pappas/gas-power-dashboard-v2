# Architecture

How the repository turns ADMIE/IPTO files into the page. What each field means is in
[DATA_DICTIONARY.md](DATA_DICTIONARY.md); how the numbers are calculated is in [METHODS.md](METHODS.md); why things
are as they are is in [DECISIONS.md](DECISIONS.md) (D-numbers below point there, K-numbers to
[KNOWN_ISSUES.md](KNOWN_ISSUES.md)).

## 1. The picture in one diagram

```
cron-job.org ──(workflow_dispatch)──► GitHub Actions: update.yml ──► update_data.py ──► data/*.json ──► git commit
                                                                                              │
                                        GitHub Pages ◄────────────────────────────────────────┘
                                             │
                                 index.html + data.js + dashboard.js  (read the JSON files, draw)
```

- **No server and no database.** The data are plain JSON files in the repository; every update is a git commit by
  "github-actions[bot]" (message `data: Auto-update market data 🤖 [skip ci]`). GitHub Pages serves the page and the
  files together.
- **One script, one workflow.** Everything that is collected and calculated is in `update_data.py`; there is no
  second pipeline. The page does not calculate the daily figures: it reads them and formats them (D29, D36, D46).
  What the page does calculate itself is only presentation: unit-name matching for the colours and the class order,
  the grouping of units by class and the colours, the day totals of the overview (read from the `TOTAL GAS UNITS` rows), the highest and lowest day of the month, the surplus and
  constraint sums of the month, and, in *Daily review*, the sentence, the KPI changes and the per-unit table (a unit's
  change against the base days and its efficiency against its median of the previous 30 days are taken from the day
  rows already loaded). The two numbers that need the whole method (the gas-consumption split and the constraint
  effect) come from `data/review.json`. In *Fleet* the page only formats `data/fleet.json` (the share of the maximum seen, the
  share of running hours below the minimum; the lowest steady output `smin` and the typical output `med` are calculated by `write_fleet()`).
- **Times:** days are Greek calendar days (`Europe/Athens`). Hours of the day are numbered 1…N by their end (hour 1 =
  00:00–01:00); N is 24, or 23 / 25 on the clock-change days. N comes from the calendar, never from the file.
- **Only physical quantities** (MWh, MWh of thermal energy, tonnes of CO₂, MW). No price of any kind is read, stored
  or shown (D54).

## 2. Scheduling

The only trigger is **cron-job.org**, which starts the workflow through `workflow_dispatch`. The workflow has no
`schedule:` block (D07): GitHub's own cron drifts, and after the October clock change it would start at 06:00 Greek
time, before the SCADA of the previous day is published (about 06:05).

| When (Greek time) | Workflow | What it does |
|---|---|---|
| **07:06 every day — the only job** | `update.yml` (no inputs) | Re-reads the last 11 days (today and the 10 days before) and rewrites whatever changed |
| 10:00, 11:30, 13:00 | — | **No longer exist.** They were added for HGSIDA, a price that no longer exists in this repository (D03, D50); the jobs were stopped about 11 Dec 2026, after the HEnEx data were removed (D54). Any run at another time is possible by hand or by adding a job |
| by hand | `update.yml` with *Start Date* / *End Date* | Backfill: processes every day of the range instead of the last 11 days (section 4) |

Because the SCADA of day D appears on ADMIE the next morning, the 07:06 run is the one that completes day D−1; the
other days of the 11-day window are re-fetched so late files and corrections are picked up (D07, D29).

The `concurrency` group `update-data` (without cancelling) makes a second run wait for the first one, so a manual backfill that
coincides with the 07:06 run is queued instead of failing at `git push`.

The header line "Next update" on the page comes from `data/meta.json`, whose `next_update` is calculated by
`compute_next_update()` from the list `UPDATE_SCHEDULE` in `update_data.py`. Since D58 that list is `["07:06"]`, the
same as the one job in cron-job.org, so the page always announces the next 07:06. If a job is added or removed in
cron-job.org, the list must be changed with it (D07, D58).

## 3. The script and the files it writes

`update_data.py` is the only writer of everything under `data/`. A run does this, in this order:

1. **Load** the existing files (`load_db()` joins `data/manifest.json` and `data/months/*.json`; `load_hourly()` reads
   `data/scada_hourly.json`) and run the one-time clean-ups of keys that were retired (`dam_mcp_hourly`,
   `scada_generation_hourly`, `ttf_prices`, non-gas constraint rows, the legacy `data/historical.json`).
2. **For each date** (11 days, or the manual range): keep a copy of the day's rows (`snapshot_day`), delete the day
   (`wipe_date`), then run three steps, each in its own `try`:
   `process_scada` → `process_isp` → `process_economics`. If a step fails, or returns nothing (file not published
   yet), the copy of that day's previous rows is put back (D29).
3. **After all dates:** `recompute_constrained()` (MWh in constraint hours), `refresh_day_status()`, `write_review()`,
   `write_hourly_months()`, `write_fleet()` (D62; a pass over all of `data/hourly/`), `write_hourly_store()` (keeps the last `KEEP_HOURLY_DAYS` = 14 days), `save_db()`
   (months + manifest), `write_meta()`.
4. **Exit code.** If any step failed, the failures are printed as `::error` lines and the script exits with 1. The run
   turns red, but the workflow's last step has `if: always()` and commits what was written (D29).

| File | Written by | Read by the page |
|---|---|---|
| `data/manifest.json` | `save_db()` | always, first |
| `data/months/YYYY-MM.json` | `save_db()` (only files whose content changed) | the last two months at start, others on demand |
| `data/hourly/YYYY-MM.json` | `write_hourly_months()` | only when the hourly operation map is shown |
| `data/review.json` | `write_review()` | at start |
| `data/fleet.json` | `write_fleet()` (D62) | loaded at start-up, as step 7 of the loading screen (about 4 KB; not measured by `scripts/data_size.py`, which counts the months and the manifest) |
| `data/meta.json` | `write_meta()`, only after the data were written | at start |
| `data/scada_hourly.json` | `write_hourly_store()` | **never** (Python only: the working copy of the last 14 days of hourly SCADA) |

Writes are atomic (`atomic_write_json`: temporary file + rename) and skipped when the content is unchanged
(`_write_if_changed`), so a run without news makes no commit.

`scripts/` holds two read-only tools, run by hand from the repository root: `check_constraints.py` (re-computes the
constraint MWh of the last 14 days independently of `update_data.py` and compares) and `data_size.py` (size of the
data as the page downloads it, growth per day, days left to the 250 KB limit of K11).

## 4. Manual runs (backfill)

*Actions → Daily Energy Data Update → Run workflow*, with *Start Date* and *End Date* (`YYYY-MM-DD`; both are needed,
otherwise the normal 11-day window runs). Every day of the range is deleted and rebuilt, one after the other (about
4 s per day including a 1 s pause: the backfill of 1 Apr – 11 Dec 2026, 254 days, took about 18 minutes). Use it when:

- the model constants in `PLANT_SPECS` change (the daily figures are stored, so they must be recomputed), or the
  rules of `CONSTRAINT_UNIT_MAP` / the constraint hours change;
- a new kind of data is added to the files (the hourly map needed one backfill, D55);
- ADMIE publishes a corrected file for an older day.

Do it while the repository is public: the Actions minutes are free there. The hourly SCADA of a day is available
only while the day is inside the run (backfill) or the last 14 days (`data/scada_hourly.json`); the economics and the
constraint MWh of older days are kept as they were calculated (D30).

## 5. When a source fails

| What happens | Effect |
|---|---|
| ADMIE connection error, timeout, HTTP 5xx or 429 | `http_get()` tries up to 3 times (pauses of 2 s and 5 s). A 404 (file not published) and any other 4xx are **not** retried (D43) |
| The file of a day is not there yet | The step returns nothing; the previous rows of that day (if any) are restored. A day with ISP but no SCADA is `pending_scada` |
| A step raises an error (changed layout, unreadable sheet) | `note_failure()`; the other steps and the other days go on; at the end exit code 1; previous rows of the day restored |
| A unit cell is blank in the SCADA file | Stored as 0.0 and listed in `scada_quality` of the month file (D29) |
| The unit total in the file differs from our sum by more than 1 MWh (SCADA) or the quarter-hour total differs (ISP) | A warning is printed; the data are still written |
| `review`, `hourly_months`, `fleet` or `day_status` fail | Only that part is reported as a failure; its previous file stays |
| `data/fleet.json` is missing or not loaded by the page | The *Fleet* tab shows a message; the other tabs are not affected. The file is purely derived from `data/hourly/` and `PLANT_SPECS`: the next run rebuilds it with no download |
| `data/scada_hourly.json` is missing or corrupt | `load_hourly()` starts empty (it could only rebuild from the retired hourly key of `historical.json`, which is gone, D30); the next run refills today's days and a backfill refills the others |
| `data/review.json` or `data/meta.json` is not loaded by the page | The page still works: the header shows "-" for `meta.json`; for `review.json` the Daily review tab and the month boxes show a message |
| The manifest or the two last month files are not loaded | The loading screen stops with an error (`loadFailed`) |

## 6. If something looks wrong

1. **Open the last run in Actions.** Red = at least one failure; the `::error title=Αποτυχία <date> (<step>)` lines say
   which day and step. Good data of the other days were committed anyway.
2. **The day is "Pending SCADA" the next afternoon:** the SCADA file of that day is not on ADMIE, or has a different
   layout. Check the file by hand; run a backfill for that one day once it is there.
3. **A unit is missing or has a strange name:** the cleaning of names is in `process_scada` / `process_isp`; the
   constraint names are matched by `CONSTRAINT_UNIT_MAP` (a line `μονάδες του ISP2 χωρίς αντιστοίχιση…` in the log
   lists names that are not matched). The page matches names in `getCanonicalUnitName()` (a different rule, written
   separately); a new unit must be known to both, and to `PLANT_SPECS`.
4. **The constraint MWh look wrong:** run `python scripts/check_constraints.py` (exit 0 = equal for the last 14 days).
5. **The efficiency or CO₂ of a unit looks odd:** check its entry in `PLANT_SPECS`; `p_max` follows the ENTSO-E declaration (D61; the table is in `docs/reference/`),
   and some units run above it for some hours, which the model clamps (METHODS §3). A change of a value needs a backfill.
6. **The page shows old numbers:** the page asks for the JSON files with `cache: 'no-cache'`; hard-reload once. If the
   data are really old, check the last commit in `data/` and the time of the last 07:06 run.
7. **Size:** `python scripts/data_size.py`; the first load must stay below 100 KB gzip (now about 55 KB).

## 7. The page

| File | Role |
|---|---|
| `index.html` | Structure of the six tabs, the Methodology window, the loading screen; sets `window.ACCENT`; loads Chart.js 4.5.1 from a CDN (pinned, D09) and `css/tailwind.css` |
| `data.js` | Texts in Greek and English (`i18n`), Methodology texts, **data loading** (`boot`, `loadManifest`, `ensureMonths`, `loadHourlyMonth`), header meta (`applyMeta`) |
| `dashboard.js` | Tabs, date/month pickers, charts, tables, the hourly map, the Daily review, the Fleet cards |
| `css/tailwind.css` | Prebuilt Tailwind 3.4.17 (D56); rebuild command in `README.md` |

Start sequence (`boot()` in `data.js`): `meta.json`, `manifest.json` (then the last two month files) and `review.json`
are fetched in parallel; the tabs are then painted in order (overview, efficiency, monthly, surplus, review). Choosing
an older day or month fetches the month files it needs (the review compares with the previous 30 days, so it may need
two or three). `data/hourly/YYYY-MM.json` is fetched only when the hourly map is opened (on phones, the map is hidden
behind a button and costs nothing until opened).

The page has six tabs: **Daily overview** (`overview`), **Daily efficiency** (`economics`), **Monthly analytics**
(`ispScada`), **Generic constraints & surplus** (`surplus`), **Daily review** (`review`) and **Fleet** (`fleet`, D62).
The first two and the review follow the day picker; the monthly ones follow the month picker; *Fleet* follows neither (the
picker box is hidden) and its file `data/fleet.json` is loaded during start-up (step 7 of the loading screen, so the tab opens at once; if the file fails, the tab tries again when it is opened). On phones (< 768 px) its cards are an
accordion and a card's chart is drawn when the card is opened.
