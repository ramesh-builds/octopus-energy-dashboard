"use client";

import { cloneElement, useMemo, useState } from "react";
import { ActivityCalendar, type Activity } from "react-activity-calendar";
import { formatPounds } from "@/lib/octopus/tariffs";
import type { DailyActivityPoint } from "@/lib/octopus/types";

interface EnergyActivityHeatmapProps {
  dailyActivity: DailyActivityPoint[];
  theme: "light" | "dark";
}

type HeatmapMetric = "offpeak" | "spend";

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const OFFPEAK_THEME = {
  light: ["#ebefed", "#c6e9de", "#7fd1b9", "#2ea485", "#0e7c66"],
  dark: ["#1b2622", "#164438", "#196b54", "#22a07e", "#2dd4a8"],
};

const SPEND_THEME = {
  light: ["#ebefed", "#fae2ce", "#f1bc90", "#de8542", "#c85a17"],
  dark: ["#1b2622", "#3b2a1c", "#6b4322", "#b86a2a", "#f59e4b"],
};

function formatHumanDate(iso: string): string {
  const dt = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return iso;
  return `${DAY_NAMES[dt.getUTCDay()]} ${dt.getUTCDate()} ${MONTH_NAMES[dt.getUTCMonth()]} ${dt.getUTCFullYear()}`;
}

export function EnergyActivityHeatmap({
  dailyActivity,
  theme,
}: EnergyActivityHeatmapProps) {
  const [metric, setMetric] = useState<HeatmapMetric>("offpeak");
  const [hoveredDate, setHoveredDate] = useState<string | null>(null);

  const byDate = useMemo(() => {
    const map = new Map<string, DailyActivityPoint>();
    for (const item of dailyActivity) {
      map.set(item.date, item);
    }
    return map;
  }, [dailyActivity]);

  const { calendarData, smartDaysCount, avgDailyPence } = useMemo(() => {
    if (dailyActivity.length === 0) {
      return {
        calendarData: [] as Activity[],
        smartDaysCount: 0,
        avgDailyPence: 0,
      };
    }

    const spends = dailyActivity.map((d) => d.totalPence);
    const minSpend = Math.min(...spends);
    const maxSpend = Math.max(...spends, minSpend + 1);
    const spendSpan = Math.max(maxSpend - minSpend, 1);

    let smartCount = 0;
    let totalPenceSum = 0;

    const mapped: Activity[] = dailyActivity.map((d) => {
      totalPenceSum += d.totalPence;
      if (d.offPeakSharePct >= 30) smartCount += 1;

      if (metric === "offpeak") {
        const level =
          d.offPeakSharePct >= 50
            ? 4
            : d.offPeakSharePct >= 38
              ? 3
              : d.offPeakSharePct >= 26
                ? 2
                : d.offPeakSharePct >= 15
                  ? 1
                  : 0;
        return {
          date: d.date,
          count: d.offPeakSharePct,
          level,
        };
      }

      const norm = (d.totalPence - minSpend) / spendSpan;
      const level =
        norm >= 0.8 ? 4 : norm >= 0.6 ? 3 : norm >= 0.4 ? 2 : norm >= 0.2 ? 1 : 0;
      return {
        date: d.date,
        count: Math.round(d.totalPence),
        level,
      };
    });

    return {
      calendarData: mapped,
      smartDaysCount: smartCount,
      avgDailyPence: Math.round(totalPenceSum / dailyActivity.length),
    };
  }, [dailyActivity, metric]);

  if (calendarData.length === 0) return null;

  const activePoint = hoveredDate ? byDate.get(hoveredDate) ?? null : null;

  return (
    <section
      aria-labelledby="trends-heatmap-heading"
      className="dashboard-card p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2
            id="trends-heatmap-heading"
            className="text-base font-semibold text-[var(--ink-primary)]"
          >
            365-day energy activity
          </h2>
          <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
            {metric === "offpeak"
              ? `${smartDaysCount} smart-shift days (30%+ off-peak) across the past year`
              : `Average daily spend ${formatPounds(avgDailyPence)}/day — spot seasonal heating peaks`}
          </p>
        </div>

        <div
          className="inline-flex shrink-0 self-start rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-xs"
          role="tablist"
          aria-label="Heatmap metric"
        >
          <button
            type="button"
            role="tab"
            aria-selected={metric === "offpeak"}
            onClick={() => setMetric("offpeak")}
            className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
              metric === "offpeak"
                ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs"
                : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            }`}
          >
            Off-Peak %
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={metric === "spend"}
            onClick={() => setMetric("spend")}
            className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
              metric === "spend"
                ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs"
                : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            }`}
          >
            Daily Spend (£)
          </button>
        </div>
      </div>

      <div
        className="w-full overflow-x-auto pb-1"
        onMouseLeave={() => setHoveredDate(null)}
      >
        <ActivityCalendar
          data={calendarData}
          colorScheme={theme}
          theme={metric === "offpeak" ? OFFPEAK_THEME : SPEND_THEME}
          blockSize={13}
          blockMargin={3}
          blockRadius={3}
          fontSize={11}
          showWeekdayLabels={["mon", "wed", "fri"]}
          showTotalCount={false}
          showColorLegend={true}
          labels={{
            legend: {
              less: metric === "offpeak" ? "Lower shift" : "Lighter £",
              more: metric === "offpeak" ? "Higher shift" : "Heavier £",
            },
          }}
          renderBlock={(block, activity) =>
            cloneElement(block, {
              onMouseEnter: () => setHoveredDate(activity.date),
              onFocus: () => setHoveredDate(activity.date),
              style: { cursor: "pointer" },
            })
          }
        />
      </div>

      <div className="border-t border-[var(--border-subtle)] pt-3 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums min-h-[24px]">
        {activePoint ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[var(--ink-primary)] font-medium">
            <span>{formatHumanDate(activePoint.date)}</span>
            <span className="text-[var(--offpeak)]">
              {activePoint.offPeakSharePct}% off-peak
            </span>
            <span>{formatPounds(activePoint.totalPence)}</span>
            <span className="text-[var(--ink-muted)]">
              {activePoint.totalKwh.toFixed(1)} kWh
            </span>
          </div>
        ) : (
          <span className="text-[var(--ink-muted)]">
            Hover any square to inspect that day&apos;s off-peak share, spend, and kWh
          </span>
        )}
      </div>
    </section>
  );
}
