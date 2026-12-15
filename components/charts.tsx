"use client";

import { motion } from "framer-motion";
import { BarChart3, MessageCircle } from "lucide-react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { Avatar } from "@/components/avatar";
import { EmptyState } from "@/components/ui";
import { PARTY_COLORS, SENTIMENT_COLORS, statusColor } from "@/lib/palette";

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
    <div className="chart-tooltip glass-strong">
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

const CURSOR = { fill: "rgba(98, 54, 255, 0.06)", radius: 8 } as const;

export function StatusFunnel({
  data,
  selected = [],
  onSelect,
  hideEmpty = false,
}: {
  data: Array<{ status: string; n: number }>;
  selected?: string[];
  onSelect?: (status: string) => void;
  hideEmpty?: boolean;
}) {
  const rows = hideEmpty ? data.filter((row) => row.n > 0) : data;
  const max = Math.max(1, ...rows.map((row) => row.n));
  if (rows.every((row) => row.n === 0)) return <EmptyState icon={BarChart3} title="No bills in this cut">Clear a filter to see the pipeline.</EmptyState>;
  return (
    <div className="funnel" role="list" aria-label="Bills by status">
      {rows.map((row, index) => {
        const on = selected.includes(row.status);
        const dim = selected.length > 0 && !on;
        return (
          <button
            key={row.status}
            type="button"
            role="listitem"
            className={`funnel-row ${on ? "on" : ""} ${dim ? "dim" : ""}`}
            onClick={() => onSelect?.(row.status)}
            title={`${row.status}: ${row.n.toLocaleString()} — click to filter`}
          >
            <span className="f-label"><i style={{ ["--c" as string]: statusColor(row.status) }} />{row.status}</span>
            <span className="f-track">
              <motion.span
                className="f-bar"
                style={{ ["--c" as string]: statusColor(row.status) }}
                initial={{ width: 0 }}
                animate={{ width: `${(row.n / max) * 100}%` }}
                transition={{ duration: 0.6, delay: index * 0.025, ease: [0.2, 0.7, 0.2, 1] }}
              />
            </span>
            <span className="f-n">{row.n.toLocaleString()}</span>
          </button>
        );
      })}
    </div>
  );
}

export function StatusBars({
  data,
  selected = [],
  onSelect,
  height = 300,
}: {
  data: Array<{ status: string; n: number }>;
  selected?: string[];
  onSelect?: (status: string) => void;
  height?: number;
}) {
  if (data.every((row) => row.n === 0)) return <EmptyState icon={BarChart3} title="No bills in this cut" />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 36, bottom: 0, left: 0 }} barCategoryGap={4}>
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="status" width={150} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#2a3142" }} />
        <Tooltip cursor={CURSOR} content={(props) => <GlassTooltip {...(props as object)} hint={onSelect ? "Click to filter bills" : undefined} />} />
        <Bar dataKey="n" name="Bills" radius={[0, 6, 6, 0]} label={{ position: "right", fontSize: 11.5, fill: "#5d6576" }} onClick={(entry) => onSelect?.(String((entry as { status?: string }).status ?? (entry as { payload?: { status: string } }).payload?.status))} style={{ cursor: onSelect ? "pointer" : "default" }}>
          {data.map((row) => (
            <Cell key={row.status} fill={statusColor(row.status)} fillOpacity={selected.length && !selected.includes(row.status) ? 0.3 : 1} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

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

export function IssueBars({
  data,
  selected = [],
  onSelect,
  height,
}: {
  data: Array<{ tag: string; n: number }>;
  selected?: string[];
  onSelect?: (tag: string) => void;
  height?: number;
}) {
  if (data.every((row) => row.n === 0)) return <EmptyState icon={BarChart3} title="No issue tags in this cut" />;
  const h = height ?? Math.max(160, data.length * 26 + 10);
  return (
    <ResponsiveContainer width="100%" height={h}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 34, bottom: 0, left: 0 }} barCategoryGap={5}>
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="tag" width={138} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#2a3142" }} />
        <Tooltip cursor={CURSOR} content={(props) => <GlassTooltip {...(props as object)} hint={onSelect ? "Click to filter bills" : undefined} />} />
        <Bar dataKey="n" name="Bills" radius={[0, 6, 6, 0]} label={{ position: "right", fontSize: 11.5, fill: "#5d6576" }} onClick={(entry) => onSelect?.(String((entry as { tag?: string }).tag ?? (entry as { payload?: { tag: string } }).payload?.tag))} style={{ cursor: onSelect ? "pointer" : "default" }}>
          {data.map((row) => (
            <Cell key={row.tag} fill={selected.includes(row.tag) ? "#5126e8" : "#8b6bff"} fillOpacity={selected.length && !selected.includes(row.tag) ? 0.35 : 1} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function SponsorBarList({
  data,
  selected = [],
  onSelect,
}: {
  data: Array<{ id: string; name: string; party: string | null; photo: boolean; n: number; detail?: string }>;
  selected?: string[];
  onSelect?: (id: string) => void;
}) {
  if (data.length === 0) return <EmptyState icon={BarChart3} title="No member sponsors in this cut" />;
  const max = Math.max(1, ...data.map((row) => row.n));
  return (
    <div className="barlist">
      {data.map((row, index) => (
        <button key={row.id} type="button" className={`barlist-row ${selected.includes(row.id) ? "on" : ""}`} onClick={() => onSelect?.(row.id)} title={`${row.name}: ${row.n} — click to filter`}>
          <motion.span className="b-fill" initial={{ width: 0 }} animate={{ width: `${(row.n / max) * 100}%` }} transition={{ duration: 0.55, delay: index * 0.03 }} />
          <span className="b-label">
            <Avatar id={row.id} name={row.name} party={row.party} hasPhoto={row.photo} size="xs" />
            <span className="truncate">{row.name}</span>
            {row.detail ? <span className="faint b-detail">{row.detail}</span> : null}
          </span>
          <span className="b-n">{row.n}</span>
        </button>
      ))}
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
      <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
        <defs>
          {(["positive", "neutral", "mixed", "negative"] as const).map((key) => (
            <linearGradient key={key} id={`g-${key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={SENTIMENT_COLORS[key]} stopOpacity={0.45} />
              <stop offset="100%" stopColor={SENTIMENT_COLORS[key]} stopOpacity={0.04} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid vertical={false} stroke="#eef0f4" />
        <XAxis dataKey="day" tickFormatter={shortDay} tickLine={false} axisLine={false} minTickGap={24} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={40} />
        <Tooltip content={(props) => <GlassTooltip {...(props as object)} title={(_, label) => shortDay(String(label))} />} />
        {(["positive", "neutral", "mixed", "negative"] as const).map((key) => (
          <Area key={key} type="monotone" dataKey={key} name={key[0].toUpperCase() + key.slice(1)} stackId="s" stroke={SENTIMENT_COLORS[key]} strokeWidth={1.6} fill={`url(#g-${key})`} />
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
            <Pie data={data} dataKey="n" nameKey="sentiment" innerRadius="62%" outerRadius="92%" paddingAngle={2} cornerRadius={4} stroke="#fff" strokeWidth={2}>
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
        margin={{ top: 14, right: 8, bottom: 0, left: -18 }}
        onClick={(state) => {
          const label = (state as { activeLabel?: string | number } | null)?.activeLabel;
          if (label != null) onSelect?.(String(label));
        }}
        style={{ cursor: onSelect ? "pointer" : "default" }}
      >
        <CartesianGrid vertical={false} stroke="#eef0f4" />
        <XAxis dataKey="day" tickFormatter={(v) => shortDay(String(v))} tickLine={false} axisLine={false} minTickGap={18} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={40} />
        <Tooltip cursor={CURSOR} content={(props) => <GlassTooltip {...(props as object)} title={(_, label) => shortDay(String(label))} hint={onSelect ? "Click to open this day" : undefined} />} />
        {marks.map((mark) => (
          <ReferenceLine key={mark.day + mark.label} x={mark.day} stroke={mark.color || "#c2410c"} strokeDasharray="3 3" label={{ value: mark.label, position: "top", fontSize: 10.5, fill: mark.color || "#c2410c" }} />
        ))}
        {keys.map((item, index) => (
          <Bar key={item.key} dataKey={item.key} name={item.name} stackId="d" fill={item.color} radius={index === keys.length - 1 ? [5, 5, 0, 0] : [0, 0, 0, 0]}>
            {data.map((row) => (
              <Cell key={String(row.day)} fillOpacity={selected && row.day !== selected ? 0.35 : 1} />
            ))}
          </Bar>
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}
