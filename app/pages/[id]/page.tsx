import { requirePage } from "@/lib/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NoteEditor } from "@/components/editor";
import { PageHeader } from "@/components/project-desk";
import { RecordCrumb } from "@/components/record-crumb";
import { getDocument, getPage } from "@/lib/workspace";

export default async function PageView({ params }: { params: Promise<{ id: string }> }) {
  await requirePage();
  const { id } = await params;
  const page = await getPage(id);
  if (!page) notFound();
  const doc = await getDocument("page", id);
  return (
    <>
      <RecordCrumb title={page.title} parentLabel={page.project_name || undefined} parentHref={page.project_id ? `/projects/${page.project_id}` : undefined} />
      <header className="page-head">
        <div>
          <p className="kicker">{page.project_id ? <Link href={`/projects/${page.project_id}`}>{page.project_name}</Link> : "Page"}</p>
          <PageHeader id={page.id} title={page.title} projectId={page.project_id} archived={Boolean(page.archived_at)} />
        </div>
      </header>
      <section className="card">
        <NoteEditor ownerType="page" ownerId={id} initial={doc.blocks} plainText={doc.plainText} updatedAt={doc.updatedAt} versions={doc.versions} />
      </section>
    </>
  );
}
