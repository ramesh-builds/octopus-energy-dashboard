"use client";

import { useEffect, useState } from "react";
import { Clock, Zap } from "lucide-react";
import {
  formatMinuteClock,
  formatPenceOrPounds,
  getCheapSlotStatus,
} from "@/lib/octopus/tariffs";
import type { TariffProfile } from "@/lib/octopus/types";

interface TariffClockHeroProps {
  tariff: TariffProfile;
}

interface ApplianceEstimate {
  name: string;
  kwhA: number;
  kwhC: number;
  kwhE: number;
  fixed?: boolean;
}

/**
 * Typical per-cycle energy use (kWh) across modern UK rescaled A–G labels (2021+):
 * A ≈ old A+++ (modern eco / heat-pump) · C ≈ typical UK home · E ≈ older legacy/vented
 */
const APPLIANCES: ApplianceEstimate[] = [
  { name: "Washing machine (Eco)", kwhA: 0.49, kwhC: 0.75, kwhE: 1.35 },
  { name: "Dishwasher (Eco)", kwhA: 0.55, kwhC: 0.9, kwhE: 1.45 },
  { name: "Tumble dryer (full load)", kwhA: 1.65, kwhC: 2.4, kwhE: 4.2 },
  { name: "EV top-up (20 kWh)", kwhA: 20, kwhC: 20, kwhE: 20, fixed: true },
];

function getLondonMinuteOfDay(date: Date): number {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/London",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(date);
    const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
    const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
    return (hour % 24) * 60 + minute;
  } catch {
    return date.getHours() * 60 + date.getMinutes();
  }
}

export function TariffClockHero({ tariff }: TariffClockHeroProps) {
  const [nowMinute, setNowMinute] = useState<number>(1110);
  const [clockSynced, setClockSynced] = useState(false);
  const [guideRate, setGuideRate] = useState<"offpeak" | "day">("offpeak");

  useEffect(() => {
    const sync = () => {
      setNowMinute(getLondonMinuteOfDay(new Date()));
      setClockSynced(true);
    };
    sync();
    const id = setInterval(sync, 60_000);
    return () => clearInterval(id);
  }, []);

  const status = getCheapSlotStatus(tariff, nowMinute);
  const nowPct = (nowMinute / 1440) * 100;

  return (
    <section
      aria-labelledby="tariff-clock-heading"
      className="dashboard-card p-5 sm:p-6 flex flex-col justify-between gap-5 h-full"
    >
      <div className="space-y-4">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2
              id="tariff-clock-heading"
              className="text-base font-semibold text-[var(--ink-primary)]"
            >
              Your tariff rates ({tariff.shortName})
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
              Cheap overnight window: {status.nextCheapRangeLabel}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-0.5 text-xs text-[var(--ink-muted)] tabular-nums">
            <Clock className="h-3 w-3" aria-hidden="true" />
            {clockSynced ? `${formatMinuteClock(nowMinute)} UK` : "UK time"}
          </span>
        </div>

        {/* Two-column rate comparison */}
        <div className="grid grid-cols-2 gap-3 tabular-nums">
          <div className="rounded-xl border border-[var(--offpeak-border)] bg-[var(--offpeak-bg)] p-3">
            <div className="text-[11px] font-medium text-[var(--ink-secondary)]">
              Off-peak rate
            </div>
            <div className="mt-0.5 text-xl font-semibold text-[var(--offpeak)]">
              {tariff.offPeakRatePence.toFixed(1)}
              <span className="text-xs font-normal text-[var(--ink-secondary)]">
                p/kWh
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
            <div className="text-[11px] font-medium text-[var(--ink-muted)]">
              Active right now
            </div>
            <div className="mt-0.5 text-xl font-semibold text-[var(--ink-primary)]">
              {status.currentWindow.ratePence.toFixed(1)}
              <span className="text-xs font-normal text-[var(--ink-muted)]">
                p/kWh
              </span>
            </div>
          </div>
        </div>

        {/* 24-hour rate strip */}
        <div>
          <div className="flex items-center justify-between text-[11px] text-[var(--ink-muted)] mb-1.5">
            <span>24-hour schedule</span>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-xs bg-[var(--offpeak)]" />
                Cheap
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-xs bg-[var(--bg-bar-neutral)]" />
                Day
              </span>
              {tariff.peakRatePence > tariff.standardRatePence ? (
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-xs bg-[var(--peak)]" />
                  Peak
                </span>
              ) : null}
            </div>
          </div>

          <div className="relative pt-1.5 pb-1">
            <div
              className="flex h-5 w-full overflow-hidden rounded-md border border-[var(--border-subtle)]"
              role="img"
              aria-label={`24-hour rate schedule for ${tariff.name}`}
            >
              {tariff.windows.map((win) => {
                const widthPct = ((win.endMinute - win.startMinute) / 1440) * 100;
                const bg =
                  win.kind === "offpeak"
                    ? "bg-[var(--offpeak)]"
                    : win.kind === "peak"
                      ? "bg-[var(--peak)]"
                      : "bg-[var(--bg-bar-neutral)]";
                return (
                  <div
                    key={`${win.startMinute}-${win.endMinute}`}
                    style={{ width: `${widthPct}%` }}
                    className={`${bg} h-full border-r border-white/40 last:border-r-0`}
                    title={`${win.label}: ${formatMinuteClock(win.startMinute)}–${formatMinuteClock(win.endMinute)} (${win.ratePence.toFixed(1)}p/kWh)`}
                  />
                );
              })}
            </div>
            <div
              className="pointer-events-none absolute top-0 bottom-0 flex flex-col items-center"
              style={{ left: `${nowPct}%`, transform: "translateX(-50%)" }}
            >
              <div className="h-2 w-2 rounded-full bg-[var(--ink-primary)] ring-2 ring-[var(--bg-surface)]" />
              <div className="w-0.5 flex-1 bg-[var(--ink-primary)]" />
            </div>
          </div>

          <div className="mt-1 flex justify-between text-[11px] text-[var(--ink-muted)] tabular-nums">
            <span>00:00</span>
            <span>06:00</span>
            <span>12:00</span>
            <span>18:00</span>
            <span>24:00</span>
          </div>
        </div>
      </div>

      {/* Compact Appliance Cost Table by UK Energy Rating (A / C / E) */}
      <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[var(--ink-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <Zap className="h-3.5 w-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
            Appliance cost guide
          </span>

          <div
            className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-[11px] tabular-nums"
            role="tablist"
            aria-label="Appliance guide tariff rate"
          >
            <button
              type="button"
              role="tab"
              aria-selected={guideRate === "offpeak"}
              onClick={() => setGuideRate("offpeak")}
              className={`rounded-md px-2 py-0.5 font-medium transition-colors cursor-pointer ${
                guideRate === "offpeak"
                  ? "bg-[var(--bg-surface)] text-[var(--offpeak)] shadow-xs"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              }`}
            >
              Off-peak ({tariff.offPeakRatePence.toFixed(1)}p)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={guideRate === "day"}
              onClick={() => setGuideRate("day")}
              className={`rounded-md px-2 py-0.5 font-medium transition-colors cursor-pointer ${
                guideRate === "day"
                  ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              }`}
            >
              Day ({tariff.standardRatePence.toFixed(1)}p)
            </button>
          </div>
        </div>

        <table className="w-full text-xs tabular-nums border-collapse">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] text-[11px] text-[var(--ink-muted)] text-left">
              <th scope="col" className="py-1.5 font-medium">
                Appliance
              </th>
              <th
                scope="col"
                className="py-1.5 font-medium text-right text-[var(--offpeak)]"
              >
                A-rated
              </th>
              <th scope="col" className="py-1.5 font-medium text-right">
                C-rated
              </th>
              <th
                scope="col"
                className="py-1.5 font-medium text-right text-[var(--peak)]"
              >
                E-rated
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {APPLIANCES.map((item) => {
              const rate =
                guideRate === "offpeak"
                  ? tariff.offPeakRatePence
                  : tariff.standardRatePence;
              const isOff = guideRate === "offpeak";

              return (
                <tr key={item.name}>
                  <td className="py-2 text-[var(--ink-secondary)]">
                    {item.name}
                  </td>
                  {item.fixed ? (
                    <td
                      colSpan={3}
                      className={`py-2 text-right font-semibold ${
                        isOff
                          ? "text-[var(--offpeak)]"
                          : "text-[var(--ink-primary)]"
                      }`}
                    >
                      {formatPenceOrPounds(item.kwhA * rate)}{" "}
                      <span className="font-normal text-[var(--ink-muted)]">
                        (fixed)
                      </span>
                    </td>
                  ) : (
                    <>
                      <td className="py-2 text-right font-semibold text-[var(--offpeak)]">
                        {formatPenceOrPounds(item.kwhA * rate)}
                      </td>
                      <td className="py-2 text-right font-medium text-[var(--ink-primary)]">
                        {formatPenceOrPounds(item.kwhC * rate)}
                      </td>
                      <td className="py-2 text-right text-[var(--ink-muted)]">
                        {formatPenceOrPounds(item.kwhE * rate)}
                      </td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>

        <p className="text-[11px] text-[var(--ink-muted)]">
          UK rescaled A–G labels: A (modern eco/heat-pump) · C (typical UK) · E (older legacy)
        </p>
      </div>
    </section>
  );
}
