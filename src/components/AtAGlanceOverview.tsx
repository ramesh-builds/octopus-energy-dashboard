"use client";

import { useState } from "react";
import {
  ArrowUpRight,
  Award,
  Clock,
  Coffee,
  Flame,
  Info,
  Leaf,
  Lightbulb,
  Sparkles,
  Zap,
} from "lucide-react";
import { ScoreExplainerDialog } from "./ScoreExplainerDialog";
import {
  compareToBenchmark,
  getSeasonalOfgemBenchmark,
  OFGEM_PROFILES,
  type HouseholdSize,
} from "@/lib/octopus/ofgem";
import { formatPounds } from "@/lib/octopus/tariffs";
import type { DashboardPayload } from "@/lib/octopus/types";

export type DashboardTab =
  | "overview"
  | "electricity"
  | "gas"
  | "trends"
  | "benchmark"
  | "insights";

interface AtAGlanceOverviewProps {
  data: DashboardPayload;
  householdSize: HouseholdSize;
  hasEv: boolean;
  onNavigateTab: (tab: DashboardTab) => void;
}

function getFunSavingsEquivalent(savedPence: number): string {
  const pounds = savedPence / 100;
  if (pounds >= 18) {
    const pizzas = Math.max(1, Math.round(pounds / 12));
    return `about ${pizzas} takeaway ${pizzas === 1 ? "pizza" : "pizzas"}`;
  }
  if (pounds >= 7) {
    const coffees = Math.max(2, Math.round(pounds / 3.8));
    return `about ${coffees} flat whites`;
  }
  if (pounds >= 3.5) {
    return "a free artisan coffee";
  }
  return "a small treat each week";
}

function getScoreTier(score: number): string {
  if (score >= 85) return "Eco Champ";
  if (score >= 70) return "Smart Saver";
  if (score >= 55) return "Steady Home";
  return "Room to Save";
}

export function AtAGlanceOverview({
  data,
  householdSize,
  hasEv,
  onNavigateTab,
}: AtAGlanceOverviewProps) {
  const [explainerOpen, setExplainerOpen] = useState(false);
  const [activeWaveIdx, setActiveWaveIdx] = useState<number | null>(null);

  const weekSnap = data.snapshots.week;
  const yearSnap = data.snapshots.year;

  const offPeakSavedPence = Math.max(
    0,
    weekSnap.elecOffPeakKwh *
      (data.tariff.standardRatePence - data.tariff.offPeakRatePence)
  );

  const lightestDay = data.last7Days.reduce(
    (best, d) => (d.totalPence < best.totalPence ? d : best),
    data.last7Days[0]
  );

  const smartDaysCount = data.last7Days.filter(
    (d) => d.offPeakSharePct >= 30
  ).length;

  const weekBench = getSeasonalOfgemBenchmark(
    householdSize,
    "week",
    data.currentMonthIndex,
    hasEv
  );
  const yearBench = getSeasonalOfgemBenchmark(
    householdSize,
    "year",
    data.currentMonthIndex,
    hasEv
  );

  const elecCompare = compareToBenchmark(yearSnap.elecKwh, yearBench.elecKwh);
  const gasCompare = compareToBenchmark(yearSnap.gasKwh, yearBench.gasKwh);

  const offPeakRingPct = Math.min(
    100,
    Math.max(12, Math.round((weekSnap.elecOffPeakSharePct / 55) * 100))
  );
  const gasRingPct = Math.min(
    100,
    Math.max(18, Math.round(75 - gasCompare.diffPct * 1.1))
  );
  const streakRingPct = Math.min(
    100,
    Math.max(
      15,
      Math.round((smartDaysCount / Math.max(data.last7Days.length, 1)) * 100)
    )
  );

  const homeScore = Math.min(
    99,
    Math.max(
      25,
      Math.round(offPeakRingPct * 0.4 + gasRingPct * 0.35 + streakRingPct * 0.25)
    )
  );

  const co2SavedKgWeek = Math.round(
    (weekBench.elecKwh - weekSnap.elecKwh) * 0.207 +
      (weekBench.gasKwh - weekSnap.gasKwh) * 0.183
  );
  const treesEquivalentYear = Math.max(
    1,
    Math.round((Math.max(co2SavedKgWeek, 0) * 52) / 21)
  );

  const r1 = 68;
  const r2 = 52;
  const r3 = 36;
  const c1 = 2 * Math.PI * r1;
  const c2 = 2 * Math.PI * r2;
  const c3 = 2 * Math.PI * r3;

  const dayKwhList = data.last7Days.map(
    (d) => d.elecOffPeakKwh + d.elecPeakKwh + d.gasKwh
  );
  const maxDayKwh = Math.max(...dayKwhList, 1);
  const minDayKwh = Math.min(...dayKwhList, 0);
  const rangeKwh = Math.max(maxDayKwh - minDayKwh, 5);

  const wavePoints = dayKwhList.map((val, idx) => {
    const x =
      dayKwhList.length > 1 ? (idx / (dayKwhList.length - 1)) * 280 + 10 : 150;
    const normalized = (val - minDayKwh) / rangeKwh;
    const y = 62 - normalized * 46;
    return { x, y, day: data.last7Days[idx], val };
  });

  const linePath = wavePoints
    .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(" ");
  const areaPath = `${linePath} L${wavePoints[wavePoints.length - 1].x.toFixed(1)},74 L${wavePoints[0].x.toFixed(1)},74 Z`;

  const inspectedWave =
    activeWaveIdx !== null && wavePoints[activeWaveIdx]
      ? wavePoints[activeWaveIdx]
      : null;

  const topInsight = data.insights?.items?.[0] ?? null;
  const totalInsightsCount = data.insights?.items?.length ?? 0;

  return (
    <div className="space-y-5">
      {/* 1. Hero: Home Energy Rings + 7-Day Rhythm Wave */}
      <section
        aria-label="Home energy score and rings"
        className="grid grid-cols-1 lg:grid-cols-12 gap-5"
      >
        {/* Left: Activity Rings Card */}
        <div className="dashboard-card p-5 sm:p-6 lg:col-span-7 flex flex-col sm:flex-row items-center gap-6">
          <div className="relative shrink-0">
            <svg
              viewBox="0 0 164 164"
              className="w-40 h-40 sm:w-44 sm:h-44"
              role="img"
              aria-label={`Home Energy Score ${homeScore} out of 100`}
            >
              {/* Outer Ring: Off-Peak Shift */}
              <circle
                cx="82"
                cy="82"
                r={r1}
                fill="none"
                stroke="var(--offpeak-bg)"
                strokeWidth="12"
              />
              <circle
                cx="82"
                cy="82"
                r={r1}
                fill="none"
                stroke="var(--offpeak)"
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={c1.toFixed(1)}
                strokeDashoffset={(c1 * (1 - offPeakRingPct / 100)).toFixed(1)}
                transform="rotate(-90 82 82)"
              />

              {/* Middle Ring: Gas Efficiency */}
              <circle
                cx="82"
                cy="82"
                r={r2}
                fill="none"
                stroke="var(--gas-bg)"
                strokeWidth="12"
              />
              <circle
                cx="82"
                cy="82"
                r={r2}
                fill="none"
                stroke="var(--gas)"
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={c2.toFixed(1)}
                strokeDashoffset={(c2 * (1 - gasRingPct / 100)).toFixed(1)}
                transform="rotate(-90 82 82)"
              />

              {/* Inner Ring: Smart Days Streak */}
              <circle
                cx="82"
                cy="82"
                r={r3}
                fill="none"
                stroke="var(--amber-track)"
                strokeWidth="12"
              />
              <circle
                cx="82"
                cy="82"
                r={r3}
                fill="none"
                stroke="var(--amber-ring)"
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={c3.toFixed(1)}
                strokeDashoffset={(c3 * (1 - streakRingPct / 100)).toFixed(1)}
                transform="rotate(-90 82 82)"
              />

              <text
                x="82"
                y="81"
                textAnchor="middle"
                fontSize="24"
                fontWeight="700"
                fill="var(--ink-primary)"
                className="tabular-nums"
              >
                {homeScore}
              </text>
              <text
                x="82"
                y="95"
                textAnchor="middle"
                fontSize="9.5"
                fontWeight="500"
                fill="var(--ink-muted)"
              >
                SCORE
              </text>
            </svg>
          </div>

          <div className="flex-1 min-w-0 space-y-3 w-full">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--offpeak-bg)] text-[var(--offpeak)] border border-[var(--offpeak-border)] px-2.5 py-0.5 text-xs font-semibold">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  {getScoreTier(homeScore)}
                </span>
                <span className="text-xs text-[var(--ink-muted)]">Last 7 days</span>
              </div>

              <button
                type="button"
                onClick={() => setExplainerOpen(true)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <Info className="h-3.5 w-3.5" aria-hidden="true" />
                How is this scored?
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-[var(--ink-secondary)]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--offpeak)] shrink-0" />
                  Off-peak electricity shift
                </span>
                <span className="font-semibold tabular-nums text-[var(--ink-primary)]">
                  {weekSnap.elecOffPeakSharePct}%{" "}
                  <span className="font-normal text-[var(--ink-muted)]">/ 55% goal</span>
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-[var(--ink-secondary)]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--gas)] shrink-0" />
                  Gas vs. {OFGEM_PROFILES[householdSize].label} UK home
                </span>
                <span className="font-semibold tabular-nums text-[var(--ink-primary)]">
                  {gasCompare.diffPct <= 0
                    ? `${Math.abs(gasCompare.diffPct)}% leaner`
                    : `${gasCompare.diffPct}% higher`}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-[var(--ink-secondary)]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--amber-ring)] shrink-0" />
                  Smart-shift days this week
                </span>
                <span className="font-semibold tabular-nums text-[var(--ink-primary)]">
                  {smartDaysCount} of {data.last7Days.length} days
                </span>
              </div>
            </div>

            {/* Fun everyday equivalent banner */}
            <div className="rounded-xl bg-[var(--offpeak-bg)] border border-[var(--offpeak-border)] px-3.5 py-2.5 flex items-center gap-2.5 text-xs">
              <Coffee className="h-4 w-4 text-[var(--offpeak)] shrink-0" aria-hidden="true" />
              <span className="text-[var(--ink-secondary)]">
                Off-peak usage saved{" "}
                <strong className="text-[var(--ink-primary)] tabular-nums">
                  {formatPounds(offPeakSavedPence)}
                </strong>{" "}
                this week — {getFunSavingsEquivalent(offPeakSavedPence)}.
              </span>
            </div>
          </div>
        </div>

        {/* Right: 7-Day Home Rhythm Wave + Week-over-Week + Lightest Day */}
        <div className="dashboard-card p-5 sm:p-6 lg:col-span-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-[var(--ink-muted)]">
                  Your 7-day energy rhythm
                </span>
                {data.weekOverWeekKwhPct !== null ? (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                      data.weekOverWeekKwhPct <= 0
                        ? "bg-[var(--offpeak-bg)] text-[var(--offpeak)]"
                        : "bg-[var(--peak-bg)] text-[var(--peak)]"
                    }`}
                  >
                    {data.weekOverWeekKwhPct === 0
                      ? "Same as last week"
                      : data.weekOverWeekKwhPct < 0
                        ? `${Math.abs(data.weekOverWeekKwhPct)}% less vs last week`
                        : `+${data.weekOverWeekKwhPct}% vs last week`}
                  </span>
                ) : null}
              </div>

              <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                <span className="text-2xl font-semibold text-[var(--ink-primary)]">
                  {Math.round(weekSnap.elecKwh + weekSnap.gasKwh)} kWh
                </span>
                <span className="text-xs text-[var(--ink-muted)]">
                  ({formatPounds(weekSnap.totalPence)} real meter total)
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab("trends")}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--offpeak)] hover:underline cursor-pointer shrink-0"
            >
              Trends
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-[11px] min-h-[20px] tabular-nums">
              {inspectedWave ? (
                <span className="rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 font-semibold text-[var(--ink-primary)]">
                  {inspectedWave.day.dayLabel} {inspectedWave.day.shortDate}:{" "}
                  {Math.round(inspectedWave.val)} kWh ·{" "}
                  {formatPounds(inspectedWave.day.totalPence)}
                </span>
              ) : (
                <span className="text-[var(--ink-muted)]">
                  Hover or tap a day to inspect
                </span>
              )}
            </div>
            <svg
              viewBox="0 0 300 76"
              className="w-full h-20"
              role="img"
              aria-label="7-day home energy rhythm curve"
              onMouseLeave={() => setActiveWaveIdx(null)}
            >
              <defs>
                <linearGradient id="rhythmFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--offpeak)" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="var(--offpeak)" stopOpacity="0.01" />
                </linearGradient>
              </defs>
              <path d={areaPath} fill="url(#rhythmFill)" />
              <path
                d={linePath}
                fill="none"
                stroke="var(--offpeak)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {wavePoints.map((pt, idx) => {
                const isBest = pt.day.date === lightestDay.date;
                const isActive = activeWaveIdx === idx;
                const dotColor = isBest ? "var(--amber-ring)" : "var(--offpeak)";
                return (
                  <g
                    key={pt.day.date}
                    className="cursor-pointer"
                    onMouseEnter={() => setActiveWaveIdx(idx)}
                    onClick={() =>
                      setActiveWaveIdx((prev) => (prev === idx ? null : idx))
                    }
                  >
                    {isActive ? (
                      <circle
                        cx={pt.x.toFixed(1)}
                        cy={pt.y.toFixed(1)}
                        r="9"
                        fill={dotColor}
                        opacity="0.22"
                      />
                    ) : null}
                    <circle
                      cx={pt.x.toFixed(1)}
                      cy={pt.y.toFixed(1)}
                      r="12"
                      fill="transparent"
                    />
                    <circle
                      cx={pt.x.toFixed(1)}
                      cy={pt.y.toFixed(1)}
                      r={isActive ? 5.5 : isBest ? 4.5 : 3.5}
                      fill={dotColor}
                      stroke="var(--bg-surface)"
                      strokeWidth="1.5"
                    />
                  </g>
                );
              })}
            </svg>
            <div className="flex justify-between text-[11px] text-[var(--ink-muted)] px-1">
              {data.last7Days.map((d, idx) => {
                const isActive = activeWaveIdx === idx;
                const isBest = d.date === lightestDay.date;
                return (
                  <button
                    key={d.date}
                    type="button"
                    onMouseEnter={() => setActiveWaveIdx(idx)}
                    onFocus={() => setActiveWaveIdx(idx)}
                    onBlur={() => setActiveWaveIdx(null)}
                    onClick={() =>
                      setActiveWaveIdx((prev) => (prev === idx ? null : idx))
                    }
                    className={`rounded px-1 py-0.5 transition-colors cursor-pointer ${
                      isActive || isBest
                        ? "font-semibold text-[var(--ink-primary)]"
                        : "hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    {d.dayLabel}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-2 text-[var(--ink-secondary)]">
              <Award className="h-4 w-4 text-[var(--amber-ring)] shrink-0" aria-hidden="true" />
              Lightest day:{" "}
              <strong className="text-[var(--ink-primary)]">
                {lightestDay.dayLabel} {lightestDay.shortDate}
              </strong>
            </span>
            <span className="font-semibold tabular-nums text-[var(--offpeak)]">
              {formatPounds(lightestDay.totalPence)}
            </span>
          </div>
        </div>
      </section>

      {/* 2. Four Real-Meter Highlight Cards */}
      <section
        aria-label="Real smart meter highlights"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <button
          type="button"
          onClick={() => onNavigateTab("electricity")}
          className="dashboard-card p-4 text-left hover:border-[var(--border-strong)] transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              Electricity (7d)
            </span>
            <ArrowUpRight className="h-3.5 w-3.5 opacity-60 group-hover:opacity-100" aria-hidden="true" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2 tabular-nums">
            <span className="text-2xl font-semibold text-[var(--ink-primary)]">
              {Math.round(weekSnap.elecKwh)} kWh
            </span>
            <span className="text-xs font-medium text-[var(--ink-muted)]">
              {formatPounds(weekSnap.elecCostPence)}
            </span>
          </div>
          <div className="mt-1 text-xs font-medium text-[var(--offpeak)] tabular-nums">
            {weekSnap.elecOffPeakSharePct}% on cheap off-peak
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab("gas")}
          className="dashboard-card p-4 text-left hover:border-[var(--border-strong)] transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              Gas heating (7d)
            </span>
            <ArrowUpRight className="h-3.5 w-3.5 opacity-60 group-hover:opacity-100" aria-hidden="true" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2 tabular-nums">
            <span className="text-2xl font-semibold text-[var(--ink-primary)]">
              {Math.round(weekSnap.gasKwh)} kWh
            </span>
            <span className="text-xs font-medium text-[var(--ink-muted)]">
              {formatPounds(weekSnap.gasCostPence)}
            </span>
          </div>
          <div className="mt-1 text-xs font-medium text-[var(--gas)] tabular-nums">
            {Math.round(weekSnap.gasKwh / 7)} kWh/day average
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab("trends")}
          className="dashboard-card p-4 text-left hover:border-[var(--border-strong)] transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Busiest home hours
            </span>
            <ArrowUpRight className="h-3.5 w-3.5 opacity-60 group-hover:opacity-100" aria-hidden="true" />
          </div>
          <div className="mt-1.5 text-2xl font-semibold text-[var(--ink-primary)]">
            {data.patterns.peakCost.label}
          </div>
          <div className="mt-1 text-xs font-medium text-[var(--peak)] tabular-nums">
            {data.patterns.peakCost.busiestTwoHourLabel} ({data.patterns.peakCost.sharePct}% of spend)
          </div>
        </button>

        <div className="dashboard-card p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <Leaf className="h-3.5 w-3.5" aria-hidden="true" />
                Carbon &amp; UK standing
              </span>
              <button
                type="button"
                onClick={() => setExplainerOpen(true)}
                aria-label="How carbon is calculated"
                title="How carbon is calculated"
                className="rounded p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <Info className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="mt-1.5 text-xl font-semibold text-[var(--ink-primary)] tabular-nums leading-snug">
              {co2SavedKgWeek > 0
                ? `~${treesEquivalentYear} trees/yr saved`
                : `${elecCompare.diffPct <= 0 ? Math.abs(elecCompare.diffPct) + "% leaner elec" : "See UK compare"}`}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab("benchmark")}
            className="mt-1 inline-flex items-center gap-1 text-xs text-[var(--offpeak)] font-medium hover:underline cursor-pointer self-start"
          >
            Compare with UK {OFGEM_PROFILES[householdSize].label} home
            <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* 3. One-Line Top Insight Strip linking to Insights tab */}
      {topInsight ? (
        <section
          aria-label="Top energy recommendation"
          className="rounded-2xl border border-[var(--peak-border)] bg-[var(--peak-bg)] px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 text-xs"
        >
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            <Lightbulb
              className="h-4 w-4 text-[var(--peak)] shrink-0 mt-0.5 sm:mt-0"
              aria-hidden="true"
            />
            <span className="text-[var(--ink-primary)] leading-relaxed">
              <strong className="text-[var(--peak)]">Top tip:</strong>{" "}
              {topInsight.title} —{" "}
              <span className="font-semibold tabular-nums">
                {topInsight.impactLabel}
              </span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab("insights")}
            className="inline-flex items-center gap-1 font-semibold text-[var(--offpeak)] hover:underline cursor-pointer shrink-0 self-start sm:self-center"
          >
            View all {totalInsightsCount} insights
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </section>
      ) : null}

      <ScoreExplainerDialog
        open={explainerOpen}
        onClose={() => setExplainerOpen(false)}
        homeScore={homeScore}
        offPeakSharePct={weekSnap.elecOffPeakSharePct}
        offPeakRingPct={offPeakRingPct}
        gasDiffPct={gasCompare.diffPct}
        gasRingPct={gasRingPct}
        smartDaysCount={smartDaysCount}
        totalDays={data.last7Days.length}
        streakRingPct={streakRingPct}
        weekElecKwh={weekSnap.elecKwh}
        weekGasKwh={weekSnap.gasKwh}
        benchElecKwh={weekBench.elecKwh}
        benchGasKwh={weekBench.gasKwh}
        co2SavedKgWeek={co2SavedKgWeek}
        treesEquivalentYear={treesEquivalentYear}
        householdLabel={OFGEM_PROFILES[householdSize].label}
      />
    </div>
  );
}
