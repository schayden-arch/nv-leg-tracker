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
      { href: "#notes", label: "Notes", icon: "notebook", soon: true },
      { href: "#tasks", label: "Tasks", icon: "check", soon: true },
      { href: "#projects", label: "Projects", icon: "folder", soon: true },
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
  return { parent: base, title: first === "bills" ? detail.toUpperCase().replace(/^BDR /, "BDR ") : first === "committees" ? detail.replace(/-/g, " ") : "Profile" };
}
