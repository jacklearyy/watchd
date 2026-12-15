"use client";

import { MEDIA_TYPES, MEDIA_TYPE_META, type MediaType } from "@watchd/core";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const axis = { stroke: "var(--muted)", fontSize: 11, tickLine: false, axisLine: false } as const;
const tooltipStyle = {
  contentStyle: { background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12, color: "var(--foreground)" },
  labelStyle: { color: "var(--muted)" },
  cursor: { fill: "var(--surface-raised)" },
} as const;

/** Single-series bar chart in the accent colour (no legend needed for one series). */
export function SimpleBarChart({
  data,
  x,
  y,
  label,
  unit,
  height = 220,
}: {
  data: Record<string, string | number>[];
  x: string;
  y: string;
  label: string;
  /** Suffix such as "h"; functions can't cross the server/client boundary. */
  unit?: string;
  height?: number;
}) {
  const format = (v: number) => `${v.toLocaleString("en-AU")}${unit ? ` ${unit}` : ""}`;
  return (
    <figure aria-label={label}>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} margin={{ top: 8, right: 4, left: -16, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="0" />
          <XAxis dataKey={x} {...axis} interval="preserveStartEnd" minTickGap={12} />
          <YAxis {...axis} allowDecimals={false} tickFormatter={(v) => format(Number(v))} width={56} />
          <Tooltip {...tooltipStyle} formatter={(v) => [format(Number(v)), label]} />
          <Bar dataKey={y} fill="var(--accent)" radius={[4, 4, 0, 0]} maxBarSize={36} />
        </BarChart>
      </ResponsiveContainer>
      <DataTable data={data} x={x} ys={[{ key: y, label }]} format={format} />
    </figure>
  );
}

/** Stacked bars by media type, with a legend (identity never by colour alone). */
export function TypeStackedChart({ data, x, label, height = 240 }: { data: (Record<string, string | number>)[]; x: string; label: string; height?: number }) {
  const format = (v: number) => v.toLocaleString("en-AU");
  const present = MEDIA_TYPES.filter((t) => data.some((d) => Number(d[t] ?? 0) > 0));
  return (
    <figure aria-label={label}>
      <ul className="mb-2 flex flex-wrap gap-3 text-xs text-muted" aria-label="Legend">
        {present.map((t) => (
          <li key={t} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: `var(--type-${t})` }} aria-hidden />
            {MEDIA_TYPE_META[t].plural}
          </li>
        ))}
      </ul>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey={x} {...axis} interval="preserveStartEnd" minTickGap={12} />
          <YAxis {...axis} allowDecimals={false} tickFormatter={(v) => format(Number(v))} width={56} />
          <Tooltip {...tooltipStyle} formatter={(v, name) => [format(Number(v)), MEDIA_TYPE_META[name as MediaType]?.plural ?? String(name)]} />
          {present.map((t, i) => (
            <Bar key={t} dataKey={t} stackId="a" fill={`var(--type-${t})`} stroke="var(--surface)" strokeWidth={1} radius={i === present.length - 1 ? [4, 4, 0, 0] : 0} maxBarSize={36} />
          ))}
        </BarChart>
      </ResponsiveContainer>
      <DataTable data={data} x={x} ys={present.map((t) => ({ key: t, label: MEDIA_TYPE_META[t].plural }))} format={format} />
    </figure>
  );
}

export function SimpleLineChart({ data, x, y, label, domain, height = 200 }: { data: Record<string, string | number>[]; x: string; y: string; label: string; domain?: [number, number]; height?: number }) {
  return (
    <figure aria-label={label}>
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey={x} {...axis} interval="preserveStartEnd" minTickGap={12} />
          <YAxis {...axis} domain={domain ?? ["auto", "auto"]} width={40} />
          <Tooltip {...tooltipStyle} cursor={{ stroke: "var(--muted)", strokeWidth: 1 }} formatter={(v) => [String(v), label]} />
          <Line type="monotone" dataKey={y} stroke="var(--accent)" strokeWidth={2} dot={{ r: 3, fill: "var(--accent)", strokeWidth: 0 }} activeDot={{ r: 5, stroke: "var(--surface)", strokeWidth: 2 }} />
        </LineChart>
      </ResponsiveContainer>
      <DataTable data={data} x={x} ys={[{ key: y, label }]} />
    </figure>
  );
}

/** Screen-reader and "show data" table behind every chart. */
function DataTable({ data, x, ys, format = (v: number) => v.toLocaleString("en-AU") }: { data: Record<string, string | number>[]; x: string; ys: { key: string; label: string }[]; format?: (v: number) => string }) {
  return (
    <details className="mt-1 text-xs text-muted">
      <summary className="cursor-pointer select-none hover:text-foreground">Show data</summary>
      <div className="mt-2 max-h-56 overflow-auto">
        <table className="w-full text-left">
          <thead>
            <tr>
              <th className="py-1 pr-3 font-medium">{x}</th>
              {ys.map((y) => <th key={y.key} className="py-1 pr-3 font-medium">{y.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {data.map((d, i) => (
              <tr key={i} className="border-t border-border">
                <td className="py-1 pr-3">{d[x]}</td>
                {ys.map((y) => <td key={y.key} className="py-1 pr-3 tabular-nums">{format(Number(d[y.key] ?? 0))}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
