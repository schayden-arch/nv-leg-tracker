import { getPool } from "@/lib/db";

export async function exportDesk() {
  const db = getPool();
  const [stances, documents, versions, tasks, projects, pages, views, watchlists, watchlistBills, legislators, attachments] = await Promise.all([
    db.query("select bill_id, position, priority, notes, human_edited, updated_at from bill_stances order by bill_id"),
    db.query(
      `select id,
              case when bill_id is not null then 'bill' when project_id is not null then 'project' when hearing_id is not null then 'hearing' else 'page' end as owner_type,
              coalesce(bill_id, project_id, page_id, hearing_id) as owner_id,
              blocks, plain_text, updated_at
       from documents order by updated_at`,
    ),
    db.query(
      `select distinct on (document_id) id, document_id, blocks, plain_text, saved_at
       from document_versions
       order by document_id, saved_at desc`,
    ),
    db.query("select * from tasks order by created_at"),
    db.query("select * from projects order by created_at"),
    db.query("select * from pages order by created_at"),
    db.query("select * from saved_views order by entity, name"),
    db.query("select * from watchlists order by name"),
    db.query("select watchlist_id, bill_id, added_at from watchlist_bills order by added_at"),
    db.query("select id, name, relationship, staff_contact, notes, human_edited from legislators order by name"),
    db.query(
      `select id,
              case when bill_id is not null then 'bill' when project_id is not null then 'project' else 'page' end as owner_type,
              coalesce(bill_id, project_id, page_id) as owner_id,
              filename, content_type, byte_size, created_at
       from attachments order by created_at`,
    ),
  ]);
  return {
    exportedAt: new Date().toISOString(),
    bill_stances: stances.rows,
    documents: documents.rows,
    document_versions: versions.rows,
    tasks: tasks.rows,
    projects: projects.rows,
    pages: pages.rows,
    saved_views: views.rows,
    watchlists: watchlists.rows,
    watchlist_bills: watchlistBills.rows,
    legislators: legislators.rows,
    interactions: [] as unknown[],
    attachments: attachments.rows,
  };
}
