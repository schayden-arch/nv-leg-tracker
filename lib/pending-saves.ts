/** Work that must reach the server before the page moves on. */
type Flush = () => Promise<boolean>;

const editors = new Set<Flush>();
const running = new Set<Promise<unknown>>();

export function onBeforeMove(flush: Flush): () => void {
  editors.add(flush);
  return () => { editors.delete(flush); };
}

export function trackSave<T>(work: Promise<T>): Promise<T> {
  running.add(work);
  const done = () => { running.delete(work); };
  work.then(done, done);
  return work;
}

/** True when everything typed or picked is saved. False when a save failed or took too long. */
export async function settleSaves(limitMs = 8000): Promise<boolean> {
  const all = (async () => {
    const results = await Promise.all([...editors].map((flush) => flush().catch(() => false)));
    await Promise.allSettled([...running]);
    return results.every(Boolean);
  })();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<boolean>((resolve) => { timer = setTimeout(() => resolve(false), limitMs); });
  const result = await Promise.race([all, late]);
  clearTimeout(timer);
  return result;
}
