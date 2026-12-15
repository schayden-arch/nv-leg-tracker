// Fields only a person may write. The ingest API rejects a payload that carries any of them.
export const HUMAN_FIELDS = [
  "position",
  "priority",
  "notes",
  "relationship",
  "staffcontact",
  "interaction",
  "interactions",
  "stance",
  "blocks",
  "document",
  "documents",
  "attachment",
  "attachments",
  "file",
  "files",
  "task",
  "tasks",
  "project",
  "projects",
  "page",
  "pages",
  "reminder",
  "reminders",
  "checklist",
  "savedview",
  "savedviews",
  "highlight",
  "highlights",
  "annotation",
  "annotations",
] as const;

const HUMAN = new Set<string>(HUMAN_FIELDS);

export function humanFieldsIn(row: Record<string, unknown>): string[] {
  return Object.keys(row).filter((key) => HUMAN.has(key.toLowerCase().replace(/[_-]/g, "")));
}
