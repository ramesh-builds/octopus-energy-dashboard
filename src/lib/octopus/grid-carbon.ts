import type { GridCarbonStatus } from "./types";

interface IntensityResponse {
  data?: Array<{
    intensity?: {
      forecast?: number;
      actual?: number | null;
      index?: string;
    };
  }>;
}

interface GenerationResponse {
  data?: {
    generationmix?: Array<{
      fuel: string;
      perc: number;
    }>;
  };
}

const FALLBACK_GRID: GridCarbonStatus = {
  index: "low",
  gCo2PerKwh: 118,
  renewablesPct: 58,
  windPct: 44,
  solarPct: 6,
  isLive: false,
};

export async function fetchUkGridCarbon(): Promise<GridCarbonStatus> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);

    const [intRes, genRes] = await Promise.all([
      fetch("https://api.carbonintensity.org.uk/intensity", {
        signal: controller.signal,
        next: { revalidate: 900 },
      }),
      fetch("https://api.carbonintensity.org.uk/generation", {
        signal: controller.signal,
        next: { revalidate: 900 },
      }),
    ]);

    clearTimeout(timer);

    if (!intRes.ok || !genRes.ok) {
      return FALLBACK_GRID;
    }

    const [intJson, genJson] = (await Promise.all([
      intRes.json(),
      genRes.json(),
    ])) as [IntensityResponse, GenerationResponse];

    const intensity = intJson.data?.[0]?.intensity;
    const gCo2PerKwh = Math.round(
      intensity?.actual ?? intensity?.forecast ?? FALLBACK_GRID.gCo2PerKwh
    );
    const index = intensity?.index ?? FALLBACK_GRID.index;

    const mix = genJson.data?.generationmix ?? [];
    const getFuel = (name: string) =>
      mix.find((m) => m.fuel === name)?.perc ?? 0;

    const windPct = Math.round(getFuel("wind"));
    const solarPct = Math.round(getFuel("solar"));
    const hydroPct = getFuel("hydro");
    const biomassPct = getFuel("biomass");
    const renewablesPct = Math.min(
      100,
      Math.round(windPct + solarPct + hydroPct + biomassPct)
    );

    return {
      index,
      gCo2PerKwh,
      renewablesPct,
      windPct,
      solarPct,
      isLive: true,
    };
  } catch {
    return FALLBACK_GRID;
  }
}
