import Link from "next/link";
import { ArrowUpRight, Inbox, type LucideIcon } from "lucide-react";
import { CountUp } from "@/components/count-up";
import { Sparkline } from "@/components/sparkline";
import { statusColor, POSITION_COLORS, PRIORITY_COLORS } from "@/lib/palette";
import { MotionIcon, type MotionIconName } from "@/components/motion-icons";

export function StatusPill({ status }: { status: string }) {
  return (
    <span className="pill" style={{ ["--c" as string]: statusColor(status) }}>
      {status}
    </span>
  );
}

export function PositionPill({ value }: { value: string | null | undefined }) {
  if (!value) return null;
  return <span className="pill" style={{ ["--c" as string]: POSITION_COLORS[value] || "#94a3b8" }}>{value}</span>;
}

export function PriorityPill({ value }: { value: string | null | undefined }) {
  if (!value) return null;
  const rank = value === "High" ? "priority-high" : value === "Medium" ? "priority-medium" : value === "Low" ? "priority-low" : "priority-none";
  return <span className={`pill plain ${rank}`} style={{ ["--c" as string]: PRIORITY_COLORS[value] || "#94a3b8" }}>{value}</span>;
}

export function PartyBadge({ party }: { party: string | null | undefined }) {
  if (!party) return null;
  const short = party === "Democratic" ? "D" : party === "Republican" ? "R" : party === "Vacant" ? "Vacant" : "NP";
  return <span className={`party-badge party-${party}`} title={party}>{short}</span>;
}

export function Card({
  title,
  sub,
  href,
  linkLabel,
  glass,
  children,
  className = "",
  flush,
  action,
}: {
  title?: string;
  sub?: string;
  href?: string;
  linkLabel?: string;
  glass?: boolean;
  children: React.ReactNode;
  className?: string;
  flush?: boolean;
  action?: React.ReactNode;
}) {
  return (
    <section className={`card ${glass ? "glass" : ""} ${className}`}>
      {title ? (
        <header className="card-head">
          <h2>{title}</h2>
          {sub ? <span className="sub">{sub}</span> : null}
          {action}
          {href ? (
            <Link className="link" href={href}>
              {linkLabel || "Open"} <ArrowUpRight />
            </Link>
          ) : null}
        </header>
      ) : null}
      <div className={`card-body ${flush ? "flush" : ""}`}>{children}</div>
    </section>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, children }: { icon?: LucideIcon; title: string; children?: React.ReactNode }) {
  return (
    <div className="empty">
      <span className="empty-icon"><Icon /></span>
      <strong>{title}</strong>
      {children ? <p>{children}</p> : null}
    </div>
  );
}

export function TrendPill({ dir, children }: { dir: "up" | "down"; children: React.ReactNode }) {
  return <span className={`trend ${dir === "up" ? "trend-up" : "trend-down"}`}>{dir === "up" ? "↑" : "↓"} {children}</span>;
}

export function Stat({
  icon: Icon,
  label,
  value,
  hint,
  glass = false,
  numeric,
  suffix,
  trend,
  spark,
}: {
  icon?: LucideIcon;
  label: string;
  value: React.ReactNode;
  hint?: string;
  glass?: boolean;
  numeric?: number;
  suffix?: string;
  trend?: { dir: "up" | "down"; label: string };
  spark?: number[];
}) {
  return (
    <div className={`stat ${glass ? "glass-strong" : "card"}`}>
      <div className="kpi-top">
        <div className="label">{Icon ? <Icon /> : null}{label}</div>
        {trend ? <TrendPill dir={trend.dir}>{trend.label}</TrendPill> : null}
      </div>
      <div className="value">{numeric != null ? <CountUp value={numeric} suffix={suffix} /> : value}</div>
      {hint ? <div className="hint">{hint}</div> : null}
      {spark && spark.length ? <Sparkline points={spark} label={label} /> : null}
    </div>
  );
}

export function PageHead({ eyebrow, title, sub, actions, icon }: { eyebrow?: string; title: string; sub?: React.ReactNode; actions?: React.ReactNode; icon?: MotionIconName }) {
  return (
    <header className="page-head">
      <div>
        {eyebrow ? <div className="eyebrow">{eyebrow}</div> : null}
        <h1>{icon ? <MotionIcon name={icon} active /> : null}{title}</h1>
        {sub ? <p>{sub}</p> : null}
      </div>
      {actions ? <div className="actions">{actions}</div> : null}
    </header>
  );
}
