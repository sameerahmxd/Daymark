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
