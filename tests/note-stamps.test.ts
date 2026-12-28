import { describe, expect, it } from "vitest";
import { linesOf, sameLine, stampLabel, stampLabels, stampNote, withoutStamps, wordsOnly, type Block, type Stamp } from "@/lib/note-stamps";

const p = (text: string): Block => ({ type: "paragraph", ...(text ? { content: [{ type: "text", text }] } : {}) });
const item = (text: string, nested?: Block): Block => ({ type: "listItem", content: [p(text), ...(nested ? [nested] : [])] });
const list = (...content: Block[]): Block => ({ type: "bulletList", content });
const at = (iso: string) => new Date(iso);
const MON = "2026-12-28T17:00:00.000Z";
const TUE = "2026-12-29T17:00:00.000Z";
const WED = "2026-12-30T17:00:00.000Z";
const times = (blocks: unknown) => linesOf(blocks).map((line) => [line.text, line.at, line.edited]);

describe("times on note lines", () => {
  it("stamps a line once, when it is first written, however long it takes to type", () => {
    let note: unknown = [];
    for (const [text, when] of [["C", MON], ["Call", "2026-12-28T17:00:20.000Z"], ["Call the sponsor", "2026-12-28T17:01:00.000Z"]] as const) note = stampNote(note, [p(text)], at(when));
    expect(times(note)).toEqual([["Call the sponsor", MON, null]]);
    note = stampNote(note, [p("Call the sponsor"), p("")], at(TUE));
    note = stampNote(note, [p("Call the sponsor"), p("She will amend section 4")], at(TUE));
    expect(times(note)).toEqual([["Call the sponsor", MON, null], ["She will amend section 4", TUE, null]]);
  });

  it("marks a line changed on a later day, and leaves its neighbors alone", () => {
    const first = stampNote([], [p("Call the sponsor"), p("Fiscal note is due")], at(MON));
    const later = stampNote(first, [p("Called the sponsor, she agrees"), p("Fiscal note is due")], at(TUE));
    expect(times(later)).toEqual([["Called the sponsor, she agrees", MON, TUE], ["Fiscal note is due", MON, null]]);
  });

  it("puts a new line in the middle without touching the rest", () => {
    const first = stampNote([], [p("One thing"), p("Another matter")], at(MON));
    expect(times(stampNote(first, [p("One thing"), p("New today"), p("Another matter")], at(TUE)))).toEqual([["One thing", MON, null], ["New today", TUE, null], ["Another matter", MON, null]]);
  });

  it("keeps times through splitting, joining, making a list, and moving a line", () => {
    const first = stampNote([], [p("Call the sponsor and ask about fees"), p("Second")], at(MON));
    const split = stampNote(first, [p("Call the sponsor "), p("and ask about fees"), p("Second")], at(TUE));
    expect(times(split).map((line) => line.slice(1))).toEqual([[MON, null], [MON, null], [MON, null]]);
    expect(times(stampNote(split, [p("Call the sponsor and ask about fees"), p("Second")], at(WED))).map((line) => line.slice(1))).toEqual([[MON, null], [MON, null]]);
    expect(times(stampNote(first, [list(item("Call the sponsor and ask about fees"), item("Second"))], at(TUE)))).toEqual([["Call the sponsor and ask about fees", MON, null], ["Second", MON, null]]);
    expect(times(stampNote(first, [p("Second"), p("Call the sponsor and ask about fees")], at(TUE))).map((line) => line[1])).toEqual([MON, MON]);
  });

  it("brings a line back with its time after undo or cut and paste", () => {
    const gone = new Map<string, Stamp>();
    const first = stampNote([], [p("Keep me"), p("Other")], at(MON), gone);
    const cut = stampNote(first, [p("Other")], at(TUE), gone);
    const undo = new Map<string, Stamp>();
    const edited = stampNote(first, [p("Keep me, changed"), p("Other")], at(TUE), undo);
    expect(times(edited)[0]).toEqual(["Keep me, changed", MON, TUE]);
    expect(times(stampNote(edited, [p("Keep me"), p("Other")], at(TUE), undo))[0]).toEqual(["Keep me", MON, null]);
    expect(times(stampNote(cut, [p("Other"), p("Keep me")], at(TUE), gone))).toEqual([["Other", MON, null], ["Keep me", MON, null]]);
  });

  it("never makes up a time for a note written before this existed", () => {
    const old = [p("Written last month"), p("Also old")];
    const next = stampNote(old, [...old, p("Written today")], at(MON));
    expect(times(next)).toEqual([["Written last month", null, null], ["Also old", null, null], ["Written today", MON, null]]);
    expect(times(stampNote(old, [p("Written last month, and changed"), p("Also old")], at(MON)))[0]).toEqual(["Written last month, and changed", null, MON]);
  });

  it("gives nested list items their own times, and ticking a box is not writing", () => {
    const first = stampNote([], [list(item("Outer"))], at(MON));
    expect(times(stampNote(first, [list(item("Outer", list(item("Inner"))))], at(TUE)))).toEqual([["Outer", MON, null], ["Inner", TUE, null]]);
    const task = (checked: boolean): Block => ({ type: "taskList", content: [{ type: "taskItem", attrs: { checked }, content: [p("Ask for a hearing")] }] });
    const ticked = stampNote(stampNote([], [task(false)], at(MON)), [task(true)], at(TUE));
    expect(ticked[0].content![0].attrs).toEqual({ checked: true, at: MON });
  });

  it("takes its own marks off cleanly and never changes the words", () => {
    const words = [p("Alpha"), list(item("Beta")), { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Gamma" }] }, p("")];
    const copy = structuredClone(words);
    const note = stampNote([], words, at(MON));
    expect(withoutStamps(note)).toEqual(words);
    expect(words).toEqual(copy);
    expect(note[3].attrs).toBeUndefined();
    expect(wordsOnly(note)).toEqual(words.slice(0, 3));
    const stored = [{ content: [{ text: "Alpha", type: "text" }], attrs: { at: MON, id: null }, type: "paragraph" }];
    expect(JSON.stringify(wordsOnly(stored))).toBe(JSON.stringify(wordsOnly([p("Alpha"), p("")])));
  });

  it("shows one time per sitting, in Pacific time", () => {
    let note = stampNote([], [p("a one")], at(MON));
    note = stampNote(note, [p("a one"), p("b two")], at("2026-12-28T17:04:00.000Z"));
    note = stampNote(note, [p("a one"), p("b two"), p("c three")], at(TUE));
    note = stampNote(note, [p("a one, more"), p("b two"), p("c three")], at(WED));
    expect(stampLabels(note, at(WED))).toEqual(["Dec 28, 9:00 AM · edited Dec 30, 9:00 AM", null, "Dec 29, 9:00 AM"]);
    expect(stampLabel(MON, at("2027-02-01T17:00:00.000Z"))).toBe("Dec 28, 2026, 9:00 AM");
  });

  it("tells a reworded line from a replaced one, and copes with a huge paste", () => {
    expect(sameLine("Call the sponsor", "Called the sponsor")).toBe(true);
    expect(sameLine("Call the sponsor", "Budget is tight")).toBe(false);
    const many = Array.from({ length: 1500 }, (_, i) => p(`Line ${i}`));
    const began = Date.now();
    const note = stampNote(many, many.map((_, i) => p(`Other text ${i * 7}`)), at(MON));
    expect(note).toHaveLength(1500);
    expect(Date.now() - began).toBeLessThan(4000);
  });
});
