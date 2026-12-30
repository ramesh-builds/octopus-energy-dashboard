"use client";

import { useEffect, useRef } from "react";
import { CheckCircle2, KeyRound, X } from "lucide-react";

interface ConnectOctopusDialogProps {
  open: boolean;
  onClose: () => void;
  hasEnvCredentials: boolean;
  mode: "demo" | "live";
  accountMasked?: string;
  liveError?: string;
  onSwitchSource: (source: "demo" | "live") => void;
}

export function ConnectOctopusDialog({
  open,
  onClose,
  hasEnvCredentials,
  mode,
  accountMasked,
  liveError,
  onSwitchSource,
}: ConnectOctopusDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Light-dismiss fallback for Safari / browsers without closedby="any" support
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
      if (!inside) {
        dialog.close();
      }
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
      aria-labelledby="connect-dialog-title"
      className="energy-dialog"
    >
      <div className="p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--offpeak-bg)] text-[var(--offpeak)]">
              <KeyRound className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="connect-dialog-title"
                className="text-base font-semibold text-[var(--ink-primary)]"
              >
                Connect your Octopus Energy account
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                Your API key stays on your local server in .env.local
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

        <div className="mt-5 space-y-4 text-sm text-[var(--ink-secondary)]">
          {hasEnvCredentials ? (
            <div className="rounded-xl border border-[var(--offpeak-border)] bg-[var(--offpeak-bg)] p-3.5 flex items-start gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-[var(--offpeak)] shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed">
                <span className="font-semibold text-[var(--ink-primary)]">
                  Credentials detected in .env.local
                </span>
                {accountMasked ? ` (${accountMasked})` : ""}. You can switch between your
                live smart meter data and demo mode below.
              </div>
            </div>
          ) : (
            <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
              To keep your API key private, this dashboard never asks you to type it into
              the browser. Create a <code className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[var(--ink-primary)]">.env.local</code>{" "}
              file in the project root (copied from <code className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[var(--ink-primary)]">.env.example</code>) with these two lines:
            </p>
          )}

          {liveError ? (
            <div className="rounded-xl border border-[var(--peak-border)] bg-[var(--peak-bg)] p-3 text-xs text-[var(--peak)]">
              Last live API check returned: {liveError}
            </div>
          ) : null}

          <pre className="overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 text-xs text-[var(--ink-primary)] leading-relaxed">
{`OCTOPUS_API_KEY=sk_live_your_key_here
OCTOPUS_ACCOUNT_NUMBER=A-XXXXXXXX
OCTOPUS_MONTHLY_DIRECT_DEBIT=165`}
          </pre>

          <ol className="list-decimal pl-5 space-y-1.5 text-xs text-[var(--ink-muted)]">
            <li>
              Find your API key in Octopus Energy under{" "}
              <span className="font-medium text-[var(--ink-primary)]">
                My Account → Developer settings
              </span>
              .
            </li>
            <li>
              Your Account Number (<code className="text-[var(--ink-primary)]">A-XXXXXXXX</code>) lets the
              server auto-discover your electricity MPAN, gas MPRN, and tariff.
            </li>
            <li>Restart the dev server and click &ldquo;Use live Octopus data&rdquo;.</li>
          </ol>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5 pt-4 border-t border-[var(--border-subtle)]">
          {hasEnvCredentials ? (
            <>
              <button
                type="button"
                onClick={() => {
                  onSwitchSource(mode === "live" ? "demo" : "live");
                  dialogRef.current?.close();
                }}
                className="rounded-lg bg-[var(--offpeak)] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 cursor-pointer"
              >
                {mode === "live" ? "Switch to demo data" : "Use live Octopus data"}
              </button>
            </>
          ) : null}
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-canvas)] cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </dialog>
  );
}
