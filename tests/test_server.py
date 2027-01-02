"""
Backend, API, and Data Intelligence tests for server.py.
Run with: python3 -m unittest discover -s tests -v
"""

from __future__ import annotations

import json
import sys
import threading
import unittest
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT_DIR))

import server  # noqa: E402


class TestEnergyMathAndInsights(unittest.TestCase):
    def setUp(self) -> None:
        self.grid_stub = {
            "index": "low",
            "gCo2PerKwh": 75,
            "renewablesPct": 62,
            "windPct": 52,
            "solarPct": 4,
            "isLive": False,
        }

    def test_tariff_windows_cover_full_24_hours(self) -> None:
        for tid, tariff in server.TARIFF_PRESETS.items():
            windows = tariff["windows"]
            self.assertEqual(windows[0]["startMinute"], 0, f"{tid} must start at 00:00")
            self.assertEqual(windows[-1]["endMinute"], 1440, f"{tid} must end at 24:00")
            for idx in range(len(windows) - 1):
                self.assertEqual(
                    windows[idx]["endMinute"],
                    windows[idx + 1]["startMinute"],
                    f"{tid} windows must be contiguous",
                )

    def test_demo_dashboard_for_all_tariff_presets(self) -> None:
        for tid in ("intelligent-go", "octopus-go", "cosy"):
            payload = server.build_demo_dashboard(tid, False, 165, "Alex and Sam", self.grid_stub)
            self.assertEqual(payload["mode"], "demo")
            self.assertEqual(payload["tariffId"], tid)
            self.assertEqual(len(payload["last7Days"]), 7)
            self.assertEqual(len(payload["yesterday"]["slots"]), 48)
            self.assertEqual(len(payload["patterns"]["buckets"]), 4)
            self.assertEqual(payload["patterns"]["daysSampled"], 30)
            self.assertEqual(len(payload["snapshots"]["week"]["bars"]), 7)
            self.assertEqual(len(payload["snapshots"]["month"]["bars"]), 4)
            self.assertEqual(len(payload["snapshots"]["year"]["bars"]), 12)
            self.assertIn("insights", payload)
            self.assertGreaterEqual(len(payload["insights"]["items"]), 2)
            self.assertIn("dailyActivity", payload)
            self.assertEqual(len(payload["dailyActivity"]), 365)

    def test_usage_patterns_shares_sum_near_100(self) -> None:
        payload = server.build_demo_dashboard("intelligent-go", False, 165, "Alex and Sam", self.grid_stub)
        buckets = payload["patterns"]["buckets"]
        for key in ("elecSharePct", "gasSharePct", "costSharePct"):
            total = sum(b[key] for b in buckets)
            self.assertGreaterEqual(total, 98, f"{key} sum too low: {total}")
            self.assertLessEqual(total, 102, f"{key} sum too high: {total}")

    def test_insights_detects_overnight_gas_drift(self) -> None:
        tariff = server.TARIFF_PRESETS["intelligent-go"]
        # Build synthetic day where 35% of gas runs overnight (00:00 - 06:00)
        slots = []
        for i in range(48):
            m = i * 30
            win = server.get_window_for_minute(tariff, m)
            elec_kwh = 0.2
            gas_kwh = 2.0 if m < 360 else 0.8
            slots.append({
                "intervalStart": f"2026-12-29T{m // 60:02d}:{m % 60:02d}:00Z",
                "minuteOfDay": m,
                "elecKwh": elec_kwh,
                "gasKwh": gas_kwh,
                "ratePence": win["ratePence"],
                "kind": win["kind"],
                "elecCostPence": round(elec_kwh * win["ratePence"], 2),
                "gasCostPence": round(gas_kwh * tariff["gasUnitRatePence"], 2),
            })
        days = [server.summarize_day(f"2026-12-{23 + d:02d}", slots, tariff) for d in range(7)]
        patterns = server.build_usage_patterns(days)
        week_snap = server.build_week_snapshot(days, tariff)
        insights = server.generate_insights(days, patterns, week_snap, week_snap, week_snap, tariff, 11)
        ids = [item["id"] for item in insights["items"]]
        self.assertIn("overnight-gas-drift", ids)
        self.assertGreater(insights["alwaysOnWatts"], 0)


class TestHttpServerEndpoints(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.OctopusDashboardHandler)
        cls.port = cls.httpd.server_address[1]
        cls.thread = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.httpd.shutdown()
        cls.httpd.server_close()

    def _get(self, path: str) -> tuple[int, str, bytes]:
        url = f"http://127.0.0.1:{self.port}{path}"
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with opener.open(url, timeout=5) as resp:
            return resp.status, resp.headers.get("Content-Type", ""), resp.read()

    def test_health_endpoint(self) -> None:
        status, ctype, body = self._get("/api/health")
        self.assertEqual(status, 200)
        self.assertIn("application/json", ctype)
        data = json.loads(body.decode("utf-8"))
        self.assertTrue(data["ok"])

    def test_energy_demo_endpoint_schema(self) -> None:
        status, ctype, body = self._get("/api/energy?tariff=cosy&source=demo")
        self.assertEqual(status, 200)
        self.assertIn("application/json", ctype)
        data = json.loads(body.decode("utf-8"))
        self.assertEqual(data["mode"], "demo")
        self.assertEqual(data["tariffId"], "cosy")
        self.assertIn("insights", data)
        self.assertIn("gridCarbon", data)

    def test_static_routes_when_built(self) -> None:
        if not (ROOT_DIR / "out").is_dir():
            self.skipTest("out/ static export not present")
        for route in ("/", "/MyEnergyDashboard", "/icon.svg"):
            status, _, body = self._get(route)
            self.assertEqual(status, 200, f"Route {route} failed")
            self.assertGreater(len(body), 100)


if __name__ == "__main__":
    unittest.main()
