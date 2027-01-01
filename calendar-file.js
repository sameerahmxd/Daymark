import { validItem, local, key, validDay, validTime } from "./planner.js";
const escape = (s) =>
  s
    .replace(/\\/g, "\\\\")
    .replace(/\r\n?|\n/g, "\\n")
    .replace(/[,;]/g, "\\$&");
const unescape = (s) =>
  s.replace(/\\([nN,;\\])/g, (_, c) => (/[nN]/.test(c) ? "\n" : c));
const stamp = (day, time) =>
  day.replaceAll("-", "") + (time ? "T" + time.replace(":", "") + "00" : "");
function fold(line) {
  let length = 0,
    result = "";
  const encoder = new TextEncoder();
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (length + size > 75) {
      result += "\r\n ";
      length = 1;
    }
    result += char;
    length += size;
  }
  return result;
}
export function calendarFile(items) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Daymark//Planner//EN",
  ];
  for (const t of items) {
    const kind = t.event ? "VEVENT" : "VTODO";
    lines.push(
      "BEGIN:" + kind,
      "UID:" + escape(t.uid || crypto.randomUUID()),
      "DTSTAMP:" +
        new Date().toISOString().replace(/[-:]/g, "").split(".")[0] +
        "Z",
      "SUMMARY:" + escape(t.name),
    );
    if (t.notes) lines.push("DESCRIPTION:" + escape(t.notes));
    if (t.location) lines.push("LOCATION:" + escape(t.location));
    const suffix = t.time ? ":" : ";VALUE=DATE:";
    if (t.date)
      lines.push(
        (t.event || t.repeat ? "DTSTART" : "DUE") +
          suffix +
          stamp(t.date, t.time),
      );
    if (t.event) {
      const next = local(t.date);
      next.setDate(next.getDate() + 1);
      lines.push(
        "DTEND" + suffix + (t.time ? stamp(t.date, t.end) : stamp(key(next))),
      );
    } else {
      lines.push("STATUS:" + (t.done ? "COMPLETED" : "NEEDS-ACTION"));
      if (t.priority) lines.push("PRIORITY:" + (t.priority === 2 ? 1 : 5));
    }
    if (t.repeat) lines.push("RRULE:FREQ=" + t.repeat.toUpperCase());
    lines.push("END:" + kind);
  }
  return [...lines, "END:VCALENDAR", ""].map(fold).join("\r\n");
}
function readDate(s) {
  const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(?:\d\d)?(Z)?)?$/.exec(s);
  if (!m) throw Error();
  const day = m[1] + "-" + m[2] + "-" + m[3],
    time = m[4] ? m[4] + ":" + m[5] : "";
  if (!validDay(day) || (time && !validTime(time))) throw Error();
  if (m[6]) {
    const d = new Date(day + "T" + time + ":00Z");
    return [key(d), d.toTimeString().slice(0, 5)];
  }
  return [day, time];
}
export function importCalendar(text) {
  const items = [];
  let skipped = 0;
  const blocks = text
    .replace(/\r?\n[ \t]/g, "")
    .split(/^BEGIN:(?=VEVENT|VTODO)/m);
  for (const block of blocks.slice(1)) {
    const kind = block.split(/\r?\n/, 1)[0];
    const endIndex = block.indexOf("\nEND:" + kind);
    if (endIndex < 0) {
      skipped++;
      continue;
    }
    const body = block.slice(kind.length, endIndex).trimEnd();
    try {
      const fields = new Map();
      for (const line of body
        .replace(/BEGIN:VALARM[\s\S]*?END:VALARM/g, "")
        .split(/\r?\n/)) {
        const colon = line.indexOf(":");
        if (colon < 1) continue;
        const name = line.slice(0, colon).split(";")[0];
        if (
          /^(EXDATE|RDATE|RECURRENCE-ID|DURATION)$/.test(name) ||
          line.slice(0, colon).includes("TZID=")
        )
          throw Error();
        fields.set(name, line.slice(colon + 1));
      }
      const get = (k) => fields.get(k) || "";
      const event = kind === "VEVENT";
      const start = event ? get("DTSTART") : get("DUE") || get("DTSTART");
      const [date, time] = start ? readDate(start) : ["", ""];
      let end = "";
      if (event && get("DTEND")) {
        const [last, clock] = readDate(get("DTEND"));
        const next = local(date);
        next.setDate(next.getDate() + 1);
        if (time ? last !== date : clock || last !== key(next)) throw Error();
        end = clock;
      }
      const rule = get("RRULE");
      if (rule && !/^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)$/.test(rule))
        throw Error();
      const item = {
        event,
        date,
        time,
        end,
        name: unescape(get("SUMMARY")),
        notes: unescape(get("DESCRIPTION")),
        location: unescape(get("LOCATION")),
        list: null,
        repeat: rule.slice(5).toLowerCase(),
        done: !event && get("STATUS") === "COMPLETED",
        priority: /^[1-4]$/.test(get("PRIORITY"))
          ? 2
          : get("PRIORITY") === "5"
            ? 1
            : 0,
        uid: unescape(get("UID")) || crypto.randomUUID(),
      };
      if (!validItem(item)) throw Error();
      items.push(item);
    } catch {
      skipped++;
    }
  }
  return { items, skipped };
}
