# Greek Gas-to-Power Market Analytics

Public dashboard of natural-gas power plants in the Greek electricity market: what the plants were scheduled to do (ISP) against what they did (SCADA), the gas the units used and their efficiency and CO₂ emissions (modelled from the SCADA output), and how much of the system surplus is absorbed by constraint-driven gas generation.

**Live page:** https://kon-pappas.github.io/gas-power-dashboard-v2/
**Part of:** [Greek Energy Hub](https://kon-pappas.github.io/), with BESS, Power Flows, BigHydro and Live Greek Power.

## What the page shows

| Tab | Content |
|---|---|
| Daily overview | Per unit, scheduled (ISP) against actual (SCADA) generation of the selected day, units sorted by efficiency class (H-Class, F-Class, older generation & peakers). |
| Daily efficiency | Gas generation, gas consumption (thermal energy), fleet efficiency and CO₂ emissions of the selected day, and a per-unit table (output, efficiency, gas used, CO₂). Calculated hour by hour from the SCADA output; the page shows no prices or costs. An hourly operation map of all units (MWh per hour, start/stop, constraint hours, fleet row, day totals) loads on demand from `data/hourly/`. |
| Monthly analytics | One point per day of the month for the gas generation and the fleet efficiency, with the days of the highest and lowest generation and of the lowest and highest efficiency. Below the chart: the month against the previous one (per day on average), what moved gas consumption in the month (exact split) and the availability of the units (units × days map, with the returns of the month). |
| Generic constraints & surplus | Daily ISP residual surplus against the constraint-driven generation of gas units (their generic-constraint hours), with monthly totals. Below the chart: the effect of the constraints per unit for the month (MWh in constraint hours, load and modelled efficiency inside against outside them, the extra gas used). |
| Daily review | What changed in the gas fleet on the selected day against the previous day or the mean of the previous 7 days: the change of the fleet gas consumption split exactly into generation volume and efficiency / mix; the units sorted by their effect on gas use; and the units out, the returns and the generic constraints of the day. It loads `data/review.json` only when it opens. |
| Fleet | One card per gas unit (13): the maximum load declared at ENTSO-E, the model's minimum load, efficiency and CO₂, the class, a histogram of the hours at each output, the maximum seen, the hours above the maximum, the share of running hours below the minimum and the starts, with the technology, place and year where two sources agree. Does not follow the date picker; on phones the cards are an accordion. |

The *Methodology & Assumptions* button opens a short and a detailed version of the assumptions behind every tab, in Greek and English.

## Data sources

- **IPTO / ADMIE**: ISP results (scheduled; the *GenericConstraints* sheet gives the units and hours of the generic constraints) and System Realization SCADA (actual operation, files marked by IPTO as uncertified). Daily files. Only gas units on the Transmission System; lignite, large hydro and the co-generation unit with locked 24/7 output are left out.

The page contains no gas prices, carbon prices or cost estimates: it shows physical quantities only (see `docs/DECISIONS.md`, D54).

## How it is updated

`update_data.py` runs in GitHub Actions (`.github/workflows/update.yml`) only when [cron-job.org](https://cron-job.org) calls it, once a day, at **07:06 Greek time**. The workflow has no `schedule:` (see `docs/DECISIONS.md`, D07). The script writes the files under `data/` (the daily data by month) and `data/meta.json` (time of the last run and of the next one); the page only shows them. The last 10 days are re-checked at every run to catch late publications and corrections.

If one day or one step fails, the script keeps the previous data of that day, writes everything that succeeded and exits with an error: the run turns red, the good data are still committed (`if: always()`). Run `python scripts/check_constraints.py` to check the constrained MWh against an independent calculation.

Manual run with dates (backfill): *Actions → Daily Energy Data Update → Run workflow*, with *Start Date* and *End Date* (`YYYY-MM-DD`). 

## Repository

```
index.html            page structure (Chart.js 4.5.1 from a CDN, pinned; the accent in `window.ACCENT`)
css/tailwind.css      the page's Tailwind 3.4.17 CSS, prebuilt (D56); rebuilt by every batch that changes a class: `npx tailwindcss@3.4.17 -c tailwind.config.js -i css/tailwind.in.css -o css/tailwind.css --minify`
css/tailwind.in.css, tailwind.config.js   input and settings of that build (the config reads the accent from index.html and scans index.html, data.js, dashboard.js)
data.js               texts (Greek / English), data loading, Methodology modal
dashboard.js          tabs, charts and what is shown on the page
update_data.py        data collection and all calculations (the daily figures and the constrained MWh)
data/manifest.json    list of the months and of the days, state of every day, class table (written by update_data.py); the page always loads it
data/months/          one file per month, YYYY-MM.json: the daily data of that month (written by update_data.py); the page loads the last two at the start and the others when a day or month of theirs is chosen
data/hourly/          one file per month, YYYY-MM.json: whole-MW hourly SCADA per unit and the constraint hours of each day, for the hourly operation map (written by update_data.py; the page loads the month only when the map is shown)
data/scada_hourly.json  hourly SCADA of the last 14 days, for update_data.py only (the page does not download it)
data/review.json  own derived figures for the daily review (gas-consumption decomposition, units out and returns, effect of the constraints); physical quantities only (written by update_data.py)
data/fleet.json   own derived figures for the Fleet tab (model values and what the hourly SCADA shows against them, per unit); physical quantities only (written by update_data.py); the page loads it when the tab is opened
data/meta.json        last and next update (written by update_data.py)
scripts/              check_constraints.py (independent check of the constrained MWh of the last 14 days); data_size.py (size of the data as downloaded: raw, gzip, growth per day, days left to the 250 KB limit)
docs/                 ARCHITECTURE.md, DATA_DICTIONARY.md, METHODS.md (reference), DECISIONS.md, KNOWN_ISSUES.md, ROADMAP.md; reference/ (ENTSO-E installed capacity per unit, the source of `p_max`)
.github/workflows/    update.yml
```

Run locally: `pip install -r requirements.txt`, then `python update_data.py` (optional environment variables: `START_DATE`, `END_DATE`).

## Documentation

Reference (what the repository does and what the numbers mean):

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): the flow from cron-job.org to the page, which script writes which file, manual runs, what happens when a source fails, what to check when something looks wrong.
- [`docs/DATA_DICTIONARY.md`](docs/DATA_DICTIONARY.md): every file under `data/`, field by field, with units, time conventions and the derived quantities.
- [`docs/METHODS.md`](docs/METHODS.md): how every number on the page is calculated, one section per tab.

History and plans:

- [`docs/DECISIONS.md`](docs/DECISIONS.md): every decision, why, and what was rejected.
- [`docs/KNOWN_ISSUES.md`](docs/KNOWN_ISSUES.md): open problems, with measurements.
- [`docs/ROADMAP.md`](docs/ROADMAP.md): order of work.

*Independent analysis of open data. Figures are estimates and indications, not official statistics, and not the position of IPTO/ADMIE or any other organisation.*
