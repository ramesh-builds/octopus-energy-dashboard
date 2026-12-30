export type HouseholdSize = "small" | "medium" | "large";

export interface OfgemProfile {
  id: HouseholdSize;
  label: string;
  description: string;
  /** Official Ofgem TDCV annual electricity kWh (Profile Class 1) */
  annualElecKwh: number;
  /** Official Ofgem TDCV annual gas kWh */
  annualGasKwh: number;
}

export const OFGEM_PROFILES: Record<HouseholdSize, OfgemProfile> = {
  small: {
    id: "small",
    label: "Small",
    description: "1–2 bed flat or house",
    annualElecKwh: 1800,
    annualGasKwh: 7500,
  },
  medium: {
    id: "medium",
    label: "Medium",
    description: "2–3 bed house",
    annualElecKwh: 2700,
    annualGasKwh: 11500,
  },
  large: {
    id: "large",
    label: "Large",
    description: "4+ bed house",
    annualElecKwh: 4100,
    annualGasKwh: 17000,
  },
};

/** Typical annual electricity added by home EV charging (~8,500 miles/yr) */
export const EV_ANNUAL_KWH = 2800;

/**
 * UK monthly seasonal weighting (Jan=0 .. Dec=11), summing to 1.0.
 * Gas fluctuates heavily between winter heating and summer hot water;
 * electricity has a milder winter lighting/heating bump.
 */
export const UK_MONTHLY_GAS_WEIGHTS = [
  0.155, 0.135, 0.115, 0.08, 0.048, 0.028, 0.024, 0.025, 0.045, 0.085, 0.12, 0.14,
];

export const UK_MONTHLY_ELEC_WEIGHTS = [
  0.098, 0.09, 0.086, 0.079, 0.075, 0.071, 0.071, 0.073, 0.078, 0.087, 0.093, 0.099,
];

export interface BenchmarkComparison {
  yourKwh: number;
  typicalKwh: number;
  diffPct: number;
  status: "below" | "similar" | "above";
  verdict: string;
}

export function getSeasonalOfgemBenchmark(
  size: HouseholdSize,
  period: "week" | "month" | "year",
  monthIndex0to11: number,
  hasEv: boolean
): { elecKwh: number; gasKwh: number } {
  const profile = OFGEM_PROFILES[size];
  const annualElec = profile.annualElecKwh + (hasEv ? EV_ANNUAL_KWH : 0);
  const annualGas = profile.annualGasKwh;

  if (period === "year") {
    return {
      elecKwh: Math.round(annualElec),
      gasKwh: Math.round(annualGas),
    };
  }

  const m = ((monthIndex0to11 % 12) + 12) % 12;
  const monthElec = annualElec * UK_MONTHLY_ELEC_WEIGHTS[m];
  const monthGas = annualGas * UK_MONTHLY_GAS_WEIGHTS[m];

  if (period === "month") {
    return {
      elecKwh: Math.round(monthElec),
      gasKwh: Math.round(monthGas),
    };
  }

  // Week = 7/30.44 of the current seasonal month
  const weekFactor = 7 / 30.44;
  return {
    elecKwh: Math.round(monthElec * weekFactor),
    gasKwh: Math.round(monthGas * weekFactor),
  };
}

export function compareToBenchmark(
  yourKwh: number,
  typicalKwh: number
): BenchmarkComparison {
  const safeTypical = Math.max(typicalKwh, 1);
  const diffPct = Math.round(((yourKwh - safeTypical) / safeTypical) * 100);

  if (diffPct <= -5) {
    return {
      yourKwh,
      typicalKwh,
      diffPct,
      status: "below",
      verdict: `${Math.abs(diffPct)}% below typical UK home`,
    };
  }
  if (diffPct >= 5) {
    return {
      yourKwh,
      typicalKwh,
      diffPct,
      status: "above",
      verdict: `${diffPct}% above typical UK home`,
    };
  }
  return {
    yourKwh,
    typicalKwh,
    diffPct,
    status: "similar",
    verdict: "Right around typical UK home",
  };
}
