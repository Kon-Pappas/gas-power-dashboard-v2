# Methods

How every number on the page is calculated, in one place. It is the technical reference behind the page's
*Methodology* window (which says the same more briefly, in Greek and English); the page does not read this file.
Field names are in [DATA_DICTIONARY.md](DATA_DICTIONARY.md); the D-numbers point to [DECISIONS.md](DECISIONS.md),
where each choice is argued, and the K-numbers to [KNOWN_ISSUES.md](KNOWN_ISSUES.md).

Everything below is **physical**: MWh, MWh of thermal energy, tonnes of CO₂, MW. No price is used anywhere (D54).
The figures are estimates built on open data, not official statistics.

## 1. Time

- **Greek calendar day** (`Europe/Athens`). Hours are numbered by their end: hour 1 = 00:00–01:00.
- **Number of hours of a day** = 24, 23 on the last Sunday of March, 25 on the last Sunday of October. It is taken from
  the calendar (`hours_in_day()`), never from the width of the file, so a file with spare columns cannot add hours (D18).
- **ISP quarter-hours** are 1…4N (N the hours of the day). The energy of a unit is the sum of the quarter-hours
  divided by 4 (D18; an older reading lost the first quarter and, on normal days, added the TOTAL column as a 97th).
- **Constraint windows** on clock-change days are stored also as hour positions (`Hour Index From/To`), because
  "03:00" is ambiguous that day (D34, which closed K20).

## 2. Collection

### 2.1 SCADA (actual operation) — `process_scada`
- Source: ADMIE file category `SystemRealizationSCADA`, found through `getOperationMarketFile` for the date; sheet
  `System_Production`. The files are published by IPTO as uncertified and can be revised.
- The header row is found by `find_hour_columns()`: columns 1…N, then `SUM`. The gas block ends at the first of the
  rows `TOTAL GAS`, hydro or co-generation headings.
- Unit names are cleaned of the `(ST)` / `(GT1)` markers. *Alouminio* (co-generation) is found by a special scan of
  the co-generation block and is kept as a gas unit.
- A blank or non-numeric hourly cell is stored as 0.0 and listed in `scada_quality` (D29).
- **Check:** the sum of a unit's hours is compared with the file's own `SUM` column; a difference above 1 MWh prints a
  warning (data are still written).
- Written: the day's MWh per unit (sum of the hours, 0.001), a `TOTAL GAS UNITS` row (our sum, only if above 0), and
  the hourly rows used by everything else (section 3).

### 2.2 ISP (scheduled operation) — `process_isp`
- Source: file category `ISP2ISPResults` (the second run of the day, around midnight of the same day; D04, D05). Sheet whose
  name ends in `_ISP`, block "Thermal Units"; quarter-hours 1…4N.
- Skipped as not gas: units whose name contains `AG_DIMITRIOS`, `AGIOS DIMITRIOS`, `PTOLEMAIDA`, `MEGALOPOLI3`, `MEGALOPOLI4` or `MELITI` (lignite).
- **Check:** the sum of the quarter-hours is compared with the file's `TOTAL` column (warning above 1 MWh).
- **Surplus:** the `TOTAL` column of the row "ENERGY SURPLUS" / "ΠΛΕΟΝΑΣΜΑ" / "DEFICIT" / "ΕΛΛΕΙΜΜΑ" of the same sheet,
  stored as an absolute value.

### 2.3 Generic constraints — `extract_constraints`
- Source: the sheet whose name ends in `GENERICCONSTRAINTS` of the same ISP2 file. A row is kept only if the unit
  name starts with a prefix of `CONSTRAINT_GAS_PREFIXES` (ALIVERI, HERON, PROTERGIA, KORINTHOS, ELPEDISON, KOMOTINI, LAVRIO, MEGALOPOLI_V, AG_NIKOLAOS, THESSALONIKI, THISVI).
  `ALOUMINIO` (co-generation, output locked 24/7), `PTOLEMAIDA` (lignite) and `AGRAS` (hydro) appear in the same
  file and are excluded on purpose (D19, K36). Rows are cut to the bounds of the day.
- **Hours of a constraint (whole hours):** from-hour = the hour of `Hour From` **+ 1**, to-hour = the hour of `Hour To`
  (fractions of an hour are dropped). A window 11:00–15:30 therefore covers hours 12…15. The hours of all of a unit's
  rows are united; a gap between rows is not filled (D29, K28). The window shown to the reader is the earliest
  `Hour From` and the latest `Hour To` of the unit's rows.
- **Name matching:** the ISP2 name is matched to the SCADA name by the first prefix of `CONSTRAINT_UNIT_MAP` that fits
  (`HERON…` → `ΘΗΣ ΗΡΩΝ`, `KOMOTINI_POWER` → `KOMOTINI_POWER`, `KOMOTINI_G_…` → `ΚΟΜΟΤΗΝΗ`, …). A name that matches
  nothing is **not** counted and is listed in a `::warning title=Constraints` line.

## 3. The model for gas and CO₂ — `process_economics` (D31, D54)

Gas consumption and CO₂ are **not measured**: they are modelled hour by hour from the SCADA output, for every unit,
from assumed technical data in `PLANT_SPECS`. The `p_max` of every unit is the **installed capacity declared at ENTSO-E**
(*Installed capacity per production unit*, Greece, 2026; checked 28 Dec 2026, D61; the table is kept in
`docs/reference/entsoe_gr_gas_installed_capacity_2023_2026.csv`); the other constants are assumptions (D31).

For a unit with the assumed `p_min`, `p_max` (MW), `eff_min`, `eff_max` (efficiency at those two loads) and `co2_min`,
`co2_max` (t CO₂ per MWh at those loads), and an hour with output `p` MWh (hours with `p ≤ 0` are skipped):

```
p'      = clamp(p, p_min, p_max)
factor  = (p' − p_min) / (p_max − p_min)                 (0 if p_max ≤ p_min)
eff     = eff_min + factor · (eff_max − eff_min)
co2     = co2_min − factor · (co2_min − co2_max)
gas MWh_th of the hour = p / eff
CO₂ t of the hour      = p · co2
```

The day's figures of the unit are the sums of its hours; the fleet is the sum of the units. A unit that is not in
`PLANT_SPECS` uses the default `p_min 150, p_max 500, eff 0.43–0.57, co2 0.44–0.37`. **Efficiency** (page) = MWh ÷
MWh_th.

Properties and limits:
- Linear between two points. Real CCGT heat-rate curves are not linear and the real unit curves are not public.
- An hour above `p_max` or below `p_min` gets the efficiency of the nearest end (it is clamped), but its MWh are
  counted in full. Some units do run above the declared `p_max` for some hours (1 Apr–22 Dec 2026: ΑΛΙΒΕΡΙ 5 589 hours,
  maximum 430 MW against 417; ΘΗΣ ΗΡΩΝ 77 hours, 431 against 422; ΛΑΥΡΙΟ 4 18 hours, 552 against 536; fewer hours for
  ΛΑΥΡΙΟ 5, ELPEDISON_THESS and ΜΕΓΑΛΟΠΟΛΗ 5). The model does not go beyond the declared value; replaying the model with the
  observed maxima instead moves the gas of the fleet by +0.10 % and the daily efficiency of the fleet by at most
  0.13 percentage points (K39, closed by D61). ΑΛΟΥΜΙΝΙΟ is a combined heat and power plant that runs close to its `p_min`
  (median 132 MW); its declared `p_max` 334 is right and is hardly reached.
- **How the constants were set (D31):** for the eight F-class units `eff_min = eff_max · (1 − 0.30 · (1 − p_min/p_max))`
  (the same part-load loss per unit of load as the H-class units) and `co2_min = co2_max · eff_max / eff_min`. The
  `p_min` of ELPEDISON_THISVI (160), ELPEDISON_THESS (170), ΘΗΣ ΗΡΩΝ (170) and ΜΕΓΑΛΟΠΟΛΗ 5 (170) were taken from where
  their hourly SCADA output piles up. The constants are assumptions from public sources, the analyst's responsibility.
- A change of a constant changes the stored daily figures only after a backfill (ARCHITECTURE section 4).

The classes (H-class 2 units, F-class 8, older generation & peakers 3) are the static table `thermal_efficiency`
(K25); it only orders and colours the units.

## 4. Constraint-hour generation — `recompute_constrained` (D29, D30)

For every day that has hourly SCADA, for each unit that the ISP2 lists in a constraint:

```
MWh = Σ over the unit's constraint hours h (1 ≤ h ≤ N) of the unit's SCADA output in hour h
```

`Hours` = number of such hours; `MissingHours` = how many of them were blank cells (D29). Days that no longer have hourly
SCADA keep the rows they had. Pairs of day and unit with no SCADA row are skipped and reported.

This is **what the unit generated while the ISP held it in a generic constraint**. It is not lost production, not
curtailment, and not proof that the unit would not have run without the constraint. Prices are not compared.
`scripts/check_constraints.py` repeats the calculation independently (different time-zone library, different name
rule) and must agree within 0.01 MWh per day.

## 5. Day status — `build_day_status` (D46)

A day is **complete** when its SCADA total (or, if absent, the sum of its units) is above 0 **and** it has economics rows;
**pending_scada** when it has no SCADA yet; **no_economics** when it has SCADA but no economics rows. Recomputed for
all days on every run, so a day turns complete by itself once its data exist. The page shows the state as the pill
next to the date and uses it for the "missing data" messages.

## 6. The tabs

### 6.1 Daily overview
- Per unit, ISP energy (solid bar) and SCADA energy (striped bar) of the selected day; unit names are matched to one
  canonical name by `getCanonicalUnitName()`. Totals = the `TOTAL GAS UNITS` rows; a dash if the day has no rows.
- Order: class (H, F, older), then SCADA energy, largest first.

### 6.2 Daily efficiency
- **Boxes:** gas generation = fleet MWh (SCADA); gas consumption = fleet MWh_th (model); fleet efficiency = MWh ÷ MWh_th
  × 100; CO₂ = fleet tonnes (model).
- **Table:** per unit, the same four numbers; sorted by class, then output.
- **Hourly operation map (D55):** one row per unit, one square per hour, from `data/hourly/`. Raw SCADA MW, not modelled.
  - *Shade* = the hour's MW as a share of the unit's `p_max` from `unit_specs` (capped at 100% for the shade; the printed
    figure may exceed 100% where a unit runs above its declared `p_max`, see §3). The number inside the square = the hour's MWh (MW × 1 h).
  - *On* = more than 1 MW. Hatched = on and below `p_min`. A *start* (left white edge) = on with the previous hour off;
    a *stop* (right white edge) = on with the next hour off. The first and last hour of the day have no start/stop,
    because the neighbouring day is not known there.
  - *Red frame* = the hour is in the unit's constraint hours (`c`).
  - The orange row = the fleet's MWh per hour (sum of all units in the file); the last column = the day total of each
    row. Units shown: those in the day's table plus any other unit that exceeded 1 MW in some hour; units that never
    exceeded it are listed below as off all day.
  - On phones the map is transposed (hours downward, the percentage in the square) and loaded only on request.

### 6.3 Monthly analytics
- One point per day of the selected month: **generation** = fleet MWh ÷ 1000 (GWh), **efficiency** = fleet MWh ÷ fleet
  MWh_th × 100. Only days with economics appear; a missing day is a gap, not a zero.
- **Extremes under the title:** highest and lowest generation (days with generation > 0 only), lowest and highest
  efficiency (days with efficiency > 0 only), with the day number.
- **Boxes** (from `review.json → months`): the month against the previous month by the **mean per day** of the days
  that have economics; efficiency of the month = Σ MWh ÷ Σ MWh_th × 100; the split of the change of gas consumption
  (6.5.2) applied to the two mean days.
- **Availability map:** each cell = the unit's SCADA MWh of the day; dark = out (at most 1 MWh, `OFF_THRESHOLD_MWH`);
  brighter = higher relative to the unit's own maximum of the month. A **return** = a day with more than 1 MWh after at
  least 3 days (`RETURN_MIN_OFF_DAYS`) out. **"N+"** = the run of days out began at the start of our history or right
  after a gap in the dates, so its length is a lower bound (D41). A gap in the dates breaks the run.

### 6.4 Generic constraints & surplus
- Per day with SCADA: **surplus** = |`Total Daily Surplus`| (ISP2, MWh); **constraint generation** = the sum of the day's
  `daily_constrained_mwh` over units (section 4). A day without SCADA is excluded (it would show 0 for the second
  series); a day with SCADA and no constraint shows 0.
- **Month totals** = sums over the days shown.
- **The two series are different quantities:** the surplus is a figure of the schedule (what ISP2 could not place);
  constraint generation is actual output inside constraint hours. They are shown side by side as indications, not as a
  balance. The only independent check of curtailment is IPTO's curtailment report, published months later.
- **Effect per unit (month box, from `review.json → months[…].cons`):** from the days' raw sums, over hours with output:
  - mean load inside / outside the constraint hours: `li = Σpin / Σnin`, `lo = Σpout / Σnout` (MW);
  - modelled efficiency inside / outside: `ei = Σpin / Σthin × 100`, `eo = Σpout / Σthout × 100` (the model of section 3 per hour);
  - `share` = Σmwh ÷ Σtot × 100 (share of the unit's output of those days inside the constraint hours);
  - **extra gas** `xth` (per day, summed over the month) = `thin − pin / (pout / thout)`: the gas used inside the
    constraint minus the gas the same MWh would need at the unit's efficiency outside it. Only when the unit has output
    both inside and outside. Positive = the constraint cost gas. It depends on the part-load assumption of section 3.

### 6.5 Daily review (D33, D36)
The review follows the day picker and needs the day to have economics.

**6.5.1 Bases of comparison.** *Previous day* = the previous calendar day (needs its economics). *7-day mean* = the mean
of the up to 7 previous calendar days that have economics, at least 3 (`BASELINE_DAYS`, `BASELINE_MIN_DAYS`; the number
used is `n7`). Means are taken day by day of MWh, MWh_th and tonnes; the efficiency of the base = Σ MWh ÷ Σ MWh_th.

**6.5.2 What moved the gas consumption (LMDI).** With `q` = fleet MWh and `th` = fleet MWh_th, the gas consumption is
`th = q · (th/q)`. The change from state *a* to state *b* is split exactly (logarithmic-mean Divisia, no remainder):

```
L(x, y)  = (y − x) / ln(y / x)          (= x when x ≈ y)
vol      = L(th_a, th_b) · ln(q_b / q_a)                       the effect of generation volume
mix      = L(th_a, th_b) · ln((th_b/q_b) / (th_a/q_a))         the effect of gas per MWh: which units ran and how loaded
total    = th_b − th_a
```

`vol + mix = total`. The values are rounded to whole MWh_th and the rounding remainder is added to the larger term, so
the rounded parts add up exactly. Not defined (stored as `null`) if either state has `q ≤ 0` or `th ≤ 0`. It does not
depend on the order of the factors. The same function is used for day-against-base and month-against-month.

**6.5.3 Units.** Every unit that ran that day or in the base, sorted by the absolute change of its gas use (`dTh` =
today's MWh_th − the base mean, which sum to the fleet change). The unit's efficiency is compared with the **median of
its modelled efficiency of the previous 30 days** (`REVIEW_MEDIAN_DAYS`), needs at least 5 such days. Changes smaller
than 50 MWh_th are called "no effect" in the text (`REVIEW_NEUTRAL_GAS`). Six units are shown, the rest on request.

**6.5.4 Events of the day.** *Out* = units with at most 1 MWh that day and how many days in a row (`out`); *returns* =
the list `events` for the day; *constraints* = the units in a constraint that day with their window and MWh.

**6.5.5 Sentence and KPIs.** The sentence states the change of gas consumption in GWh_th and % against the base and
names which of the two LMDI factors is larger. Colours: more gas or CO₂ is red, more efficiency is green; changes that
round to zero are grey.

**6.5.6 Effect of the constraints of the day (`cons`).** The same quantities as in 6.4, for the day, and only for days that have
hourly SCADA (days older than 14 days keep the values they had, D30). A leftover field `xeur` from an old file is
dropped (D54).

## 7. What the page does not do

It does not forecast, does not compare with prices, does not estimate lost production or curtailment, and does not
measure gas use: gas and CO₂ come only from the model of section 3.
