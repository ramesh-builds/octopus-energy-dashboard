#!/usr/bin/env python3
"""
Home Energy Dashboard Server (for Octopus Energy)
Pure Python 3 standard-library HTTP server (no Flask/FastAPI/pip required).
Serves the built static frontend from ./out and provides GET /api/energy
with live Octopus Energy API + UK National Grid Carbon Intensity integration.
Default port: 8767 (override with PORT env var).
"""

from __future__ import annotations

import argparse
import base64
import calendar
import datetime
import json
import math
import os
import time
import urllib.error
import urllib.parse
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "out"
OCTOPUS_BASE_URL = "https://api.octopus.energy/v1"
CUSTOM_ENV_FILE: Optional[Path] = None

DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
MONTH_NAMES = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
]

UK_MONTHLY_GAS_WEIGHTS = [
    0.155, 0.135, 0.115, 0.080, 0.048, 0.028,
    0.024, 0.025, 0.045, 0.085, 0.120, 0.140,
]
UK_MONTHLY_ELEC_WEIGHTS = [
    0.098, 0.090, 0.086, 0.079, 0.075, 0.071,
    0.071, 0.073, 0.078, 0.087, 0.093, 0.099,
]

TARIFF_PRESETS: Dict[str, Dict[str, Any]] = {
    "intelligent-go": {
        "id": "intelligent-go",
        "name": "Intelligent Octopus Go",
        "shortName": "Intelligent Go",
        "summary": "6 hours cheap overnight (23:30 – 05:30) at 7.0p/kWh",
        "offPeakRatePence": 7.0,
        "standardRatePence": 24.5,
        "peakRatePence": 24.5,
        "elecStandingPence": 60.2,
        "gasUnitRatePence": 6.1,
        "gasStandingPence": 31.6,
        "windows": [
            {"startMinute": 0, "endMinute": 330, "label": "Off-peak", "kind": "offpeak", "ratePence": 7.0},
            {"startMinute": 330, "endMinute": 1410, "label": "Day rate", "kind": "standard", "ratePence": 24.5},
            {"startMinute": 1410, "endMinute": 1440, "label": "Off-peak", "kind": "offpeak", "ratePence": 7.0},
        ],
    },
    "octopus-go": {
        "id": "octopus-go",
        "name": "Octopus Go",
        "shortName": "Octopus Go",
        "summary": "4 hours cheap overnight (00:30 – 04:30) at 8.5p/kWh",
        "offPeakRatePence": 8.5,
        "standardRatePence": 24.8,
        "peakRatePence": 24.8,
        "elecStandingPence": 60.2,
        "gasUnitRatePence": 6.1,
        "gasStandingPence": 31.6,
        "windows": [
            {"startMinute": 0, "endMinute": 30, "label": "Day rate", "kind": "standard", "ratePence": 24.8},
            {"startMinute": 30, "endMinute": 270, "label": "Off-peak", "kind": "offpeak", "ratePence": 8.5},
            {"startMinute": 270, "endMinute": 1440, "label": "Day rate", "kind": "standard", "ratePence": 24.8},
        ],
    },
    "cosy": {
        "id": "cosy",
        "name": "Cosy Octopus",
        "shortName": "Cosy Octopus",
        "summary": "3 cheap dip windows daily (12.6p/kWh); avoid 16:00 – 19:00 peak (37.8p/kWh)",
        "offPeakRatePence": 12.6,
        "standardRatePence": 25.2,
        "peakRatePence": 37.8,
        "elecStandingPence": 60.2,
        "gasUnitRatePence": 6.1,
        "gasStandingPence": 31.6,
        "windows": [
            {"startMinute": 0, "endMinute": 240, "label": "Day rate", "kind": "standard", "ratePence": 25.2},
            {"startMinute": 240, "endMinute": 420, "label": "Cosy dip", "kind": "offpeak", "ratePence": 12.6},
            {"startMinute": 420, "endMinute": 780, "label": "Day rate", "kind": "standard", "ratePence": 25.2},
            {"startMinute": 780, "endMinute": 960, "label": "Cosy dip", "kind": "offpeak", "ratePence": 12.6},
            {"startMinute": 960, "endMinute": 1140, "label": "Peak", "kind": "peak", "ratePence": 37.8},
            {"startMinute": 1140, "endMinute": 1320, "label": "Day rate", "kind": "standard", "ratePence": 25.2},
            {"startMinute": 1320, "endMinute": 1440, "label": "Cosy dip", "kind": "offpeak", "ratePence": 12.6},
        ],
    },
}

# Lightweight in-memory TTL caches (15 minutes)
_CACHE: Dict[str, Tuple[float, Any]] = {}
CACHE_TTL_SECONDS = 900


def load_dotenv() -> Dict[str, str]:
    """Read .env / .env.local (or explicit --env-file) without overriding OS env vars."""
    env: Dict[str, str] = {}
    candidates: List[Path] = [
        BASE_DIR / ".env",
        BASE_DIR / ".env.local",
        BASE_DIR.parent / "data" / ".env.local",
    ]
    if CUSTOM_ENV_FILE is not None:
        candidates.append(CUSTOM_ENV_FILE)

    for path in candidates:
        if not path.is_file():
            continue
        try:
            for raw_line in path.read_text(encoding="utf-8").splitlines():
                line = raw_line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                key, val = line.split("=", 1)
                key = key.strip()
                val = val.strip().strip('"').strip("'")
                if key:
                    env[key] = val
        except OSError:
            pass
    # OS environment variables take precedence
    for k, v in os.environ.items():
        if k.startswith("OCTOPUS_") or k == "PORT":
            env[k] = v
    return env


def seeded_noise(seed: float) -> float:
    x = math.sin(seed * 12.9898 + 78.233) * 43758.5453
    return x - math.floor(x)


def format_minute_clock(minute: int) -> str:
    m = ((minute % 1440) + 1440) % 1440
    return f"{m // 60:02d}:{m % 60:02d}"


def get_window_for_minute(tariff: Dict[str, Any], minute_of_day: int) -> Dict[str, Any]:
    m = ((minute_of_day % 1440) + 1440) % 1440
    for win in tariff["windows"]:
        if win["startMinute"] <= m < win["endMinute"]:
            return win
    return tariff["windows"][0]


def fetch_json_url(url: str, headers: Optional[Dict[str, str]] = None, timeout: float = 5.0) -> Any:
    req = urllib.request.Request(url, headers=headers or {"Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def fetch_uk_grid_carbon() -> Dict[str, Any]:
    now_ts = time.time()
    cached = _CACHE.get("grid_carbon")
    if cached and (now_ts - cached[0]) < CACHE_TTL_SECONDS:
        return cached[1]

    fallback = {
        "index": "low",
        "gCo2PerKwh": 118,
        "renewablesPct": 58,
        "windPct": 44,
        "solarPct": 6,
        "isLive": False,
    }
    try:
        int_data = fetch_json_url("https://api.carbonintensity.org.uk/intensity", timeout=3.0)
        gen_data = fetch_json_url("https://api.carbonintensity.org.uk/generation", timeout=3.0)

        intensity = (int_data.get("data") or [{}])[0].get("intensity", {})
        g_co2 = round(intensity.get("actual") or intensity.get("forecast") or 118)
        idx = intensity.get("index") or "low"

        mix = gen_data.get("data", {}).get("generationmix", [])
        fuel_map = {item.get("fuel"): float(item.get("perc") or 0) for item in mix}
        wind_pct = round(fuel_map.get("wind", 0))
        solar_pct = round(fuel_map.get("solar", 0))
        renewables_pct = min(
            100,
            round(
                fuel_map.get("wind", 0)
                + fuel_map.get("solar", 0)
                + fuel_map.get("hydro", 0)
                + fuel_map.get("biomass", 0)
            ),
        )
        result = {
            "index": idx,
            "gCo2PerKwh": g_co2,
            "renewablesPct": renewables_pct,
            "windPct": wind_pct,
            "solarPct": solar_pct,
            "isLive": True,
        }
        _CACHE["grid_carbon"] = (now_ts, result)
        return result
    except Exception:
        return fallback


def build_buckets(slots: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    defs = [
        ("overnight", "Overnight", "00:00 – 06:00", 0, 360),
        ("morning", "Morning", "06:00 – 12:00", 360, 720),
        ("afternoon", "Afternoon", "12:00 – 18:00", 720, 1080),
        ("evening", "Evening", "18:00 – 00:00", 1080, 1440),
    ]
    out = []
    for bid, label, hours_label, start, end in defs:
        matching = [s for s in slots if start <= s["minuteOfDay"] < end]
        elec_kwh = sum(s["elecKwh"] for s in matching)
        elec_p = sum(s["elecCostPence"] for s in matching)
        gas_kwh = sum(s["gasKwh"] for s in matching)
        gas_p = sum(s["gasCostPence"] for s in matching)
        off_count = sum(1 for s in matching if s["kind"] == "offpeak")
        peak_count = sum(1 for s in matching if s["kind"] == "peak")
        dominant = "offpeak" if off_count >= len(matching) / 2 else ("peak" if peak_count >= 4 else "standard")
        out.append({
            "id": bid,
            "label": label,
            "hoursLabel": hours_label,
            "elecKwh": round(elec_kwh, 2),
            "elecPence": round(elec_p, 1),
            "gasKwh": round(gas_kwh, 2),
            "gasPence": round(gas_p, 1),
            "totalPence": round(elec_p + gas_p, 1),
            "dominantBand": dominant,
        })
    return out


def summarize_day(date_iso: str, slots: List[Dict[str, Any]], tariff: Dict[str, Any]) -> Dict[str, Any]:
    dt = datetime.datetime.strptime(date_iso, "%Y-%m-%d").replace(tzinfo=datetime.timezone.utc)
    # Python weekday(): Monday=0..Sunday=6 -> convert to Sunday=0..Saturday=6
    js_dow = (dt.weekday() + 1) % 7
    day_label = DAY_NAMES[js_dow]
    short_date = f"{dt.day} {MONTH_NAMES[dt.month - 1]}"

    elec_off_kwh = sum(s["elecKwh"] for s in slots if s["kind"] == "offpeak")
    elec_off_p = sum(s["elecCostPence"] for s in slots if s["kind"] == "offpeak")
    elec_peak_kwh = sum(s["elecKwh"] for s in slots if s["kind"] != "offpeak")
    elec_peak_p = sum(s["elecCostPence"] for s in slots if s["kind"] != "offpeak")
    gas_kwh = sum(s["gasKwh"] for s in slots)
    gas_p = sum(s["gasCostPence"] for s in slots)

    standing_p = tariff["elecStandingPence"] + tariff["gasStandingPence"]
    total_p = elec_off_p + elec_peak_p + gas_p + standing_p
    total_elec = elec_off_kwh + elec_peak_kwh
    off_share = round((elec_off_kwh / total_elec) * 100) if total_elec > 0 else 0

    return {
        "date": date_iso,
        "dayLabel": day_label,
        "shortDate": short_date,
        "elecOffPeakKwh": round(elec_off_kwh, 2),
        "elecPeakKwh": round(elec_peak_kwh, 2),
        "elecOffPeakPence": round(elec_off_p, 1),
        "elecPeakPence": round(elec_peak_p, 1),
        "gasKwh": round(gas_kwh, 2),
        "gasPence": round(gas_p, 1),
        "standingPence": round(standing_p, 1),
        "totalPence": round(total_p, 1),
        "offPeakSharePct": off_share,
        "buckets": build_buckets(slots),
        "slots": slots,
    }


def build_usage_patterns(last_7_days: List[Dict[str, Any]]) -> Dict[str, Any]:
    days_count = max(len(last_7_days), 1)
    bucket_defs = [
        ("overnight", "Overnight", "00:00 – 06:00"),
        ("morning", "Morning", "06:00 – 12:00"),
        ("afternoon", "Afternoon", "12:00 – 18:00"),
        ("evening", "Evening", "18:00 – 00:00"),
    ]
    slot_elec = [0.0] * 48
    slot_gas = [0.0] * 48
    slot_cost = [0.0] * 48

    for day in last_7_days:
        for s in day["slots"]:
            idx = s["minuteOfDay"] // 30
            if 0 <= idx < 48:
                slot_elec[idx] += s["elecKwh"]
                slot_gas[idx] += s["gasKwh"]
                slot_cost[idx] += s["elecCostPence"] + s["gasCostPence"]

    def find_busiest_2h(arr: List[float]) -> str:
        best_i = 0
        best_s = -1.0
        for i in range(48):
            total = arr[i] + arr[(i + 1) % 48] + arr[(i + 2) % 48] + arr[(i + 3) % 48]
            if total > best_s:
                best_s = total
                best_i = i
        return f"{format_minute_clock(best_i * 30)} – {format_minute_clock((best_i + 4) * 30)}"

    totals = []
    for bid, label, hlabel in bucket_defs:
        ek = sum(b["elecKwh"] for d in last_7_days for b in d["buckets"] if b["id"] == bid)
        gk = sum(b["gasKwh"] for d in last_7_days for b in d["buckets"] if b["id"] == bid)
        cp = sum(b["totalPence"] for d in last_7_days for b in d["buckets"] if b["id"] == bid)
        totals.append((bid, label, hlabel, ek, gk, cp))

    sum_e = max(sum(t[3] for t in totals), 0.01)
    sum_g = max(sum(t[4] for t in totals), 0.01)
    sum_c = max(sum(t[5] for t in totals), 0.01)

    buckets = [
        {
            "id": bid,
            "label": label,
            "hoursLabel": hlabel,
            "elecSharePct": round((ek / sum_e) * 100),
            "gasSharePct": round((gk / sum_g) * 100),
            "costSharePct": round((cp / sum_c) * 100),
            "avgElecKwh": round(ek / days_count, 1),
            "avgGasKwh": round(gk / days_count, 1),
            "avgCostPence": round(cp / days_count),
        }
        for bid, label, hlabel, ek, gk, cp in totals
    ]

    def pick_max(key: str, win_label: str) -> Dict[str, Any]:
        best = max(buckets, key=lambda b: b[key])
        return {
            "bucketId": best["id"],
            "label": best["label"],
            "hoursLabel": best["hoursLabel"],
            "sharePct": best[key],
            "busiestTwoHourLabel": win_label,
        }

    peak_cost = pick_max("costSharePct", find_busiest_2h(slot_cost))
    peak_elec = pick_max("elecSharePct", find_busiest_2h(slot_elec))
    peak_gas = pick_max("gasSharePct", find_busiest_2h(slot_gas))

    if peak_elec["bucketId"] == "overnight" and peak_cost["bucketId"] != "overnight":
        takeaway = (
            f"Most of your electricity runs {peak_elec['label']} ({peak_elec['sharePct']}%), "
            f"while your highest £ spend happens in the {peak_cost['label']} ({peak_cost['busiestTwoHourLabel']})."
        )
    else:
        takeaway = (
            f"Your busiest energy period is {peak_cost['label']} ({peak_cost['sharePct']}% of usage cost), "
            f"peaking around {peak_cost['busiestTwoHourLabel']}."
        )

    return {
        "daysSampled": days_count,
        "buckets": buckets,
        "peakCost": peak_cost,
        "peakElec": peak_elec,
        "peakGas": peak_gas,
        "takeaway": takeaway,
    }


def build_week_snapshot(last_7_days: List[Dict[str, Any]], tariff: Dict[str, Any]) -> Dict[str, Any]:
    bars = [
        {
            "id": d["date"],
            "label": d["dayLabel"],
            "subLabel": d["shortDate"],
            "elecOffPeakKwh": d["elecOffPeakKwh"],
            "elecPeakKwh": d["elecPeakKwh"],
            "elecOffPeakPence": d["elecOffPeakPence"],
            "elecPeakPence": d["elecPeakPence"],
            "gasKwh": d["gasKwh"],
            "gasPence": d["gasPence"],
            "standingPence": d["standingPence"],
            "totalPence": d["totalPence"],
            "selectableDate": d["date"],
        }
        for d in last_7_days
    ]
    elec_off = sum(b["elecOffPeakKwh"] for b in bars)
    elec_peak = sum(b["elecPeakKwh"] for b in bars)
    elec_kwh = elec_off + elec_peak
    elec_standing = tariff["elecStandingPence"] * len(bars)
    gas_standing = tariff["gasStandingPence"] * len(bars)
    elec_cost = sum(b["elecOffPeakPence"] + b["elecPeakPence"] for b in bars) + elec_standing
    gas_kwh = sum(b["gasKwh"] for b in bars)
    gas_cost = sum(b["gasPence"] for b in bars) + gas_standing

    return {
        "period": "week",
        "title": "Last 7 days",
        "subtitle": "Select any day to inspect its half-hourly breakdown above",
        "elecKwh": round(elec_kwh, 1),
        "elecOffPeakKwh": round(elec_off, 1),
        "elecPeakKwh": round(elec_peak, 1),
        "elecCostPence": round(elec_cost),
        "elecStandingPence": round(elec_standing),
        "elecOffPeakSharePct": round((elec_off / elec_kwh) * 100) if elec_kwh > 0 else 0,
        "gasKwh": round(gas_kwh, 1),
        "gasCostPence": round(gas_cost),
        "gasStandingPence": round(gas_standing),
        "totalPence": round(elec_cost + gas_cost),
        "bars": bars,
    }


def compute_wow_pct(month_bars: List[Dict[str, Any]]) -> Optional[int]:
    if len(month_bars) < 2:
        return None
    curr = month_bars[-1]
    prev = month_bars[-2]
    ck = curr["elecOffPeakKwh"] + curr["elecPeakKwh"] + curr["gasKwh"]
    pk = prev["elecOffPeakKwh"] + prev["elecPeakKwh"] + prev["gasKwh"]
    if pk <= 0.1:
        return None
    return round(((ck - pk) / pk) * 100)


def generate_insights(
    last_7_days: List[Dict[str, Any]],
    patterns: Dict[str, Any],
    week_snap: Dict[str, Any],
    month_snap: Dict[str, Any],
    year_snap: Dict[str, Any],
    tariff: Dict[str, Any],
    current_month_idx: int,
) -> Dict[str, Any]:
    """Deterministic household energy intelligence engine (100% local math)."""
    items: List[Dict[str, Any]] = []
    est_savings_pence_mo = 0

    # 1. Always-on standby electricity ("phantom load") from lowest overnight 30m slots
    all_elec_slots = [s["elecKwh"] for d in last_7_days for s in d["slots"] if s["elecKwh"] > 0]
    if all_elec_slots:
        sorted_slots = sorted(all_elec_slots)
        p10_kwh = sorted_slots[max(0, int(len(sorted_slots) * 0.08))]
        always_on_watts = round(p10_kwh * 2.0 * 1000)
    else:
        always_on_watts = 0

    # 2. Check 1 (Gas): Overnight gas heating drift (00:00 - 06:00)
    overnight_bucket = next((b for b in patterns["buckets"] if b["id"] == "overnight"), None)
    if overnight_bucket and overnight_bucket["gasSharePct"] >= 15 and week_snap["gasKwh"] > 30:
        overnight_gas_week = overnight_bucket["avgGasKwh"] * 7.0
        # Conservatively estimate cutting half of overnight gas via a 2-3°C night setback
        save_pence_mo = round(overnight_gas_week * 0.5 * tariff["gasUnitRatePence"] * 4.33)
        est_savings_pence_mo += save_pence_mo
        items.append({
            "id": "overnight-gas-drift",
            "category": "gas",
            "categoryLabel": "Gas",
            "kind": "opportunity",
            "title": f"{overnight_bucket['gasSharePct']}% of your gas runs overnight (00:00 – 06:00)",
            "finding": (
                f"Your boiler used an average of {overnight_bucket['avgGasKwh']:.1f} kWh every night "
                f"between midnight and 6am — nearly as much as daytime hours."
            ),
            "action": (
                "Check your thermostat night setback (e.g. 16°C from 22:30 to 06:00) or hot-water "
                "cylinder timer so heating isn't holding full daytime temperature while you sleep."
            ),
            "impactLabel": f"Save ~£{max(5, round(save_pence_mo / 100))}/mo in winter",
        })

    # 3. Check 2 (Electricity): Off-peak cutoff bleed (first hour after off-peak ends)
    # Find the morning transition from offpeak -> non-offpeak (e.g. 05:30 = 330 or 04:30 = 270)
    cutoff_min = None
    for win in tariff["windows"]:
        if win["kind"] == "offpeak" and 180 <= win["endMinute"] <= 480:
            cutoff_min = win["endMinute"]
            break
    if cutoff_min is not None:
        bleed_slots = [
            s["elecKwh"]
            for d in last_7_days
            for s in d["slots"]
            if cutoff_min <= s["minuteOfDay"] < cutoff_min + 60
        ]
        daytime_slots = [
            s["elecKwh"]
            for d in last_7_days
            for s in d["slots"]
            if 600 <= s["minuteOfDay"] < 960
        ]
        if bleed_slots and daytime_slots:
            avg_bleed_kwh_per_30m = sum(bleed_slots) / len(bleed_slots)
            avg_day_kwh_per_30m = sum(daytime_slots) / len(daytime_slots)
            if avg_bleed_kwh_per_30m > max(0.45, avg_day_kwh_per_30m * 1.4):
                extra_kwh_week = (avg_bleed_kwh_per_30m - avg_day_kwh_per_30m) * 2.0 * 7.0
                rate_diff = max(0.0, tariff["standardRatePence"] - tariff["offPeakRatePence"])
                save_pence_mo = round(extra_kwh_week * rate_diff * 4.33)
                if save_pence_mo >= 300:
                    est_savings_pence_mo += save_pence_mo
                    clock_str = format_minute_clock(cutoff_min)
                    end_str = format_minute_clock(cutoff_min + 60)
                    items.append({
                        "id": "offpeak-cutoff-bleed",
                        "category": "electricity",
                        "categoryLabel": "Electricity",
                        "kind": "opportunity",
                        "title": f"Electricity spikes right after your {clock_str} cheap cutoff",
                        "finding": (
                            f"Usage between {clock_str} and {end_str} averages "
                            f"{avg_bleed_kwh_per_30m * 2:.1f} kWh/hr at {tariff['standardRatePence']:.1f}p/kWh — "
                            f"well above your normal daytime baseline."
                        ),
                        "action": (
                            f"Finish EV charging, immersion heating, or appliance delay timers before {clock_str} "
                            f"to keep that load on {tariff['offPeakRatePence']:.1f}p/kWh."
                        ),
                        "impactLabel": f"Save ~£{max(3, round(save_pence_mo / 100))}/mo",
                    })

    # 4. Check 3 (Electricity): Off-peak shift win or opportunity
    off_pct = week_snap["elecOffPeakSharePct"]
    rate_diff = max(0.0, tariff["standardRatePence"] - tariff["offPeakRatePence"])
    monthly_offpeak_saved_p = round(week_snap["elecOffPeakKwh"] * rate_diff * 4.33)
    if off_pct >= 40:
        items.append({
            "id": "offpeak-shift-win",
            "category": "electricity",
            "categoryLabel": "Electricity",
            "kind": "win",
            "title": f"Strong off-peak habit: {off_pct}% of electricity on cheap rate",
            "finding": (
                f"{week_snap['elecOffPeakKwh']:.0f} kWh of your last 7 days' electricity ran at "
                f"{tariff['offPeakRatePence']:.1f}p/kWh instead of {tariff['standardRatePence']:.1f}p/kWh."
            ),
            "action": (
                "Keep scheduling heavy loads (EV, dishwasher, washing machine) inside your cheap window "
                "to protect these monthly savings."
            ),
            "impactLabel": f"Saving ~£{round(monthly_offpeak_saved_p / 100)}/mo",
        })
    else:
        shiftable_kwh_wk = week_snap["elecPeakKwh"] * 0.25
        pot_save_p = round(shiftable_kwh_wk * rate_diff * 4.33)
        est_savings_pence_mo += pot_save_p
        items.append({
            "id": "offpeak-shift-opp",
            "category": "electricity",
            "categoryLabel": "Electricity",
            "kind": "opportunity",
            "title": f"Only {off_pct}% of electricity is currently off-peak",
            "finding": (
                f"{week_snap['elecPeakKwh']:.0f} kWh ran at daytime rates ({tariff['standardRatePence']:.1f}p/kWh) "
                "over the last 7 days."
            ),
            "action": (
                "Shifting just a quarter of daytime appliance cycles (dishwasher, laundry, dryer) "
                "onto delay timers overnight cuts your electricity unit cost sharply."
            ),
            "impactLabel": f"Save ~£{max(4, round(pot_save_p / 100))}/mo",
        })

    # 5. Check 4 (Trends): Month-over-month narrative & summer gas baseline
    year_bars = year_snap.get("bars") or []
    latest_bar = year_bars[-1] if year_bars else None
    prev_bar = year_bars[-2] if len(year_bars) >= 2 else None

    latest_label = f"{latest_bar['label']} {latest_bar['subLabel']}" if latest_bar else "This month"
    latest_pence = latest_bar["totalPence"] if latest_bar else month_snap["totalPence"]
    prev_label = f"{prev_bar['label']} {prev_bar['subLabel']}" if prev_bar else None
    prev_pence = prev_bar["totalPence"] if prev_bar else None
    month_change_pct = (
        round(((latest_pence - prev_pence) / prev_pence) * 100)
        if (prev_pence and prev_pence > 0)
        else None
    )

    # Check warm-month gas baseline (Jun/Jul/Aug)
    summer_gas_bars = [b for b in year_bars if b["label"] in ("Jun", "Jul", "Aug") and b["gasKwh"] > 0]
    if summer_gas_bars:
        avg_summer_gas_day = sum(b["gasKwh"] / 30.5 for b in summer_gas_bars) / len(summer_gas_bars)
        if avg_summer_gas_day > 15:
            extra_summer_p = round((avg_summer_gas_day - 10) * 30 * tariff["gasUnitRatePence"])
            items.append({
                "id": "summer-gas-baseline",
                "category": "trends",
                "categoryLabel": "Trends",
                "kind": "watch",
                "title": f"High summer gas baseline ({round(avg_summer_gas_day)} kWh/day)",
                "finding": (
                    f"Even in warm months ({', '.join(b['label'] for b in summer_gas_bars)}), "
                    f"gas averaged ~{round(avg_summer_gas_day)} kWh/day vs. 8–12 kWh/day typical for hot water only."
                ),
                "action": (
                    "Check boiler pre-heat ('comfort mode') or hot-water cylinder schedules — "
                    "turning off continuous pre-heat often trims £8–£15/mo year-round."
                ),
                "impactLabel": f"~£{max(6, round(extra_summer_p / 100))}/mo in summer",
            })

    # 6. Check 5 (Electricity): Always-on standby draw
    if always_on_watts >= 180:
        standby_kwh_mo = (always_on_watts / 1000.0) * 24.0 * 30.4
        blended_rate = (tariff["offPeakRatePence"] * 0.25) + (tariff["standardRatePence"] * 0.75)
        standby_cost_mo = round((standby_kwh_mo * blended_rate) / 100)
        items.append({
            "id": "always-on-standby",
            "category": "electricity",
            "categoryLabel": "Electricity",
            "kind": "watch",
            "title": f"Home always-on standby draw is ~{always_on_watts} W",
            "finding": (
                f"Your quietest overnight 30-minute slots never drop below ~{always_on_watts} W "
                f"(about {round(standby_kwh_mo)} kWh/month just running 24/7 background devices)."
            ),
            "action": (
                "Typical UK homes idle at 120–200 W (fridge, router, standby). If this feels high, "
                "check heated towel rails, office monitors, or older freezers left running."
            ),
            "impactLabel": f"~£{standby_cost_mo}/mo baseline",
        })

    # 7. Check 6 (UK Benchmark): Seasonal gas & electricity standing
    typical_month_gas = round(11500 * UK_MONTHLY_GAS_WEIGHTS[current_month_idx])
    typical_month_elec = round((2700 + 2800) * UK_MONTHLY_ELEC_WEIGHTS[current_month_idx])
    gas_vs_uk_pct = round(((month_snap["gasKwh"] - typical_month_gas) / max(typical_month_gas, 1)) * 100)
    elec_vs_uk_pct = round(((month_snap["elecKwh"] - typical_month_elec) / max(typical_month_elec, 1)) * 100)

    items.append({
        "id": "uk-benchmark-standing",
        "category": "benchmark",
        "categoryLabel": "UK Benchmark",
        "kind": "win" if (gas_vs_uk_pct <= 5 and elec_vs_uk_pct <= 5) else "watch",
        "title": (
            "Tracking leaner than a typical Medium UK home"
            if (gas_vs_uk_pct <= 5 and elec_vs_uk_pct <= 5)
            else "Gas is running above a typical Medium UK home"
            if gas_vs_uk_pct > 5
            else "Electricity is running above a typical Medium UK home"
        ),
        "finding": (
            f"Over the last 4 weeks, Electricity ({round(month_snap['elecKwh'])} kWh) is "
            f"{abs(elec_vs_uk_pct)}% {'below' if elec_vs_uk_pct <= 0 else 'above'} a typical Medium UK home (+EV), "
            f"and Gas ({round(month_snap['gasKwh'])} kWh) is "
            f"{abs(gas_vs_uk_pct)}% {'below' if gas_vs_uk_pct <= 0 else 'above'}."
        ),
        "action": (
            "Open UK Benchmark to adjust your exact home size (Small / Medium / Large) and EV setting "
            "for a tailored comparison."
        ),
        "impactLabel": f"Elec {elec_vs_uk_pct:+d}% · Gas {gas_vs_uk_pct:+d}%",
    })

    # Sort: opportunities first, then watch, then wins
    order = {"opportunity": 0, "watch": 1, "win": 2}
    items.sort(key=lambda x: order.get(x["kind"], 3))

    # Build crisp 1-sentence executive headline
    gas_share = round((month_snap["gasCostPence"] / max(month_snap["totalPence"], 1)) * 100)
    if month_change_pct is not None and prev_label:
        direction = "dropped" if month_change_pct < 0 else "rose"
        headline = (
            f"{latest_label} spend {direction} {abs(month_change_pct)}% vs. {prev_label} "
            f"(£{latest_pence / 100:.0f} vs. £{prev_pence / 100:.0f}). "
            f"Gas makes up {gas_share}% of your last 4 weeks, while off-peak electricity is saving ~£{round(monthly_offpeak_saved_p / 100)}/month."
        )
    else:
        headline = (
            f"Over the last 4 weeks you spent £{month_snap['totalPence'] / 100:.0f} "
            f"({gas_share}% Gas, {100 - gas_share}% Electricity), while off-peak electricity saved ~£{round(monthly_offpeak_saved_p / 100)}/month."
        )

    return {
        "headline": headline,
        "latestMonthLabel": latest_label,
        "latestMonthPence": latest_pence,
        "prevMonthLabel": prev_label,
        "prevMonthPence": prev_pence,
        "monthChangePct": month_change_pct,
        "estimatedSavingsPencePerMonth": est_savings_pence_mo,
        "alwaysOnWatts": always_on_watts,
        "items": items,
    }


def generate_demo_day(date_iso: str, day_offset: int, tariff: Dict[str, Any]) -> Dict[str, Any]:
    slots = []
    is_ev_night = day_offset in (1, 4, 6)
    is_laundry = day_offset in (0, 3, 5)
    is_colder = day_offset in (2, 5)

    for i in range(48):
        m = i * 30
        win = get_window_for_minute(tariff, m)
        noise = seeded_noise(day_offset * 100 + i)

        elec_kwh = 0.13 + noise * 0.06
        if win["kind"] == "offpeak":
            if is_ev_night and 30 <= m < 240:
                elec_kwh += 2.2 + noise * 0.4
            if 30 <= m < 90:
                elec_kwh += 0.65
            if tariff["id"] == "cosy" and 780 <= m < 930:
                elec_kwh += 0.85

        if 420 <= m < 540:
            elec_kwh += 0.35 + noise * 0.25
        if 600 <= m < 900:
            elec_kwh += 0.15 + noise * 0.1
            if is_laundry and 660 <= m < 750:
                elec_kwh += 0.55
        if 1050 <= m < 1230:
            elec_kwh += 0.62 + noise * 0.35
            if m in (1080, 1110):
                elec_kwh += 0.55

        gas_kwh = 0.05
        if 390 <= m < 510:
            gas_kwh += (2.4 if is_colder else 1.7) + noise * 0.5
        elif 1020 <= m < 1290:
            gas_kwh += (2.6 if is_colder else 1.85) + noise * 0.6
        elif 780 <= m < 840 and is_colder:
            gas_kwh += 1.1

        elec_cost = elec_kwh * win["ratePence"]
        gas_cost = gas_kwh * tariff["gasUnitRatePence"]
        slots.append({
            "intervalStart": f"{date_iso}T{m // 60:02d}:{m % 60:02d}:00Z",
            "minuteOfDay": m,
            "elecKwh": round(elec_kwh, 3),
            "gasKwh": round(gas_kwh, 3),
            "ratePence": win["ratePence"],
            "kind": win["kind"],
            "elecCostPence": round(elec_cost, 2),
            "gasCostPence": round(gas_cost, 2),
        })
    return summarize_day(date_iso, slots, tariff)


def build_daily_activity_series(
    recent_days: List[Dict[str, Any]],
    year_bars: List[Dict[str, Any]],
    default_off_peak_share_pct: int,
    now: datetime.datetime,
) -> List[Dict[str, Any]]:
    recent_by_date: Dict[str, Dict[str, Any]] = {}
    for d in recent_days:
        total_kwh = round(d["elecOffPeakKwh"] + d["elecPeakKwh"] + d["gasKwh"], 1)
        recent_by_date[d["date"]] = {
            "date": d["date"],
            "totalPence": round(d["totalPence"]),
            "totalKwh": total_kwh,
            "offPeakSharePct": int(d["offPeakSharePct"]),
        }

    month_by_key: Dict[str, Dict[str, Any]] = {}
    for b in year_bars:
        parts = str(b.get("id", "")).split("-")
        if len(parts) >= 2 and parts[0].isdigit() and parts[1].isdigit():
            key = f"{parts[0]}-{int(parts[1]):02d}"
            month_by_key[key] = b

    out: List[Dict[str, Any]] = []
    for offset in range(365, 0, -1):
        dt = now - datetime.timedelta(days=offset)
        iso = dt.strftime("%Y-%m-%d")
        if iso in recent_by_date:
            out.append(recent_by_date[iso])
            continue

        ym_key = iso[:7]
        bar = month_by_key.get(ym_key)
        d_in_m = calendar.monthrange(dt.year, dt.month)[1]
        noise = seeded_noise(offset * 41 + dt.day * 7)
        weekend_bump = 1.08 if dt.weekday() >= 5 else 0.97

        base_pence = (bar["totalPence"] / d_in_m) if bar else 520.0
        base_kwh = (
            (bar["elecOffPeakKwh"] + bar["elecPeakKwh"] + bar["gasKwh"]) / d_in_m
            if bar
            else 32.0
        )
        total_pence = max(140, round(base_pence * (0.82 + noise * 0.36) * weekend_bump))
        total_kwh = round(max(5.0, base_kwh * (0.82 + noise * 0.36) * weekend_bump), 1)
        ev_night = 14 if (offset % 3 == 0) else -4
        off_peak_pct = min(
            78,
            max(8, round(default_off_peak_share_pct + ev_night + (noise - 0.5) * 24)),
        )
        out.append({
            "date": iso,
            "totalPence": total_pence,
            "totalKwh": total_kwh,
            "offPeakSharePct": int(off_peak_pct),
        })
    return out


def build_demo_dashboard(
    tariff_id: str,
    has_creds: bool,
    default_debit: int,
    default_names: str,
    grid_carbon: Dict[str, Any],
    live_error: Optional[str] = None,
) -> Dict[str, Any]:
    tariff = TARIFF_PRESETS.get(tariff_id, TARIFF_PRESETS["intelligent-go"])
    now = datetime.datetime.now(datetime.timezone.utc)

    last_30_days = []
    for offset in range(30, 0, -1):
        d = now - datetime.timedelta(days=offset)
        last_30_days.append(generate_demo_day(d.strftime("%Y-%m-%d"), 30 - offset, tariff))

    last_7_days = last_30_days[-7:]

    yesterday = last_7_days[-1]
    seven_day_avg = round(sum(d["totalPence"] for d in last_7_days) / len(last_7_days), 1)
    days_in_month = calendar.monthrange(now.year, now.month)[1]
    days_elapsed = max(1, now.day - 1)
    mtd_pence = round(seven_day_avg * days_elapsed * 0.98)
    proj_pence = round(seven_day_avg * days_in_month)

    week = build_week_snapshot(last_7_days, tariff)
    off_ratio = (week["elecOffPeakKwh"] / week["elecKwh"]) if week["elecKwh"] > 0 else 0.52

    # 4-week Month snapshot
    month_bars = []
    for w in range(3, -1, -1):
        scale = 1.0 if w == 0 else (0.92 + seeded_noise(w * 37 + 5) * 0.16)
        end_d = now - datetime.timedelta(days=1 + w * 7)
        start_d = end_d - datetime.timedelta(days=6)
        e_off = round(week["elecOffPeakKwh"] * scale, 1)
        e_pk = round(week["elecPeakKwh"] * scale, 1)
        g_kwh = round(week["gasKwh"] * (0.9 + seeded_noise(w * 53 + 11) * 0.22), 1)
        e_off_p = round(e_off * tariff["offPeakRatePence"])
        e_pk_p = round(e_pk * tariff["standardRatePence"])
        g_p = round(g_kwh * tariff["gasUnitRatePence"])
        st_p = round((tariff["elecStandingPence"] + tariff["gasStandingPence"]) * 7)
        month_bars.append({
            "id": f"week-{3 - w}",
            "label": "This wk" if w == 0 else f"{w}w ago",
            "subLabel": f"{start_d.day} {MONTH_NAMES[start_d.month - 1]}",
            "elecOffPeakKwh": e_off,
            "elecPeakKwh": e_pk,
            "elecOffPeakPence": e_off_p,
            "elecPeakPence": e_pk_p,
            "gasKwh": g_kwh,
            "gasPence": g_p,
            "standingPence": st_p,
            "totalPence": e_off_p + e_pk_p + g_p + st_p,
        })

    m_e_off = sum(b["elecOffPeakKwh"] for b in month_bars)
    m_e_pk = sum(b["elecPeakKwh"] for b in month_bars)
    m_e = m_e_off + m_e_pk
    m_e_st = round(tariff["elecStandingPence"] * 28)
    m_g_st = round(tariff["gasStandingPence"] * 28)
    m_e_cost = sum(b["elecOffPeakPence"] + b["elecPeakPence"] for b in month_bars) + m_e_st
    m_g_kwh = sum(b["gasKwh"] for b in month_bars)
    m_g_cost = sum(b["gasPence"] for b in month_bars) + m_g_st

    month = {
        "period": "month",
        "title": "Last 4 weeks",
        "subtitle": "Weekly totals across the past 28 days",
        "elecKwh": round(m_e, 1),
        "elecOffPeakKwh": round(m_e_off, 1),
        "elecPeakKwh": round(m_e_pk, 1),
        "elecCostPence": round(m_e_cost),
        "elecStandingPence": m_e_st,
        "elecOffPeakSharePct": round((m_e_off / m_e) * 100) if m_e > 0 else 0,
        "gasKwh": round(m_g_kwh, 1),
        "gasCostPence": round(m_g_cost),
        "gasStandingPence": m_g_st,
        "totalPence": round(m_e_cost + m_g_cost),
        "bars": month_bars,
    }

    # 12-month Year snapshot
    year_bars = []
    for i in range(11, -1, -1):
        # Compute month offset cleanly
        total_m = (now.year * 12 + (now.month - 1)) - i
        yr = total_m // 12
        m_idx = total_m % 12
        d_in_m = calendar.monthrange(yr, m_idx + 1)[1]
        e_noise = 0.94 + seeded_noise(m_idx * 19 + 3) * 0.12
        g_noise = 0.92 + seeded_noise(m_idx * 29 + 7) * 0.16
        tot_e = 4900 * UK_MONTHLY_ELEC_WEIGHTS[m_idx] * e_noise
        e_off = round(tot_e * off_ratio)
        e_pk = round(tot_e * (1 - off_ratio))
        g_kwh = round(10400 * UK_MONTHLY_GAS_WEIGHTS[m_idx] * g_noise)
        e_off_p = round(e_off * tariff["offPeakRatePence"])
        e_pk_p = round(e_pk * tariff["standardRatePence"])
        g_p = round(g_kwh * tariff["gasUnitRatePence"])
        st_p = round((tariff["elecStandingPence"] + tariff["gasStandingPence"]) * d_in_m)
        year_bars.append({
            "id": f"{yr}-{m_idx + 1}",
            "label": MONTH_NAMES[m_idx],
            "subLabel": f"'{str(yr)[-2:]}",
            "elecOffPeakKwh": e_off,
            "elecPeakKwh": e_pk,
            "elecOffPeakPence": e_off_p,
            "elecPeakPence": e_pk_p,
            "gasKwh": g_kwh,
            "gasPence": g_p,
            "standingPence": st_p,
            "totalPence": e_off_p + e_pk_p + g_p + st_p,
        })

    y_e_off = sum(b["elecOffPeakKwh"] for b in year_bars)
    y_e_pk = sum(b["elecPeakKwh"] for b in year_bars)
    y_e = y_e_off + y_e_pk
    y_e_st = round(tariff["elecStandingPence"] * 365)
    y_g_st = round(tariff["gasStandingPence"] * 365)
    y_e_cost = sum(b["elecOffPeakPence"] + b["elecPeakPence"] for b in year_bars) + y_e_st
    y_g_kwh = sum(b["gasKwh"] for b in year_bars)
    y_g_cost = sum(b["gasPence"] for b in year_bars) + y_g_st

    year = {
        "period": "year",
        "title": "Last 12 months",
        "subtitle": "Monthly Electricity and Gas totals across the year",
        "elecKwh": round(y_e),
        "elecOffPeakKwh": round(y_e_off),
        "elecPeakKwh": round(y_e_pk),
        "elecCostPence": round(y_e_cost),
        "elecStandingPence": y_e_st,
        "elecOffPeakSharePct": round((y_e_off / y_e) * 100) if y_e > 0 else 0,
        "gasKwh": round(y_g_kwh),
        "gasCostPence": round(y_g_cost),
        "gasStandingPence": y_g_st,
        "totalPence": round(y_e_cost + y_g_cost),
        "bars": year_bars,
    }

    patterns = build_usage_patterns(last_30_days)
    insights = generate_insights(last_7_days, patterns, week, month, year, tariff, now.month - 1)
    daily_activity = build_daily_activity_series(
        last_30_days, year_bars, week["elecOffPeakSharePct"], now
    )

    payload: Dict[str, Any] = {
        "mode": "demo",
        "hasEnvCredentials": has_creds,
        "tariffId": tariff["id"],
        "tariff": tariff,
        "lastUpdated": now.isoformat().replace("+00:00", "Z"),
        "currentMonthIndex": now.month - 1,
        "dataLagNote": "Sample 7-day UK household smart meter data (updated daily)",
        "yesterday": yesterday,
        "sevenDayAvgPence": seven_day_avg,
        "last7Days": last_7_days,
        "dailyActivity": daily_activity,
        "patterns": patterns,
        "snapshots": {"week": week, "month": month, "year": year},
        "weekOverWeekKwhPct": compute_wow_pct(month_bars),
        "gridCarbon": grid_carbon,
        "insights": insights,
        "monthToDatePence": mtd_pence,
        "daysElapsedInMonth": days_elapsed,
        "daysInMonth": days_in_month,
        "projectedMonthPence": proj_pence,
        "defaultDirectDebitPounds": default_debit,
        "defaultHouseholdNames": default_names,
    }
    if live_error:
        payload["liveError"] = live_error
    return payload


def infer_tariff_from_code(code: Optional[str], fallback: str) -> str:
    if not code:
        return fallback
    u = code.upper()
    if "INTELLI" in u and "GO" in u:
        return "intelligent-go"
    if "COSY" in u:
        return "cosy"
    if "GO" in u:
        return "octopus-go"
    return fallback


def fetch_octopus_api(path: str, api_key: str) -> Any:
    token = base64.b64encode(f"{api_key}:".encode("utf-8")).decode("ascii")
    return fetch_json_url(
        f"{OCTOPUS_BASE_URL}{path}",
        headers={"Authorization": f"Basic {token}", "Accept": "application/json"},
        timeout=10.0,
    )


def build_grouped_snapshot(
    period: str,
    title: str,
    subtitle: str,
    elec_rows: List[Dict[str, Any]],
    gas_rows: List[Dict[str, Any]],
    gas_mult: float,
    off_ratio: float,
    tariff: Dict[str, Any],
    days_per_bucket: float,
) -> Dict[str, Any]:
    gas_by_day = {g["interval_start"][:10]: float(g["consumption"]) * gas_mult for g in gas_rows}
    bars = []
    for row in elec_rows:
        date_key = row["interval_start"][:10]
        dt = datetime.datetime.strptime(date_key, "%Y-%m-%d")
        label = MONTH_NAMES[dt.month - 1] if period == "year" else f"{dt.day} {MONTH_NAMES[dt.month - 1]}"
        sub_label = f"'{str(dt.year)[-2:]}" if period == "year" else "Week"
        tot_e = float(row["consumption"])
        e_off = round(tot_e * off_ratio, 1)
        e_pk = round(tot_e * (1 - off_ratio), 1)
        g_kwh = round(gas_by_day.get(date_key, 0.0), 1)
        e_off_p = round(e_off * tariff["offPeakRatePence"])
        e_pk_p = round(e_pk * tariff["standardRatePence"])
        g_p = round(g_kwh * tariff["gasUnitRatePence"])
        st_p = round((tariff["elecStandingPence"] + tariff["gasStandingPence"]) * days_per_bucket)
        bars.append({
            "id": date_key,
            "label": label,
            "subLabel": sub_label,
            "elecOffPeakKwh": e_off,
            "elecPeakKwh": e_pk,
            "elecOffPeakPence": e_off_p,
            "elecPeakPence": e_pk_p,
            "gasKwh": g_kwh,
            "gasPence": g_p,
            "standingPence": st_p,
            "totalPence": e_off_p + e_pk_p + g_p + st_p,
        })

    e_off_tot = sum(b["elecOffPeakKwh"] for b in bars)
    e_pk_tot = sum(b["elecPeakKwh"] for b in bars)
    e_tot = e_off_tot + e_pk_tot
    total_days = len(bars) * days_per_bucket
    e_st = round(tariff["elecStandingPence"] * total_days)
    g_st = round(tariff["gasStandingPence"] * total_days)
    e_cost = sum(b["elecOffPeakPence"] + b["elecPeakPence"] for b in bars) + e_st
    g_tot = sum(b["gasKwh"] for b in bars)
    g_cost = sum(b["gasPence"] for b in bars) + g_st

    return {
        "period": period,
        "title": title,
        "subtitle": subtitle,
        "elecKwh": round(e_tot, 1),
        "elecOffPeakKwh": round(e_off_tot, 1),
        "elecPeakKwh": round(e_pk_tot, 1),
        "elecCostPence": round(e_cost),
        "elecStandingPence": e_st,
        "elecOffPeakSharePct": round((e_off_tot / e_tot) * 100) if e_tot > 0 else 0,
        "gasKwh": round(g_tot, 1),
        "gasCostPence": round(g_cost),
        "gasStandingPence": g_st,
        "totalPence": round(e_cost + g_cost),
        "bars": bars,
    }


def fetch_live_dashboard(
    env: Dict[str, str],
    requested_tariff: str,
    default_debit: int,
    default_names: str,
    grid_carbon: Dict[str, Any],
) -> Dict[str, Any]:
    api_key = env.get("OCTOPUS_API_KEY", "").strip()
    account_number = env.get("OCTOPUS_ACCOUNT_NUMBER", "").strip()
    if not api_key or not account_number:
        raise ValueError("Missing OCTOPUS_API_KEY or OCTOPUS_ACCOUNT_NUMBER in .env.local")

    cache_key = f"live:{account_number}:{requested_tariff}"
    now_ts = time.time()
    cached = _CACHE.get(cache_key)
    if cached and (now_ts - cached[0]) < CACHE_TTL_SECONDS:
        payload = dict(cached[1])
        payload["gridCarbon"] = grid_carbon
        payload["defaultHouseholdNames"] = default_names
        payload["defaultDirectDebitPounds"] = default_debit
        return payload

    elec_mpan = env.get("OCTOPUS_ELECTRICITY_MPAN", "").strip()
    elec_serial = env.get("OCTOPUS_ELECTRICITY_SERIAL", "").strip()
    gas_mprn = env.get("OCTOPUS_GAS_MPRN", "").strip()
    gas_serial = env.get("OCTOPUS_GAS_SERIAL", "").strip()
    detected_tariff = requested_tariff

    if not elec_mpan or not elec_serial:
        account = fetch_octopus_api(f"/accounts/{urllib.parse.quote(account_number)}/", api_key)
        props = account.get("properties") or []
        active_prop = next((p for p in props if p.get("moved_out_at") is None), props[0] if props else {})
        elec_points = active_prop.get("electricity_meter_points") or []
        import_elec_points = [ep for ep in elec_points if not ep.get("is_export")] or elec_points
        if import_elec_points:
            ep = import_elec_points[0]
            elec_mpan = elec_mpan or ep.get("mpan", "")
            meters = ep.get("meters") or []
            if meters and not elec_serial:
                # Prefer the newest meter (meters[-1]) that actually has readings
                chosen_serial = meters[-1].get("serial_number", "")
                for candidate in reversed(meters):
                    cand_serial = candidate.get("serial_number", "")
                    if not cand_serial:
                        continue
                    try:
                        probe = fetch_octopus_api(
                            f"/electricity-meter-points/{urllib.parse.quote(elec_mpan)}/meters/{urllib.parse.quote(cand_serial)}/consumption/?page_size=1",
                            api_key,
                        )
                        if (probe.get("count") or 0) > 0:
                            chosen_serial = cand_serial
                            break
                    except Exception:
                        continue
                elec_serial = chosen_serial
            agreements = ep.get("agreements") or []
            now_iso = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
            active_ag = next(
                (a for a in reversed(agreements) if a.get("valid_to") is None or str(a.get("valid_to")) > now_iso),
                agreements[-1] if agreements else {},
            )
            detected_tariff = infer_tariff_from_code(active_ag.get("tariff_code"), requested_tariff)
        gas_points = active_prop.get("gas_meter_points") or []
        if gas_points:
            gp = gas_points[0]
            gas_mprn = gas_mprn or gp.get("mprn", "")
            gmeters = gp.get("meters") or []
            if gmeters and not gas_serial:
                chosen_gserial = gmeters[-1].get("serial_number", "")
                for candidate in reversed(gmeters):
                    cand_serial = candidate.get("serial_number", "")
                    if not cand_serial:
                        continue
                    try:
                        probe = fetch_octopus_api(
                            f"/gas-meter-points/{urllib.parse.quote(gas_mprn)}/meters/{urllib.parse.quote(cand_serial)}/consumption/?page_size=1",
                            api_key,
                        )
                        if (probe.get("count") or 0) > 0:
                            chosen_gserial = cand_serial
                            break
                    except Exception:
                        continue
                gas_serial = chosen_gserial

    if not elec_mpan or not elec_serial:
        raise ValueError("Could not find an active electricity meter on this Octopus account.")

    now = datetime.datetime.now(datetime.timezone.utc)
    period_to = now.replace(hour=0, minute=0, second=0, microsecond=0)
    pattern_from = period_to - datetime.timedelta(days=30)
    month_from = period_to - datetime.timedelta(days=28)
    year_from = period_to.replace(year=period_to.year - 1, day=1)

    def fmt_iso(dt: datetime.datetime) -> str:
        return urllib.parse.quote(dt.strftime("%Y-%m-%dT%H:%M:%SZ"))

    elec_base = f"/electricity-meter-points/{urllib.parse.quote(elec_mpan)}/meters/{urllib.parse.quote(elec_serial)}/consumption/"
    gas_base = (
        f"/gas-meter-points/{urllib.parse.quote(gas_mprn)}/meters/{urllib.parse.quote(gas_serial)}/consumption/"
        if gas_mprn and gas_serial
        else None
    )

    q30 = f"?period_from={fmt_iso(pattern_from)}&period_to={fmt_iso(period_to)}&page_size=1500&order_by=period"
    qm = f"?period_from={fmt_iso(month_from)}&period_to={fmt_iso(period_to)}&group_by=week&order_by=period"
    qy = f"?period_from={fmt_iso(year_from)}&period_to={fmt_iso(period_to)}&group_by=month&order_by=period"

    def safe_results(path: Optional[str]) -> List[Dict[str, Any]]:
        if not path:
            return []
        try:
            return fetch_octopus_api(path, api_key).get("results") or []
        except Exception:
            return []

    elec_30 = fetch_octopus_api(f"{elec_base}{q30}", api_key).get("results") or []
    gas_30 = safe_results(f"{gas_base}{q30}" if gas_base else None)
    elec_m = sorted(safe_results(f"{elec_base}{qm}"), key=lambda r: r.get("interval_start", ""))
    gas_m = sorted(safe_results(f"{gas_base}{qm}" if gas_base else None), key=lambda r: r.get("interval_start", ""))
    elec_y = sorted(safe_results(f"{elec_base}{qy}"), key=lambda r: r.get("interval_start", ""))
    gas_y = sorted(safe_results(f"{gas_base}{qy}" if gas_base else None), key=lambda r: r.get("interval_start", ""))

    tariff = TARIFF_PRESETS.get(detected_tariff, TARIFF_PRESETS["intelligent-go"])
    gas_smets2 = env.get("OCTOPUS_GAS_IS_SMETS2", "true").lower() != "false"
    gas_mult = (1.02264 * 39.2 / 3.6) if gas_smets2 else 1.0

    gas_by_slot = {row["interval_start"]: float(row["consumption"]) * gas_mult for row in gas_30}
    slots_by_date: Dict[str, List[Dict[str, Any]]] = {}

    for row in elec_30:
        istart = row["interval_start"]
        date_iso = istart[:10]
        # Parse HH:MM from ISO string
        hh = int(istart[11:13])
        mm = int(istart[14:16])
        minute_of_day = hh * 60 + mm
        win = get_window_for_minute(tariff, minute_of_day)
        e_kwh = float(row["consumption"])
        g_kwh = gas_by_slot.get(istart, 0.0)
        slots_by_date.setdefault(date_iso, []).append({
            "intervalStart": istart,
            "minuteOfDay": minute_of_day,
            "elecKwh": round(e_kwh, 3),
            "gasKwh": round(g_kwh, 3),
            "ratePence": win["ratePence"],
            "kind": win["kind"],
            "elecCostPence": round(e_kwh * win["ratePence"], 2),
            "gasCostPence": round(g_kwh * tariff["gasUnitRatePence"], 2),
        })

    sorted_dates_30 = sorted(slots_by_date.keys())[-30:]
    last_30_days = [
        summarize_day(d, sorted(slots_by_date[d], key=lambda s: s["minuteOfDay"]), tariff)
        for d in sorted_dates_30
    ]
    last_7_days = last_30_days[-7:]
    if not last_7_days:
        raise ValueError("Octopus returned no smart meter readings for the last 7 days.")

    yesterday = last_7_days[-1]
    seven_day_avg = round(sum(d["totalPence"] for d in last_7_days) / len(last_7_days), 1)
    days_in_month = calendar.monthrange(now.year, now.month)[1]
    days_elapsed = max(1, now.day - 1)

    week_snap = build_week_snapshot(last_7_days, tariff)
    off_ratio = (week_snap["elecOffPeakKwh"] / week_snap["elecKwh"]) if week_snap["elecKwh"] > 0 else 0.5
    month_snap = build_grouped_snapshot(
        "month", "Last 4 weeks",
        "Weekly Electricity & Gas totals via Octopus group_by=week",
        elec_m[-4:], gas_m[-4:], gas_mult, off_ratio, tariff, 7.0,
    )
    year_snap = build_grouped_snapshot(
        "year", "Last 12 months",
        "Monthly Electricity & Gas totals via Octopus group_by=month",
        elec_y[-12:], gas_y[-12:], gas_mult, off_ratio, tariff, 30.4,
    )

    patterns = build_usage_patterns(last_30_days)
    insights = generate_insights(last_7_days, patterns, week_snap, month_snap, year_snap, tariff, now.month - 1)
    daily_activity = build_daily_activity_series(
        last_30_days, year_snap["bars"], week_snap["elecOffPeakSharePct"], now
    )
    masked = f"{account_number[:3]}••••{account_number[-2:]}" if len(account_number) > 4 else "A-****"
    result = {
        "mode": "live",
        "hasEnvCredentials": True,
        "accountMasked": masked,
        "tariffId": tariff["id"],
        "tariff": tariff,
        "lastUpdated": now.isoformat().replace("+00:00", "Z"),
        "currentMonthIndex": now.month - 1,
        "dataLagNote": "Live smart meter data from Octopus Energy (typically ~24h behind)",
        "yesterday": yesterday,
        "sevenDayAvgPence": seven_day_avg,
        "last7Days": last_7_days,
        "dailyActivity": daily_activity,
        "patterns": patterns,
        "snapshots": {"week": week_snap, "month": month_snap, "year": year_snap},
        "weekOverWeekKwhPct": compute_wow_pct(month_snap["bars"]),
        "gridCarbon": grid_carbon,
        "insights": insights,
        "monthToDatePence": round(seven_day_avg * days_elapsed),
        "daysElapsedInMonth": days_elapsed,
        "daysInMonth": days_in_month,
        "projectedMonthPence": round(seven_day_avg * days_in_month),
        "defaultDirectDebitPounds": default_debit,
        "defaultHouseholdNames": default_names,
    }
    _CACHE[cache_key] = (now_ts, result)
    return result


class OctopusDashboardHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, directory=str(STATIC_DIR), **kwargs)

    def log_message(self, format: str, *args: Any) -> None:
        # Quiet, concise access logging
        ts = datetime.datetime.now().strftime("%H:%M:%S")
        print(f"[{ts}] {self.address_string()} - {format % args}", flush=True)

    def send_json(self, data: Any, status: int = 200) -> None:
        body = json.dumps(data).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/energy":
            self.handle_energy_api(parsed.query)
            return
        if parsed.path == "/api/health":
            self.send_json({"ok": True, "staticReady": STATIC_DIR.is_dir()})
            return

        if parsed.path in ("/MyEnergyDashboard", "/MyEnergyDashboard/"):
            target = STATIC_DIR / "MyEnergyDashboard.html"
            if target.is_file():
                self.path = "/MyEnergyDashboard.html"
            else:
                self.path = "/index.html"

        # Serve static files from ./out
        super().do_GET()

    def handle_energy_api(self, query_string: str) -> None:
        params = urllib.parse.parse_qs(query_string)
        tariff_param = (params.get("tariff") or ["intelligent-go"])[0]
        source_param = (params.get("source") or ["auto"])[0]
        tariff_id = tariff_param if tariff_param in TARIFF_PRESETS else "intelligent-go"

        env = load_dotenv()
        has_creds = bool(env.get("OCTOPUS_API_KEY") and env.get("OCTOPUS_ACCOUNT_NUMBER"))
        try:
            default_debit = max(20, int(env.get("OCTOPUS_MONTHLY_DIRECT_DEBIT", "165")))
        except ValueError:
            default_debit = 165
        default_names = env.get("OCTOPUS_HOUSEHOLD_NAMES", "").strip() or "XX and YY"

        grid_carbon = fetch_uk_grid_carbon()
        use_live = source_param == "live" or (source_param == "auto" and has_creds)

        if use_live and has_creds:
            try:
                payload = fetch_live_dashboard(env, tariff_id, default_debit, default_names, grid_carbon)
                self.send_json(payload)
                return
            except Exception as exc:
                fallback = build_demo_dashboard(
                    tariff_id, has_creds, default_debit, default_names, grid_carbon, str(exc)
                )
                self.send_json(fallback)
                return

        payload = build_demo_dashboard(tariff_id, has_creds, default_debit, default_names, grid_carbon)
        self.send_json(payload)


def main() -> None:
    global CUSTOM_ENV_FILE
    parser = argparse.ArgumentParser(description="Home Energy Dashboard server (for Octopus Energy)")
    parser.add_argument("--port", type=int, default=None, help="HTTP port (default: 8767)")
    parser.add_argument("--env-file", type=str, default=None, help="Path to private .env.local file")
    args = parser.parse_args()

    if args.env_file:
        CUSTOM_ENV_FILE = Path(args.env_file).expanduser().resolve()

    env = load_dotenv()
    port = args.port or int(env.get("PORT", os.environ.get("PORT", "8767")))
    host = "0.0.0.0"

    if not STATIC_DIR.is_dir():
        print(f"WARNING: Static directory not found at {STATIC_DIR}. Run 'npm run build' first.", flush=True)

    server = ThreadingHTTPServer((host, port), OctopusDashboardHandler)
    print(f"Home Energy Dashboard running at http://localhost:{port}/MyEnergyDashboard", flush=True)
    if CUSTOM_ENV_FILE:
        print(f"Using env file: {CUSTOM_ENV_FILE}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down Home Energy Dashboard.", flush=True)
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
