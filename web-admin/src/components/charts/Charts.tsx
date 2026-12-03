'use client';

import { type ReactNode } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart as RechartsBarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts';
import { cn } from '@/lib/cn';
import { colorVar } from '@/theme/tokens';

/*
 * Chart wrappers styled to the tokens (Charts, calendar and states board). The data and every number come
 * from the backend; callers pass values plus their formatted labels. Each chart carries a screen-reader
 * table with the same figures.
 */

const AXIS_TICK = { fill: colorVar['Admin/Text/Tertiary'], fontSize: 11, fontFamily: 'var(--font-inter)' };
const GRID_STROKE = colorVar['Admin/Border/Default'];

export interface ChartPoint {
  /** Axis label ("Mon 23", "2 Nov"). */
  label: string;
  value: number;
  /** The value as shown ("336:10", "94 %"); defaults to the number. */
  display?: string;
  /** Draw this bar in cyan (today). */
  highlight?: boolean;
}

interface ChartFrameProps {
  /** Accessible name: what the chart shows. */
  label: string;
  points: readonly ChartPoint[];
  height: number;
  valueHeader: string;
  children: ReactNode;
  className?: string;
}

function ChartFrame({ label, points, height, valueHeader, children, className }: ChartFrameProps) {
  return (
    <figure className={cn('m-0 min-w-0', className)}>
      <div aria-hidden style={{ height }} className="w-full">
        {children}
      </div>
      <table className="sr-only">
        <caption>{label}</caption>
        <thead>
          <tr>
            <th scope="col">{label}</th>
            <th scope="col">{valueHeader}</th>
          </tr>
        </thead>
        <tbody>
          {points.map((point) => (
            <tr key={point.label}>
              <th scope="row">{point.label}</th>
              <td>{point.display ?? point.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

export interface BarChartProps {
  label: string;
  valueHeader: string;
  points: readonly ChartPoint[];
  /** A dashed reference line (contracted hours) with its label. */
  reference?: { value: number; label: string };
  /** Format axis ticks (e.g. minutes as hours). */
  formatTick?: (value: number) => string;
  showValues?: boolean;
  height?: number;
  className?: string;
}

/** Vertical bars with an optional reference line; highlighted bars (today) are cyan. */
export function BarChart({
  label,
  valueHeader,
  points,
  reference,
  formatTick,
  showValues = true,
  height = 200,
  className,
}: BarChartProps) {
  const data = points.map((p) => ({ ...p, shown: p.display ?? String(p.value) }));
  return (
    <ChartFrame label={label} valueHeader={valueHeader} points={points} height={height} className={className}>
      <ResponsiveContainer width="100%" height="100%">
        <RechartsBarChart data={data} margin={{ top: 20, right: 4, bottom: 0, left: 0 }} barCategoryGap="30%">
          <CartesianGrid vertical={false} stroke={GRID_STROKE} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={AXIS_TICK} />
          <YAxis tickLine={false} axisLine={false} tick={AXIS_TICK} width={36} tickFormatter={formatTick} />
          {reference ? (
            <ReferenceLine
              y={reference.value}
              stroke={colorVar['Admin/Text/Tertiary']}
              strokeDasharray="4 4"
              label={{
                value: reference.label,
                position: 'insideTopRight',
                fill: colorVar['Admin/Text/Tertiary'],
                fontSize: 11,
              }}
            />
          ) : null}
          <Bar dataKey="value" radius={[3, 3, 0, 0]} isAnimationActive={false}>
            {data.map((point) => (
              <Cell
                key={point.label}
                fill={point.highlight ? colorVar['Brand/Fiber Cyan'] : colorVar['Action/Primary']}
              />
            ))}
            {showValues ? (
              <LabelList
                dataKey="shown"
                position="top"
                fill={colorVar['Text/Primary']}
                fontSize={11}
                fontWeight={600}
              />
            ) : null}
          </Bar>
        </RechartsBarChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}

export interface LineChartProps {
  label: string;
  valueHeader: string;
  points: readonly ChartPoint[];
  formatTick?: (value: number) => string;
  domain?: [number, number];
  height?: number;
  className?: string;
}

/** Line with a light cyan area; the last point is marked. */
export function LineChart({
  label,
  valueHeader,
  points,
  formatTick,
  domain,
  height = 200,
  className,
}: LineChartProps) {
  const lastIndex = points.length - 1;
  return (
    <ChartFrame label={label} valueHeader={valueHeader} points={points} height={height} className={className}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={[...points]} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID_STROKE} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={AXIS_TICK} />
          <YAxis
            tickLine={false}
            axisLine={false}
            tick={AXIS_TICK}
            width={40}
            tickFormatter={formatTick}
            domain={domain ?? ['auto', 'auto']}
          />
          <Area
            type="linear"
            dataKey="value"
            stroke={colorVar['Admin/Chart/Series']}
            strokeWidth={2}
            fill={colorVar['Brand/Fiber Cyan']}
            fillOpacity={0.12}
            isAnimationActive={false}
            dot={(props: { cx?: number; cy?: number; index?: number }) =>
              props.index === lastIndex && props.cx !== undefined && props.cy !== undefined ? (
                <circle
                  key="last"
                  cx={props.cx}
                  cy={props.cy}
                  r={4}
                  fill={colorVar['Surface/Default']}
                  stroke={colorVar['Admin/Chart/Series']}
                  strokeWidth={2}
                />
              ) : (
                <g key={`dot-${props.index}`} />
              )
            }
          />
        </AreaChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}

export interface ProgressRowProps {
  label: ReactNode;
  /** 0–1, from the backend's figures (e.g. recorded / contracted minutes). */
  ratio: number;
  /** Text on the right ("252 / 320 h"). */
  valueText: ReactNode;
  className?: string;
}

/** Lays out ProgressRows so labels, bars and values line up in three columns. */
export function ProgressList({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'grid grid-cols-[minmax(0,max-content)_minmax(0,1fr)_max-content] items-center gap-x-12 gap-y-16',
        className,
      )}
    >
      {children}
    </div>
  );
}

/** A horizontal bar on a sunken track (team hours vs contract). Ratios above 1 fill the track. */
export function ProgressRow({ label, ratio, valueText, className }: ProgressRowProps) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  return (
    <div className={cn('contents', className)}>
      <span className="truncate fga-body-default font-medium text-text-primary">{label}</span>
      <span
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(clamped * 100)}
        aria-label={typeof label === 'string' ? label : undefined}
        className="h-8 min-w-0 overflow-hidden rounded-cell bg-surface-sunken"
      >
        <span
          className="block h-full rounded-cell bg-action-primary"
          style={{ width: `${clamped * 100}%` }}
        />
      </span>
      <span className="text-right fga-body-default text-text-primary tabular-nums">{valueText}</span>
    </div>
  );
}

export interface LegendItem {
  key: string;
  label: ReactNode;
  /** A bg-* token class for the swatch. */
  className: string;
}

/** Chart legend: 10 px rounded squares with FGA/Caption labels. */
export function ChartLegend({ items, className }: { items: readonly LegendItem[]; className?: string }) {
  return (
    <ul className={cn('flex flex-wrap items-center gap-x-16 gap-y-4', className)}>
      {items.map((item) => (
        <li key={item.key} className="flex items-center gap-6 fga-caption text-admin-text-tertiary">
          <span aria-hidden className={cn('size-10 shrink-0 rounded-cell', item.className)} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}
