"use client";

import { useMemo, useState } from "react";
import { Clock, Flame, Zap } from "lucide-react";
import {
  formatMinuteClock,
  formatPenceOrPounds,
  formatPounds,
  getWindowForMinute,
} from "@/lib/octopus/tariffs";
import type {
  DaySummary,
  RateBandKind,
  TariffProfile,
  UsagePatternSummary,
} from "@/lib/octopus/types";

interface UsagePatternsCardProps {
  patterns: UsagePatternSummary;
  initialMetric?: "cost" | "elec" | "gas";
  fuelScope?: "all" | "elec" | "gas";
  last7Days?: DaySummary[];
  tariff?: TariffProfile;
}

type PatternMetric = "cost" | "elec" | "gas";
type ProfileUnit = "kwh" | "cost";

interface HalfHourAvgSlot {
  slotIndex: number;
  minuteOfDay: number;
  timeLabel: string;
  avgElecKwh: number;
  avgGasKwh: number;
  avgElecCostPence: number;
  avgGasCostPence: number;
  avgTotalCostPence: number;
  kind: RateBandKind;
  bandLabel: string;
}

export function UsagePatternsCard({
  patterns,
  initialMetric = "cost",
  fuelScope = "all",
  last7Days,
  tariff,
}: UsagePatternsCardProps) {
  const [selectedMetric, setSelectedMetric] =
    useState<PatternMetric>(initialMetric);
  const [profileUnit, setProfileUnit] = useState<ProfileUnit>("kwh");
  const [hoveredSlotIdx, setHoveredSlotIdx] = useState<number | null>(null);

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

  const halfHourProfile = useMemo(() => {
    if (!last7Days || last7Days.length === 0) return null;

    const accum = Array.from({ length: 48 }, () => ({
      elecKwh: 0,
      gasKwh: 0,
      elecCostPence: 0,
      gasCostPence: 0,
      count: 0,
      fallbackKind: "standard" as RateBandKind,
    }));

    for (const day of last7Days) {
      for (const slot of day.slots) {
        const idx = Math.max(0, Math.min(47, Math.floor(slot.minuteOfDay / 30)));
        const bucket = accum[idx];
        bucket.elecKwh += slot.elecKwh;
        bucket.gasKwh += slot.gasKwh;
        bucket.elecCostPence += slot.elecCostPence;
        bucket.gasCostPence += slot.gasCostPence;
        bucket.count += 1;
        bucket.fallbackKind = slot.kind;
      }
    }

    const hasAnyData = accum.some((a) => a.count > 0);
    if (!hasAnyData) return null;

    const slots: HalfHourAvgSlot[] = accum.map((a, idx) => {
      const minuteOfDay = idx * 30;
      const denom = a.count || 1;
      const win = tariff ? getWindowForMinute(tariff, minuteOfDay) : undefined;
      const kind: RateBandKind = win ? win.kind : a.fallbackKind;
      const bandLabel =
        win?.label ??
        (kind === "offpeak"
          ? "Off-peak"
          : kind === "peak"
            ? "Peak rate"
            : "Day rate");

      return {
        slotIndex: idx,
        minuteOfDay,
        timeLabel: `${formatMinuteClock(minuteOfDay)}–${formatMinuteClock(minuteOfDay + 30)}`,
        avgElecKwh: a.elecKwh / denom,
        avgGasKwh: a.gasKwh / denom,
        avgElecCostPence: a.elecCostPence / denom,
        avgGasCostPence: a.gasCostPence / denom,
        avgTotalCostPence: (a.elecCostPence + a.gasCostPence) / denom,
        kind,
        bandLabel,
      };
    });

    // Find busiest contiguous 2-hour (4-slot) window for gas highlighting
    let bestGasStart = 0;
    let bestGasSum = -1;
    for (let i = 0; i <= 44; i++) {
      const sum =
        slots[i].avgGasKwh +
        slots[i + 1].avgGasKwh +
        slots[i + 2].avgGasKwh +
        slots[i + 3].avgGasKwh;
      if (sum > bestGasSum) {
        bestGasSum = sum;
        bestGasStart = i;
      }
    }

    return { slots, bestGasStart };
  }, [last7Days, tariff]);

  const hasPeakBand = Boolean(
    tariff && tariff.windows.some((w) => w.kind === "peak")
  );
  const offPeakLabel = tariff?.id === "cosy" ? "Cosy dip" : "Off-peak";
  const activeUnit: ProfileUnit = metric === "cost" ? "cost" : profileUnit;

  const profileValues = halfHourProfile
    ? halfHourProfile.slots.map((s) => {
        if (metric === "gas") {
          return activeUnit === "cost" ? s.avgGasCostPence : s.avgGasKwh;
        }
        if (metric === "elec") {
          return activeUnit === "cost" ? s.avgElecCostPence : s.avgElecKwh;
        }
        return s.avgTotalCostPence;
      })
    : [];
  const maxProfileValue =
    profileValues.length > 0 ? Math.max(...profileValues, 0.0001) : 1;

  const hoveredSlot =
    halfHourProfile && hoveredSlotIdx !== null
      ? halfHourProfile.slots[hoveredSlotIdx] ?? null
      : null;

  return (
    <section
      aria-labelledby="usage-patterns-heading"
      className="dashboard-card p-5 sm:p-6 h-full flex flex-col justify-between gap-4"
    >
      <div className="space-y-4">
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

      {/* 48-Slot (Half-Hour) Average Profile Mid-Section */}
      {halfHourProfile ? (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="font-medium text-[var(--ink-secondary)] tabular-nums min-w-0 truncate">
              {hoveredSlot ? (
                <span>
                  <strong className="text-[var(--ink-primary)]">
                    {hoveredSlot.timeLabel}
                  </strong>{" "}
                  ·{" "}
                  {metric === "gas"
                    ? `${hoveredSlot.avgGasKwh.toFixed(2)} kWh · ${formatPenceOrPounds(hoveredSlot.avgGasCostPence)}`
                    : metric === "elec"
                      ? `${hoveredSlot.avgElecKwh.toFixed(2)} kWh · ${formatPenceOrPounds(hoveredSlot.avgElecCostPence)}`
                      : `${formatPenceOrPounds(hoveredSlot.avgTotalCostPence)}/day avg`}{" "}
                  <span className="text-[var(--ink-muted)] font-normal">
                    (
                    {metric === "gas"
                      ? hoveredSlot.slotIndex >= halfHourProfile.bestGasStart &&
                        hoveredSlot.slotIndex < halfHourProfile.bestGasStart + 4
                        ? "Busiest 2h"
                        : "Flat rate"
                      : hoveredSlot.bandLabel}
                    )
                  </span>
                </span>
              ) : (
                <span>
                  24h half-hour avg ({activeUnit === "cost" ? "£ cost" : "kWh"}) · hover bar
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-[var(--ink-muted)]">
              {metric === "gas" ? (
                <>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-xs bg-[var(--gas)]" />
                    Busiest 2h
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-xs bg-[var(--gas)]/40" />
                    Flat ({tariff ? `${tariff.gasUnitRatePence.toFixed(1)}p` : "24/7"})
                  </span>
                </>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-xs bg-[var(--offpeak)]" />
                    {offPeakLabel}
                    {tariff ? ` (${tariff.offPeakRatePence.toFixed(1)}p)` : ""}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span
                      className={`h-2 w-2 rounded-xs ${
                        !hasPeakBand && activeUnit === "cost"
                          ? "bg-[var(--peak)]"
                          : "bg-[var(--bg-bar-neutral)]"
                      }`}
                    />
                    Day
                    {tariff ? ` (${tariff.standardRatePence.toFixed(1)}p)` : ""}
                  </span>
                  {hasPeakBand ? (
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-xs bg-[var(--peak)]" />
                      Peak
                      {tariff ? ` (${tariff.peakRatePence.toFixed(1)}p)` : ""}
                    </span>
                  ) : null}
                </>
              )}

              {metric !== "cost" ? (
                <div
                  className="inline-flex rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-[11px]"
                  role="tablist"
                  aria-label="Half-hour profile unit"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={profileUnit === "kwh"}
                    onClick={() => setProfileUnit("kwh")}
                    className={`rounded px-1.5 py-0.5 font-medium transition-colors cursor-pointer ${
                      profileUnit === "kwh"
                        ? "bg-[var(--bg-subtle)] text-[var(--ink-primary)]"
                        : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    kWh
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={profileUnit === "cost"}
                    onClick={() => setProfileUnit("cost")}
                    className={`rounded px-1.5 py-0.5 font-medium transition-colors cursor-pointer ${
                      profileUnit === "cost"
                        ? "bg-[var(--bg-subtle)] text-[var(--ink-primary)]"
                        : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    £ Cost
                  </button>
                </div>
              ) : null}
            </div>
          </div>

          <div
            className="relative h-16 pt-1.5"
            onMouseLeave={() => setHoveredSlotIdx(null)}
          >
            {/* Subtle shaded rate / busiest zones behind bars */}
            {metric === "gas" ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 rounded-sm bg-[var(--gas)]/10"
                style={{
                  left: `${(halfHourProfile.bestGasStart / 48) * 100}%`,
                  width: `${(4 / 48) * 100}%`,
                }}
              />
            ) : tariff ? (
              tariff.windows
                .filter((w) => w.kind === "offpeak" || w.kind === "peak")
                .map((win) => (
                  <div
                    key={`${win.startMinute}-${win.endMinute}`}
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-y-0 ${
                      win.kind === "offpeak"
                        ? "bg-[var(--offpeak)]/10"
                        : "bg-[var(--peak)]/12"
                    }`}
                    style={{
                      left: `${(win.startMinute / 1440) * 100}%`,
                      width: `${((win.endMinute - win.startMinute) / 1440) * 100}%`,
                    }}
                  />
                ))
            ) : null}

            {/* 48 half-hour bars */}
            <div
              className="relative z-10 flex items-end gap-[1.5px] h-full"
              role="img"
              aria-label={`24-hour half-hour average ${metric} profile`}
            >
              {halfHourProfile.slots.map((slot, idx) => {
                const value = profileValues[idx] ?? 0;
                const heightPct = Math.max(6, Math.round((value / maxProfileValue) * 100));
                const isGasPeakSlot =
                  idx >= halfHourProfile.bestGasStart &&
                  idx < halfHourProfile.bestGasStart + 4;

                const barBg =
                  metric === "gas"
                    ? isGasPeakSlot
                      ? "bg-[var(--gas)]"
                      : "bg-[var(--gas)]/40"
                    : slot.kind === "offpeak"
                      ? "bg-[var(--offpeak)]"
                      : slot.kind === "peak"
                        ? "bg-[var(--peak)]"
                        : !hasPeakBand && activeUnit === "cost"
                          ? "bg-[var(--peak)]"
                          : "bg-[var(--bg-bar-neutral)]";

                const isHovered = hoveredSlotIdx === idx;
                const ariaVal =
                  metric === "gas"
                    ? `${slot.avgGasKwh.toFixed(2)} kWh, ${formatPenceOrPounds(slot.avgGasCostPence)}`
                    : metric === "elec"
                      ? `${slot.avgElecKwh.toFixed(2)} kWh, ${formatPenceOrPounds(slot.avgElecCostPence)}, ${slot.bandLabel}`
                      : `${formatPenceOrPounds(slot.avgTotalCostPence)}`;

                return (
                  <button
                    key={slot.slotIndex}
                    type="button"
                    onMouseEnter={() => setHoveredSlotIdx(idx)}
                    onFocus={() => setHoveredSlotIdx(idx)}
                    onBlur={() => setHoveredSlotIdx(null)}
                    aria-label={`${slot.timeLabel}: ${ariaVal}`}
                    className="group flex-1 h-full flex flex-col justify-end focus:outline-none cursor-pointer"
                  >
                    <span
                      style={{ height: `${heightPct}%` }}
                      className={`w-full rounded-t-[2px] transition-opacity ${barBg} ${
                        hoveredSlotIdx !== null && !isHovered ? "opacity-60" : "opacity-100"
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-between text-[11px] text-[var(--ink-muted)] tabular-nums">
            <span>00:00</span>
            <span>06:00</span>
            <span>12:00</span>
            <span>18:00</span>
            <span>24:00</span>
          </div>
        </div>
      ) : null}

      {/* 4-Block Time-of-Day Distribution Bars */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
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
