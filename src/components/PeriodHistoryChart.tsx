"use client";

import { useState } from "react";
import { formatPounds } from "@/lib/octopus/tariffs";
import type { PeriodSnapshot, SnapshotPeriod } from "@/lib/octopus/types";

interface PeriodHistoryChartProps {
  period: SnapshotPeriod;
  onChangePeriod: (period: SnapshotPeriod) => void;
  snapshot: PeriodSnapshot;
  selectedDate: string;
  onSelectDate: (date: string) => void;
}

const PERIOD_TABS: Array<{ id: SnapshotPeriod; label: string }> = [
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
  { id: "year", label: "Year" },
];

export function PeriodHistoryChart({
  period,
  onChangePeriod,
  snapshot,
  selectedDate,
  onSelectDate,
}: PeriodHistoryChartProps) {
  const [unit, setUnit] = useState<"cost" | "kwh">("cost");

  const maxValue = Math.max(
    ...snapshot.bars.map((b) =>
      unit === "cost"
        ? b.totalPence
        : b.elecOffPeakKwh + b.elecPeakKwh + b.gasKwh
    ),
    1
  );

  const totalKwh = snapshot.elecKwh + snapshot.gasKwh;
  const isCompactBars = period === "year" || snapshot.bars.length > 7;

  return (
    <section
      aria-labelledby="period-history-heading"
      className="dashboard-card p-5 sm:p-6"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2
            id="period-history-heading"
            className="text-base font-semibold text-[var(--ink-primary)]"
          >
            {snapshot.title} — Electricity vs. Gas
          </h2>
          <p className="mt-0.5 text-xs text-[var(--ink-muted)] tabular-nums">
            Period total:{" "}
            <span className="font-medium text-[var(--ink-primary)]">
              {unit === "cost"
                ? formatPounds(snapshot.totalPence)
                : `${Math.round(totalKwh).toLocaleString()} kWh`}
            </span>{" "}
            · {snapshot.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          {/* Week / Month / Year Switcher */}
          <div
            className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-xs"
            role="tablist"
            aria-label="Snapshot period"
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

          {/* Cost / kWh Switcher */}
          <div
            className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-xs"
            role="tablist"
            aria-label="Chart unit"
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

      {/* Legend */}
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--ink-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-[var(--offpeak)]" />
          Off-peak elec
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-[var(--peak)]" />
          Day/peak elec
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-[var(--gas)]" />
          Gas
        </span>
        {unit === "cost" ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-[var(--standing)]" />
            Standing
          </span>
        ) : null}
      </div>

      {/* Bars */}
      <div
        className={`mt-5 grid items-end ${
          isCompactBars
            ? "grid-cols-4 sm:grid-cols-8 lg:grid-cols-12 gap-1.5 sm:gap-2"
            : snapshot.bars.length === 4
              ? "grid-cols-4 gap-3 sm:gap-6"
              : "grid-cols-7 gap-2 sm:gap-4"
        }`}
        style={
          isCompactBars && snapshot.bars.length > 0 && snapshot.bars.length < 12
            ? { gridTemplateColumns: `repeat(${snapshot.bars.length}, minmax(0, 1fr))` }
            : undefined
        }
      >
        {snapshot.bars.map((bar) => {
          const isSelectable = Boolean(bar.selectableDate);
          const isSelected = Boolean(
            bar.selectableDate && bar.selectableDate === selectedDate
          );
          const totalVal =
            unit === "cost"
              ? bar.totalPence
              : bar.elecOffPeakKwh + bar.elecPeakKwh + bar.gasKwh;
          const barHeightPct = Math.max(8, (totalVal / maxValue) * 100);

          const offPeakVal = unit === "cost" ? bar.elecOffPeakPence : bar.elecOffPeakKwh;
          const peakVal = unit === "cost" ? bar.elecPeakPence : bar.elecPeakKwh;
          const gasVal = unit === "cost" ? bar.gasPence : bar.gasKwh;
          const standingVal = unit === "cost" ? bar.standingPence : 0;
          const denom = Math.max(totalVal, 0.01);

          const topLabel =
            unit === "cost"
              ? bar.totalPence >= 10000
                ? `£${Math.round(bar.totalPence / 100)}`
                : formatPounds(bar.totalPence)
              : `${Math.round(totalVal)}`;

          const content = (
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
                  isCompactBars ? "max-w-[28px]" : "max-w-[48px]"
                }`}
              >
                <div
                  style={{ height: `${barHeightPct}%` }}
                  className="w-full flex flex-col justify-end overflow-hidden rounded-t-md"
                >
                  {standingVal > 0 ? (
                    <div
                      style={{ height: `${(standingVal / denom) * 100}%` }}
                      className="w-full bg-[var(--standing)]"
                    />
                  ) : null}
                  <div
                    style={{ height: `${(gasVal / denom) * 100}%` }}
                    className="w-full bg-[var(--gas)]"
                  />
                  <div
                    style={{ height: `${(peakVal / denom) * 100}%` }}
                    className="w-full bg-[var(--peak)]"
                  />
                  <div
                    style={{ height: `${(offPeakVal / denom) * 100}%` }}
                    className="w-full bg-[var(--offpeak)]"
                  />
                </div>
              </div>

              <span
                className={`mt-2.5 text-xs font-medium ${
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
                className={`flex flex-col items-center rounded-xl p-2 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--offpeak)] ${
                  isSelected
                    ? "bg-[var(--bg-canvas)] ring-1 ring-[var(--border-strong)]"
                    : "hover:bg-[var(--bg-canvas)]/60"
                }`}
              >
                {content}
              </button>
            );
          }

          return (
            <div
              key={bar.id}
              className="flex flex-col items-center rounded-xl p-1.5"
              title={`${bar.label} ${bar.subLabel}: ${formatPounds(bar.totalPence)} (${Math.round(bar.elecOffPeakKwh + bar.elecPeakKwh)} kWh elec, ${Math.round(bar.gasKwh)} kWh gas)`}
            >
              {content}
            </div>
          );
        })}
      </div>
    </section>
  );
}
