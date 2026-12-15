export type NavItem = { href: string; label: string; icon: string; soon?: boolean };
export type NavGroup = { label: string; items: NavItem[] };

export const NAV: NavGroup[] = [
  {
    label: "Session",
    items: [
      { href: "/", label: "Dashboard", icon: "layout" },
      { href: "/bills", label: "Bills", icon: "scroll" },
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
    ],
  },
];

export function titleFor(pathname: string): { parent?: string; title: string } {
  if (pathname === "/") return { title: "Dashboard" };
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
