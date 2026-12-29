export type NavItem = { href: string; label: string; icon: string; soon?: boolean };
export type NavGroup = { label: string; items: NavItem[] };

export const NAV: NavGroup[] = [
  {
    label: "Session",
    items: [
      { href: "/desk", label: "Dashboard", icon: "layout" },
      { href: "/bills", label: "Bills", icon: "scroll" },
      { href: "/carryovers", label: "Carryovers", icon: "return" },
      { href: "/calendar", label: "Calendar", icon: "calendar" },
      { href: "/changes", label: "What changed", icon: "history" },
      { href: "/inbox", label: "Inbox", icon: "bell" },
    ],
  },
  {
    label: "People",
    items: [
      { href: "/legislators", label: "Legislators", icon: "users" },
      { href: "/committees", label: "Committees", icon: "landmark" },
    ],
  },
  {
    label: "Workspace",
    items: [
      { href: "/tasks", label: "My tasks", icon: "check" },
      { href: "/projects", label: "Projects", icon: "folder" },
      { href: "/news", label: "News", icon: "news" },
      { href: "/playbook", label: "Policy playbook", icon: "pages" },
    ],
  },
];

/** The phone tab bar. Everything else is one tap away under More. */
export const TABS: NavItem[] = [
  { href: "/desk", label: "Today", icon: "layout" },
  { href: "/bills", label: "Bills", icon: "scroll" },
  { href: "/calendar", label: "Calendar", icon: "calendar" },
  { href: "/tasks", label: "Tasks", icon: "check" },
];

export type Crumb = { label: string; href?: string };

const SECTIONS: Record<string, { label: string; href: string }> = {
  bills: { label: "Bills", href: "/bills" },
  calendar: { label: "Calendar", href: "/calendar" },
  changes: { label: "What changed", href: "/changes" },
  inbox: { label: "Inbox", href: "/inbox" },
  legislators: { label: "Legislators", href: "/legislators" },
  committees: { label: "Committees", href: "/committees" },
  tasks: { label: "My tasks", href: "/tasks" },
  projects: { label: "Projects", href: "/projects" },
  pages: { label: "Projects", href: "/projects" },
  news: { label: "News", href: "/news" },
  carryovers: { label: "Carryovers", href: "/carryovers" },
  playbook: { label: "Policy playbook", href: "/playbook" },
  hearings: { label: "Calendar", href: "/calendar" },
  offline: { label: "Hearing day", href: "/offline" },
};

export function crumbsFor(pathname: string, record?: { title: string; parent?: { label: string; href?: string } }): Crumb[] {
  if (pathname === "/desk") return [{ label: "Dashboard" }];
  const [first, second] = pathname.split("/").filter(Boolean);
  const section = SECTIONS[first] || { label: first || "Desk", href: `/${first || ""}` };
  if (!second && !record) return [{ label: section.label }];
  const fallback = titleFor(pathname).title;
  const items: Crumb[] = [{ label: section.label, href: section.href }];
  if (record?.parent?.label) items.push({ label: record.parent.label, href: record.parent.href });
  items.push({ label: record?.title || fallback });
  return items;
}

export function billTitleOf(href: string): string {
  return titleFor(href).title;
}

export function titleFor(pathname: string): { parent?: string; title: string } {
  if (pathname === "/desk") return { title: "Dashboard" };
  const [first, second] = pathname.split("/").filter(Boolean);
  const map: Record<string, string> = {
    bills: "Bills",
    calendar: "Calendar",
    changes: "What changed",
    inbox: "Inbox",
    legislators: "Legislators",
    committees: "Committees",
    tasks: "My tasks",
    projects: "Projects",
    pages: "Pages",
    news: "News",
  };
  const base = map[first] || first;
  if (!second) return { title: base };
  const detail = decodeURIComponent(second).replace(/^bdr-/, "BDR ").replace(/~/g, " ");
  if (first === "bills") return { parent: base, title: detail.toUpperCase().replace(/^BDR /, "BDR ") };
  if (first === "committees") return { parent: base, title: detail.replace(/-/g, " ") };
  if (first === "projects") return { parent: base, title: "Project" };
  if (first === "pages") return { parent: base, title: "Page" };
  if (first === "hearings") return { parent: "Calendar", title: "Hearing" };
  return { parent: base, title: "Member" };
}
