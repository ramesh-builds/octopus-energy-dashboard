"use client";

import { useEffect, useState } from "react";
import { Clock, Zap } from "lucide-react";
import {
  formatDurationCompact,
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
  cycleNote: string;
  kwh: number;
}

const APPLIANCES: ApplianceEstimate[] = [
  { name: "Washing machine", cycleNote: "40°C cycle · 1.5 kWh", kwh: 1.5 },
  { name: "Dishwasher", cycleNote: "Eco wash · 1.4 kWh", kwh: 1.4 },
  { name: "Tumble dryer", cycleNote: "Full load · 2.8 kWh", kwh: 2.8 },
  { name: "EV overnight top-up", cycleNote: "~70 miles · 20 kWh", kwh: 20 },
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
  // Start with a deterministic midday minute for SSR, then sync to real UK clock on mount
  const [nowMinute, setNowMinute] = useState<number>(1110); // 18:30 default until hydrated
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

  const badgeStyles = status.isCheapNow
    ? "bg-[var(--offpeak-bg)] text-[var(--offpeak)] border-[var(--offpeak-border)]"
    : status.isPeakNow
      ? "bg-[var(--peak-bg)] text-[var(--peak)] border-[var(--peak-border)]"
      : "bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border-[var(--border-subtle)]";

  return (
    <section
      aria-labelledby="tariff-clock-heading"
      className="dashboard-card panel-container p-5 sm:p-7"
    >
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-2.5 max-w-xl">
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${badgeStyles}`}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{
                  backgroundColor: status.isCheapNow
                    ? "var(--offpeak)"
                    : status.isPeakNow
                      ? "var(--peak)"
                      : "var(--standard)",
                }}
              />
              {status.isCheapNow
                ? "Cheap off-peak right now"
                : status.isPeakNow
                  ? "Peak rate right now"
                  : "Standard day rate right now"}
            </span>
            <span className="inline-flex items-center gap-1 text-xs text-[var(--ink-muted)] tabular-nums">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {clockSynced ? `${formatMinuteClock(nowMinute)} UK` : "UK time"}
            </span>
          </div>

          <h2
            id="tariff-clock-heading"
            className="text-[clamp(1.375rem,1.1rem+1.1vw,1.875rem)] font-semibold tracking-tight text-[var(--ink-primary)] leading-snug"
          >
            {status.isCheapNow ? (
              <>
                Good time to run appliances at{" "}
                <span className="tabular-nums">
                  {status.currentWindow.ratePence.toFixed(1)}p/kWh
                </span>
              </>
            ) : (
              <>
                Wait until{" "}
                <span className="tabular-nums">
                  {status.nextCheapRangeLabel.split(" – ")[0]}
                </span>{" "}
                for cheap electricity ({tariff.offPeakRatePence.toFixed(1)}p/kWh)
              </>
            )}
          </h2>

          <p className="text-sm text-[var(--ink-muted)] leading-relaxed">
            {status.isCheapNow
              ? `Your ${tariff.shortName} cheap window runs until ${status.currentBandEndLabel} (${formatDurationCompact(status.minutesUntilChange)} left).`
              : `Currently ${status.currentWindow.ratePence.toFixed(1)}p/kWh on ${tariff.shortName}. Next cheap slot (${status.nextCheapRangeLabel}) starts in ${formatDurationCompact(status.nextCheapStartsInMinutes)}.`}
          </p>
        </div>

        <div className="grid grid-cols-2 lg:flex shrink-0 items-center gap-6 rounded-xl bg-[var(--bg-canvas)] px-4 py-3.5 border border-[var(--border-subtle)]">
          <div>
            <div className="text-xs text-[var(--ink-muted)]">Current rate</div>
            <div className="mt-0.5 text-2xl font-semibold tabular-nums text-[var(--ink-primary)]">
              {status.currentWindow.ratePence.toFixed(1)}
              <span className="text-sm font-normal text-[var(--ink-muted)]">p/kWh</span>
            </div>
          </div>
          <div className="hidden lg:block h-9 w-px bg-[var(--border-subtle)]" aria-hidden="true" />
          <div className="border-l border-[var(--border-subtle)] pl-5 lg:border-l-0 lg:pl-0">
            <div className="text-xs text-[var(--ink-muted)]">Off-peak rate</div>
            <div className="mt-0.5 text-2xl font-semibold tabular-nums text-[var(--offpeak)]">
              {tariff.offPeakRatePence.toFixed(1)}
              <span className="text-sm font-normal text-[var(--ink-muted)]">p/kWh</span>
            </div>
          </div>
        </div>
      </div>

      {/* 24-hour tariff timeline */}
      <div className="mt-6">
        <div className="flex items-center justify-between text-xs text-[var(--ink-muted)] mb-2">
          <span className="font-medium text-[var(--ink-secondary)]">
            Today&apos;s 24-hour electricity rates
          </span>
          <div className="flex items-center gap-3.5">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[var(--offpeak)]" />
              Cheap ({tariff.offPeakRatePence.toFixed(1)}p)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[var(--bg-bar-neutral)]" />
              Day ({tariff.standardRatePence.toFixed(1)}p)
            </span>
            {tariff.peakRatePence > tariff.standardRatePence ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[var(--peak)]" />
                Peak ({tariff.peakRatePence.toFixed(1)}p)
              </span>
            ) : null}
          </div>
        </div>

        <div className="relative pt-2 pb-1">
          <div
            className="flex h-7 w-full overflow-hidden rounded-lg border border-[var(--border-subtle)]"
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
                  className={`${bg} h-full border-r border-white/50 last:border-r-0`}
                  title={`${win.label}: ${formatMinuteClock(win.startMinute)}–${formatMinuteClock(win.endMinute)} (${win.ratePence.toFixed(1)}p/kWh)`}
                />
              );
            })}
          </div>

          {/* Current time needle */}
          <div
            className="pointer-events-none absolute top-0 bottom-0 flex flex-col items-center"
            style={{ left: `${nowPct}%`, transform: "translateX(-50%)" }}
          >
            <div className="h-2 w-2 rounded-full bg-[var(--ink-primary)] ring-2 ring-[var(--bg-surface)]" />
            <div className="w-0.5 flex-1 bg-[var(--ink-primary)]" />
          </div>
        </div>

        <div className="mt-1.5 flex justify-between text-[11px] text-[var(--ink-muted)] tabular-nums">
          <span>00:00</span>
          <span>06:00</span>
          <span>12:00</span>
          <span>18:00</span>
          <span>24:00</span>
        </div>
      </div>

      {/* Plain-English Appliance Cost Helper */}
      <div className="mt-6 pt-5 border-t border-[var(--border-subtle)]">
        <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--ink-secondary)] mb-3">
          <Zap className="h-3.5 w-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
          What it costs to run common appliances (off-peak vs. now)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {APPLIANCES.map((item) => {
            const offPeakPence = item.kwh * tariff.offPeakRatePence;
            const nowPence = item.kwh * status.currentWindow.ratePence;
            const savingPence = Math.max(0, nowPence - offPeakPence);

            return (
              <div
                key={item.name}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-3.5 py-3"
              >
                <div className="text-sm font-medium text-[var(--ink-primary)]">{item.name}</div>
                <div className="text-xs text-[var(--ink-muted)] mt-0.5">{item.cycleNote}</div>
                <div className="mt-2.5 flex items-baseline justify-between gap-2 tabular-nums">
                  <span className="text-base font-semibold text-[var(--offpeak)]">
                    {formatPenceOrPounds(offPeakPence)}
                    <span className="text-xs font-normal text-[var(--ink-muted)]"> off-peak</span>
                  </span>
                  {savingPence >= 1 ? (
                    <span className="text-xs font-medium text-[var(--peak)]">
                      Save {formatPenceOrPounds(savingPence)}
                    </span>
                  ) : (
                    <span className="text-xs font-medium text-[var(--offpeak)]">Cheap now</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
