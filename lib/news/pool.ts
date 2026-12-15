/** Runs `worker` over `items` with at most `limit` calls in flight. */
export async function mapLimited<T>(items: readonly T[], limit: number, worker: (item: T) => Promise<void>): Promise<void> {
  const size = Math.max(1, Math.min(limit, items.length || 1));
  let cursor = 0;
  async function lane() {
    for (;;) {
      const index = cursor;
      cursor += 1;
      if (index >= items.length) return;
      await worker(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, lane));
}
