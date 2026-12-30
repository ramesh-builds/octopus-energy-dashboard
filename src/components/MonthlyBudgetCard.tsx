"use client";

import { useState } from "react";
import { Pencil, Check } from "lucide-react";
import { formatPounds } from "@/lib/octopus/tariffs";

interface MonthlyBudgetCardProps {
  monthToDatePence: number;
  projectedMonthPence: number;
  daysElapsedInMonth: number;
  daysInMonth: number;
  directDebitPounds: number;
  onChangeDirectDebit: (pounds: number) => void;
  offPeakSharePct: number;
}

export function MonthlyBudgetCard({
  monthToDatePence,
  projectedMonthPence,
  daysElapsedInMonth,
  daysInMonth,
  directDebitPounds,
  onChangeDirectDebit,
  offPeakSharePct,
}: MonthlyBudgetCardProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(directDebitPounds));

  const saveDebit = () => {
    const parsed = Number(draft);
    if (Number.isFinite(parsed) && parsed >= 20 && parsed <= 2000) {
      onChangeDirectDebit(parsed);
    } else {
      setDraft(String(directDebitPounds));
    }
    setEditing(false);
  };

  const budgetPence = directDebitPounds * 100;
  const spentPct = Math.min(100, (monthToDatePence / budgetPence) * 100);
  const pacePct = Math.min(100, (daysElapsedInMonth / daysInMonth) * 100);
  const projectedDiffPence = projectedMonthPence - budgetPence;
  const isOnTrack = projectedDiffPence <= 0;

  return (
    <section
      aria-labelledby="budget-heading"
      className="dashboard-card p-5 sm:p-6 flex flex-col justify-between gap-6"
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2
              id="budget-heading"
              className="text-sm font-semibold text-[var(--ink-primary)]"
            >
              Monthly Direct Debit pace
            </h2>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5 tabular-nums">
              Day {daysElapsedInMonth} of {daysInMonth}
            </p>
          </div>

          {editing ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveDebit();
              }}
              className="flex items-center gap-1"
            >
              <label htmlFor="debit-input" className="sr-only">
                Monthly Direct Debit in pounds
              </label>
              <span className="text-xs text-[var(--ink-muted)]">£</span>
              <input
                id="debit-input"
                type="number"
                min={20}
                max={2000}
                step={5}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                className="w-16 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-xs font-medium tabular-nums text-[var(--ink-primary)]"
                autoFocus
              />
              <button
                type="submit"
                aria-label="Save Direct Debit"
                className="rounded-md bg-[var(--btn-active-bg)] p-1 text-[var(--btn-active-fg)] cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                setDraft(String(directDebitPounds));
                setEditing(true);
              }}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] cursor-pointer tabular-nums"
            >
              £{directDebitPounds}/mo
              <Pencil className="h-3 w-3 text-[var(--ink-muted)]" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="mt-5 flex items-baseline justify-between tabular-nums">
          <div>
            <div className="text-xs text-[var(--ink-muted)]">Spent so far</div>
            <div className="text-2xl font-semibold text-[var(--ink-primary)] mt-0.5">
              {formatPounds(monthToDatePence)}
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs text-[var(--ink-muted)]">Projected month</div>
            <div
              className={`text-lg font-semibold mt-0.5 ${
                isOnTrack ? "text-[var(--offpeak)]" : "text-[var(--peak)]"
              }`}
            >
              {formatPounds(projectedMonthPence)}
            </div>
          </div>
        </div>

        {/* Progress bar with calendar pace marker */}
        <div className="mt-4">
          <div className="relative h-3 w-full rounded-full bg-[var(--bg-subtle)]">
            <div
              style={{ width: `${spentPct}%` }}
              className={`h-full rounded-full transition-colors ${
                isOnTrack ? "bg-[var(--offpeak)]" : "bg-[var(--peak)]"
              }`}
            />
            <div
              style={{ left: `${pacePct}%` }}
              className="absolute -top-1 -bottom-1 w-0.5 bg-[var(--ink-primary)] rounded-full"
              title={`Calendar pace: ${Math.round(pacePct)}% through the month`}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-xs">
            <span
              className={`font-medium ${
                isOnTrack ? "text-[var(--offpeak)]" : "text-[var(--peak)]"
              }`}
            >
              {isOnTrack
                ? `On track — about ${formatPounds(Math.abs(projectedDiffPence))} under budget`
                : `Tracking about ${formatPounds(projectedDiffPence)} over Direct Debit`}
            </span>
          </div>
        </div>
      </div>

      {/* Household Off-Peak Habit Score */}
      <div className="rounded-xl border border-[var(--offpeak-border)] bg-[var(--offpeak-bg)]/65 p-4">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-xs font-medium text-[var(--ink-secondary)]">
            Off-peak electricity share
          </span>
          <span className="text-xl font-semibold tabular-nums text-[var(--offpeak)]">
            {offPeakSharePct}%
          </span>
        </div>
        <p className="mt-1 text-xs text-[var(--ink-secondary)] leading-relaxed">
          {offPeakSharePct >= 55
            ? "Great shift — more than half of your electricity ran during cheap off-peak hours."
            : "Tip: Delaying the dishwasher or washing machine to your cheap window lifts this quickly."}
        </p>
      </div>
    </section>
  );
}
