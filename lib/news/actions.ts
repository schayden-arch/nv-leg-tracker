"use server";

import { run } from "@/lib/action-result";

import { revalidatePath } from "next/cache";
import { requirePerson } from "@/lib/auth";
import { getPool } from "@/lib/db";

function recordId(value: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    throw new Error("Unknown record");
  }
  return value;
}

function refresh() {
  revalidatePath("/news");
  revalidatePath("/bills", "layout");
}

export async function dismissNewsLink(newsId: string, billId: string) {
  return run(async () => {
  await requirePerson();
  await getPool().query("delete from news_item_bills where news_item_id = $1 and bill_id = $2", [recordId(newsId), recordId(billId)]);
  refresh();
  });
}

export async function pinNewsLink(newsId: string, billId: string) {
  return run(async () => {
  await requirePerson();
  await getPool().query(
    "update news_item_bills set match = 'pinned' where news_item_id = $1 and bill_id = $2",
    [recordId(newsId), recordId(billId)],
  );
  refresh();
  });
}

export async function attachNewsToBill(newsId: string, billNumber: string) {
  return run(async () => {
  await requirePerson();
  const compact = billNumber.replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z]{1,4}\d{1,4}$/.test(compact)) throw new Error("Enter a bill number such as AB104");
  const bill = await getPool().query<{ id: string }>(
    "select id from bills where upper(replace(bill_number, ' ', '')) = $1",
    [compact],
  );
  if (!bill.rows[0]) throw new Error("No bill with that number");
  await getPool().query(
    `insert into news_item_bills (news_item_id, bill_id, match) values ($1, $2, 'pinned')
     on conflict (news_item_id, bill_id) do update set match = case
       when news_item_bills.match = 'bill_number' then 'bill_number'
       else 'pinned' end`,
    [recordId(newsId), bill.rows[0].id],
  );
  refresh();
  });
}
