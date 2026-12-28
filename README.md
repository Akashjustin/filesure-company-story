# FileSure — A Company’s Story

An editorial, audit-ready web app that turns raw Indian company MCA-style filings (`filings.json`) into a plain-English company story a business owner, CA, or lawyer understands in **60 seconds**.

Built as a zero-dependency, static, mobile-first application — ready to deploy directly to **GitHub Pages, Vercel, or Netlify** and even works when opened locally via `file://`.

---

## What It Does

1. **60-Second Executive Story** — Plain-English narrative, headline scale-up metric, key KPIs (Latest Revenue, Net Profit & Margin, CAGR & Multiple, Charge/Loan Status), active board members, shareholder snapshot, and transparent **Data Health Score (0–100)**.
2. **Interactive Revenue & Profit Charts (Custom Zero-Dependency SVG)** — Unified currency scale switcher (`Auto / ₹ Cr / ₹ L / ₹ Full`), diverging profit/loss bars with overlaid net margin %, explicit hatched gaps for missing years, hover/tap/keyboard tooltips, and a **one-click reversible toggle** for suspected unit errors (`Flagged fix ON` ↔ `Strict as-filed`).
3. **Year-by-Year Story Timeline** — Combines financial statements, incorporation, equity raises, same-day director transitions (`Arvind Rao → Farah Khan`), loan events, anomalies, and missing-year placeholders with category filters (`All`, `Financials`, `People & Equity`, `Loans`, `Flagged Only`).
4. **Data Audit & How Every Problem Was Handled** — Groups issues into *Critical (Verify)*, *Normalized Automatically*, and *Completeness & Notes*, showing **Raw vs Used** previews and concrete **CA checks** (AOC-4, MGT-7, CHG-4, PAS-3).
5. **Filing Completeness Matrix & Audit Ledger** — Financial-year coverage heatmap for Accounts vs Annual Returns, plus a searchable, paginated ledger that lets users inspect both canonical rows and removed/superseded copies.
6. **Built-in Edge-Case Tester (`Load / Test JSON`)** — Paste custom JSON, upload a `.json` file, or test one-click presets: Official sample, Empty filings, Broken JSON syntax, Dirty/Wrong + XSS test, and a **25-year / 480+ filing stress test**.
7. **Export & Print** — Export normalized JSON + findings or print a clean PDF brief via `@media print`.

---

## Hidden Problems Found in `Tarangini Packaging Private Limited` & How They Were Handled

| # | Problem Discovered | Severity | Filing ID(s) | How We Handled It |
|---|---|---|---|---|
| 1 | **Missing financial year (`FY 2020-21`)** — No Accounts and no Annual Return between `2019-20` and `2021-22`. | Critical | — | Left an explicit hatched **"No filing"** gap in charts, broke the margin % line cleanly across the gap, and inserted a missing-year card in the timeline. Never interpolated. |
| 2 | **Loan repaid BEFORE registration** — `₹1.20 Cr` Sample Bank loan marked repaid on `2019-06-30`, **204 days before** it was registered on `2020-01-20`. ID `S1190` also sits numerically between `S1171` (Dec 2022) and `S1204` (Oct 2023). | Critical | `S1102`, `S1190` | Never guessed or rewrote the year. Marked charge status as **Verify** (neither Open nor Closed), surfaced the exact `-204 day` gap and filing-ID clue, and recommended checking Form CHG-4 + bank NOC. |
| 3 | **Suspected 100× unit mislabel (`FY 2023-24`)** — Filed as `8.91 lakhs` rev / `0.77 lakhs` profit right between `₹6.38 Cr` (`2022-23`) and `₹11.25 Cr` (`2024-25`). Margin stays rock-steady (`8.5% → 8.6% → 9.1%`), a classic sign of `"lakhs"` mistakenly entered instead of `"crores"`. | Critical | `S1239` | Never silently mutated the source record. Displays the flagged crores interpretation (`₹8.91 Cr*`) with an unmistakable amber dashed bar by default, paired with a **1-click toggle** to switch to strict literal as-filed (`₹8.91 L`). |
| 4 | **Duplicate filing ID with mixed date format** — `S1081` appears twice for `FY 2018-19`: once as `29/10/2019` (`DD/MM/YYYY`) and once as `2019-10-29` (ISO). | Cleaned | `S1081` | Standardized Indian `DD/MM/YYYY` to ISO `YYYY-MM-DD`, kept the canonical ISO copy, removed the duplicate from counts/charts, and preserved it struck-through in the audit ledger. |
| 5 | **Revised Accounts (`FY 2021-22`)** — `S1171` (`Revised`, `2022-12-15`) was filed **49 days after** `S1166` (`2022-10-27`): revenue `+₹10.0 L` (`+2.5%`), profit `−₹1.7 L` (`−5.4%`). | Cleaned | `S1166`, `S1171` | Used latest revised filing (`S1171`) for charts/KPIs; preserved `S1166` in the audit ledger, tooltip, and diff card so CAs can inspect the delta. |
| 6 | **Mixed currency scales** — Accounts switch across `rupees` (`2016-17`), `lakhs` (`2017-18`–`2021-22`, `2023-24`, `2024-25`), and `crores` (`2022-23`). | Info | All Accounts | Converted all figures deterministically to internal `₹ Lakhs` with user-selectable display units (`Auto / ₹ Cr / ₹ L / ₹ Full`) while preserving original unit labels. |
| 7 | **Late Accounts filing (`FY 2019-20`)** — `S1129` filed `2021-01-12` (74 days after Oct 30 baseline). | Info | `S1129` | Annotated neutrally, explicitly noting MCA COVID-19 extensions applied for `FY 2019-20` so readers don’t jump to a non-compliance conclusion. |
| 8 | **Missing Annual Returns & shareholder jump** — Only 3 of 9 FYs have Annual Returns (`2016-17`, `2017-18`, `2022-23`). Shareholders jump `2 → 5` across unfiled interim years. | Info | `S1015`, `S1043`, `S1205` | Visualized in the Filing Completeness Matrix and noted for cap-table / PAS-3 / SH-4 verification. |

---

## System Architecture

```text
filesure-company-story/
├── index.html              # Semantic HTML shell, sticky header, JSON modal, print/export
├── styles.css              # Design tokens, mobile-first layout, accessible focus, @media print
├── data/
│   └── filings.json        # Unmodified official sample dataset
├── src/
│   ├── data-sample.js      # Embedded sample + empty / malformed / XSS / 25-yr stress presets
│   ├── parser.js           # Pure validation, date/unit normalization, dedup, anomaly engine
│   ├── narrative.js        # Generic plain-English story & timeline generator
│   ├── charts.js           # Responsive zero-dependency SVG charts + interactive tooltips
│   ├── ui.js               # Escaped HTML rendering, audit cards, matrix, paginated ledger
│   └── app.js              # State, event delegation, file upload, resize handling, JSON export
├── tests/
│   └── test-runner.html    # 21 browser-based unit, anomaly, edge-case & perf tests
├── vercel.json             # Ready-to-deploy Vercel config
└── .nojekyll               # Ready-to-deploy GitHub Pages marker
```

### Why this architecture?
- **No silent mutations**: Raw values (`revenueRaw`, `filedRaw`, `unitInfo`) are always retained alongside normalized values.
- **Generic engine, zero hardcoding**: `parser.js` and `narrative.js` detect anomalies statistically and structurally on *any* filings JSON with the same schema — nothing is hardcoded to Tarangini.
- **Zero external runtime dependencies**: Custom crisp SVG charts, vanilla JS modules loaded via classic `defer` scripts so it works reliably on HTTPS hosts *and* when double-clicked directly from disk (`file://`) without CORS failures.
- **Safe by default**: Every rendered string passes through `escapeHtml()`. Invalid rows never crash the page.

---

## Edge-Case Handling

| Input Scenario | Behavior |
|---|---|
| **Empty input (`""` / `null`)** | Friendly empty state with buttons to load the official sample, paste/upload JSON, or run the stress test. |
| **Empty `filings: []`** | Clear *"No filings on record"* state displaying the company name without empty broken charts. |
| **Broken JSON syntax** | Catches `JSON.parse` errors cleanly, shows the parser message + syntax hint (trailing commas, unclosed braces). |
| **Wrong schema / non-object root** | Explains expected `{ "company", "filings": [...] }` structure with a copyable example. |
| **Dirty rows / XSS strings** | Skips `null` items, flags impossible calendar dates (`2023-02-31`), holds out unknown units (`bazillions`) and non-numeric metrics, flags conflicting duplicate IDs, and escapes `<script>` / `<img onerror=...>` payloads. |
| **Very long input (25 yrs, 480+ filings)** | Thins x-axis labels automatically, keeps charts horizontally scrollable when dense, caps initial timeline view with *"Show more"*, paginates the ledger at 20 rows/page with debounced search, wraps long company names cleanly, and parses in a few milliseconds. |

---

## AI Steering Notes (How the Work Was Guided & Verified)

1. **Manual first-principles data audit before UI**: Every record in `filings.json` was checked by hand to compute exact rupee/lakh/crore conversions, exact day deltas (`S1102` vs `S1190` = `-204 days`; `S1166` vs `S1171` = `+49 days`), exact revision deltas (`+₹10.0 L` rev, `−₹1.7 L` profit), exact margin consistency on `S1239` (`8.46% → 8.64% → 9.10%`), and exact 8-year CAGR (`61.1×` multiple, `67.1%` CAGR).
2. **Product restraint for CAs & lawyers**: Resisted the temptation to silently "fix" `S1239` (`8.91 lakhs` → `crores`) or guess `S1190`'s year (`2019` → `2023`). Instead, surfaced the ambiguity clearly with reversible user control and concrete MCA form references (`AOC-4`, `CHG-4`, `MGT-7`, `PAS-3`).
3. **Avoided chart lies**: Refused to draw a smooth line over missing `FY 2020-21`; explicitly broke the margin % line and drew a hatched *"No filing"* bar slot.
4. **Honest nuance on timeliness**: Noted `FY 2019-20` pandemic filing extensions when describing `S1129` (`2021-01-12`) instead of falsely calling the company non-compliant.
5. **Automated self-verification**: Wrote a 21-assertion browser test suite (`tests/test-runner.html`) covering every mathematical identity, anomaly detector, empty/malformed/XSS edge case, and performance on a 480+ row dataset.

---

## Deploying Online (Under 60 Seconds)

- **Netlify Drop**: Go to [app.netlify.com/drop](https://app.netlify.com/drop) and drag the `filesure-company-story/` folder onto the page.
- **GitHub Pages**: Push this folder to a GitHub repo → **Settings → Pages → Deploy from branch (`main`, `/ (root)`)**. `.nojekyll` is already included.
- **Vercel**: Run `npx vercel` inside `filesure-company-story/` (or import the GitHub repo in Vercel). `vercel.json` is already included.

---

## Running Locally & Running Tests

- Double-click `index.html` to view the live Company Story (works over `file://` or any local HTTP server).
- Open `tests/test-runner.html` in any browser to run all 21 automated checks.
