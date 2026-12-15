import { reanchor, type PassageAnchor } from "@/lib/bill-text/anchor";
import type { BillLine } from "@/lib/bill-text/text";
import { billTextHref } from "@/lib/format";
import { getPool, withTx } from "@/lib/db";

type StoredMark = PassageAnchor & { id: string; status: string; note: string | null; color: string | null };

export async function reanchorBill(billId: string, billNumber: string, versionId: string, lines: readonly BillLine[]) {
  const existing = await getPool().query<StoredMark>(
    `select id, quote, prefix, suffix, page_start, line_start, page_end, line_end, char_start, char_end,
            section_label, status, note, color
     from bill_annotations where bill_id = $1`,
    [billId],
  );
  if (!existing.rows.length) return;
  await withTx(async (client) => {
    for (const row of existing.rows) {
      const next = reanchor(lines, { quote: row.quote, prefix: row.prefix, suffix: row.suffix });
      const orphaned = next.status === "orphaned";
      await client.query(
        `update bill_annotations
         set version_id = $2,
             page_start = case when $10 = 'orphaned' then page_start else $3 end,
             line_start = case when $10 = 'orphaned' then line_start else $4 end,
             page_end = case when $10 = 'orphaned' then page_end else $5 end,
             line_end = case when $10 = 'orphaned' then line_end else $6 end,
             char_start = case when $10 = 'orphaned' then char_start else $7 end,
             char_end = case when $10 = 'orphaned' then char_end else $8 end,
             section_label = case when $10 = 'orphaned' then section_label else coalesce($9, section_label) end,
             status = $10, new_quote = $11, updated_at = now()
         where id = $1`,
        [
          row.id,
          versionId,
          next.anchor.pageStart,
          next.anchor.lineStart,
          next.anchor.pageEnd,
          next.anchor.lineEnd,
          next.anchor.charStart,
          next.anchor.charEnd,
          next.anchor.sectionLabel,
          next.status,
          orphaned ? null : next.newQuote,
        ],
      );
      if (next.status !== "anchored" && next.status !== row.status) {
        const href = billTextHref({ bill_number: billNumber, bdr_number: "" }, next.anchor.pageStart, next.anchor.lineStart);
        const quote = row.quote.replace(/\s+/g, " ").trim().slice(0, 140);
        await client.query(
          `insert into alerts (kind, bill_id, title, body, href) values ('annotation', $1, $2, $3, $4)`,
          [billId, `${billNumber} passage changed`, next.status === "orphaned" ? `Could not find: ${quote}` : `Now reads: ${(next.newQuote || quote).slice(0, 140)}`, href],
        );
      }
    }
  });
}
