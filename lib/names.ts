const SUFFIX = new Set(["jr", "sr", "ii", "iii", "iv", "esq"]);

export function normalizePersonName(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((part) => part && !SUFFIX.has(part))
    .join(" ");
}

export function matchLegislator(name: string, people: Array<{ id: string; name: string; aliases?: string[] }>): string | null {
  const exact = people.filter((person) => person.name.toLowerCase() === name.toLowerCase());
  if (exact.length === 1) return exact[0].id;
  if (exact.length > 1) return null;
  const needle = normalizePersonName(name);
  if (!needle) return null;
  const hits = people.filter((person) => {
    if (normalizePersonName(person.name) === needle) return true;
    return (person.aliases || []).some((alias) => alias.toLowerCase() === name.toLowerCase() || normalizePersonName(alias) === needle);
  });
  const ids = [...new Set(hits.map((person) => person.id))];
  return ids.length === 1 ? ids[0] : null;
}
