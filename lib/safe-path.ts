/** Only a path on this site, so a crafted link cannot send you somewhere else after sign in. */
export function safePath(value: unknown): string {
  const path = typeof value === "string" ? value : "";
  return /^\/(?![/\\])[^\s\\]*$/.test(path) && !path.startsWith("/api/") ? path : "/";
}
