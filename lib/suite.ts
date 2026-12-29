import type { ImageCredit } from "@/lib/credits";

/**
 * The projects on the home screen. Bill Desk is the first. To add one:
 *   1. Give it a route folder of its own, such as app/coalition/.
 *   2. Add an entry here with that path in `routes`.
 * The home screen, the switcher and the sidebar read from this list.
 */
export type SuiteProject = {
  id: string;
  name: string;
  mark: string;
  tagline: string;
  summary: string;
  href: string;
  image: ImageCredit["key"];
  /** First path segments that belong to this project. */
  routes: string[];
};

export const SUITE = { name: "Gorai Strategies", mark: "GS", home: "/" } as const;

export const PROJECTS: SuiteProject[] = [
  {
    id: "bill-desk",
    name: "Bill Desk",
    mark: "NV",
    tagline: "84th Session · 2027",
    summary: "Bills, hearings, members and votes for the 2027 Nevada Legislature.",
    href: "/desk",
    image: "tahoe",
    routes: ["desk", "bills", "calendar", "changes", "inbox", "legislators", "committees", "tasks", "projects", "pages", "news", "playbook", "carryovers", "hearings", "offline"],
  },
];

export function projectFor(pathname: string): SuiteProject | null {
  const first = pathname.split("/").filter(Boolean)[0];
  if (!first) return null;
  return PROJECTS.find((project) => project.routes.includes(first)) ?? null;
}
