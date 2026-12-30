"use client";

import { useEffect, useState, useTransition } from "react";
import { Check, Moon, Pencil, SlidersHorizontal, Sun, Wind } from "lucide-react";
import { AtAGlanceOverview, type DashboardTab } from "./AtAGlanceOverview";
import { ConnectOctopusDialog } from "./ConnectOctopusDialog";
import { ElectricityAndGasSplit } from "./ElectricityAndGasSplit";
import { InsightsPanel } from "./InsightsPanel";
import { MonthlyBudgetCard } from "./MonthlyBudgetCard";
import { PeriodHistoryChart } from "./PeriodHistoryChart";
import { TariffClockHero } from "./TariffClockHero";
import { UsagePatternsCard } from "./UsagePatternsCard";
import { YesterdayBreakdown } from "./YesterdayBreakdown";
import type { HouseholdSize } from "@/lib/octopus/ofgem";
import type {
  DashboardPayload,
  SnapshotPeriod,
  TariffPresetId,
} from "@/lib/octopus/types";

interface EnergyDashboardProps {
  initialData?: DashboardPayload;
}

const TARIFF_OPTIONS: Array<{ id: TariffPresetId; label: string }> = [
  { id: "intelligent-go", label: "Intelligent Go" },
  { id: "octopus-go", label: "Octopus Go" },
  { id: "cosy", label: "Cosy" },
];

const NAV_TABS: Array<{ id: DashboardTab; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "electricity", label: "Electricity" },
  { id: "gas", label: "Gas" },
  { id: "trends", label: "Trends" },
  { id: "benchmark", label: "UK Benchmark" },
  { id: "insights", label: "Insights" },
];

const SIZE_STORAGE_KEY = "octopus_home_size_v1";
const EV_STORAGE_KEY = "octopus_home_has_ev_v1";
const DEBIT_STORAGE_KEY = "octopus_home_direct_debit_v1";
const NAMES_STORAGE_KEY = "octopus_household_names_v1";
const THEME_STORAGE_KEY = "octopus_theme_v1";

export function EnergyDashboard({ initialData }: EnergyDashboardProps) {
  const [data, setData] = useState<DashboardPayload | null>(initialData ?? null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DashboardTab>("overview");
  const [selectedDate, setSelectedDate] = useState<string>(
    initialData?.yesterday.date ?? ""
  );
  const [period, setPeriod] = useState<SnapshotPeriod>("week");
  const [householdSize, setHouseholdSize] = useState<HouseholdSize>("medium");
  const [hasEv, setHasEv] = useState<boolean>(true);
  const [directDebitPounds, setDirectDebitPounds] = useState<number>(
    initialData?.defaultDirectDebitPounds ?? 165
  );
  const [householdNames, setHouseholdNames] = useState<string>(
    initialData?.defaultHouseholdNames ?? "XX and YY"
  );
  const [editingNames, setEditingNames] = useState(false);
  const [namesDraft, setNamesDraft] = useState<string>(
    initialData?.defaultHouseholdNames ?? "XX and YY"
  );
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;

    const readLocalPrefs = () => {
      let hasSavedNames = false;
      let hasSavedDebit = false;
      try {
        const savedSize = window.localStorage.getItem(SIZE_STORAGE_KEY);
        if (savedSize === "small" || savedSize === "medium" || savedSize === "large") {
          setHouseholdSize(savedSize);
        }
        const savedEv = window.localStorage.getItem(EV_STORAGE_KEY);
        if (savedEv === "true" || savedEv === "false") {
          setHasEv(savedEv === "true");
        }
        const savedDebit = window.localStorage.getItem(DEBIT_STORAGE_KEY);
        if (savedDebit) {
          const num = Number(savedDebit);
          if (Number.isFinite(num) && num >= 20 && num <= 2000) {
            setDirectDebitPounds(num);
            hasSavedDebit = true;
          }
        }
        const savedNames = window.localStorage.getItem(NAMES_STORAGE_KEY);
        if (savedNames && savedNames.trim().length > 0) {
          setHouseholdNames(savedNames.trim());
          setNamesDraft(savedNames.trim());
          hasSavedNames = true;
        }
        const domTheme = document.documentElement.dataset.theme;
        if (domTheme === "dark") {
          setTheme("dark");
        }
      } catch {
        // Ignore storage errors
      }
      return { hasSavedNames, hasSavedDebit };
    };

    if (initialData) {
      queueMicrotask(() => {
        if (!cancelled) readLocalPrefs();
      });
      return () => {
        cancelled = true;
      };
    }

    fetch("/api/energy?tariff=intelligent-go&source=auto")
      .then(async (res) => {
        if (!res.ok) throw new Error(`Server returned ${res.status}`);
        return (await res.json()) as DashboardPayload;
      })
      .then((payload) => {
        if (cancelled) return;
        const { hasSavedNames, hasSavedDebit } = readLocalPrefs();
        setData(payload);
        setSelectedDate(payload.yesterday.date);
        if (!hasSavedDebit) {
          setDirectDebitPounds(payload.defaultDirectDebitPounds);
        }
        if (!hasSavedNames) {
          setHouseholdNames(payload.defaultHouseholdNames);
          setNamesDraft(payload.defaultHouseholdNames);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        readLocalPrefs();
        setLoadError(
          err instanceof Error
            ? err.message
            : "Could not load energy data from Python server."
        );
      });

    return () => {
      cancelled = true;
    };
  }, [initialData]);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  const saveHouseholdNames = () => {
    const cleaned = namesDraft.trim();
    const fallbackName = data?.defaultHouseholdNames ?? "XX and YY";
    const next = cleaned.length > 0 ? cleaned : fallbackName;
    setHouseholdNames(next);
    setNamesDraft(next);
    setEditingNames(false);
    try {
      window.localStorage.setItem(NAMES_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  const updateHouseholdSize = (next: HouseholdSize) => {
    setHouseholdSize(next);
    try {
      window.localStorage.setItem(SIZE_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  const toggleHasEv = () => {
    const next = !hasEv;
    setHasEv(next);
    try {
      window.localStorage.setItem(EV_STORAGE_KEY, String(next));
    } catch {
      // ignore
    }
  };

  const updateDirectDebit = (pounds: number) => {
    setDirectDebitPounds(pounds);
    try {
      window.localStorage.setItem(DEBIT_STORAGE_KEY, String(pounds));
    } catch {
      // ignore
    }
  };

  const fetchEnergy = (tariffId: TariffPresetId, source: "demo" | "live" | "auto") => {
    startTransition(async () => {
      try {
        const res = await fetch(`/api/energy?tariff=${tariffId}&source=${source}`);
        if (!res.ok) return;
        const nextPayload = (await res.json()) as DashboardPayload;
        setData(nextPayload);
        setSelectedDate(nextPayload.yesterday.date);
      } catch {
        // Keep current payload on transient error
      }
    });
  };

  if (!data) {
    return (
      <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-10 py-8 space-y-5">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-semibold tracking-tight text-[var(--ink-primary)]">
            My Octopus — Welcome, {householdNames}
          </h1>
        </div>
        {loadError ? (
          <div className="dashboard-card p-6 text-sm text-[var(--peak)]">
            Could not load energy data: {loadError}. Make sure{" "}
            <code className="font-mono">python3 server.py</code> is running on port 8767.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="dashboard-card h-56 lg:col-span-7 opacity-60" />
            <div className="dashboard-card h-56 lg:col-span-5 opacity-60" />
          </div>
        )}
      </div>
    );
  }

  const selectedDay =
    data.last7Days.find((d) => d.date === selectedDate) ?? data.yesterday;
  const isYesterday = selectedDay.date === data.yesterday.date;
  const activeSnapshot = data.snapshots[period];
  const opportunityCount =
    data.insights?.items.filter((i) => i.kind === "opportunity").length ?? 0;
  const grid = data.gridCarbon;
  const gridIsGreen = grid.index === "very low" || grid.index === "low";
  const gridIndexCap =
    grid.index.charAt(0).toUpperCase() + grid.index.slice(1);

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-10 py-5 sm:py-7 space-y-5">
      {/* Compact Header */}
      <header className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight text-[var(--ink-primary)]">
                My Octopus — Welcome,{" "}
                {editingNames ? null : <span>{householdNames}</span>}
              </h1>

              {editingNames ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveHouseholdNames();
                  }}
                  className="inline-flex items-center gap-1.5"
                >
                  <label htmlFor="household-names-input" className="sr-only">
                    Household names
                  </label>
                  <input
                    id="household-names-input"
                    type="text"
                    value={namesDraft}
                    onChange={(e) => setNamesDraft(e.target.value)}
                    placeholder="e.g. Alex and Sam"
                    maxLength={40}
                    autoFocus
                    className="w-40 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-0.5 text-sm font-medium text-[var(--ink-primary)]"
                  />
                  <button
                    type="submit"
                    aria-label="Save names"
                    className="rounded-md bg-[var(--btn-active-bg)] p-1 text-[var(--btn-active-fg)] cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setNamesDraft(householdNames);
                    setEditingNames(true);
                  }}
                  aria-label="Edit welcome names"
                  title="Edit names"
                  className="rounded-md p-1 text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              )}

              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  data.mode === "live"
                    ? "bg-[var(--offpeak-bg)] text-[var(--offpeak)]"
                    : "bg-[var(--bg-subtle)] text-[var(--ink-secondary)]"
                }`}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{
                    backgroundColor:
                      data.mode === "live" ? "var(--offpeak)" : "var(--ink-muted)",
                  }}
                />
                {data.mode === "live"
                  ? `Live · ${data.accountMasked ?? "Octopus"}`
                  : "Demo mode"}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
              {data.tariff.name} · {data.dataLagNote}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            {data.mode === "demo" ? (
              <div
                className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-xs"
                role="group"
                aria-label="Choose Octopus tariff preset"
              >
                {TARIFF_OPTIONS.map((opt) => {
                  const active = data.tariffId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isPending}
                      onClick={() => fetchEnergy(opt.id, "demo")}
                      className={`rounded-md px-2.5 py-1.5 font-medium transition-colors cursor-pointer ${
                        active
                          ? "bg-[var(--btn-active-bg)] text-[var(--btn-active-fg)]"
                          : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            ) : null}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              title={theme === "dark" ? "Light mode" : "Dark mode"}
              className="inline-flex items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1.5 text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4 text-[var(--amber-ring)]" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4 text-[var(--ink-muted)]" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setDialogOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              <SlidersHorizontal
                className="h-3.5 w-3.5 text-[var(--ink-muted)]"
                aria-hidden="true"
              />
              {data.mode === "live" ? "Octopus settings" : "Connect Octopus"}
            </button>
          </div>
        </div>

        {/* Primary View Tabs + Compact UK Grid Greenness Pill */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)]">
          <nav
            aria-label="Dashboard sections"
            className="flex items-center gap-1 overflow-x-auto"
          >
            {NAV_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative inline-flex items-center gap-1.5 whitespace-nowrap px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                    active
                      ? "text-[var(--ink-primary)]"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {tab.label}
                  {tab.id === "insights" && opportunityCount > 0 ? (
                    <span className="rounded-full bg-[var(--peak-bg)] border border-[var(--peak-border)] px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular-nums text-[var(--peak)]">
                      {opportunityCount}
                    </span>
                  ) : null}
                  {active ? (
                    <span
                      className="absolute inset-x-0 bottom-0 h-0.5 bg-[var(--ink-primary)] rounded-full"
                      aria-hidden="true"
                    />
                  ) : null}
                </button>
              );
            })}
          </nav>

          <div
            className="mb-1.5 inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs tabular-nums"
            title={`UK National Grid: ${grid.gCo2PerKwh} gCO₂/kWh · ${grid.windPct}% wind${grid.solarPct > 0 ? `, ${grid.solarPct}% solar` : ""}`}
          >
            <Wind
              className="h-3.5 w-3.5 text-[var(--offpeak)] shrink-0"
              aria-hidden="true"
            />
            <span className="text-[var(--ink-muted)]">UK Grid:</span>
            <span
              className={`font-semibold ${
                gridIsGreen ? "text-[var(--offpeak)]" : "text-[var(--peak)]"
              }`}
            >
              {gridIndexCap}
            </span>
            <span className="text-[var(--ink-muted)]">
              · {grid.renewablesPct}% green
            </span>
          </div>
        </div>
      </header>

      {/* Tab Content */}
      <main
        className={`space-y-6 transition-opacity ${
          isPending ? "opacity-75" : "opacity-100"
        }`}
      >
        {activeTab === "overview" ? (
          <AtAGlanceOverview
            data={data}
            householdSize={householdSize}
            hasEv={hasEv}
            onNavigateTab={setActiveTab}
          />
        ) : null}

        {activeTab === "electricity" ? (
          <>
            <ElectricityAndGasSplit
              snapshot={activeSnapshot}
              period={period}
              onChangePeriod={setPeriod}
              currentMonthIndex={data.currentMonthIndex}
              tariff={data.tariff}
              householdSize={householdSize}
              hasEv={hasEv}
              onChangeSize={updateHouseholdSize}
              onToggleEv={toggleHasEv}
              fuelFilter="electricity"
              showBenchmark={false}
            />
            <TariffClockHero tariff={data.tariff} />
            <UsagePatternsCard
              key="patterns-elec"
              patterns={data.patterns}
              initialMetric="elec"
            />
          </>
        ) : null}

        {activeTab === "gas" ? (
          <>
            <ElectricityAndGasSplit
              snapshot={activeSnapshot}
              period={period}
              onChangePeriod={setPeriod}
              currentMonthIndex={data.currentMonthIndex}
              tariff={data.tariff}
              householdSize={householdSize}
              hasEv={hasEv}
              onChangeSize={updateHouseholdSize}
              onToggleEv={toggleHasEv}
              fuelFilter="gas"
              showBenchmark={false}
            />
            <UsagePatternsCard
              key="patterns-gas"
              patterns={data.patterns}
              initialMetric="gas"
            />
          </>
        ) : null}

        {activeTab === "benchmark" ? (
          <ElectricityAndGasSplit
            snapshot={activeSnapshot}
            period={period}
            onChangePeriod={setPeriod}
            currentMonthIndex={data.currentMonthIndex}
            tariff={data.tariff}
            householdSize={householdSize}
            hasEv={hasEv}
            onChangeSize={updateHouseholdSize}
            onToggleEv={toggleHasEv}
            fuelFilter="all"
            showBenchmark={true}
          />
        ) : null}

        {activeTab === "insights" && data.insights ? (
          <InsightsPanel
            insights={data.insights}
            onNavigateTab={setActiveTab}
          />
        ) : null}

        {activeTab === "trends" ? (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8">
                <YesterdayBreakdown
                  day={selectedDay}
                  isYesterday={isYesterday}
                  sevenDayAvgPence={data.sevenDayAvgPence}
                />
              </div>
              <div className="lg:col-span-4">
                <MonthlyBudgetCard
                  monthToDatePence={data.monthToDatePence}
                  projectedMonthPence={data.projectedMonthPence}
                  daysElapsedInMonth={data.daysElapsedInMonth}
                  daysInMonth={data.daysInMonth}
                  directDebitPounds={directDebitPounds}
                  onChangeDirectDebit={updateDirectDebit}
                  offPeakSharePct={selectedDay.offPeakSharePct}
                />
              </div>
            </div>

            <PeriodHistoryChart
              period={period}
              onChangePeriod={setPeriod}
              snapshot={activeSnapshot}
              selectedDate={selectedDay.date}
              onSelectDate={setSelectedDate}
            />

            <UsagePatternsCard
              key="patterns-cost"
              patterns={data.patterns}
              initialMetric="cost"
            />
          </>
        ) : null}
      </main>

      <footer className="pt-2 pb-4 text-xs text-[var(--ink-muted)] flex flex-wrap items-center justify-between gap-2">
        <span>
          Standing charges included ({data.tariff.elecStandingPence.toFixed(1)}p elec +{" "}
          {data.tariff.gasStandingPence.toFixed(1)}p gas/day)
        </span>
        <span>Ofgem TDCV benchmarks seasonally weighted for UK homes</span>
      </footer>

      <ConnectOctopusDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        hasEnvCredentials={data.hasEnvCredentials}
        mode={data.mode}
        accountMasked={data.accountMasked}
        liveError={data.liveError}
        onSwitchSource={(source) => fetchEnergy(data.tariffId, source)}
      />
    </div>
  );
}
