# Home Energy Dashboard (for Octopus Energy)

A clean, private UK smart meter dashboard for **Octopus Energy** customers that turns raw half-hourly Electricity and Gas readings into plain-English costs, an Energy Rings score, UK Ofgem benchmarks, and automated cost-saving insights.

> **Disclaimer:** Independent, unofficial open-source project built against Octopus Energy's public REST API. Not affiliated with, endorsed by, or sponsored by Octopus Energy Group Ltd.

---

## Screenshots

*Screenshots show Dark Mode using anonymized demo data (**Alex and Sam**). Light Mode is also available via the theme toggle in the top bar.*

![Dashboard Overview (Dark Mode)](docs/screenshots/overview-dark.png)

<details>
<summary><strong>View more screenshots (Electricity, Gas, Trends, UK Benchmark &amp; Insights)</strong></summary>

### Electricity &amp; 24-Hour Tariff Schedule
![Electricity &amp; 24-Hour Tariff Schedule (Dark Mode)](docs/screenshots/electricity-dark.png)

### Gas Tariff Plan &amp; 30-Day Usage Patterns
![Gas Tariff Plan &amp; 30-Day Usage Patterns (Dark Mode)](docs/screenshots/gas-dark.png)

### Trends (4-KPI Strip, Fuel Filters, Inline Day Inspector &amp; Direct Debit Curve)
![Trends (Dark Mode)](docs/screenshots/trends-dark.png)

### UK Benchmark (Seasonally Adjusted Ofgem Comparison)
![UK Benchmark (Dark Mode)](docs/screenshots/benchmark-dark.png)

### Automated Insights &amp; Recommendations
![Automated Insights &amp; Recommendations (Dark Mode)](docs/screenshots/insights-dark.png)

</details>

---

## Features

- **Overview (Energy Rings):** Home Energy Score (0–100) derived from your real 7-day smart meter readings, off-peak savings in everyday equivalents, 7-day energy rhythm curve, week-over-week comparison, live UK National Grid carbon intensity & renewables %, and a Light/Dark theme toggle.
- **Electricity & Gas Tabs:** Side-by-side Week / Month / Year meter summaries, matching 24-hour tariff & flat-rate plan panels with appliance/heating cost guides (Intelligent Go, Octopus Go, Cosy, and Octopus Gas), and fuel-scoped **30-day** time-of-day usage patterns.
- **Trends Tab:** Trend-first 4-KPI summary strip, stacked Electricity vs. Gas history (Week / Month / Year, £ / kWh) with a dashed average baseline and clickable fuel filter pills, an inline 48-slot half-hourly Day Inspector, a 24-hour proportional rhythm strip, and a cumulative Monthly Direct Debit pace curve.
- **UK Benchmark Tab:** Seasonally adjusted comparison against official UK Ofgem Typical Domestic Consumption Values (Small / Medium / Large home + optional EV adjustment).
- **Insights Tab:** 100% local, deterministic Python analysis engine flagging overnight gas drift, off-peak cutoff spillover, summer baseline usage, and always-on standby draw (Watts).

## Tech Stack

- **Frontend:** Next.js (App Router, static export), React, TypeScript, Tailwind CSS
- **Backend (runtime):** Zero-dependency Python 3 `http.server` (`server.py` — no Node.js or pip packages required at runtime)
- **Data Sources:** Octopus Energy REST API (smart meter consumption & account discovery) and the public UK National Grid Carbon Intensity API (live UK grid carbon & renewables mix)

## Quick Start

### 1. Build the static frontend
```bash
npm install
npm run build
```

### 2. Configure your Octopus API credentials (kept private)
Copy `.env.example` to `.env.local` (or keep it outside the repo in `../data/.env.local`):
```env
OCTOPUS_API_KEY=sk_live_your_api_key_here
OCTOPUS_ACCOUNT_NUMBER=A-XXXXXXXX
OCTOPUS_HOUSEHOLD_NAMES=Alex and Sam
```
*(Never commit `.env.local` to Git — it is ignored by `.gitignore`.)*

### 3. Run the Python server
```bash
python3 server.py --port 8767
# Or point to an external private env file:
python3 server.py --port 8767 --env-file ../data/.env.local
```

Open **`http://localhost:8767/MyEnergyDashboard`** in your browser. Without `.env.local`, the dashboard runs cleanly in **Demo mode** with sample UK household data.

## macOS Auto-Start (LaunchAgent)
Double-click `Enable Auto-Start.command` to run the dashboard automatically in the background on login, and `Disable Auto-Start.command` to stop and remove it.

## Testing &amp; Accessibility (WCAG 2.2 AA)
Run the zero-dependency Python test suite (covers `server.py` math/insights, live HTTP routes, and WCAG 2.2 AA color contrast &amp; ARIA/landmark checks) plus ESLint:
```bash
python3 -m unittest discover -s tests -v
npm run lint
```

## License
MIT — see [LICENSE](LICENSE).
