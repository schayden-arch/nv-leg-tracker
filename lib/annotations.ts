import { anchorSelection } from "@/lib/bill-text/anchor";
import type { BillLine } from "@/lib/bill-text/text";
import { getPool } from "@/lib/db";

const COLORS = new Set(["yellow", "green", "blue", "pink"]);

export type MarkDraft = {
  billId: string;
  versionId: string;
  owner: string;
  color: string | null;
  charStart: number;
  charEnd: number;
  note: string | null;
};

export async function insertAnnotation(draft: MarkDraft): Promise<string> {
  const color = draft.color && COLORS.has(draft.color) ? draft.color : null;
  const note = draft.note?.trim() || null;
  if (!color && !note) throw new Error("a highlight needs a color or a note");
  const version = await getPool().query<{ lines: BillLine[] }>(
    "select lines from bill_texts where id = $1 and bill_id = $2",
    [draft.versionId, draft.billId],
  );
  const lines = Array.isArray(version.rows[0]?.lines) ? version.rows[0].lines : [];
  const anchor = anchorSelection(lines, draft.charStart, draft.charEnd);
  if (!anchor.quote.trim()) throw new Error("select some bill text first");
  const inserted = await getPool().query<{ id: string }>(
    `insert into bill_annotations (
       bill_id, version_id, owner, color, page_start, line_start, page_end, line_end,
       char_start, char_end, quote, prefix, suffix, section_label, note
     ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
     returning id`,
    [
      draft.billId,
      draft.versionId,
      draft.owner,
      color,
      anchor.pageStart,
      anchor.lineStart,
      anchor.pageEnd,
      anchor.lineEnd,
      anchor.charStart,
      anchor.charEnd,
      anchor.quote.slice(0, 4000),
      anchor.prefix.slice(0, 240),
      anchor.suffix.slice(0, 240),
      anchor.sectionLabel,
      note ? note.slice(0, 4000) : null,
    ],
  );
  return inserted.rows[0].id;
}

export async function updateAnnotationNote(id: string, owner: string, note: string): Promise<boolean> {
  const trimmed = note.trim();
  if (!trimmed) return false;
  const result = await getPool().query(
    "update bill_annotations set note = $3, updated_at = now() where id = $1 and owner = $2",
    [id, owner, trimmed.slice(0, 4000)],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function updateAnnotationColor(id: string, owner: string, color: string): Promise<boolean> {
  if (!COLORS.has(color)) return false;
  const result = await getPool().query("update bill_annotations set color = $3, updated_at = now() where id = $1 and owner = $2", [id, owner, color]);
  return (result.rowCount ?? 0) > 0;
}

export async function deleteAnnotation(id: string, owner: string): Promise<boolean> {
  const result = await getPool().query("delete from bill_annotations where id = $1 and owner = $2", [id, owner]);
  return (result.rowCount ?? 0) > 0;
}
