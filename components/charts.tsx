"use client";

import { useState } from "react";
import { BarChart3, MessageCircle } from "lucide-react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { EmptyState } from "@/components/ui";
import { PARTY_COLORS, SENTIMENT_COLORS } from "@/lib/palette";

type TooltipRow = { name?: string | number; value?: number | string; color?: string; payload?: Record<string, unknown>; dataKey?: string | number };

export function GlassTooltip({
  active,
  payload,
  label,
  hint,
  title,
  format,
}: {
  active?: boolean;
  payload?: TooltipRow[];
  label?: string | number;
  hint?: string;
  title?: (row: Record<string, unknown> | undefined, label?: string | number) => string;
  format?: (value: number | string | undefined) => string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const first = payload[0]?.payload;
  const heading = title ? title(first, label) : String(label ?? first?.name ?? "");
  return (
    <div className="chart-tooltip">
      <strong>{heading}</strong>
      {payload.filter((row) => row.value !== undefined).map((row, index) => (
        <div key={`${row.dataKey}-${index}`} className="t-row">
          <i style={{ ["--c" as string]: (row.payload?.fill as string) || row.color || "var(--accent)" }} />
          {String(row.name ?? row.dataKey ?? "")}
          <b>{format ? format(row.value) : typeof row.value === "number" ? row.value.toLocaleString() : row.value}</b>
        </div>
      ))}
      {hint ? <div className="t-hint">{hint}</div> : null}
    </div>
  );
}

// Recharts outlines the hovered band in gray unless told not to.
const CURSOR = { fill: "rgba(91, 61, 245, 0.07)", stroke: "none", radius: 8 } as const;
export const GUIDE = { stroke: "rgba(91, 61, 245, 0.35)", strokeWidth: 1.5, strokeDasharray: "3 4" } as const;

export function PartyDonut({
  data,
  selected = [],
  onSelect,
  label = "bills",
  height = 200,
}: {
  data: Array<{ party: string; n: number }>;
  selected?: string[];
  onSelect?: (party: string) => void;
  label?: string;
  height?: number;
}) {
  const total = data.reduce((sum, row) => sum + row.n, 0);
  if (total === 0) return <EmptyState icon={BarChart3} title="Nothing to chart" />;
  return (
    <div>
      <div className={height <= 160 ? "donut-wrap short" : "donut-wrap"}>
        <ResponsiveContainer width="100%" height={height}>
          <PieChart>
            <Tooltip content={(props) => <GlassTooltip {...(props as object)} hint={onSelect ? "Click to filter" : undefined} format={(v) => `${Number(v).toLocaleString()} (${Math.round((Number(v) / total) * 100)}%)`} />} />
            <Pie
              data={data}
              dataKey="n"
              nameKey="party"
              innerRadius="64%"
              outerRadius="92%"
              paddingAngle={2}
              animationBegin={0}
              animationDuration={450}
              cornerRadius={5}
              stroke="#fff"
              strokeWidth={2}
              onClick={(entry) => onSelect?.(String((entry as { party?: string }).party ?? (entry as { payload?: { party: string } }).payload?.party))}
              style={{ cursor: onSelect ? "pointer" : "default", outline: "none" }}
            >
              {data.map((row) => (
                <Cell key={row.party} fill={PARTY_COLORS[row.party] || "#94a3b8"} fillOpacity={selected.length && !selected.includes(row.party) ? 0.28 : 1} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="donut-center">
          <div><strong className="num">{total.toLocaleString()}</strong><span>{label}</span></div>
        </div>
      </div>
      <div className="chart-legend">
        {data.map((row) => (
          <button key={row.party} type="button" className={selected.includes(row.party) ? "on" : ""} onClick={() => onSelect?.(row.party)}>
            <i style={{ ["--c" as string]: PARTY_COLORS[row.party] || "#94a3b8" }} />
            {row.party} <b>{row.n.toLocaleString()}</b>
          </button>
        ))}
      </div>
    </div>
  );
}

function shortDay(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function SocialVolume({
  data,
  height = 200,
  emptyText = "Posts arrive only through the ingest API from the outside scan. This app never calls X.",
}: {
  data: Array<{ day: string; positive: number; negative: number; neutral: number; mixed: number }>;
  height?: number;
  emptyText?: string;
}) {
  if (data.length === 0) return <EmptyState icon={MessageCircle} title="No social posts yet">{emptyText}</EmptyState>;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 4 }}>
        <defs>
          {(["positive", "neutral", "mixed", "negative"] as const).map((key) => (
            <linearGradient key={key} id={`g-${key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={SENTIMENT_COLORS[key]} stopOpacity={0.28} />
              <stop offset="100%" stopColor={SENTIMENT_COLORS[key]} stopOpacity={0.03} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid vertical={false} stroke="rgba(24, 28, 50, 0.08)" />
        <XAxis dataKey="day" tickFormatter={shortDay} tickLine={false} axisLine={false} minTickGap={24} tick={{ fontSize: 12, fill: "#555d6e" }} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={44} tick={{ fontSize: 12, fill: "#555d6e" }} />
        <Tooltip cursor={GUIDE} content={(props) => <GlassTooltip {...(props as object)} title={(_, label) => shortDay(String(label))} />} />
        {(["positive", "neutral", "mixed", "negative"] as const).map((key) => (
          <Area key={key} type="monotone" dataKey={key} name={key[0].toUpperCase() + key.slice(1)} stackId="s" stroke={SENTIMENT_COLORS[key]} strokeWidth={1.6} fill={`url(#g-${key})`} isAnimationActive={false} />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function SentimentDonut({ data, height = 160 }: { data: Array<{ sentiment: string; n: number }>; height?: number }) {
  const total = data.reduce((sum, row) => sum + row.n, 0);
  if (total === 0) return <EmptyState icon={MessageCircle} title="No sentiment yet">Sentiment comes with each post from the outside scan.</EmptyState>;
  return (
    <div>
      <div className={height <= 160 ? "donut-wrap short" : "donut-wrap"}>
        <ResponsiveContainer width="100%" height={height}>
          <PieChart>
            <Tooltip content={(props) => <GlassTooltip {...(props as object)} />} />
            <Pie data={data} dataKey="n" nameKey="sentiment" innerRadius="62%" outerRadius="92%" animationBegin={0} animationDuration={450} paddingAngle={2} cornerRadius={4} stroke="#fff" strokeWidth={2}>
              {data.map((row) => <Cell key={row.sentiment} fill={SENTIMENT_COLORS[row.sentiment] || "#94a3b8"} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="donut-center"><div><strong>{total}</strong><span>posts</span></div></div>
      </div>
      <div className="chart-legend">
        {data.map((row) => (
          <button key={row.sentiment} type="button"><i style={{ ["--c" as string]: SENTIMENT_COLORS[row.sentiment] || "#94a3b8" }} />{row.sentiment} <b>{row.n}</b></button>
        ))}
      </div>
    </div>
  );
}

export function DayBars({
  data,
  keys,
  selected,
  onSelect,
  height = 160,
  marks = [],
}: {
  data: Array<Record<string, number | string>>;
  keys: Array<{ key: string; name: string; color: string }>;
  selected?: string | null;
  onSelect?: (day: string) => void;
  height?: number;
  marks?: Array<{ day: string; label: string; color?: string }>;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart
        data={data}
        margin={{ top: 14, right: 8, bottom: 0, left: 4 }}
        onClick={(state) => {
          const label = (state as { activeLabel?: string | number } | null)?.activeLabel;
          if (label != null) onSelect?.(String(label));
        }}
        style={{ cursor: onSelect ? "pointer" : "default" }}
      >
        <CartesianGrid vertical={false} stroke="rgba(24, 28, 50, 0.08)" />
        <XAxis dataKey="day" tickFormatter={(v) => shortDay(String(v))} tickLine={false} axisLine={false} minTickGap={18} tick={{ fontSize: 12, fill: "#555d6e" }} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={44} tick={{ fontSize: 12, fill: "#555d6e" }} />
        <Tooltip cursor={CURSOR} content={(props) => <GlassTooltip {...(props as object)} title={(_, label) => shortDay(String(label))} hint={onSelect ? "Click to open this day" : undefined} />} />
        {marks.map((mark) => (
          <ReferenceLine key={mark.day + mark.label} x={mark.day} stroke={mark.color || "#c2410c"} strokeDasharray="3 3" label={{ value: mark.label, position: "top", fontSize: 12, fill: mark.color || "#c2410c" }} />
        ))}
        {keys.map((item, index) => (
          <Bar key={item.key} dataKey={item.key} name={item.name} stackId="d" fill={item.color} radius={index === keys.length - 1 ? [5, 5, 0, 0] : [0, 0, 0, 0]} isAnimationActive={false}>
            {data.map((row) => (
              <Cell key={String(row.day)} fillOpacity={selected && row.day !== selected ? 0.35 : 1} />
            ))}
          </Bar>
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}
