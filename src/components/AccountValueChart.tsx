"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AUDIT_UI } from "@/content/audit";
import { formatDate, formatDateTime, formatNumber, formatUsd } from "@/lib/format";
import type { Period } from "@/lib/present";
import { useHydrated } from "./useHydrated";

export type ChartPoint = { t: number; value: number; index: number };

// The theme's colours (src/app/globals.css). SVG attributes take values, not classes.
const SERIES = "#50d2c1";
const SHADE = "#ed7088";
const GRID = "#1d2e35";
const AXIS = "#94a3a1";
const SURFACE = "#0f1a1f";

function compactUsd(value: number): string {
  const size = Math.abs(value);
  const sign = value < 0 ? "−" : "";
  if (size >= 1e9) return `${sign}$${formatNumber(size / 1e9, 1)}B`;
  if (size >= 1e6) return `${sign}$${formatNumber(size / 1e6, 1)}M`;
  if (size >= 1e3) return `${sign}$${formatNumber(size / 1e3, 1)}K`;
  return `${sign}$${formatNumber(size)}`;
}

function ChartTooltip({
  active,
  payload,
  showIndex,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: ChartPoint }>;
  showIndex: boolean;
}) {
  const point = payload?.[0]?.payload;
  if (!active || point === undefined) return null;
  return (
    <div className="rounded-lg bg-popover px-3 py-2 text-xs leading-relaxed text-popover-foreground shadow-xl shadow-black/40 ring-1 ring-input">
      <div className="text-muted-foreground">{formatDateTime(point.t)}</div>
      <div>
        {AUDIT_UI.tableValue.text}: <strong>{formatUsd(point.value)}</strong>
      </div>
      {showIndex ? (
        <div>
          {AUDIT_UI.tableIndex.text}: <strong>{formatNumber(point.index, 4)}</strong>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Account value at each reading, with the periods the return index is below
 * its previous high shaded (spec 05.3). Points are the actual readings,
 * joined by straight lines, so a coarse record looks coarse. `periods` is
 * empty for a record whose index is not computable (ADR 0018).
 *
 * Client-only: the server renders a note, and the page carries the same data
 * as a table.
 */
export function AccountValueChart({
  points,
  periods,
  showIndex,
}: {
  points: ChartPoint[];
  periods: Period[];
  showIndex: boolean;
}) {
  const hydrated = useHydrated();
  if (!hydrated) {
    return (
      <p className="flex h-72 items-center justify-center rounded-lg border border-dashed border-input px-4 text-center text-sm text-muted-foreground sm:h-80">
        {AUDIT_UI.chartLoading.text}
      </p>
    );
  }
  const first = points[0];
  const last = points[points.length - 1];
  if (first === undefined || last === undefined) return null;

  return (
    <div className="h-72 w-full sm:h-80" data-testid="account-value-chart">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={GRID} strokeDasharray="2 4" vertical={false} />
          {periods.map((period) => (
            <ReferenceArea
              key={period.from}
              x1={period.from}
              x2={period.to}
              fill={SHADE}
              fillOpacity={0.1}
              stroke="none"
              ifOverflow="hidden"
            />
          ))}
          <XAxis
            dataKey="t"
            type="number"
            scale="time"
            domain={[first.t, last.t]}
            tickFormatter={(value: number) => formatDate(value)}
            tick={{ fontSize: 12, fill: AXIS }}
            stroke={GRID}
            tickLine={false}
            minTickGap={48}
          />
          <YAxis
            tickFormatter={(value: number) => compactUsd(value)}
            tick={{ fontSize: 12, fill: AXIS }}
            stroke={GRID}
            tickLine={false}
            axisLine={false}
            width={64}
            domain={["auto", "auto"]}
          />
          <Tooltip
            content={<ChartTooltip showIndex={showIndex} />}
            cursor={{ stroke: AXIS, strokeWidth: 1, strokeDasharray: "3 3" }}
            isAnimationActive={false}
          />
          <Line
            dataKey="value"
            type="linear"
            stroke={SERIES}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            dot={points.length <= 120 ? { r: 2, fill: SERIES, strokeWidth: 0 } : false}
            activeDot={{ r: 5, fill: SERIES, stroke: SURFACE, strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
