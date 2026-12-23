"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ExternalLink, Newspaper, RefreshCw } from "lucide-react";
import { Popover } from "@/components/popover";
import { NEWS_LANDED } from "@/components/desk-filler";
import { useSave } from "@/components/toaster";
import { EmptyState } from "@/components/ui";
import { attachNewsToBill, dismissNewsLink, pinNewsLink } from "@/lib/news/actions";
import { formatWhen, sentenceCase } from "@/lib/format";
import { SENTIMENT_COLORS } from "@/lib/palette";
import type { FeedCard } from "@/lib/news/read";
import { shouldRefresh, visibleCards } from "@/lib/news/view";

const TYPES = ["news", "press_release", "op_ed", "social"] as const;
const READ_KEY = "bill-desk-news-read";

function Mark({ domain }: { domain: string | null }) {
  const [off, setOff] = useState(false);
  const host = (domain || "").toLowerCase().replace(/^www\./, "");
  if (!host || off) return <span className="favicon-fallback" aria-hidden="true">{(host || "N").slice(0, 1).toUpperCase()}</span>;
  return <img className="favicon" alt="" src={`/favicons/${host}.svg`} onError={() => setOff(true)} />;
}

function AttachBill({ recordId, sourceName }: { recordId: string; sourceName: string }) {
  const save = useSave();
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [number, setNumber] = useState("");
  const [note, setNote] = useState("");
  return (
    <div className="news-actions" ref={box}>
      <button type="button" className="btn btn-sm" aria-expanded={open} onClick={() => setOpen((value) => !value)}>Attach</button>
      <Popover open={open} onClose={() => setOpen(false)} label="Attach to bill" boundary={box} className="attach-pop">
        <form onSubmit={(event) => {
          event.preventDefault();
          void save("Story", () => attachNewsToBill(recordId, number)).then((result) => {
            if (!result.ok) {
              setNote(result.error);
              return;
            }
            setNote(`Attached to ${number.replace(/\s+/g, "").toUpperCase()}`);
            setNumber("");
            setOpen(false);
          });
        }}>
          <input className="input" value={number} onChange={(event) => setNumber(event.target.value)} placeholder="AB104" aria-label={`Attach ${sourceName} to a bill`} />
          <button type="submit" className="btn btn-sm">Attach to bill</button>
        </form>
        {note ? <span className="faint">{note}</span> : null}
      </Popover>
      {!open && note ? <span className="faint">{note}</span> : null}
    </div>
  );
}

export function NewsFeed({ initial, billId, title = "Coverage" }: { initial: FeedCard[]; billId?: string; title?: string }) {
  const [items, setItems] = useState(initial);
  const [type, setType] = useState("");
  const [source, setSource] = useState("");
  const [query, setQuery] = useState("");
  const [sentiment, setSentiment] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [fresh, setFresh] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const save = useSave();

  async function reload(asked = false) {
    setLoading(true);
    try {
      if (asked) await fetch("/api/news/fill?asked=1", { method: "POST" }).catch(() => undefined);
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
    try {
      const saved = JSON.parse(window.localStorage.getItem(READ_KEY) || "[]");
      if (Array.isArray(saved)) setReadIds(saved.filter((item) => typeof item === "string"));
    } catch {
      setReadIds([]);
    }
  }, []);

  useEffect(() => {
    let timer = 0;
    function arm() {
      window.clearInterval(timer);
      if (!shouldRefresh(document.visibilityState)) return;
      timer = window.setInterval(() => {
        if (shouldRefresh(document.visibilityState)) void reload();
      }, 60000);
    }
    const landed = () => { void reload(); };
    window.addEventListener(NEWS_LANDED, landed);
    document.addEventListener("visibilitychange", arm);
    arm();
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(NEWS_LANDED, landed);
      document.removeEventListener("visibilitychange", arm);
    };
    // Reload on its own while this tab is visible.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [billId]);

  function markRead(id: string) {
    setReadIds((current) => {
      if (current.includes(id)) return current;
      const next = [...current, id];
      window.localStorage.setItem(READ_KEY, JSON.stringify(next));
      return next;
    });
  }

  const sentiments = useMemo(() => [...new Set(items.map((item) => item.sentiment).filter((item): item is string => Boolean(item)))], [items]);
  const sources = useMemo(() => [...new Set(items.map((item) => item.sourceName))].sort((a, b) => a.localeCompare(b)), [items]);
  const shown = useMemo(
    () => visibleCards(items, { type, source, query, sentiment, unreadOnly, readIds }),
    [items, type, source, query, sentiment, unreadOnly, readIds],
  );

  return (
    <div>
      <div className="row wrap news-head">
        <span className="live-dot" />
        <strong>{title}</strong>
        <span className="faint">{fresh ? `Updated ${formatWhen(fresh)}` : "Newest coverage first"}</span>
        <button type="button" className={loading ? "btn btn-ghost btn-sm motion-refresh is-busy" : "btn btn-ghost btn-sm motion-refresh"} onClick={() => void reload(true)} disabled={loading}><RefreshCw size={14} />{loading ? "Refreshing" : "Refresh"}</button>
      </div>
      <div className="news-tools">
        <input className="input" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search headlines" aria-label="Search headlines" />
        <select className="select" value={source} onChange={(event) => setSource(event.target.value)} aria-label="Source">
          <option value="">All sources</option>
          {sources.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
        <button type="button" className={`chip ${unreadOnly ? "on" : ""}`} onClick={() => setUnreadOnly((value) => !value)}>Unread</button>
      </div>
      <div className="row wrap news-head">
        <button type="button" className={`chip ${type === "" ? "on" : ""}`} onClick={() => setType("")}>All types</button>
        {TYPES.map((item) => <button key={item} type="button" className={`chip ${type === item ? "on" : ""}`} onClick={() => setType(item)}>{sentenceCase(item)}</button>)}
        {sentiments.map((item) => (
          <button key={item} type="button" className={`chip ${sentiment === item ? "on" : ""}`} onClick={() => setSentiment(sentiment === item ? "" : item)}>{sentenceCase(item)}</button>
        ))}
      </div>
      {shown.length === 0 ? (
        items.length === 0
          ? <EmptyState icon={Newspaper} title={billId ? "No coverage yet" : "Collecting stories"}>{billId ? "Stories that mention this bill show here by themselves." : "The first stories take a minute or two to arrive. After that the desk checks through the day."}</EmptyState>
          : <EmptyState icon={Newspaper} title="Nothing matches">Try another word, type or source.</EmptyState>
      ) : (
        <ul className="list">
          {shown.map((item) => {
            const possible = Boolean(billId) && item.match === "keyword";
            const label = item.title || item.excerpt || item.sourceName;
            return (
              <li key={item.id} className={`news-card${readIds.includes(item.id) ? " is-read" : ""}`}>
                <div className="news-byline">
                  <div className="news-source">
                    <Mark domain={item.domain} />
                    <span className="main-text">
                      <strong>{item.sourceName}</strong>
                      <small>{sentenceCase(item.sourceType)}{item.author ? ` · ${item.author}` : ""} · {formatWhen(item.publishedAt)}</small>
                    </span>
                  </div>
                  {item.sentiment || possible ? (
                    <div className="news-pills">
                      {item.sentiment ? <span className="pill" data-single-line style={{ ["--c" as string]: SENTIMENT_COLORS[item.sentiment] || "#94a3b8" }}>{item.sentiment}</span> : null}
                      {possible ? <span className="pill" data-single-line>Possible match</span> : null}
                    </div>
                  ) : null}
                </div>
                {item.url ? (
                  <a className="news-title" href={item.url} target="_blank" rel="noreferrer" onClick={() => markRead(item.id)}>{label} <ExternalLink size={13} /></a>
                ) : (
                  <strong className="news-title">{label}</strong>
                )}
                {item.title && (item.summary || item.excerpt) ? <p className="news-summary">{item.summary || item.excerpt}</p> : null}
                {!item.title && item.summary ? <p className="news-summary">{item.summary}</p> : null}
                {item.alsoIn.length > 0 ? <p className="also-in">Also in {item.alsoIn.join(", ")}</p> : null}
                {possible && billId ? (
                  <div className="news-actions">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => {
                      void save("Match", () => dismissNewsLink(item.recordId, billId)).then((result) => {
                        if (result.ok) setItems((current) => current.filter((row) => row.id !== item.id));
                      });
                    }}>Not this bill</button>
                    <button type="button" className="btn btn-sm" onClick={() => {
                      void save("Match", () => pinNewsLink(item.recordId, billId)).then((result) => {
                        if (result.ok) setItems((current) => current.map((row) => row.id === item.id ? { ...row, match: "pinned" } : row));
                      });
                    }}>Pin</button>
                  </div>
                ) : null}
                {!billId && item.kind === "news" ? <AttachBill recordId={item.recordId} sourceName={item.sourceName} /> : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
