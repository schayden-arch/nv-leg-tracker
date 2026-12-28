/**
 * When each line of a note was written.
 *
 * A line is a paragraph, a heading, a list item, a checklist item, a quote or a table. Its time is
 * kept on the line itself, as `at` and `edited` in the saved note, so it stays with the line when
 * the note is rearranged. The editor never sees these: they are worked out by comparing the note
 * with what it said a moment ago, so typing is untouched.
 */
export type Block = { type?: string; attrs?: Record<string, unknown>; content?: Block[]; text?: string };
export type Stamp = { at: string | null; edited: string | null };
type Unit = Stamp & { text: string; block: Block };

/** Writing within this long is one sitting. It shows one time, and changing a line in it is not an edit. */
export const SITTING_MS = 10 * 60 * 1000;

const LISTS = new Set(["bulletList", "orderedList", "taskList"]);
const LINES = new Set(["paragraph", "heading", "codeBlock", "blockquote", "table"]);

export function isList(type: string | undefined): boolean {
  return LISTS.has(type || "");
}

export function isLine(type: string | undefined): boolean {
  return LINES.has(type || "");
}

function wordsIn(block: Block, own: boolean): string {
  if (typeof block.text === "string") return block.text;
  if (block.type === "mention") return `@${String(block.attrs?.label ?? block.attrs?.id ?? "")}`;
  if (block.type === "hardBreak") return "\n";
  return (block.content ?? []).filter((child) => !(own && isList(child.type))).map((child) => wordsIn(child, false)).join(block.type === "table" || block.type === "tableRow" ? "\n" : "");
}

const time = (value: unknown) => (typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : null);

/** Every line in reading order. A nested list's items are lines of their own. */
export function linesOf(blocks: unknown): Unit[] {
  const found: Unit[] = [];
  const add = (block: Block) => found.push({ block, text: wordsIn(block, true).trim(), at: time(block.attrs?.at), edited: time(block.attrs?.edited) });
  const walk = (block: Block) => {
    if (isList(block.type)) {
      for (const item of block.content ?? []) {
        add(item);
        for (const child of item.content ?? []) if (isList(child.type)) walk(child);
      }
    } else if (isLine(block.type)) add(block);
  };
  if (Array.isArray(blocks)) (blocks as Block[]).forEach(walk);
  return found;
}

/** The note as the editor knows it, with the times taken off. */
export function withoutStamps(blocks: unknown): unknown {
  if (!Array.isArray(blocks)) return blocks;
  return (blocks as Block[]).map((block) => {
    const next: Block = { ...block };
    if (block.attrs && ("at" in block.attrs || "edited" in block.attrs)) {
      const attrs = { ...block.attrs };
      delete attrs.at;
      delete attrs.edited;
      if (Object.keys(attrs).length) next.attrs = attrs;
      else delete next.attrs;
    }
    if (block.content) next.content = withoutStamps(block.content) as Block[];
    return next;
  });
}

/** What a note says, for telling whether it changed. The editor adds an empty last line by itself, and that is not writing. */
export function wordsOnly(blocks: unknown): unknown {
  const words = withoutStamps(blocks);
  if (!Array.isArray(words)) return words;
  let end = words.length;
  while (end > 0 && words[end - 1].type === "paragraph" && !words[end - 1].content?.length) end -= 1;
  return words.slice(0, end).map(plain);
}

/** The database keeps a note's fields in its own order, so both sides are put in one order before comparing. */
function plain(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(plain);
  if (!value || typeof value !== "object") return value;
  const fields = Object.entries(value).map(([name, field]) => [name, plain(field)] as const);
  const kept = fields.filter(([name, field]) => field != null && !(name === "attrs" && !Object.keys(field as object).length));
  return Object.fromEntries(kept.sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** Pairs lines that say the same thing in both notes, in order. */
function matched(before: string[], after: string[]): Array<[number, number]> {
  const pairs: Array<[number, number]> = [];
  let start = 0;
  let a = before.length;
  let b = after.length;
  while (start < a && start < b && before[start] === after[start]) pairs.push([start, start++]);
  const tail: Array<[number, number]> = [];
  while (a > start && b > start && before[a - 1] === after[b - 1]) tail.unshift([--a, --b]);
  const rows = a - start;
  const cols = b - start;
  // Typing changes one line, so this grid is nearly always tiny. A huge paste skips it.
  if (rows && cols && rows * cols <= 250_000) {
    const best = Array.from({ length: rows + 1 }, () => new Uint16Array(cols + 1));
    for (let i = rows - 1; i >= 0; i -= 1) for (let j = cols - 1; j >= 0; j -= 1) best[i][j] = before[start + i] === after[start + j] ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1]);
    for (let i = 0, j = 0; i < rows && j < cols;) {
      if (before[start + i] === after[start + j]) pairs.push([start + i++, start + j++]);
      else if (best[i + 1][j] >= best[i][j + 1]) i += 1;
      else j += 1;
    }
  }
  return [...pairs, ...tail];
}

/** Whether one line reads as a changed version of the other, not as something new in its place. */
export function sameLine(before: string, after: string): boolean {
  if (!before || !after) return false;
  const short = Math.min(before.length, after.length);
  let head = 0;
  while (head < short && before[head] === after[head]) head += 1;
  let tail = 0;
  while (tail < short - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail += 1;
  if ((head + tail) / short >= 0.5) return true;
  if (Math.max(before.length, after.length) > short * 3) return false;
  // Edits spread through a line: count the letters that survive, in order.
  const a = before.slice(0, 400);
  const b = after.slice(0, 400);
  let row = new Uint16Array(b.length + 1);
  for (const letter of a) {
    const next = new Uint16Array(b.length + 1);
    for (let j = 0; j < b.length; j += 1) next[j + 1] = letter === b[j] ? row[j] + 1 : Math.max(next[j], row[j + 1]);
    row = next;
  }
  return row[b.length] / Math.min(a.length, b.length) >= 0.8;
}

/**
 * Carries times from the last note to this one. New lines get `now`. A line changed after its own
 * sitting gets `edited`. `gone` remembers lines taken out while the page is open, so undo and cut
 * and paste bring a line back with its time.
 */
export function stampNote(before: unknown, after: unknown, now: Date, gone: Map<string, Stamp> = new Map()): Block[] {
  const next = structuredClone(withoutStamps(Array.isArray(after) ? after : [])) as Block[];
  const old = linesOf(before);
  const lines = linesOf(next);
  const stamp = now.toISOString();
  const set = (line: Unit, value: Stamp) => { line.at = value.at; line.edited = value.edited; };
  const usedOld = new Set<number>();
  const done = new Set<number>();
  const pairs = matched(old.map((line) => line.text), lines.map((line) => line.text));
  for (const [i, j] of pairs) {
    set(lines[j], old[i]);
    usedOld.add(i);
    done.add(j);
  }
  const anchors = [[-1, -1], ...pairs, [old.length, lines.length]];
  for (let k = 1; k < anchors.length; k += 1) {
    let was = old.map((_, i) => i).slice(anchors[k - 1][0] + 1, anchors[k][0]).filter((i) => old[i].text);
    let fresh = lines.map((_, j) => j).slice(anchors[k - 1][1] + 1, anchors[k][1]).filter((j) => lines[j].text);
    // Enter in the middle of a line, or joining two, moves words around without writing any.
    const squeeze = (parts: string[]) => parts.join("").replace(/\s+/g, "");
    if (was.length && fresh.length && was.length !== fresh.length && squeeze(was.map((i) => old[i].text)) === squeeze(fresh.map((j) => lines[j].text))) {
      let seen = 0;
      const ends = was.map((i) => (seen += squeeze([old[i].text]).length));
      let place = 0;
      for (const j of fresh) {
        set(lines[j], old[was[ends.findIndex((end) => end > place)] ?? was[0]]);
        done.add(j);
        place += squeeze([lines[j].text]).length;
      }
      for (const i of was) usedOld.add(i);
      was = [];
      fresh = [];
    }
    for (const [f, j] of fresh.entries()) {
      // In a big rewrite, only lines near the same place are compared.
      const near = was.length * fresh.length > 900 ? was.slice(Math.max(0, f - 3), f + 4) : was;
      const i = near.find((index) => !usedOld.has(index) && sameLine(old[index].text, lines[j].text));
      if (i == null) continue;
      usedOld.add(i);
      done.add(j);
      // Undo puts the old words back, and their time comes with them.
      const back = gone.get(lines[j].text);
      if (back) {
        gone.delete(lines[j].text);
        set(lines[j], back);
        continue;
      }
      const last = Math.max(Date.parse(old[i].at ?? "") || 0, Date.parse(old[i].edited ?? "") || 0);
      const later = now.getTime() - last > SITTING_MS;
      if (later) gone.set(old[i].text, { at: old[i].at, edited: old[i].edited });
      set(lines[j], later ? { at: old[i].at, edited: stamp } : old[i]);
    }
  }
  old.forEach((line, i) => { if (!usedOld.has(i) && line.text) gone.set(line.text, { at: line.at, edited: line.edited }); });
  lines.forEach((line, j) => {
    if (done.has(j) || !line.text) return;
    const back = gone.get(line.text);
    if (back) gone.delete(line.text);
    set(line, back ?? { at: stamp, edited: null });
  });
  for (const line of lines) {
    if (!line.text || (!line.at && !line.edited)) continue;
    line.block.attrs = { ...line.block.attrs, ...(line.at ? { at: line.at } : {}), ...(line.edited ? { edited: line.edited } : {}) };
  }
  return next;
}

const day = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const dayAndYear = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
const year = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", year: "numeric" });

/** Pacific time, with the year only once it is not this year. */
export function stampLabel(value: string | Date, now = new Date()): string {
  const date = value instanceof Date ? value : new Date(value);
  return (year.format(date) === year.format(now) ? day : dayAndYear).format(date).replace(/\u202f/g, " ");
}

/** What to show beside each line. Lines from one sitting share the first line's time. */
export function stampLabels(blocks: unknown, now = new Date()): Array<string | null> {
  let wrote: number | null = null;
  let changed: number | null = null;
  return linesOf(blocks).map((line) => {
    if (!line.text) return null;
    const at = line.at ? Date.parse(line.at) : null;
    const edited = line.edited ? Date.parse(line.edited) : null;
    const showAt = at != null && (wrote == null || at < wrote || at - wrote > SITTING_MS);
    const showEdit = edited != null && (showAt || changed == null || edited < changed || edited - changed > SITTING_MS);
    if (showAt || at == null) wrote = at;
    if (showEdit || edited == null) changed = edited;
    return [showAt ? stampLabel(line.at!, now) : "", showEdit ? `edited ${stampLabel(line.edited!, now)}` : ""].filter(Boolean).join(" · ") || null;
  });
}
