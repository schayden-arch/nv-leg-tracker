export const STATUSES = [
  "BDR",
  "Prefiled",
  "Introduced",
  "In Committee",
  "Passed Committee",
  "Passed House of Origin",
  "In Second House",
  "Passed Both",
  "Enrolled",
  "Signed",
  "Vetoed",
  "Died",
  "Withdrawn",
] as const;

export const STATUS_ORDER = STATUSES;

export const POSITIONS = ["Support", "Oppose", "Watch", "Neutral", "Undecided"] as const;

export const PRIORITIES = ["High", "Medium", "Low", "None"] as const;

export const BILL_ORDER_SQL = `case when b.bill_number is null then 1 else 0 end,
              substring(b.bill_number from '^[A-Za-z]+'),
              coalesce(nullif(substring(b.bill_number from '[0-9]+$'), '')::int, 0),
              b.bdr_number`;
