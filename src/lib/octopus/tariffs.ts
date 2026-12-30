import type { RateBandKind, TariffPresetId, TariffProfile, TariffWindow } from "./types";

export const TARIFF_PRESETS: Record<TariffPresetId, TariffProfile> = {
  "intelligent-go": {
    id: "intelligent-go",
    name: "Intelligent Octopus Go",
    shortName: "Intelligent Go",
    summary: "6 hours cheap overnight (23:30 – 05:30) at 7.0p/kWh",
    offPeakRatePence: 7.0,
    standardRatePence: 24.5,
    peakRatePence: 24.5,
    elecStandingPence: 60.2,
    gasUnitRatePence: 6.1,
    gasStandingPence: 31.6,
    windows: [
      { startMinute: 0, endMinute: 330, label: "Off-peak", kind: "offpeak", ratePence: 7.0 },
      { startMinute: 330, endMinute: 1410, label: "Day rate", kind: "standard", ratePence: 24.5 },
      { startMinute: 1410, endMinute: 1440, label: "Off-peak", kind: "offpeak", ratePence: 7.0 },
    ],
  },
  "octopus-go": {
    id: "octopus-go",
    name: "Octopus Go",
    shortName: "Octopus Go",
    summary: "4 hours cheap overnight (00:30 – 04:30) at 8.5p/kWh",
    offPeakRatePence: 8.5,
    standardRatePence: 24.8,
    peakRatePence: 24.8,
    elecStandingPence: 60.2,
    gasUnitRatePence: 6.1,
    gasStandingPence: 31.6,
    windows: [
      { startMinute: 0, endMinute: 30, label: "Day rate", kind: "standard", ratePence: 24.8 },
      { startMinute: 30, endMinute: 270, label: "Off-peak", kind: "offpeak", ratePence: 8.5 },
      { startMinute: 270, endMinute: 1440, label: "Day rate", kind: "standard", ratePence: 24.8 },
    ],
  },
  cosy: {
    id: "cosy",
    name: "Cosy Octopus",
    shortName: "Cosy Octopus",
    summary: "3 cheap dip windows daily (12.6p/kWh); avoid 16:00 – 19:00 peak (37.8p/kWh)",
    offPeakRatePence: 12.6,
    standardRatePence: 25.2,
    peakRatePence: 37.8,
    elecStandingPence: 60.2,
    gasUnitRatePence: 6.1,
    gasStandingPence: 31.6,
    windows: [
      { startMinute: 0, endMinute: 240, label: "Day rate", kind: "standard", ratePence: 25.2 },
      { startMinute: 240, endMinute: 420, label: "Cosy dip", kind: "offpeak", ratePence: 12.6 },
      { startMinute: 420, endMinute: 780, label: "Day rate", kind: "standard", ratePence: 25.2 },
      { startMinute: 780, endMinute: 960, label: "Cosy dip", kind: "offpeak", ratePence: 12.6 },
      { startMinute: 960, endMinute: 1140, label: "Peak", kind: "peak", ratePence: 37.8 },
      { startMinute: 1140, endMinute: 1320, label: "Day rate", kind: "standard", ratePence: 25.2 },
      { startMinute: 1320, endMinute: 1440, label: "Cosy dip", kind: "offpeak", ratePence: 12.6 },
    ],
  },
};

export function isTariffPresetId(value: string | null | undefined): value is TariffPresetId {
  return value === "intelligent-go" || value === "octopus-go" || value === "cosy";
}

export function getWindowForMinute(tariff: TariffProfile, minuteOfDay: number): TariffWindow {
  const normalized = ((minuteOfDay % 1440) + 1440) % 1440;
  return (
    tariff.windows.find((w) => normalized >= w.startMinute && normalized < w.endMinute) ??
    tariff.windows[0]
  );
}

export function formatMinuteClock(minute: number): string {
  const normalized = ((minute % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export interface CheapSlotStatus {
  currentWindow: TariffWindow;
  isCheapNow: boolean;
  isPeakNow: boolean;
  minutesUntilChange: number;
  nextCheapRangeLabel: string;
  nextCheapStartsInMinutes: number;
  currentBandEndLabel: string;
}

/**
 * Merges overnight wrap-around off-peak windows (e.g. 23:30-24:00 + 00:00-05:30)
 * into a single human-readable range such as "23:30 – 05:30".
 */
function getMergedOffPeakRanges(tariff: TariffProfile): Array<{ start: number; end: number }> {
  const offPeaks = tariff.windows
    .filter((w) => w.kind === "offpeak")
    .map((w) => ({ start: w.startMinute, end: w.endMinute }));

  if (offPeaks.length === 0) return [];

  // Check if last window ends at 1440 and first starts at 0
  if (
    offPeaks.length >= 2 &&
    offPeaks[0].start === 0 &&
    offPeaks[offPeaks.length - 1].end === 1440
  ) {
    const wrapped = {
      start: offPeaks[offPeaks.length - 1].start,
      end: offPeaks[0].end,
    };
    return [...offPeaks.slice(1, -1), wrapped];
  }

  return offPeaks;
}

export function getCheapSlotStatus(tariff: TariffProfile, nowMinute: number): CheapSlotStatus {
  const m = ((Math.floor(nowMinute) % 1440) + 1440) % 1440;
  const currentWindow = getWindowForMinute(tariff, m);
  const isCheapNow = currentWindow.kind === "offpeak";
  const isPeakNow = currentWindow.kind === "peak";

  const ranges = getMergedOffPeakRanges(tariff);

  if (isCheapNow) {
    // Find which merged range contains m
    const active = ranges.find((r) =>
      r.start < r.end ? m >= r.start && m < r.end : m >= r.start || m < r.end
    );
    const endMin = active ? active.end : currentWindow.endMinute;
    const remaining = endMin > m ? endMin - m : 1440 - m + endMin;

    return {
      currentWindow,
      isCheapNow: true,
      isPeakNow: false,
      minutesUntilChange: remaining,
      nextCheapRangeLabel: active
        ? `${formatMinuteClock(active.start)} – ${formatMinuteClock(active.end)}`
        : `${formatMinuteClock(currentWindow.startMinute)} – ${formatMinuteClock(currentWindow.endMinute)}`,
      nextCheapStartsInMinutes: 0,
      currentBandEndLabel: formatMinuteClock(endMin),
    };
  }

  // Find the soonest off-peak range starting after m
  let bestRange = ranges[0];
  let bestWait = Infinity;
  for (const r of ranges) {
    const wait = r.start >= m ? r.start - m : 1440 - m + r.start;
    if (wait < bestWait) {
      bestWait = wait;
      bestRange = r;
    }
  }

  const minutesUntilChange =
    currentWindow.endMinute > m ? currentWindow.endMinute - m : 1440 - m + currentWindow.endMinute;

  return {
    currentWindow,
    isCheapNow: false,
    isPeakNow,
    minutesUntilChange,
    nextCheapRangeLabel: bestRange
      ? `${formatMinuteClock(bestRange.start)} – ${formatMinuteClock(bestRange.end)}`
      : "Overnight",
    nextCheapStartsInMinutes: Number.isFinite(bestWait) ? bestWait : 0,
    currentBandEndLabel: formatMinuteClock(currentWindow.endMinute),
  };
}

export function formatDurationCompact(minutes: number): string {
  const clamped = Math.max(0, Math.round(minutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatPounds(pence: number): string {
  return `£${(pence / 100).toFixed(2)}`;
}

export function formatPenceOrPounds(pence: number): string {
  if (Math.abs(pence) < 100) {
    return `${Math.round(pence)}p`;
  }
  return formatPounds(pence);
}

export function getBandLabel(kind: RateBandKind): string {
  switch (kind) {
    case "offpeak":
      return "Cheap off-peak";
    case "peak":
      return "Peak rate";
    default:
      return "Standard day rate";
  }
}
