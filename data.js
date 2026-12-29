// =========================================================================
// DATA FETCHING & NORMALIZATION (data.js) - SERVERLESS ARCHITECTURE
// =========================================================================

// Πλέον το dashboard διαβάζει απευθείας το παραγόμενο JSON αρχείο
const MANIFEST_URL = "data/manifest.json";   // K11 (D51): τα δεδομένα είναι σε αρχεία ανά μήνα, data/months/YYYY-MM.json 

let rawData = { 
    isp: [], 
    scada: [], 
    constrained: null,   // D29: τα MWh των περιορισμών, υπολογισμένα από το Python (null = το αρχείο δεν τα έχει ακόμα) 
    efficiency: [],
    days: [],                // K11 (D52): ΟΛΕΣ οι ημέρες του ιστορικού (από το manifest), και όσες δεν έχουν φορτωθεί ακόμα οι μήνες τους
    daily_surplus: [],          
    daily_economics: [],
    dayStatus: null        // D46 (K37): η κατάσταση κάθε ημέρας από το Python, ανά ημερομηνία (null = το αρχείο δεν έχει ακόμα day_status)
};

let currentLang = 'en';
let appReady = false;   // true όταν ζωγραφιστούν όλα τα tabs στην εκκίνηση (D20): μέχρι τότε το setLang δεν ξαναζωγραφίζει
// D15 (όπως BESS D04 / Flows): αγγλικά από προεπιλογή· η τελευταία επιλογή του επισκέπτη κρατιέται στον browser του,
// στο κοινό κλειδί kp_lang (ίδια προέλευση σε όλο το hub), οπότε η γλώσσα τον ακολουθεί από σελίδα σε σελίδα.
try { const l = localStorage.getItem('kp_lang'); if (l === 'el' || l === 'en') currentLang = l; } catch (e) { /* ιδιωτική περιήγηση */ }

const i18n = {
    en: {
        title: "Greek Gas-to-Power Market Analytics",
        load: { title: "System Initialization", g1: "Data fetching", g2: "Building views", s1: "Reading the data", ready: "Dashboard is ready!", error: "The data could not be loaded. Reload the page in a few minutes." },
        source: "Data source: IPTO (ADMIE) official reports",
        scopeTooltip: "Refers exclusively to natural gas fired power plants (CCGT/OCGT) in the Greek Interconnected System.",
        lastUpdate: "Last Update:",
        nextUpdate: "Next Update:",
        lastUpdateMobile: "Updated:",
        nextUpdateMobile: "Next:",
        dateLabel: "Date:",
        tabOverview: "Daily overview",
        tabEconomics: "Daily efficiency",
        tabIspScada: "Monthly analytics",
        tabSurplus: "Generic constraints & surplus",
        tabReview: "Daily review",
        tabFleet: "Fleet",
        flTitle: "Fleet: the 13 gas units and what the model assumes about each",
        flSub: "One card per unit: the limits and constants the model uses, where each comes from, and what the hourly SCADA shows against them.",
        flLegDecl: "Declared (ENTSO-E)", flLegAss: "Assumed by the model", flLegObs: "Observed (SCADA)",
        flMax: "Maximum load", flMin: "Minimum load", flEff: "Efficiency", flCo2: "CO₂", flCo2Unit: "t/MWh", flClass: "Class table",
        flMaxSeen: "Maximum seen", flOfMax: "of the maximum", flAbove: "hours above the maximum", flBelow: "of running hours below the minimum",
        flSteady: "Lowest steady output seen", flVsMin: "model minimum", flTypical: "Typical output (median of the running hours)", flChp: "CHP · must-run",
        flChpNote: "It runs for the steam of the alumina refinery, not for the market. The SCADA shows only what is injected into the grid (about {med} MW, against {pmax} MW installed); the model's gas and CO₂ for this unit cover that electricity only, not the steam or any power used inside the plant. The part-load curve means little here: the unit stays near one point.",
        flStarts: "starts", flRun: "running hours", flHist: "Hours at each output (hours the unit was on)", flH: "h",
        flNote: "Above its maximum the model keeps the efficiency of the maximum (the output is clamped); below its minimum, that of the minimum; the MWh are counted in full in both cases. The maximum load is the capacity declared at ENTSO-E; the other constants are assumptions of the model (see the Methodology). Observed figures cover {from} to {to} ({days} days of hourly SCADA); a unit is on above 1 MW, and a start is an off hour followed by an on hour. Lowest steady output: the 5th percentile of the running hours, leaving out the first and last two hours of each run; an estimate from the SCADA, not a declared value. Year, technology and place are shown only where two sources agree.",
        flLoading: "Loading the fleet…",
        flError: "The fleet data could not be loaded. The other tabs are not affected; please try again later.",
        revCompare: "Compare with",
        revPrev: "Previous day",
        rev7d: "7-day mean",
        revTitle: "Daily review",
        revKpiGen: "Gas generation",
        revKpiGasTh: "Gas consumption",
        revKpiCo2: "CO2 emissions",
        revGWhTh: "GWh th",
        revMWhTh: "MWh th",
        revKpiEff: "Fleet efficiency (model)",
        revPts: "pts",
        revFxTitle: "What moved gas consumption",
        revFxSub: "Exact split of the change, no remainder",
        revFx: {"vol": "Generation volume", "mix": "Efficiency / unit mix"},
        revFxTotal: "Total change",
        revDayTitle: "Events of the day",
        revDaySub: "Units out, returns and generic constraints",
        revOut: "Out of operation",
        revReturns: "Returns",
        revCons: "Generic constraints",
        revNone: "none",
        revDay1: "day",
        revDays: "days",
        revAfter: "after {n} days",
        revFirstDay: "First-day output",
        revUnitsTitle: "Which units brought the change",
        revUnitsSub: "Sorted by their effect on gas consumption (green = less gas, red = more gas). The colour on the left is the unit class.",
        revConShort: "constraint",
        revNoOutput: "no output",
        revVsMedian: "vs 30d median",
        revVsMedianTip: "Compared with the median efficiency of this unit over its previous 30 days with production",
        mbCmpTitle: "The month against the previous one",
        mbCmpTitleSingle: "The month in numbers",
        mbCmpSubSingle: "{m} ({n} days), per day on average",
        mbCmpSub: "{m} ({n} days) against {p} ({q} days), per day on average",
        mbColMetric: "Metric",
        mbColChange: "Change",
        mbGas: "Gas (GWh thermal / day)",
        mbGen: "Generation (GWh / day)",
        mbEff: "Fleet efficiency (%)",
        mbCo2: "CO2 emissions (t / day)",
        mbFxTitle: "What moved gas consumption in the month",
        mbFxSub: "Change of the gas consumption per day, exact split",
        mbFxTotal: "Total change per day",
        mbFxNote: "Main factor: {f} ({v}), then {g} ({w}).",
        mbNoPrev: "There is no previous month in our history for this comparison.",
        mbNoMonth: "There are no review figures for this month yet.",
        mbAvailTitle: "Availability of the units",
        mbAvailSub: "Daily output of each unit. Dark = out, brighter = higher output of the same unit. A frame marks a return after at least 3 days out.",
        mbEvents: "Events of the month",
        mbNoEvents: "No returns or long outages.",
        mbRet: "returned after {n} days",
        mbOutEnd: "out at the end of the month: {n} days",
        mbPlusNote: "“N+”: out since the start of our history ({first}).",
        mbLegOut: "out",
        mbLegOn: "producing (colour = class)",
        mbLegRet: "return after 3+ days out",
        mbLegNoData: "no data",
        mbHeatAria: "Daily output of each unit in {m}",
        cbTitle: "Effect of the constraints per unit",
        cbSub: "{m} · load from the SCADA, efficiency modelled · inside = the hours of the constraint, outside = the other hours of the same days",
        cbKGen: "Generation in constraint hours",
        cbKGas: "Extra gas from the lower efficiency",
        cbKGasUnit: "GWh thermal",
        cbColUnit: "Unit",
        cbColDays: "Days",
        cbColMwh: "MWh in constraint",
        cbColShare: "% of output of those days",
        cbColLoad: "Load MW (in / out)",
        cbColEff: "Efficiency (in / out)",
        cbColDelta: "Δ pts",
        cbColGas: "Extra gas GWh",
        cbHoursShort: "h",
        cbNone: "No generic constraint in this month.",
        cbNote: "A negative change means that the constraint lowered the efficiency of the unit. The efficiency is modelled, so the size of the effect depends on the part-load assumption (see the Methodology).",
        revShowAll: "Show all units ({n})",
        revShowTop: "Show fewer units",
        revLoading: "Loading the review…",
        revError: "The review data could not be loaded. The other tabs are not affected; please try again later.",
        revNoBase: "No comparison is available for this day (there is no previous day with data in our history).",
        revFell: "fell",
        revRose: "rose",
        revS1: "Fleet gas consumption {dir} by {x} GWh thermal ({p}%) against {base}.",
        revS1Same: "Fleet gas consumption was almost unchanged ({p}%) against {base}.",
        revS2: "Main factor: {f} ({v}{extra}).",
        revS3: "Then: {list}.",
        revAnd: "and",
        revBasePrev: "the previous day ({date})",
        revBase7: "the mean of the previous {n} days",
        revPh: {"vol": ["lower generation", "higher generation", "generation volume"], "mix": ["better efficiency / unit mix", "worse efficiency / unit mix", "efficiency / unit mix"]},
        btnMethodology: "Methodology & Assumptions",
        btnMethodologyShort: "Methodology",
        methodLink: "Methodology →",
        toTop: "Back to top: date, methodology and tabs",
        lblTotalIsp: "Total ISP (MWh)",
        lblTotalScada: "Total SCADA (MWh)",
        ttlOverview: "Daily generation: ISP vs SCADA",
        subOverview: "Units sorted by efficiency class",
        lgdClasses: "Thermal classes",
        lgdOlder: "Older generation & peakers",
        lgdDataType: "Data type",
        lgdIspSolid: "ISP (solid)",
        lgdScadaStriped: "SCADA (striped)",
        lblCo2: "CO2 emissions",
        lblFleetEff: "Fleet efficiency",
        lblGasGen: "Gas generation",
        lblGasTh: "Gas consumption",
        ttlEcoTable: "Daily gas use and efficiency per unit",
        subEcoTable: "Gas use = MWh ÷ modelled efficiency; CO2 = MWh × modelled emission factor, both interpolated hourly from the load. The page shows no prices or costs.",
        ttlHeat: "Hourly operation map",
        subHeat: "Each square is one hour of one unit, with its output in MWh written inside: the brighter, the higher the load as a share of the unit's maximum. Raw hourly SCADA output, no modelled values.",
        subHeatPhone: "The numbers are the load as % of the unit's maximum.",
        btnHeatShow: "Show",
        btnHeatHide: "Hide",
        heatNone: "There are no hourly data for this day.",
        heatErr: "The hourly file could not be loaded.",
        heatLoading: "Loading the hourly map…",
        heatAria: "Hourly load of each gas unit, as a share of its maximum",
        heatFleet: "Fleet",
        heatFleetNote: "The orange row is the fleet's total output in each hour (MWh); the last column is the day total of each row, matching the table above.",
        heatDayTotal: "Total",
        heatOffAll: "Off all day: {units}.",
        heatLegLow: "Low load", heatLegFull: "Full load", heatLegBelow: "Below technical minimum", heatLegOff: "Off",
        heatLegCons: "ISP constraint", heatLegStart: "Start", heatLegStop: "Stop",
        heatConsLine: "ISP constraint: {units}.",
        heatConsItem: "{unit}, hours {hours}",
        heatConsNote: "The MWh are the unit's SCADA output in the constraint hours (constraint-driven generation, the same figure as in the Generic constraints & surplus tab).",
        heatTip: "{unit} · hour {h} · {mw} MW ({pct}% of max)",
        thUnit: "Unit",
        thOutput: "Output (MWh)",
        thEff: "Efficiency",
        thGas: "Gas (MWh th)",
        thCo2: "CO2 (t)",
        lblHighGen: "Highest generation",
        lblLowGen: "Lowest generation",
        lblLowEff: "Lowest efficiency",
        lblHighEff: "Highest efficiency",
        dayWord: "Day",
        ttlMonthly: "Monthly fleet performance",
        subMonthly: "Gas generation and fleet efficiency, one point per day",
        legGen: "Gas generation",
        legEff: "Fleet efficiency",
        axisDay: "Day of month",
        axisGen: "Generation (GWh)",
        axisEff: "Efficiency (%)",
        lblMonthSurplus: "Monthly residual surplus (ISP)",
        lblMonthConstraints: "Monthly constraint-driven generation (SCADA)",
        ttlSurplus: "Residual surplus vs constraint-driven generation",
        subSurplus: "Daily values from the ISP and the hourly SCADA",
        legSurplus: "Residual surplus (ISP)",
        legConstraints: "Constraint-driven generation (SCADA)",
        legIsp: "Scheduled (ISP)",
        legScada: "Actual (SCADA)",
        tipDev: "Deviation (SCADA − ISP)",
        tipNoMove: "No generation scheduled or recorded.",
        tipScadaPending: "SCADA is not published yet for this day.",
        tipNoData: "No data for this day.",
        tipNoSurplus: "No surplus and no constraint-driven generation.",
                lgdDayTotals: "Day total (MWh)",
        ecoMissScada: "The figures of the day need the SCADA output, which has not been published yet (it comes the next morning).",
        ecoMissCalc: "The figures of this day have not been calculated yet: the next update will complete them.",
        ecoMissOld: "There are no daily figures for this day in our history.",
        revMissScada: "The review needs the figures of the day, that is the SCADA output, which has not been published yet (it comes the next morning).",
        revMissCalc: "The review needs the figures of the day, which have not been calculated yet: the next update will complete them.",
        revMissOld: "There are no daily figures for this day in our history, so there is no review either.",
        locale: "en-GB",
        today: "today",
        monthLabel: "Month:",
        pillComplete: "Complete data",
        pillCompleteShort: "Complete",
        pillPending: "Pending SCADA",
        pillPendingShort: "Pending",
        revGoLatest: "Show the latest day with data ({date})",
        pillNoEco: "No daily figures",
        pillNoEcoShort: "No data",
        btnClose: "Close",
        modalTitle: "Methodology, assumptions and limitations",
        btnShort: "Short",
        btnDetailed: "Detailed",
        modalBodyShort: `
            <p class="mb-3">An independent tool for monitoring natural gas power plants in the Greek market, built on open data. Figures are estimates and indications, not official statistics.</p>

            <h3 data-sec="all" class="mt-4 mb-2 text-xs font-bold text-acc-400">All tabs</h3>
            <ul class="list-disc pl-5 space-y-2 mb-2 text-slate-400">
                <li><strong class="text-slate-200">Scope:</strong> gas-fired (CCGT) units on the Transmission System (IPTO/ADMIE) that appear in its files. Lignite units (e.g. Ptolemaida5) and large hydro (e.g. Agras) are excluded even where present in the same source files.</li>
                <li><strong class="text-slate-200">Sources:</strong> IPTO/ADMIE (ISP = IPTO's scheduling of the 24 hours: ISP1 is the first run, around 18:00 the day before, and ISP2 the second, around midnight of the same day, which is the one used here; SCADA = actual operation, published the next morning). Updated once a day (07:06, Greek time); the last 10 days are re-checked to catch late publications.</li>
                <li><strong class="text-slate-200">Pending data:</strong> a day with no SCADA yet is marked "Pending SCADA" and shown using ISP only. The pill next to the date shows the case: "Complete data", "Pending SCADA" or "No daily figures" (an older day for which our history has no daily figures).</li>
                    <li><strong class="text-slate-200">Disclaimer:</strong> This dashboard is for information only and is not investment advice.</li>
    </ul>

            <h3 data-sec="overview" class="mt-4 mb-2 text-xs font-bold text-acc-400">Daily overview</h3>
            <ul class="list-disc pl-5 space-y-2 mb-2 text-slate-400">
                <li><strong class="text-slate-200">ISP vs SCADA:</strong> the ISP shows what was scheduled, SCADA what actually happened. Differences between them are expected.</li>
                <li><strong class="text-slate-200">Totals and chart:</strong> the two totals add up the gas units of the selected day (Alouminio included). Solid bar = ISP, striped bar = SCADA. A day with no SCADA yet shows ISP only.</li>
                <li><strong class="text-slate-200">Classes:</strong> units are grouped by an assumed efficiency into H-Class (Super-Efficient, 2 units), F-Class (Standard, 8) and Older generation &amp; peakers (3). The grouping is the analyst's, compiled from public web sources, and is given with reservations.</li>
            </ul>

            <h3 data-sec="economics" class="mt-4 mb-2 text-xs font-bold text-acc-400">Daily efficiency</h3>
            <ul class="list-disc pl-5 space-y-2 mb-2 text-slate-400">
                <li><strong class="text-slate-200">Model:</strong> gas use and CO2 are modelled, not measured. For each hour the unit's SCADA output is placed between its assumed technical minimum and maximum, and its efficiency and CO2 factor are interpolated at that position. Gas use (MWh thermal) = MWh ÷ efficiency; CO2 (t) = MWh × CO2 factor.</li>
                <li><strong class="text-slate-200">No prices:</strong> the page contains no gas prices, carbon prices or cost estimates; it shows physical quantities only.</li>
                <li><strong class="text-slate-200">Efficiency:</strong> not a nameplate figure but the day's effective efficiency = MWh ÷ gas energy used; it depends on how heavily the units were loaded.</li>
            </ul>

            <h3 data-sec="monthly" class="mt-4 mb-2 text-xs font-bold text-acc-400">Monthly analytics</h3>
            <ul class="list-disc pl-5 space-y-2 mb-2 text-slate-400">
                <li><strong class="text-slate-200">What it shows:</strong> one point per day of the selected month, not monthly averages. Only days with complete figures (SCADA) appear; the current month fills in day by day.</li>
            <li><strong class="text-slate-200">Boxes above the chart:</strong> the month against the previous one (per day, on average), what moved gas consumption in the month (the same exact split as in Daily review, on the per-day averages) and the availability of the units (units × days, with the returns of the month).</li>
                <li><strong class="text-slate-200">The two lines:</strong> gas generation (GWh, left axis) and fleet efficiency (%, right axis), as defined in Daily efficiency.</li>
                <li><strong class="text-slate-200">The line under the chart title:</strong> the extreme days of the month, with their date: highest and lowest gas generation and lowest and highest fleet efficiency. They change as days are added.</li>
        </ul>

            <h3 data-sec="surplus" class="mt-4 mb-2 text-xs font-bold text-acc-400">Generic constraints &amp; surplus</h3>
            <ul class="list-disc pl-5 space-y-2 mb-4 text-slate-400">
            <li><strong class="text-slate-200">Effect per unit:</strong> for each unit in a generic constraint this month: the MWh and the hours in the constraint, the load and the modelled efficiency inside against outside the constraint hours, and the extra gas (thermal energy) used because of the lower efficiency.</li>
                <li><strong class="text-slate-200">Residual surplus (ISP):</strong> the daily value of the "Energy Surplus" row in IPTO's ISP2 file, in MWh. The page does not calculate it: IPTO writes it as a negative number and the page shows it as positive.</li>
                <li><strong class="text-slate-200">Monthly totals:</strong> the sum of the days shown in the chart.</li>
                <li><strong class="text-slate-200">Constraint-driven generation:</strong> the SCADA output of a gas unit during the hours IPTO's ISP2 lists it under a Generic Constraint. It approximates the residual ISP surplus; an imperfect proxy — the true surplus can't be independently verified.</li>
                <li><strong class="text-slate-200">Pending days excluded:</strong> only days without SCADA are left out of the chart; days with zero constraints or near-zero surplus stay in.</li>
        </ul>
            <h3 data-sec="review" class="mt-4 mb-2 text-xs font-bold text-acc-400">Daily review</h3><ul class="list-disc pl-5 space-y-2 mb-2 text-slate-400"><li><strong class="text-slate-200">What it shows:</strong> what changed in the gas fleet on the selected day against the previous day or against the mean of the previous days.</li><li><strong class="text-slate-200">What moved gas consumption:</strong> the change of the fleet gas consumption (thermal energy), split exactly into the volume of generation and the efficiency / mix of the units. The two add up to the total, with no remainder.</li><li><strong class="text-slate-200">Units:</strong> sorted by their effect on gas consumption; a unit with no output that day appears with 0 MWh.</li><li><strong class="text-slate-200">Out and returns:</strong> a unit is out when it produces up to 1 MWh a day; it returns when it produces more than 1 MWh after at least 3 days out. &quot;N+&quot; means out since the start of our history (<span data-first-day>1 Jun 2026</span>).</li></ul>
            <h3 data-sec="fleet" class="mt-4 mb-2 text-xs font-bold text-acc-400">Fleet</h3><ul class="list-disc pl-5 space-y-2 mb-4 text-slate-400"><li><strong class="text-slate-200">What it shows:</strong> one card per gas unit: the limits and constants the model uses and what the hourly SCADA shows against them. It does not depend on the date picker.</li><li><strong class="text-slate-200">Three kinds of figure:</strong> green dot = declared (the installed capacity of the unit at ENTSO-E, used as the maximum load); violet dot = assumed by the model (minimum load, efficiency and CO₂ at the two loads); yellow dot = observed in the hourly SCADA (maximum seen, hours above the maximum, share of the running hours below the minimum, starts, running hours).</li><li><strong class="text-slate-200">Above the maximum, below the minimum:</strong> the model does not go beyond the declared maximum: an hour above it gets the efficiency of the maximum, an hour below the minimum gets the efficiency of the minimum, and the MWh are counted in full. Some units do run above the declared capacity for some hours; the card shows how many.</li><li><strong class="text-slate-200">Class table:</strong> the efficiency of the class table is compiled by hand from public sources and is independent of the model; it is shown beside the model's maximum efficiency, so a difference between the two is visible.</li><li><strong class="text-slate-200">Year, technology and place:</strong> shown only where two sources agree.</li><li><strong class="text-slate-200">Lowest steady output:</strong> the 5th percentile of the running hours, leaving out the first and last two hours of each run (start-up and shut-down). It is an estimate from the SCADA, not a declared value, and it is shown beside the minimum load of the model without changing it. Where a unit runs well below the model's minimum (for example Aliveri 5), the model gives those hours the efficiency of its minimum; the card makes the difference visible.</li><li><strong class="text-slate-200">Co-generation (Alouminio):</strong> the unit makes steam for the alumina refinery and runs for that need, not for the market. The SCADA shows only what it injects into the grid: about 130 MW all year, against 334 MW declared. The card therefore shows its typical output instead of a minimum, and the model's gas and CO₂ for it cover that electricity only, not the steam or any power used inside the plant. It stays in the fleet totals, because it burns gas and belongs to the same category of the transmission operator.</li><li><strong class="text-slate-200">Phone:</strong> below 768 px each card is an accordion: tap the name to open it; the chart is drawn when the card is opened.</li></ul>
        `,
        modalBodyDetailed: `
            <p class="mb-3">This Dashboard is an independent tool for monitoring and analyzing natural gas power plants in the Greek Energy Market, built and maintained by a single analyst, on open data. Figures are estimates and indications, not official statistics.</p>

            <h3 data-sec="all" class="mt-4 mb-2 text-xs font-bold text-acc-400">All tabs</h3>
            <ul class="list-disc pl-5 space-y-2 mb-2 text-slate-400">
                <li><strong class="text-slate-200">Scope:</strong> refers exclusively to natural gas (CCGT) power plants connected to the Transmission System (IPTO/ADMIE) that appear in its published files. Lignite units (e.g. Ptolemaida5) and large hydro (e.g. Agras) are excluded even when they appear in the same source files as the gas units. Co-generation units with locked 24/7 output (e.g. Alouminio) are likewise excluded from constraint tracking, since their output isn't market-responsive.</li>
                <li><strong class="text-slate-200">Sources:</strong> Data is fetched daily from IPTO's (ADMIE) official reports (ISP & SCADA). ISP is IPTO's scheduling of the 24 hours: ISP1 is the first run (around 18:00 the day before) and ISP2 the second (around midnight of the same day); this page uses ISP2.</li>
                <li><strong class="text-slate-200">Updates:</strong> once a day, at 07:06 Greek time, via a scheduled job. The last 10 days are re-checked on every run to catch late publications and corrections.</li>
                <li><strong class="text-slate-200">Data completeness:</strong> SCADA telemetry for a given day is published by IPTO the following morning; until then, that day is marked "Pending SCADA" and shown using ISP data only. The pill next to the date says which case the day is in: "Complete data"; "Pending SCADA" (shown with ISP only); "No daily figures" (an older day for which our history has no daily figures). In the Daily efficiency and Daily review tabs such a day shows which data are missing and a button to the latest day with data.</li>
                <li><strong class="text-slate-200">History and time:</strong> the data start on <span data-first-day>1 Apr 2026</span>. Times are Greek time; on the days the clock changes (23 or 25 hours) all hours of the day are read.</li>
                    <li><strong class="text-slate-200">Disclaimer:</strong> This dashboard is for information only and is not investment advice.</li>
    </ul>

            <h3 data-sec="overview" class="mt-4 mb-2 text-xs font-bold text-acc-400">Daily overview</h3>
            <ul class="list-disc pl-5 space-y-2 mb-2 text-slate-400">
                <li><strong class="text-slate-200">ISP vs SCADA:</strong> the ISP shows what was scheduled, SCADA what actually happened. Differences between them are expected and often meaningful — large gaps can indicate last-minute re-dispatch or constraint activity.</li>
                <li><strong class="text-slate-200">Totals and chart:</strong> the two totals add up the gas units of the selected day (Alouminio included). Each unit has two bars: solid = ISP, striped = SCADA. A day with no SCADA yet shows ISP only.</li>
                <li><strong class="text-slate-200">Classes:</strong> units are grouped by an assumed efficiency into H-Class (Super-Efficient, 2 units), F-Class (Standard, 8) and Older generation &amp; peakers (3), and the chart sorts them by class. The grouping is the analyst's own, compiled from separate public sources on the web, and is given with reservations; it is not an official classification.</li>
            </ul>

            <h3 data-sec="economics" class="mt-4 mb-2 text-xs font-bold text-acc-400">Daily efficiency</h3>
            <ul class="list-disc pl-5 space-y-2 mb-2 text-slate-400">
                <li><strong class="text-slate-200">What it shows:</strong> for each gas unit and for the fleet: output (MWh, from SCADA), gas used (MWh thermal), effective efficiency and CO2 emissions (t) of the selected day. These are physical quantities: the page contains no gas prices, carbon prices or cost estimates.</li>
                <li><strong class="text-slate-200">Dynamic model:</strong> gas use and CO2 are not measured: they are modelled separately for each hour, based on that hour's actual SCADA output. Each unit has an assumed technical minimum and nameplate maximum (MW), and an assumed efficiency and CO2 intensity at each of those two points. For a given hour, the model locates the unit's actual output linearly between its minimum and maximum, and uses that same position to linearly interpolate both its efficiency and its CO2 emission factor for that hour — a unit running near its technical minimum is assumed less efficient (and more carbon-intensive per MWh) than the same unit running near full load. Hourly gas use is the hour's MWh divided by that hour's interpolated efficiency; hourly CO2 is the hour's MWh times the interpolated emission factor; the figures of the day are the sums of the hours. The key simplifying assumption is linearity: real CCGT heat-rate curves are typically non-linear, with efficiency gains concentrated closer to full load — this model treats the relationship as a straight line between the two known points, in the absence of publicly available, unit-specific heat-rate curves. For any unit without published technical specifications, a generic fallback profile is used instead of unit-specific values.</li>
                <li><strong class="text-slate-200">Efficiency:</strong> not a nameplate figure but the day's effective efficiency = MWh ÷ gas energy used. It follows from the hourly model above, so it depends on how heavily the units were loaded.</li>
                <li><strong class="text-slate-200">The numbers on the page:</strong> gas generation (MWh) is the day's SCADA total; gas consumption (MWh thermal) and CO2 emissions (t) are modelled as above; fleet efficiency (%) is the total MWh over the total gas energy used.</li>
                <li><strong class="text-slate-200">Table:</strong> per unit — output (MWh, from SCADA), effective efficiency, gas used (MWh thermal) and CO2 emissions (t).</li>
                <li><strong class="text-slate-200">Hourly operation map:</strong> below the table, one row per unit and one square per hour of the selected day, shaded by the hour's SCADA output as a share of the unit's assumed maximum (the same maximum the model above uses; the numbers can slightly exceed 100% where a unit ran above that assumed figure). Hatched squares are below the assumed technical minimum, white edges mark a start or a stop, and a red frame marks an hour in which the ISP lists the unit under a generic constraint. These are raw SCADA hours, not modelled values; the numbers inside the squares are the hour's MWh, the orange row is the fleet's total output per hour and the last column is each row's day total. The first and last hour of a day show no start or stop, because the neighbouring day is not known there.</li>
            </ul>

            <h3 data-sec="monthly" class="mt-4 mb-2 text-xs font-bold text-acc-400">Monthly analytics</h3>
            <ul class="list-disc pl-5 space-y-2 mb-2 text-slate-400">
                <li><strong class="text-slate-200">What it shows:</strong> one point per day of the selected month, not monthly averages. Only days with complete figures (SCADA) appear; the current month fills in day by day.</li>
            <li><strong class="text-slate-200">Boxes above the chart:</strong> the month against the previous one uses the averages <em>per day</em> of the days that have daily figures (fleet efficiency is the total MWh over the total gas energy; the CO2 is shown as emissions). What moved gas consumption uses the same logarithmic-mean method as Daily review, on the per-day averages of the two months. In the availability map each cell is the daily output of a unit: dark = out (up to 1 MWh), brighter = higher output relative to the unit's own maximum of the month; a frame marks a return after at least 3 days out; &quot;N+&quot; means out since the start of our history.</li>
                <li><strong class="text-slate-200">The two lines:</strong> gas generation (GWh, left axis) and fleet efficiency (%, right axis), as defined in Daily efficiency.</li>
                <li><strong class="text-slate-200">The line under the chart title:</strong> the extreme days of the month, with their date: highest and lowest gas generation and lowest and highest fleet efficiency. They change as days are added to the current month.</li>
                <li><strong class="text-slate-200">Days without a value:</strong> a day with zero generation or efficiency (no valid calculation) is not counted among the lowest values.</li>
        </ul>

            <h3 data-sec="surplus" class="mt-4 mb-2 text-xs font-bold text-acc-400">Generic constraints &amp; surplus</h3>
            <ul class="list-disc pl-5 space-y-2 mb-2 text-slate-400">
                <li><strong class="text-slate-200">Out-of-Merit Operation:</strong> Due to the "duck curve" and high RES penetration, IPTO frequently keeps units synchronized via Generic Constraints for system stability. The dashboard takes the gas units and the hours of these constraints from the ISP2 schedule (its GenericConstraints sheet) and counts the unit's actual SCADA output inside those hours as constraint-driven generation (windows are counted in whole hours: a start or an end at a half hour is rounded down to the hour) — not market-driven arbitrage. Prices are not compared: a unit can also run below its cost for other reasons (technical minimum, block orders, balancing), and this view does not count those hours. In practice, this is the only available way to approximate the residual surplus left over from the ISP's scheduling, though it is an imperfect proxy, since the schedule is not a measurement and the true magnitude of that residual surplus cannot be independently verified from public data on the day itself. IPTO publishes the curtailment orders for the RES stations connected to the transmission system only months later; they are the only independent check, and they measure a different quantity from the surplus.</li>
                <li><strong class="text-slate-200">Which units count:</strong> only gas-fired units are tracked for constraints; lignite and large hydro units appearing in the same ISP file are filtered out, as is the co-generation unit with locked 24/7 output.</li>
            <li><strong class="text-slate-200">Effect per unit:</strong> only hours with output are used. &quot;Inside&quot; are the hours of the constraint and &quot;outside&quot; the other hours of the same days. The extra gas is the gas used inside the constraint minus what the same MWh would need at the efficiency that the unit has outside it, expressed as thermal energy (MWh thermal). The efficiency is modelled (as in Daily efficiency), so the size of the effect depends on the part-load assumption (k = 0.30, see Limitations); a negative change in points means that the constraint lowered the efficiency.</li>
                <li><strong class="text-slate-200">Pending days vs. zero days:</strong> a day is excluded from the chart only when SCADA isn't available yet for it. A day with SCADA but zero recorded constraints, or with very low residual surplus, remains in the chart and is shown as zero — it is not treated the same as a pending day.</li>
                <li><strong class="text-slate-200">Residual surplus (ISP):</strong> the daily value of the "Energy Surplus" row in IPTO's ISP2 file, in MWh. The page does not calculate it: IPTO writes it as a negative number and the page shows it as positive.</li>
                <li><strong class="text-slate-200">Monthly totals:</strong> the sum of the days shown in the chart (days with SCADA).</li>
                <li><strong class="text-slate-200">Two different quantities:</strong> the surplus is a figure of the schedule, whereas constraint-driven generation is actual output. They are compared as indications, not as a balance.</li>
        </ul>
            <h3 data-sec="review" class="mt-4 mb-2 text-xs font-bold text-acc-400">Daily review</h3><ul class="list-disc pl-5 space-y-2 mb-2 text-slate-400"><li><strong class="text-slate-200">What it shows:</strong> what changed in the gas fleet on the selected day. It follows the date picker and is calculated from the figures of the day and from our own derived figures (<code>data/review.json</code>), which the page loads at start together with the other data files.</li><li><strong class="text-slate-200">Comparison:</strong> &quot;Previous day&quot; is the calendar day before and needs its figures; &quot;7-day mean&quot; is the mean, day by day, of up to 7 previous days that have daily figures (at least 3).</li><li><strong class="text-slate-200">What moved gas consumption:</strong> the change of the fleet gas consumption (thermal energy) is split with the logarithmic-mean (LMDI) method, which is exact and does not depend on the order of the factors. Volume is the effect of the change of total MWh; efficiency / mix is the effect of the change of the gas used per MWh produced, i.e. which units ran and how loaded. The two add up to the total with no remainder (rounded to whole MWh thermal).</li><li><strong class="text-slate-200">Units:</strong> every unit that ran that day or in the comparison, sorted by the change of its gas use (the changes add up to the change of the fleet gas consumption). The efficiency is modelled, as in Daily efficiency, and is compared with the median of the unit's previous 30 days with production (at least 5).</li><li><strong class="text-slate-200">Out and returns:</strong> a unit is out when it produces up to 1 MWh a day and returns when it produces more than 1 MWh after at least 3 days out; &quot;N+&quot; means that the stretch starts at the beginning of our history (<span data-first-day>1 Jun 2026</span>), so the real length is longer. A gap in the dates breaks a stretch.</li><li><strong class="text-slate-200">Generic constraints:</strong> the unit, the window of its constraint in the IPTO ISP2 file (clock hours) and the MWh produced in those hours (hourly SCADA).</li><li><strong class="text-slate-200">Limits:</strong> gas use is modelled, as in Daily efficiency; the effects are indications, not accounting.</li></ul>
            <h3 data-sec="fleet" class="mt-4 mb-2 text-xs font-bold text-acc-400">Fleet</h3><ul class="list-disc pl-5 space-y-2 mb-2 text-slate-400"><li><strong class="text-slate-200">What it shows:</strong> one card per gas unit: the limits and constants the model uses and what the hourly SCADA shows against them. It does not depend on the date picker. The figures come from our own derived file <code>data/fleet.json</code>, written by the daily update from the hourly SCADA files; the page loads it when the tab is first opened.</li><li><strong class="text-slate-200">Three kinds of figure:</strong> green dot = declared (the installed capacity of the unit at ENTSO-E, used as the maximum load); violet dot = assumed by the model (minimum load, efficiency and CO₂ at the two loads); yellow dot = observed in the hourly SCADA (maximum seen, hours above the maximum, share of the running hours below the minimum, starts, running hours).</li><li><strong class="text-slate-200">Above the maximum, below the minimum:</strong> the model does not go beyond the declared maximum: an hour above it gets the efficiency of the maximum, an hour below the minimum gets the efficiency of the minimum, and the MWh are counted in full. Some units do run above the declared capacity for some hours; the card shows how many.</li><li><strong class="text-slate-200">Observed figures:</strong> a unit is on in an hour with more than 1 MW; the chart counts the running hours in steps of 5 % of the maximum load (blue between the two limits, yellow below the minimum, red above the maximum); a start is an off hour followed by an on hour (also across midnight). The period runs from the first day with hourly data to the last, as the note under the title says. The hours below the minimum include the hours of start-up and shut-down, so the share is not a measure of how wrong the minimum is.</li><li><strong class="text-slate-200">Minimum load:</strong> it is not declared anywhere; it is an assumption of the model (four values were taken from the data, D31).</li><li><strong class="text-slate-200">Class table:</strong> the efficiency of the class table is compiled by hand from public sources and is independent of the model; it is shown beside the model's maximum efficiency, so a difference between the two is visible.</li><li><strong class="text-slate-200">Year, technology and place:</strong> shown only where two sources agree; where they differ, the line says so. The sources are listed in <code>docs/METHODS.md</code> (repository).</li><li><strong class="text-slate-200">Lowest steady output:</strong> the 5th percentile of the running hours, leaving out the first and last two hours of each run (start-up and shut-down). It is an estimate from the SCADA, not a declared value, and it is shown beside the minimum load of the model without changing it. Where a unit runs well below the model's minimum (for example Aliveri 5), the model gives those hours the efficiency of its minimum; the card makes the difference visible.</li><li><strong class="text-slate-200">Co-generation (Alouminio):</strong> the unit makes steam for the alumina refinery and runs for that need, not for the market. The SCADA shows only what it injects into the grid: about 130 MW all year, against 334 MW declared. The card therefore shows its typical output instead of a minimum, and the model's gas and CO₂ for it cover that electricity only, not the steam or any power used inside the plant. It stays in the fleet totals, because it burns gas and belongs to the same category of the transmission operator.</li><li><strong class="text-slate-200">Phone:</strong> below 768 px each card is an accordion: tap the name to open it; the chart is drawn when the card is opened.</li></ul>

            <h3 data-sec="limits" class="mt-4 mb-2 text-xs font-bold text-acc-400">Limitations</h3>
            <ul class="list-disc pl-5 space-y-2 mb-4 text-slate-400">
                <li><strong class="text-slate-200">Data:</strong> SCADA data is published as preliminary/uncertified by IPTO and may be revised. The ISP is a schedule, not a measurement of actual delivery.</li>
                <li><strong class="text-slate-200">Nature:</strong> this is an independent analysis of open data. It is not the official position of IPTO/ADMIE or any other organisation.</li>
                <li><strong class="text-slate-200">Assumptions:</strong> each unit's minimum and maximum load, efficiency and CO2 emissions, and its class, are assumptions compiled from public sources on the web (e.g. ENTSO-E, IPTO), not measurements. They are the analyst's responsibility and are given with reservations.</li>
                <li><strong class="text-slate-200">Part-load efficiency:</strong> efficiency falls linearly from full load to the minimum load. The combined-cycle units of the F class lose the same share of their efficiency per unit of load below full load as the H class (about 30%: at half load a unit gives about 85% of its full-load efficiency); the older units keep their own values. The minimum loads of Thisvi, Thessaloniki, Heron and Megalopoli 5 were set where the hourly SCADA of each unit piles up. The real curves of the units are not known, and the units that run mostly near their minimum (Thisvi, Heron, Thessaloniki) are the most sensitive to this assumption.</li>
            </ul>
        `
    },
    el: {
        title: "Ανάλυση Ελληνικής Αγοράς Φυσικού Αερίου",
        load: { title: "Εκκίνηση", g1: "Λήψη δεδομένων", g2: "Προετοιμασία προβολών", s1: "Ανάγνωση δεδομένων", ready: "Το dashboard είναι έτοιμο!", error: "Τα δεδομένα δεν φορτώθηκαν. Ανανεώστε τη σελίδα σε λίγα λεπτά." },
        source: "Πηγή δεδομένων: Επίσημα αρχεία ΑΔΜΗΕ (IPTO)",
        scopeTooltip: "Αφορά αποκλειστικά τις μονάδες ηλεκτροπαραγωγής από Φυσικό Αέριο (CCGT/OCGT) στο Διασυνδεδεμένο Σύστημα.",
        lastUpdate: "Τελευταία Ενημέρωση:",
        nextUpdate: "Επόμενη Ενημέρωση:",
        lastUpdateMobile: "Ενημερώθηκε:",
        nextUpdateMobile: "Επόμενη:",
        dateLabel: "Ημέρα:",
        tabOverview: "Ημερήσια επισκόπηση",
        tabEconomics: "Ημερήσια απόδοση",
        tabIspScada: "Μηνιαία ανάλυση",
        tabSurplus: "Περιορισμοί & πλεόνασμα",
        tabReview: "Ανασκόπηση ημέρας",
        tabFleet: "Στόλος",
        flTitle: "Στόλος: οι 13 μονάδες αερίου και τι υποθέτει το μοντέλο για την καθεμία",
        flSub: "Μία κάρτα ανά μονάδα: τα όρια και οι σταθερές του μοντέλου, από πού προέρχεται το καθένα και τι δείχνει το ωριαίο SCADA απέναντί τους.",
        flLegDecl: "Δηλωμένο (ENTSO-E)", flLegAss: "Υπόθεση του μοντέλου", flLegObs: "Παρατηρημένο (SCADA)",
        flMax: "Μέγιστο φορτίο", flMin: "Ελάχιστο φορτίο", flEff: "Απόδοση", flCo2: "CO₂", flCo2Unit: "t/MWh", flClass: "Πίνακας κλάσεων",
        flMaxSeen: "Μέγιστο που φάνηκε", flOfMax: "του μεγίστου", flAbove: "ώρες πάνω από το μέγιστο", flBelow: "των ωρών λειτουργίας κάτω από το ελάχιστο",
        flSteady: "Χαμηλότερο σταθερό φορτίο που φάνηκε", flVsMin: "ελάχιστο του μοντέλου", flTypical: "Τυπικό φορτίο (διάμεσος των ωρών λειτουργίας)", flChp: "Συμπαραγωγή · must-run",
        flChpNote: "Λειτουργεί για τον ατμό του διυλιστηρίου αλουμίνας και όχι για την αγορά. Το SCADA δείχνει μόνο ό,τι εγχέεται στο δίκτυο (περίπου {med} MW, με εγκατεστημένα {pmax} MW)· το αέριο και το CO₂ του μοντέλου για τη μονάδα αφορούν μόνο αυτόν τον ηλεκτρισμό, όχι τον ατμό ούτε την ισχύ που χρησιμοποιείται μέσα στο εργοστάσιο. Η καμπύλη απόδοσης έχει μικρό νόημα εδώ: η μονάδα μένει κοντά σε ένα σημείο.",
        flStarts: "εκκινήσεις", flRun: "ώρες λειτουργίας", flHist: "Ώρες σε κάθε επίπεδο ισχύος (ώρες που η μονάδα ήταν ενεργή)", flH: "ώρ.",
        flNote: "Πάνω από το μέγιστο το μοντέλο κρατά την απόδοση του μεγίστου (η ισχύς περιορίζεται)· κάτω από το ελάχιστο, την απόδοση του ελαχίστου· οι MWh μετριούνται ολόκληρες και στις δύο περιπτώσεις. Το μέγιστο φορτίο είναι η ισχύς που δηλώνεται στο ENTSO-E· οι υπόλοιπες σταθερές είναι υποθέσεις του μοντέλου (βλ. Μεθοδολογία). Τα παρατηρημένα καλύπτουν από {from} έως {to} ({days} ημέρες ωριαίου SCADA)· μονάδα ενεργή = πάνω από 1 MW, και εκκίνηση = ώρα εκτός που ακολουθείται από ώρα εντός. Χαμηλότερο σταθερό φορτίο: το 5ο εκατοστημόριο των ωρών λειτουργίας, χωρίς τις δύο πρώτες και τις δύο τελευταίες ώρες κάθε λειτουργίας· εκτίμηση από το SCADA, όχι δηλωμένη τιμή. Έτος, τεχνολογία και περιοχή εμφανίζονται μόνο όταν συμφωνούν δύο πηγές.",
        flLoading: "Φόρτωση του στόλου…",
        flError: "Δεν φορτώθηκαν τα δεδομένα του στόλου. Τα υπόλοιπα tabs δεν επηρεάζονται· δοκίμασε ξανά αργότερα.",
        revCompare: "Σύγκριση με",
        revPrev: "Προηγούμενη ημέρα",
        rev7d: "Μέσος όρος 7 ημερών",
        revTitle: "Ανασκόπηση ημέρας",
        revKpiGen: "Παραγωγή αερίου",
        revKpiGasTh: "Κατανάλωση αερίου",
        revKpiCo2: "Εκπομπές CO2",
        revGWhTh: "GWh th",
        revMWhTh: "MWh th",
        revKpiEff: "Απόδοση στόλου (μοντέλο)",
        revPts: "μον.",
        revFxTitle: "Τι κίνησε την κατανάλωση αερίου",
        revFxSub: "Ακριβής διάσπαση της μεταβολής, χωρίς υπόλοιπο",
        revFx: {"vol": "Όγκος παραγωγής", "mix": "Απόδοση / μείγμα μονάδων"},
        revFxTotal: "Σύνολο μεταβολής",
        revDayTitle: "Συμβάντα της ημέρας",
        revDaySub: "Μονάδες εκτός, επιστροφές και generic constraints",
        revOut: "Εκτός λειτουργίας",
        revReturns: "Επιστροφές",
        revCons: "Generic constraints",
        revNone: "καμία",
        revDay1: "ημέρα",
        revDays: "ημέρες",
        revAfter: "μετά από {n} ημέρες",
        revFirstDay: "Παραγωγή πρώτης ημέρας",
        revUnitsTitle: "Ποιες μονάδες έφεραν την αλλαγή",
        revUnitsSub: "Ταξινομημένες κατά την επίδρασή τους στην κατανάλωση αερίου (πράσινο = λιγότερο αέριο, κόκκινο = περισσότερο). Το χρώμα αριστερά είναι η κλάση της μονάδας.",
        revConShort: "constraint",
        revNoOutput: "χωρίς παραγωγή",
        revVsMedian: "vs διάμ. 30ημ.",
        revVsMedianTip: "Σε σύγκριση με τη διάμεση απόδοση της μονάδας στις προηγούμενες 30 ημέρες με παραγωγή",
        mbCmpTitle: "Ο μήνας έναντι του προηγούμενου",
        mbCmpTitleSingle: "Ο μήνας σε αριθμούς",
        mbCmpSubSingle: "{m} ({n} ημέρες), ανά ημέρα κατά μέσο όρο",
        mbCmpSub: "{m} ({n} ημέρες) έναντι {p} ({q} ημέρες), ανά ημέρα κατά μέσο όρο",
        mbColMetric: "Μέγεθος",
        mbColChange: "Μεταβολή",
        mbGas: "Αέριο (GWh θερμικά / ημέρα)",
        mbGen: "Παραγωγή (GWh / ημέρα)",
        mbEff: "Απόδοση στόλου (%)",
        mbCo2: "Εκπομπές CO2 (t / ημέρα)",
        mbFxTitle: "Τι κίνησε την κατανάλωση αερίου τον μήνα",
        mbFxSub: "Μεταβολή της κατανάλωσης αερίου ανά ημέρα, ακριβής διάσπαση",
        mbFxTotal: "Σύνολο μεταβολής ανά ημέρα",
        mbFxNote: "Κύριος παράγοντας: {f} ({v}), ακολουθεί {g} ({w}).",
        mbNoPrev: "Δεν υπάρχει προηγούμενος μήνας στο ιστορικό μας για αυτή τη σύγκριση.",
        mbNoMonth: "Δεν υπάρχουν ακόμα στοιχεία ανασκόπησης για αυτόν τον μήνα.",
        mbAvailTitle: "Διαθεσιμότητα μονάδων",
        mbAvailSub: "Ημερήσια παραγωγή κάθε μονάδας. Σκούρο = εκτός, φωτεινότερο = υψηλότερη παραγωγή της ίδιας μονάδας. Το πλαίσιο δείχνει επιστροφή μετά από τουλάχιστον 3 ημέρες εκτός.",
        mbEvents: "Γεγονότα του μήνα",
        mbNoEvents: "Καμία επιστροφή ή μακρά διακοπή.",
        mbRet: "επέστρεψε μετά από {n} ημέρες",
        mbOutEnd: "εκτός στο τέλος του μήνα: {n} ημέρες",
        mbPlusNote: "«N+»: εκτός από την αρχή του ιστορικού μας ({first}).",
        mbLegOut: "εκτός",
        mbLegOn: "παράγει (χρώμα = κλάση)",
        mbLegRet: "επιστροφή μετά από 3+ ημέρες εκτός",
        mbLegNoData: "χωρίς δεδομένα",
        mbHeatAria: "Ημερήσια παραγωγή κάθε μονάδας τον {m}",
        cbTitle: "Επίδραση των περιορισμών ανά μονάδα",
        cbSub: "{m} · φορτίο από το SCADA, απόδοση μοντελοποιημένη · μέσα = ώρες του περιορισμού, έξω = οι υπόλοιπες ώρες των ίδιων ημερών",
        cbKGen: "Παραγωγή σε ώρες περιορισμού",
        cbKGas: "Επιπλέον αέριο λόγω χαμηλότερης απόδοσης",
        cbKGasUnit: "GWh θερμικά",
        cbColUnit: "Μονάδα",
        cbColDays: "Ημέρες",
        cbColMwh: "MWh σε περιορισμό",
        cbColShare: "% παραγωγής αυτών των ημερών",
        cbColLoad: "Φορτίο MW (μέσα / έξω)",
        cbColEff: "Απόδοση (μέσα / έξω)",
        cbColDelta: "Δ μον.",
        cbColGas: "Επιπλέον αέριο GWh",
        cbHoursShort: "ώ",
        cbNone: "Κανένας generic constraint αυτό τον μήνα.",
        cbNote: "Αρνητική μεταβολή σημαίνει ότι ο περιορισμός μείωσε την απόδοση της μονάδας. Η απόδοση είναι μοντελοποιημένη, άρα το μέγεθος της επίδρασης εξαρτάται από την παραδοχή μερικού φορτίου (βλ. Μεθοδολογία).",
        revShowAll: "Εμφάνιση όλων των μονάδων ({n})",
        revShowTop: "Λιγότερες μονάδες",
        revLoading: "Φόρτωση της ανασκόπησης…",
        revError: "Δεν φορτώθηκαν τα δεδομένα της ανασκόπησης. Τα υπόλοιπα tabs δεν επηρεάζονται· δοκίμασε ξανά αργότερα.",
        revNoBase: "Δεν υπάρχει σύγκριση για αυτή την ημέρα (δεν υπάρχει προηγούμενη ημέρα με δεδομένα στο ιστορικό μας).",
        revFell: "έπεσε",
        revRose: "ανέβηκε",
        revS1: "Η κατανάλωση αερίου του στόλου {dir} κατά {x} GWh θερμικά ({p}%) σε σχέση με {base}.",
        revS1Same: "Η κατανάλωση αερίου του στόλου έμεινε σχεδόν αμετάβλητη ({p}%) σε σχέση με {base}.",
        revS2: "Κύριος παράγοντας: {f} ({v}{extra}).",
        revS3: "Ακολουθούν: {list}.",
        revAnd: "και",
        revBasePrev: "την προηγούμενη ημέρα ({date})",
        revBase7: "τον μέσο όρο των προηγούμενων {n} ημερών",
        revPh: {"vol": ["η χαμηλότερη παραγωγή", "η υψηλότερη παραγωγή", "ο όγκος παραγωγής"], "mix": ["η καλύτερη απόδοση / το μείγμα μονάδων", "η χειρότερη απόδοση / το μείγμα μονάδων", "η απόδοση / το μείγμα μονάδων"]},
        btnMethodology: "Μεθοδολογία & Παραδοχές",
        btnMethodologyShort: "Μεθοδολογία",
        methodLink: "Μεθοδολογία →",
        toTop: "Επιστροφή επάνω: ημερομηνία, μεθοδολογία και tabs",
        lblTotalIsp: "Συνολικό ISP (MWh)",
        lblTotalScada: "Συνολικό SCADA (MWh)",
        ttlOverview: "Ημερήσια παραγωγή: ISP και SCADA",
        subOverview: "Μονάδες ταξινομημένες κατά κλάση απόδοσης",
        lgdClasses: "Κλάσεις μονάδων",
        lgdOlder: "Παλαιότερες και μονάδες αιχμής",
        lgdDataType: "Τύπος δεδομένων",
        lgdIspSolid: "ISP (συμπαγής)",
        lgdScadaStriped: "SCADA (διαγραμμισμένη)",
        lblCo2: "Εκπομπές CO2",
        lblFleetEff: "Απόδοση στόλου",
        lblGasGen: "Παραγωγή αερίου",
        lblGasTh: "Κατανάλωση αερίου",
        ttlEcoTable: "Ημερήσια χρήση αερίου και απόδοση ανά μονάδα",
        subEcoTable: "Χρήση αερίου = MWh ÷ μοντελοποιημένη απόδοση· CO2 = MWh × μοντελοποιημένος συντελεστής εκπομπών, με ωριαία παρεμβολή του φορτίου. Η σελίδα δεν δείχνει τιμές ή κόστη.",
        ttlHeat: "Ωριαίος χάρτης λειτουργίας",
        subHeat: "Κάθε τετράγωνο είναι μία ώρα μίας μονάδας, με την παραγωγή της σε MWh γραμμένη μέσα: όσο πιο φωτεινό, τόσο μεγαλύτερο το φορτίο ως ποσοστό του μέγιστου της μονάδας. Ωμή ωριαία παραγωγή SCADA, χωρίς μοντελοποιημένα μεγέθη.",
        subHeatPhone: "Τα νούμερα είναι το φορτίο ως % του μέγιστου της μονάδας.",
        btnHeatShow: "Εμφάνιση",
        btnHeatHide: "Απόκρυψη",
        heatNone: "Δεν υπάρχουν ωριαία στοιχεία για αυτή την ημέρα.",
        heatErr: "Δεν φορτώθηκε το αρχείο των ωριαίων στοιχείων.",
        heatLoading: "Φορτώνει ο ωριαίος χάρτης…",
        heatAria: "Ωριαίο φορτίο κάθε μονάδας αερίου, ως ποσοστό του μέγιστου της",
        heatFleet: "Στόλος",
        heatFleetNote: "Η πορτοκαλί γραμμή είναι η συνολική παραγωγή του στόλου σε κάθε ώρα (MWh)· η τελευταία στήλη είναι το σύνολο ημέρας κάθε γραμμής, όπως στον πίνακα παραπάνω.",
        heatDayTotal: "Σύνολο",
        heatOffAll: "Εκτός όλη την ημέρα: {units}.",
        heatLegLow: "Χαμηλό φορτίο", heatLegFull: "Πλήρες φορτίο", heatLegBelow: "Κάτω από το τεχνικό ελάχιστο", heatLegOff: "Εκτός",
        heatLegCons: "Περιορισμός ISP", heatLegStart: "Έναρξη", heatLegStop: "Παύση",
        heatConsLine: "Περιορισμός ISP: {units}.",
        heatConsItem: "{unit}, ώρες {hours}",
        heatConsNote: "Τα MWh είναι η παραγωγή SCADA της μονάδας στις ώρες του περιορισμού (παραγωγή λόγω περιορισμών, το ίδιο μέγεθος με το tab «Περιορισμοί & πλεόνασμα»).",
        heatTip: "{unit} · ώρα {h} · {mw} MW ({pct}% του μέγιστου)",
        thUnit: "Μονάδα",
        thOutput: "Παραγωγή (MWh)",
        thEff: "Απόδοση",
        thGas: "Αέριο (MWh th)",
        thCo2: "CO2 (t)",
        lblHighGen: "Υψηλότερη παραγωγή",
        lblLowGen: "Χαμηλότερη παραγωγή",
        lblLowEff: "Χαμηλότερη απόδοση",
        lblHighEff: "Υψηλότερη απόδοση",
        dayWord: "Ημέρα",
        ttlMonthly: "Μηνιαία πορεία στόλου",
        subMonthly: "Παραγωγή αερίου και απόδοση στόλου, ένα σημείο ανά ημέρα",
        legGen: "Παραγωγή αερίου",
        legEff: "Απόδοση στόλου",
        axisDay: "Ημέρα του μήνα",
        axisGen: "Παραγωγή (GWh)",
        axisEff: "Απόδοση (%)",
        lblMonthSurplus: "Μηνιαίο υπολειπόμενο πλεόνασμα (ISP)",
        lblMonthConstraints: "Μηνιαία παραγωγή λόγω περιορισμών (SCADA)",
        ttlSurplus: "Υπολειπόμενο πλεόνασμα και παραγωγή λόγω περιορισμών",
        subSurplus: "Ημερήσιες τιμές από το ISP και το ωριαίο SCADA",
        legSurplus: "Υπολειπόμενο πλεόνασμα (ISP)",
        legConstraints: "Παραγωγή λόγω περιορισμών (SCADA)",
        legIsp: "Πρόγραμμα (ISP)",
        legScada: "Πραγματικό (SCADA)",
        tipDev: "Απόκλιση (SCADA − ISP)",
        tipNoMove: "Καμία παραγωγή, ούτε στο πρόγραμμα ούτε στο SCADA.",
        tipScadaPending: "Το SCADA της ημέρας δεν έχει δημοσιευτεί ακόμα.",
        tipNoData: "Χωρίς δεδομένα για αυτή την ημέρα.",
        tipNoSurplus: "Κανένα πλεόνασμα ούτε παραγωγή λόγω περιορισμών.",
                lgdDayTotals: "Σύνολο ημέρας (MWh)",
        ecoMissScada: "Τα μεγέθη της ημέρας χρειάζονται την παραγωγή SCADA, που δεν έχει δημοσιευτεί ακόμα (δημοσιεύεται το επόμενο πρωί).",
        ecoMissCalc: "Τα μεγέθη αυτής της ημέρας δεν έχουν υπολογιστεί ακόμα: η επόμενη ενημέρωση θα τα συμπληρώσει.",
        ecoMissOld: "Για αυτή την ημέρα δεν υπάρχουν ημερήσια μεγέθη στο ιστορικό μας.",
        revMissScada: "Η ανασκόπηση χρειάζεται τα μεγέθη της ημέρας, δηλαδή την παραγωγή SCADA, που δεν έχει δημοσιευτεί ακόμα (δημοσιεύεται το επόμενο πρωί).",
        revMissCalc: "Η ανασκόπηση χρειάζεται τα μεγέθη της ημέρας, που δεν έχουν υπολογιστεί ακόμα: η επόμενη ενημέρωση θα τα συμπληρώσει.",
        revMissOld: "Για αυτή την ημέρα δεν υπάρχουν ημερήσια μεγέθη στο ιστορικό μας, άρα ούτε ανασκόπηση.",
        locale: "el-GR",
        today: "σήμερα",
        monthLabel: "Μήνας:",
        pillComplete: "Πλήρη δεδομένα",
        pillCompleteShort: "Πλήρη",
        pillPending: "Εκκρεμεί SCADA",
        pillPendingShort: "Εκκρεμεί",
        revGoLatest: "Δες την τελευταία ημέρα με δεδομένα ({date})",
        pillNoEco: "Χωρίς ημερήσια μεγέθη",
        pillNoEcoShort: "Χωρίς δεδομένα",
        btnClose: "Κλείσιμο",
        modalTitle: "Μεθοδολογία, παραδοχές και περιορισμοί",
        btnShort: "Σύντομη",
        btnDetailed: "Αναλυτική",
        modalBodyShort: `
            <p class="mb-3">Ένα ανεξάρτητο εργαλείο παρακολούθησης μονάδων φυσικού αερίου στην Ελληνική Αγορά Ενέργειας, χτισμένο πάνω σε ανοιχτά δεδομένα. Τα νούμερα είναι εκτιμήσεις και ενδείξεις, όχι επίσημη στατιστική.</p>

            <h3 data-sec="all" class="mt-4 mb-2 text-xs font-bold text-acc-400">Όλα τα tabs</h3>
            <ul class="list-disc pl-5 space-y-2 mb-2 text-slate-400">
                <li><strong class="text-slate-200">Εύρος:</strong> μονάδες φυσικού αερίου (CCGT) στο Σύστημα Μεταφοράς (ΑΔΜΗΕ) που εμφανίζονται στα αρχεία του. Λιγνιτικές μονάδες (π.χ. Πτολεμαΐδα5) και μεγάλα υδροηλεκτρικά (π.χ. Άγρας) εξαιρούνται, ακόμα κι όταν εμφανίζονται στα ίδια αρχεία-πηγές.</li>
                <li><strong class="text-slate-200">Πηγές:</strong> ΑΔΜΗΕ (ISP = ο προγραμματισμός του ΑΔΜΗΕ για το 24ωρο: το ISP1 είναι ο πρώτος, γύρω στις 18:00 της προηγούμενης ημέρας, και το ISP2 ο δεύτερος, γύρω στα μεσάνυχτα της ίδιας ημέρας, που είναι αυτός που χρησιμοποιείται εδώ· SCADA = πραγματική λειτουργία, δημοσιεύεται το επόμενο πρωί). Ενημέρωση μία φορά την ημέρα (07:06, ώρα Ελλάδος)· οι τελευταίες 10 μέρες επανελέγχονται για καθυστερημένες δημοσιεύσεις.</li>
                <li><strong class="text-slate-200">Ελλιπή δεδομένα:</strong> μέρα χωρίς SCADA ακόμα σημειώνεται "Pending SCADA" και δείχνεται μόνο με ISP. Το pill δίπλα στην ημερομηνία δείχνει την περίπτωση: «Πλήρη δεδομένα», «Εκκρεμεί SCADA» ή «Χωρίς ημερήσια μεγέθη» (παλαιότερη ημέρα για την οποία το ιστορικό μας δεν έχει ημερήσια μεγέθη).</li>
                    <li><strong class="text-slate-200">Αποποίηση ευθύνης:</strong> Το παρόν dashboard έχει ενημερωτικό χαρακτήρα και δεν αποτελεί επενδυτική συμβουλή.</li>
    </ul>

            <h3 data-sec="overview" class="mt-4 mb-2 text-xs font-bold text-acc-400">Ημερήσια επισκόπηση</h3>
            <ul class="list-disc pl-5 space-y-2 mb-2 text-slate-400">
                <li><strong class="text-slate-200">ISP vs SCADA:</strong> το ISP δείχνει τι προγραμματίστηκε, το SCADA τι πραγματικά συνέβη. Διαφορές ανάμεσά τους είναι αναμενόμενες.</li>
                <li><strong class="text-slate-200">Σύνολα και γράφημα:</strong> τα δύο σύνολα αθροίζουν τις μονάδες αερίου της επιλεγμένης ημέρας (με το Αλουμίνιο). Συμπαγής μπάρα = ISP, διαγραμμισμένη = SCADA. Μέρα χωρίς SCADA δείχνει μόνο ISP.</li>
                <li><strong class="text-slate-200">Κλάσεις:</strong> οι μονάδες ομαδοποιούνται με βάση μια υποθετική απόδοση σε H-Class (Super-Efficient, 2 μονάδες), F-Class (Standard, 8) και Παλαιότερες και μονάδες αιχμής (3). Η ομαδοποίηση είναι του αναλυτή, συγκεντρωμένη από δημόσιες πηγές του διαδικτύου, και δίνεται με επιφύλαξη.</li>
            </ul>

            <h3 data-sec="economics" class="mt-4 mb-2 text-xs font-bold text-acc-400">Ημερήσια απόδοση</h3>
            <ul class="list-disc pl-5 space-y-2 mb-2 text-slate-400">
                <li><strong class="text-slate-200">Μοντέλο:</strong> η χρήση αερίου και το CO2 είναι μοντελοποιημένα, όχι μετρημένα. Για κάθε ώρα, η παραγωγή SCADA της μονάδας τοποθετείται ανάμεσα στο παραδοχικό τεχνικό ελάχιστο και μέγιστο, και σε αυτή τη θέση παρεμβάλλονται η απόδοση και ο συντελεστής CO2. Χρήση αερίου (MWh θερμικά) = MWh ÷ απόδοση· CO2 (t) = MWh × συντελεστής CO2.</li>
                <li><strong class="text-slate-200">Χωρίς τιμές:</strong> η σελίδα δεν περιέχει τιμές αερίου ή CO2 ούτε εκτιμήσεις κόστους· δείχνει μόνο φυσικά μεγέθη.</li>
                <li><strong class="text-slate-200">Απόδοση:</strong> δεν είναι ονομαστική τιμή αλλά η ενεργός απόδοση της ημέρας = MWh ÷ ενέργεια αερίου που χρησιμοποιήθηκε· εξαρτάται από το πόσο φορτισμένες δούλεψαν οι μονάδες.</li>
            </ul>

            <h3 data-sec="monthly" class="mt-4 mb-2 text-xs font-bold text-acc-400">Μηνιαία ανάλυση</h3>
            <ul class="list-disc pl-5 space-y-2 mb-2 text-slate-400">
                <li><strong class="text-slate-200">Τι δείχνει:</strong> ένα σημείο ανά ημέρα του επιλεγμένου μήνα, όχι μηνιαίους μέσους όρους. Εμφανίζονται μόνο ημέρες με ολοκληρωμένα μεγέθη (SCADA)· ο τρέχων μήνας γεμίζει μέρα με τη μέρα.</li>
            <li><strong class="text-slate-200">Boxes πάνω από το γράφημα:</strong> ο μήνας έναντι του προηγούμενου (ανά ημέρα, κατά μέσο όρο), τι κίνησε την κατανάλωση αερίου τον μήνα (η ίδια ακριβής διάσπαση με την Ανασκόπηση ημέρας, στους μέσους όρους ανά ημέρα) και η διαθεσιμότητα των μονάδων (μονάδες × ημέρες, με τις επιστροφές του μήνα).</li>
                <li><strong class="text-slate-200">Οι δύο γραμμές:</strong> παραγωγή αερίου (GWh, αριστερός άξονας) και απόδοση στόλου (%, δεξιός άξονας), όπως ορίζονται στην Ημερήσια απόδοση.</li>
                <li><strong class="text-slate-200">Η γραμμή κάτω από τον τίτλο του γραφήματος:</strong> οι ακραίες ημέρες του μήνα, με την ημερομηνία τους: υψηλότερη και χαμηλότερη παραγωγή αερίου, χαμηλότερη και υψηλότερη απόδοση στόλου. Αλλάζουν όσο προστίθενται ημέρες.</li>
        </ul>

            <h3 data-sec="surplus" class="mt-4 mb-2 text-xs font-bold text-acc-400">Περιορισμοί συστήματος &amp; πλεόνασμα</h3>
            <ul class="list-disc pl-5 space-y-2 mb-4 text-slate-400">
            <li><strong class="text-slate-200">Επίδραση ανά μονάδα:</strong> για κάθε μονάδα σε generic constraint τον μήνα: τα MWh και οι ώρες σε περιορισμό, το φορτίο και η μοντελοποιημένη απόδοση μέσα έναντι έξω από τις ώρες του περιορισμού, και το επιπλέον αέριο (θερμική ενέργεια) που χρησιμοποιείται λόγω της χαμηλότερης απόδοσης.</li>
                <li><strong class="text-slate-200">Residual surplus (ISP):</strong> η ημερήσια τιμή της γραμμής «Energy Surplus» του αρχείου ISP2 του ΑΔΜΗΕ, σε MWh. Δεν την υπολογίζει η σελίδα· ο ΑΔΜΗΕ τη γράφει αρνητική και η σελίδα τη δείχνει θετική.</li>
                <li><strong class="text-slate-200">Μηνιαία σύνολα:</strong> το άθροισμα των ημερών που φαίνονται στο γράφημα.</li>
                <li><strong class="text-slate-200">Constraint-driven παραγωγή:</strong> η παραγωγή SCADA μονάδας αερίου τις ώρες που το ISP2 του ΑΔΜΗΕ την έχει σε Generic Constraint. Προσεγγίζει το residual surplus του ISP· ατελές proxy — το πραγματικό surplus δεν επαληθεύεται ανεξάρτητα.</li>
                <li><strong class="text-slate-200">Εξαιρούνται μόνο οι pending μέρες:</strong> μόνο μέρες χωρίς SCADA μένουν εκτός γραφήματος· μέρες με μηδενικά constraints ή σχεδόν μηδενικό surplus εξακολουθούν να απεικονίζονται κανονικά.</li>
        </ul>
            <h3 data-sec="review" class="mt-4 mb-2 text-xs font-bold text-acc-400">Ανασκόπηση ημέρας</h3><ul class="list-disc pl-5 space-y-2 mb-2 text-slate-400"><li><strong class="text-slate-200">Τι δείχνει:</strong> τι άλλαξε στον στόλο αερίου την επιλεγμένη ημέρα σε σχέση με την προηγούμενη ημέρα ή με τον μέσο όρο των προηγούμενων.</li><li><strong class="text-slate-200">Τι κίνησε την κατανάλωση αερίου:</strong> η μεταβολή της κατανάλωσης αερίου του στόλου (θερμική ενέργεια), χωρισμένη ακριβώς σε όγκο παραγωγής και απόδοση / μείγμα μονάδων. Τα δύο αθροίζουν στο σύνολο, χωρίς υπόλοιπο.</li><li><strong class="text-slate-200">Μονάδες:</strong> ταξινομημένες κατά την επίδρασή τους στην κατανάλωση αερίου· μονάδα χωρίς παραγωγή εκείνη την ημέρα εμφανίζεται με 0 MWh.</li><li><strong class="text-slate-200">Εκτός και επιστροφές:</strong> μια μονάδα είναι εκτός όταν παράγει έως 1 MWh την ημέρα· επιστρέφει όταν παράγει πάνω από 1 MWh μετά από τουλάχιστον 3 ημέρες εκτός. Το «N+» σημαίνει εκτός από την αρχή του ιστορικού μας (<span data-first-day>1 Ιουν 2026</span>).</li></ul>
            <h3 data-sec="fleet" class="mt-4 mb-2 text-xs font-bold text-acc-400">Στόλος</h3><ul class="list-disc pl-5 space-y-2 mb-4 text-slate-400"><li><strong class="text-slate-200">Τι δείχνει:</strong> μία κάρτα ανά μονάδα αερίου: τα όρια και οι σταθερές που χρησιμοποιεί το μοντέλο και τι δείχνει απέναντί τους το ωριαίο SCADA. Δεν εξαρτάται από την επιλογή ημερομηνίας.</li><li><strong class="text-slate-200">Τρία είδη μεγεθών:</strong> πράσινη τελεία = δηλωμένο (η εγκατεστημένη ισχύς της μονάδας στο ENTSO-E, που χρησιμοποιείται ως μέγιστο φορτίο)· μωβ τελεία = υπόθεση του μοντέλου (ελάχιστο φορτίο, απόδοση και CO₂ στα δύο φορτία)· κίτρινη τελεία = παρατηρημένο στο ωριαίο SCADA (μέγιστο που φάνηκε, ώρες πάνω από το μέγιστο, ποσοστό των ωρών λειτουργίας κάτω από το ελάχιστο, εκκινήσεις, ώρες λειτουργίας).</li><li><strong class="text-slate-200">Πάνω από το μέγιστο, κάτω από το ελάχιστο:</strong> το μοντέλο δεν ξεπερνά το δηλωμένο μέγιστο: μια ώρα πάνω από αυτό παίρνει την απόδοση του μεγίστου, μια ώρα κάτω από το ελάχιστο την απόδοση του ελαχίστου, και οι MWh μετριούνται ολόκληρες. Κάποιες μονάδες λειτουργούν πράγματι πάνω από τη δηλωμένη ισχύ για μερικές ώρες· η κάρτα δείχνει πόσες.</li><li><strong class="text-slate-200">Πίνακας κλάσεων:</strong> η απόδοση του πίνακα κλάσεων έχει συνταχθεί χειροκίνητα από δημόσιες πηγές και είναι ανεξάρτητη από το μοντέλο· εμφανίζεται δίπλα στη μέγιστη απόδοση του μοντέλου, ώστε μια διαφορά τους να φαίνεται.</li><li><strong class="text-slate-200">Έτος, τεχνολογία και περιοχή:</strong> εμφανίζονται μόνο όταν συμφωνούν δύο πηγές.</li><li><strong class="text-slate-200">Χαμηλότερο σταθερό φορτίο:</strong> το 5ο εκατοστημόριο των ωρών λειτουργίας, χωρίς τις δύο πρώτες και τις δύο τελευταίες ώρες κάθε λειτουργίας (ανάβασμα και κατέβασμα). Είναι εκτίμηση από το SCADA, όχι δηλωμένη τιμή, και εμφανίζεται δίπλα στο ελάχιστο του μοντέλου χωρίς να το αλλάζει. Όπου μια μονάδα δουλεύει πολύ κάτω από το ελάχιστο του μοντέλου (π.χ. το Αλιβέρι 5), το μοντέλο δίνει σε αυτές τις ώρες την απόδοση του ελαχίστου· η κάρτα κάνει τη διαφορά ορατή.</li><li><strong class="text-slate-200">Συμπαραγωγή (Αλουμίνιο):</strong> η μονάδα παράγει ατμό για το διυλιστήριο αλουμίνας και λειτουργεί για αυτή την ανάγκη, όχι για την αγορά. Το SCADA δείχνει μόνο ό,τι εγχέει στο δίκτυο: περίπου 130 MW όλο τον χρόνο, με δηλωμένα 334 MW. Γι' αυτό η κάρτα δείχνει το τυπικό φορτίο αντί για ελάχιστο, και το αέριο και το CO₂ του μοντέλου για τη μονάδα αφορούν μόνο αυτόν τον ηλεκτρισμό, όχι τον ατμό ούτε την ισχύ που χρησιμοποιείται μέσα στο εργοστάσιο. Μένει στα σύνολα του στόλου, γιατί καίει αέριο και ανήκει στην ίδια κατηγορία του διαχειριστή.</li><li><strong class="text-slate-200">Κινητό:</strong> κάτω από 768 px κάθε κάρτα είναι ακορντεόν: πάτησε το όνομα για να ανοίξει· το γράφημα σχεδιάζεται όταν ανοίξει η κάρτα.</li></ul>
        `,
        modalBodyDetailed: `
            <p class="mb-3">Αυτό το Dashboard είναι ένα ανεξάρτητο εργαλείο παρακολούθησης και ανάλυσης μονάδων φυσικού αερίου στην Ελληνική Αγορά Ενέργειας, το οποίο χτίζεται και συντηρείται από έναν μόνο αναλυτή, πάνω σε ανοιχτά δεδομένα. Τα νούμερα είναι εκτιμήσεις και ενδείξεις, όχι επίσημη στατιστική.</p>

            <h3 data-sec="all" class="mt-4 mb-2 text-xs font-bold text-acc-400">Όλα τα tabs</h3>
            <ul class="list-disc pl-5 space-y-2 mb-2 text-slate-400">
                <li><strong class="text-slate-200">Εύρος:</strong> αφορά αποκλειστικά μονάδες φυσικού αερίου (CCGT) συνδεδεμένες στο Σύστημα Μεταφοράς (ΑΔΜΗΕ) που εμφανίζονται στα δημοσιευμένα αρχεία του. Λιγνιτικές μονάδες (π.χ. Πτολεμαΐδα5) και μεγάλα υδροηλεκτρικά (π.χ. Άγρας) εξαιρούνται ακόμα κι όταν εμφανίζονται στα ίδια αρχεία-πηγές με τις μονάδες αερίου. Μονάδες συμπαραγωγής με κλειδωμένη παραγωγή 24/7 (π.χ. Αλουμίνιο) εξαιρούνται επίσης από την παρακολούθηση constraints, αφού η παραγωγή τους δεν ανταποκρίνεται στην αγορά.</li>
                <li><strong class="text-slate-200">Πηγές δεδομένων:</strong> Αντλούνται καθημερινά από τον ΑΔΜΗΕ (ISP & SCADA). Το ISP είναι ο προγραμματισμός του ΑΔΜΗΕ για το 24ωρο: το ISP1 είναι ο πρώτος (γύρω στις 18:00 της προηγούμενης ημέρας) και το ISP2 ο δεύτερος (γύρω στα μεσάνυχτα της ίδιας ημέρας)· η σελίδα χρησιμοποιεί το ISP2.</li>
                <li><strong class="text-slate-200">Ενημερώσεις:</strong> μία φορά την ημέρα, στις 07:06 (ώρα Ελλάδος), μέσω προγραμματισμένης εργασίας. Οι τελευταίες 10 μέρες επανελέγχονται σε κάθε run για καθυστερημένες δημοσιεύσεις και διορθώσεις.</li>
                <li><strong class="text-slate-200">Πληρότητα δεδομένων:</strong> Τα δεδομένα SCADA για μια ημέρα δημοσιεύονται από τον ΑΔΜΗΕ το επόμενο πρωί· μέχρι τότε η ημέρα εμφανίζεται ως "Pending SCADA" με βάση μόνο τα δεδομένα ISP. Το pill δίπλα στην ημερομηνία λέει σε ποια περίπτωση είναι η ημέρα: «Πλήρη δεδομένα»· «Εκκρεμεί SCADA» (δείχνεται μόνο με ISP)· «Χωρίς ημερήσια μεγέθη» (παλαιότερη ημέρα για την οποία το ιστορικό μας δεν έχει ημερήσια μεγέθη). Στα tabs Ημερήσια απόδοση και Ανασκόπηση ημέρας, μια τέτοια ημέρα δείχνει ποια δεδομένα λείπουν και ένα κουμπί προς την τελευταία ημέρα με δεδομένα.</li>
                <li><strong class="text-slate-200">Ιστορικό και ώρα:</strong> τα δεδομένα ξεκινούν από <span data-first-day>1 Απρ 2026</span>. Οι ώρες είναι ώρα Ελλάδος· τις ημέρες αλλαγής ώρας (23 ή 25 ώρες) διαβάζονται όλες οι ώρες της ημέρας.</li>
                    <li><strong class="text-slate-200">Αποποίηση ευθύνης:</strong> Το παρόν dashboard έχει ενημερωτικό χαρακτήρα και δεν αποτελεί επενδυτική συμβουλή.</li>
    </ul>

            <h3 data-sec="overview" class="mt-4 mb-2 text-xs font-bold text-acc-400">Ημερήσια επισκόπηση</h3>
            <ul class="list-disc pl-5 space-y-2 mb-2 text-slate-400">
                <li><strong class="text-slate-200">ISP vs SCADA:</strong> το ISP δείχνει τι προγραμματίστηκε, το SCADA τι πραγματικά συνέβη. Διαφορές ανάμεσά τους είναι αναμενόμενες και συχνά σημαντικές — μεγάλα χάσματα μπορεί να υποδεικνύουν re-dispatch της τελευταίας στιγμής ή δραστηριότητα constraints.</li>
                <li><strong class="text-slate-200">Σύνολα και γράφημα:</strong> τα δύο σύνολα αθροίζουν τις μονάδες αερίου της επιλεγμένης ημέρας (με το Αλουμίνιο). Κάθε μονάδα έχει δύο μπάρες: συμπαγής = ISP, διαγραμμισμένη = SCADA. Μέρα χωρίς SCADA δείχνει μόνο ISP.</li>
                <li><strong class="text-slate-200">Κλάσεις:</strong> οι μονάδες ομαδοποιούνται με βάση μια υποθετική απόδοση σε H-Class (Super-Efficient, 2 μονάδες), F-Class (Standard, 8) και Παλαιότερες και μονάδες αιχμής (3), και το γράφημα τις ταξινομεί κατά κλάση. Η ομαδοποίηση είναι του αναλυτή, συγκεντρωμένη από επιμέρους δημόσιες πηγές του διαδικτύου, και δίνεται με επιφύλαξη· δεν είναι επίσημος χαρακτηρισμός.</li>
            </ul>

            <h3 data-sec="economics" class="mt-4 mb-2 text-xs font-bold text-acc-400">Ημερήσια απόδοση</h3>
            <ul class="list-disc pl-5 space-y-2 mb-2 text-slate-400">
                <li><strong class="text-slate-200">Τι δείχνει:</strong> για κάθε μονάδα αερίου και για τον στόλο: παραγωγή (MWh από SCADA), αέριο που χρησιμοποιήθηκε (MWh θερμικά), ενεργός απόδοση και εκπομπές CO2 (t) της επιλεγμένης ημέρας. Είναι φυσικά μεγέθη: η σελίδα δεν περιέχει τιμές αερίου ή CO2 ούτε εκτιμήσεις κόστους.</li>
                <li><strong class="text-slate-200">Δυναμικό μοντέλο:</strong> η χρήση αερίου και το CO2 δεν μετριούνται: μοντελοποιούνται ξεχωριστά για κάθε ώρα, βάσει της πραγματικής παραγωγής SCADA εκείνης της ώρας. Κάθε μονάδα έχει ένα παραδοχικό τεχνικό ελάχιστο και ονομαστικό μέγιστο (MW), και μια παραδοχική απόδοση και ένταση CO2 σε αυτά τα δύο άκρα. Για μια δεδομένη ώρα, το μοντέλο εντοπίζει την πραγματική παραγωγή γραμμικά ανάμεσα στο ελάχιστο και το μέγιστο, και με την ίδια αυτή θέση παρεμβάλλει γραμμικά τόσο την απόδοση όσο και τον συντελεστή εκπομπών CO2 της ώρας — μονάδα που λειτουργεί κοντά στο τεχνικό της ελάχιστο θεωρείται λιγότερο αποδοτική (και πιο ρυπογόνα ανά MWh) από την ίδια μονάδα σε πλήρες φορτίο. Η ωριαία χρήση αερίου προκύπτει διαιρώντας τα MWh της ώρας με την παρεμβαλλόμενη απόδοση της ώρας· το ωριαίο CO2 είναι τα MWh της ώρας επί τον παρεμβαλλόμενο συντελεστή εκπομπών· τα μεγέθη της ημέρας είναι τα αθροίσματα των ωρών. Η βασική παραδοχή απλοποίησης είναι η γραμμικότητα: οι πραγματικές καμπύλες heat-rate των CCGT δεν είναι συνήθως γραμμικές — το μοντέλο αντιμετωπίζει τη σχέση ως ευθεία γραμμή ανάμεσα στα δύο γνωστά άκρα, ελλείψει δημόσια διαθέσιμων, ανά-μονάδα καμπυλών heat-rate. Για μονάδα χωρίς δημοσιευμένα τεχνικά χαρακτηριστικά, χρησιμοποιείται γενικό προφίλ αντί για εξειδικευμένες τιμές.</li>
                <li><strong class="text-slate-200">Απόδοση:</strong> δεν είναι ονομαστική τιμή αλλά η ενεργός απόδοση της ημέρας = MWh ÷ ενέργεια αερίου που χρησιμοποιήθηκε. Προκύπτει από το ωριαίο μοντέλο παραπάνω, γι' αυτό εξαρτάται από το πόσο φορτισμένες δούλεψαν οι μονάδες.</li>
                <li><strong class="text-slate-200">Τα νούμερα της σελίδας:</strong> παραγωγή αερίου (MWh) είναι το σύνολο SCADA της ημέρας· κατανάλωση αερίου (MWh θερμικά) και εκπομπές CO2 (t) είναι μοντελοποιημένα όπως παραπάνω· απόδοση στόλου (%) είναι τα συνολικά MWh προς τη συνολική ενέργεια αερίου που χρησιμοποιήθηκε.</li>
                <li><strong class="text-slate-200">Πίνακας:</strong> ανά μονάδα: παραγωγή (MWh από SCADA), ενεργός απόδοση, αέριο που χρησιμοποιήθηκε (MWh θερμικά) και εκπομπές CO2 (t).</li>
                <li><strong class="text-slate-200">Ωριαίος χάρτης λειτουργίας:</strong> κάτω από τον πίνακα, μία γραμμή ανά μονάδα και ένα τετράγωνο ανά ώρα της επιλεγμένης ημέρας, με απόχρωση ανάλογη της παραγωγής SCADA της ώρας ως ποσοστού του υποτιθέμενου μέγιστου της μονάδας (το ίδιο μέγιστο που χρησιμοποιεί το μοντέλο παραπάνω· τα νούμερα μπορεί να ξεπερνούν ελαφρά το 100% όταν μια μονάδα λειτούργησε πάνω από αυτό το υποτιθέμενο μέγεθος). Τα γραμμωτά τετράγωνα είναι κάτω από το υποτιθέμενο τεχνικό ελάχιστο, οι λευκές άκρες δείχνουν έναρξη ή παύση και το κόκκινο πλαίσιο μια ώρα που το ISP βάζει τη μονάδα σε generic constraint. Είναι ωμές ώρες SCADA, όχι μοντελοποιημένες τιμές· τα νούμερα μέσα στα τετράγωνα είναι τα MWh της ώρας, η πορτοκαλί γραμμή είναι η συνολική παραγωγή του στόλου ανά ώρα και η τελευταία στήλη το σύνολο ημέρας κάθε γραμμής. Η πρώτη και η τελευταία ώρα της ημέρας δεν δείχνουν έναρξη ή παύση, γιατί εκεί δεν ξέρουμε τη διπλανή ημέρα.</li>
            </ul>

            <h3 data-sec="monthly" class="mt-4 mb-2 text-xs font-bold text-acc-400">Μηνιαία ανάλυση</h3>
            <ul class="list-disc pl-5 space-y-2 mb-2 text-slate-400">
                <li><strong class="text-slate-200">Τι δείχνει:</strong> ένα σημείο ανά ημέρα του επιλεγμένου μήνα, όχι μηνιαίους μέσους όρους. Εμφανίζονται μόνο ημέρες με ολοκληρωμένα μεγέθη (SCADA)· ο τρέχων μήνας γεμίζει μέρα με τη μέρα.</li>
            <li><strong class="text-slate-200">Boxes πάνω από το γράφημα:</strong> ο μήνας έναντι του προηγούμενου χρησιμοποιεί μέσους όρους <em>ανά ημέρα</em> των ημερών που έχουν ημερήσια μεγέθη (η απόδοση στόλου είναι τα συνολικά MWh προς τη συνολική ενέργεια αερίου· το CO2 εμφανίζεται ως εκπομπές). Το «τι κίνησε την κατανάλωση αερίου» χρησιμοποιεί την ίδια μέθοδο λογαριθμικού μέσου με την Ανασκόπηση ημέρας, στους μέσους ανά ημέρα των δύο μηνών. Στον χάρτη διαθεσιμότητας κάθε κελί είναι η ημερήσια παραγωγή μιας μονάδας: σκούρο = εκτός (έως 1 MWh), φωτεινότερο = υψηλότερη παραγωγή σε σχέση με το μέγιστο της ίδιας μονάδας τον μήνα· το πλαίσιο δείχνει επιστροφή μετά από τουλάχιστον 3 ημέρες εκτός· το «N+» σημαίνει εκτός από την αρχή του ιστορικού μας.</li>
                <li><strong class="text-slate-200">Οι δύο γραμμές:</strong> παραγωγή αερίου (GWh, αριστερός άξονας) και απόδοση στόλου (%, δεξιός άξονας), όπως ορίζονται στην Ημερήσια απόδοση.</li>
                <li><strong class="text-slate-200">Η γραμμή κάτω από τον τίτλο του γραφήματος:</strong> οι ακραίες ημέρες του μήνα, με την ημερομηνία τους: υψηλότερη και χαμηλότερη παραγωγή αερίου, χαμηλότερη και υψηλότερη απόδοση στόλου. Αλλάζουν όσο προστίθενται ημέρες στον τρέχοντα μήνα.</li>
                <li><strong class="text-slate-200">Ημέρες χωρίς τιμή:</strong> ημέρα με μηδενική παραγωγή ή απόδοση (χωρίς έγκυρο υπολογισμό) δεν μετρά στις χαμηλότερες τιμές.</li>
        </ul>

            <h3 data-sec="surplus" class="mt-4 mb-2 text-xs font-bold text-acc-400">Περιορισμοί συστήματος &amp; πλεόνασμα</h3>
            <ul class="list-disc pl-5 space-y-2 mb-2 text-slate-400">
                <li><strong class="text-slate-200">Λειτουργία Out-of-Merit:</strong> Λόγω υψηλής διείσδυσης ΑΠΕ, ο ΑΔΜΗΕ διατηρεί συχνά μονάδες συγχρονισμένες μέσω Generic Constraints για ευστάθεια συστήματος. Το dashboard παίρνει τις μονάδες αερίου και τις ώρες αυτών των constraints από τον προγραμματισμό ISP2 (το φύλλο GenericConstraints) και μετρά την πραγματική παραγωγή SCADA της μονάδας μέσα σε αυτές τις ώρες ως constraint-driven παραγωγή (τα παράθυρα μετρούν σε ολόκληρες ώρες: αρχή ή τέλος σε μισή ώρα στρογγυλοποιείται προς τα κάτω στην ώρα) — όχι ως market-driven arbitrage. Δεν συγκρίνονται τιμές: μια μονάδα μπορεί να λειτουργεί κάτω από το κόστος της και για άλλους λόγους (τεχνικό ελάχιστο, block orders, εξισορρόπηση), και αυτή η προβολή δεν μετρά εκείνες τις ώρες. Στην πράξη, αυτός είναι ο μόνος διαθέσιμος τρόπος προσέγγισης του residual surplus που απομένει από τον προγραμματισμό (ISP), αν και πρόκειται για ατελές proxy, καθώς ο προγραμματισμός δεν είναι μέτρηση και το πραγματικό μέγεθος αυτού του πλεονάσματος δεν μπορεί να επιβεβαιωθεί ανεξάρτητα από δημόσια δεδομένα την ίδια ημέρα. Ο ΑΔΜΗΕ δημοσιεύει τις εντολές περιορισμού των σταθμών ΑΠΕ του συστήματος μεταφοράς μόνο μήνες αργότερα· είναι ο μόνος ανεξάρτητος έλεγχος, αλλά αφορούν διαφορετικό μέγεθος από το πλεόνασμα.</li>
                <li><strong class="text-slate-200">Ποιες μονάδες μετράνε:</strong> παρακολουθούνται μόνο μονάδες φυσικού αερίου· λιγνιτικές και μεγάλα υδροηλεκτρικά που εμφανίζονται στο ίδιο αρχείο ISP φιλτράρονται έξω, όπως και η μονάδα συμπαραγωγής με κλειδωμένη 24/7 παραγωγή.</li>
            <li><strong class="text-slate-200">Επίδραση ανά μονάδα:</strong> χρησιμοποιούνται μόνο ώρες με παραγωγή. «Μέσα» είναι οι ώρες του περιορισμού και «έξω» οι υπόλοιπες ώρες των ίδιων ημερών. Το επιπλέον αέριο είναι το αέριο που χρησιμοποιήθηκε μέσα στον περιορισμό μείον όσο θα χρειαζόταν η ίδια ενέργεια (MWh) στην απόδοση που έχει η μονάδα έξω από αυτόν· εκφράζεται ως θερμική ενέργεια (MWh θερμικά). Η απόδοση είναι μοντελοποιημένη (όπως στην Ημερήσια απόδοση), άρα το μέγεθος της επίδρασης εξαρτάται από την παραδοχή μερικού φορτίου (k = 0,30, βλ. Περιορισμοί)· αρνητική μεταβολή σε μονάδες σημαίνει ότι ο περιορισμός μείωσε την απόδοση.</li>
                <li><strong class="text-slate-200">Pending μέρες vs μηδενικές μέρες:</strong> μια μέρα εξαιρείται από το γράφημα μόνο όταν δεν υπάρχει ακόμα SCADA γι' αυτήν. Μέρα με SCADA αλλά μηδενικά καταγεγραμμένα constraints, ή με πολύ χαμηλό residual surplus, παραμένει στο γράφημα και δείχνεται ως μηδέν — δεν αντιμετωπίζεται όπως μια pending μέρα.</li>
                <li><strong class="text-slate-200">Residual surplus (ISP):</strong> η ημερήσια τιμή της γραμμής «Energy Surplus» του αρχείου ISP2 του ΑΔΜΗΕ, σε MWh. Δεν την υπολογίζει η σελίδα· ο ΑΔΜΗΕ τη γράφει αρνητική και η σελίδα τη δείχνει θετική.</li>
                <li><strong class="text-slate-200">Μηνιαία σύνολα:</strong> το άθροισμα των ημερών που φαίνονται στο γράφημα (ημέρες με SCADA).</li>
                <li><strong class="text-slate-200">Δύο διαφορετικά μεγέθη:</strong> το πλεόνασμα είναι μέγεθος του προγράμματος, ενώ η constraint-driven παραγωγή είναι πραγματική παραγωγή. Συγκρίνονται ως ενδείξεις, όχι ως ισοζύγιο.</li>
        </ul>
            <h3 data-sec="review" class="mt-4 mb-2 text-xs font-bold text-acc-400">Ανασκόπηση ημέρας</h3><ul class="list-disc pl-5 space-y-2 mb-2 text-slate-400"><li><strong class="text-slate-200">Τι δείχνει:</strong> τι άλλαξε στον στόλο αερίου την επιλεγμένη ημέρα. Ακολουθεί την επιλογή ημερομηνίας και υπολογίζεται από τα μεγέθη της ημέρας και από δικά μας παράγωγα στοιχεία (<code>data/review.json</code>), που η σελίδα φορτώνει στην εκκίνηση, μαζί με τα άλλα αρχεία δεδομένων.</li><li><strong class="text-slate-200">Σύγκριση:</strong> η «προηγούμενη ημέρα» είναι η ημέρα του ημερολογίου πριν και χρειάζεται τα μεγέθη της· ο «μέσος όρος 7 ημερών» είναι ο μέσος, ημέρα με ημέρα, έως 7 προηγούμενων ημερών που έχουν ημερήσια μεγέθη (τουλάχιστον 3).</li><li><strong class="text-slate-200">Τι κίνησε την κατανάλωση αερίου:</strong> η μεταβολή της κατανάλωσης αερίου του στόλου (θερμική ενέργεια) χωρίζεται με τη μέθοδο του λογαριθμικού μέσου (LMDI), που είναι ακριβής και δεν εξαρτάται από τη σειρά των παραγόντων. Ο όγκος είναι η επίδραση της μεταβολής των συνολικών MWh· η απόδοση / μείγμα είναι η επίδραση της μεταβολής του αερίου ανά παραγόμενη MWh, δηλαδή ποιες μονάδες δούλεψαν και πόσο φορτισμένες. Τα δύο αθροίζουν στο σύνολο χωρίς υπόλοιπο (σε ακέραιες MWh θερμικά).</li><li><strong class="text-slate-200">Μονάδες:</strong> κάθε μονάδα που δούλεψε εκείνη την ημέρα ή στη σύγκριση, ταξινομημένη κατά τη μεταβολή της χρήσης αερίου της (οι μεταβολές αθροίζουν στη μεταβολή της κατανάλωσης του στόλου). Η απόδοση είναι μοντελοποιημένη, όπως στην Ημερήσια απόδοση, και συγκρίνεται με τη διάμεσο των προηγούμενων 30 ημερών της μονάδας με παραγωγή (τουλάχιστον 5).</li><li><strong class="text-slate-200">Εκτός και επιστροφές:</strong> μια μονάδα είναι εκτός όταν παράγει έως 1 MWh την ημέρα και επιστρέφει όταν παράγει πάνω από 1 MWh μετά από τουλάχιστον 3 ημέρες εκτός· το «N+» σημαίνει ότι η σειρά αρχίζει από την αρχή του ιστορικού μας (<span data-first-day>1 Ιουν 2026</span>), άρα το πραγματικό διάστημα είναι μεγαλύτερο. Κενό στις ημερομηνίες σπάει τη σειρά.</li><li><strong class="text-slate-200">Generic constraints:</strong> η μονάδα, το παράθυρο του περιορισμού της στο αρχείο ISP2 του ΑΔΜΗΕ (ώρες ρολογιού) και τα MWh που παρήγαγε σε αυτές τις ώρες (ωριαίο SCADA).</li><li><strong class="text-slate-200">Όρια:</strong> η χρήση αερίου είναι μοντελοποιημένη, όπως στην Ημερήσια απόδοση· οι επιδράσεις είναι ενδείξεις, όχι λογιστική.</li></ul>
            <h3 data-sec="fleet" class="mt-4 mb-2 text-xs font-bold text-acc-400">Στόλος</h3><ul class="list-disc pl-5 space-y-2 mb-2 text-slate-400"><li><strong class="text-slate-200">Τι δείχνει:</strong> μία κάρτα ανά μονάδα αερίου: τα όρια και οι σταθερές που χρησιμοποιεί το μοντέλο και τι δείχνει απέναντί τους το ωριαίο SCADA. Δεν εξαρτάται από την επιλογή ημερομηνίας. Τα μεγέθη προέρχονται από δικό μας παράγωγο αρχείο, το <code>data/fleet.json</code>, που το γράφει η καθημερινή ενημέρωση από τα ωριαία αρχεία SCADA· η σελίδα το φορτώνει όταν ανοίξει για πρώτη φορά το tab.</li><li><strong class="text-slate-200">Τρία είδη μεγεθών:</strong> πράσινη τελεία = δηλωμένο (η εγκατεστημένη ισχύς της μονάδας στο ENTSO-E, που χρησιμοποιείται ως μέγιστο φορτίο)· μωβ τελεία = υπόθεση του μοντέλου (ελάχιστο φορτίο, απόδοση και CO₂ στα δύο φορτία)· κίτρινη τελεία = παρατηρημένο στο ωριαίο SCADA (μέγιστο που φάνηκε, ώρες πάνω από το μέγιστο, ποσοστό των ωρών λειτουργίας κάτω από το ελάχιστο, εκκινήσεις, ώρες λειτουργίας).</li><li><strong class="text-slate-200">Πάνω από το μέγιστο, κάτω από το ελάχιστο:</strong> το μοντέλο δεν ξεπερνά το δηλωμένο μέγιστο: μια ώρα πάνω από αυτό παίρνει την απόδοση του μεγίστου, μια ώρα κάτω από το ελάχιστο την απόδοση του ελαχίστου, και οι MWh μετριούνται ολόκληρες. Κάποιες μονάδες λειτουργούν πράγματι πάνω από τη δηλωμένη ισχύ για μερικές ώρες· η κάρτα δείχνει πόσες.</li><li><strong class="text-slate-200">Παρατηρημένα μεγέθη:</strong> μονάδα ενεργή σε μια ώρα = πάνω από 1 MW· το γράφημα μετρά τις ώρες λειτουργίας ανά βήμα 5 % του μέγιστου φορτίου (μπλε ανάμεσα στα δύο όρια, κίτρινο κάτω από το ελάχιστο, κόκκινο πάνω από το μέγιστο)· εκκίνηση = ώρα εκτός που ακολουθείται από ώρα εντός (και πέρα από τα μεσάνυχτα). Η περίοδος πηγαίνει από την πρώτη ημέρα με ωριαία δεδομένα έως την τελευταία, όπως γράφει η σημείωση κάτω από τον τίτλο. Οι ώρες κάτω από το ελάχιστο περιλαμβάνουν τις ώρες ανόδου και καθόδου, άρα το ποσοστό δεν μετρά πόσο λάθος είναι το ελάχιστο.</li><li><strong class="text-slate-200">Ελάχιστο φορτίο:</strong> δεν δηλώνεται πουθενά· είναι υπόθεση του μοντέλου (τέσσερις τιμές πάρθηκαν από τα δεδομένα, D31).</li><li><strong class="text-slate-200">Πίνακας κλάσεων:</strong> η απόδοση του πίνακα κλάσεων έχει συνταχθεί χειροκίνητα από δημόσιες πηγές και είναι ανεξάρτητη από το μοντέλο· εμφανίζεται δίπλα στη μέγιστη απόδοση του μοντέλου, ώστε μια διαφορά τους να φαίνεται.</li><li><strong class="text-slate-200">Έτος, τεχνολογία και περιοχή:</strong> εμφανίζονται μόνο όταν συμφωνούν δύο πηγές· όπου διαφέρουν, η γραμμή το λέει. Οι πηγές είναι καταγραμμένες στο <code>docs/METHODS.md</code> (repository).</li><li><strong class="text-slate-200">Χαμηλότερο σταθερό φορτίο:</strong> το 5ο εκατοστημόριο των ωρών λειτουργίας, χωρίς τις δύο πρώτες και τις δύο τελευταίες ώρες κάθε λειτουργίας (ανάβασμα και κατέβασμα). Είναι εκτίμηση από το SCADA, όχι δηλωμένη τιμή, και εμφανίζεται δίπλα στο ελάχιστο του μοντέλου χωρίς να το αλλάζει. Όπου μια μονάδα δουλεύει πολύ κάτω από το ελάχιστο του μοντέλου (π.χ. το Αλιβέρι 5), το μοντέλο δίνει σε αυτές τις ώρες την απόδοση του ελαχίστου· η κάρτα κάνει τη διαφορά ορατή.</li><li><strong class="text-slate-200">Συμπαραγωγή (Αλουμίνιο):</strong> η μονάδα παράγει ατμό για το διυλιστήριο αλουμίνας και λειτουργεί για αυτή την ανάγκη, όχι για την αγορά. Το SCADA δείχνει μόνο ό,τι εγχέει στο δίκτυο: περίπου 130 MW όλο τον χρόνο, με δηλωμένα 334 MW. Γι' αυτό η κάρτα δείχνει το τυπικό φορτίο αντί για ελάχιστο, και το αέριο και το CO₂ του μοντέλου για τη μονάδα αφορούν μόνο αυτόν τον ηλεκτρισμό, όχι τον ατμό ούτε την ισχύ που χρησιμοποιείται μέσα στο εργοστάσιο. Μένει στα σύνολα του στόλου, γιατί καίει αέριο και ανήκει στην ίδια κατηγορία του διαχειριστή.</li><li><strong class="text-slate-200">Κινητό:</strong> κάτω από 768 px κάθε κάρτα είναι ακορντεόν: πάτησε το όνομα για να ανοίξει· το γράφημα σχεδιάζεται όταν ανοίξει η κάρτα.</li></ul>

            <h3 data-sec="limits" class="mt-4 mb-2 text-xs font-bold text-acc-400">Περιορισμοί</h3>
            <ul class="list-disc pl-5 space-y-2 mb-4 text-slate-400">
                <li><strong class="text-slate-200">Δεδομένα:</strong> Τα δεδομένα SCADA δημοσιεύονται από τον ΑΔΜΗΕ ως προκαταρκτικά/μη πιστοποιημένα και μπορεί να αναθεωρηθούν. Το ISP είναι πρόγραμμα, όχι μέτρηση πραγματικής παράδοσης.</li>
                <li><strong class="text-slate-200">Φύση:</strong> πρόκειται για ανεξάρτητη ανάλυση ανοιχτών δεδομένων. Δεν αποτελεί επίσημη θέση του ΑΔΜΗΕ ή οποιουδήποτε άλλου οργανισμού.</li>
                <li><strong class="text-slate-200">Υποθέσεις:</strong> το ελάχιστο και το μέγιστο φορτίο, η απόδοση και οι εκπομπές CO2 κάθε μονάδας, καθώς και η κλάση της, είναι υποθέσεις που συγκεντρώθηκαν από δημόσιες πηγές στο διαδίκτυο (π.χ. ENTSO-E, ΑΔΜΗΕ), όχι μετρήσεις. Είναι ευθύνη του αναλυτή και δίνονται με επιφύλαξη.</li>
                <li><strong class="text-slate-200">Απόδοση σε μερικό φορτίο:</strong> η απόδοση πέφτει γραμμικά από το πλήρες φορτίο προς το ελάχιστο. Τα CCGT τύπου F χάνουν το ίδιο ποσοστό της απόδοσής τους ανά μονάδα φορτίου κάτω από το πλήρες όσο και οι H-class (περίπου 30%: στο μισό φορτίο μια μονάδα δίνει περίπου το 85% της απόδοσής της σε πλήρες φορτίο)· οι παλιότερες μονάδες κρατούν τις δικές τους τιμές. Τα ελάχιστα φορτία των Thisvi, Θεσσαλονίκης, Ήρωνα και Μεγαλόπολης 5 ορίστηκαν εκεί όπου συσσωρεύεται το ωριαίο SCADA κάθε μονάδας. Οι πραγματικές καμπύλες των μονάδων δεν είναι γνωστές, και οι μονάδες που δουλεύουν κυρίως κοντά στο ελάχιστο (Thisvi, Ήρων, Θεσσαλονίκη) είναι οι πιο ευαίσθητες σε αυτή την παραδοχή.</li>
            </ul>
        `
    }
};

let methodologyDepth = 'short'; // 'short' | 'detailed'

function renderMethodologyModal() {
    const t = i18n[currentLang];
    if (document.getElementById('modalTitle')) document.getElementById('modalTitle').innerText = t.modalTitle;
    if (document.getElementById('modalBody')) {
        document.getElementById('modalBody').innerHTML = methodologyDepth === 'detailed' ? t.modalBodyDetailed : t.modalBodyShort;
        // Η πρώτη ημέρα του ιστορικού μας από τα δεδομένα (review.json), όχι γραμμένη στο κείμενο (D41)
        if (typeof reviewData !== 'undefined' && reviewData && reviewData.first_day) { const f = fmtDay(reviewData.first_day); document.querySelectorAll('#modalBody [data-first-day]').forEach(e => { e.textContent = f; }); }
    }
    const x = document.getElementById('modalXBtn'); if (x) x.setAttribute('aria-label', t.btnClose);
    const btnShort = document.getElementById('btnMethodologyShort');
    const btnDetailed = document.getElementById('btnMethodologyDetailed');
    if (btnShort && btnDetailed) {
        btnShort.innerText = t.btnShort;
        btnDetailed.innerText = t.btnDetailed;
        const on = 'flex-1 px-3 py-1.5 rounded-md text-xs font-semibold bg-acc-400 text-slate-900 transition';
        const off = 'flex-1 px-3 py-1.5 rounded-md text-xs font-semibold text-slate-400 hover:text-slate-200 transition';
        btnShort.className = methodologyDepth === 'short' ? on : off;
        btnDetailed.className = methodologyDepth === 'detailed' ? on : off;
        btnShort.setAttribute('aria-pressed', methodologyDepth === 'short');
        btnDetailed.setAttribute('aria-pressed', methodologyDepth === 'detailed');
    }
}

// ==========================================================================================
// ΤΟ ΠΑΡΑΘΥΡΟ «ΜΕΘΟΔΟΛΟΓΙΑ» (D23, όπως BESS D28–D30)
// ==========================================================================================
// Ανοίγει στην ενότητα του tab που βλέπεις· κλείνει με το X, με το κουμπί, με Esc και με κλικ έξω· το focus μένει μέσα
// στο παράθυρο και γυρνά στο κουμπί που το άνοιξε· η σελίδα από πίσω δεν κυλάει.
// Οι σύνδεσμοι «Μεθοδολογία →» μέσα στα tabs ανοίγουν την Αναλυτική στην ίδια ενότητα (openMethodologyModal(tab, 'detailed')).
// D62: στοιχεία κατασκευής για τις κάρτες του tab «Στόλος»: μόνο όσα επιβεβαιώνουν δύο πηγές (οι πηγές στο docs/METHODS.md, §«Fleet»)· όπου οι πηγές διαφέρουν, το κείμενο το λέει
const FLEET_FACTS = {
    'AG_NIKOLAOS2': { tech: 'CCGT', place: { en: 'Viotia', el: 'Βοιωτία' }, year: '2021' },
    'KOMOTINI_POWER': { tech: 'CCGT', place: { en: 'Rodopi', el: 'Ροδόπη' }, year: { en: 'trial operation from 12/2024', el: 'δοκιμαστική λειτουργία από 12/2024' } },
    'PROTERGIA_CC': { tech: 'CCGT', place: { en: 'Viotia', el: 'Βοιωτία' }, year: '2011' },
    'KORINTHOS_POWER': { tech: 'CCGT', place: { en: 'Korinthia', el: 'Κορινθία' }, year: '2012' },
    'ELPEDISON_THISVI': { tech: 'CCGT', place: { en: 'Viotia', el: 'Βοιωτία' }, year: '2010' },
    'ELPEDISON_THESS': { tech: 'CCGT', place: { en: 'Thessaloniki', el: 'Θεσσαλονίκη' }, year: { en: '2005 (other sources: 2006)', el: '2005 (άλλες πηγές: 2006)' } },
    'ΘΗΣ ΗΡΩΝ': { tech: 'CCGT (Heron II)', place: { en: 'Viotia', el: 'Βοιωτία' }, year: '2010' },
    'ΑΛΙΒΕΡΙ 5': { tech: 'CCGT', place: { en: 'Evia', el: 'Εύβοια' }, year: '2013' },
    'ΛΑΥΡΙΟ 5': { tech: 'CCGT', place: { en: 'Attica', el: 'Αττική' }, year: '2006' },
    'ΜΕΓΑΛΟΠΟΛΗ 5': { tech: 'CCGT', place: { en: 'Arcadia', el: 'Αρκαδία' }, year: '2015' },
    'ΚΟΜΟΤΗΝΗ': { tech: 'CCGT', place: { en: 'Rodopi', el: 'Ροδόπη' }, year: '2002' },
    'ΑΛΟΥΜΙΝΙΟ': { tech: { en: 'CHP (co-generation)', el: 'Συμπαραγωγή' }, place: { en: 'Viotia', el: 'Βοιωτία' }, year: '2008', chp: true },
    'ΛΑΥΡΙΟ 4': { tech: 'CCGT', place: { en: 'Attica', el: 'Αττική' }, year: { en: '1997–99, sources differ', el: '1997–99, οι πηγές διαφέρουν' } }
};

const METHOD_SEC = { overview: 'overview', economics: 'economics', ispScada: 'monthly', surplus: 'surplus', review: 'review', fleet: 'fleet' };
let methodologyOpener = null, methodOpenSec = null, methodOpenScroll = 0;

// Θέση μιας ενότητας μέσα στο scroll του παραθύρου (offsetTop: δεν επηρεάζεται από το scale-95 την ώρα του fade-in)
const methodSecTop = (el) => el.offsetTop;
function currentMethodSec() {
    const body = document.getElementById('modalBody');
    if (!body) return null;
    let cur = null;
    body.querySelectorAll('[data-sec]').forEach(el => { if (methodSecTop(el) - 12 <= body.scrollTop) cur = el.dataset.sec; });
    return cur;
}
function scrollMethodologyTo(sec) {
    const body = document.getElementById('modalBody');
    const el = body && body.querySelector('[data-sec="' + sec + '"]');
    if (el) body.scrollTop = Math.max(0, methodSecTop(el) - 8);
}

// Σύντομη ↔ Αναλυτική: μένεις στην ίδια ενότητα
function setMethodologyDepth(depth, fromOpen) {
    const body0 = document.getElementById('modalBody');
    const untouched = body0 && methodOpenSec && Math.abs(body0.scrollTop - methodOpenScroll) < 2;
    const keep = fromOpen ? null : (untouched ? methodOpenSec : currentMethodSec());
    methodologyDepth = depth === 'detailed' ? 'detailed' : 'short';
    renderMethodologyModal();
    const body = document.getElementById('modalBody');
    if (!body) return;
    body.scrollTop = 0;
    if (keep && keep !== 'all') scrollMethodologyTo(keep);
}

function openMethodologyModal(tab, view) {
    const modal = document.getElementById('methodologyModal');
    if (!modal || !modal.classList.contains('hidden')) return;
    const sec = (tab && METHOD_SEC[tab]) || null;
    methodologyOpener = document.activeElement;
    setMethodologyDepth(view || 'short', true);
    document.body.style.overflow = 'hidden';            // κλειδώνει το scroll της σελίδας πίσω από το παράθυρο
    modal.classList.remove('hidden');
    document.getElementById('modalBody').scrollTop = 0; // μετά το άνοιγμα: σε κρυφό στοιχείο (display:none) η θέση δεν αλλάζει και θα έμενε η προηγούμενη
    setTimeout(() => {
        modal.classList.remove('opacity-0');
        document.getElementById('modalContent').classList.remove('scale-95');
    }, 10);
    document.getElementById('modalXBtn').focus();
    methodOpenSec = null;
    if (sec) { scrollMethodologyTo(sec); methodOpenSec = sec; methodOpenScroll = document.getElementById('modalBody').scrollTop; }
}

function closeMethodologyModal() {
    const modal = document.getElementById('methodologyModal');
    if (!modal || modal.classList.contains('hidden')) return;
    modal.classList.add('opacity-0');
    document.getElementById('modalContent').classList.add('scale-95');
    document.body.style.overflow = '';
    setTimeout(() => {
        modal.classList.add('hidden');
        if (methodologyOpener && methodologyOpener.focus) methodologyOpener.focus();
        methodologyOpener = null;
    }, 300);
}

document.addEventListener('keydown', (e) => {
    const m = document.getElementById('methodologyModal');
    if (!m || m.classList.contains('hidden')) return;
    if (e.key === 'Escape') { closeMethodologyModal(); return; }
    if (e.key === 'Tab') {                              // το focus κυκλώνει ανάμεσα στα κουμπιά του παραθύρου
        const f = ['modalXBtn', 'btnMethodologyShort', 'btnMethodologyDetailed', 'btnClose'].map(id => document.getElementById(id)).filter(Boolean);
        const i = f.indexOf(document.activeElement);
        const next = e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i === f.length - 1 ? 0 : i + 1);
        e.preventDefault(); f[next].focus();
    }
});

function setLang(lang) {
    if (lang !== 'el' && lang !== 'en') return;
    currentLang = lang;
    try { localStorage.setItem('kp_lang', lang); } catch (e) { /* ιδιωτική περιήγηση */ }
    const t = i18n[lang];

    // Οθόνη φόρτωσης: τα βήματα 2…7 παίρνουν τα ονόματα των tabs, με τη σειρά τους
    const L = t.load;
    const stepText = { 1: L.s1, 2: t.tabOverview, 3: t.tabEconomics, 4: t.tabIspScada, 5: t.tabSurplus, 6: t.tabReview, 7: t.tabFleet };
    const loadIds = { loadTitle: L.title, loadGroup1: L.g1, loadGroup2: L.g2, loadReady: L.ready };
    Object.entries(loadIds).forEach(([id, txt]) => { const el = document.getElementById(id); if (el) el.textContent = txt; });
    document.querySelectorAll('.load-row').forEach(r => { const lb = r.querySelector('[data-load-label]'); if (lb) lb.textContent = stepText[r.dataset.step] || ''; });
    
    document.getElementById('pageTitle').innerText = t.title;
    document.getElementById('mainTitle').innerText = t.title;
    document.getElementById('lastUpdateLabel').innerText = t.lastUpdateMobile || t.lastUpdate;
    document.getElementById('nextUpdateLabel').innerText = t.nextUpdateMobile || t.nextUpdate;
    document.getElementById('lastUpdateLabelDesktop').innerText = t.lastUpdate;
    document.getElementById('nextUpdateLabelDesktop').innerText = t.nextUpdate;
    
    if(document.getElementById('btnMethodologyText')) document.getElementById('btnMethodologyText').innerText = t.btnMethodology;
    const bms = document.getElementById('btnMethodologyTextShort'); if (bms) bms.innerText = t.btnMethodologyShort;
    document.querySelectorAll('.meth-link').forEach(el => { el.textContent = t.methodLink; });
    // Όλα τα κείμενα των tabs (ετικέτες, τίτλοι, υπότιτλοι, υπομνήματα, κεφαλίδες πίνακα) από το i18n (D25)
    document.querySelectorAll('[data-i18n]').forEach(el => { const v = t[el.dataset.i18n]; if (v !== undefined) el.textContent = v; });
    const toTopBtn = document.getElementById('toTopBtn'); if (toTopBtn) { toTopBtn.setAttribute('aria-label', t.toTop); toTopBtn.title = t.toTop; }
    renderMethodologyModal();
    if(document.getElementById('btnClose')) document.getElementById('btnClose').innerText = t.btnClose;

    document.getElementById('tabBtnOverview').innerText = t.tabOverview;
    document.getElementById('tabBtnEconomics').innerText = t.tabEconomics;
    document.getElementById('tabBtnIspScada').innerText = t.tabIspScada;
    document.getElementById('tabBtnSurplus').innerText = t.tabSurplus;
    document.getElementById('tabBtnReview').innerText = t.tabReview;
    document.getElementById('tabBtnFleet').innerText = t.tabFleet;
    
    // GR | EN: το ενεργό παίρνει το accent με σκούρα γράμματα (hub)
    const LANG_ON = 'flex items-center justify-center px-4 rounded bg-acc-400 text-slate-900 transition';
    const LANG_OFF = 'flex items-center justify-center px-4 rounded text-slate-400 hover:text-white transition';
    document.getElementById('btnGr').className = lang === 'el' ? LANG_ON : LANG_OFF;
    document.getElementById('btnEn').className = lang === 'en' ? LANG_ON : LANG_OFF;

    fitMetaRow();
    if (appReady && typeof updateDashboard === "function") updateDashboard();
}

// Τελευταία / Επόμενη ενημέρωση: τις γράφει το Python στο data/meta.json (hub D06: `fetched` και `next_update`,
// UTC). Η σελίδα μόνο τις δείχνει, σε ώρα Ελλάδος (σωστά και στην αλλαγή ώρας). Αν λείπει το αρχείο: «-».
const ATHENS_FMT = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Athens', day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});
function fmtAthens(iso) {
    const d = new Date(iso);
    if (!iso || isNaN(d)) return '-';
    const p = Object.fromEntries(ATHENS_FMT.formatToParts(d).map(x => [x.type, x.value]));
    return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
}
// Σύντομη μορφή για το κινητό (D22): «26/10 07:07», χωρίς έτος, ώστε Ενημερώθηκε και Επόμενη να χωράνε σε μία γραμμή
function fmtAthensShort(iso) {
    const d = new Date(iso);
    if (!iso || isNaN(d)) return '-';
    const p = Object.fromEntries(ATHENS_FMT.formatToParts(d).map(x => [x.type, x.value]));
    return `${p.day}/${p.month} ${p.hour}:${p.minute}`;
}
// Εφαρμογή του meta.json στην κεφαλίδα (Τελευταία / Επόμενη ενημέρωση). Αν λείπει: «-».
// Στο κινητό οι δύο ώρες μπαίνουν σε μία γραμμή· αν δεν χωράνε (π.χ. ελληνικά στα 320 px) πηγαίνουν η μία κάτω από την άλλη
function fitMetaRow() {
    const row = document.getElementById('metaRow'), sep = document.getElementById('metaSep');
    if (!row) return;
    row.classList.remove('flex-col', 'items-start', 'gap-y-0.5'); row.classList.add('items-center'); if (sep) sep.classList.remove('hidden');
    if (row.scrollWidth > row.clientWidth + 1) {
        row.classList.remove('items-center'); row.classList.add('flex-col', 'items-start', 'gap-y-0.5'); if (sep) sep.classList.add('hidden');
    }
}
window.addEventListener('resize', fitMetaRow);

function applyMeta(meta) {
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.innerText = v; };
    set('lastUpdateVal', meta ? fmtAthens(meta.fetched) : '-');
    set('lastUpdateValShort', meta ? fmtAthensShort(meta.fetched) : '-');
    set('nextUpdateVal', meta ? fmtAthens(meta.next_update) : '-');
    set('nextUpdateValShort', meta ? fmtAthensShort(meta.next_update) : '-');
    fitMetaRow();
}

// Τα δεδομένα του ιστορικού (manifest + μήνες) στη μνήμη + η λίστα ημερομηνιών
function applyData(json) {
    rawData.isp = json.isp_generation || [];
    rawData.scada = json.scada_generation || [];
    rawData.constrained = Array.isArray(json.daily_constrained_mwh) ? json.daily_constrained_mwh : null;
    rawData.efficiency = json.thermal_efficiency || [];
    rawData.days = json.days || [];
    rawData.daily_surplus = json.daily_surplus || [];
    rawData.daily_economics = json.daily_economics || [];
    rawData.dayStatus = (Array.isArray(json.day_status) && json.day_status.length) ? Object.fromEntries(json.day_status.map(r => [r['Ημερομηνία'], r])) : null;
}

// ==========================================================================================
// ΟΘΟΝΗ ΦΟΡΤΩΣΗΣ & ΕΚΚΙΝΗΣΗ (D20, όπως live-greekpower D47 / Flows D03 / BESS D03)
// ==========================================================================================
// Πρώτα η δουλειά, μετά το γέμισμα της μπάρας, μετά το ✓. Χρόνοι ίδιοι με το live.
// Τα βήματα σε εξέλιξη είναι στο accent (μπλε)· ό,τι έχει τελειώσει (μπάρα, ✓, «έτοιμο») είναι πράσινο,
// γιατί το πράσινο σημαίνει «πλήρες» σε όλο το hub (D11).
const REDUCE_MOTION = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
const LOAD_STEP = REDUCE_MOTION ? 120 : 350, LOAD_MIN_READ = REDUCE_MOTION ? 200 : 650, LOAD_READY = REDUCE_MOTION ? 200 : 650;
const pause = (ms) => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());
const loadRow = (i) => document.querySelector(`.load-row[data-step="${i}"]`);
function loadActivate(i) { const r = loadRow(i); if (r) r.classList.remove('opacity-50'); }
function loadSet(i, pct) { const b = loadRow(i) && loadRow(i).querySelector('[data-load-bar]'); if (b) b.style.width = `${pct}%`; }
function loadDone(i) {
    const r = loadRow(i); if (!r) return;
    const b = r.querySelector('[data-load-bar]');
    b.style.width = '100%'; b.classList.remove('bg-acc-500'); b.classList.add('bg-emerald-500');
    r.querySelector('[data-load-ck]').classList.remove('opacity-0');
}
async function loadStep(i, work) {          // βήματα 2…7: δουλειά → γέμισμα → ✓
    loadActivate(i);
    await pause(20);
    // Ένα tab που αποτυγχάνει να ζωγραφιστεί δεν κλειδώνει όλη τη σελίδα πίσω από την οθόνη φόρτωσης:
    // το σφάλμα γράφεται στην κονσόλα και η εκκίνηση συνεχίζει με τα υπόλοιπα.
    try { await work(); } catch (err) { console.error(`Σφάλμα στο βήμα ${i}:`, err); }
    const b = loadRow(i).querySelector('[data-load-bar]');
    b.style.transitionDuration = `${LOAD_STEP}ms`; b.style.transitionTimingFunction = 'linear'; b.style.width = '100%';
    await pause(LOAD_STEP);
    loadDone(i);
}

// Αν τα δεδομένα δεν φορτώσουν: η οθόνη μένει, σταματά το spinner και γράφει μήνυμα (όπως στο live).
function loadFailed(err) {
    console.error('Αποτυχία φόρτωσης δεδομένων:', err);
    const sp = document.getElementById('mainSpinner'); if (sp) sp.classList.add('hidden');
    const el = document.getElementById('loadError');
    if (el) { el.textContent = i18n[currentLang].load.error; el.classList.remove('hidden'); }
}

async function getJSON(path, opts) {
    const r = await fetch(path, opts);
    if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
    return r.json();
}

// K11 (D52): το manifest (λίστα μηνών και ημερών, κατάσταση κάθε ημέρας, πίνακας κλάσεων) φορτώνει πάντα· τα αρχεία των μηνών
// φορτώνουν ΟΣΑ χρειάζονται: στην αρχή οι δύο τελευταίοι, μετά ό,τι επιλέξει ο επισκέπτης. Ό,τι έχει φορτώσει μένει στη μνήμη
// και ενώνεται στα ίδια πεδία του rawData που είχε το παλιό ενιαίο ιστορικό, οπότε ο υπόλοιπος κώδικας δεν αλλάζει.
let histManifest = null;
const monthCache = {};        // «YYYY-MM» -> το περιεχόμενο του αρχείου του μήνα
const monthInflight = {};     // «YYYY-MM» -> Promise που τρέχει (δύο επιλογές μαζί δεν κατεβάζουν δύο φορές το ίδιο αρχείο)
const HIST_KEYS = ['isp_generation', 'scada_generation', 'daily_surplus', 'daily_gas_constraints', 'daily_economics', 'daily_constrained_mwh', 'scada_quality'];

async function loadManifest() {
    const man = await getJSON(MANIFEST_URL, { cache: 'no-cache' });
    if (!man || !Array.isArray(man.months) || man.months.length === 0 || !Array.isArray(man.days)) throw new Error('manifest.json is not valid');
    man.months = [...man.months].sort();
    histManifest = man;
    return man;
}

// Ενώνει όσους μήνες έχουν φορτώσει (χρονολογικά) και ξαναγεμίζει το rawData
function rebuildRawData() {
    const json = { thermal_efficiency: histManifest.thermal_efficiency || [], day_status: histManifest.day_status || [], days: histManifest.days };
    HIST_KEYS.forEach((k) => { json[k] = []; });
    histManifest.months.filter((m) => monthCache[m]).forEach((m) => {
        for (const k of HIST_KEYS) { if (Array.isArray(monthCache[m][k])) json[k].push(...monthCache[m][k]); }
    });
    applyData(json);
}

// Φορτώνει τους μήνες της λίστας που λείπουν· true αν φόρτωσε κάτι. Σφάλμα σε οποιοδήποτε αρχείο = σφάλμα (δεν μένει μισή κατάσταση).
async function ensureMonths(list) {
    const miss = [...new Set(list)].filter((m) => histManifest.months.includes(m) && !monthCache[m]);
    if (!miss.length) return false;
    await Promise.all(miss.map((m) => monthInflight[m] || (monthInflight[m] = getJSON(`data/months/${m}.json`, { cache: 'no-cache' })
        .then((part) => { monthCache[m] = part; })
        .finally(() => { delete monthInflight[m]; }))));
    rebuildRawData();
    return true;
}

// D55: τα ωριαία MW του «Ωριαίου χάρτη λειτουργίας» ζουν σε δικά τους αρχεία ανά μήνα (data/hourly/YYYY-MM.json) και φορτώνουν ΜΟΝΟ όταν
// ανοίγει ο χάρτης· το manifest λέει ποιοι μήνες έχουν αρχείο. null = δεν υπάρχει αρχείο για τον μήνα· σφάλμα δικτύου = εξαίρεση (δεν κρατιέται).
const hourlyCache = {}, hourlyInflight = {};
async function loadHourlyMonth(month) {
    if (!histManifest || !Array.isArray(histManifest.hourly_months) || !histManifest.hourly_months.includes(month)) return null;
    if (hourlyCache[month]) return hourlyCache[month];
    return hourlyInflight[month] || (hourlyInflight[month] = getJSON(`data/hourly/${month}.json`, { cache: 'no-cache' })
        .then((part) => { hourlyCache[month] = part; return part; })
        .finally(() => { delete hourlyInflight[month]; }));
}

// Οι μήνες που χρειάζονται για μια ημέρα (η ανασκόπηση συγκρίνει με τις 30 προηγούμενες ημέρες) και για έναν μήνα (και ο προηγούμενος)
function monthsForDay(day) {
    const set = new Set(), [y, m, d] = day.split('-').map(Number);
    for (let k = 0; k <= 30; k += 5) set.add(new Date(Date.UTC(y, m - 1, d - k)).toISOString().slice(0, 7));
    set.add(new Date(Date.UTC(y, m - 1, d - 30)).toISOString().slice(0, 7));
    return [...set];
}
function monthsForMonth(month) {
    const i = histManifest.months.indexOf(month);
    return i < 0 ? [month] : (i > 0 ? [month, histManifest.months[i - 1]] : [month]);
}

async function boot() {
    // Γλώσσα (kp_lang): κείμενα, κουμπιά GR | EN και ετικέτες της οθόνης φόρτωσης (δεν ζωγραφίζει tabs πριν έρθουν τα δεδομένα)
    try { setLang(currentLang); } catch (e) { console.warn('Αποτυχία εφαρμογής γλώσσας:', e); }
    try {
        // Βήμα 1: πραγματική πρόοδος (3 αρχεία: meta, ιστορικό, ανασκόπηση), με ελάχιστο χρόνο ανάγνωσης· cache: 'no-cache' (ETag): πλήρης λήψη μόνο όταν αλλάζει το αρχείο (D41)
        loadActivate(1);
        const t0 = Date.now();
        const files = [
            getJSON('data/meta.json', { cache: 'no-cache' }).catch((e) => { console.warn('meta.json δεν φορτώθηκε:', e); return null; }),   // όχι κρίσιμο
            loadManifest().then(async (man) => { await ensureMonths(man.months.slice(-2)); return man; }),
            getJSON('data/review.json', { cache: 'no-cache' }).catch((e) => { console.warn('review.json δεν φορτώθηκε:', e); return null; })   // μη κρίσιμο: τα boxes δείχνουν μήνυμα
        ];
        let done = 0;
        const [meta, json, review] = await Promise.all(files.map((p) => p.then((v) => { loadSet(1, Math.round(++done / files.length * 100)); return v; })));
        if (!json || rawData.isp.length === 0) throw new Error('the history is empty');
        applyMeta(meta);
        reviewData = (review && review.days) ? review : null; reviewState = reviewData ? 'ready' : 'error';
        await pause(Math.max(0, LOAD_MIN_READ - (Date.now() - t0)));
        loadDone(1);
        await pause(LOAD_STEP);

        // Βήματα 2…7: ένα ανά tab, με τη σειρά των tabs
        if (typeof applyDataColors === 'function') applyDataColors();
        initExtraSelectors();
        await ensureForSelection(false);      // K11 (D52): ΟΙ μήνες της προεπιλεγμένης ημέρας και του μήνα (συνήθως ήδη φορτωμένοι)
        paintTabs();
        await loadStep(2, async () => { updateOverviewTab(); });
        await loadStep(3, async () => { updateEconomicsTab(); });
        await loadStep(4, async () => { updateMonthlyTab(); });
        await loadStep(5, async () => { updateSurplusTab(); });
        await loadStep(6, async () => { updateReviewTab(); });
        await loadStep(7, async () => { await loadFleetData(); });      // D62: το data/fleet.json (4 KB) φορτώνεται εδώ, ώστε το tab να ανοίγει αμέσως
        appReady = true;

        document.getElementById('mainSpinner').classList.add('hidden');
        document.getElementById('loadRowFinal').classList.remove('opacity-0', 'translate-y-2');
        await pause(LOAD_READY);
        const ov = document.getElementById('loading-overlay');
        ov.classList.add('opacity-0');
        setTimeout(() => { ov.style.display = 'none'; }, 500);
    } catch (err) { loadFailed(err); }
}

document.addEventListener('DOMContentLoaded', boot);
