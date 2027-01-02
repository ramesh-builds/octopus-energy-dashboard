"use client";

import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatPounds } from "@/lib/octopus/tariffs";
import type { DailyActivityPoint, PeriodBarPoint } from "@/lib/octopus/types";

export type FuelKey = "offpeak" | "peak" | "gas" | "standing";

interface TremorStackedBarChartProps {
  bars: PeriodBarPoint[];
  unit: "cost" | "kwh";
  fuels: Record<FuelKey, boolean>;
  avgVal: number;
  selectedDate?: string;
  onSelectDate?: (date: string) => void;
}

interface BarDatum {
  id: string;
  label: string;
  subLabel: string;
  selectableDate?: string;
  offpeak: number;
  peak: number;
  gas: number;
  standing: number;
  total: number;
}

function formatAxisTick(value: number, unit: "cost" | "kwh"): string {
  if (unit === "cost") {
    const pounds = value / 100;
    if (pounds >= 100) return `£${Math.round(pounds)}`;
    if (pounds === 0) return "£0";
    return pounds % 1 === 0 ? `£${pounds.toFixed(0)}` : `£${pounds.toFixed(1)}`;
  }
  return `${Math.round(value)}`;
}

function formatValue(value: number, unit: "cost" | "kwh"): string {
  if (unit === "cost") {
    return value >= 10000 ? `£${Math.round(value / 100)}` : formatPounds(value);
  }
  return `${Math.round(value)} kWh`;
}

interface TooltipPayloadEntry {
  dataKey?: string;
  name?: string;
  value?: number;
  color?: string;
  payload?: BarDatum;
}

function StackedBarTooltip({
  active,
  payload,
  unit,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  unit: "cost" | "kwh";
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  const seriesRows = [
    { key: "offpeak", label: "Off-peak", color: "var(--offpeak)", val: row.offpeak },
    { key: "peak", label: "Day / peak", color: "var(--peak)", val: row.peak },
    { key: "gas", label: "Gas", color: "var(--gas)", val: row.gas },
    ...(unit === "cost"
      ? [{ key: "standing", label: "Standing", color: "var(--standing)", val: row.standing }]
      : []),
  ].filter((s) => s.val > 0);

  return (
    <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2.5 shadow-lg text-xs tabular-nums min-w-[180px]">
      <div className="flex items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-1.5 mb-1.5">
        <span className="font-semibold text-[var(--ink-primary)]">
          {row.label} {row.subLabel}
        </span>
        <span className="font-semibold text-[var(--ink-primary)]">
          {formatValue(row.total, unit)}
        </span>
      </div>
      <div className="space-y-1">
        {seriesRows.map((s) => (
          <div key={s.key} className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-[var(--ink-secondary)]">
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: s.color }}
              />
              {s.label}
            </span>
            <span className="font-medium text-[var(--ink-primary)]">
              {formatValue(s.val, unit)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function TremorStackedBarChart({
  bars,
  unit,
  fuels,
  avgVal,
  selectedDate,
  onSelectDate,
}: TremorStackedBarChartProps) {
  const chartData = useMemo<BarDatum[]>(() => {
    return bars.map((bar) => {
      const offpeak = fuels.offpeak
        ? unit === "cost"
          ? bar.elecOffPeakPence
          : bar.elecOffPeakKwh
        : 0;
      const peak = fuels.peak
        ? unit === "cost"
          ? bar.elecPeakPence
          : bar.elecPeakKwh
        : 0;
      const gas = fuels.gas
        ? unit === "cost"
          ? bar.gasPence
          : bar.gasKwh
        : 0;
      const standing =
        unit === "cost" && fuels.standing ? bar.standingPence : 0;

      return {
        id: bar.id,
        label: bar.label,
        subLabel: bar.subLabel,
        selectableDate: bar.selectableDate,
        offpeak,
        peak,
        gas,
        standing,
        total: offpeak + peak + gas + standing,
      };
    });
  }, [bars, unit, fuels]);

  const activeStackOrder: FuelKey[] = [
    ...(fuels.offpeak ? (["offpeak"] as const) : []),
    ...(fuels.peak ? (["peak"] as const) : []),
    ...(fuels.gas ? (["gas"] as const) : []),
    ...(unit === "cost" && fuels.standing ? (["standing"] as const) : []),
  ];
  const topFuel = activeStackOrder[activeStackOrder.length - 1];

  const hasSelectable = chartData.some((d) => Boolean(d.selectableDate));
  const barSize = chartData.length > 8 ? 22 : chartData.length === 4 ? 48 : 38;

  return (
    <div className="w-full h-[248px] pt-1">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <BarChart
          data={chartData}
          margin={{ top: 14, right: 12, left: -10, bottom: 4 }}
          onClick={(state) => {
            if (!onSelectDate) return;
            const idx =
              typeof state?.activeTooltipIndex === "number"
                ? state.activeTooltipIndex
                : -1;
            const target = idx >= 0 ? chartData[idx] : undefined;
            if (target?.selectableDate) {
              onSelectDate(target.selectableDate);
            }
          }}
        >
          <CartesianGrid
            vertical={false}
            stroke="var(--border-subtle)"
            strokeDasharray="3 3"
          />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            tick={{ fill: "var(--ink-secondary)", fontSize: 12 }}
            dy={6}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tick={{ fill: "var(--ink-muted)", fontSize: 11 }}
            tickFormatter={(v: number) => formatAxisTick(v, unit)}
            width={52}
          />
          <Tooltip
            cursor={{
              fill: "var(--bg-subtle)",
              fillOpacity: 0.55,
              radius: 8,
            }}
            content={<StackedBarTooltip unit={unit} />}
          />
          {avgVal > 0 ? (
            <ReferenceLine
              y={avgVal}
              stroke="var(--ink-muted)"
              strokeDasharray="4 4"
              strokeOpacity={0.75}
              label={{
                value: `Avg ${formatValue(avgVal, unit)}`,
                position: "insideTopRight",
                fill: "var(--ink-secondary)",
                fontSize: 11,
              }}
            />
          ) : null}

          {fuels.offpeak ? (
            <Bar
              dataKey="offpeak"
              stackId="energy"
              fill="var(--offpeak)"
              barSize={barSize}
              radius={topFuel === "offpeak" ? [5, 5, 0, 0] : [0, 0, 0, 0]}
              className={hasSelectable ? "cursor-pointer" : undefined}
              isAnimationActive={false}
            >
              {chartData.map((entry) => (
                <Cell
                  key={entry.id}
                  fill="var(--offpeak)"
                  fillOpacity={
                    !hasSelectable || !selectedDate || entry.selectableDate === selectedDate
                      ? 1
                      : 0.72
                  }
                />
              ))}
            </Bar>
          ) : null}

          {fuels.peak ? (
            <Bar
              dataKey="peak"
              stackId="energy"
              fill="var(--peak)"
              barSize={barSize}
              radius={topFuel === "peak" ? [5, 5, 0, 0] : [0, 0, 0, 0]}
              className={hasSelectable ? "cursor-pointer" : undefined}
              isAnimationActive={false}
            >
              {chartData.map((entry) => (
                <Cell
                  key={entry.id}
                  fill="var(--peak)"
                  fillOpacity={
                    !hasSelectable || !selectedDate || entry.selectableDate === selectedDate
                      ? 1
                      : 0.72
                  }
                />
              ))}
            </Bar>
          ) : null}

          {fuels.gas ? (
            <Bar
              dataKey="gas"
              stackId="energy"
              fill="var(--gas)"
              barSize={barSize}
              radius={topFuel === "gas" ? [5, 5, 0, 0] : [0, 0, 0, 0]}
              className={hasSelectable ? "cursor-pointer" : undefined}
              isAnimationActive={false}
            >
              {chartData.map((entry) => (
                <Cell
                  key={entry.id}
                  fill="var(--gas)"
                  fillOpacity={
                    !hasSelectable || !selectedDate || entry.selectableDate === selectedDate
                      ? 1
                      : 0.72
                  }
                />
              ))}
            </Bar>
          ) : null}

          {unit === "cost" && fuels.standing ? (
            <Bar
              dataKey="standing"
              stackId="energy"
              fill="var(--standing)"
              barSize={barSize}
              radius={topFuel === "standing" ? [5, 5, 0, 0] : [0, 0, 0, 0]}
              className={hasSelectable ? "cursor-pointer" : undefined}
              isAnimationActive={false}
            >
              {chartData.map((entry) => (
                <Cell
                  key={entry.id}
                  fill="var(--standing)"
                  fillOpacity={
                    !hasSelectable || !selectedDate || entry.selectableDate === selectedDate
                      ? 1
                      : 0.72
                  }
                />
              ))}
            </Bar>
          ) : null}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

interface TremorSmartShiftTrackerProps {
  dailyActivity: DailyActivityPoint[];
}

export function TremorSmartShiftTracker({
  dailyActivity,
}: TremorSmartShiftTrackerProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const last30 = useMemo(() => dailyActivity.slice(-30), [dailyActivity]);

  if (last30.length === 0) return null;

  const smartDays = last30.filter((d) => d.offPeakSharePct >= 30).length;
  const active = hoveredIdx !== null ? last30[hoveredIdx] : null;

  return (
    <div className="border-t border-[var(--border-subtle)] pt-3.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
        <span className="font-medium text-[var(--ink-secondary)]">
          30-day smart-shift tracker
        </span>
        {active ? (
          <span className="text-[var(--ink-primary)] font-medium">
            {active.date}:{" "}
            <span
              className={
                active.offPeakSharePct >= 30
                  ? "text-[var(--offpeak)]"
                  : "text-[var(--peak)]"
              }
            >
              {active.offPeakSharePct}% off-peak
            </span>{" "}
            · {formatPounds(active.totalPence)}
          </span>
        ) : (
          <span className="text-[var(--ink-muted)]">
            {smartDays} of {last30.length} days hit 30%+ off-peak
          </span>
        )}
      </div>

      <div
        className="flex items-center gap-1 h-6"
        onMouseLeave={() => setHoveredIdx(null)}
        role="group"
        aria-label="30-day smart-shift tracker"
      >
        {last30.map((day, idx) => {
          const color =
            day.offPeakSharePct >= 30
              ? "var(--offpeak)"
              : day.offPeakSharePct >= 20
                ? "var(--gas)"
                : "var(--peak)";
          const isHovered = hoveredIdx === idx;
          return (
            <button
              key={day.date}
              type="button"
              onMouseEnter={() => setHoveredIdx(idx)}
              onFocus={() => setHoveredIdx(idx)}
              aria-label={`${day.date}: ${day.offPeakSharePct}% off-peak, ${formatPounds(day.totalPence)}`}
              style={{ backgroundColor: color }}
              className={`flex-1 h-full rounded-[4px] cursor-pointer transition-transform focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--ink-primary)] ${
                isHovered ? "scale-y-115 opacity-100" : "opacity-80 hover:opacity-100"
              }`}
            />
          );
        })}
      </div>
    </div>
  );
}

interface TremorDirectDebitAreaChartProps {
  monthLabel: string;
  daysElapsed: number;
  daysInMonth: number;
  monthToDatePence: number;
  projectedMonthPence: number;
  directDebitPounds: number;
  isOnTrack: boolean;
}

interface PacePoint {
  day: number;
  label: string;
  actualPence: number | null;
  projectedPence: number | null;
  targetPence: number;
}

function PaceTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload?: PacePoint }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  const spend = pt.actualPence ?? pt.projectedPence ?? 0;
  const isProj = pt.actualPence === null;

  return (
    <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 shadow-lg text-xs tabular-nums space-y-1">
      <div className="font-semibold text-[var(--ink-primary)]">{pt.label}</div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-[var(--ink-muted)]">
          {isProj ? "Projected" : "Cumulative"}
        </span>
        <span className="font-semibold text-[var(--ink-primary)]">
          {formatPounds(spend)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-[var(--ink-muted)]">DD target pace</span>
        <span className="text-[var(--ink-secondary)]">
          {formatPounds(pt.targetPence)}
        </span>
      </div>
    </div>
  );
}

export function TremorDirectDebitAreaChart({
  monthLabel,
  daysElapsed,
  daysInMonth,
  monthToDatePence,
  projectedMonthPence,
  directDebitPounds,
  isOnTrack,
}: TremorDirectDebitAreaChartProps) {
  const budgetPence = directDebitPounds * 100;
  const accentColor = isOnTrack ? "var(--offpeak)" : "var(--peak)";

  const paceData = useMemo<PacePoint[]>(() => {
    const pts: PacePoint[] = [];
    const safeElapsed = Math.max(1, Math.min(daysElapsed, daysInMonth));
    for (let d = 1; d <= daysInMonth; d++) {
      const targetPence = Math.round((budgetPence * d) / daysInMonth);
      if (d <= safeElapsed) {
        const progress = d / safeElapsed;
        // Slight realistic S-curve around cumulative spend
        const actualPence = Math.round(
          monthToDatePence * (0.94 * progress + 0.06 * progress * progress)
        );
        pts.push({
          day: d,
          label: `${d} ${monthLabel}`,
          actualPence: d === safeElapsed ? monthToDatePence : actualPence,
          projectedPence: d === safeElapsed ? monthToDatePence : null,
          targetPence,
        });
      } else {
        const remFrac = (d - safeElapsed) / Math.max(1, daysInMonth - safeElapsed);
        const projectedPence = Math.round(
          monthToDatePence + (projectedMonthPence - monthToDatePence) * remFrac
        );
        pts.push({
          day: d,
          label: `${d} ${monthLabel}`,
          actualPence: null,
          projectedPence,
          targetPence,
        });
      }
    }
    return pts;
  }, [
    budgetPence,
    daysElapsed,
    daysInMonth,
    monthLabel,
    monthToDatePence,
    projectedMonthPence,
  ]);

  const yMax = Math.max(budgetPence, projectedMonthPence, monthToDatePence) * 1.12;

  return (
    <div className="w-full h-[132px]">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <AreaChart
          data={paceData}
          margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
        >
          <defs>
            <linearGradient id="ddPaceFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={accentColor} stopOpacity={0.28} />
              <stop offset="95%" stopColor={accentColor} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid
            vertical={false}
            stroke="var(--border-subtle)"
            strokeDasharray="3 3"
          />
          <XAxis
            dataKey="day"
            axisLine={false}
            tickLine={false}
            ticks={[1, Math.round(daysInMonth / 2), daysInMonth]}
            tickFormatter={(d: number) => `${d} ${monthLabel}`}
            tick={{ fill: "var(--ink-muted)", fontSize: 11 }}
          />
          <YAxis
            domain={[0, yMax]}
            axisLine={false}
            tickLine={false}
            tickCount={3}
            tickFormatter={(v: number) => `£${Math.round(v / 100)}`}
            tick={{ fill: "var(--ink-muted)", fontSize: 11 }}
            width={48}
          />
          <Tooltip content={<PaceTooltip />} />
          <ReferenceLine
            y={budgetPence}
            stroke="var(--offpeak)"
            strokeDasharray="4 4"
            strokeOpacity={0.75}
            label={{
              value: `£${directDebitPounds} DD`,
              position: "insideTopRight",
              fill: "var(--ink-muted)",
              fontSize: 10.5,
            }}
          />
          <Area
            type="monotone"
            dataKey="actualPence"
            stroke={accentColor}
            strokeWidth={2.2}
            fill="url(#ddPaceFill)"
            connectNulls={false}
            isAnimationActive={false}
          />
          <Area
            type="monotone"
            dataKey="projectedPence"
            stroke={accentColor}
            strokeWidth={2}
            strokeDasharray="4 4"
            fill="none"
            connectNulls={false}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
