"use client";

import { stampLabel } from "@/lib/note-stamps";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Copy, Eraser, MessageSquarePlus, Pencil, Quote, Search, Trash2 } from "lucide-react";
import { useSave, useToast } from "@/components/toaster";
import { removeAnnotation, saveAnnotationColor, saveAnnotationNote, saveHighlight } from "@/lib/annotation-actions";
import { referenceLabel } from "@/lib/bill-text/anchor";
import { wordDiff } from "@/lib/bill-text/diff";
import { sectionHeading } from "@/lib/bill-text/text";
import { versionPostedLabel } from "@/lib/format";
import { onBeforeMove } from "@/lib/pending-saves";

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
  createdAt?: string | null;
};

const COLORS = [
  { id: "yellow", label: "Yellow" },
  { id: "green", label: "Green" },
  { id: "blue", label: "Blue" },
  { id: "pink", label: "Pink" },
] as const;

type Placed = ReaderLine & { start: number };
type Span = { start: number; end: number };
type Spot = { x: number; y: number };
type Menu = Spot & { kind: "bubble" | "menu"; markId: string | null; top?: number };
type Draft = { markId: string | null; span: Span; text: string };

/** Wide enough for comments beside the text, the way a document shows them. */
const MARGIN_FROM = 820;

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

function lineAt(lines: Placed[], at: number): number {
  let found = 0;
  for (let index = 0; index < lines.length && lines[index].start <= at; index += 1) found = index;
  return found;
}

function textOf(lines: Placed[], span: Span): string {
  return lines.filter((line) => line.start < span.end && line.start + line.text.length > span.start)
    .map((line) => line.text.slice(Math.max(0, span.start - line.start), Math.max(0, span.end - line.start)))
    .join(" ").replace(/\s+/g, " ").trim();
}

/** The part of the bill the browser selection covers, wherever it starts and ends on the page. */
function selectedSpan(box: HTMLElement | null): { span: Span; rect: DOMRect } | null {
  const selection = window.getSelection();
  if (!box || !selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  if (!range.intersectsNode(box)) return null;
  let start: number | null = null;
  let end = 0;
  for (const host of box.querySelectorAll<HTMLElement>("[data-start]")) {
    if (!range.intersectsNode(host)) continue;
    const base = Number(host.dataset.start);
    const inside = document.createRange();
    inside.selectNodeContents(host);
    if (host.contains(range.startContainer)) inside.setStart(range.startContainer, range.startOffset);
    if (host.contains(range.endContainer)) inside.setEnd(range.endContainer, range.endOffset);
    const picked = inside.toString().length;
    if (!picked) continue;
    if (start == null) {
      const before = document.createRange();
      before.selectNodeContents(host);
      before.setEnd(inside.startContainer, inside.startOffset);
      start = base + before.toString().length;
      end = start + picked;
    } else end = base + picked;
  }
  return start == null || end <= start ? null : { span: { start, end }, rect: range.getBoundingClientRect() };
}

export function BillReader({
  billId,
  versions,
  annotations,
  query = "",
  embedded = false,
  name = "",
}: {
  billId: string;
  versions: ReaderVersion[];
  annotations: ReaderMark[];
  query?: string;
  embedded?: boolean;
  name?: string;
}) {
  const router = useRouter();
  const save = useSave();
  const toast = useToast();
  const [versionId, setVersionId] = useState(versions[0]?.id ?? "");
  const [find, setFind] = useState(query);
  const [hit, setHit] = useState(0);
  const [compare, setCompare] = useState(false);
  const [otherId, setOtherId] = useState(versions[1]?.id ?? versions[0]?.id ?? "");
  const [span, setSpan] = useState<Span | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [wide, setWide] = useState(false);
  // What was just done shows at once. The server's copy replaces it when the page refreshes.
  const [added, setAdded] = useState<ReaderMark[]>([]);
  const [changed, setChanged] = useState<Record<string, Partial<ReaderMark> | null>>({});
  const page = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const margin = useRef<HTMLElement>(null);

  const version = versions.find((item) => item.id === versionId) ?? versions[0];
  const other = versions.find((item) => item.id === otherId) ?? versions[1] ?? null;
  const lines = useMemo(() => place(version?.lines ?? []), [version]);
  const sections = lines.flatMap((line, index) => {
    const heading = sectionHeading(line.text);
    return heading ? [{ label: heading, id: lineId(line, index) }] : [];
  });
  const all = useMemo(() => {
    const known = new Set(annotations.map((mark) => mark.id));
    return [...annotations, ...added.filter((mark) => !known.has(mark.id))]
      .filter((mark) => changed[mark.id] !== null)
      .map((mark) => ({ ...mark, ...changed[mark.id] }));
  }, [annotations, added, changed]);
  useEffect(() => { setChanged({}); }, [annotations]);
  const marks = all.filter((mark) => mark.versionId === version?.id && mark.status !== "orphaned" && mark.charStart != null && mark.charEnd != null);
  const lost = all.filter((mark) => !marks.includes(mark));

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

  useEffect(() => {
    const hash = window.location.hash.replace(/^#/, "");
    if (!hash) return;
    document.getElementById(hash)?.scrollIntoView({ block: "center" });
  }, [versionId]);

  useEffect(() => {
    document.querySelector("[data-find-current='true']")?.scrollIntoView({ block: "center" });
  }, [currentHit, find, versionId]);

  useEffect(() => {
    const node = page.current;
    if (!node) return;
    const watch = new ResizeObserver(() => setWide(node.clientWidth >= MARGIN_FROM));
    watch.observe(node);
    return () => watch.disconnect();
  }, [version]);

  const where = useCallback((target: Span) => {
    const first = lines[lineAt(lines, target.start)];
    const last = lines[lineAt(lines, Math.max(target.start, target.end - 1))];
    let sectionLabel: string | null = null;
    for (const line of lines) {
      if (line.start > target.start) break;
      sectionLabel = sectionHeading(line.text) || sectionLabel;
    }
    return { sectionLabel, pageStart: first?.page ?? null, lineStart: first?.line ?? null, pageEnd: last?.page ?? null, lineEnd: last?.line ?? null };
  }, [lines]);

  function clearSelection() {
    window.getSelection()?.removeAllRanges();
    setSpan(null);
    setMenu(null);
  }

  async function add(target: Span, color: string | null, note: string | null): Promise<boolean> {
    const temp = `new-${Date.now()}`;
    const mark: ReaderMark = { id: temp, versionId: version.id, color, ...where(target), charStart: target.start, charEnd: target.end, quote: textOf(lines, target), note, status: "anchored", newQuote: null, createdAt: new Date().toISOString() };
    setAdded((list) => [...list, mark]);
    const result = await save(note ? "Comment" : "Highlight", () => saveHighlight({ billId, versionId: version.id, color, charStart: target.start, charEnd: target.end, note }));
    setAdded((list) => (result.ok ? list.map((item) => (item.id === temp ? { ...item, id: result.id } : item)) : list.filter((item) => item.id !== temp)));
    if (result.ok) router.refresh();
    return result.ok;
  }

  async function patch(id: string, next: Partial<ReaderMark>, work: () => ReturnType<typeof removeAnnotation>, label: string): Promise<boolean> {
    setChanged((map) => ({ ...map, [id]: { ...map[id], ...next } }));
    const result = await save(label, work);
    if (!result.ok) setChanged((map) => { const { [id]: _gone, ...rest } = map; return rest; });
    else router.refresh();
    return result.ok;
  }

  async function remove(mark: ReaderMark) {
    clearSelection();
    setActive(null);
    if (draft?.markId === mark.id) setDraft(null);
    setChanged((map) => ({ ...map, [mark.id]: null }));
    const undo = mark.charStart != null && mark.charEnd != null ? () => { void add({ start: mark.charStart!, end: mark.charEnd! }, mark.color, mark.note); } : undefined;
    const result = await removeAnnotation(mark.id, billId);
    if (!result.ok) {
      setChanged((map) => { const { [mark.id]: _gone, ...rest } = map; return rest; });
      toast({ tone: "failure", text: result.error || "Could not remove it" });
      return;
    }
    setAdded((list) => list.filter((item) => item.id !== mark.id));
    toast({ tone: "success", text: mark.note ? "Comment removed" : "Highlight removed", undo });
    router.refresh();
  }

  function paint(color: string) {
    const mark = menu?.markId ? marks.find((item) => item.id === menu.markId) : null;
    if (mark) {
      setMenu(null);
      void patch(mark.id, { color }, () => saveAnnotationColor(mark.id, billId, color), "Highlight");
      return;
    }
    if (!span) return;
    const target = span;
    clearSelection();
    void add(target, color, null);
  }

  function comment() {
    const mark = menu?.markId ? marks.find((item) => item.id === menu.markId) : null;
    setMenu(null);
    if (mark) {
      setActive(mark.id);
      setDraft({ markId: mark.id, span: { start: mark.charStart!, end: mark.charEnd! }, text: mark.note || "" });
      return;
    }
    if (!span) return;
    setActive(null);
    setDraft({ markId: null, span, text: "" });
    window.getSelection()?.removeAllRanges();
  }

  const writeDraft = useRef<() => Promise<boolean>>(async () => true);
  writeDraft.current = async () => {
    const now = draft;
    if (!now) return true;
    const words = now.text.trim();
    const mark = now.markId ? marks.find((item) => item.id === now.markId) : null;
    if (!words || words === mark?.note) { setDraft(null); setSpan(null); return true; }
    setDraft(null);
    setSpan(null);
    const ok = mark
      ? await patch(mark.id, { note: words }, () => saveAnnotationNote(mark.id, billId, words), "Comment")
      : await add(now.span, "yellow", words);
    if (!ok) setDraft(now);
    return ok;
  };
  useEffect(() => {
    const off = onBeforeMove(() => writeDraft.current());
    return () => { off(); void writeDraft.current(); };
  }, []);

  async function copy(withPlace: boolean) {
    const mark = menu?.markId ? marks.find((item) => item.id === menu.markId) : null;
    const target = mark ? { start: mark.charStart!, end: mark.charEnd! } : span;
    setMenu(null);
    if (!target) return;
    const words = textOf(lines, target);
    const label = [name, referenceLabel(where(target))].filter(Boolean).join(", ");
    try {
      await navigator.clipboard.writeText(withPlace ? `“${words}” (${label})` : words);
      toast({ tone: "success", text: "Copied" });
    } catch {
      toast({ tone: "failure", text: "The browser did not allow copying" });
    }
  }

  // Selecting text brings up the small bar. It waits for the mouse or finger to let go.
  function onSelect() {
    window.setTimeout(() => {
      const picked = selectedSpan(text.current);
      if (!picked) { setMenu((now) => (now?.kind === "bubble" ? null : now)); setSpan((now) => (draft ? now : null)); return; }
      setSpan(picked.span);
      setMenu({ kind: "bubble", markId: null, x: picked.rect.left + picked.rect.width / 2, y: picked.rect.top });
    }, 0);
  }

  function pickLine(line: Placed, spot: Spot, kind: Menu["kind"]) {
    if (!line.text) return;
    const host = text.current?.querySelector(`[data-start="${line.start}"]`);
    if (host) window.getSelection()?.selectAllChildren(host);
    setSpan({ start: line.start, end: line.start + line.text.length });
    setMenu({ ...spot, kind, markId: null, top: window.scrollY });
  }

  function onRightClick(event: ReactMouseEvent) {
    const target = event.target as HTMLElement;
    const row = target.closest<HTMLElement>(".bill-line");
    if (!row || target.closest(".comment-card")) return;
    event.preventDefault();
    const spot = { x: event.clientX, y: event.clientY };
    const picked = selectedSpan(text.current);
    const markId = target.closest<HTMLElement>("[data-mark]")?.dataset.mark || null;
    // A click on a highlight is about that highlight, unless more than one word is selected there.
    if (picked && !(markId && textOf(lines, picked.span).split(" ").length < 2)) {
      setSpan(picked.span);
      setMenu({ ...spot, kind: "menu", markId: null, top: window.scrollY });
      return;
    }
    if (markId) {
      window.getSelection()?.removeAllRanges();
      setSpan(null);
      setActive(markId);
      setMenu({ ...spot, kind: "menu", markId, top: window.scrollY });
      return;
    }
    const start = Number(row.querySelector<HTMLElement>("[data-start]")?.dataset.start);
    const line = lines.find((item) => item.start === start);
    if (line) pickLine(line, spot, "menu");
  }

  const openComment = useRef(comment);
  openComment.current = comment;
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMenu(null);
      if ((event.metaKey || event.ctrlKey) && event.altKey && event.code === "KeyM") { event.preventDefault(); openComment.current(); }
    }
    const close = (event: Event) => {
      if (!(event.target instanceof Element && event.target.closest(".reader-menu"))) setMenu((now) => (now?.kind === "menu" ? null : now));
    };
    // The bar stays with the words as the page moves. The menu closes.
    const move = () => setMenu((now) => {
      if (!now) return null;
      if (now.kind === "menu") return Math.abs(window.scrollY - (now.top ?? 0)) > 40 ? null : now;
      const picked = selectedSpan(text.current);
      return picked ? { ...now, x: picked.rect.left + picked.rect.width / 2, y: picked.rect.top } : null;
    });
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", close);
    window.addEventListener("scroll", move, { passive: true });
    window.addEventListener("resize", move);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", close);
      window.removeEventListener("scroll", move);
      window.removeEventListener("resize", move);
    };
  }, []);

  const cards: Array<{ key: string; at: number; mark: ReaderMark | null }> = marks.filter((mark) => mark.note || draft?.markId === mark.id).map((mark) => ({ key: mark.id, at: mark.charStart!, mark }));
  if (draft && !draft.markId) cards.push({ key: "draft", at: draft.span.start, mark: null });
  cards.sort((a, b) => a.at - b.at);
  const beside = wide && cards.length > 0 && !compare;

  // Each comment sits level with its line, and slides down when the one above needs the room.
  const cardKeys = cards.map((card) => card.key).join(" ");
  useLayoutEffect(() => {
    const box = margin.current;
    const body = text.current;
    if (!beside || !box || !body) return;
    const layout = () => {
      let floor = 0;
      for (const card of box.querySelectorAll<HTMLElement>("[data-line]")) {
        const row = body.children[Number(card.dataset.line)] as HTMLElement | undefined;
        const top = Math.max(floor, row ? row.offsetTop - body.offsetTop : 0);
        card.style.setProperty("--top", `${top}px`);
        floor = top + card.offsetHeight + 10;
      }
      box.style.minHeight = `${floor}px`;
    };
    layout();
    const watch = new ResizeObserver(layout);
    watch.observe(body);
    for (const card of box.children) watch.observe(card);
    return () => watch.disconnect();
  }, [beside, cardKeys, lines]);

  if (!version) return <p className="muted">No text is stored for this bill.</p>;

  function goTo(mark: ReaderMark) {
    setActive(mark.id);
    text.current?.querySelector(`[data-mark="${mark.id}"]`)?.scrollIntoView({ block: "center" });
  }

  const card = (item: (typeof cards)[number]) => {
    const { mark } = item;
    const writing = draft && (mark ? draft.markId === mark.id : !draft.markId) ? draft : null;
    const target = mark ? { start: mark.charStart!, end: mark.charEnd! } : draft!.span;
    return (
      <article key={item.key} className="comment-card" data-line={lineAt(lines, item.at)} data-active={writing || active === mark?.id ? "" : undefined} data-color={mark?.color || (mark ? undefined : "yellow")} onClick={() => { if (mark && !writing) goTo(mark); }}>
        <header><span>{referenceLabel(where(target))}</span>{mark?.createdAt && !writing ? <time dateTime={mark.createdAt} suppressHydrationWarning>{stampLabel(mark.createdAt)}</time> : null}</header>
        {writing ? (
          <CommentBox value={writing.text} onChange={(value) => setDraft({ ...writing, text: value })} onSave={() => void writeDraft.current()} onCancel={() => { setDraft(null); setSpan(null); }} />
        ) : mark ? (
          <>
            <p>{mark.note}</p>
            {mark.status === "changed" ? <small>The bill changed here{mark.newQuote ? `. Now: ${mark.newQuote.replace(/\s+/g, " ").trim()}` : ""}</small> : null}
            <footer>
              <button type="button" className="btn btn-ghost btn-sm" onClick={(event) => { event.stopPropagation(); setActive(mark.id); setDraft({ markId: mark.id, span: target, text: mark.note || "" }); }}>Edit</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={(event) => { event.stopPropagation(); void remove(mark); }}>Delete</button>
            </footer>
          </>
        ) : null}
      </article>
    );
  };

  const diff = compare && other && other.id !== version.id ? wordDiff(other.body, version.body) : null;
  const pending = draft && !draft.markId ? draft.span : null;
  const onMark = menu?.markId ? marks.find((item) => item.id === menu.markId) : null;

  return (
    <div className="bill-reader" id="bill-reader">
      <div className="bill-reader-tools">
        <label className="bill-find">
          <span className="sr-only">Find</span>
          <input className="input" value={find} onChange={(event) => { setFind(event.target.value); setHit(0); }} placeholder="Find in this bill" aria-label="Find in this bill" />
        </label>
        {find.trim().length > 1 ? (
          <>
            <span className="muted" data-single-line="true">{finds.length ? `${currentHit + 1} of ${finds.length}` : "No match"}</span>
            <button type="button" className="btn btn-sm" disabled={!finds.length} onClick={() => setHit((value) => (value - 1 + finds.length) % finds.length)}>Previous</button>
            <button type="button" className="btn btn-sm" disabled={!finds.length} onClick={() => setHit((value) => (value + 1) % finds.length)}>Next</button>
          </>
        ) : null}
        <select className="select" value={version.id} aria-label="Bill version" onChange={(event) => setVersionId(event.target.value)}>
          {versions.map((item) => (
            <option key={item.id} value={item.id}>{versionPostedLabel(item.label, item.sourceModified, item.fetchedAt)}</option>
          ))}
        </select>
        {versions.length > 1 ? <button type="button" className={compare ? "chip on" : "chip"} aria-pressed={compare} onClick={() => setCompare((value) => !value)}>Compare versions</button> : null}
        {compare ? (
          <select className="select" value={other?.id ?? ""} aria-label="Compare against" onChange={(event) => setOtherId(event.target.value)}>
            {versions.filter((item) => item.id !== version.id).map((item) => (
              <option key={item.id} value={item.id}>Against {item.label}</option>
            ))}
          </select>
        ) : null}
        {embedded ? null : <a className="btn btn-sm" href={version.sourceUrl} target="_blank" rel="noreferrer">Open original</a>}
      </div>
      {lines.length && !diff ? <p className="faint reader-hint"><span className="for-mouse">Select any text, or right click a line, to highlight it or add a comment.</span><span className="for-touch">Hold and select text, or tap a line number, to highlight it or add a comment.</span></p> : null}
      {sections.length > 1 && !diff ? (
        <nav className="bill-outline" aria-label="Sections">
          {sections.map((section) => (
            <a key={section.id} className="chip" href={`#${section.id}`}>{section.label}</a>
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
        <div className="reader-page" ref={page} data-wide={wide || undefined}>
          <div className="bill-lines" ref={text} onMouseUp={(event) => { if (event.button === 0) onSelect(); }} onTouchEnd={onSelect} onKeyUp={(event) => { if (event.shiftKey) onSelect(); }} onContextMenu={onRightClick}>
            {lines.length ? lines.map((line, index) => (
              <div className="bill-line" key={`${line.start}-${index}`} id={lineId(line, index)}>
                {line.line == null ? <span className="bill-ln" /> : (
                  <button type="button" className="bill-ln" aria-label={`Select page ${line.page} line ${line.line}`} onMouseUp={(event) => event.stopPropagation()} onClick={(event) => { const box = event.currentTarget.nextElementSibling!.getBoundingClientRect(); pickLine(line, { x: box.left + Math.min(box.width, 420) / 2, y: box.top }, "bubble"); }}>{line.line}</button>
                )}
                <div className="bill-lt-wrap">
                  <span className="bill-lt" data-start={line.start}>
                    {pieces(line.text, line.start, marks, finds, index, currentHit, pending).map((piece, pieceIndex) => (
                      <span
                        key={pieceIndex}
                        className={[piece.mark ? `mark-${piece.mark.color || "note"}` : "", piece.mark?.note ? "has-note" : "", piece.mark && piece.mark.id === active ? "is-active" : "", piece.pending ? "mark-pending" : "", piece.find ? "bill-find-hit" : "", piece.current ? "bill-find-current" : ""].filter(Boolean).join(" ") || undefined}
                        data-mark={piece.mark?.id}
                        data-find-current={piece.current ? "true" : undefined}
                        onClick={piece.mark ? (event) => {
                          setActive(piece.mark!.id);
                          // No right button on a phone, so a tap on a highlight opens the same menu.
                          if (window.matchMedia("(hover: none)").matches && window.getSelection()?.isCollapsed) setMenu({ kind: "menu", markId: piece.mark!.id, x: event.clientX, y: event.clientY + 14, top: window.scrollY });
                        } : undefined}
                      >
                        {piece.text}
                      </span>
                    ))}
                  </span>
                  {beside ? null : cards.filter((item) => lineAt(lines, item.at) === index).map(card)}
                </div>
              </div>
            )) : version.body ? <pre className="bill-text-body">{version.body}</pre> : <p className="muted">The words in this PDF are still being read. The PDF view has the full bill.</p>}
          </div>
          {beside ? <aside className="reader-margin" ref={margin} aria-label="Comments">{cards.map(card)}</aside> : null}
        </div>
      )}
      {lost.length ? (
        <section className="bill-notes" id="bill-annotations" aria-label="Notes from other versions">
          <h3>From other versions</h3>
          <ul className="bill-note-list">
            {lost.map((mark) => (
              <li key={mark.id} className={mark.color ? `mark-${mark.color}` : undefined}>
                <strong>{referenceLabel(mark) || "Passage"}</strong>
                <span className="muted">{mark.status === "orphaned" ? "These words are no longer in the bill" : "Marked in another version"}</span>
                <q>{mark.quote.replace(/\s+/g, " ").trim()}</q>
                {mark.note ? <p>{mark.note}</p> : null}
                <button type="button" className="btn btn-sm" onClick={() => void remove(mark)}>Delete</button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {menu ? (
        <Floating key={`${menu.kind}-${menu.x}-${menu.kind === "menu" ? menu.y : ""}`} spot={menu} kind={menu.kind}>
          <div className="mark-dots" role="group" aria-label="Highlight color">
            {COLORS.map((color) => (
              <button key={color.id} type="button" className={`mark-dot dot-${color.id}`} aria-label={`Highlight ${color.label.toLowerCase()}`} title={color.label} aria-pressed={onMark?.color === color.id || undefined} onClick={() => paint(color.id)} />
            ))}
          </div>
          {menu.kind === "bubble" ? (
            <>
              <button type="button" className="menu-item" onClick={comment}><MessageSquarePlus />Comment</button>
              <button type="button" className="menu-item" aria-label="Copy" onClick={() => void copy(false)}><Copy />Copy</button>
            </>
          ) : (
            <>
              <button type="button" className="menu-item" role="menuitem" onClick={comment}>{onMark?.note ? <Pencil /> : <MessageSquarePlus />}{onMark?.note ? "Edit comment" : "Add comment"}<kbd>⌥⌘M</kbd></button>
              <button type="button" className="menu-item" role="menuitem" onClick={() => void copy(false)}><Copy />Copy</button>
              <button type="button" className="menu-item" role="menuitem" onClick={() => void copy(true)}><Quote />Copy with page and line</button>
              {onMark ? (
                <button type="button" className="menu-item danger" role="menuitem" onClick={() => void remove(onMark)}>{onMark.note ? <Trash2 /> : <Eraser />}{onMark.note ? "Delete comment and highlight" : "Remove highlight"}</button>
              ) : (
                <button type="button" className="menu-item" role="menuitem" onClick={() => { if (span) { setFind(textOf(lines, span).slice(0, 60)); setHit(0); } clearSelection(); }}><Search />Find in this bill</button>
              )}
            </>
          )}
        </Floating>
      ) : null}
    </div>
  );
}

function CommentBox({ value, onChange, onSave, onCancel }: { value: string; onChange: (value: string) => void; onSave: () => void; onCancel: () => void }) {
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    box.current?.focus({ preventScroll: true });
    box.current?.setSelectionRange(value.length, value.length);
  // Focus once, when the box opens.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <form onSubmit={(event) => { event.preventDefault(); onSave(); }} onClick={(event) => event.stopPropagation()}>
      <textarea
        ref={box}
        className="textarea"
        value={value}
        placeholder="Add a comment"
        aria-label="Comment"
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) { event.preventDefault(); onSave(); }
          if (event.key === "Escape") onCancel();
        }}
      />
      <footer>
        <button type="submit" className="btn btn-primary btn-sm" disabled={!value.trim()}>Comment</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>Cancel</button>
      </footer>
    </form>
  );
}

/** Keeps the bar or the menu on the screen, whatever spot was clicked. */
function Floating({ spot, kind, children }: { spot: Spot; kind: Menu["kind"]; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<Spot | null>(null);
  useLayoutEffect(() => {
    const node = box.current;
    if (!node) return;
    const { offsetWidth: width, offsetHeight: height } = node;
    const touch = window.matchMedia("(hover: none)").matches;
    let x = kind === "bubble" ? spot.x - width / 2 : spot.x;
    let y = kind === "bubble" ? spot.y - height - 10 : spot.y;
    // On a phone the system's own bar sits above the words, so this one goes below.
    if (kind === "bubble" && (touch || y < 84)) y = spot.y + 34;
    x = Math.max(10, Math.min(x, window.innerWidth - width - 10));
    y = Math.max(10, Math.min(y, window.innerHeight - height - 10));
    setAt({ x, y });
  }, [spot, kind]);
  return createPortal(
    <div
      ref={box}
      className="reader-menu glass-strong"
      data-kind={kind}
      data-ready={at ? "" : undefined}
      role={kind === "menu" ? "menu" : "toolbar"}
      aria-label="Highlight and comment"
      style={{ left: at?.x ?? 0, top: at?.y ?? 0 }}
      onMouseDown={(event) => event.preventDefault()}
      onContextMenu={(event) => event.preventDefault()}
    >
      {children}
    </div>,
    document.body,
  );
}

function pieces(
  text: string,
  base: number,
  marks: ReaderMark[],
  finds: Array<{ lineIndex: number; start: number; end: number }>,
  lineIndex: number,
  current: number,
  pending: Span | null,
) {
  const local = finds.filter((item) => item.lineIndex === lineIndex);
  const currentFind = finds[current];
  const here = marks.filter((mark) => mark.charStart! < base + text.length && mark.charEnd! > base);
  const cuts = new Set<number>([0, text.length]);
  const cut = (from: number, to: number) => {
    const start = Math.max(0, from - base);
    const end = Math.min(text.length, to - base);
    if (start < end) { cuts.add(start); cuts.add(end); }
  };
  for (const mark of here) cut(mark.charStart!, mark.charEnd!);
  if (pending) cut(pending.start, pending.end);
  for (const item of local) { cuts.add(item.start); cuts.add(item.end); }
  const points = [...cuts].sort((left, right) => left - right);
  const out: Array<{ text: string; mark?: ReaderMark; find: boolean; current: boolean; pending: boolean }> = [];
  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index];
    const end = points[index + 1];
    const over = here.filter((mark) => base + start >= mark.charStart! && base + end <= mark.charEnd!);
    // The newest mark wins where two overlap.
    const mark = over[over.length - 1];
    const found = local.some((item) => start >= item.start && end <= item.end);
    const active = Boolean(currentFind && currentFind.lineIndex === lineIndex && start >= currentFind.start && end <= currentFind.end);
    out.push({ text: text.slice(start, end), mark, find: found, current: active, pending: Boolean(pending && base + start >= pending.start && base + end <= pending.end) });
  }
  return out.length ? out : [{ text, find: false, current: false, pending: false }];
}
