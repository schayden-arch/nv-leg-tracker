import type pg from "pg";
import { recordAlert } from "@/lib/alerts";
import { withTx } from "@/lib/db";
import { contentHash } from "@/lib/bill-text/hash";
import type { BillLine } from "@/lib/bill-text/text";
import type { BillTextKind } from "@/lib/bill-text/parse";
import { billHref } from "@/lib/format";

export type BillRow = { id: string; bill_number: string; bdr_number: string };

export type StoreInput = {
  bill: BillRow;
  label: string;
  kind: BillTextKind;
  versionN: number | null;
  sourceUrl: string;
  bytes: Uint8Array;
  etag: string | null;
  lastModified: string | null;
  sourceModified: Date | null;
  text: string;
  pageCount: number | null;
  lines?: BillLine[];
  quietBefore?: Date;
};

export async function storeVersion(input: StoreInput): Promise<"stored" | "unchanged"> {
  const hash = contentHash(input.bytes);
  return withTx(async (client) => {
    const prior = await client.query<{ id: string }>(
      "select id from bill_texts where bill_id = $1 and content_hash = $2",
      [input.bill.id, hash],
    );
    if (prior.rows[0]) {
      await client.query(
        `update bill_texts
         set etag = coalesce($2, etag),
             last_modified = coalesce($3, last_modified),
             source_modified = coalesce($4, source_modified),
             label = $6,
             kind = $7,
             version_n = $8,
             lines = case when jsonb_array_length(lines) = 0 then $9::jsonb else lines end
         where id = $1 and source_url = $5`,
        [prior.rows[0].id, input.etag, input.lastModified, input.sourceModified, input.sourceUrl, input.label, input.kind, input.versionN, JSON.stringify(input.lines ?? [])],
      );
      return "unchanged" as const;
    }
    await client.query(
      `insert into bill_texts (
         bill_id, label, kind, version_n, source_url, content_hash, byte_size, page_count,
         etag, last_modified, source_modified, pdf, body, lines
       ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14::jsonb)`,
      [
        input.bill.id,
        input.label,
        input.kind,
        input.versionN,
        input.sourceUrl,
        hash,
        input.bytes.byteLength,
        input.pageCount,
        input.etag,
        input.lastModified,
        input.sourceModified,
        Buffer.from(input.bytes),
        input.text,
        JSON.stringify(input.lines ?? []),
      ],
    );
    if (input.quietBefore && input.sourceModified && input.sourceModified < input.quietBefore) return "stored" as const;
    await client.query(
      `insert into change_log (source, entity_type, entity_id, entity_label, action, field, summary)
       values ('bill-text', 'bill', $1, $2, 'updated', 'bill_text', $3)`,
      [input.bill.id, input.bill.bill_number, `${input.bill.bill_number}: ${input.label} text posted`],
    );
    await recordAlert(client, {
      kind: "version",
      billId: input.bill.id,
      title: `${input.bill.bill_number} text posted`,
      body: input.label,
      href: billHref(input.bill),
    });
    return "stored" as const;
  });
}

export async function alignLabel(client: pg.Pool | pg.PoolClient, billId: string, sourceUrl: string, label: string, kind: string, versionN: number | null, sourceModified?: Date | null) {
  await client.query(
    `update bill_texts
     set label = $3, kind = $4, version_n = $5,
         source_modified = coalesce($6::timestamptz, source_modified)
     where bill_id = $1 and source_url = $2
       and (
         label is distinct from $3
         or kind is distinct from $4
         or version_n is distinct from $5
         or ($6::timestamptz is not null and source_modified is distinct from $6::timestamptz)
       )`,
    [billId, sourceUrl, label, kind, versionN, sourceModified ?? null],
  );
}

export async function knownHashes(client: pg.Pool | pg.PoolClient, billId: string, sourceUrl: string) {
  const result = await client.query<{ content_hash: string; etag: string | null; last_modified: string | null }>(
    `select content_hash, etag, last_modified
     from bill_texts
     where bill_id = $1 and source_url = $2
     order by fetched_at desc`,
    [billId, sourceUrl],
  );
  return result.rows;
}
