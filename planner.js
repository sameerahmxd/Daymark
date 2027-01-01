export const repeats = ["", "daily", "weekly", "monthly", "yearly"];
export const key = (d) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
export const local = (day) => new Date(day + "T12:00");
export const validDay = (day) =>
  typeof day === "string" &&
  /^[1-9]\d{3}-\d\d-\d\d$/.test(day) &&
  key(local(day)) === day;
export const validTime = (time) =>
  typeof time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
export function validItem(t) {
  if (
    !t ||
    typeof t.name !== "string" ||
    !t.name.trim() ||
    (t.date !== "" && !validDay(t.date)) ||
    (t.time && !validTime(t.time)) ||
    (t.notes != null && typeof t.notes !== "string") ||
    (t.location != null && typeof t.location !== "string") ||
    (t.event != null && typeof t.event !== "boolean") ||
    (t.done != null && typeof t.done !== "boolean") ||
    !repeats.includes(t.repeat ?? "") ||
    ![undefined, 0, 1, 2].includes(t.priority) ||
    ![undefined, "", "0", "10", "30", "60", "1440"].includes(t.remind) ||
    (!t.date && (t.event || t.repeat || t.time || t.remind)) ||
    (t.event && t.time && (!validTime(t.end) || t.end <= t.time))
  )
    return false;
  return (
    !("steps" in t) ||
    (Array.isArray(t.steps) &&
      t.steps.every(
        (s) => typeof s?.name === "string" && typeof s.done === "boolean",
      ))
  );
}
export function occurs(t, day) {
  if (day === t.date) return true;
  if (!t.event || !t.repeat || day < t.date) return false;
  switch (t.repeat) {
    case "daily":
      return true;
    case "weekly":
      return local(day).getDay() === local(t.date).getDay();
    case "monthly":
      return day.slice(8) === t.date.slice(8);
    case "yearly":
      return day.slice(5) === t.date.slice(5);
  }
}
// Skip nonexistent dates such as February 31, consistent with iCalendar.
export function successor(task) {
  if (!task.repeat || !task.date || task.event) return null;
  const due = local(task.date);
  const day = due.getDate();
  if (["daily", "weekly"].includes(task.repeat))
    due.setDate(day + (task.repeat === "daily" ? 1 : 7));
  else {
    const step = task.repeat === "monthly" ? 1 : 12;
    const month = due.getMonth();
    for (let n = step; ; n += step) {
      const candidate = new Date(due.getFullYear(), month + n, day, 12);
      if (candidate.getDate() === day) {
        due.setTime(candidate.getTime());
        break;
      }
    }
  }
  if (!validDay(key(due))) return null;
  return {
    ...task,
    date: key(due),
    done: false,
    steps: (task.steps || []).map((s) => ({ ...s, done: false })),
    uid: crypto.randomUUID(),
  };
}
export function complete(task, done, items) {
  if (done && !task.done && task.repeat) {
    const next = successor(task);
    if (next) items.push(next);
    task.repeat = "";
  }
  task.done = done;
}
export function matches(t, filter, today, late) {
  if (t.event) return false;
  if (filter === "Completed") return t.done;
  if (t.done) return false;
  switch (filter) {
    case "Inbox":
      return true;
    case "Today":
      return t.date === today;
    case "Upcoming":
      return t.date > today;
    case "Important":
      return t.priority === 2;
    case "Overdue":
      return late(t);
  }
}
