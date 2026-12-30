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
  kwh: number;
}

const APPLIANCES: ApplianceEstimate[] = [
  { name: "Washing machine (1.5 kWh)", kwh: 1.5 },
  { name: "Dishwasher (1.4 kWh)", kwh: 1.4 },
  { name: "Tumble dryer (2.8 kWh)", kwh: 2.8 },
  { name: "EV top-up (20 kWh)", kwh: 20 },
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

      {/* Compact Appliance Cost Table */}
      <div className="pt-4 border-t border-[var(--border-subtle)]">
        <div className="flex items-center justify-between text-xs font-medium text-[var(--ink-secondary)] mb-2.5">
          <span className="inline-flex items-center gap-1.5">
            <Zap className="h-3.5 w-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
            Appliance cost guide
          </span>
          <span className="text-[11px] font-normal text-[var(--ink-muted)]">
            Off-peak vs. daytime
          </span>
        </div>

        <div className="divide-y divide-[var(--border-subtle)] text-xs tabular-nums">
          {APPLIANCES.map((item) => {
            const offPeakPence = item.kwh * tariff.offPeakRatePence;
            const dayPence = item.kwh * tariff.standardRatePence;
            return (
              <div
                key={item.name}
                className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
              >
                <span className="text-[var(--ink-secondary)]">{item.name}</span>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="font-semibold text-[var(--offpeak)]">
                    {formatPenceOrPounds(offPeakPence)}
                  </span>
                  <span className="text-[var(--ink-muted)]">
                    vs {formatPenceOrPounds(dayPence)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
