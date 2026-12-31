import test from "node:test";
import assert from "node:assert/strict";
import { parseTask } from "./quick.js";

const today = new Date(2024, 1, 28, 23, 59);
const fallback = new Date(2024, 11, 31, 12);
test("relative dates use the local calendar and handle leap day", () => {
  const result = parseTask("Study tomorrow at 12am", today, fallback);
  assert.deepEqual(result, {
    name: "Study",
    due: new Date(2024, 1, 29, 12),
    time: "00:00",
  });
  assert.equal(
    parseTask("Lunch Friday at 12pm", today, fallback).due.getMonth(),
    2,
  );
  assert.equal(parseTask("Lunch today at 12pm", today, fallback).time, "12:00");
  assert.equal(
    parseTask("Call tomorrow", fallback, today).due.getFullYear(),
    2025,
  );
});
test("time-only tasks retain the selected date and numbers in titles", () => {
  assert.deepEqual(parseTask("Read chapter 4 at 19:45", today, fallback), {
    name: "Read chapter 4",
    due: fallback,
    time: "19:45",
  });
  for (const title of [
    "Chapter 4",
    "Trip 25:00",
    "Lunch 13pm",
    "Tomorrow plans",
  ]) {
    assert.equal(parseTask(title, today, fallback).name, title);
  }
});
