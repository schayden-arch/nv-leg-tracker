"use server";

import { run } from "@/lib/action-result";

import { revalidatePath } from "next/cache";
import { requirePerson } from "@/lib/auth";
import { getPool } from "@/lib/db";
import { billHref, pacificTimestamp } from "@/lib/format";
import { shouldSnapshot } from "@/lib/note-save";
import { ownerColumn } from "@/lib/owners";
import { fileStore } from "@/lib/storage";

const POSITIONS = new Set(["Support", "Oppose", "Watch", "Neutral", "Undecided", ""]);
const TASK_STATUS = new Set(["To Do", "In Progress", "Blocked", "Done"]);
const PRIORITIES = new Set(["High", "Medium", "Low", "None", ""]);
const VIEWS = new Set(["table", "kanban", "calendar", "timeline"]);
const OWNERS = new Set(["bill", "project", "page", "hearing"]);

function text(value: FormDataEntryValue | null): string | null {
  const out = String(value ?? "").trim();
  return out === "" ? null : out;
}

async function writeVersion(documentId: string, json: string, body: string) {
  const db = getPool();
  const inserted = await db.query(
    "insert into document_versions (document_id, blocks, plain_text) values ($1, $2::jsonb, $3) returning id, saved_at",
    [documentId, json, body],
  );
  await db.query(
    `delete from document_versions where document_id = $1 and id not in (
       select id from document_versions where document_id = $1 order by saved_at desc limit 40
     )`,
    [documentId],
  );
  return { id: String(inserted.rows[0].id), savedAt: new Date(inserted.rows[0].saved_at).toISOString() };
}

export async function saveDocument(ownerType: string, ownerId: string, blocks: unknown, plainText: string) {
  return run(async () => {
  await requirePerson();
  if (!OWNERS.has(ownerType)) throw new Error("unknown document");
  const column = ownerColumn(ownerType);
  const db = getPool();
  const json = JSON.stringify(Array.isArray(blocks) ? blocks : []);
  const body = plainText.slice(0, 20000);
  const existing = await db.query(`select id from documents where ${column} = $1`, [ownerId]);
  const last = existing.rows[0]
    ? await db.query("select saved_at from document_versions where document_id = $1 order by saved_at desc limit 1", [existing.rows[0].id])
    : { rows: [] as Array<{ saved_at: string }> };
  const saved = await db.query(
    `insert into documents (${column}, blocks, plain_text, updated_at)
     values ($1, $2::jsonb, $3, now())
     on conflict (${column}) where ${column} is not null
     do update set blocks = excluded.blocks, plain_text = excluded.plain_text, updated_at = now()
     returning id, updated_at`,
    [ownerId, json, body],
  );
  const id = saved.rows[0].id as string;
  const lastMs = last.rows[0] ? new Date(last.rows[0].saved_at).getTime() : null;
  const version = shouldSnapshot(lastMs, Date.now()) ? await writeVersion(id, json, body) : null;
  return { updatedAt: new Date(saved.rows[0].updated_at).toISOString(), version };
  });
}

export async function restoreDocument(ownerType: string, ownerId: string, versionId: string) {
  return run(async () => {
  await requirePerson();
  if (!OWNERS.has(ownerType) || !/^\d+$/.test(versionId)) throw new Error("unknown version");
  const column = ownerColumn(ownerType);
  const db = getPool();
  const version = await db.query(
    `select v.blocks, v.plain_text
     from document_versions v
     join documents d on d.id = v.document_id
     where v.id = $1 and d.${column} = $2`,
    [versionId, ownerId],
  );
  const row = version.rows[0];
  if (!row) throw new Error("unknown version");
  const json = JSON.stringify(row.blocks ?? []);
  const body = String(row.plain_text ?? "").slice(0, 20000);
  const saved = await db.query(
    `update documents set blocks = $2::jsonb, plain_text = $3, updated_at = now()
     where ${column} = $1
     returning id, updated_at`,
    [ownerId, json, body],
  );
  const created = await writeVersion(saved.rows[0].id as string, json, body);
  return {
    blocks: row.blocks,
    plainText: body,
    updatedAt: new Date(saved.rows[0].updated_at).toISOString(),
    version: created,
  };
  });
}

export async function deleteAttachment(id: string) {
  return run(async () => {
  await requirePerson();
  await fileStore().remove(id);
  revalidatePath("/bills");
  });
}

export async function saveView(entity: string, name: string, viewType: string, config: unknown) {
  return run(async () => {
  await requirePerson();
  const label = name.trim();
  if (!label || !VIEWS.has(viewType) || !["bills", "tasks", "projects"].includes(entity)) return;
  await getPool().query(
    `insert into saved_views (name, entity, view_type, config) values ($1, $2, $3, $4::jsonb)
     on conflict (entity, name) do update set view_type = excluded.view_type, config = excluded.config`,
    [label, entity, viewType, JSON.stringify(config ?? {})],
  );
  revalidatePath(entity === "bills" ? "/bills" : entity === "tasks" ? "/tasks" : "/projects");
  });
}

export async function deleteView(id: string, entity: string) {
  return run(async () => {
  await requirePerson();
  await getPool().query("delete from saved_views where id = $1", [id]);
  revalidatePath(entity === "bills" ? "/bills" : "/tasks");
  });
}

const STAGES = new Set(["Watching", "Working", "Ready", "Done", ""]);

export async function setBillBoard(billId: string, field: "position" | "priority" | "stage", value: string) {
  return run(async () => {
  await requirePerson();
  if (field !== "position" && field !== "priority" && field !== "stage") return;
  if (field === "position" && !POSITIONS.has(value)) return;
  if (field === "priority" && !PRIORITIES.has(value)) return;
  if (field === "stage" && !STAGES.has(value)) return;
  const db = getPool();
  const bill = (await db.query("select id, bill_number, bdr_number from bills where id = $1", [billId])).rows[0];
  if (!bill) return;
  const next = value === "" ? null : value;
  const current = (await db.query(`select ${field} from bill_stances where bill_id = $1`, [billId])).rows[0];
  await db.query(
    `insert into bill_stances (bill_id, ${field}, human_edited, updated_at) values ($1, $2, true, now())
     on conflict (bill_id) do update set ${field} = excluded.${field}, human_edited = true, updated_at = now()`,
    [billId, next],
  );
  const label = bill.bill_number || bill.bdr_number;
  await db.query(
    `insert into change_log (source, entity_type, entity_id, entity_label, action, field, old_value, new_value, summary)
     values ('human', 'bill', $1, $2, 'update', $3, to_jsonb($4::text), to_jsonb($5::text), $6)`,
    [billId, label, field, current?.[field] ?? null, next, `${label}: ${field} updated by hand`],
  );
  revalidatePath("/bills");
  revalidatePath(billHref(bill));
  revalidatePath("/");
  });
}

export async function bulkBills(ids: string[], kind: "priority" | "position" | "list" | "task", value: string) {
  return run(async () => {
  await requirePerson();
  const clean = [...new Set(ids.map((id) => id.trim()).filter(Boolean))].slice(0, 100);
  if (!clean.length) return;
  const db = getPool();
  if (kind === "priority" || kind === "position") {
    for (const id of clean) await setBillBoard(id, kind, value);
  } else if (kind === "list") {
    for (const id of clean) {
      await db.query(
        "insert into watchlist_bills (watchlist_id, bill_id) values ($1, $2) on conflict do nothing",
        [value, id],
      );
    }
  } else if (kind === "task") {
    const title = value.trim();
    if (!title) return;
    for (const id of clean) {
      await db.query("insert into tasks (title, status, bill_id) values ($1, 'To Do', $2)", [title, id]);
    }
  }
  revalidatePath("/bills");
  revalidatePath("/tasks");
  });
}

export async function saveTask(formData: FormData) {
  return run(async () => {
  await requirePerson();
  const title = text(formData.get("title"));
  if (!title) return;
  const status = text(formData.get("status")) || "To Do";
  const priority = text(formData.get("priority"));
  if (!TASK_STATUS.has(status) || (priority && !PRIORITIES.has(priority))) return;
  const id = text(formData.get("id"));
  const due = text(formData.get("due"));
  const reminder = pacificTimestamp(text(formData.get("reminder")));
  const billId = text(formData.get("billId"));
  const projectId = text(formData.get("projectId"));
  const notes = text(formData.get("notes"));
  const type = text(formData.get("type"));
  const db = getPool();
  if (id) {
    await db.query(
      `update tasks set title=$2, type=$3, due_date=$4, status=$5, priority=$6,
         reminder_at = case when $7::text is null then null else $7::timestamp at time zone 'America/Los_Angeles' end,
         reminder_sent = case
           when tasks.reminder_at is distinct from (case when $7::text is null then null else $7::timestamp at time zone 'America/Los_Angeles' end)
           then false else tasks.reminder_sent end,
         notes=$8, bill_id=$9, project_id=$10, updated_at=now()
       where id=$1`,
      [id, title, type, due, status, priority, reminder, notes, billId, projectId],
    );
  } else {
    await db.query(
      `insert into tasks (title, type, due_date, status, priority, reminder_at, notes, bill_id, project_id)
       values ($1,$2,$3,$4,$5, case when $6::text is null then null else $6::timestamp at time zone 'America/Los_Angeles' end, $7,$8,$9)`,
      [title, type, due, status, priority, reminder, notes, billId, projectId],
    );
  }
  revalidatePath("/tasks");
  revalidatePath("/projects");
  revalidatePath("/");
  });
}

export async function setTaskStatus(id: string, status: string) {
  return run(async () => {
  await requirePerson();
  if (!TASK_STATUS.has(status)) return;
  await getPool().query("update tasks set status = $2, updated_at = now() where id = $1", [id, status]);
  revalidatePath("/tasks");
  });
}

export async function toggleCheck(id: string, index: number) {
  return run(async () => {
  await requirePerson();
  const current = await getPool().query("select checklist from tasks where id = $1", [id]);
  const list = Array.isArray(current.rows[0]?.checklist) ? [...current.rows[0].checklist] : [];
  if (!list[index]) return;
  list[index] = { ...list[index], done: !list[index].done };
  await getPool().query("update tasks set checklist = $2::jsonb, updated_at = now() where id = $1", [id, JSON.stringify(list)]);
  revalidatePath("/tasks");
  });
}

export async function removeCheckItem(id: string, index: number) {
  return run(async () => {
  await requirePerson();
  const current = await getPool().query("select checklist from tasks where id = $1", [id]);
  const list = Array.isArray(current.rows[0]?.checklist) ? [...current.rows[0].checklist] : [];
  if (!list[index]) return;
  list.splice(index, 1);
  await getPool().query("update tasks set checklist = $2::jsonb, updated_at = now() where id = $1", [id, JSON.stringify(list)]);
  revalidatePath("/tasks");
  revalidatePath("/projects");
  });
}

export async function deleteTask(id: string) {
  return run(async () => {
  await requirePerson();
  if (!id) return;
  await getPool().query("delete from tasks where id = $1", [id]);
  revalidatePath("/tasks");
  revalidatePath("/projects");
  });
}

export async function addCheckItem(id: string, label: string) {
  return run(async () => {
  await requirePerson();
  const textValue = label.trim();
  if (!textValue) return;
  await getPool().query(
    `update tasks set checklist = checklist || $2::jsonb, updated_at = now() where id = $1`,
    [id, JSON.stringify([{ text: textValue, done: false }])],
  );
  revalidatePath("/tasks");
  });
}

export async function saveProject(formData: FormData) {
  return run(async () => {
  await requirePerson();
  const name = text(formData.get("name"));
  if (!name) return;
  const summary = text(formData.get("summary"));
  const status = text(formData.get("status")) || "Active";
  if (!["Active", "Paused", "Done"].includes(status)) return;
  const id = text(formData.get("id"));
  const db = getPool();
  if (id) {
    await db.query("update projects set name=$2, summary=$3, status=$4, updated_at=now() where id=$1", [id, name, summary, status]);
    revalidatePath(`/projects/${id}`);
  } else {
    await db.query("insert into projects (name, summary, status) values ($1,$2,$3)", [name, summary, status]);
  }
  revalidatePath("/projects");
  });
}

export async function savePage(formData: FormData) {
  return run(async () => {
  await requirePerson();
  const title = text(formData.get("title"));
  const projectId = text(formData.get("projectId"));
  if (!title) return;
  await getPool().query("insert into pages (project_id, title) values ($1, $2)", [projectId, title]);
  revalidatePath("/projects");
  if (projectId) revalidatePath(`/projects/${projectId}`);
  });
}
