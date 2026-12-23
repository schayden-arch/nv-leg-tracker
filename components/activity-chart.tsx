"use client";

import { useState } from "react";
import { Area, AreaChart, Bar, CartesianGrid, Cell, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { GlassTooltip } from "@/components/charts";
import { EmptyState } from "@/components/ui";

function shortDay(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
}

function reducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function ActivityChart({
  data,
  fallback,
}: {
  data: Array<{ day: string; n: number }>;
  fallback: Array<{ status: string; n: number }>;
}) {
  const [active, setActive] = useState<string | null>(null);
  const animate = typeof window === "undefined" ? true : !reducedMotion();
  if (data.length === 0 && fallback.every((row) => row.n === 0)) {
    return <EmptyState title="No activity to chart">Status changes and desk updates will draw here as they land.</EmptyState>;
  }
  if (data.length === 0) {
    return (
      <ResponsiveContainer width="100%" height={260}>
        <ComposedChart data={fallback} margin={{ top: 8, right: 8, bottom: 0, left: 4 }} onMouseLeave={() => setActive(null)}>
          <CartesianGrid vertical={false} stroke="#eef0f3" />
          <XAxis dataKey="status" tickLine={false} axisLine={false} interval={0} tick={{ fontSize: 10, fill: "#6b7280" }} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={44} tick={{ fontSize: 11, fill: "#6b7280" }} />
          <Tooltip cursor={{ fill: "rgba(17, 24, 39, 0.04)" }} content={(props) => <GlassTooltip {...(props as object)} />} />
          <Bar dataKey="n" name="Bills" radius={[8, 8, 0, 0]} isAnimationActive={animate} animationDuration={700} onMouseEnter={(entry) => setActive(String((entry as { status?: string }).status ?? ""))}>
            {fallback.map((row) => (
              <Cell key={row.status} fill="#18181b" fillOpacity={active && active !== row.status ? 0.28 : 1} />
            ))}
          </Bar>
        </ComposedChart>
      </ResponsiveContainer>
    );
  }
  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 4 }} onMouseLeave={() => setActive(null)}>
        <defs>
          <linearGradient id="activity-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#18181b" stopOpacity={0.22} />
            <stop offset="100%" stopColor="#18181b" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="#eef0f3" />
        <XAxis dataKey="day" tickFormatter={shortDay} tickLine={false} axisLine={false} minTickGap={24} tick={{ fontSize: 11, fill: "#6b7280" }} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={44} tick={{ fontSize: 11, fill: "#6b7280" }} />
        <Tooltip content={(props) => <GlassTooltip {...(props as object)} title={(_, label) => shortDay(String(label))} />} />
        <Area
          type="monotone"
          dataKey="n"
          name="Updates"
          stroke="#18181b"
          strokeWidth={2}
          fill="url(#activity-fill)"
          isAnimationActive={animate}
          animationDuration={900}
          activeDot={{ r: 5, fill: "#18181b", stroke: "#fff", strokeWidth: 2 }}
          onMouseMove={(state) => {
            const label = (state as { activeLabel?: string } | null)?.activeLabel;
            if (label) setActive(String(label));
          }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
