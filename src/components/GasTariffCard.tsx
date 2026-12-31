"use client";

import { Flame } from "lucide-react";
import { formatPenceOrPounds } from "@/lib/octopus/tariffs";
import type { TariffProfile } from "@/lib/octopus/types";

interface GasTariffCardProps {
  tariff: TariffProfile;
}

interface GasUsageEstimate {
  name: string;
  kwh: number;
  note: string;
}

const GAS_USAGE_GUIDE: GasUsageEstimate[] = [
  { name: "Hot shower (10 min · 3 kWh)", kwh: 3.0, note: "per shower" },
  { name: "Warm bath (5.5 kWh)", kwh: 5.5, note: "per bath" },
  { name: "1 hr central heating (12 kWh)", kwh: 12.0, note: "per hour" },
  { name: "Winter evening (4 hrs · 40 kWh)", kwh: 40.0, note: "per evening" },
];

export function GasTariffCard({ tariff }: GasTariffCardProps) {
  const flatRate = tariff.gasUnitRatePence;
  const standing = tariff.gasStandingPence;

  return (
    <section
      aria-labelledby="gas-tariff-heading"
      className="dashboard-card p-5 sm:p-6 flex flex-col justify-between gap-5 h-full"
    >
      <div className="space-y-4">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2
              id="gas-tariff-heading"
              className="text-base font-semibold text-[var(--ink-primary)]"
            >
              Your gas rates (Octopus Gas)
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
              Flat 24/7 unit price — same rate day and night
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-0.5 text-xs text-[var(--ink-muted)] tabular-nums">
            <Flame className="h-3 w-3" aria-hidden="true" />
            Flat rate
          </span>
        </div>

        {/* Two-column rate summary (mirrors TariffClockHero) */}
        <div className="grid grid-cols-2 gap-3 tabular-nums">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--gas-bg)] p-3">
            <div className="text-[11px] font-medium text-[var(--ink-secondary)]">
              Gas unit rate
            </div>
            <div className="mt-0.5 text-xl font-semibold text-[var(--gas)]">
              {flatRate.toFixed(1)}
              <span className="text-xs font-normal text-[var(--ink-secondary)]">
                p/kWh
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
            <div className="text-[11px] font-medium text-[var(--ink-muted)]">
              Standing charge
            </div>
            <div className="mt-0.5 text-xl font-semibold text-[var(--ink-primary)]">
              {standing.toFixed(1)}
              <span className="text-xs font-normal text-[var(--ink-muted)]">
                p/day
              </span>
            </div>
          </div>
        </div>

        {/* 24-hour flat-rate schedule strip (mirrors Electricity 24h bar) */}
        <div>
          <div className="flex items-center justify-between text-[11px] text-[var(--ink-muted)] mb-1.5">
            <span>24-hour schedule</span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-xs bg-[var(--gas)]" />
              Single rate ({flatRate.toFixed(1)}p/kWh)
            </span>
          </div>

          <div className="pt-1.5 pb-1">
            <div
              className="flex h-5 w-full overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--gas)]"
              role="img"
              aria-label={`Flat 24-hour gas rate at ${flatRate.toFixed(1)} pence per kWh all day`}
            />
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

      {/* Compact Heating & Hot Water Cost Guide (mirrors Appliance cost guide) */}
      <div className="pt-4 border-t border-[var(--border-subtle)]">
        <div className="flex items-center justify-between text-xs font-medium text-[var(--ink-secondary)] mb-2.5">
          <span className="inline-flex items-center gap-1.5">
            <Flame className="h-3.5 w-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
            Heating &amp; hot water guide
          </span>
          <span className="text-[11px] font-normal text-[var(--ink-muted)]">
            Est. at {flatRate.toFixed(1)}p/kWh
          </span>
        </div>

        <div className="divide-y divide-[var(--border-subtle)] text-xs tabular-nums">
          {GAS_USAGE_GUIDE.map((item) => {
            const costPence = item.kwh * flatRate;
            return (
              <div
                key={item.name}
                className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
              >
                <span className="text-[var(--ink-secondary)]">{item.name}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-semibold text-[var(--gas)]">
                    {formatPenceOrPounds(costPence)}
                  </span>
                  <span className="text-[var(--ink-muted)]">{item.note}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
