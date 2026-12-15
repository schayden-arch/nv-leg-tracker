"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { removeAnnotation, saveAnnotationNote, saveHighlight } from "@/lib/annotation-actions";
import { referenceLabel } from "@/lib/bill-text/anchor";
import { wordDiff } from "@/lib/bill-text/diff";
import { sectionHeading } from "@/lib/bill-text/text";

export type ReaderLine = { page: number; line: number | null; text: string };

export type ReaderVersion = {
  id: string;
  label: string;
  kind: string;
  sourceUrl: string;
  fetchedAt: string;
  sourceModified: string | null;
  pageCount: number | null;
  body: string;
  lines: ReaderLine[];
};

export type ReaderMark = {
  id: string;
  versionId: string | null;
  color: string | null;
  pageStart: number | null;
  lineStart: number | null;
  pageEnd: number | null;
  lineEnd: number | null;
  charStart: number | null;
  charEnd: number | null;
  quote: string;
  sectionLabel: string | null;
  note: string | null;
  status: string;
  newQuote: string | null;
};

const COLORS = [
  { id: "yellow", label: "Yellow" },
  { id: "green", label: "Green" },
  { id: "blue", label: "Blue" },
  { id: "pink", label: "Pink" },
] as const;

type Placed = ReaderLine & { start: number };

function place(lines: readonly ReaderLine[]): Placed[] {
  let cursor = 0;
  return lines.map((line) => {
    const start = cursor;
    cursor += line.text.length + 1;
    return { ...line, start };
  });
}

function lineId(line: Placed, index: number): string {
  return line.line == null ? `p${line.page}-x${index}` : `p${line.page}-l${line.line}`;
}

function versionDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Los_Angeles" }).format(date);
}

export function BillReader({
  billId,
  versions,
  annotations,
  query = "",
  embedded = false,
}: {
  billId: string;
  versions: ReaderVersion[];
  annotations: ReaderMark[];
  query?: string;
  embedded?: boolean;
}) {
  const router = useRouter();
  const [versionId, setVersionId] = useState(versions[0]?.id ?? "");
  const [find, setFind] = useState(query);
  const [hit, setHit] = useState(0);
  const [range, setRange] = useState<{ start: number; end: number } | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [compare, setCompare] = useState(false);
  const [otherId, setOtherId] = useState(versions[1]?.id ?? versions[0]?.id ?? "");
  const [editId, setEditId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");

  const version = versions.find((item) => item.id === versionId) ?? versions[0];
  const other = versions.find((item) => item.id === otherId) ?? versions[1] ?? null;
  const lines = useMemo(() => place(version?.lines ?? []), [version]);
  const sections = lines.flatMap((line, index) => {
    const heading = sectionHeading(line.text);
    return heading ? [{ label: heading, id: lineId(line, index) }] : [];
  });
  const finds = useMemo(() => {
    const needle = find.trim().toLowerCase();
    if (needle.length < 2) return [] as Array<{ lineIndex: number; start: number; end: number }>;
    const hits: Array<{ lineIndex: number; start: number; end: number }> = [];
    lines.forEach((line, lineIndex) => {
      const hay = line.text.toLowerCase();
      let from = 0;
      while (from < hay.length) {
        const at = hay.indexOf(needle, from);
        if (at < 0) break;
        hits.push({ lineIndex, start: at, end: at + needle.length });
        from = at + needle.length;
      }
    });
    return hits;
  }, [find, lines]);
  const currentHit = finds.length ? hit % finds.length : 0;
  const marks = annotations.filter((mark) => mark.versionId === version?.id && mark.status !== "orphaned");

  useEffect(() => {
    const hash = window.location.hash.replace(/^#/, "");
    if (!hash) return;
    document.getElementById(hash)?.scrollIntoView({ block: "center" });
  }, [versionId]);

  useEffect(() => {
    const node = document.querySelector("[data-find-current='true']");
    node?.scrollIntoView({ block: "center" });
  }, [currentHit, find, versionId]);

  if (!version) return <p className="muted">No text is stored for this bill.</p>;

  function readSelection() {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) return;
    const start = offsetFrom(selection.anchorNode, selection.anchorOffset);
    const end = offsetFrom(selection.focusNode, selection.focusOffset);
    if (start == null || end == null || start === end) return;
    setRange({ start: Math.min(start, end), end: Math.max(start, end) });
    setError("");
  }

  async function paint(color: string | null) {
    if (!range) {
      setError("Select text, or tap a line number, before highlighting.");
      return;
    }
    setBusy(true);
    const result = await saveHighlight({
      billId,
      versionId: version.id,
      color,
      charStart: range.start,
      charEnd: range.end,
      note: note.trim() || null,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setRange(null);
    setNote("");
    window.getSelection()?.removeAllRanges();
    router.refresh();
  }

  const diff = compare && other && other.id !== version.id ? wordDiff(other.body, version.body) : null;

  return (
    <div className="bill-reader" id="bill-reader">
      <div className="bill-reader-tools">
        <label className="bill-find">
          Find
          <input className="input" value={find} onChange={(event) => { setFind(event.target.value); setHit(0); }} aria-label="Find in this bill" />
        </label>
        <span className="muted" data-single-line="true">{finds.length ? `${currentHit + 1} of ${finds.length}` : "0 of 0"}</span>
        <button type="button" className="btn" onClick={() => setHit((value) => (finds.length ? (value - 1 + finds.length) % finds.length : 0))}>Previous</button>
        <button type="button" className="btn" onClick={() => setHit((value) => (finds.length ? (value + 1) % finds.length : 0))}>Next</button>
        <label>
          Version
          <select className="select" value={version.id} aria-label="Bill version" onChange={(event) => setVersionId(event.target.value)}>
            {versions.map((item) => (
              <option key={item.id} value={item.id}>{item.label} · {versionDate(item.sourceModified || item.fetchedAt)}</option>
            ))}
          </select>
        </label>
        {versions.length > 1 ? <button type="button" className={compare ? "btn on" : "btn"} onClick={() => setCompare((value) => !value)}>Compare</button> : null}
        {compare ? (
          <label>
            Against
            <select className="select" value={other?.id ?? ""} aria-label="Compare against" onChange={(event) => setOtherId(event.target.value)}>
              {versions.filter((item) => item.id !== version.id).map((item) => (
                <option key={item.id} value={item.id}>{item.label}</option>
              ))}
            </select>
          </label>
        ) : null}
        {embedded ? null : <a className="btn" href={version.sourceUrl} target="_blank" rel="noreferrer">Open original</a>}
      </div>
      <div className="bill-mark-tools" data-bill-toolbar="true">
        {COLORS.map((color) => (
          <button key={color.id} type="button" className={`btn mark-${color.id}`} disabled={busy} onClick={() => void paint(color.id)}>{color.label}</button>
        ))}
        <button type="button" className="btn" disabled={busy} onClick={() => void paint(null)}>Note</button>
        <input className="input" value={note} onChange={(event) => setNote(event.target.value)} aria-label="Note for this highlight" placeholder="Note for the selection" />
      </div>
      {range ? <p className="muted">Selection ready. Pick a color or save a note.</p> : null}
      {error ? <p className="callout">{error}</p> : null}
      {sections.length ? (
        <nav className="bill-outline" aria-label="Sections">
          {sections.map((section) => (
            <a key={section.id} href={`#${section.id}`}>{section.label}</a>
          ))}
        </nav>
      ) : null}
      {diff ? (
        <div className="bill-diff" aria-label="Version compare">
          {diff.map((token, index) => (
            token.op === "same"
              ? <span key={index}>{token.text}</span>
              : <span key={index} className={token.op === "add" ? "bill-diff-add" : "bill-diff-del"}>{token.op === "del" ? `[${token.text}]` : token.text}</span>
          ))}
        </div>
      ) : (
        <div className="bill-lines" onMouseUp={readSelection} onTouchEnd={readSelection}>
          {lines.length ? lines.map((line, index) => (
            <div className="bill-line" key={`${line.start}-${index}`} id={lineId(line, index)}>
              {line.line == null ? <span className="bill-ln" /> : (
                <button type="button" className="bill-ln" aria-label={`Note on page ${line.page} line ${line.line}`} onClick={() => setRange({ start: line.start, end: line.start + line.text.length })}>{line.line}</button>
              )}
              <div className="bill-lt-wrap">
                <span className="bill-lt" data-start={line.start}>
                  {pieces(line.text, line.start, marks, finds, index, currentHit).map((piece, pieceIndex) => (
                    <span
                      key={pieceIndex}
                      className={[piece.color ? `mark-${piece.color}` : "", piece.find ? "bill-find-hit" : "", piece.current ? "bill-find-current" : ""].filter(Boolean).join(" ") || undefined}
                      data-find-current={piece.current ? "true" : undefined}
                    >
                      {piece.text}
                    </span>
                  ))}
                </span>
                {marks.filter((mark) => mark.note && mark.pageStart === line.page && mark.lineStart === line.line).map((mark) => (
                  <p className="bill-line-note" key={mark.id}>{mark.note}</p>
                ))}
              </div>
            </div>
          )) : version.body ? <pre className="bill-text-body">{version.body}</pre> : <p className="muted">No lines were parsed from this PDF.</p>}
        </div>
      )}
      <section className="bill-notes" id="bill-annotations" aria-label="Notes">
        <h3>Notes</h3>
        {annotations.length ? (
          <ul className="bill-note-list">
            {annotations.map((mark) => {
              const ref = referenceLabel({
                sectionLabel: mark.sectionLabel,
                pageStart: mark.pageStart,
                lineStart: mark.lineStart,
                pageEnd: mark.pageEnd,
                lineEnd: mark.lineEnd,
              });
              const target = mark.pageStart && mark.lineStart ? `#p${mark.pageStart}-l${mark.lineStart}` : "#bill-reader";
              return (
                <li key={mark.id} className={mark.color ? `mark-${mark.color}` : undefined}>
                  <a href={target}>{ref || "Passage"}</a>
                  <span className="muted">{mark.status === "orphaned" ? "Not found" : mark.status === "changed" ? "Changed" : mark.color || "Note"}</span>
                  <q>{mark.quote.replace(/\s+/g, " ").trim()}</q>
                  {mark.newQuote ? <p>Now: {mark.newQuote.replace(/\s+/g, " ").trim()}</p> : null}
                  {mark.note ? <p>{mark.note}</p> : null}
                  {editId === mark.id ? (
                    <form
                      className="bill-note-edit"
                      onSubmit={(event) => {
                        event.preventDefault();
                        setBusy(true);
                        void saveAnnotationNote(mark.id, billId, editText).then((result) => {
                          setBusy(false);
                          if (!result.ok) setError(result.error);
                          else {
                            setEditId(null);
                            router.refresh();
                          }
                        });
                      }}
                    >
                      <input className="input" value={editText} onChange={(event) => setEditText(event.target.value)} aria-label="Edit note" />
                      <button className="btn" type="submit" disabled={busy}>Save note</button>
                    </form>
                  ) : (
                    <button type="button" className="btn" onClick={() => { setEditId(mark.id); setEditText(mark.note || ""); }}>Edit</button>
                  )}
                  <button
                    type="button"
                    className="btn"
                    disabled={busy}
                    onClick={() => {
                      setBusy(true);
                      void removeAnnotation(mark.id, billId).then((result) => {
                        setBusy(false);
                        if (!result.ok) setError(result.error);
                        else router.refresh();
                      });
                    }}
                  >
                    Delete
                  </button>
                </li>
              );
            })}
          </ul>
        ) : <p className="muted">No highlights or line notes yet.</p>}
      </section>
    </div>
  );
}

function offsetFrom(node: Node | null, offset: number): number | null {
  const element = node instanceof Element ? node : node?.parentElement;
  const host = element?.closest<HTMLElement>("[data-start]");
  if (!host) return null;
  const base = Number(host.dataset.start);
  if (!Number.isFinite(base)) return null;
  if (node instanceof Element && node.hasAttribute("data-start")) return base + offset;
  const range = document.createRange();
  range.selectNodeContents(host);
  range.setEnd(node ?? host, offset);
  return base + range.toString().length;
}

function pieces(
  text: string,
  base: number,
  marks: ReaderMark[],
  finds: Array<{ lineIndex: number; start: number; end: number }>,
  lineIndex: number,
  current: number,
) {
  const local = finds.filter((item) => item.lineIndex === lineIndex);
  const currentFind = finds[current];
  const cuts = new Set<number>([0, text.length]);
  for (const mark of marks) {
    if (mark.charStart == null || mark.charEnd == null || !mark.color) continue;
    const start = Math.max(0, mark.charStart - base);
    const end = Math.min(text.length, mark.charEnd - base);
    if (start < end) {
      cuts.add(start);
      cuts.add(end);
    }
  }
  for (const item of local) {
    cuts.add(item.start);
    cuts.add(item.end);
  }
  const points = [...cuts].sort((left, right) => left - right);
  const out: Array<{ text: string; color?: string; find: boolean; current: boolean }> = [];
  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index];
    const end = points[index + 1];
    if (start === end) continue;
    const color = marks.find((mark) => mark.color && mark.charStart != null && mark.charEnd != null && base + start >= mark.charStart && base + end <= mark.charEnd)?.color;
    const found = local.some((item) => start >= item.start && end <= item.end);
    const active = Boolean(currentFind && currentFind.lineIndex === lineIndex && start >= currentFind.start && end <= currentFind.end);
    out.push({ text: text.slice(start, end), color: color || undefined, find: found, current: active });
  }
  return out.length ? out : [{ text, find: false, current: false }];
}
