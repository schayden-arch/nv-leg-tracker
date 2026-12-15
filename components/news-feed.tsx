"use client";

import { useEffect, useMemo, useState } from "react";
import { ExternalLink, Newspaper, RefreshCw } from "lucide-react";
import { EmptyState } from "@/components/ui";
import { formatWhen } from "@/lib/format";
import { SENTIMENT_COLORS } from "@/lib/palette";
import type { FeedCard } from "@/lib/news/read";

const TYPES = ["news", "press_release", "op_ed", "social"] as const;

export function NewsFeed({ initial, billId, title = "Coverage" }: { initial: FeedCard[]; billId?: string; title?: string }) {
  const [items, setItems] = useState(initial);
  const [type, setType] = useState("");
  const [sentiment, setSentiment] = useState("");
  const [fresh, setFresh] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function reload() {
    setLoading(true);
    try {
      const response = await fetch(`/api/news${billId ? `?bill=${billId}` : ""}`, { cache: "no-store" });
      if (response.ok) {
        setItems(await response.json());
        setFresh(new Date().toISOString());
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setInterval(reload, 60000);
    return () => window.clearInterval(timer);
    // The feed refreshes itself once a minute while the page is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [billId]);

  const shown = useMemo(
    () => items.filter((item) => (!type || item.sourceType === type) && (!sentiment || item.sentiment === sentiment)),
    [items, type, sentiment],
  );

  return (
    <div>
      <div className="row wrap" style={{ marginBottom: 12 }}>
        <span className="live-dot" />
        <strong style={{ fontSize: 13 }}>{title}</strong>
        <span className="faint" style={{ fontSize: 12 }}>{fresh ? `Updated ${formatWhen(fresh)}` : "Ranked by recency, source, and match"}</span>
        <button type="button" className="btn btn-ghost btn-sm" style={{ marginLeft: "auto" }} onClick={reload} disabled={loading}><RefreshCw size={14} />{loading ? "Refreshing" : "Refresh"}</button>
      </div>
      <div className="row wrap" style={{ marginBottom: 12 }}>
        <button type="button" className={`chip ${type === "" ? "on" : ""}`} onClick={() => setType("")}>All types</button>
        {TYPES.map((item) => <button key={item} type="button" className={`chip ${type === item ? "on" : ""}`} onClick={() => setType(item)}>{item.replace("_", " ")}</button>)}
        {["support", "oppose", "neutral", "mixed"].map((item) => (
          <button key={item} type="button" className={`chip ${sentiment === item ? "on" : ""}`} onClick={() => setSentiment(sentiment === item ? "" : item)}>{item}</button>
        ))}
      </div>
      {shown.length === 0 ? (
        <EmptyState icon={Newspaper} title="No coverage in this cut">Stories arrive from the RSS fetch and from the outside scan. The scan supplies summaries. This app does not call a model.</EmptyState>
      ) : (
        <ul className="list">
          {shown.map((item) => (
            <li key={item.id} className="news-card">
              <div className="row" style={{ gap: 10 }}>
                {item.domain ? <img className="favicon" alt="" src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(item.domain)}&sz=64`} /> : <Newspaper size={16} />}
                <span className="main-text">
                  <strong>{item.sourceName}</strong>
                  <small>{item.sourceType.replace("_", " ")}{item.author ? ` · ${item.author}` : ""} · {formatWhen(item.publishedAt)} · rank {item.rank}</small>
                </span>
                {item.sentiment ? <span className="pill" style={{ ["--c" as string]: SENTIMENT_COLORS[item.sentiment] || "#94a3b8" }}>{item.sentiment}</span> : null}
              </div>
              {item.title ? <a className="news-title" href={item.url} target="_blank" rel="noreferrer">{item.title} <ExternalLink size={13} /></a> : null}
              <p className="news-summary">{item.summary || item.excerpt || "No excerpt."}</p>
              {item.summary ? null : item.excerpt ? <p className="faint" style={{ fontSize: 11.5, marginTop: 4 }}>Excerpt, no summary yet.</p> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
