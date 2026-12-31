"use client";

import { useState } from "react";
import { Clock, Flame, Zap } from "lucide-react";
import { formatPounds } from "@/lib/octopus/tariffs";
import type { UsagePatternSummary } from "@/lib/octopus/types";

interface UsagePatternsCardProps {
  patterns: UsagePatternSummary;
  initialMetric?: "cost" | "elec" | "gas";
  fuelScope?: "all" | "elec" | "gas";
}

type PatternMetric = "cost" | "elec" | "gas";

export function UsagePatternsCard({
  patterns,
  initialMetric = "cost",
  fuelScope = "all",
}: UsagePatternsCardProps) {
  const [selectedMetric, setSelectedMetric] =
    useState<PatternMetric>(initialMetric);

  const metric: PatternMetric =
    fuelScope === "elec"
      ? "elec"
      : fuelScope === "gas"
        ? "gas"
        : selectedMetric;

  const activePeak =
    metric === "cost"
      ? patterns.peakCost
      : metric === "elec"
        ? patterns.peakElec
        : patterns.peakGas;

  const totalAvgElecKwh = patterns.buckets.reduce(
    (acc, b) => acc + b.avgElecKwh,
    0
  );
  const totalAvgGasKwh = patterns.buckets.reduce(
    (acc, b) => acc + b.avgGasKwh,
    0
  );
  const peakBucket =
    patterns.buckets.find((b) => b.id === activePeak.bucketId) ??
    patterns.buckets[0];

  const headingTitle =
    fuelScope === "elec"
      ? `When you use electricity the most (${patterns.daysSampled}-day pattern)`
      : fuelScope === "gas"
        ? `When you use gas the most (${patterns.daysSampled}-day pattern)`
        : `When you use energy the most (${patterns.daysSampled}-day pattern)`;

  const subtitleText =
    fuelScope === "elec"
      ? `Most of your electricity runs ${patterns.peakElec.label} (${patterns.peakElec.sharePct}% of kWh), with your busiest 2h window at ${patterns.peakElec.busiestTwoHourLabel}.`
      : fuelScope === "gas"
        ? `Most of your gas runs in the ${patterns.peakGas.label} (${patterns.peakGas.sharePct}% of kWh), with your busiest 2h window at ${patterns.peakGas.busiestTwoHourLabel}.`
        : patterns.takeaway;

  return (
    <section
      aria-labelledby="usage-patterns-heading"
      className="dashboard-card p-5 sm:p-6 h-full flex flex-col justify-between gap-5"
    >
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2
              id="usage-patterns-heading"
              className="text-base font-semibold text-[var(--ink-primary)]"
            >
              {headingTitle}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-muted)] leading-relaxed">
              {subtitleText}
            </p>
          </div>

          {fuelScope === "all" ? (
            <div
              className="inline-flex shrink-0 self-start rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-xs"
              role="tablist"
              aria-label="Pattern breakdown metric"
            >
              <button
                type="button"
                role="tab"
                aria-selected={metric === "cost"}
                onClick={() => setSelectedMetric("cost")}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                  metric === "cost"
                    ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                }`}
              >
                Spend (£)
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={metric === "elec"}
                onClick={() => setSelectedMetric("elec")}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                  metric === "elec"
                    ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                }`}
              >
                Electricity
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={metric === "gas"}
                onClick={() => setSelectedMetric("gas")}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                  metric === "gas"
                    ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                }`}
              >
                Gas
              </button>
            </div>
          ) : null}
        </div>

        {/* Concise habit callouts — scoped to the active fuel when fuelScope !== "all" */}
        {fuelScope === "elec" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5">
              <div className="flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
                <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                Most electricity used
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-2 tabular-nums">
                <span className="text-base font-semibold text-[var(--ink-primary)]">
                  {patterns.peakElec.label}
                </span>
                <span className="text-xs font-semibold text-[var(--offpeak)]">
                  {patterns.peakElec.sharePct}% of kWh
                </span>
              </div>
              <div className="mt-1 text-xs text-[var(--ink-muted)] tabular-nums">
                Peak 2h window: {patterns.peakElec.busiestTwoHourLabel}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5">
              <div className="flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                Daily electricity average
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-2 tabular-nums">
                <span className="text-base font-semibold text-[var(--ink-primary)]">
                  {totalAvgElecKwh.toFixed(1)} kWh/day
                </span>
                <span className="text-xs font-medium text-[var(--ink-secondary)]">
                  {patterns.daysSampled}-day avg
                </span>
              </div>
              <div className="mt-1 text-xs text-[var(--ink-muted)] tabular-nums">
                {peakBucket
                  ? `${peakBucket.label} avg: ${peakBucket.avgElecKwh.toFixed(1)} kWh/day`
                  : `${patterns.daysSampled} days sampled`}
              </div>
            </div>
          </div>
        ) : fuelScope === "gas" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5">
              <div className="flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                Most gas used
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-2 tabular-nums">
                <span className="text-base font-semibold text-[var(--ink-primary)]">
                  {patterns.peakGas.label}
                </span>
                <span className="text-xs font-semibold text-[var(--gas)]">
                  {patterns.peakGas.sharePct}% of kWh
                </span>
              </div>
              <div className="mt-1 text-xs text-[var(--ink-muted)] tabular-nums">
                Peak 2h window: {patterns.peakGas.busiestTwoHourLabel}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5">
              <div className="flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                Daily gas average
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-2 tabular-nums">
                <span className="text-base font-semibold text-[var(--ink-primary)]">
                  {totalAvgGasKwh.toFixed(1)} kWh/day
                </span>
                <span className="text-xs font-medium text-[var(--ink-secondary)]">
                  {patterns.daysSampled}-day avg
                </span>
              </div>
              <div className="mt-1 text-xs text-[var(--ink-muted)] tabular-nums">
                {peakBucket
                  ? `${peakBucket.label} avg: ${peakBucket.avgGasKwh.toFixed(1)} kWh/day`
                  : `${patterns.daysSampled} days sampled`}
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5">
              <div className="flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                Highest £ spend
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-2 tabular-nums">
                <span className="text-base font-semibold text-[var(--ink-primary)]">
                  {patterns.peakCost.label}
                </span>
                <span className="text-xs font-semibold text-[var(--peak)]">
                  {patterns.peakCost.sharePct}% of spend
                </span>
              </div>
              <div className="mt-1 text-xs text-[var(--ink-muted)] tabular-nums">
                Peak 2h window: {patterns.peakCost.busiestTwoHourLabel}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5">
              <div className="flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
                <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                Most Electricity used
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-2 tabular-nums">
                <span className="text-base font-semibold text-[var(--ink-primary)]">
                  {patterns.peakElec.label}
                </span>
                <span className="text-xs font-semibold text-[var(--offpeak)]">
                  {patterns.peakElec.sharePct}% of kWh
                </span>
              </div>
              <div className="mt-1 text-xs text-[var(--ink-muted)] tabular-nums">
                Peak 2h window: {patterns.peakElec.busiestTwoHourLabel}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3.5">
              <div className="flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                Most Gas used
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-2 tabular-nums">
                <span className="text-base font-semibold text-[var(--ink-primary)]">
                  {patterns.peakGas.label}
                </span>
                <span className="text-xs font-semibold text-[var(--gas)]">
                  {patterns.peakGas.sharePct}% of kWh
                </span>
              </div>
              <div className="mt-1 text-xs text-[var(--ink-muted)] tabular-nums">
                Peak 2h window: {patterns.peakGas.busiestTwoHourLabel}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 4-Block Time-of-Day Distribution Bars */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
        {patterns.buckets.map((b) => {
          const share =
            metric === "cost"
              ? b.costSharePct
              : metric === "elec"
                ? b.elecSharePct
                : b.gasSharePct;
          const isPeak = b.id === activePeak.bucketId;

          const barColor =
            metric === "gas"
              ? isPeak
                ? "bg-[var(--gas)]"
                : "bg-[var(--gas)]/45"
              : metric === "elec"
                ? isPeak
                  ? "bg-[var(--offpeak)]"
                  : "bg-[var(--offpeak)]/45"
                : isPeak
                  ? "bg-[var(--peak)]"
                  : "bg-[var(--standing)]";

          const detailValue =
            metric === "cost"
              ? `${formatPounds(b.avgCostPence)}/day avg`
              : metric === "elec"
                ? `${b.avgElecKwh.toFixed(1)} kWh/day`
                : `${b.avgGasKwh.toFixed(1)} kWh/day`;

          return (
            <div
              key={b.id}
              className={`rounded-xl border p-3.5 ${
                isPeak
                  ? "border-[var(--border-strong)] bg-[var(--bg-canvas)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-medium text-[var(--ink-primary)]">
                  {b.label}
                </span>
                <span className="text-sm font-semibold tabular-nums text-[var(--ink-primary)]">
                  {share}%
                </span>
              </div>
              <div className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                {b.hoursLabel}
              </div>

              <div className="mt-2.5 h-2 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                <div
                  style={{ width: `${Math.max(4, share)}%` }}
                  className={`h-full rounded-full ${barColor}`}
                />
              </div>

              <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--ink-muted)] tabular-nums">
                <span>{detailValue}</span>
                {isPeak ? (
                  <span className="font-medium text-[var(--ink-primary)]">Busiest</span>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
