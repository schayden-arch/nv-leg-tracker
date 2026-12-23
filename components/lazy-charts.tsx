"use client";

import dynamic from "next/dynamic";

/** The chart library is large. These load it after the page is up, holding the space meanwhile. */
const hold = () => <div className="chart-hold" aria-hidden="true" />;

export const ActivityChart = dynamic(() => import("@/components/activity-chart").then((file) => file.ActivityChart), { ssr: false, loading: hold });
export const PartyDonut = dynamic(() => import("@/components/charts").then((file) => file.PartyDonut), { ssr: false, loading: hold });
export const IssueBars = dynamic(() => import("@/components/charts").then((file) => file.IssueBars), { ssr: false, loading: hold });
export const SentimentDonut = dynamic(() => import("@/components/charts").then((file) => file.SentimentDonut), { ssr: false, loading: hold });
export const SocialVolume = dynamic(() => import("@/components/charts").then((file) => file.SocialVolume), { ssr: false, loading: hold });
export const DayBars = dynamic(() => import("@/components/charts").then((file) => file.DayBars), { ssr: false, loading: hold });
