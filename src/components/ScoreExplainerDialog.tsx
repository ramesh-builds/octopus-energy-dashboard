"use client";

import { useEffect, useRef } from "react";
import { Info, X } from "lucide-react";

interface ScoreExplainerDialogProps {
  open: boolean;
  onClose: () => void;
  homeScore: number;
  offPeakSharePct: number;
  offPeakRingPct: number;
  gasDiffPct: number;
  gasRingPct: number;
  smartDaysCount: number;
  totalDays: number;
  streakRingPct: number;
  weekElecKwh: number;
  weekGasKwh: number;
  benchElecKwh: number;
  benchGasKwh: number;
  co2SavedKgWeek: number;
  treesEquivalentYear: number;
  householdLabel: string;
}

export function ScoreExplainerDialog({
  open,
  onClose,
  homeScore,
  offPeakSharePct,
  offPeakRingPct,
  gasDiffPct,
  gasRingPct,
  smartDaysCount,
  totalDays,
  streakRingPct,
  weekElecKwh,
  weekGasKwh,
  benchElecKwh,
  benchGasKwh,
  co2SavedKgWeek,
  treesEquivalentYear,
  householdLabel,
}: ScoreExplainerDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => onClose();
    dialog.addEventListener("close", handleClose);

    const handleBackdropClick = (event: MouseEvent) => {
      if ("closedBy" in HTMLDialogElement.prototype) return;
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) dialog.close();
    };

    dialog.addEventListener("click", handleBackdropClick);
    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("click", handleBackdropClick);
    };
  }, [onClose]);

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby="score-explainer-title"
      className="energy-dialog"
    >
      <div className="p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--offpeak-bg)] text-[var(--offpeak)]">
              <Info className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="score-explainer-title"
                className="text-base font-semibold text-[var(--ink-primary)]"
              >
                How your score &amp; carbon are calculated
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                100% derived from your smart meter readings + UK Ofgem &amp; DEFRA data
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close dialog"
            className="rounded-lg p-1.5 text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Home Energy Score Formula */}
        <div className="space-y-2.5">
          <div className="flex items-baseline justify-between">
            <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
              Home Energy Score
            </h3>
            <span className="text-sm font-semibold tabular-nums text-[var(--offpeak)]">
              {homeScore} / 100
            </span>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 space-y-2.5 text-xs tabular-nums">
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="font-medium text-[var(--ink-primary)]">
                  40% · Off-Peak Electricity Shift
                </span>
                <div className="text-[var(--ink-muted)]">
                  {offPeakSharePct}% off-peak vs. 55% goal
                </div>
              </div>
              <span className="font-semibold text-[var(--offpeak)]">
                {offPeakRingPct} pts
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
              <div>
                <span className="font-medium text-[var(--ink-primary)]">
                  35% · Gas vs. UK {householdLabel} Home
                </span>
                <div className="text-[var(--ink-muted)]">
                  {gasDiffPct <= 0
                    ? `${Math.abs(gasDiffPct)}% below typical UK home`
                    : `${gasDiffPct}% above typical UK home`}
                </div>
              </div>
              <span className="font-semibold text-[var(--gas)]">
                {gasRingPct} pts
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
              <div>
                <span className="font-medium text-[var(--ink-primary)]">
                  25% · Smart-Shift Consistency
                </span>
                <div className="text-[var(--ink-muted)]">
                  {smartDaysCount} of {totalDays} days with ≥30% off-peak electricity
                </div>
              </div>
              <span className="font-semibold text-[var(--amber-ring)]">
                {streakRingPct} pts
              </span>
            </div>
          </div>
        </div>

        {/* Carbon & Trees Calculation */}
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
            Carbon &amp; Trees Equivalent
          </h3>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 space-y-2 text-xs text-[var(--ink-secondary)] leading-relaxed tabular-nums">
            <p>
              Uses official UK DEFRA conversion factors:{" "}
              <strong className="text-[var(--ink-primary)]">0.207 kg CO₂/kWh</strong> for
              electricity and{" "}
              <strong className="text-[var(--ink-primary)]">0.183 kg CO₂/kWh</strong> for gas.
            </p>
            <p>
              This week you used{" "}
              <strong className="text-[var(--ink-primary)]">
                {Math.round(weekElecKwh)} kWh
              </strong>{" "}
              elec (typical: {benchElecKwh} kWh) and{" "}
              <strong className="text-[var(--ink-primary)]">
                {Math.round(weekGasKwh)} kWh
              </strong>{" "}
              gas (typical: {benchGasKwh} kWh).
            </p>
            <p className="text-[var(--ink-primary)] font-medium">
              {co2SavedKgWeek > 0
                ? `That saves ~${co2SavedKgWeek} kg CO₂/week (~${co2SavedKgWeek * 52} kg/year), roughly what ${treesEquivalentYear} mature trees absorb in a year (~21 kg CO₂/tree).`
                : `Your weekly emissions are currently above the typical UK ${householdLabel} home benchmark.`}
            </p>
          </div>
        </div>

        <div className="flex justify-end pt-2 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            Got it
          </button>
        </div>
      </div>
    </dialog>
  );
}
