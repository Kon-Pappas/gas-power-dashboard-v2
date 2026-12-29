# Data dictionary

Every file under `data/`, field by field. Who writes each file and when is in [ARCHITECTURE.md](ARCHITECTURE.md);
how the derived values are calculated is in [METHODS.md](METHODS.md). The field names are exactly as stored: many are
in Greek, because the history was started that way and the page reads them as they are.

## Conventions (all files)

- **Units:** energy in **MWh** (day totals, per unit) or **MW as whole numbers** in the hourly files (an hour's MWh is
  the same number as the hour's average MW); gas consumption in **MWh of thermal energy** (`MWh_th`); emissions in
  **tonnes of CO₂** (`t`); the surplus in MWh. **No price and no € amount appears in any file** (D54).
- **Dates:** `YYYY-MM-DD`, Greek calendar day. Rows of a day carry the day in `Ημερομηνία` (SCADA, ISP, economics,
  quality, day status) or `Date` (surplus, constraints, constrained MWh): the two spellings are historical and are
  both read.
- **Hours:** numbered 1…N by their end (hour 1 = 00:00–01:00), N = 24, or 23 / 25 on the last Sunday of March /
  October. In SCADA rows the hour columns are called `01:00`, `02:00`, … (the label is the hour's end); in the hourly
  files they are the positions of an array (index 0 = hour 1).
- **Unit names differ between sources.** SCADA rows and everything derived from them use the SCADA names (`ΑΛΙΒΕΡΙ 5`,
  `ΘΗΣ ΗΡΩΝ`, `ELPEDISON_THISVI`, …). ISP rows use ADMIE's ISP names (`ALIVERI5`, `HERON_CC`, `THISVI_CC`, …), and
  the constraint rows use the names of the constraint file (`Gas Factory`). The page matches them with
  `getCanonicalUnitName()`; the constraint MWh are matched in Python with `CONSTRAINT_UNIT_MAP`.
- **`TOTAL GAS UNITS`** is the name of the fleet-total row in the SCADA and ISP lists.
- **Missing values:** a day or unit that does not exist in a file is simply not there (no `null` rows). Inside a SCADA
  file a blank cell is stored as `0.0` and recorded in `scada_quality`, so a stored 0 can mean "blank" (D29). `null`
  appears only in derived fields that cannot be calculated (for example `xth`, `share`).
- **JSON style:** the data files are written compactly (`separators=(",", ":")`); `data/meta.json` is indented.

---

## 1. `data/manifest.json` (writer: `save_db()`)

The only file the page always loads first. Small (about 30 KB).

| Field | Meaning |
|---|---|
| `version` | 2 (the layout of the files per month, D51) |
| `months` | List of `YYYY-MM` that have a file in `data/months/`, ascending |
| `days` | Every day that has ISP **or** SCADA rows, ascending: what the day picker offers |
| `day_status` | One row per day of `days`: `{Ημερομηνία, scada_complete, economics, state}`. `scada_complete` = the SCADA total (or the sum of the units) is above 0; `economics` = the day has economics rows with units; `state` = `pending_scada` (no SCADA yet), `no_economics` (SCADA but no economics rows) or `complete`. Calculated by `build_day_status()` on every run (D46) |
| `thermal_efficiency` | The class table: 13 rows `{Κλάση, Μονάδα Φ.Α., Βαθμός Απόδοσης}`. `Κλάση` is `H-Class (Super-Efficient)`, `F-Class (Standard)` or `Older Generation & Peakers`; `Βαθμός Απόδοσης` is the assumed full-load efficiency (0.62, 0.58, …). It decides the class and the order of the units on the page. It is a static table with no source in the repository (K25) |
| `hourly_months` | The months that have a file in `data/hourly/` (the page does not ask for a file that does not exist) |
| `unit_specs` | `{unit: {p_min, p_max}}` in MW for the 13 units of `PLANT_SPECS` (`p_max` = the ENTSO-E declared installed capacity, D61); the page needs them for the load percentages of the hourly map |

## 2. `data/months/YYYY-MM.json` (writer: `save_db()`)

One file per month, an object with seven lists. Every list is sorted by date. A month file is rewritten only when
its content changes.

### `isp_generation` — scheduled energy per unit (ISP2)
`{Ημερομηνία, "Μονάδα Φ.Α.", "Παραγωγή (MWh)"}`. One row per gas unit of the day plus `TOTAL GAS UNITS` (our sum of the units). Energy = sum
of the quarter-hours 1…N divided by 4 (D18). ISP unit names (`ALIVERI5`, `LAVRIO4`, `HERON_CC`, …).

### `scada_generation` — actual energy per unit (SCADA)
`{Ημερομηνία, "Μονάδα Φ.Α.", "Παραγωγή SCADA (MWh)"}`. One row per gas unit (the sum of its hourly values, rounded to 0.001) plus `TOTAL GAS UNITS` (our sum of those units; written
only when it is above 0). SCADA names.

### `daily_surplus` — the ISP residual surplus
`{Date, "Total Daily Surplus (MWh)"}`. The TOTAL column of the "Energy Surplus" (Greek: *Πλεόνασμα* / *Έλλειμμα*) row of
the ISP2 file. IPTO writes it as a negative number; the script stores the **absolute value** (positive), and the page
uses the absolute value again.

### `daily_gas_constraints` — gas units in a generic constraint
`{Date, "Gas Factory", "Hour From", "Hour To"}`, one row per constraint row of the ISP2 *GenericConstraints* sheet for a
gas unit. `Hour From` / `Hour To` are `HH:MM` strings in Greek time and may fall on a half hour (K28); rows are cut to
the bounds of the day. On clock-change days two more fields, `Hour Index From` and `Hour Index To`, give the hours as
positions 1…N, because the clock labels are ambiguous that day (D34); no stored row has them at the time of
writing. Only units whose name starts with one of `CONSTRAINT_GAS_PREFIXES` are kept; `ALOUMINIO`, `PTOLEMAIDA` and
`AGRAS` are known and excluded (D19, K36).

### `daily_economics` — the day's physical figures (model)
One row per day that has hourly SCADA (rewritten from it on every run of that day):

| Field | Meaning |
|---|---|
| `Ημερομηνία` | day |
| `Fleet Totals` | `{"Συνολική Παραγωγή (MWh)", "Συνολική Θερμική Ενέργεια (MWh_th)", "Συνολικοί Τόνοι CO2 (t)"}`: sums over the units that produced |
| `Units` | one row per unit with output above 0 that day: `{"Μονάδα", "Παραγωγή (MWh)", "Θερμική Ενέργεια (MWh_th)", "Εκπομπές CO2 (t)"}` |

The output is the sum of the hourly SCADA values; gas and CO₂ are **modelled**, not measured (METHODS section 3).
Values are rounded to 2 decimals. Efficiency is not stored: it is MWh ÷ MWh_th.

### `daily_constrained_mwh` — SCADA output in constraint hours
`{Date, Unit, MWh, Hours}` per unit and day, optional `MissingHours`. `MWh` = the unit's SCADA output summed over the
hours in which the ISP2 lists it in a generic constraint; `Hours` = how many hours those are; `MissingHours` = how
many of them were blank cells in the SCADA file (D29). It is generation **inside constraint hours**, not lost
production. Days that no longer have hourly SCADA keep their old rows (D30).

### `scada_quality` — blank SCADA cells
`{Ημερομηνία, "Μονάδα Φ.Α.", "Ώρες"}` with `Ώρες` a list of hour numbers whose cell was blank (stored as 0.0). Empty
at the time of writing (no blank cell found).

## 3. `data/hourly/YYYY-MM.json` (writer: `write_hourly_months()`, D55)

For the hourly operation map. An object keyed by day:

```json
"2026-12-01": { "n": 24,
                "u": { "AG_NIKOLAOS2": [749, 756, …24 numbers], … },
                "c": { "AG_NIKOLAOS2": [10, 11, 12, 13, 14], … } }
```

| Field | Meaning |
|---|---|
| `n` | number of hours of the day (23, 24 or 25) |
| `u` | per unit (SCADA name), the output of each hour in MW, **rounded to whole numbers**; the array has `n` entries. The fleet total row is not included (the page adds it) |
| `c` | only when the day has constraints: per unit, the sorted list of hour numbers (1…n) that the ISP2 lists as a generic constraint. Same hours as `daily_constrained_mwh` |

Raw MW is stored, not a percentage: `p_min` / `p_max` live in the manifest, so a correction of a specification does not
need a backfill. A run replaces only the days it has in memory (11 days, or the backfill range); older days of the
month stay.

## 4. `data/review.json` (writer: `write_review()`, D36)

Own derived figures for the *Daily review* and for the boxes of the monthly tabs. Rebuilt in full on every run from the
stored data (except the constraint detail of days that no longer have hourly SCADA, which is kept from the previous file).
Written with sorted keys. About 175 KB raw; it is downloaded at start.

| Field | Meaning |
|---|---|
| `version` | 1 |
| `first_day` | the first day with SCADA (`1 Apr 2026`), used by the page text |
| `days` | `{day: {…}}` — one entry per day that has SCADA or economics (below) |
| `events` | list of returns: `{d, u, off, plus, from, mwh}` — unit `u` produced `mwh` on day `d` after `off` days (≥ 3) below 1 MWh/day that began on `from`; `plus` = 1 if the run began at the start of a continuous stretch of our history (so `off` is a lower bound, shown as "N+") |
| `months` | `{YYYY-MM: {…}}` (below) |

**`days[day]`** (each key only when it can be calculated)

| Field | Meaning |
|---|---|
| `vs_prev` | `{vol, mix, total}` in MWh_th: the change of the fleet gas consumption against the previous calendar day, split into generation volume and efficiency/mix (METHODS 6.2). `vol + mix = total` exactly |
| `vs_7d`, `n7` | the same against the mean of up to 7 previous days that have economics (at least 3); `n7` = how many days were used |
| `out` | units without production that day: `[unit, days_in_a_row, plus]` (`plus` as above); "without production" = at most 1 MWh in the day |
| `cons` | the effect of the constraints per unit, only for a day with hourly SCADA: `{u, w, h, mwh, tot, pin, thin, nin, pout, thout, nout, xth}` — `w` = `[first "Hour From", last "Hour To"]` of the unit's rows; `h` = hours in constraint; `mwh` = output in those hours; `tot` = output of the whole day; `pin`/`thin`/`nin` = sum of MW, sum of modelled MWh_th and number of hours **inside** the constraint (hours with output only); `pout`/`thout`/`nout` the same **outside**; `xth` = extra thermal energy caused by the lower efficiency inside (or `null`). Raw sums are stored so that months add up exactly |

**`months[month]`**

| Field | Meaning |
|---|---|
| `n` | days of the month with economics |
| `mwh_d`, `th_d`, `tons_d` | mean per day of output (MWh), gas (MWh_th), CO₂ (t), stored with 4 decimals (the page rounds once, D40) |
| `eff` | month efficiency in % = total MWh ÷ total MWh_th × 100 (or `null`) |
| `vs_prev` | `{vol, mix, total}` of the mean day against the mean day of the previous month (only when that month exists) |
| `cons` | per unit, from the days' raw sums: `{u, days, h, mwh, share, li, lo, ei, eo, xth}` — `share` = % of the unit's output of those days that fell inside constraint hours; `li`/`lo` = mean MW inside / outside; `ei`/`eo` = modelled efficiency in % inside / outside; `xth` = sum of the days' extra thermal energy. Sorted by `mwh`, largest first |

## 5. `data/meta.json` (writer: `write_meta()`)

| Field | Meaning |
|---|---|
| `fetched` | UTC time the run **finished writing the data** (`…Z`); the page shows it in Greek time |
| `next_update` | the next time in `UPDATE_SCHEDULE` after `fetched`, as UTC (`…Z`). It is the announced time, which follows the single job of cron-job.org (ARCHITECTURE section 2, D58) |

It is written last, only after the data files were saved.

## 6. `data/scada_hourly.json` (writer: `write_hourly_store()`) — Python only

A list of rows, one per unit and day, for the last `KEEP_HOURLY_DAYS` = 14 days (about 80 KB; the page never loads
it): `{Ημερομηνία, "Μονάδα Φ.Α.", "01:00": MW, "02:00": MW, …}` with 23, 24 or 25 hour keys and `Ημερήσιο Σύνολο` (the day's sum for the unit). There is no fleet-total row. Values are MWh per hour with decimals as in the SCADA file. It is the input of the economics, the
constrained MWh and the review for the recent days, and the source of `data/hourly/`.

## 7. Files that do not exist any more

`data/historical.json` (replaced by the manifest and the month files, D51), and the keys `henex_indices`, `co2_prices`,
`ttf_prices`, `dam_mcp_hourly`, `scada_generation_hourly` (removed, D54, D35, D16, D30). The script deletes them if it
meets them in an old file.

## 8. `data/fleet.json` (writer: `write_fleet()`, D62)

Own derived figures for the *Fleet* tab: for each of the 13 units of `PLANT_SPECS`, the values of the model and what the
hourly SCADA shows against them. Rebuilt in full on every run from `data/hourly/*.json` (all days, one pass) and
`PLANT_SPECS`; written only if the content changed (compact JSON, about 4 KB). Loaded by the page during start-up (step 7 of the loading screen). Nothing in it is downloaded from a source: if it is lost, the next run rebuilds it.

| Field | Meaning |
|---|---|
| `first_day`, `last_day`, `days` | the first and the last day found in `data/hourly/` and how many days there are (`2026-04-01`, …, 271 on 27 Dec 2026) |
| `units` | `{unit: {…}}`, in the order of `PLANT_SPECS` (below) |

Per unit:

| Field | Meaning |
|---|---|
| `p_min`, `p_max` | MW. `p_max` is the installed capacity declared at ENTSO-E (D61); `p_min` is an assumption (D31) |
| `eff_min`, `eff_max` | efficiency of the model at `p_min` and at `p_max` (fractions) |
| `co2_min`, `co2_max` | t CO₂ per MWh of the model at `p_min` and at `p_max` |
| `cls`, `cls_eff` | class and efficiency of the hand-made class table of the manifest (`thermal_efficiency`, K25); `null` if the unit is not in it |
| `run` | running hours: hours with more than 1 MW (`FLEET_ON_MW`) |
| `max` | the highest whole-MW hour seen |
| `above`, `below` | running hours with more than `p_max`, and with less than `p_min` (the latter includes start-up and shut-down hours) |
| `starts` | hours that are on after an hour that is off (the hour before the first hour of a day without data for the unit counts as off) |
| `hist`, `bw` | running hours in 22 bins (`FLEET_BINS`) of width `bw` = `p_max × 1.1 / 22` MW (5 % of `p_max`), the last bin also taking anything above 110 % |
| `steady`, `smin`, `med` | D63. `steady` = running hours without the first two and the last two of every run (`FLEET_RAMP_H`); `smin` = the 5th percentile of those hours and `med` = their median (MW). Both `null` under 200 steady hours (`FLEET_MIN_STEADY`). An estimate from the SCADA, not a declared value; nothing in the model uses them |

## Derived quantities used by the page (one per line)

- **Efficiency of a unit or of the fleet** = `Παραγωγή (MWh)` ÷ `Θερμική Ενέργεια (MWh_th)` × 100.
- **Generation in GWh** (monthly tab) = fleet MWh ÷ 1000.
- **Month sums** (surplus tab) = sum over days that have SCADA of |`Total Daily Surplus`| and of the day's `daily_constrained_mwh`.
- **Load % of an hour** (hourly map) = hourly MW ÷ `unit_specs[unit].p_max` × 100; below `p_min` the square is hatched.
- **Fleet cards:** the lowest steady output is `smin` (the typical output of the co-generation unit is `med`); share of the maximum seen = `max` ÷ `p_max` × 100; share of running hours below the minimum = `below` ÷ `run` × 100 (rounded); the colour of a chart bar = below `p_min` (yellow), between the limits (blue), above `p_max` (red), by the bin's bounds.
- **Class and order of a unit** = from `thermal_efficiency` (H-class 1, F-class 2, all others 3).
