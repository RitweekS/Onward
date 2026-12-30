import type { Task } from "./model";
const escapeICS = (s: string) =>
  s
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
export function calendarFile(tasks: Task[]) {
  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
  const events = tasks
    .filter((t) => t.start && t.end)
    .map((t) =>
      [
        "BEGIN:VEVENT",
        `UID:${t.id}@onward.local`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${t.date.replaceAll("-", "")}T${t.start.replace(":", "")}00`,
        `DTEND:${t.date.replaceAll("-", "")}T${t.end.replace(":", "")}00`,
        `SUMMARY:${escapeICS(t.title)}`,
        "BEGIN:VALARM",
        "TRIGGER:-PT10M",
        "ACTION:DISPLAY",
        `DESCRIPTION:${escapeICS(t.title)}`,
        "END:VALARM",
        "END:VEVENT",
      ].join("\r\n"),
    );
  return (
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Onward//Personal Planner//EN",
      "CALSCALE:GREGORIAN",
      ...events,
      "END:VCALENDAR",
    ].join("\r\n") + "\r\n"
  );
}
