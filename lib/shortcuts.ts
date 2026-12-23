export const GO_KEYS: Record<string, string> = {
  b: "/bills",
  t: "/tasks",
  c: "/calendar",
  d: "/desk",
};

export type Shortcut =
  | { kind: "go"; href: string }
  | { kind: "task" }
  | { kind: "note" }
  | { kind: "help" }
  | { kind: "arm" };

export function shortcutFor(buffer: string, key: string, pathname: string): { next: string; action: Shortcut | null } {
  const pressed = key.length === 1 ? key.toLowerCase() : key;
  if (pressed === "?") return { next: "", action: { kind: "help" } };
  if (buffer === "g" && GO_KEYS[pressed]) return { next: "", action: { kind: "go", href: GO_KEYS[pressed] } };
  if (pressed === "g") return { next: "g", action: { kind: "arm" } };
  if (pressed === "n") return { next: "", action: { kind: "task" } };
  if (pressed === "e" && pathname.startsWith("/bills/") && pathname !== "/bills/") return { next: "", action: { kind: "note" } };
  return { next: "", action: null };
}

export function currentBillSlug(pathname: string): string | null {
  const match = /^\/bills\/([^/]+)$/.exec(pathname);
  if (!match || match[1] === "page") return null;
  return decodeURIComponent(match[1]);
}
