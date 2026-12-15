export const VERSION_GAP_MS = 10 * 60 * 1000;

export type NotePayload = { fingerprint: string; blocks: unknown; text: string };

export function noteFingerprint(blocks: unknown): string {
  return JSON.stringify(blocks ?? []);
}

export function noteChanged(previous: string, next: string): boolean {
  return previous !== next;
}

export function plainNoteText(blocks: unknown): string {
  const parts: string[] = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    const record = node as { text?: unknown; content?: unknown };
    if (typeof record.text === "string") parts.push(record.text);
    if (Array.isArray(record.content)) record.content.forEach(walk);
  };
  if (Array.isArray(blocks)) blocks.forEach(walk);
  return parts.join("");
}

export function shouldSnapshot(lastSnapshotMs: number | null, now: number): boolean {
  if (lastSnapshotMs == null) return true;
  return now - lastSnapshotMs >= VERSION_GAP_MS;
}

export function safeMentionHref(href: unknown): string | null {
  if (typeof href !== "string") return null;
  if (!href.startsWith("/") || href.startsWith("//")) return null;
  return href;
}

export function draftKey(ownerType: string, ownerId: string): string {
  return `bill-desk-note:${ownerType}:${ownerId}`;
}

export function retryDelay(attempt: number): number {
  return Math.min(500 * 2 ** Math.max(0, attempt), 8000);
}

type Timer = { schedule(fn: () => void, ms: number): number; clear(id: number): void };

const defaultTimer: Timer = {
  schedule: (fn, ms) => setTimeout(fn, ms) as unknown as number,
  clear: (id) => clearTimeout(id),
};

export function createNoteSaver(options: {
  delayMs: number;
  save: (payload: NotePayload) => Promise<void>;
  timer?: Timer;
}) {
  const timer = options.timer ?? defaultTimer;
  let queued: NotePayload | null = null;
  let timerId: number | null = null;
  let lastSaved = "";
  let chain: Promise<void> = Promise.resolve();

  function drain(): Promise<void> {
    const run = async () => {
      while (queued && queued.fingerprint !== lastSaved) {
        const next = queued;
        queued = null;
        try {
          await options.save(next);
          lastSaved = next.fingerprint;
        } catch (error) {
          if (!queued) queued = next;
          throw error;
        }
      }
    };
    chain = chain.then(run, run);
    return chain;
  }

  return {
    markSaved(fingerprint: string) {
      lastSaved = fingerprint;
    },
    note(payload: NotePayload) {
      if (payload.fingerprint === lastSaved && !queued) return;
      queued = payload;
      if (timerId != null) timer.clear(timerId);
      timerId = timer.schedule(() => {
        timerId = null;
        void drain();
      }, options.delayMs);
    },
    async flush() {
      if (timerId != null) timer.clear(timerId);
      timerId = null;
      await drain();
    },
  };
}
