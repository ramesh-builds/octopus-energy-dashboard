"use client";

import { useState } from "react";
import { formatMinuteClock, formatPenceOrPounds, formatPounds } from "@/lib/octopus/tariffs";
import type { DaySummary } from "@/lib/octopus/types";

interface YesterdayBreakdownProps {
  day: DaySummary;
  isYesterday: boolean;
  sevenDayAvgPence: number;
}

export function YesterdayBreakdown({
  day,
  isYesterday,
  sevenDayAvgPence,
}: YesterdayBreakdownProps) {
  const [view, setView] = useState<"buckets" | "slots">("buckets");
  const [hoveredSlotIdx, setHoveredSlotIdx] = useState<number | null>(null);

  const diffPence = day.totalPence - sevenDayAvgPence;
  const isCheaper = diffPence <= 0;

  const totalForBar = Math.max(day.totalPence, 1);
  const offPeakPct = (day.elecOffPeakPence / totalForBar) * 100;
  const peakPct = (day.elecPeakPence / totalForBar) * 100;
  const gasPct = (day.gasPence / totalForBar) * 100;
  const standingPct = (day.standingPence / totalForBar) * 100;

  const maxSlotPence = Math.max(
    ...day.slots.map((s) => s.elecCostPence + s.gasCostPence),
    5
  );

  const activeSlot = hoveredSlotIdx !== null ? day.slots[hoveredSlotIdx] : null;

  return (
    <section
      aria-labelledby="day-breakdown-heading"
      className="dashboard-card p-5 sm:p-6 flex flex-col justify-between"
    >
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[var(--ink-muted)]">
              {isYesterday ? `Yesterday · ${day.dayLabel} ${day.shortDate}` : `${day.dayLabel} ${day.shortDate}`}
            </p>
            <div className="mt-1 flex items-baseline gap-3">
              <h2
                id="day-breakdown-heading"
                className="text-3xl font-semibold tracking-tight tabular-nums text-[var(--ink-primary)]"
              >
                {formatPounds(day.totalPence)}
              </h2>
              <span
                className={`text-xs font-medium tabular-nums ${
                  isCheaper ? "text-[var(--offpeak)]" : "text-[var(--peak)]"
                }`}
              >
                {Math.abs(diffPence) < 3
                  ? "Right on your 7-day average"
                  : isCheaper
                    ? `${formatPenceOrPounds(Math.abs(diffPence))} less than your daily average`
                    : `${formatPenceOrPounds(diffPence)} more than your daily average`}
              </span>
            </div>
          </div>

          <div
            className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-xs"
            role="tablist"
            aria-label="Day breakdown view"
          >
            <button
              type="button"
              role="tab"
              aria-selected={view === "buckets"}
              onClick={() => setView("buckets")}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                view === "buckets"
                  ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              }`}
            >
              Time of day
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "slots"}
              onClick={() => setView("slots")}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                view === "slots"
                  ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              }`}
            >
              Half-hourly
            </button>
          </div>
        </div>

        {/* Stacked proportional cost bar */}
        <div className="mt-5">
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div
              style={{ width: `${offPeakPct}%` }}
              className="bg-[var(--offpeak)]"
              title={`Off-peak electricity: ${formatPounds(day.elecOffPeakPence)}`}
            />
            <div
              style={{ width: `${peakPct}%` }}
              className="bg-[var(--peak)]"
              title={`Day/Peak electricity: ${formatPounds(day.elecPeakPence)}`}
            />
            <div
              style={{ width: `${gasPct}%` }}
              className="bg-[var(--gas)]"
              title={`Gas: ${formatPounds(day.gasPence)}`}
            />
            <div
              style={{ width: `${standingPct}%` }}
              className="bg-[var(--standing)]"
              title={`Standing charges: ${formatPounds(day.standingPence)}`}
            />
          </div>

          <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
            <div>
              <div className="flex items-center gap-1.5 text-[var(--ink-muted)]">
                <span className="h-2 w-2 rounded-full bg-[var(--offpeak)]" />
                Off-peak elec
              </div>
              <div className="mt-0.5 font-semibold text-[var(--ink-primary)]">
                {formatPounds(day.elecOffPeakPence)}
                <span className="ml-1 font-normal text-[var(--ink-muted)]">
                  ({day.elecOffPeakKwh.toFixed(1)} kWh)
                </span>
              </div>
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-[var(--ink-muted)]">
                <span className="h-2 w-2 rounded-full bg-[var(--peak)]" />
                Day/peak elec
              </div>
              <div className="mt-0.5 font-semibold text-[var(--ink-primary)]">
                {formatPounds(day.elecPeakPence)}
                <span className="ml-1 font-normal text-[var(--ink-muted)]">
                  ({day.elecPeakKwh.toFixed(1)} kWh)
                </span>
              </div>
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-[var(--ink-muted)]">
                <span className="h-2 w-2 rounded-full bg-[var(--gas)]" />
                Gas heating
              </div>
              <div className="mt-0.5 font-semibold text-[var(--ink-primary)]">
                {formatPounds(day.gasPence)}
                <span className="ml-1 font-normal text-[var(--ink-muted)]">
                  ({day.gasKwh.toFixed(1)} kWh)
                </span>
              </div>
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-[var(--ink-muted)]">
                <span className="h-2 w-2 rounded-full bg-[var(--standing)]" />
                Standing charge
              </div>
              <div className="mt-0.5 font-semibold text-[var(--ink-primary)]">
                {formatPounds(day.standingPence)}
                <span className="ml-1 font-normal text-[var(--ink-muted)]">fixed/day</span>
              </div>
            </div>
          </div>
        </div>

        {/* Time-of-day buckets OR 48 half-hour bars */}
        <div className="mt-6 pt-5 border-t border-[var(--border-subtle)]">
          {view === "buckets" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {day.buckets.map((bucket) => (
                <div
                  key={bucket.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 px-3.5 py-3 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-medium text-[var(--ink-primary)]">
                      {bucket.label}
                    </div>
                    <div className="text-xs text-[var(--ink-muted)] tabular-nums">
                      {bucket.hoursLabel}
                    </div>
                    <div className="mt-1.5 text-xs text-[var(--ink-secondary)] tabular-nums">
                      Elec {formatPenceOrPounds(bucket.elecPence)} · Gas{" "}
                      {formatPenceOrPounds(bucket.gasPence)}
                    </div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="text-base font-semibold text-[var(--ink-primary)]">
                      {formatPounds(bucket.totalPence)}
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)]">
                      {(bucket.elecKwh + bucket.gasKwh).toFixed(1)} kWh
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between text-xs text-[var(--ink-muted)] mb-2.5 min-h-[18px] tabular-nums">
                {activeSlot ? (
                  <span className="text-[var(--ink-primary)] font-medium">
                    {formatMinuteClock(activeSlot.minuteOfDay)} –{" "}
                    {formatMinuteClock(activeSlot.minuteOfDay + 30)}: Elec{" "}
                    {formatPenceOrPounds(activeSlot.elecCostPence)} ({activeSlot.elecKwh.toFixed(2)}{" "}
                    kWh @ {activeSlot.ratePence.toFixed(1)}p) · Gas{" "}
                    {formatPenceOrPounds(activeSlot.gasCostPence)}
                  </span>
                ) : (
                  <span>Hover or tap any 30-minute bar to inspect spikes</span>
                )}
              </div>

              <div
                className="flex h-36 items-end gap-[2px] pt-2"
                onMouseLeave={() => setHoveredSlotIdx(null)}
              >
                {day.slots.map((slot, idx) => {
                  const total = slot.elecCostPence + slot.gasCostPence;
                  const heightPct = Math.max(4, (total / maxSlotPence) * 100);
                  const elecShare = total > 0 ? (slot.elecCostPence / total) * 100 : 100;
                  const elecColor =
                    slot.kind === "offpeak" ? "bg-[var(--offpeak)]" : "bg-[var(--peak)]";
                  const isHovered = hoveredSlotIdx === idx;

                  return (
                    <button
                      key={slot.intervalStart}
                      type="button"
                      onMouseEnter={() => setHoveredSlotIdx(idx)}
                      onFocus={() => setHoveredSlotIdx(idx)}
                      onClick={() => setHoveredSlotIdx(idx)}
                      aria-label={`${formatMinuteClock(slot.minuteOfDay)} total ${formatPenceOrPounds(total)}`}
                      className={`group relative flex-1 h-full flex items-end rounded-t-xs cursor-pointer focus:outline-none ${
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

              <div className="mt-1.5 flex justify-between text-[11px] text-[var(--ink-muted)] tabular-nums">
                <span>00:00</span>
                <span>06:00</span>
                <span>12:00</span>
                <span>18:00</span>
                <span>23:30</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
