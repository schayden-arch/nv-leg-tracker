"use client";

import { useRouter } from "next/navigation";
import { IssueBars, PartyDonut, SponsorBarList, StatusFunnel } from "@/components/charts";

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
