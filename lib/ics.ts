export type IcsHearing = { id: string; startsAt: string; summary: string };
export type IcsDay = { id: string; day: string; summary: string };

function part(parts: Intl.DateTimeFormatPart[], type: string) {
  return parts.find((item) => item.type === type)?.value || "00";
}

export function pacificStamp(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  return `${part(parts, "year")}${part(parts, "month")}${part(parts, "day")}T${part(parts, "hour")}${part(parts, "minute")}${part(parts, "second")}`;
}

function escapeText(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

export function buildIcs(hearings: IcsHearing[], days: IcsDay[]): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Bill Desk//EN",
    "CALSCALE:GREGORIAN",
    "X-WR-TIMEZONE:America/Los_Angeles",
  ];
  for (const hearing of hearings) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:hearing-${hearing.id}@billdesk`,
      `DTSTART;TZID=America/Los_Angeles:${pacificStamp(hearing.startsAt)}`,
      `SUMMARY:${escapeText(hearing.summary)}`,
      "END:VEVENT",
    );
  }
  for (const item of days) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${item.id}@billdesk`,
      `DTSTART;VALUE=DATE:${item.day.replace(/-/g, "")}`,
      `SUMMARY:${escapeText(item.summary)}`,
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}
