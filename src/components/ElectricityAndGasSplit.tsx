"use client";

import { Flame, Zap } from "lucide-react";
import {
  compareToBenchmark,
  getSeasonalOfgemBenchmark,
  OFGEM_PROFILES,
  type HouseholdSize,
} from "@/lib/octopus/ofgem";
import { formatPounds } from "@/lib/octopus/tariffs";
import type { PeriodSnapshot, SnapshotPeriod, TariffProfile } from "@/lib/octopus/types";

interface ElectricityAndGasSplitProps {
  snapshot: PeriodSnapshot;
  period: SnapshotPeriod;
  onChangePeriod?: (period: SnapshotPeriod) => void;
  currentMonthIndex: number;
  tariff: TariffProfile;
  householdSize: HouseholdSize;
  hasEv: boolean;
  onChangeSize: (size: HouseholdSize) => void;
  onToggleEv: () => void;
  fuelFilter?: "all" | "electricity" | "gas";
  showBenchmark?: boolean;
}

const SIZE_OPTIONS: HouseholdSize[] = ["small", "medium", "large"];
const PERIOD_OPTIONS: Array<{ id: SnapshotPeriod; label: string }> = [
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
  { id: "year", label: "Year" },
];

export function ElectricityAndGasSplit({
  snapshot,
  period,
  onChangePeriod,
  currentMonthIndex,
  tariff,
  householdSize: size,
  hasEv,
  onChangeSize: updateSize,
  onToggleEv: toggleEv,
  fuelFilter = "all",
  showBenchmark = true,
}: ElectricityAndGasSplitProps) {
  const benchmark = getSeasonalOfgemBenchmark(size, period, currentMonthIndex, hasEv);
  const elecCompare = compareToBenchmark(snapshot.elecKwh, benchmark.elecKwh);
  const gasCompare = compareToBenchmark(snapshot.gasKwh, benchmark.gasKwh);

  const periodNoun =
    period === "week" ? "7 days" : period === "month" ? "4 weeks" : "12 months";

  const elecMax = Math.max(snapshot.elecKwh, benchmark.elecKwh, 1);
  const gasMax = Math.max(snapshot.gasKwh, benchmark.gasKwh, 1);

  return (
    <section aria-labelledby="fuel-split-heading" className="space-y-4">
      {/* Section Header + Household Benchmark Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2
            id="fuel-split-heading"
            className="text-base font-semibold text-[var(--ink-primary)]"
          >
            {showBenchmark
              ? `How you compare to a typical UK home (${periodNoun})`
              : fuelFilter === "electricity"
                ? `Your Electricity summary (${periodNoun})`
                : `Your Gas summary (${periodNoun})`}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
            {showBenchmark
              ? "Your separate Electricity and Gas meters compared against seasonally adjusted Ofgem benchmarks"
              : "Switch between Week, Month, and Year to inspect your meter totals"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          {onChangePeriod ? (
            <div
              className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-xs"
              role="tablist"
              aria-label="Comparison period"
            >
              {PERIOD_OPTIONS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={period === p.id}
                  onClick={() => onChangePeriod(p.id)}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                    period === p.id
                      ? "bg-[var(--btn-active-bg)] text-[var(--btn-active-fg)]"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          ) : null}

          {showBenchmark ? (
            <>
              <div
                className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-xs"
                role="group"
                aria-label="UK household size for Ofgem benchmark"
              >
                {SIZE_OPTIONS.map((opt) => {
                  const profile = OFGEM_PROFILES[opt];
                  const active = size === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => updateSize(opt)}
                      title={profile.description}
                      className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                        active
                          ? "bg-[var(--btn-active-bg)] text-[var(--btn-active-fg)]"
                          : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                      }`}
                    >
                      {profile.label}
                    </button>
                  );
                })}
              </div>

              {fuelFilter !== "gas" ? (
                <button
                  type="button"
                  role="switch"
                  aria-checked={hasEv}
                  onClick={toggleEv}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    hasEv
                      ? "border-[var(--offpeak-border)] bg-[var(--offpeak-bg)] text-[var(--offpeak)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{
                      backgroundColor: hasEv ? "var(--offpeak)" : "var(--border-strong)",
                    }}
                  />
                  EV at home
                </button>
              ) : null}
            </>
          ) : null}
        </div>
      </div>

      {/* Dedicated Electricity & Gas Cards */}
      <div
        className={`grid grid-cols-1 ${fuelFilter === "all" ? "md:grid-cols-2" : ""} gap-6`}
      >
        {/* ELECTRICITY SECTION */}
        {fuelFilter !== "gas" ? (
        <article className="dashboard-card p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Zap className="h-4 w-4 text-[var(--ink-muted)]" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
                  Electricity
                </h3>
              </div>
              <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                {tariff.offPeakRatePence.toFixed(1)}p / {tariff.standardRatePence.toFixed(1)}p
              </span>
            </div>

            <div className="mt-4 flex items-baseline justify-between gap-4 tabular-nums">
              <div>
                <div className="text-2xl font-semibold text-[var(--ink-primary)]">
                  {formatPounds(snapshot.elecCostPence)}
                </div>
                <div className="text-xs text-[var(--ink-muted)] mt-0.5">
                  Includes {formatPounds(snapshot.elecStandingPence)} standing charge
                </div>
              </div>
              <div className="text-right">
                <div className="text-lg font-semibold text-[var(--ink-primary)]">
                  {Math.round(snapshot.elecKwh).toLocaleString()} kWh
                </div>
                <div className="text-xs text-[var(--offpeak)] font-medium mt-0.5">
                  {snapshot.elecOffPeakSharePct}% off-peak
                </div>
              </div>
            </div>

            {/* Off-peak vs Peak bar */}
            <div className="mt-4 space-y-1.5">
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                <div
                  style={{ width: `${snapshot.elecOffPeakSharePct}%` }}
                  className="bg-[var(--offpeak)]"
                />
                <div
                  style={{ width: `${100 - snapshot.elecOffPeakSharePct}%` }}
                  className="bg-[var(--peak)]"
                />
              </div>
              <div className="flex justify-between text-xs text-[var(--ink-muted)] tabular-nums">
                <span>Off-peak: {Math.round(snapshot.elecOffPeakKwh)} kWh</span>
                <span>Day/peak: {Math.round(snapshot.elecPeakKwh)} kWh</span>
              </div>
            </div>
          </div>

          {/* Ofgem Electricity Comparison */}
          {showBenchmark ? (
          <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[var(--ink-secondary)]">
                Ofgem {OFGEM_PROFILES[size].label} home{hasEv ? " + EV" : ""}
              </span>
              <span
                className={`font-semibold ${
                  elecCompare.status === "below"
                    ? "text-[var(--offpeak)]"
                    : elecCompare.status === "above"
                      ? "text-[var(--peak)]"
                      : "text-[var(--ink-secondary)]"
                }`}
              >
                {elecCompare.verdict}
              </span>
            </div>

            <div className="space-y-1.5 text-xs tabular-nums">
              <div className="flex items-center gap-3">
                <span className="w-16 text-[var(--ink-muted)]">You</span>
                <div className="flex-1 h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                  <div
                    style={{ width: `${Math.min(100, (snapshot.elecKwh / elecMax) * 100)}%` }}
                    className={`h-full rounded-full ${
                      elecCompare.status === "above"
                        ? "bg-[var(--peak)]"
                        : "bg-[var(--offpeak)]"
                    }`}
                  />
                </div>
                <span className="w-24 shrink-0 whitespace-nowrap text-right font-medium text-[var(--ink-primary)]">
                  {Math.round(snapshot.elecKwh).toLocaleString()} kWh
                </span>
              </div>

              <div className="flex items-center gap-3">
                <span className="w-16 text-[var(--ink-muted)]">Typical</span>
                <div className="flex-1 h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                  <div
                    style={{ width: `${Math.min(100, (benchmark.elecKwh / elecMax) * 100)}%` }}
                    className="h-full rounded-full bg-[var(--standing)]"
                  />
                </div>
                <span className="w-24 shrink-0 whitespace-nowrap text-right text-[var(--ink-muted)]">
                  {benchmark.elecKwh.toLocaleString()} kWh
                </span>
              </div>
            </div>
          </div>
          ) : null}
        </article>
        ) : null}

        {/* GAS SECTION */}
        {fuelFilter !== "electricity" ? (
        <article className="dashboard-card p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Flame className="h-4 w-4 text-[var(--ink-muted)]" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
                  Gas (heating &amp; hot water)
                </h3>
              </div>
              <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                {tariff.gasUnitRatePence.toFixed(1)}p/kWh
              </span>
            </div>

            <div className="mt-4 flex items-baseline justify-between gap-4 tabular-nums">
              <div>
                <div className="text-2xl font-semibold text-[var(--ink-primary)]">
                  {formatPounds(snapshot.gasCostPence)}
                </div>
                <div className="text-xs text-[var(--ink-muted)] mt-0.5">
                  Includes {formatPounds(snapshot.gasStandingPence)} standing charge
                </div>
              </div>
              <div className="text-right">
                <div className="text-lg font-semibold text-[var(--ink-primary)]">
                  {Math.round(snapshot.gasKwh).toLocaleString()} kWh
                </div>
                <div className="text-xs text-[var(--gas)] font-medium mt-0.5">
                  {Math.round(
                    snapshot.gasKwh /
                      (period === "week" ? 7 : period === "month" ? 28 : 365)
                  )}{" "}
                  kWh/day avg
                </div>
              </div>
            </div>

            {/* Gas share of total household bill */}
            <div className="mt-4 space-y-1.5">
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                <div
                  style={{
                    width: `${
                      snapshot.totalPence > 0
                        ? Math.round((snapshot.gasCostPence / snapshot.totalPence) * 100)
                        : 0
                    }%`,
                  }}
                  className="bg-[var(--gas)]"
                />
              </div>
              <div className="flex justify-between text-xs text-[var(--ink-muted)] tabular-nums">
                <span>
                  {snapshot.totalPence > 0
                    ? Math.round((snapshot.gasCostPence / snapshot.totalPence) * 100)
                    : 0}
                  % of your total energy bill
                </span>
                <span>Standing {tariff.gasStandingPence.toFixed(1)}p/day</span>
              </div>
            </div>
          </div>

          {/* Ofgem Gas Comparison */}
          {showBenchmark ? (
          <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[var(--ink-secondary)]">
                Ofgem {OFGEM_PROFILES[size].label} home ({OFGEM_PROFILES[size].description})
              </span>
              <span
                className={`font-semibold ${
                  gasCompare.status === "below"
                    ? "text-[var(--offpeak)]"
                    : gasCompare.status === "above"
                      ? "text-[var(--peak)]"
                      : "text-[var(--ink-secondary)]"
                }`}
              >
                {gasCompare.verdict}
              </span>
            </div>

            <div className="space-y-1.5 text-xs tabular-nums">
              <div className="flex items-center gap-3">
                <span className="w-16 text-[var(--ink-muted)]">You</span>
                <div className="flex-1 h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                  <div
                    style={{ width: `${Math.min(100, (snapshot.gasKwh / gasMax) * 100)}%` }}
                    className={`h-full rounded-full ${
                      gasCompare.status === "above" ? "bg-[var(--peak)]" : "bg-[var(--gas)]"
                    }`}
                  />
                </div>
                <span className="w-24 shrink-0 whitespace-nowrap text-right font-medium text-[var(--ink-primary)]">
                  {Math.round(snapshot.gasKwh).toLocaleString()} kWh
                </span>
              </div>

              <div className="flex items-center gap-3">
                <span className="w-16 text-[var(--ink-muted)]">Typical</span>
                <div className="flex-1 h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                  <div
                    style={{ width: `${Math.min(100, (benchmark.gasKwh / gasMax) * 100)}%` }}
                    className="h-full rounded-full bg-[var(--standing)]"
                  />
                </div>
                <span className="w-24 shrink-0 whitespace-nowrap text-right text-[var(--ink-muted)]">
                  {benchmark.gasKwh.toLocaleString()} kWh
                </span>
              </div>
            </div>
          </div>
          ) : null}
        </article>
        ) : null}
      </div>
    </section>
  );
}
