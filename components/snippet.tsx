import type { ReactNode } from "react";

export function HighlightMarks({ text }: { text: string }) {
  const nodes: ReactNode[] = [];
  const pattern = /<<([\s\S]*?)>>/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text))) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    nodes.push(<mark key={`${match.index}-${match[1]}`} className="bill-text-mark">{match[1]}</mark>);
    last = match.index + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export function highlightQuery(text: string, query: string) {
  const needle = query.trim();
  if (needle.length < 2 || needle.length > 80) return text;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = text.split(new RegExp(`(${escaped})`, "ig"));
  return parts.map((part, index) => (
    part.toLowerCase() === needle.toLowerCase() ? <mark key={`${index}-${part}`} className="bill-text-mark">{part}</mark> : part
  ));
}
