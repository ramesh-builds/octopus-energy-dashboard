# My Octopus — Home Energy Dashboard

A clean, household-friendly UK smart meter dashboard for **Octopus Energy** (Intelligent Go, Octopus Go, Cosy, and standard tariffs), powered by a Next.js static frontend and a zero-dependency Python 3 `http.server` backend.

## Features

- **Overview (Energy Rings):** Home Energy Score (0–100) derived from your real 7-day smart meter readings, off-peak savings in everyday equivalents, 7-day energy rhythm curve, week-over-week comparison, live UK National Grid carbon intensity & renewables %, and a Light/Dark theme toggle.
- **Electricity & Gas Tabs:** Separate meter summaries across Week / Month / Year, 24-hour tariff rate schedule & appliance savings estimator, and 7-day time-of-day usage patterns.
- **Trends Tab:** Half-hourly (48-slot) spike inspector, 7-day / 4-week / 12-month stacked cost & kWh history, and optional monthly Direct Debit pace tracker.
- **UK Benchmark Tab:** Seasonally adjusted comparison against official UK Ofgem Typical Domestic Consumption Values (Small / Medium / Large home + optional EV adjustment).
- **Insights Tab:** 100% local, deterministic Python analysis engine flagging overnight gas drift, off-peak cutoff spillover, summer baseline usage, and always-on standby draw (Watts).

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
