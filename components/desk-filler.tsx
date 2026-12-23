"use client";

import { useEffect } from "react";

const FIRST_LOOK = 4000;
const BETWEEN = 3000;
const LOOK_AGAIN = 10 * 60_000;

export const NEWS_LANDED = "desk-news-landed";

async function ask(path: string) {
  const response = await fetch(path, { method: "POST" });
  if (!response.ok) throw new Error("not now");
  return response.json();
}

/** While the desk is open and on screen, asks the server to bring in news and missing bill text. */
export function DeskFiller() {
  useEffect(() => {
    let stopped = false;
    let timer = 0;
    const next = (ms: number) => { if (!stopped) timer = window.setTimeout(round, ms); };
    async function round() {
      if (document.visibilityState !== "visible") return next(BETWEEN * 5);
      const news = await ask("/api/news/fill").catch(() => null) as { more: boolean; feeds: number } | null;
      if (stopped) return;
      if (news?.feeds) window.dispatchEvent(new Event(NEWS_LANDED));
      const text = await ask("/api/bill-text/fill").catch(() => null) as { left: number; unreachable: boolean } | null;
      const more = Boolean(news?.more) || Boolean(text && text.left > 0 && !text.unreachable);
      next(more ? BETWEEN : LOOK_AGAIN);
    }
    next(FIRST_LOOK);
    return () => { stopped = true; window.clearTimeout(timer); };
  }, []);
  return null;
}
