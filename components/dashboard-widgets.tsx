"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { IssueBars, SponsorBarList, StatusFunnel } from "@/components/bars";
import { PartyDonut } from "@/components/lazy-charts";

function useGo() {
  const router = useRouter();
  return (key: string, value: string) => router.push(`/bills?${key}=${encodeURIComponent(value)}`);
}

export function DashboardFunnel({ data }: { data: Array<{ status: string; n: number }> }) {
  const go = useGo();
  return <StatusFunnel data={data} onSelect={(status) => go("status", status)} />;
}

export function DashboardParty({ data }: { data: Array<{ party: string; n: number }> }) {
  const go = useGo();
  return <PartyDonut data={data} onSelect={(party) => go("party", party)} label="bills by sponsor party" />;
}

export function DashboardIssues({ data }: { data: Array<{ tag: string; n: number }> }) {
  const go = useGo();
  return <IssueBars data={data} onSelect={(tag) => go("tag", tag)} />;
}

export function DashboardSponsors({ data }: { data: Array<{ id: string; name: string; party: string | null; photo: boolean; n: number; detail?: string }> }) {
  const go = useGo();
  return <SponsorBarList data={data} onSelect={(id) => go("sponsor", id)} />;
}

export function DeskTabs({ today, insights }: { today: React.ReactNode; insights: React.ReactNode }) {
  const [tab, setTab] = useState<"today" | "insights">("today");
  return (
    <div className="stack">
      <div className="segmented" role="tablist" aria-label="Dashboard">
        <button type="button" role="tab" aria-selected={tab === "today"} className={tab === "today" ? "on" : ""} onClick={() => setTab("today")}>Activity</button>
        <button type="button" role="tab" aria-selected={tab === "insights"} className={tab === "insights" ? "on" : ""} onClick={() => setTab("insights")}>Insights</button>
      </div>
      {tab === "today" ? today : insights}
    </div>
  );
}
