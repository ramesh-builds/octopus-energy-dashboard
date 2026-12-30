import {
  buildUsagePatterns,
  buildWeekSnapshot,
  computeWeekOverWeekPct,
  summarizeDay,
} from "./demo-data";
import { getWindowForMinute, TARIFF_PRESETS } from "./tariffs";
import type {
  DashboardPayload,
  GridCarbonStatus,
  HalfHourSlot,
  PeriodBarPoint,
  PeriodSnapshot,
  TariffPresetId,
  TariffProfile,
} from "./types";

const OCTOPUS_BASE_URL = "https://api.octopus.energy/v1";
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

interface OctopusConsumptionResult {
  consumption: number;
  interval_start: string;
  interval_end: string;
}

interface OctopusAccountResponse {
  number: string;
  properties: Array<{
    moved_out_at: string | null;
    electricity_meter_points?: Array<{
      mpan: string;
      meters: Array<{ serial_number: string }>;
      agreements: Array<{ tariff_code: string; valid_to: string | null }>;
    }>;
    gas_meter_points?: Array<{
      mprn: string;
      meters: Array<{ serial_number: string }>;
      agreements: Array<{ tariff_code: string; valid_to: string | null }>;
    }>;
  }>;
}

function buildAuthHeader(apiKey: string): string {
  return `Basic ${Buffer.from(`${apiKey}:`).toString("base64")}`;
}

function inferTariffPresetFromCode(
  code: string | undefined,
  fallback: TariffPresetId
): TariffPresetId {
  if (!code) return fallback;
  const upper = code.toUpperCase();
  if (upper.includes("INTELLI") && upper.includes("GO")) return "intelligent-go";
  if (upper.includes("COSY")) return "cosy";
  if (upper.includes("GO")) return "octopus-go";
  return fallback;
}

function maskAccountNumber(accountNumber: string): string {
  if (accountNumber.length <= 4) return "A-****";
  return `${accountNumber.slice(0, 3)}••••${accountNumber.slice(-2)}`;
}

async function fetchOctopusJson<T>(path: string, apiKey: string): Promise<T> {
  const res = await fetch(`${OCTOPUS_BASE_URL}${path}`, {
    headers: {
      Authorization: buildAuthHeader(apiKey),
      Accept: "application/json",
    },
    next: { revalidate: 900 },
  });

  if (!res.ok) {
    throw new Error(`Octopus API responded with ${res.status} for ${path}`);
  }
  return (await res.json()) as T;
}

export function hasOctopusEnvCredentials(): boolean {
  return Boolean(process.env.OCTOPUS_API_KEY && process.env.OCTOPUS_ACCOUNT_NUMBER);
}

function buildGroupedSnapshot(
  period: "month" | "year",
  title: string,
  subtitle: string,
  elecRows: OctopusConsumptionResult[],
  gasRows: OctopusConsumptionResult[],
  gasMultiplier: number,
  offPeakRatio: number,
  tariff: TariffProfile,
  daysPerBucket: number
): PeriodSnapshot {
  const gasByStart = new Map<string, number>();
  for (const g of gasRows) {
    gasByStart.set(g.interval_start.slice(0, 10), g.consumption * gasMultiplier);
  }

  const bars: PeriodBarPoint[] = elecRows.map((row) => {
    const dateKey = row.interval_start.slice(0, 10);
    const d = new Date(`${dateKey}T12:00:00Z`);
    const label =
      period === "year"
        ? MONTH_NAMES[d.getUTCMonth()]
        : `${d.getUTCDate()} ${MONTH_NAMES[d.getUTCMonth()]}`;
    const subLabel =
      period === "year" ? `'${String(d.getUTCFullYear()).slice(-2)}` : "Week";

    const totalElec = row.consumption;
    const elecOffPeakKwh = Number((totalElec * offPeakRatio).toFixed(1));
    const elecPeakKwh = Number((totalElec * (1 - offPeakRatio)).toFixed(1));
    const gasKwh = Number((gasByStart.get(dateKey) ?? 0).toFixed(1));

    const elecOffPeakPence = elecOffPeakKwh * tariff.offPeakRatePence;
    const elecPeakPence = elecPeakKwh * tariff.standardRatePence;
    const gasPence = gasKwh * tariff.gasUnitRatePence;
    const standingPence =
      (tariff.elecStandingPence + tariff.gasStandingPence) * daysPerBucket;

    return {
      id: dateKey,
      label,
      subLabel,
      elecOffPeakKwh,
      elecPeakKwh,
      elecOffPeakPence: Number(elecOffPeakPence.toFixed(0)),
      elecPeakPence: Number(elecPeakPence.toFixed(0)),
      gasKwh,
      gasPence: Number(gasPence.toFixed(0)),
      standingPence: Number(standingPence.toFixed(0)),
      totalPence: Number(
        (elecOffPeakPence + elecPeakPence + gasPence + standingPence).toFixed(0)
      ),
    };
  });

  const elecOffPeakKwh = bars.reduce((a, b) => a + b.elecOffPeakKwh, 0);
  const elecPeakKwh = bars.reduce((a, b) => a + b.elecPeakKwh, 0);
  const elecKwh = elecOffPeakKwh + elecPeakKwh;
  const totalDays = bars.length * daysPerBucket;
  const elecStandingPence = tariff.elecStandingPence * totalDays;
  const gasStandingPence = tariff.gasStandingPence * totalDays;
  const elecCostPence =
    bars.reduce((a, b) => a + b.elecOffPeakPence + b.elecPeakPence, 0) +
    elecStandingPence;
  const gasKwh = bars.reduce((a, b) => a + b.gasKwh, 0);
  const gasCostPence =
    bars.reduce((a, b) => a + b.gasPence, 0) + gasStandingPence;

  return {
    period,
    title,
    subtitle,
    elecKwh: Number(elecKwh.toFixed(1)),
    elecOffPeakKwh: Number(elecOffPeakKwh.toFixed(1)),
    elecPeakKwh: Number(elecPeakKwh.toFixed(1)),
    elecCostPence: Number(elecCostPence.toFixed(0)),
    elecStandingPence: Number(elecStandingPence.toFixed(0)),
    elecOffPeakSharePct:
      elecKwh > 0 ? Math.round((elecOffPeakKwh / elecKwh) * 100) : 0,
    gasKwh: Number(gasKwh.toFixed(1)),
    gasCostPence: Number(gasCostPence.toFixed(0)),
    gasStandingPence: Number(gasStandingPence.toFixed(0)),
    totalPence: Number((elecCostPence + gasCostPence).toFixed(0)),
    bars,
  };
}

export async function fetchLiveOctopusDashboard(
  requestedTariff: TariffPresetId,
  defaultDirectDebitPounds: number,
  defaultHouseholdNames: string,
  gridCarbon: GridCarbonStatus
): Promise<DashboardPayload> {
  const apiKey = process.env.OCTOPUS_API_KEY;
  const accountNumber = process.env.OCTOPUS_ACCOUNT_NUMBER;

  if (!apiKey || !accountNumber) {
    throw new Error("Missing OCTOPUS_API_KEY or OCTOPUS_ACCOUNT_NUMBER in .env.local");
  }

  let elecMpan = process.env.OCTOPUS_ELECTRICITY_MPAN;
  let elecSerial = process.env.OCTOPUS_ELECTRICITY_SERIAL;
  let gasMprn = process.env.OCTOPUS_GAS_MPRN;
  let gasSerial = process.env.OCTOPUS_GAS_SERIAL;
  let detectedTariff: TariffPresetId = requestedTariff;

  if (!elecMpan || !elecSerial) {
    const account = await fetchOctopusJson<OctopusAccountResponse>(
      `/accounts/${encodeURIComponent(accountNumber)}/`,
      apiKey
    );
    const activeProperty =
      account.properties.find((p) => p.moved_out_at === null) ?? account.properties[0];

    const elecPoint = activeProperty?.electricity_meter_points?.[0];
    if (elecPoint) {
      elecMpan = elecMpan ?? elecPoint.mpan;
      elecSerial = elecSerial ?? elecPoint.meters[0]?.serial_number;
      const activeAgreement =
        elecPoint.agreements.find((a) => a.valid_to === null) ?? elecPoint.agreements[0];
      detectedTariff = inferTariffPresetFromCode(
        activeAgreement?.tariff_code,
        requestedTariff
      );
    }

    const gasPoint = activeProperty?.gas_meter_points?.[0];
    if (gasPoint) {
      gasMprn = gasMprn ?? gasPoint.mprn;
      gasSerial = gasSerial ?? gasPoint.meters[0]?.serial_number;
    }
  }

  if (!elecMpan || !elecSerial) {
    throw new Error("Could not find an active electricity meter on this Octopus account.");
  }

  const now = new Date();
  const periodTo = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
  const weekFrom = new Date(periodTo);
  weekFrom.setUTCDate(weekFrom.getUTCDate() - 7);

  const monthFrom = new Date(periodTo);
  monthFrom.setUTCDate(monthFrom.getUTCDate() - 28);

  const yearFrom = new Date(
    Date.UTC(now.getUTCFullYear() - 1, now.getUTCMonth(), 1)
  );

  const elecBase = `/electricity-meter-points/${encodeURIComponent(elecMpan)}/meters/${encodeURIComponent(elecSerial)}/consumption/`;
  const gasBase =
    gasMprn && gasSerial
      ? `/gas-meter-points/${encodeURIComponent(gasMprn)}/meters/${encodeURIComponent(gasSerial)}/consumption/`
      : null;

  const q7 = `?period_from=${encodeURIComponent(weekFrom.toISOString())}&period_to=${encodeURIComponent(periodTo.toISOString())}&page_size=400&order_by=period`;
  const qMonth = `?period_from=${encodeURIComponent(monthFrom.toISOString())}&period_to=${encodeURIComponent(periodTo.toISOString())}&group_by=week&order_by=period`;
  const qYear = `?period_from=${encodeURIComponent(yearFrom.toISOString())}&period_to=${encodeURIComponent(periodTo.toISOString())}&group_by=month&order_by=period`;

  const empty = Promise.resolve({ results: [] as OctopusConsumptionResult[] });

  const [elec7, gas7, elecMonth, gasMonth, elecYear, gasYear] = await Promise.all([
    fetchOctopusJson<{ results: OctopusConsumptionResult[] }>(`${elecBase}${q7}`, apiKey),
    gasBase
      ? fetchOctopusJson<{ results: OctopusConsumptionResult[] }>(`${gasBase}${q7}`, apiKey).catch(
          () => ({ results: [] as OctopusConsumptionResult[] })
        )
      : empty,
    fetchOctopusJson<{ results: OctopusConsumptionResult[] }>(`${elecBase}${qMonth}`, apiKey).catch(
      () => ({ results: [] as OctopusConsumptionResult[] })
    ),
    gasBase
      ? fetchOctopusJson<{ results: OctopusConsumptionResult[] }>(
          `${gasBase}${qMonth}`,
          apiKey
        ).catch(() => ({ results: [] as OctopusConsumptionResult[] }))
      : empty,
    fetchOctopusJson<{ results: OctopusConsumptionResult[] }>(`${elecBase}${qYear}`, apiKey).catch(
      () => ({ results: [] as OctopusConsumptionResult[] })
    ),
    gasBase
      ? fetchOctopusJson<{ results: OctopusConsumptionResult[] }>(
          `${gasBase}${qYear}`,
          apiKey
        ).catch(() => ({ results: [] as OctopusConsumptionResult[] }))
      : empty,
  ]);

  const tariff = TARIFF_PRESETS[detectedTariff];
  const gasIsSmets2 = process.env.OCTOPUS_GAS_IS_SMETS2 !== "false";
  const gasMultiplier = gasIsSmets2 ? (1.02264 * 39.2) / 3.6 : 1;

  const gasByInterval = new Map<string, number>();
  for (const row of gas7.results) {
    gasByInterval.set(row.interval_start, row.consumption * gasMultiplier);
  }

  const slotsByDate = new Map<string, HalfHourSlot[]>();
  for (const row of elec7.results) {
    const startDate = new Date(row.interval_start);
    const dateIso = row.interval_start.slice(0, 10);
    const minuteOfDay = startDate.getUTCHours() * 60 + startDate.getUTCMinutes();
    const win = getWindowForMinute(tariff, minuteOfDay);

    const elecKwh = row.consumption;
    const gasKwh = gasByInterval.get(row.interval_start) ?? 0;

    const slot: HalfHourSlot = {
      intervalStart: row.interval_start,
      minuteOfDay,
      elecKwh: Number(elecKwh.toFixed(3)),
      gasKwh: Number(gasKwh.toFixed(3)),
      ratePence: win.ratePence,
      kind: win.kind,
      elecCostPence: Number((elecKwh * win.ratePence).toFixed(2)),
      gasCostPence: Number((gasKwh * tariff.gasUnitRatePence).toFixed(2)),
    };

    const existing = slotsByDate.get(dateIso);
    if (existing) existing.push(slot);
    else slotsByDate.set(dateIso, [slot]);
  }

  const sortedDates = Array.from(slotsByDate.keys()).sort();
  const last7Days = sortedDates.slice(-7).map((dateIso) => {
    const slots = (slotsByDate.get(dateIso) ?? []).sort(
      (a, b) => a.minuteOfDay - b.minuteOfDay
    );
    return summarizeDay(dateIso, slots, tariff);
  });

  if (last7Days.length === 0) {
    throw new Error("Octopus returned no smart meter readings for the last 7 days.");
  }

  const yesterday = last7Days[last7Days.length - 1];
  const sevenDayAvgPence = Number(
    (last7Days.reduce((acc, d) => acc + d.totalPence, 0) / last7Days.length).toFixed(1)
  );
  const daysInMonth = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)
  ).getUTCDate();
  const daysElapsedInMonth = Math.max(1, now.getUTCDate() - 1);
  const monthToDatePence = Number((sevenDayAvgPence * daysElapsedInMonth).toFixed(0));
  const projectedMonthPence = Number((sevenDayAvgPence * daysInMonth).toFixed(0));

  const weekSnapshot = buildWeekSnapshot(last7Days, tariff);
  const offPeakRatio =
    weekSnapshot.elecKwh > 0 ? weekSnapshot.elecOffPeakKwh / weekSnapshot.elecKwh : 0.5;

  const monthSnapshot = buildGroupedSnapshot(
    "month",
    "Last 4 weeks",
    "Weekly Electricity & Gas totals via Octopus group_by=week (off-peak split estimated from your 7-day ratio)",
    elecMonth.results.slice(-4),
    gasMonth.results.slice(-4),
    gasMultiplier,
    offPeakRatio,
    tariff,
    7
  );

  const yearSnapshot = buildGroupedSnapshot(
    "year",
    "Last 12 months",
    "Monthly Electricity & Gas totals via Octopus group_by=month",
    elecYear.results.slice(-12),
    gasYear.results.slice(-12),
    gasMultiplier,
    offPeakRatio,
    tariff,
    30.4
  );

  const patterns = buildUsagePatterns(last7Days);
  const weekOverWeekKwhPct = computeWeekOverWeekPct(monthSnapshot.bars);

  return {
    mode: "live",
    hasEnvCredentials: true,
    accountMasked: maskAccountNumber(accountNumber),
    tariffId: detectedTariff,
    tariff,
    lastUpdated: now.toISOString(),
    currentMonthIndex: now.getUTCMonth(),
    dataLagNote: "Live smart meter data from Octopus Energy (typically ~24h behind)",
    yesterday,
    sevenDayAvgPence,
    last7Days,
    patterns,
    snapshots: {
      week: weekSnapshot,
      month: monthSnapshot,
      year: yearSnapshot,
    },
    weekOverWeekKwhPct,
    gridCarbon,
    monthToDatePence,
    daysElapsedInMonth,
    daysInMonth,
    projectedMonthPence,
    defaultDirectDebitPounds,
    defaultHouseholdNames,
  };
}
