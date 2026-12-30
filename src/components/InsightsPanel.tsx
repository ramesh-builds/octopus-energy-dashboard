"use client";

import { useState } from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  Eye,
  Flame,
  Lightbulb,
  Scale,
  TrendingUp,
  Zap,
} from "lucide-react";
import type { DashboardTab } from "./AtAGlanceOverview";
import { formatPounds } from "@/lib/octopus/tariffs";
import type { InsightCategory, MonthlySynopsis } from "@/lib/octopus/types";

interface InsightsPanelProps {
  insights: MonthlySynopsis;
  onNavigateTab: (tab: DashboardTab) => void;
}

const FILTER_TABS: Array<{ id: "all" | InsightCategory; label: string }> = [
  { id: "all", label: "All sections" },
  { id: "electricity", label: "Electricity" },
  { id: "gas", label: "Gas" },
  { id: "trends", label: "Trends" },
  { id: "benchmark", label: "UK Benchmark" },
];

function CategoryIcon({ category }: { category: InsightCategory }) {
  switch (category) {
    case "electricity":
      return <Zap className="h-3.5 w-3.5" aria-hidden="true" />;
    case "gas":
      return <Flame className="h-3.5 w-3.5" aria-hidden="true" />;
    case "trends":
      return <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />;
    case "benchmark":
      return <Scale className="h-3.5 w-3.5" aria-hidden="true" />;
  }
}

export function InsightsPanel({
  insights,
  onNavigateTab,
}: InsightsPanelProps) {
  const [filter, setFilter] = useState<"all" | InsightCategory>("all");

  const visibleItems =
    filter === "all"
      ? insights.items
      : insights.items.filter((i) => i.category === filter);

  const opportunitiesCount = insights.items.filter(
    (i) => i.kind === "opportunity"
  ).length;

  return (
    <div className="space-y-6">
      {/* Executive Monthly Synopsis Hero */}
      <section
        aria-labelledby="insights-synopsis-heading"
        className="dashboard-card p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--offpeak-bg)] text-[var(--offpeak)] border border-[var(--offpeak-border)] px-2.5 py-0.5 text-xs font-semibold">
              <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
              Automated smart meter synopsis · 100% local analysis
            </div>
            <h2
              id="insights-synopsis-heading"
              className="text-lg sm:text-xl font-semibold tracking-tight text-[var(--ink-primary)] leading-snug"
            >
              Last month performance &amp; recommendations
            </h2>
            <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
              {insights.headline}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:flex shrink-0 gap-3 tabular-nums">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-3">
              <div className="text-[11px] text-[var(--ink-muted)]">
                {insights.latestMonthLabel}
              </div>
              <div className="mt-0.5 text-xl font-semibold text-[var(--ink-primary)]">
                {formatPounds(insights.latestMonthPence)}
              </div>
              {insights.monthChangePct !== null && insights.prevMonthLabel ? (
                <div
                  className={`text-[11px] font-medium ${
                    insights.monthChangePct <= 0
                      ? "text-[var(--offpeak)]"
                      : "text-[var(--peak)]"
                  }`}
                >
                  {insights.monthChangePct > 0
                    ? `+${insights.monthChangePct}%`
                    : `${insights.monthChangePct}%`}{" "}
                  vs {insights.prevMonthLabel}
                </div>
              ) : null}
            </div>

            <div className="rounded-xl border border-[var(--offpeak-border)] bg-[var(--offpeak-bg)] px-3.5 py-3">
              <div className="text-[11px] text-[var(--ink-secondary)]">
                Potential savings
              </div>
              <div className="mt-0.5 text-xl font-semibold text-[var(--offpeak)]">
                {insights.estimatedSavingsPencePerMonth >= 100
                  ? `~£${Math.round(insights.estimatedSavingsPencePerMonth / 100)}/mo`
                  : "Looking lean"}
              </div>
              <div className="text-[11px] text-[var(--ink-secondary)]">
                {opportunitiesCount}{" "}
                {opportunitiesCount === 1 ? "action found" : "actions found"}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-3 col-span-2 sm:col-span-1">
              <div className="text-[11px] text-[var(--ink-muted)]">
                Always-on idle
              </div>
              <div className="mt-0.5 text-xl font-semibold text-[var(--ink-primary)]">
                {insights.alwaysOnWatts} W
              </div>
              <div className="text-[11px] text-[var(--ink-muted)]">
                Overnight floor
              </div>
            </div>
          </div>
        </div>

        {/* Section Filter Bar */}
        <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
          <div
            className="inline-flex flex-wrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-xs"
            role="tablist"
            aria-label="Filter insights by section"
          >
            {FILTER_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={filter === t.id}
                onClick={() => setFilter(t.id)}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                  filter === t.id
                    ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <span className="text-xs text-[var(--ink-muted)]">
            Showing {visibleItems.length} of {insights.items.length} findings
          </span>
        </div>
      </section>

      {/* Prioritized Insight Cards */}
      <section
        aria-label="Actionable recommendations"
        className="grid grid-cols-1 md:grid-cols-2 gap-5"
      >
        {visibleItems.map((item) => {
          const badgeStyle =
            item.kind === "opportunity"
              ? "bg-[var(--peak-bg)] text-[var(--peak)] border-[var(--peak-border)]"
              : item.kind === "win"
                ? "bg-[var(--offpeak-bg)] text-[var(--offpeak)] border-[var(--offpeak-border)]"
                : "bg-[var(--gas-bg)] text-[var(--gas)] border-[var(--border-subtle)]";

          return (
            <article
              key={item.id}
              className="dashboard-card p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-muted)]">
                    <CategoryIcon category={item.category} />
                    {item.categoryLabel}
                  </span>

                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums ${badgeStyle}`}
                  >
                    {item.kind === "win" ? (
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    ) : item.kind === "watch" ? (
                      <Eye className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <Lightbulb className="h-3 w-3" aria-hidden="true" />
                    )}
                    {item.impactLabel}
                  </span>
                </div>

                <h3 className="text-base font-semibold text-[var(--ink-primary)] leading-snug">
                  {item.title}
                </h3>

                <p className="text-xs sm:text-sm text-[var(--ink-secondary)] leading-relaxed">
                  {item.finding}
                </p>
              </div>

              <div className="space-y-3 pt-3 border-t border-[var(--border-subtle)]">
                <div className="rounded-xl bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs text-[var(--ink-secondary)] leading-relaxed">
                  <strong className="text-[var(--ink-primary)]">What to try:</strong>{" "}
                  {item.action}
                </div>

                <button
                  type="button"
                  onClick={() => onNavigateTab(item.category)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--offpeak)] hover:underline cursor-pointer"
                >
                  Inspect in {item.categoryLabel}
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}
