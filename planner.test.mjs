import test from "node:test";
import assert from "node:assert/strict";
import { occurs, successor, validItem, complete, matches } from "./planner.js";
import { calendarFile, importCalendar } from "./calendar-file.js";
import { parseEntry } from "./quick.js";
const task = {
  name: "Plan",
  date: "2028-01-31",
  list: null,
  repeat: "monthly",
  steps: [{ name: "Read", done: true }],
};
test("month-end repeats skip invalid dates and reset subtasks once", () => {
  const items = [structuredClone(task)];
  complete(items[0], true, items);
  complete(items[0], true, items);
  assert.equal(items.length, 2);
  assert.equal(items[1].date, "2028-03-31");
  assert.equal(items[1].steps[0].done, false);
  assert.equal(
    successor({ ...task, date: "2028-02-29", repeat: "yearly" }).date,
    "2032-02-29",
  );
});
test("weekly events cross the year boundary without earlier occurrences", () => {
  const event = { ...task, event: true, date: "2026-12-31", repeat: "weekly" };
  assert.ok(occurs(event, "2027-01-07"));
  assert.ok(!occurs(event, "2026-12-24"));
  assert.ok(!occurs(event, "2027-01-08"));
});
test("smart lists exclude events and handle undated tasks", () => {
  assert.ok(matches({ ...task, date: "" }, "Inbox"));
  assert.ok(!matches({ ...task, event: true }, "Inbox"));
  assert.ok(matches({ ...task, priority: 2 }, "Important"));
  assert.ok(matches({ ...task, done: true }, "Completed"));
  assert.ok(matches(task, "Today", task.date));
  assert.ok(matches(task, "Upcoming", "2028-01-01"));
  assert.ok(matches(task, "Overdue", "2029-01-01", () => true));
});
test("quick add supports event ranges and priority", () => {
  const now = new Date(2027, 1, 5);
  const event = parseEntry(
    "Event Review tomorrow at 10am to 11am weekly",
    now,
    now,
  );
  assert.equal(event.name, "Review");
  assert.equal(event.end, "11:00");
  assert.equal(event.time, "10:00");
  assert.equal(event.due.getDate(), 6);
  assert.equal(event.repeat, "weekly");
  const item = parseEntry("Call Mum !high", now, null);
  assert.equal(item.due, null);
  assert.equal(item.priority, 2);
});
test("calendar round-trip preserves escaped strings, dates, events and undated tasks", () => {
  const event = {
    ...task,
    event: true,
    location: "Room A, B; C",
    notes: "Line 1\nLine 2" + "अ".repeat(80),
    time: "12:00",
    end: "13:00",
  };
  const result = importCalendar(
    calendarFile([
      event,
      { ...event, time: "", end: "" },
      { ...task, repeat: "", date: "" },
    ]),
  );
  assert.equal(result.skipped, 0);
  assert.equal(result.items[0].notes, event.notes);
  assert.equal(result.items[0].location, event.location);
  assert.equal(result.items[1].time, "");
  assert.equal(result.items[2].date, "");
});
test("reject invalid schedules and unsupported rules", () => {
  assert.ok(!validItem({ ...task, date: "2027-02-29" }));
  assert.ok(!validItem({ ...task, event: true, time: "12:00", end: "11:00" }));
  assert.ok(!validItem({ ...task, date: "" }));
  assert.equal(
    importCalendar(
      calendarFile([task]).replace("FREQ=MONTHLY", "FREQ=MONTHLY;COUNT=2"),
    ).skipped,
    1,
  );
});
