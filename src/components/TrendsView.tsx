"use client";

import { useState } from "react";
import { Check, Clock, Flame, Pencil, Zap } from "lucide-react";
import {
  formatMinuteClock,
  formatPenceOrPounds,
  formatPounds,
} from "@/lib/octopus/tariffs";
import type {
  DashboardPayload,
  DaySummary,
  PeriodBarPoint,
  PeriodSnapshot,
  SnapshotPeriod,
} from "@/lib/octopus/types";

interface TrendsViewProps {
  data: DashboardPayload;
  period: SnapshotPeriod;
  onChangePeriod: (period: SnapshotPeriod) => void;
  snapshot: PeriodSnapshot;
  selectedDay: DaySummary;
  onSelectDate: (date: string) => void;
  directDebitPounds: number;
  onChangeDirectDebit: (pounds: number) => void;
}

type FuelKey = "offpeak" | "peak" | "gas" | "standing";
type PatternMetric = "cost" | "elec" | "gas";

const PERIOD_TABS: Array<{ id: SnapshotPeriod; label: string }> = [
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
  { id: "year", label: "Year" },
];

const MONTH_SHORT_NAMES = [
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

function getBarMetricValue(
  bar: PeriodBarPoint,
  unit: "cost" | "kwh",
  fuels: Record<FuelKey, boolean>
): number {
  let sum = 0;
  if (fuels.offpeak) sum += unit === "cost" ? bar.elecOffPeakPence : bar.elecOffPeakKwh;
  if (fuels.peak) sum += unit === "cost" ? bar.elecPeakPence : bar.elecPeakKwh;
  if (fuels.gas) sum += unit === "cost" ? bar.gasPence : bar.gasKwh;
  if (unit === "cost" && fuels.standing) sum += bar.standingPence;
  return sum;
}

function formatCompactCost(pence: number): string {
  if (pence >= 10000) return `£${Math.round(pence / 100)}`;
  return formatPounds(pence);
}

export function TrendsView({
  data,
  period,
  onChangePeriod,
  snapshot,
  selectedDay,
  onSelectDate,
  directDebitPounds,
  onChangeDirectDebit,
}: TrendsViewProps) {
  const [unit, setUnit] = useState<"cost" | "kwh">("cost");
  const [fuels, setFuels] = useState<Record<FuelKey, boolean>>({
    offpeak: true,
    peak: true,
    gas: true,
    standing: true,
  });
  const [dayView, setDayView] = useState<"slots" | "buckets">("slots");
  const [hoveredSlotIdx, setHoveredSlotIdx] = useState<number | null>(null);
  const [patternMetric, setPatternMetric] = useState<PatternMetric>("cost");
  const [editingDebit, setEditingDebit] = useState(false);
  const [debitDraft, setDebitDraft] = useState(String(directDebitPounds));

  const toggleFuel = (key: FuelKey) => {
    setFuels((prev) => {
      const relevantKeys: FuelKey[] =
        unit === "cost"
          ? ["offpeak", "peak", "gas", "standing"]
          : ["offpeak", "peak", "gas"];
      const activeCount = relevantKeys.filter((k) => prev[k]).length;
      if (prev[key] && activeCount <= 1) return prev;
      return { ...prev, [key]: !prev[key] };
    });
  };

  const saveDebit = () => {
    const parsed = Number(debitDraft);
    if (Number.isFinite(parsed) && parsed >= 20 && parsed <= 2000) {
      onChangeDirectDebit(parsed);
    } else {
      setDebitDraft(String(directDebitPounds));
    }
    setEditingDebit(false);
  };

  // Filtered bar totals & stats
  const barValues = snapshot.bars.map((b) => getBarMetricValue(b, unit, fuels));
  const filteredTotal = barValues.reduce((acc, v) => acc + v, 0);
  const barCount = Math.max(snapshot.bars.length, 1);
  const avgVal = filteredTotal / barCount;
  const maxVal = Math.max(...barValues, 1);
  const avgBottomPct = Math.min(92, Math.max(8, (avgVal / maxVal) * 100));

  let peakBarIdx = 0;
  for (let i = 1; i < barValues.length; i++) {
    if (barValues[i] > barValues[peakBarIdx]) peakBarIdx = i;
  }
  const peakBar = snapshot.bars[peakBarIdx];
  const peakBarValue = barValues[peakBarIdx] ?? 0;

  const isCompactBars = period === "year" || snapshot.bars.length > 7;
  const periodDeltaPct =
    period === "week"
      ? data.weekOverWeekKwhPct
      : period === "month"
        ? data.insights?.monthChangePct ?? null
        : null;

  const periodDeltaCaption =
    period === "week"
      ? "vs prior 7 days (kWh)"
      : period === "month" && data.insights?.prevMonthLabel
        ? `vs ${data.insights.prevMonthLabel}`
        : snapshot.subtitle;

  const unitPerBarLabel =
    period === "week" ? "/day" : period === "month" ? "/wk" : "/mo";

  // Selected day stats for inline inspector
  const dayDiffPence = selectedDay.totalPence - data.sevenDayAvgPence;
  const isDayCheaper = dayDiffPence <= 0;
  const maxSlotPence = Math.max(
    ...selectedDay.slots.map((s) => s.elecCostPence + s.gasCostPence),
    5
  );
  const activeSlot =
    hoveredSlotIdx !== null ? selectedDay.slots[hoveredSlotIdx] : null;

  // Monthly Direct Debit cumulative curve math
  const budgetPence = directDebitPounds * 100;
  const projectedDiffPence = data.projectedMonthPence - budgetPence;
  const isOnTrack = projectedDiffPence <= 0;
  const monthLabel =
    MONTH_SHORT_NAMES[data.currentMonthIndex % 12] ?? "This month";
  const progressRatio = Math.min(
    1,
    Math.max(0.05, data.daysElapsedInMonth / Math.max(data.daysInMonth, 1))
  );

  // SVG coordinate system for cumulative curve (viewBox 0 0 320 104)
  const chartLeft = 8;
  const chartRight = 308;
  const chartTop = 14;
  const chartBottom = 86;
  const chartMaxPence = Math.max(
    budgetPence * 1.12,
    data.projectedMonthPence * 1.08,
    data.monthToDatePence * 1.12,
    1000
  );
  const toY = (pence: number) =>
    chartBottom - (pence / chartMaxPence) * (chartBottom - chartTop);
  const todayX = chartLeft + progressRatio * (chartRight - chartLeft);
  const todayY = toY(data.monthToDatePence);
  const projEndY = toY(data.projectedMonthPence);
  const budgetEndY = toY(budgetPence);
  const midX = chartLeft + (todayX - chartLeft) * 0.52;
  const midY = chartBottom - (chartBottom - todayY) * 0.46;

  // Fuel share breakdown for compact pills under budget curve
  const snapshotTotalPence = Math.max(snapshot.totalPence, 1);
  const elecSharePct = Math.round(
    ((snapshot.elecCostPence + snapshot.elecStandingPence) / snapshotTotalPence) *
      100
  );
  const gasSharePct = Math.max(0, 100 - elecSharePct);

  // Usage patterns active highlight
  const patterns = data.patterns;
  const activePeak =
    patternMetric === "cost"
      ? patterns.peakCost
      : patternMetric === "elec"
        ? patterns.peakElec
        : patterns.peakGas;

  const patternAccentVar =
    patternMetric === "elec"
      ? "var(--offpeak)"
      : patternMetric === "gas"
        ? "var(--gas)"
        : "var(--peak)";

  const fuelFilterItems: Array<{
    key: FuelKey;
    label: string;
    color: string;
  }> = [
    { key: "offpeak", label: "Off-peak", color: "var(--offpeak)" },
    { key: "peak", label: "Day/peak", color: "var(--peak)" },
    { key: "gas", label: "Gas", color: "var(--gas)" },
    ...(unit === "cost"
      ? [{ key: "standing" as const, label: "Standing", color: "var(--standing)" }]
      : []),
  ];

  return (
    <div className="space-y-5">
      {/* 1. Unified 4-KPI Trend Strip */}
      <section
        aria-label="Trend summary metrics"
        className="dashboard-card p-4 sm:p-5 grid grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-0 lg:divide-x lg:divide-[var(--border-subtle)]"
      >
        {/* KPI 1: Period Total + Delta */}
        <div className="lg:pr-5">
          <div className="text-xs text-[var(--ink-muted)]">
            {period === "week"
              ? "7-day"
              : period === "month"
                ? "Monthly"
                : "12-month"}{" "}
            {unit === "cost" ? "spend" : "energy"}
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-2 tabular-nums">
            <span className="text-2xl font-semibold tracking-tight text-[var(--ink-primary)]">
              {unit === "cost"
                ? formatCompactCost(filteredTotal)
                : `${Math.round(filteredTotal).toLocaleString()} kWh`}
            </span>
            {periodDeltaPct !== null ? (
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  periodDeltaPct <= 0
                    ? "bg-[var(--offpeak-bg)] text-[var(--offpeak)]"
                    : "bg-[var(--peak-bg)] text-[var(--peak)]"
                }`}
              >
                {periodDeltaPct <= 0 ? "↓" : "↑"} {Math.abs(periodDeltaPct)}%
              </span>
            ) : null}
          </div>
          <div className="mt-0.5 text-xs text-[var(--ink-muted)] truncate">
            {periodDeltaCaption}
          </div>
        </div>

        {/* KPI 2: Period Average + Peak Bar */}
        <div className="lg:px-5">
          <div className="text-xs text-[var(--ink-muted)]">
            {period === "week"
              ? "Daily average"
              : period === "month"
                ? "Weekly average"
                : "Monthly average"}
          </div>
          <div className="mt-1 flex items-baseline gap-1 tabular-nums">
            <span className="text-2xl font-semibold tracking-tight text-[var(--ink-primary)]">
              {unit === "cost"
                ? formatCompactCost(avgVal)
                : `${Math.round(avgVal)} kWh`}
            </span>
            <span className="text-xs text-[var(--ink-muted)]">
              {unitPerBarLabel}
            </span>
          </div>
          {peakBar ? (
            <div className="mt-0.5 text-xs text-[var(--ink-muted)] tabular-nums truncate">
              Peak: {peakBar.label}{" "}
              {unit === "cost"
                ? formatCompactCost(peakBarValue)
                : `${Math.round(peakBarValue)} kWh`}
            </div>
          ) : null}
        </div>

        {/* KPI 3: Off-Peak Shift */}
        <div className="lg:px-5 pt-2 lg:pt-0 border-t lg:border-t-0 border-[var(--border-subtle)]">
          <div className="text-xs text-[var(--ink-muted)]">
            Off-peak elec shift
          </div>
          <div className="mt-1 flex items-baseline gap-2 tabular-nums">
            <span className="text-2xl font-semibold tracking-tight text-[var(--offpeak)]">
              {snapshot.elecOffPeakSharePct}%
            </span>
            <span className="text-xs text-[var(--ink-muted)]">
              {snapshot.elecOffPeakSharePct >= 55 ? "On target" : "55% goal"}
            </span>
          </div>
          <div className="mt-0.5 text-xs text-[var(--ink-muted)] truncate">
            Most elec runs {patterns.peakElec.label.toLowerCase()} (
            {patterns.peakElec.sharePct}%)
          </div>
        </div>

        {/* KPI 4: Monthly Direct Debit Pace */}
        <div className="lg:pl-5 pt-2 lg:pt-0 border-t lg:border-t-0 border-[var(--border-subtle)]">
          <div className="flex items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
            <span>{monthLabel} DD pace</span>
            <span className="tabular-nums">£{directDebitPounds}/mo</span>
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-1.5 tabular-nums">
            <span
              className={`text-2xl font-semibold tracking-tight ${
                isOnTrack ? "text-[var(--offpeak)]" : "text-[var(--peak)]"
              }`}
            >
              {formatCompactCost(data.projectedMonthPence)}
            </span>
            <span
              className={`text-xs font-medium ${
                isOnTrack ? "text-[var(--offpeak)]" : "text-[var(--peak)]"
              }`}
            >
              {isOnTrack
                ? `${formatCompactCost(Math.abs(projectedDiffPence))} under`
                : `+${formatCompactCost(projectedDiffPence)} proj.`}
            </span>
          </div>
          <div className="mt-0.5 text-xs text-[var(--ink-muted)] tabular-nums">
            {formatPounds(data.monthToDatePence)} spent · Day{" "}
            {data.daysElapsedInMonth}/{data.daysInMonth}
          </div>
        </div>
      </section>

      {/* 2. Hero Trend Chart + Inline Attached Day Inspector */}
      <section
        aria-labelledby="trends-chart-heading"
        className="dashboard-card p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2
              id="trends-chart-heading"
              className="text-base font-semibold text-[var(--ink-primary)]"
            >
              {snapshot.title} — Electricity vs. Gas
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
              Toggle fuel pills to isolate a series
              {period === "week"
                ? " · Select any day bar to inspect its hourly breakdown below"
                : ""}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            {/* Week / Month / Year Switcher */}
            <div
              className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-xs"
              role="tablist"
              aria-label="Trend timeframe"
            >
              {PERIOD_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={period === tab.id}
                  onClick={() => onChangePeriod(tab.id)}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                    period === tab.id
                      ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Cost / Energy Switcher */}
            <div
              className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-xs"
              role="tablist"
              aria-label="Chart metric"
            >
              <button
                type="button"
                role="tab"
                aria-selected={unit === "cost"}
                onClick={() => setUnit("cost")}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                  unit === "cost"
                    ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                }`}
              >
                Cost (£)
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={unit === "kwh"}
                onClick={() => setUnit("kwh")}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                  unit === "kwh"
                    ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                }`}
              >
                Energy (kWh)
              </button>
            </div>
          </div>
        </div>

        {/* Interactive Fuel Filter Pills */}
        <div
          className="flex flex-wrap items-center gap-2 text-xs"
          role="group"
          aria-label="Filter fuel series"
        >
          {fuelFilterItems.map((item) => {
            const active = fuels[item.key];
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={active}
                onClick={() => toggleFuel(item.key)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium transition-opacity cursor-pointer ${
                  active
                    ? "border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--ink-primary)] opacity-100"
                    : "border-[var(--border-subtle)] bg-transparent text-[var(--ink-muted)] opacity-45 hover:opacity-75"
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Stacked Bars + Dashed Average Baseline */}
        <div className="relative pt-3 pb-1">
          {/* Average Baseline Overlay (aligned to the 144px / h-36 bar plot area) */}
          <div
            className="pointer-events-none absolute inset-x-0 flex items-center z-0"
            style={{
              bottom: `calc(46px + ${(avgBottomPct / 100) * 144}px)`,
            }}
            aria-hidden="true"
          >
            <div className="w-full border-t border-dashed border-[var(--ink-muted)]/55" />
            <span className="ml-2 shrink-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-[var(--ink-secondary)]">
              Avg{" "}
              {unit === "cost"
                ? formatCompactCost(avgVal)
                : `${Math.round(avgVal)} kWh`}
            </span>
          </div>

          <div
            className={`relative z-10 grid items-end ${
              isCompactBars
                ? "grid-cols-4 sm:grid-cols-6 lg:grid-cols-12 gap-1.5 sm:gap-2"
                : snapshot.bars.length === 4
                  ? "grid-cols-4 gap-3 sm:gap-6"
                  : "grid-cols-7 gap-1.5 sm:gap-3"
            }`}
            style={
              isCompactBars && snapshot.bars.length > 0 && snapshot.bars.length < 12
                ? {
                    gridTemplateColumns: `repeat(${snapshot.bars.length}, minmax(0, 1fr))`,
                  }
                : undefined
            }
          >
            {snapshot.bars.map((bar, idx) => {
              const isSelectable = Boolean(bar.selectableDate);
              const isSelected = Boolean(
                bar.selectableDate && bar.selectableDate === selectedDay.date
              );
              const totalVal = barValues[idx] ?? 0;
              const barHeightPct = Math.max(5, (totalVal / maxVal) * 100);
              const denom = Math.max(totalVal, 0.01);

              const offPeakVal = fuels.offpeak
                ? unit === "cost"
                  ? bar.elecOffPeakPence
                  : bar.elecOffPeakKwh
                : 0;
              const peakVal = fuels.peak
                ? unit === "cost"
                  ? bar.elecPeakPence
                  : bar.elecPeakKwh
                : 0;
              const gasVal = fuels.gas
                ? unit === "cost"
                  ? bar.gasPence
                  : bar.gasKwh
                : 0;
              const standingVal =
                unit === "cost" && fuels.standing ? bar.standingPence : 0;

              const topLabel =
                unit === "cost"
                  ? formatCompactCost(totalVal)
                  : `${Math.round(totalVal)}`;

              const barInner = (
                <>
                  <span
                    className={`font-semibold tabular-nums mb-2 ${
                      isCompactBars ? "text-[11px]" : "text-xs"
                    } ${
                      isSelected
                        ? "text-[var(--ink-primary)]"
                        : "text-[var(--ink-secondary)]"
                    }`}
                  >
                    {topLabel}
                    {unit === "kwh" && !isCompactBars ? (
                      <span className="text-[10px] font-normal text-[var(--ink-muted)]">
                        {" "}
                        kWh
                      </span>
                    ) : null}
                  </span>

                  <div
                    className={`h-36 w-full flex items-end ${
                      isCompactBars ? "max-w-[28px]" : "max-w-[44px]"
                    }`}
                  >
                    <div
                      style={{ height: `${barHeightPct}%` }}
                      className="w-full flex flex-col justify-end overflow-hidden rounded-t-md transition-colors"
                    >
                      {standingVal > 0 ? (
                        <div
                          style={{ height: `${(standingVal / denom) * 100}%` }}
                          className="w-full bg-[var(--standing)]"
                        />
                      ) : null}
                      {gasVal > 0 ? (
                        <div
                          style={{ height: `${(gasVal / denom) * 100}%` }}
                          className="w-full bg-[var(--gas)]"
                        />
                      ) : null}
                      {peakVal > 0 ? (
                        <div
                          style={{ height: `${(peakVal / denom) * 100}%` }}
                          className="w-full bg-[var(--peak)]"
                        />
                      ) : null}
                      {offPeakVal > 0 ? (
                        <div
                          style={{ height: `${(offPeakVal / denom) * 100}%` }}
                          className="w-full bg-[var(--offpeak)]"
                        />
                      ) : null}
                    </div>
                  </div>

                  <span
                    className={`mt-2 text-xs font-medium ${
                      isSelected
                        ? "text-[var(--ink-primary)]"
                        : "text-[var(--ink-secondary)]"
                    }`}
                  >
                    {bar.label}
                  </span>
                  <span className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                    {bar.subLabel}
                  </span>
                </>
              );

              if (isSelectable && bar.selectableDate) {
                return (
                  <button
                    key={bar.id}
                    type="button"
                    onClick={() => onSelectDate(bar.selectableDate!)}
                    aria-pressed={isSelected}
                    className={`flex flex-col items-center rounded-xl p-1.5 sm:p-2 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--offpeak)] ${
                      isSelected
                        ? "bg-[var(--bg-subtle)] ring-1 ring-[var(--offpeak)]"
                        : "hover:bg-[var(--bg-canvas)]/70"
                    }`}
                  >
                    {barInner}
                  </button>
                );
              }

              return (
                <div
                  key={bar.id}
                  className="flex flex-col items-center rounded-xl p-1.5"
                  title={`${bar.label} ${bar.subLabel}: ${formatPounds(bar.totalPence)}`}
                >
                  {barInner}
                </div>
              );
            })}
          </div>
        </div>

        {/* Inline Attached Day Inspector (Week view — directly below bars, zero scrolling!) */}
        {period === "week" ? (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-md bg-[var(--offpeak-bg)] px-2 py-0.5 font-semibold text-[var(--offpeak)]">
                  {selectedDay.date === data.yesterday.date
                    ? "Yesterday"
                    : "Selected day"}
                </span>
                <span className="text-sm font-semibold tabular-nums text-[var(--ink-primary)]">
                  {selectedDay.dayLabel} {selectedDay.shortDate} ·{" "}
                  {formatPounds(selectedDay.totalPence)}
                </span>
                <span
                  className={`font-medium tabular-nums ${
                    isDayCheaper ? "text-[var(--offpeak)]" : "text-[var(--peak)]"
                  }`}
                >
                  {Math.abs(dayDiffPence) < 3
                    ? "On 7-day avg"
                    : isDayCheaper
                      ? `${formatPenceOrPounds(Math.abs(dayDiffPence))} below avg`
                      : `${formatPenceOrPounds(dayDiffPence)} above avg`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                  Off-peak {formatPounds(selectedDay.elecOffPeakPence)} · Day{" "}
                  {formatPounds(selectedDay.elecPeakPence)} · Gas{" "}
                  {formatPounds(selectedDay.gasPence)}
                </span>

                <div
                  className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-[11px]"
                  role="tablist"
                  aria-label="Selected day detail view"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={dayView === "slots"}
                    onClick={() => setDayView("slots")}
                    className={`rounded-md px-2 py-0.5 font-medium cursor-pointer transition-colors ${
                      dayView === "slots"
                        ? "bg-[var(--bg-subtle)] text-[var(--ink-primary)]"
                        : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    Half-hourly
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={dayView === "buckets"}
                    onClick={() => setDayView("buckets")}
                    className={`rounded-md px-2 py-0.5 font-medium cursor-pointer transition-colors ${
                      dayView === "buckets"
                        ? "bg-[var(--bg-subtle)] text-[var(--ink-primary)]"
                        : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    Time of day
                  </button>
                </div>
              </div>
            </div>

            {dayView === "slots" ? (
              <div>
                <div className="flex items-center justify-between text-xs text-[var(--ink-muted)] mb-1.5 min-h-[18px] tabular-nums">
                  {activeSlot ? (
                    <span className="text-[var(--ink-primary)] font-medium">
                      {formatMinuteClock(activeSlot.minuteOfDay)} –{" "}
                      {formatMinuteClock(activeSlot.minuteOfDay + 30)}: Elec{" "}
                      {formatPenceOrPounds(activeSlot.elecCostPence)} (
                      {activeSlot.elecKwh.toFixed(2)} kWh @{" "}
                      {activeSlot.ratePence.toFixed(1)}p) · Gas{" "}
                      {formatPenceOrPounds(activeSlot.gasCostPence)}
                    </span>
                  ) : (
                    <span>Hover or tap any 30-minute bar to inspect spikes</span>
                  )}
                </div>

                <div
                  className="flex h-20 items-end gap-[2px]"
                  onMouseLeave={() => setHoveredSlotIdx(null)}
                >
                  {selectedDay.slots.map((slot, idx) => {
                    const total = slot.elecCostPence + slot.gasCostPence;
                    const heightPct = Math.max(6, (total / maxSlotPence) * 100);
                    const elecShare =
                      total > 0 ? (slot.elecCostPence / total) * 100 : 100;
                    const elecColor =
                      slot.kind === "offpeak"
                        ? "bg-[var(--offpeak)]"
                        : "bg-[var(--peak)]";
                    const isHovered = hoveredSlotIdx === idx;

                    return (
                      <button
                        key={slot.intervalStart}
                        type="button"
                        onMouseEnter={() => setHoveredSlotIdx(idx)}
                        onFocus={() => setHoveredSlotIdx(idx)}
                        onClick={() => setHoveredSlotIdx(idx)}
                        aria-label={`${formatMinuteClock(slot.minuteOfDay)} total ${formatPenceOrPounds(total)}`}
                        className={`flex-1 h-full flex items-end rounded-t-xs cursor-pointer focus:outline-none ${
                          isHovered ? "opacity-100" : "opacity-85 hover:opacity-100"
                        }`}
                      >
                        <span
                          style={{ height: `${heightPct}%` }}
                          className={`w-full flex flex-col justify-end overflow-hidden rounded-t-[2px] ${
                            isHovered ? "ring-1 ring-[var(--ink-primary)]" : ""
                          }`}
                        >
                          <span
                            style={{ height: `${100 - elecShare}%` }}
                            className="w-full bg-[var(--gas)]"
                          />
                          <span
                            style={{ height: `${elecShare}%` }}
                            className={`w-full ${elecColor}`}
                          />
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-1 flex justify-between text-[11px] text-[var(--ink-muted)] tabular-nums">
                  <span>00:00</span>
                  <span>06:00</span>
                  <span>12:00</span>
                  <span>18:00</span>
                  <span>23:30</span>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs tabular-nums">
                {selectedDay.buckets.map((bucket) => (
                  <div
                    key={bucket.id}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5"
                  >
                    <div className="flex items-baseline justify-between gap-1">
                      <span className="font-medium text-[var(--ink-primary)]">
                        {bucket.label}
                      </span>
                      <span className="font-semibold text-[var(--ink-primary)]">
                        {formatPounds(bucket.totalPence)}
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)]">
                      {bucket.hoursLabel}
                    </div>
                    <div className="mt-1 text-[11px] text-[var(--ink-secondary)]">
                      Elec {formatPenceOrPounds(bucket.elecPence)} · Gas{" "}
                      {formatPenceOrPounds(bucket.gasPence)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </section>

      {/* 3. Bottom 2-Column Split: Upgraded 7-Day Rhythm Strip (7 cols) + Monthly DD Curve (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left 7 cols: When you use energy the most (Variant A1 Rhythm Strip) */}
        <section
          aria-labelledby="trends-patterns-heading"
          className="dashboard-card p-5 sm:p-6 lg:col-span-7 flex flex-col justify-between gap-5"
        >
          <div className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2
                  id="trends-patterns-heading"
                  className="text-base font-semibold text-[var(--ink-primary)]"
                >
                  When you use energy the most ({patterns.daysSampled}-day pattern)
                </h2>
                <p className="mt-0.5 text-xs text-[var(--ink-muted)] leading-relaxed">
                  {patterns.takeaway}
                </p>
              </div>

              <div
                className="inline-flex shrink-0 self-start rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-xs"
                role="tablist"
                aria-label="Pattern breakdown metric"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={patternMetric === "cost"}
                  onClick={() => setPatternMetric("cost")}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                    patternMetric === "cost"
                      ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  Spend (£)
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={patternMetric === "elec"}
                  onClick={() => setPatternMetric("elec")}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                    patternMetric === "elec"
                      ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  Electricity
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={patternMetric === "gas"}
                  onClick={() => setPatternMetric("gas")}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                    patternMetric === "gas"
                      ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  Gas
                </button>
              </div>
            </div>

            {/* Single 24-Hour Proportional Rhythm Bar */}
            <div className="space-y-2.5">
              <div className="flex h-10 w-full rounded-xl overflow-hidden gap-0.5">
                {patterns.buckets.map((bucket) => {
                  const share =
                    patternMetric === "cost"
                      ? bucket.costSharePct
                      : patternMetric === "elec"
                        ? bucket.elecSharePct
                        : bucket.gasSharePct;
                  const isPeak = bucket.id === activePeak.bucketId;
                  const widthPct = Math.max(8, share);

                  return (
                    <div
                      key={bucket.id}
                      style={{
                        width: `${widthPct}%`,
                        backgroundColor: isPeak
                          ? patternAccentVar
                          : "var(--bg-subtle)",
                        color: isPeak
                          ? "var(--btn-active-fg)"
                          : "var(--ink-primary)",
                      }}
                      className="flex items-center justify-center px-1 text-xs font-semibold tabular-nums transition-colors"
                      title={`${bucket.label} (${bucket.hoursLabel}): ${share}%`}
                    >
                      {share >= 10 ? `${share}%` : ""}
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs tabular-nums">
                {patterns.buckets.map((bucket) => {
                  const isPeak = bucket.id === activePeak.bucketId;
                  const detailValue =
                    patternMetric === "cost"
                      ? `${formatPounds(bucket.avgCostPence)}/day`
                      : patternMetric === "elec"
                        ? `${bucket.avgElecKwh.toFixed(1)} kWh/d`
                        : `${bucket.avgGasKwh.toFixed(1)} kWh/d`;

                  return (
                    <div key={bucket.id}>
                      <div className="flex items-center gap-1.5 font-medium text-[var(--ink-primary)]">
                        <span>{bucket.label}</span>
                        {isPeak ? (
                          <span
                            className="text-[11px] font-semibold"
                            style={{ color: patternAccentVar }}
                          >
                            Peak
                          </span>
                        ) : null}
                      </div>
                      <div className="text-[11px] text-[var(--ink-muted)]">
                        {bucket.hoursLabel} · {detailValue}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 3 Crisp Inline Peak Callouts (divider-separated, zero nested box clutter) */}
          <div className="border-t border-[var(--border-subtle)] pt-4 grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-0 sm:divide-x sm:divide-[var(--border-subtle)] text-xs">
            <div className="sm:pr-4">
              <div className="flex items-center gap-1.5 text-[var(--ink-muted)]">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                Highest £ spend
              </div>
              <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                <span className="text-sm font-semibold text-[var(--ink-primary)]">
                  {patterns.peakCost.label}
                </span>
                <span className="font-semibold text-[var(--peak)]">
                  {patterns.peakCost.sharePct}%
                </span>
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--ink-muted)] tabular-nums">
                Peak 2h: {patterns.peakCost.busiestTwoHourLabel}
              </div>
            </div>

            <div className="sm:px-4">
              <div className="flex items-center gap-1.5 text-[var(--ink-muted)]">
                <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                Most Electricity used
              </div>
              <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                <span className="text-sm font-semibold text-[var(--ink-primary)]">
                  {patterns.peakElec.label}
                </span>
                <span className="font-semibold text-[var(--offpeak)]">
                  {patterns.peakElec.sharePct}%
                </span>
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--ink-muted)] tabular-nums">
                Peak 2h: {patterns.peakElec.busiestTwoHourLabel}
              </div>
            </div>

            <div className="sm:pl-4">
              <div className="flex items-center gap-1.5 text-[var(--ink-muted)]">
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                Most Gas used
              </div>
              <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                <span className="text-sm font-semibold text-[var(--ink-primary)]">
                  {patterns.peakGas.label}
                </span>
                <span className="font-semibold text-[var(--gas)]">
                  {patterns.peakGas.sharePct}%
                </span>
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--ink-muted)] tabular-nums">
                Peak 2h: {patterns.peakGas.busiestTwoHourLabel}
              </div>
            </div>
          </div>
        </section>

        {/* Right 5 cols: Cumulative Monthly Direct Debit Pace Curve */}
        <section
          aria-labelledby="trends-budget-heading"
          className="dashboard-card p-5 sm:p-6 lg:col-span-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2
                  id="trends-budget-heading"
                  className="text-base font-semibold text-[var(--ink-primary)]"
                >
                  {monthLabel} Direct Debit pace
                </h2>
                <p
                  className={`mt-0.5 text-xs font-medium ${
                    isOnTrack ? "text-[var(--offpeak)]" : "text-[var(--peak)]"
                  }`}
                >
                  {isOnTrack
                    ? `On track — ~${formatPounds(Math.abs(projectedDiffPence))} under budget`
                    : `Tracking ~${formatPounds(projectedDiffPence)} over Direct Debit`}
                </p>
              </div>

              {editingDebit ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveDebit();
                  }}
                  className="flex items-center gap-1"
                >
                  <label htmlFor="trends-debit-input" className="sr-only">
                    Monthly Direct Debit in pounds
                  </label>
                  <span className="text-xs text-[var(--ink-muted)]">£</span>
                  <input
                    id="trends-debit-input"
                    type="number"
                    min={20}
                    max={2000}
                    step={5}
                    value={debitDraft}
                    onChange={(e) => setDebitDraft(e.target.value)}
                    className="w-16 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-xs font-medium tabular-nums text-[var(--ink-primary)]"
                    autoFocus
                  />
                  <button
                    type="submit"
                    aria-label="Save Direct Debit"
                    className="rounded-md bg-[var(--btn-active-bg)] p-1 text-[var(--btn-active-fg)] cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setDebitDraft(String(directDebitPounds));
                    setEditingDebit(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] cursor-pointer tabular-nums"
                >
                  £{directDebitPounds}/mo
                  <Pencil
                    className="h-3 w-3 text-[var(--ink-muted)]"
                    aria-hidden="true"
                  />
                </button>
              )}
            </div>

            <div className="flex items-baseline justify-between tabular-nums">
              <div>
                <div className="text-xs text-[var(--ink-muted)]">
                  Spent (Day {data.daysElapsedInMonth}/{data.daysInMonth})
                </div>
                <div className="text-xl font-semibold text-[var(--ink-primary)] mt-0.5">
                  {formatPounds(data.monthToDatePence)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-[var(--ink-muted)]">
                  Projected month
                </div>
                <div
                  className={`text-lg font-semibold mt-0.5 ${
                    isOnTrack ? "text-[var(--offpeak)]" : "text-[var(--peak)]"
                  }`}
                >
                  {formatPounds(data.projectedMonthPence)}
                </div>
              </div>
            </div>

            {/* Cumulative Spend vs Direct Debit Pace SVG */}
            <svg
              viewBox="0 0 320 106"
              role="img"
              aria-label={`${monthLabel} cumulative spend curve: ${formatPounds(data.monthToDatePence)} spent by day ${data.daysElapsedInMonth} of ${data.daysInMonth}, projected ${formatPounds(data.projectedMonthPence)} against £${directDebitPounds} Direct Debit`}
              className="w-full h-28 overflow-visible"
            >
              {/* Linear Direct Debit target pace line */}
              <line
                x1={chartLeft}
                y1={chartBottom}
                x2={chartRight}
                y2={budgetEndY}
                stroke="var(--ink-muted)"
                strokeWidth="1.5"
                strokeDasharray="4 4"
                opacity="0.65"
              />
              {/* Actual cumulative spend curve up to today */}
              <path
                d={`M ${chartLeft} ${chartBottom} Q ${midX.toFixed(1)} ${midY.toFixed(1)}, ${todayX.toFixed(1)} ${todayY.toFixed(1)}`}
                fill="none"
                stroke={isOnTrack ? "var(--offpeak)" : "var(--peak)"}
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              {/* Projected extension to month-end */}
              {data.daysElapsedInMonth < data.daysInMonth ? (
                <line
                  x1={todayX}
                  y1={todayY}
                  x2={chartRight}
                  y2={projEndY}
                  stroke={isOnTrack ? "var(--offpeak)" : "var(--peak)"}
                  strokeWidth="2"
                  strokeDasharray="3 3"
                  opacity="0.8"
                />
              ) : null}
              {/* Current day marker */}
              <circle
                cx={todayX}
                cy={todayY}
                r="4"
                fill={isOnTrack ? "var(--offpeak)" : "var(--peak)"}
              />
              {/* Labels */}
              <text
                x={Math.min(todayX - 8, 250)}
                y={Math.max(12, todayY - 8)}
                fill={isOnTrack ? "var(--offpeak)" : "var(--peak)"}
                fontSize="11"
                fontWeight="600"
              >
                {formatCompactCost(data.monthToDatePence)}
              </text>
              <text
                x={chartRight - 44}
                y={Math.min(chartBottom - 4, budgetEndY + 18)}
                fill="var(--ink-muted)"
                fontSize="11"
              >
                £{directDebitPounds} DD
              </text>
              <text
                x={chartLeft}
                y={102}
                fill="var(--ink-muted)"
                fontSize="11"
              >
                1 {monthLabel}
              </text>
              <text
                x={144}
                y={102}
                fill="var(--ink-muted)"
                fontSize="11"
              >
                15 {monthLabel}
              </text>
              <text
                x={chartRight - 34}
                y={102}
                fill="var(--ink-muted)"
                fontSize="11"
              >
                {data.daysInMonth} {monthLabel}
              </text>
            </svg>
          </div>

          {/* Compact Period Fuel Mix Footer */}
          <div className="border-t border-[var(--border-subtle)] pt-3 space-y-2 text-xs tabular-nums">
            <div className="text-[11px] font-medium text-[var(--ink-muted)]">
              {snapshot.title} cost split
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[var(--ink-secondary)]">
                <span className="h-2 w-2 rounded-full bg-[var(--offpeak)]" />
                Electricity{" "}
                <strong className="text-[var(--ink-primary)]">
                  {elecSharePct}%
                </strong>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[var(--ink-secondary)]">
                <span className="h-2 w-2 rounded-full bg-[var(--gas)]" />
                Gas{" "}
                <strong className="text-[var(--ink-primary)]">
                  {gasSharePct}%
                </strong>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[var(--ink-secondary)]">
                <span className="h-2 w-2 rounded-full bg-[var(--offpeak)]" />
                Off-peak{" "}
                <strong className="text-[var(--offpeak)]">
                  {snapshot.elecOffPeakSharePct}%
                </strong>
              </span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
