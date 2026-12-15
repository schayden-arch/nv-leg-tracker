import { describe, expect, it } from "vitest";
import { createNoteSaver, noteChanged, noteFingerprint, plainNoteText, retryDelay, shouldSnapshot, safeMentionHref, VERSION_GAP_MS } from "../lib/note-save";

function checklist(checked: boolean) {
  return [
    {
      type: "taskList",
      content: [
        {
          type: "taskItem",
          attrs: { checked },
          content: [{ type: "paragraph", content: [{ type: "text", text: "Call the sponsor" }] }],
        },
      ],
    },
  ];
}

describe("note saves", () => {
  it("saves a formatting-only change that leaves the plain text the same", async () => {
    const before = checklist(false);
    const after = checklist(true);
    expect(plainNoteText(before)).toBe(plainNoteText(after));
    expect(noteChanged(noteFingerprint(before), noteFingerprint(after))).toBe(true);

    let saved = 0;
    let queued: (() => void) | null = null;
    const saver = createNoteSaver({
      delayMs: 700,
      save: async () => {
        saved += 1;
      },
      timer: {
        schedule: (fn) => {
          queued = fn;
          return 1;
        },
        clear: () => {
          queued = null;
        },
      },
    });
    saver.markSaved(noteFingerprint(before));
    saver.note({ fingerprint: noteFingerprint(after), blocks: after, text: plainNoteText(after) });
    expect(saved).toBe(0);
    expect(queued).not.toBeNull();
    await saver.flush();
    expect(saved).toBe(1);
    expect(queued).toBeNull();
  });

  it("does not save when the document is unchanged", async () => {
    const blocks = checklist(false);
    let saved = 0;
    const saver = createNoteSaver({
      delayMs: 700,
      save: async () => {
        saved += 1;
      },
      timer: { schedule: () => 1, clear: () => {} },
    });
    saver.markSaved(noteFingerprint(blocks));
    saver.note({ fingerprint: noteFingerprint(blocks), blocks, text: plainNoteText(blocks) });
    await saver.flush();
    expect(saved).toBe(0);
  });

  it("keeps one save in flight and writes the latest document after it", async () => {
    const order: string[] = [];
    let release: () => void = () => {};
    const first = new Promise<void>((resolve) => {
      release = resolve;
    });
    const saver = createNoteSaver({
      delayMs: 700,
      save: async (payload) => {
        order.push(payload.fingerprint);
        if (order.length === 1) await first;
      },
      timer: { schedule: () => 1, clear: () => {} },
    });
    saver.note({ fingerprint: "a", blocks: [], text: "a" });
    const running = saver.flush();
    await Promise.resolve();
    saver.note({ fingerprint: "b", blocks: [], text: "b" });
    const second = saver.flush();
    release();
    await running;
    await second;
    expect(order).toEqual(["a", "b"]);
  });

  it("snapshots at most every ten minutes", () => {
    const now = Date.parse("2027-02-05T16:30:00.000Z");
    expect(shouldSnapshot(null, now)).toBe(true);
    expect(shouldSnapshot(now - 60_000, now)).toBe(false);
    expect(shouldSnapshot(now - VERSION_GAP_MS, now)).toBe(true);
  });

  it("keeps the note and retries after a failed save", async () => {
    let calls = 0;
    const saver = createNoteSaver({
      delayMs: 700,
      save: async () => {
        calls += 1;
        if (calls === 1) throw new Error("offline");
      },
      timer: { schedule: () => 1, clear: () => {} },
    });
    saver.note({ fingerprint: "draft", blocks: [], text: "draft" });
    await expect(saver.flush()).rejects.toThrow("offline");
    await saver.flush();
    expect(calls).toBe(2);
    expect(retryDelay(0)).toBe(500);
    expect(retryDelay(1)).toBe(1000);
    expect(retryDelay(4)).toBe(8000);
  });

  it("drops mention links that are not app paths", () => {
    expect(safeMentionHref("/bills/ab104")).toBe("/bills/ab104");
    expect(safeMentionHref("https://evil.example")).toBeNull();
    expect(safeMentionHref("//evil.example")).toBeNull();
    expect(safeMentionHref("javascript:alert(1)")).toBeNull();
  });
});
