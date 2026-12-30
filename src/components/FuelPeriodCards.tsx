"use client";

import { Flame, Zap } from "lucide-react";
import { formatPounds } from "@/lib/octopus/tariffs";
import type {
  PeriodSnapshot,
  SnapshotPeriod,
  TariffProfile,
} from "@/lib/octopus/types";

interface FuelPeriodCardsProps {
  fuel: "electricity" | "gas";
  snapshots: Record<SnapshotPeriod, PeriodSnapshot>;
  tariff: TariffProfile;
}

const PERIOD_CARDS: Array<{
  id: SnapshotPeriod;
  label: string;
  days: number;
}> = [
  { id: "week", label: "Last 7 days", days: 7 },
  { id: "month", label: "Last 4 weeks", days: 28 },
  { id: "year", label: "Last 12 months", days: 365 },
];

export function FuelPeriodCards({
  fuel,
  snapshots,
  tariff,
}: FuelPeriodCardsProps) {
  const isElec = fuel === "electricity";

  return (
    <section
      aria-labelledby={`fuel-periods-${fuel}`}
      className="space-y-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2
            id={`fuel-periods-${fuel}`}
            className="text-base font-semibold text-[var(--ink-primary)]"
          >
            {isElec
              ? "Your Electricity summary"
              : "Your Gas summary (heating & hot water)"}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
            Week, month, and year totals side-by-side from your smart meter
          </p>
        </div>

        <span className="text-xs text-[var(--ink-muted)] tabular-nums">
          {isElec
            ? `${tariff.offPeakRatePence.toFixed(1)}p off-peak · ${tariff.standardRatePence.toFixed(1)}p day · ${tariff.elecStandingPence.toFixed(1)}p/day standing`
            : `${tariff.gasUnitRatePence.toFixed(1)}p/kWh · ${tariff.gasStandingPence.toFixed(1)}p/day standing`}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {PERIOD_CARDS.map((p) => {
          const snap = snapshots[p.id];
          const actualDays =
            p.id === "year" && snap.bars.length > 0
              ? Math.max(30, Math.round(snap.bars.length * 30.4))
              : p.days;

          if (isElec) {
            return (
              <article
                key={p.id}
                className="dashboard-card p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--ink-primary)]">
                      <Zap
                        className="h-4 w-4 text-[var(--ink-muted)]"
                        aria-hidden="true"
                      />
                      {p.label}
                    </span>
                    <span className="text-xs font-medium text-[var(--offpeak)] tabular-nums">
                      {snap.elecOffPeakSharePct}% off-peak
                    </span>
                  </div>

                  <div className="mt-3 flex items-baseline justify-between gap-3 tabular-nums">
                    <div>
                      <div className="text-2xl font-semibold text-[var(--ink-primary)]">
                        {formatPounds(snap.elecCostPence)}
                      </div>
                      <div className="text-xs text-[var(--ink-muted)] mt-0.5">
                        Includes {formatPounds(snap.elecStandingPence)} standing
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-base font-semibold text-[var(--ink-primary)]">
                        {Math.round(snap.elecKwh).toLocaleString()} kWh
                      </div>
                      <div className="text-xs text-[var(--ink-muted)] mt-0.5">
                        {Math.round(snap.elecKwh / actualDays)} kWh/day
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    <div
                      style={{ width: `${snap.elecOffPeakSharePct}%` }}
                      className="bg-[var(--offpeak)]"
                    />
                    <div
                      style={{ width: `${100 - snap.elecOffPeakSharePct}%` }}
                      className="bg-[var(--peak)]"
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-[var(--ink-muted)] tabular-nums">
                    <span>
                      Off-peak: {Math.round(snap.elecOffPeakKwh).toLocaleString()} kWh
                    </span>
                    <span>
                      Day: {Math.round(snap.elecPeakKwh).toLocaleString()} kWh
                    </span>
                  </div>
                </div>
              </article>
            );
          }

          const billSharePct =
            snap.totalPence > 0
              ? Math.round((snap.gasCostPence / snap.totalPence) * 100)
              : 0;

          return (
            <article
              key={p.id}
              className="dashboard-card p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--ink-primary)]">
                    <Flame
                      className="h-4 w-4 text-[var(--ink-muted)]"
                      aria-hidden="true"
                    />
                    {p.label}
                  </span>
                  <span className="text-xs font-medium text-[var(--gas)] tabular-nums">
                    {Math.round(snap.gasKwh / actualDays)} kWh/day avg
                  </span>
                </div>

                <div className="mt-3 flex items-baseline justify-between gap-3 tabular-nums">
                  <div>
                    <div className="text-2xl font-semibold text-[var(--ink-primary)]">
                      {formatPounds(snap.gasCostPence)}
                    </div>
                    <div className="text-xs text-[var(--ink-muted)] mt-0.5">
                      Includes {formatPounds(snap.gasStandingPence)} standing
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-base font-semibold text-[var(--ink-primary)]">
                      {Math.round(snap.gasKwh).toLocaleString()} kWh
                    </div>
                    <div className="text-xs text-[var(--ink-muted)] mt-0.5">
                      {billSharePct}% of total bill
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                  <div
                    style={{ width: `${billSharePct}%` }}
                    className="bg-[var(--gas)]"
                  />
                </div>
                <div className="flex justify-between text-[11px] text-[var(--ink-muted)] tabular-nums">
                  <span>Share of energy spend</span>
                  <span>{billSharePct}%</span>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
