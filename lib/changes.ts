import type { ChangeFeedItem } from "@/lib/queries";

export function clampDay(day: string | null | undefined, today: string): string {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day) || day > today) return today;
  return day;
}

export function groupFeed(rows: ChangeFeedItem[]) {
  const order: string[] = [];
  const map = new Map<string, ChangeFeedItem[]>();
  for (const row of rows) {
    if (!map.has(row.billId)) {
      map.set(row.billId, []);
      order.push(row.billId);
    }
    map.get(row.billId)?.push(row);
  }
  return order.map((billId) => {
    const items = map.get(billId) || [];
    return { billId, label: items[0].label, title: items[0].title, href: items[0].href, tags: items[0].tags, items };
  });
}
