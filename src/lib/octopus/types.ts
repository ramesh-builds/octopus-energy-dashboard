export type TariffPresetId = "intelligent-go" | "octopus-go" | "cosy";

export type RateBandKind = "offpeak" | "standard" | "peak";

export type SnapshotPeriod = "week" | "month" | "year";

export interface TariffWindow {
  /** Inclusive start minute from 00:00 (0..1439) */
  startMinute: number;
  /** Exclusive end minute from 00:00 (1..1440) */
  endMinute: number;
  label: string;
  kind: RateBandKind;
  ratePence: number;
}

export interface TariffProfile {
  id: TariffPresetId;
  name: string;
  shortName: string;
  summary: string;
  offPeakRatePence: number;
  standardRatePence: number;
  peakRatePence: number;
  elecStandingPence: number;
  gasUnitRatePence: number;
  gasStandingPence: number;
  /** Ordered contiguous segments covering 0..1440 */
  windows: TariffWindow[];
}

export interface HalfHourSlot {
  intervalStart: string;
  /** Minute of day 0, 30, 60 ... 1410 */
  minuteOfDay: number;
  elecKwh: number;
  gasKwh: number;
  ratePence: number;
  kind: RateBandKind;
  elecCostPence: number;
  gasCostPence: number;
}

export interface TimeBucketSummary {
  id: "overnight" | "morning" | "afternoon" | "evening";
  label: string;
  hoursLabel: string;
  elecKwh: number;
  elecPence: number;
  gasKwh: number;
  gasPence: number;
  totalPence: number;
  dominantBand: RateBandKind;
}

export interface DaySummary {
  date: string;
  dayLabel: string;
  shortDate: string;
  elecOffPeakKwh: number;
  elecPeakKwh: number;
  elecOffPeakPence: number;
  elecPeakPence: number;
  gasKwh: number;
  gasPence: number;
  standingPence: number;
  totalPence: number;
  offPeakSharePct: number;
  buckets: TimeBucketSummary[];
  slots: HalfHourSlot[];
}

export interface PeriodBarPoint {
  id: string;
  label: string;
  subLabel: string;
  elecOffPeakKwh: number;
  elecPeakKwh: number;
  elecOffPeakPence: number;
  elecPeakPence: number;
  gasKwh: number;
  gasPence: number;
  standingPence: number;
  totalPence: number;
  /** Present when this bar maps to a DaySummary in last7Days */
  selectableDate?: string;
}

export interface PeriodSnapshot {
  period: SnapshotPeriod;
  title: string;
  subtitle: string;
  elecKwh: number;
  elecOffPeakKwh: number;
  elecPeakKwh: number;
  elecCostPence: number;
  elecStandingPence: number;
  elecOffPeakSharePct: number;
  gasKwh: number;
  gasCostPence: number;
  gasStandingPence: number;
  totalPence: number;
  bars: PeriodBarPoint[];
}

export interface PatternBucketStat {
  id: "overnight" | "morning" | "afternoon" | "evening";
  label: string;
  hoursLabel: string;
  elecSharePct: number;
  gasSharePct: number;
  costSharePct: number;
  avgElecKwh: number;
  avgGasKwh: number;
  avgCostPence: number;
}

export interface PeakWindowHighlight {
  bucketId: "overnight" | "morning" | "afternoon" | "evening";
  label: string;
  hoursLabel: string;
  sharePct: number;
  busiestTwoHourLabel: string;
}

export interface UsagePatternSummary {
  daysSampled: number;
  buckets: PatternBucketStat[];
  peakCost: PeakWindowHighlight;
  peakElec: PeakWindowHighlight;
  peakGas: PeakWindowHighlight;
  takeaway: string;
}

export interface GridCarbonStatus {
  index: string;
  gCo2PerKwh: number;
  renewablesPct: number;
  windPct: number;
  solarPct: number;
  isLive: boolean;
}

export type InsightCategory = "electricity" | "gas" | "trends" | "benchmark";

export interface EnergyInsightItem {
  id: string;
  category: InsightCategory;
  categoryLabel: string;
  kind: "opportunity" | "win" | "watch";
  title: string;
  finding: string;
  action: string;
  impactLabel: string;
}

export interface MonthlySynopsis {
  headline: string;
  latestMonthLabel: string;
  latestMonthPence: number;
  prevMonthLabel: string | null;
  prevMonthPence: number | null;
  monthChangePct: number | null;
  estimatedSavingsPencePerMonth: number;
  alwaysOnWatts: number;
  items: EnergyInsightItem[];
}

export interface DailyActivityPoint {
  date: string;
  totalPence: number;
  totalKwh: number;
  offPeakSharePct: number;
}

export interface DashboardPayload {
  mode: "demo" | "live";
  hasEnvCredentials: boolean;
  accountMasked?: string;
  tariffId: TariffPresetId;
  tariff: TariffProfile;
  lastUpdated: string;
  currentMonthIndex: number;
  dataLagNote: string;
  yesterday: DaySummary;
  sevenDayAvgPence: number;
  last7Days: DaySummary[];
  dailyActivity?: DailyActivityPoint[];
  patterns: UsagePatternSummary;
  snapshots: Record<SnapshotPeriod, PeriodSnapshot>;
  weekOverWeekKwhPct: number | null;
  gridCarbon: GridCarbonStatus;
  insights?: MonthlySynopsis;
  monthToDatePence: number;
  daysElapsedInMonth: number;
  daysInMonth: number;
  projectedMonthPence: number;
  defaultDirectDebitPounds: number;
  defaultHouseholdNames: string;
  liveError?: string;
}
