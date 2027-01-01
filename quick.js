// Interpret only a trailing date or time so the rest of the title stays intact.
export function parseTask(input, today, fallback) {
  let name = input.trim();
  let due = new Date(fallback);
  let time = "";
  const clock = name.match(
    /\s+(?:at\s+)?(\d{1,2})(?::([0-5]\d))?\s*(am|pm)?$/i,
  );
  if (clock && (clock[2] || clock[3])) {
    let hour = Number(clock[1]);
    const period = clock[3]?.toLowerCase();
    if (period ? hour >= 1 && hour <= 12 : hour < 24) {
      if (period) hour = (hour % 12) + (period === "pm" ? 12 : 0);
      time = String(hour).padStart(2, "0") + ":" + (clock[2] || "00");
      name = name.slice(0, clock.index).trim();
    }
  }
  const day = name.match(
    /\s+(today|tomorrow|sunday|monday|tuesday|wednesday|thursday|friday|saturday)$/i,
  );
  if (day) {
    const label = day[1].toLowerCase();
    const weekdays = [
      "sunday",
      "monday",
      "tuesday",
      "wednesday",
      "thursday",
      "friday",
      "saturday",
    ];
    let offset = 0;
    if (label === "tomorrow") offset = 1;
    else if (label !== "today")
      offset = (weekdays.indexOf(label) - today.getDay() + 7) % 7;
    due = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() + offset,
      12,
    );
    name = name.slice(0, day.index).trim();
  }
  return { name, due, time };
}

export function parseEntry(input, today, fallback) {
  let text = input.trim();
  const event = /^event[: ]+/i.test(text);
  text = text.replace(/^(event|task)[: ]+/i, "");
  let priority = 0,
    repeat = "",
    end = "";
  const important = /\s+(!important|!high|!medium)$/i.exec(text);
  if (important) {
    priority = important[1].toLowerCase() === "!medium" ? 1 : 2;
    text = text.slice(0, important.index);
  }
  const recurrence =
    /\s+(daily|weekly|monthly|yearly|every (?:day|week|month|year))$/i.exec(
      text,
    );
  if (recurrence) {
    const label = recurrence[1].toLowerCase();
    repeat = label.startsWith("every ")
      ? { day: "daily", week: "weekly", month: "monthly", year: "yearly" }[
          label.slice(6)
        ]
      : label;
    text = text.slice(0, recurrence.index);
  }
  const range =
    event &&
    /(?:\s+to\s+|\s*[-–]\s*)(\d{1,2}(?::\d\d)?\s*(?:am|pm)?)$/i.exec(text);
  if (range) {
    end = parseTask("End " + range[1], today, today).time;
    if (end) text = text.slice(0, range.index);
  }
  const parsed = parseTask(text, today, fallback || today);
  if (!fallback && !event && !repeat && !parsed.time && parsed.name === text)
    parsed.due = null;
  if (event && parsed.time && !end) {
    const hour = Number(parsed.time.slice(0, 2));
    end =
      hour === 23
        ? "23:59"
        : String(hour + 1).padStart(2, "0") + parsed.time.slice(2);
  }
  return { ...parsed, event, priority, repeat, end };
}
