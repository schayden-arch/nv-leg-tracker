import { requireReader } from "@/lib/auth";
import { getPool } from "@/lib/db";
import { billHref, billLabel } from "@/lib/format";
import { ownerColumn } from "@/lib/owners";

export async function getDocument(ownerType: string, ownerId: string) {
  await requireReader();
  const column = ownerColumn(ownerType);
  const result = await getPool().query(
    `select d.id, d.blocks, d.plain_text, d.updated_at,
            (select json_agg(json_build_object('id', v.id::text, 'savedAt', v.saved_at) order by v.saved_at desc)
             from (select id, saved_at from document_versions where document_id = d.id order by saved_at desc limit 12) v) as versions
     from documents d where d.${column} = $1`,
    [ownerId],
  );
  const row = result.rows[0];
  if (!row) return { blocks: [], plainText: "", updatedAt: null as string | null, versions: [] as Array<{ id: string; savedAt: string }> };
  return {
    blocks: row.blocks,
    plainText: row.plain_text as string,
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null,
    versions: (row.versions || []) as Array<{ id: string; savedAt: string }>,
  };
}

export async function listViews(entity: string) {
  await requireReader();
  const result = await getPool().query(
    "select id, name, view_type, config, created_at from saved_views where entity = $1 order by name",
    [entity],
  );
  return result.rows.map((row) => ({ id: row.id as string, name: row.name as string, viewType: row.view_type as string, config: row.config }));
}

export type TaskRow = {
  id: string;
  title: string;
  type: string | null;
  due: string | null;
  status: string;
  priority: string | null;
  reminderAt: string | null;
  reminderLocal: string | null;
  notes: string | null;
  checklist: Array<{ text: string; done: boolean }>;
  billId: string | null;
  billNumber: string | null;
  bdr: string | null;
  projectId: string | null;
  projectName: string | null;
};

export async function listTasks(): Promise<TaskRow[]> {
  await requireReader();
  const result = await getPool().query(
    `select t.id, t.title, t.type, t.due_date::text as due, coalesce(t.status, 'To Do') as status, t.priority,
            t.reminder_at, to_char(t.reminder_at at time zone 'America/Los_Angeles', 'YYYY-MM-DD"T"HH24:MI') as reminder_local,
            t.notes, t.checklist, t.bill_id, b.bill_number, b.bdr_number, t.project_id, p.name as project_name
     from tasks t
     left join bills b on b.id = t.bill_id
     left join projects p on p.id = t.project_id
     order by t.due_date nulls last, t.sort_order, t.created_at`,
  );
  return result.rows.map((row) => ({
    id: row.id,
    title: row.title,
    type: row.type,
    due: row.due,
    status: row.status,
    priority: row.priority,
    reminderAt: row.reminder_at ? new Date(row.reminder_at).toISOString() : null,
    reminderLocal: row.reminder_local,
    notes: row.notes,
    checklist: Array.isArray(row.checklist) ? row.checklist : [],
    billId: row.bill_id,
    billNumber: row.bill_number,
    bdr: row.bdr_number,
    projectId: row.project_id,
    projectName: row.project_name,
  }));
}

export async function listBillChoices(): Promise<Array<{ id: string; label: string; title: string | null; href: string }>> {
  await requireReader();
  const result = await getPool().query(
    "select id, bill_number, bdr_number, title from bills order by bill_number nulls last, bdr_number limit 2000",
  );
  return result.rows.map((row) => ({ id: row.id as string, label: billLabel(row), title: row.title as string | null, href: billHref(row) }));
}

export async function listProjects() {
  await requireReader();
  const result = await getPool().query(
    `select p.id, p.name, p.summary, p.status, p.archived_at, p.updated_at,
            (select count(*)::int from tasks t where t.project_id = p.id and t.status is distinct from 'Done') as open_tasks,
            (select count(*)::int from pages g where g.project_id = p.id and g.deleted_at is null) as pages,
            (select count(*)::int from project_bills pb where pb.project_id = p.id) as bills
     from projects p
     where p.deleted_at is null
     order by p.updated_at desc`,
  );
  return result.rows;
}

export async function getProject(id: string) {
  await requireReader();
  const result = await getPool().query("select * from projects where id = $1 and deleted_at is null", [id]);
  const project = result.rows[0];
  if (!project) return null;
  const pages = await getPool().query(
    "select id, title, updated_at, archived_at from pages where project_id = $1 and deleted_at is null order by title",
    [id],
  );
  const bills = await getPool().query(
    `select b.id, b.bill_number, b.bdr_number, b.title
     from project_bills pb
     join bills b on b.id = pb.bill_id
     where pb.project_id = $1
     order by b.bill_number nulls last, b.bdr_number`,
    [id],
  );
  return {
    project,
    pages: pages.rows,
    bills: bills.rows.map((row) => ({ id: row.id as string, label: billLabel(row), title: row.title as string | null, href: billHref(row) })),
  };
}

export async function getPage(id: string) {
  await requireReader();
  const result = await getPool().query(
    `select g.id, g.title, g.project_id, g.archived_at, p.name as project_name
     from pages g left join projects p on p.id = g.project_id
     where g.id = $1 and g.deleted_at is null and p.deleted_at is null`,
    [id],
  );
  return result.rows[0] || null;
}
