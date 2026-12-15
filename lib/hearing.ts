export const TESTIMONY_STEPS = ["Sign in", "NELIS opinion", "Written testimony", "One pager"] as const;

export function votesNeeded(members: number): number {
  if (members <= 0) return 0;
  return Math.floor(members / 2) + 1;
}

export function expectedYes(values: Array<string | null | undefined>): number {
  return values.filter((value) => value === "yea").length;
}

export function bottomLine(text: string | null | undefined): string {
  if (!text) return "";
  const line = text.split("\n").map((row) => row.trim()).find((row) => /^bottom line\b/i.test(row));
  if (!line) return "";
  return line.replace(/^bottom line:?\s*/i, "").trim();
}

export function testimonyChecklist() {
  return TESTIMONY_STEPS.map((text) => ({ text, done: false }));
}
