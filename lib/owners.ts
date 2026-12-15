export const OWNER_COLUMNS = {
  bill: "bill_id",
  project: "project_id",
  page: "page_id",
} as const;

export type OwnerType = keyof typeof OWNER_COLUMNS;
export type OwnerColumn = (typeof OWNER_COLUMNS)[OwnerType];

export function ownerColumn(ownerType: string): OwnerColumn {
  if (ownerType === "bill" || ownerType === "project" || ownerType === "page") return OWNER_COLUMNS[ownerType];
  throw new Error("Unknown record");
}
