import { getPool } from "@/lib/db";
import { requirePerson } from "@/lib/auth";
import { billHref } from "@/lib/format";

export type PacketBill = { href: string; label: string; title: string; note: string };
export type PacketHearing = { id: string; committee: string; when: string; room: string; bills: PacketBill[] };
export type PacketPage = { path: string; html: string };

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function savedLabel(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function page(title: string, body: string, savedAt: string) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title><style>body{font:16px/1.5 system-ui,sans-serif;margin:24px;max-width:720px;overflow-wrap:anywhere}a{color:inherit}</style></head><body><p>Saved at ${escapeHtml(savedAt)}</p><h1>${escapeHtml(title)}</h1>${body}<p><a href="/offline">Hearing day packet</a></p></body></html>`;
}

export function renderPacket(savedAt: string, hearings: PacketHearing[]) {
  const pages: PacketPage[] = [];
  const index = hearings.map((hearing) => {
    const bills = hearing.bills.map((bill) => `<li><a href="${escapeHtml(bill.href)}">${escapeHtml(bill.label)}</a> ${escapeHtml(bill.title)}</li>`).join("");
    return `<section><h2><a href="/hearings/${escapeHtml(hearing.id)}">${escapeHtml(hearing.committee)}</a></h2><p>${escapeHtml(hearing.when)}${hearing.room ? ` · ${escapeHtml(hearing.room)}` : ""}</p><ul>${bills}</ul></section>`;
  }).join("");
  pages.push({ path: "/offline", html: page("Hearing day", index || "<p>No hearings today.</p>", savedAt) });
  for (const hearing of hearings) {
    const body = hearing.bills.map((bill) => `<h2><a href="${escapeHtml(bill.href)}">${escapeHtml(bill.label)}</a></h2><p>${escapeHtml(bill.title)}</p><p>${escapeHtml(bill.note || "No note")}</p>`).join("");
    pages.push({ path: `/hearings/${hearing.id}`, html: page(hearing.committee, body || "<p>No bills on this agenda.</p>", savedAt) });
    for (const bill of hearing.bills) {
      pages.push({ path: bill.href, html: page(bill.label, `<p>${escapeHtml(bill.title)}</p><p>${escapeHtml(bill.note || "No note")}</p>`, savedAt) });
    }
  }
  return { savedAt, hearings, pages };
}

export async function todayPacket() {
  await requirePerson();
  const db = getPool();
  const savedAt = savedLabel(new Date());
  const rows = await db.query(
    `select h.id, c.name as committee, h.starts_at, c.room,
            b.bill_number, b.bdr_number, b.title, d.plain_text
     from hearings h
     join committees c on c.id = h.committee_id
     left join agenda_items a on a.hearing_id = h.id
     left join bills b on b.id = a.bill_id
     left join lateral (
       select plain_text from documents where bill_id = b.id order by updated_at desc nulls last limit 1
     ) d on true
     where to_char(h.starts_at at time zone 'America/Los_Angeles', 'YYYY-MM-DD')
         = to_char(now() at time zone 'America/Los_Angeles', 'YYYY-MM-DD')
     order by h.starts_at, a.sort_order`,
  );
  const hearings: PacketHearing[] = [];
  for (const row of rows.rows) {
    let hearing = hearings.find((item) => item.id === row.id);
    if (!hearing) {
      hearing = {
        id: row.id as string,
        committee: row.committee as string,
        when: savedLabel(new Date(row.starts_at)),
        room: (row.room as string) || "",
        bills: [],
      };
      hearings.push(hearing);
    }
    if (row.bdr_number) {
      const bill = { bill_number: row.bill_number as string | null, bdr_number: row.bdr_number as string };
      hearing.bills.push({
        href: billHref(bill),
        label: bill.bill_number || bill.bdr_number,
        title: (row.title as string) || "",
        note: (row.plain_text as string) || "",
      });
    }
  }
  return renderPacket(savedAt, hearings);
}
