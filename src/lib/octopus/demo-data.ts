import { UK_MONTHLY_ELEC_WEIGHTS, UK_MONTHLY_GAS_WEIGHTS } from "./ofgem";
import { formatMinuteClock, getWindowForMinute, TARIFF_PRESETS } from "./tariffs";
import type {
  DailyActivityPoint,
  DashboardPayload,
  DaySummary,
  GridCarbonStatus,
  HalfHourSlot,
  PatternBucketStat,
  PeakWindowHighlight,
  PeriodBarPoint,
  PeriodSnapshot,
  SnapshotPeriod,
  TariffPresetId,
  TariffProfile,
  TimeBucketSummary,
  UsagePatternSummary,
} from "./types";

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function seededNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function buildBuckets(slots: HalfHourSlot[]): TimeBucketSummary[] {
  const defs: Array<{
    id: TimeBucketSummary["id"];
    label: string;
    hoursLabel: string;
    start: number;
    end: number;
  }> = [
    { id: "overnight", label: "Overnight", hoursLabel: "00:00 – 06:00", start: 0, end: 360 },
    { id: "morning", label: "Morning", hoursLabel: "06:00 – 12:00", start: 360, end: 720 },
    { id: "afternoon", label: "Afternoon", hoursLabel: "12:00 – 18:00", start: 720, end: 1080 },
    { id: "evening", label: "Evening", hoursLabel: "18:00 – 00:00", start: 1080, end: 1440 },
  ];

  return defs.map((d) => {
    const matching = slots.filter((s) => s.minuteOfDay >= d.start && s.minuteOfDay < d.end);
    let elecKwh = 0;
    let elecPence = 0;
    let gasKwh = 0;
    let gasPence = 0;
    let offPeakCount = 0;
    let peakCount = 0;

    for (const s of matching) {
      elecKwh += s.elecKwh;
      elecPence += s.elecCostPence;
      gasKwh += s.gasKwh;
      gasPence += s.gasCostPence;
      if (s.kind === "offpeak") offPeakCount++;
      if (s.kind === "peak") peakCount++;
    }

    const dominantBand =
      offPeakCount >= matching.length / 2
        ? "offpeak"
        : peakCount >= 4
          ? "peak"
          : "standard";

    return {
      id: d.id,
      label: d.label,
      hoursLabel: d.hoursLabel,
      elecKwh: Number(elecKwh.toFixed(2)),
      elecPence: Number(elecPence.toFixed(1)),
      gasKwh: Number(gasKwh.toFixed(2)),
      gasPence: Number(gasPence.toFixed(1)),
      totalPence: Number((elecPence + gasPence).toFixed(1)),
      dominantBand,
    };
  });
}

export function summarizeDay(
  dateIso: string,
  slots: HalfHourSlot[],
  tariff: TariffProfile
): DaySummary {
  const dateObj = new Date(`${dateIso}T12:00:00Z`);
  const dayLabel = DAY_NAMES[dateObj.getUTCDay()];
  const shortDate = `${dateObj.getUTCDate()} ${MONTH_NAMES[dateObj.getUTCMonth()]}`;

  let elecOffPeakKwh = 0;
  let elecPeakKwh = 0;
  let elecOffPeakPence = 0;
  let elecPeakPence = 0;
  let gasKwh = 0;
  let gasPence = 0;

  for (const s of slots) {
    if (s.kind === "offpeak") {
      elecOffPeakKwh += s.elecKwh;
      elecOffPeakPence += s.elecCostPence;
    } else {
      elecPeakKwh += s.elecKwh;
      elecPeakPence += s.elecCostPence;
    }
    gasKwh += s.gasKwh;
    gasPence += s.gasCostPence;
  }

  const standingPence = tariff.elecStandingPence + tariff.gasStandingPence;
  const totalPence = elecOffPeakPence + elecPeakPence + gasPence + standingPence;
  const totalElecKwh = elecOffPeakKwh + elecPeakKwh;
  const offPeakSharePct =
    totalElecKwh > 0 ? Math.round((elecOffPeakKwh / totalElecKwh) * 100) : 0;

  return {
    date: dateIso,
    dayLabel,
    shortDate,
    elecOffPeakKwh: Number(elecOffPeakKwh.toFixed(2)),
    elecPeakKwh: Number(elecPeakKwh.toFixed(2)),
    elecOffPeakPence: Number(elecOffPeakPence.toFixed(1)),
    elecPeakPence: Number(elecPeakPence.toFixed(1)),
    gasKwh: Number(gasKwh.toFixed(2)),
    gasPence: Number(gasPence.toFixed(1)),
    standingPence: Number(standingPence.toFixed(1)),
    totalPence: Number(totalPence.toFixed(1)),
    offPeakSharePct,
    buckets: buildBuckets(slots),
    slots,
  };
}

export function buildUsagePatterns(last7Days: DaySummary[]): UsagePatternSummary {
  const daysCount = Math.max(last7Days.length, 1);
  const bucketDefs: Array<{
    id: PatternBucketStat["id"];
    label: string;
    hoursLabel: string;
  }> = [
    { id: "overnight", label: "Overnight", hoursLabel: "00:00 – 06:00" },
    { id: "morning", label: "Morning", hoursLabel: "06:00 – 12:00" },
    { id: "afternoon", label: "Afternoon", hoursLabel: "12:00 – 18:00" },
    { id: "evening", label: "Evening", hoursLabel: "18:00 – 00:00" },
  ];

  // Sum 48 half-hour slots across all sampled days to find exact busiest 2-hour windows
  const slotElec = new Array<number>(48).fill(0);
  const slotGas = new Array<number>(48).fill(0);
  const slotCost = new Array<number>(48).fill(0);

  for (const day of last7Days) {
    for (const s of day.slots) {
      const idx = Math.floor(s.minuteOfDay / 30);
      if (idx >= 0 && idx < 48) {
        slotElec[idx] += s.elecKwh;
        slotGas[idx] += s.gasKwh;
        slotCost[idx] += s.elecCostPence + s.gasCostPence;
      }
    }
  }

  const findBusiestTwoHourWindow = (arr: number[]): string => {
    let bestStartIdx = 0;
    let bestSum = -1;
    // 4 consecutive 30-minute slots = 2 hours
    for (let i = 0; i < 48; i++) {
      const sum =
        arr[i] + arr[(i + 1) % 48] + arr[(i + 2) % 48] + arr[(i + 3) % 48];
      if (sum > bestSum) {
        bestSum = sum;
        bestStartIdx = i;
      }
    }
    const startMin = bestStartIdx * 30;
    const endMin = (bestStartIdx + 4) * 30;
    return `${formatMinuteClock(startMin)} – ${formatMinuteClock(endMin)}`;
  };

  const totalsByBucket = bucketDefs.map((def) => {
    let elecKwh = 0;
    let gasKwh = 0;
    let costPence = 0;
    for (const day of last7Days) {
      const b = day.buckets.find((x) => x.id === def.id);
      if (b) {
        elecKwh += b.elecKwh;
        gasKwh += b.gasKwh;
        costPence += b.totalPence;
      }
    }
    return { ...def, elecKwh, gasKwh, costPence };
  });

  const totalElec = Math.max(
    totalsByBucket.reduce((a, b) => a + b.elecKwh, 0),
    0.01
  );
  const totalGas = Math.max(
    totalsByBucket.reduce((a, b) => a + b.gasKwh, 0),
    0.01
  );
  const totalCost = Math.max(
    totalsByBucket.reduce((a, b) => a + b.costPence, 0),
    0.01
  );

  const buckets: PatternBucketStat[] = totalsByBucket.map((b) => ({
    id: b.id,
    label: b.label,
    hoursLabel: b.hoursLabel,
    elecSharePct: Math.round((b.elecKwh / totalElec) * 100),
    gasSharePct: Math.round((b.gasKwh / totalGas) * 100),
    costSharePct: Math.round((b.costPence / totalCost) * 100),
    avgElecKwh: Number((b.elecKwh / daysCount).toFixed(1)),
    avgGasKwh: Number((b.gasKwh / daysCount).toFixed(1)),
    avgCostPence: Number((b.costPence / daysCount).toFixed(0)),
  }));

  const pickMax = (
    key: "costSharePct" | "elecSharePct" | "gasSharePct",
    busiestTwoHourLabel: string
  ): PeakWindowHighlight => {
    let best = buckets[0];
    for (const b of buckets) {
      if (b[key] > best[key]) best = b;
    }
    return {
      bucketId: best.id,
      label: best.label,
      hoursLabel: best.hoursLabel,
      sharePct: best[key],
      busiestTwoHourLabel,
    };
  };

  const peakCost = pickMax("costSharePct", findBusiestTwoHourWindow(slotCost));
  const peakElec = pickMax("elecSharePct", findBusiestTwoHourWindow(slotElec));
  const peakGas = pickMax("gasSharePct", findBusiestTwoHourWindow(slotGas));

  const takeaway =
    peakElec.bucketId === "overnight" && peakCost.bucketId !== "overnight"
      ? `Most of your electricity runs ${peakElec.label} (${peakElec.sharePct}%), while your highest £ spend happens in the ${peakCost.label} (${peakCost.busiestTwoHourLabel}).`
      : `Your busiest energy period is ${peakCost.label} (${peakCost.sharePct}% of usage cost), peaking around ${peakCost.busiestTwoHourLabel}.`;

  return {
    daysSampled: daysCount,
    buckets,
    peakCost,
    peakElec,
    peakGas,
    takeaway,
  };
}

export function buildWeekSnapshot(
  last7Days: DaySummary[],
  tariff: TariffProfile
): PeriodSnapshot {
  const bars: PeriodBarPoint[] = last7Days.map((d) => ({
    id: d.date,
    label: d.dayLabel,
    subLabel: d.shortDate,
    elecOffPeakKwh: d.elecOffPeakKwh,
    elecPeakKwh: d.elecPeakKwh,
    elecOffPeakPence: d.elecOffPeakPence,
    elecPeakPence: d.elecPeakPence,
    gasKwh: d.gasKwh,
    gasPence: d.gasPence,
    standingPence: d.standingPence,
    totalPence: d.totalPence,
    selectableDate: d.date,
  }));

  const elecOffPeakKwh = bars.reduce((a, b) => a + b.elecOffPeakKwh, 0);
  const elecPeakKwh = bars.reduce((a, b) => a + b.elecPeakKwh, 0);
  const elecKwh = elecOffPeakKwh + elecPeakKwh;
  const elecStandingPence = tariff.elecStandingPence * bars.length;
  const gasStandingPence = tariff.gasStandingPence * bars.length;
  const elecCostPence =
    bars.reduce((a, b) => a + b.elecOffPeakPence + b.elecPeakPence, 0) +
    elecStandingPence;
  const gasKwh = bars.reduce((a, b) => a + b.gasKwh, 0);
  const gasCostPence =
    bars.reduce((a, b) => a + b.gasPence, 0) + gasStandingPence;

  return {
    period: "week",
    title: "Last 7 days",
    subtitle: "Select any day to inspect its half-hourly breakdown above",
    elecKwh: Number(elecKwh.toFixed(1)),
    elecOffPeakKwh: Number(elecOffPeakKwh.toFixed(1)),
    elecPeakKwh: Number(elecPeakKwh.toFixed(1)),
    elecCostPence: Number(elecCostPence.toFixed(0)),
    elecStandingPence: Number(elecStandingPence.toFixed(0)),
    elecOffPeakSharePct: elecKwh > 0 ? Math.round((elecOffPeakKwh / elecKwh) * 100) : 0,
    gasKwh: Number(gasKwh.toFixed(1)),
    gasCostPence: Number(gasCostPence.toFixed(0)),
    gasStandingPence: Number(gasStandingPence.toFixed(0)),
    totalPence: Number((elecCostPence + gasCostPence).toFixed(0)),
    bars,
  };
}

export function buildDemoPeriodSnapshots(
  last7Days: DaySummary[],
  tariff: TariffProfile,
  now: Date
): Record<SnapshotPeriod, PeriodSnapshot> {
  const week = buildWeekSnapshot(last7Days, tariff);
  const offPeakRatio = week.elecKwh > 0 ? week.elecOffPeakKwh / week.elecKwh : 0.52;

  // Month snapshot: last 4 weeks
  const monthBars: PeriodBarPoint[] = [];
  for (let w = 3; w >= 0; w--) {
    const scale = w === 0 ? 1 : 0.92 + seededNoise(w * 37 + 5) * 0.16;
    const endDate = new Date(now);
    endDate.setUTCDate(now.getUTCDate() - 1 - w * 7);
    const startDate = new Date(endDate);
    startDate.setUTCDate(endDate.getUTCDate() - 6);

    const elecOffPeakKwh = Number((week.elecOffPeakKwh * scale).toFixed(1));
    const elecPeakKwh = Number((week.elecPeakKwh * scale).toFixed(1));
    const gasKwh = Number((week.gasKwh * (0.9 + seededNoise(w * 53 + 11) * 0.22)).toFixed(1));

    const elecOffPeakPence = elecOffPeakKwh * tariff.offPeakRatePence;
    const elecPeakPence = elecPeakKwh * tariff.standardRatePence;
    const gasPence = gasKwh * tariff.gasUnitRatePence;
    const standingPence = (tariff.elecStandingPence + tariff.gasStandingPence) * 7;
    const totalPence = elecOffPeakPence + elecPeakPence + gasPence + standingPence;

    monthBars.push({
      id: `week-${3 - w}`,
      label: w === 0 ? "This wk" : `${w}w ago`,
      subLabel: `${startDate.getUTCDate()} ${MONTH_NAMES[startDate.getUTCMonth()]}`,
      elecOffPeakKwh,
      elecPeakKwh,
      elecOffPeakPence: Number(elecOffPeakPence.toFixed(0)),
      elecPeakPence: Number(elecPeakPence.toFixed(0)),
      gasKwh,
      gasPence: Number(gasPence.toFixed(0)),
      standingPence: Number(standingPence.toFixed(0)),
      totalPence: Number(totalPence.toFixed(0)),
    });
  }

  const mElecOff = monthBars.reduce((a, b) => a + b.elecOffPeakKwh, 0);
  const mElecPeak = monthBars.reduce((a, b) => a + b.elecPeakKwh, 0);
  const mElecKwh = mElecOff + mElecPeak;
  const mElecStanding = tariff.elecStandingPence * 28;
  const mGasStanding = tariff.gasStandingPence * 28;
  const mElecCost =
    monthBars.reduce((a, b) => a + b.elecOffPeakPence + b.elecPeakPence, 0) + mElecStanding;
  const mGasKwh = monthBars.reduce((a, b) => a + b.gasKwh, 0);
  const mGasCost = monthBars.reduce((a, b) => a + b.gasPence, 0) + mGasStanding;

  const month: PeriodSnapshot = {
    period: "month",
    title: "Last 4 weeks",
    subtitle: "Weekly totals across the past 28 days",
    elecKwh: Number(mElecKwh.toFixed(1)),
    elecOffPeakKwh: Number(mElecOff.toFixed(1)),
    elecPeakKwh: Number(mElecPeak.toFixed(1)),
    elecCostPence: Number(mElecCost.toFixed(0)),
    elecStandingPence: Number(mElecStanding.toFixed(0)),
    elecOffPeakSharePct: mElecKwh > 0 ? Math.round((mElecOff / mElecKwh) * 100) : 0,
    gasKwh: Number(mGasKwh.toFixed(1)),
    gasCostPence: Number(mGasCost.toFixed(0)),
    gasStandingPence: Number(mGasStanding.toFixed(0)),
    totalPence: Number((mElecCost + mGasCost).toFixed(0)),
    bars: monthBars,
  };

  // Year snapshot: last 12 months with realistic UK seasonality
  // Modeled on a medium UK home with EV (~4,900 kWh elec/yr, ~10,400 kWh gas/yr)
  const annualElecTarget = 4900;
  const annualGasTarget = 10400;
  const yearBars: PeriodBarPoint[] = [];

  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const mIdx = d.getUTCMonth();
    const yr = String(d.getUTCFullYear()).slice(-2);
    const daysInM = new Date(Date.UTC(d.getUTCFullYear(), mIdx + 1, 0)).getUTCDate();

    const elecNoise = 0.94 + seededNoise(mIdx * 19 + 3) * 0.12;
    const gasNoise = 0.92 + seededNoise(mIdx * 29 + 7) * 0.16;

    const totalElec = annualElecTarget * UK_MONTHLY_ELEC_WEIGHTS[mIdx] * elecNoise;
    const elecOffPeakKwh = Number((totalElec * offPeakRatio).toFixed(0));
    const elecPeakKwh = Number((totalElec * (1 - offPeakRatio)).toFixed(0));
    const gasKwh = Number((annualGasTarget * UK_MONTHLY_GAS_WEIGHTS[mIdx] * gasNoise).toFixed(0));

    const elecOffPeakPence = elecOffPeakKwh * tariff.offPeakRatePence;
    const elecPeakPence = elecPeakKwh * tariff.standardRatePence;
    const gasPence = gasKwh * tariff.gasUnitRatePence;
    const standingPence = (tariff.elecStandingPence + tariff.gasStandingPence) * daysInM;
    const totalPence = elecOffPeakPence + elecPeakPence + gasPence + standingPence;

    yearBars.push({
      id: `${d.getUTCFullYear()}-${mIdx + 1}`,
      label: MONTH_NAMES[mIdx],
      subLabel: `'${yr}`,
      elecOffPeakKwh,
      elecPeakKwh,
      elecOffPeakPence: Number(elecOffPeakPence.toFixed(0)),
      elecPeakPence: Number(elecPeakPence.toFixed(0)),
      gasKwh,
      gasPence: Number(gasPence.toFixed(0)),
      standingPence: Number(standingPence.toFixed(0)),
      totalPence: Number(totalPence.toFixed(0)),
    });
  }

  const yElecOff = yearBars.reduce((a, b) => a + b.elecOffPeakKwh, 0);
  const yElecPeak = yearBars.reduce((a, b) => a + b.elecPeakKwh, 0);
  const yElecKwh = yElecOff + yElecPeak;
  const yElecStanding = tariff.elecStandingPence * 365;
  const yGasStanding = tariff.gasStandingPence * 365;
  const yElecCost =
    yearBars.reduce((a, b) => a + b.elecOffPeakPence + b.elecPeakPence, 0) + yElecStanding;
  const yGasKwh = yearBars.reduce((a, b) => a + b.gasKwh, 0);
  const yGasCost = yearBars.reduce((a, b) => a + b.gasPence, 0) + yGasStanding;

  const year: PeriodSnapshot = {
    period: "year",
    title: "Last 12 months",
    subtitle: "Monthly Electricity and Gas totals across the year",
    elecKwh: Number(yElecKwh.toFixed(0)),
    elecOffPeakKwh: Number(yElecOff.toFixed(0)),
    elecPeakKwh: Number(yElecPeak.toFixed(0)),
    elecCostPence: Number(yElecCost.toFixed(0)),
    elecStandingPence: Number(yElecStanding.toFixed(0)),
    elecOffPeakSharePct: yElecKwh > 0 ? Math.round((yElecOff / yElecKwh) * 100) : 0,
    gasKwh: Number(yGasKwh.toFixed(0)),
    gasCostPence: Number(yGasCost.toFixed(0)),
    gasStandingPence: Number(yGasStanding.toFixed(0)),
    totalPence: Number((yElecCost + yGasCost).toFixed(0)),
    bars: yearBars,
  };

  return { week, month, year };
}

function generateDemoDay(
  dateIso: string,
  dayOffset: number,
  tariff: TariffProfile
): DaySummary {
  const slots: HalfHourSlot[] = [];
  const isEvChargeNight = dayOffset === 1 || dayOffset === 4 || dayOffset === 6;
  const isLaundryDay = dayOffset === 0 || dayOffset === 3 || dayOffset === 5;
  const isColderDay = dayOffset === 2 || dayOffset === 5;

  for (let i = 0; i < 48; i++) {
    const minuteOfDay = i * 30;
    const win = getWindowForMinute(tariff, minuteOfDay);
    const noise = seededNoise(dayOffset * 100 + i);

    let elecKwh = 0.13 + noise * 0.06;

    if (win.kind === "offpeak") {
      if (isEvChargeNight && minuteOfDay >= 30 && minuteOfDay < 240) {
        elecKwh += 2.2 + noise * 0.4;
      }
      if (minuteOfDay >= 30 && minuteOfDay < 90) {
        elecKwh += 0.65;
      }
      if (tariff.id === "cosy" && minuteOfDay >= 780 && minuteOfDay < 930) {
        elecKwh += 0.85;
      }
    }

    if (minuteOfDay >= 420 && minuteOfDay < 540) {
      elecKwh += 0.35 + noise * 0.25;
    }

    if (minuteOfDay >= 600 && minuteOfDay < 900) {
      elecKwh += 0.15 + noise * 0.1;
      if (isLaundryDay && minuteOfDay >= 660 && minuteOfDay < 750) {
        elecKwh += 0.55;
      }
    }

    if (minuteOfDay >= 1050 && minuteOfDay < 1230) {
      elecKwh += 0.62 + noise * 0.35;
      if (minuteOfDay === 1080 || minuteOfDay === 1110) {
        elecKwh += 0.55;
      }
    }

    let gasKwh = 0.05;
    if (minuteOfDay >= 390 && minuteOfDay < 510) {
      gasKwh += (isColderDay ? 2.4 : 1.7) + noise * 0.5;
    } else if (minuteOfDay >= 1020 && minuteOfDay < 1290) {
      gasKwh += (isColderDay ? 2.6 : 1.85) + noise * 0.6;
    } else if (minuteOfDay >= 780 && minuteOfDay < 840 && isColderDay) {
      gasKwh += 1.1;
    }

    const elecCostPence = elecKwh * win.ratePence;
    const gasCostPence = gasKwh * tariff.gasUnitRatePence;
    const hourStr = String(Math.floor(minuteOfDay / 60)).padStart(2, "0");
    const minStr = String(minuteOfDay % 60).padStart(2, "0");

    slots.push({
      intervalStart: `${dateIso}T${hourStr}:${minStr}:00Z`,
      minuteOfDay,
      elecKwh: Number(elecKwh.toFixed(3)),
      gasKwh: Number(gasKwh.toFixed(3)),
      ratePence: win.ratePence,
      kind: win.kind,
      elecCostPence: Number(elecCostPence.toFixed(2)),
      gasCostPence: Number(gasCostPence.toFixed(2)),
    });
  }

  return summarizeDay(dateIso, slots, tariff);
}

export function computeWeekOverWeekPct(monthBars: PeriodBarPoint[]): number | null {
  if (monthBars.length < 2) return null;
  const curr = monthBars[monthBars.length - 1];
  const prev = monthBars[monthBars.length - 2];
  const currKwh = curr.elecOffPeakKwh + curr.elecPeakKwh + curr.gasKwh;
  const prevKwh = prev.elecOffPeakKwh + prev.elecPeakKwh + prev.gasKwh;
  if (prevKwh <= 0.1) return null;
  return Math.round(((currKwh - prevKwh) / prevKwh) * 100);
}

function buildDailyActivitySeries(
  recentDays: DaySummary[],
  yearBars: PeriodBarPoint[],
  defaultOffPeakSharePct: number,
  now: Date
): DailyActivityPoint[] {
  const recentByDate = new Map<string, DailyActivityPoint>();
  for (const d of recentDays) {
    recentByDate.set(d.date, {
      date: d.date,
      totalPence: Math.round(d.totalPence),
      totalKwh: Number((d.elecOffPeakKwh + d.elecPeakKwh + d.gasKwh).toFixed(1)),
      offPeakSharePct: d.offPeakSharePct,
    });
  }

  const monthByKey = new Map<string, PeriodBarPoint>();
  for (const b of yearBars) {
    // id format: "YYYY-M" or "YYYY-MM-DD"
    const parts = b.id.split("-");
    if (parts.length >= 2) {
      const key = `${parts[0]}-${String(Number(parts[1])).padStart(2, "0")}`;
      monthByKey.set(key, b);
    }
  }

  const out: DailyActivityPoint[] = [];
  for (let offset = 365; offset >= 1; offset--) {
    const dt = new Date(now);
    dt.setUTCDate(now.getUTCDate() - offset);
    const iso = dt.toISOString().slice(0, 10);
    const existing = recentByDate.get(iso);
    if (existing) {
      out.push(existing);
      continue;
    }

    const ymKey = iso.slice(0, 7);
    const bar = monthByKey.get(ymKey);
    const daysInMo = new Date(
      Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)
    ).getUTCDate();
    const noise = seededNoise(offset * 41 + dt.getUTCDate() * 7);
    const dow = dt.getUTCDay();
    const weekendBump = dow === 0 || dow === 6 ? 1.08 : 0.97;

    const basePence = bar ? bar.totalPence / daysInMo : 520;
    const baseKwh = bar
      ? (bar.elecOffPeakKwh + bar.elecPeakKwh + bar.gasKwh) / daysInMo
      : 32;
    const totalPence = Math.max(
      140,
      Math.round(basePence * (0.82 + noise * 0.36) * weekendBump)
    );
    const totalKwh = Number(
      Math.max(5, baseKwh * (0.82 + noise * 0.36) * weekendBump).toFixed(1)
    );

    const evNight = offset % 3 === 0 ? 14 : -4;
    const offPeakSharePct = Math.min(
      78,
      Math.max(
        8,
        Math.round(defaultOffPeakSharePct + evNight + (noise - 0.5) * 24)
      )
    );

    out.push({ date: iso, totalPence, totalKwh, offPeakSharePct });
  }
  return out;
}

export function buildDemoDashboard(
  tariffId: TariffPresetId,
  hasEnvCredentials: boolean,
  defaultDirectDebitPounds: number,
  defaultHouseholdNames: string,
  gridCarbon: GridCarbonStatus,
  liveError?: string
): DashboardPayload {
  const tariff = TARIFF_PRESETS[tariffId];
  const now = new Date();

  const last7Days: DaySummary[] = [];
  for (let offset = 7; offset >= 1; offset--) {
    const d = new Date(now);
    d.setUTCDate(now.getUTCDate() - offset);
    const iso = d.toISOString().slice(0, 10);
    last7Days.push(generateDemoDay(iso, 7 - offset, tariff));
  }

  const yesterday = last7Days[last7Days.length - 1];
  const sevenDayAvgPence = Number(
    (last7Days.reduce((acc, day) => acc + day.totalPence, 0) / last7Days.length).toFixed(1)
  );

  const daysInMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
  const daysElapsedInMonth = Math.max(1, now.getUTCDate() - 1);
  const monthToDatePence = Number((sevenDayAvgPence * daysElapsedInMonth * 0.98).toFixed(0));
  const projectedMonthPence = Number((sevenDayAvgPence * daysInMonth).toFixed(0));

  const snapshots = buildDemoPeriodSnapshots(last7Days, tariff, now);
  const patterns = buildUsagePatterns(last7Days);
  const weekOverWeekKwhPct = computeWeekOverWeekPct(snapshots.month.bars);
  const dailyActivity = buildDailyActivitySeries(
    last7Days,
    snapshots.year.bars,
    snapshots.week.elecOffPeakSharePct,
    now
  );

  return {
    mode: "demo",
    hasEnvCredentials,
    tariffId,
    tariff,
    lastUpdated: now.toISOString(),
    currentMonthIndex: now.getUTCMonth(),
    dataLagNote: "Sample 7-day UK household smart meter data (updated daily)",
    yesterday,
    sevenDayAvgPence,
    last7Days,
    dailyActivity,
    patterns,
    snapshots,
    weekOverWeekKwhPct,
    gridCarbon,
    monthToDatePence,
    daysElapsedInMonth,
    daysInMonth,
    projectedMonthPence,
    defaultDirectDebitPounds,
    defaultHouseholdNames,
    liveError,
  };
}
