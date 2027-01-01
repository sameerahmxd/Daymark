import { attachPickers } from "./pickers.js";
import { validItem, key, local, occurs, complete, matches } from "./planner.js";
import { parseEntry } from "./quick.js";
import "@fontsource-variable/inter";
import {
  createIcons,
  Plus,
  Menu,
  X,
  Search,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Moon,
  Sun,
  Monitor,
  Settings,
  CircleCheck,
} from "lucide";
createIcons({
  icons: {
    Plus,
    Menu,
    X,
    Search,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Moon,
    Sun,
    Monitor,
    Settings,
    CircleCheck,
  },
});
const $ = (s) => document.querySelector(s);
const theme = $("#theme");
function applyTheme(value) {
  theme.value = value === "dark" || value === "light" ? value : "system";
  document.documentElement.dataset.theme = theme.value;
}
applyTheme(document.documentElement.dataset.theme);
theme.onchange = () => {
  applyTheme(theme.value);
  try {
    localStorage.setItem("daymark-theme", theme.value);
  } catch {
    // The selection still applies for this visit when storage is blocked.
  }
};
window.addEventListener("storage", (event) => {
  if (event.key === "daymark-theme" || event.key === null)
    applyTheme(event.newValue);
});
function el(parent, tag, cls, text, click) {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = text;
  if (click) node.onclick = click;
  parent.append(node);
  return node;
}
let now = new Date();
const date = (d, n = 0) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12),
  month = (d, n = 0) => new Date(d.getFullYear(), d.getMonth() + n, 1, 12);
const format = (d, options) => d.toLocaleDateString("en-US", options);
const title = (d) => format(d, { month: "long", year: "numeric" });
const days = "Sun Mon Tue Wed Thu Fri Sat".split(" ");
const palette = [
  "#5288ee",
  "#9966dc",
  "#27ac84",
  "#ed9542",
  "#e66189",
  "#29a9bc",
];
const warning = $("#warning");
function readCalendar(raw) {
  if (raw === null)
    return {
      version: 3,
      lists: [],
      tasks: [],
      show: true,
    };
  const saved = JSON.parse(raw);
  if (
    !saved ||
    (saved.stats != null && typeof saved.stats !== "boolean") ||
    ![undefined, 2, 3].includes(saved.version) ||
    typeof saved.show !== "boolean" ||
    (saved.accent != null && !/^#[a-f0-9]{6}$/i.test(saved.accent)) ||
    !Array.isArray(saved.tasks) ||
    !Array.isArray(saved.lists) ||
    saved.lists.some(
      (list) =>
        (list?.hidden != null && typeof list.hidden !== "boolean") ||
        typeof list?.name !== "string" ||
        !/^#[a-f0-9]{6}$/i.test(list.color),
    ) ||
    saved.tasks.some(
      (task) =>
        (task?.list !== null &&
          (!Number.isInteger(task?.list) || !saved.lists[task.list])) ||
        !validItem(task) ||
        (task.uid != null && typeof task.uid !== "string"),
    )
  )
    throw new Error("Invalid calendar");
  if (!saved.version) {
    saved.tasks = saved.tasks.filter((task) => task.sample !== true);
    // Remove only unused entries in the original, intact starter set.
    const defaults = ["Work", "Personal", "Health", "Home"];
    if (
      defaults.every(
        (name, i) =>
          saved.lists[i]?.name === name && saved.lists[i].color === palette[i],
      )
    ) {
      const used = new Set(saved.tasks.map((task) => task.list));
      for (let i = defaults.length - 1; i >= 0; i--) {
        if (used.has(i)) continue;
        saved.lists.splice(i, 1);
        for (const task of saved.tasks) if (task.list > i) task.list--;
      }
    }
  }
  saved.version = 3;
  return saved;
}
let storage = {
  key: "daymark",
  get: () => localStorage.getItem("daymark"),
  set: (raw) => localStorage.setItem("daymark", raw),
};
if (__BACKEND_URL__ && __PUBLISHABLE_KEY__) {
  $("main").inert = $("aside").inert = true;
  try {
    const { account } = await import("./account.js");
    storage = (await account(readCalendar, syncCalendar)) || storage;
  } catch {
    warning.textContent =
      "Account unavailable. Using this device’s guest planner. Reload to retry.";
  } finally {
    $("main").inert = $("aside").inert = false;
  }
}
let state, stored;
try {
  stored = storage.get();
  state = readCalendar(stored);
} catch {
  warning.textContent =
    "Cannot open your saved calendar. Check browser storage and reload. Your saved data has been left in place.";
  $("main").inert = true;
  $("aside").inert = true;
  throw new Error("Calendar storage unavailable");
}
let dragged;
function reschedule(task, day) {
  const { item, occurrence } = task;
  if (item.event && item.repeat && !confirm("Move the entire event series?"))
    return render();
  const shift = Math.round((local(day) - local(occurrence)) / 86400000);
  item.date = key(date(local(item.date), shift));

  save();
}
let focus = date(now),
  mini = month(now);
const view = $("#view"),
  dialog = $("dialog"),
  calendar = $("#calendar");
let previous;
let snapshot = JSON.stringify(state);
let overdue = false,
  todo = false,
  filter = "Inbox";
const smart = [
  "Inbox",
  "Today",
  "Upcoming",
  "Important",
  "Overdue",
  "Completed",
];
for (const name of smart)
  el($("#filters"), "button", "", name, () => {
    filter = name;
    $("#bar").hidden = true;
    render();
  });
function changeMode(tasks) {
  todo = tasks;
  overdue = false;
  $("#bar").hidden = true;
  render();
}
$("#calMode").onclick = () => changeMode(false);
$("#todoMode").onclick = () => changeMode(true);

// An open editor holds references into the current calendar. Keep drafts visible
// until the user closes them, and reject writes based on an outdated copy.
let unsaved = false;
function syncCalendar() {
  if (unsaved || dragged) return;
  try {
    const raw = storage.get();
    if (raw === stored) return;
    if (dialog.open) {
      $("#conflict").textContent =
        "Calendar changed in another tab. Copy your edits, close and reopen to continue.";
      $("#save").disabled = true;
      $("#remove").disabled = true;
      return;
    }
    state = readCalendar(raw);
    stored = raw;
    snapshot = JSON.stringify(state);
    previous = null;
    $("#undo").disabled = true;
    render();
  } catch {
    warning.textContent =
      "Unable to read calendar changes. Check browser storage before editing.";
  }
}
window.addEventListener("storage", (event) => {
  if (event.key === storage.key || event.key === null) syncCalendar();
});
dialog.addEventListener("close", syncCalendar);
function save(remember = true) {
  for (const t of state.tasks) t.uid ||= crypto.randomUUID();
  if (remember) previous = snapshot;
  snapshot = JSON.stringify(state);
  $("#undo").disabled = !previous;
  try {
    if (storage.get() !== stored) {
      if (unsaved) {
        warning.textContent =
          "Another tab saved changes. Your unsaved edits are still in this tab only.";
        render();
        return;
      }
      syncCalendar();
      warning.textContent =
        "Another tab updated the calendar. Please retry that change.";
      return;
    }
    storage.set(snapshot);
    stored = snapshot;
    unsaved = false;
    warning.textContent = "";
  } catch {
    unsaved = true;
    warning.textContent =
      "Changes are only in memory. Free browser storage and save again before leaving.";
  }
  render();
  reminders();
}
function jump(d) {
  todo = false;
  overdue = false;
  focus = d;
  mini = month(d);
  $("aside").classList.remove("open");
  render();
}
function drawTask(parent, t, occurrence = t.date) {
  const row = el(parent, "div", "task" + (t.done ? " done" : ""), "", (e) =>
    e.stopPropagation(),
  );
  row.style.setProperty(
    "--color",
    state.lists[t.list]?.color ?? (t.event ? "var(--accent)" : palette[0]),
  );
  if (t.event) {
    row.classList.add("event");
    el(row, "span", "eventMark", "◆").ariaHidden = true;
  } else {
    const check = el(row, "button", "check", t.done ? "✓" : "", () => {
      complete(t, !t.done, state.tasks);

      save();
    });
    check.ariaLabel = (t.done ? "Reopen " : "Complete ") + t.name;
  }
  const btn = el(row, "button", "", "", () => edit(t));
  const label = [
    t.priority === 2 ? "★" : t.priority === 1 ? "↑" : "",
    t.repeat ? "↻" : "",
    t.event ? (t.time ? t.time + "–" + t.end : "All day") : t.time,
    t.name,
    t.steps?.length
      ? t.steps.filter((step) => step.done).length + "/" + t.steps.length
      : "",
    parent === calendar ? t.location : "",
  ]
    .filter(Boolean)
    .join(" ");
  btn.title = [label, t.notes].filter(Boolean).join("\n");
  el(btn, "span", "", label);
  if (t.event) btn.ariaLabel = "Event " + label;
  row.oncontextmenu = (e) => {
    e.preventDefault();
    actions(t);
  };
  if (parent === calendar) {
    const more = el(row, "button", "more", "•••", () => actions(t));
    more.ariaLabel = "Actions for " + t.name;
  }
  row.draggable = true;
  row.ondragstart = (e) => {
    dragged = { item: t, occurrence };
    e.dataTransfer.setData("text/plain", t.name);
    e.dataTransfer.effectAllowed = "move";
  };
  row.ondragend = () => {
    dragged = null;
    calendar.querySelector(".drop")?.classList.remove("drop");
    syncCalendar();
  };
}
function daysGrid(parent, d, small, week) {
  parent.replaceChildren();
  days.forEach((day) =>
    el(parent, small ? "span" : "div", "weekday", small ? day[0] : day),
  );
  const start = week
    ? date(d, -d.getDay())
    : date(month(d), -month(d).getDay());
  const rows = week
    ? 1
    : Math.ceil((month(d).getDay() + date(month(d, 1), -1).getDate()) / 7);
  parent.style.setProperty("--rows", rows);
  const byDay = new Map();
  const all = small ? [] : visible();
  if (!small)
    for (const task of all) {
      if (!task.date || (task.event && task.repeat)) continue;
      if (!byDay.has(task.date)) byDay.set(task.date, []);
      byDay.get(task.date).push(task);
    }
  const series = small ? [] : all.filter((t) => t.event && t.repeat);
  for (let i = 0; i < rows * 7; i++) {
    const day = date(start, i),
      id = key(day),
      today = id === key(now);
    const cell = small
      ? parent
      : el(parent, "div", "cell" + (today ? " current" : ""), "", () =>
          edit({ date: id }),
        );
    const btn = el(
      cell,
      "button",
      "date " +
        (today
          ? "now"
          : id === key(focus)
            ? "active"
            : !week && day.getMonth() !== d.getMonth()
              ? "out"
              : ""),
      day.getDate(),
      (e) => {
        e.stopPropagation();
        if (small) {
          $("#bar").hidden = true;
          jump(day);
        } else edit({ date: id });
      },
    );
    btn.dataset.day = id;
    btn.ariaLabel = (small ? "Go to " : "Add task on ") + id;
    if (!small) {
      cell.ondragover = (e) => {
        if (!dragged) return;
        e.preventDefault();
        cell.classList.add("drop");
      };
      cell.ondragleave = (e) => {
        if (!cell.contains(e.relatedTarget)) cell.classList.remove("drop");
      };
      cell.ondrop = (e) => {
        e.preventDefault();
        const task = dragged;
        dragged = null;
        if (task) reschedule(task, id);
      };
      const items = [
        ...(byDay.get(id) || []),
        ...series.filter((t) => occurs(t, id)),
      ];
      items
        .sort((a, b) => (a.time || "").localeCompare(b.time || ""))
        .forEach((t) => drawTask(cell, t, id));
    }
  }
}
function visible() {
  return state.tasks
    .filter((t) => !state.lists[t.list]?.hidden && (state.show || !t.done))
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        (a.time || "").localeCompare(b.time || ""),
    );
}
function isLate(task) {
  const today = key(now);
  return (
    !task.event &&
    !!task.date &&
    !task.done &&
    (task.date < today ||
      (task.date === today &&
        task.time &&
        task.time < now.toTimeString().slice(0, 5)))
  );
}
function render() {
  now = new Date();
  const lateCount = state.tasks.filter(
    (t) => !state.lists[t.list]?.hidden && isLate(t),
  ).length;
  $("#late").textContent = "Overdue · " + lateCount;
  $("#late").dataset.empty = String(!lateCount);
  $("#late").ariaPressed = String(overdue);
  if (!$("#quick").hidden) previewTask();
  $("h1").textContent = format(focus, { month: "long" }) + " ";
  el($("h1"), "span", "", focus.getFullYear());
  if (overdue) $("h1").textContent = "Overdue";
  $("#miniTitle").textContent = title(mini);
  daysGrid($("#mini"), mini, true, false);
  $("#lists").replaceChildren();
  state.lists.forEach((l, i) => {
    const line = el($("#lists"), "div", "list-row", "");
    const btn = el(line, "button", "", "", () => {
      l.hidden = !l.hidden;
      save();
    });
    const manage = el(line, "button", "manage", "•••", () => edit(l, true));
    manage.ariaLabel = "Edit list " + l.name;
    btn.ariaPressed = String(!l.hidden);
    btn.style.setProperty("--color", l.color);
    el(btn, "b", l.hidden ? "off" : "", l.hidden ? "" : "✓");
    el(btn, "span", "", l.name);
    el(
      btn,
      "small",
      "",
      state.tasks.filter(
        (t) =>
          t.list === i && !t.done && t.date.startsWith(key(focus).slice(0, 7)),
      ).length,
    );
  });
  $("#show").checked = state.show;
  $(".completed").hidden = todo;
  $("#filters").hidden = !todo;
  $("#calMode").ariaPressed = String(!todo);
  $("#todoMode").ariaPressed = String(todo);
  $("main").classList.toggle("todos", todo);
  $("#add span").textContent = todo ? "Add task" : "Create";
  $("#add").ariaLabel = todo ? "Add task" : "Create task or event";
  $("#late").hidden = todo;
  for (const button of $("#filters").children)
    button.ariaPressed = String(button.textContent === filter);
  const accent = state.accent || "#ef6047";
  document.documentElement.style.setProperty("--accent", accent);
  const rgb = [1, 3, 5].map((i) => parseInt(accent.slice(i, i + 2), 16));
  document.documentElement.style.setProperty(
    "--on-accent",
    rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114 > 160
      ? "#161719"
      : "white",
  );
  $("#insights").hidden = !state.stats;
  if (state.stats) {
    const tasks = state.tasks.filter((t) => !t.event);
    const done = tasks.filter((t) => t.done).length;
    $("#insights").textContent =
      done +
      " completed  ·  " +
      (tasks.length - done) +
      " pending  ·  " +
      tasks.filter(isLate).length +
      " overdue";
  }
  const searching = !$("#bar").hidden;
  calendar.className = "";
  if (todo) $("h1").textContent = "To-do";
  else if (!overdue && view.value === "Day")
    $("h1").textContent = format(focus, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  else if (!overdue && view.value === "Year")
    $("h1").textContent = focus.getFullYear();
  const regular = !todo && !searching && !overdue;
  if (regular && ["Month", "Week"].includes(view.value))
    return daysGrid(calendar, focus, false, view.value === "Week");
  calendar.replaceChildren();
  if (regular && view.value === "Year") {
    calendar.className = "year";
    const items = visible();
    const dates = new Set(items.map((t) => t.date));
    const repeats = items.filter((t) => t.event && t.repeat);
    for (let i = 0; i < 12; i++) {
      const start = new Date(focus.getFullYear(), i, 1, 12);
      const panel = el(calendar, "div", "monthPanel", "");
      el(
        panel,
        "button",
        "monthTitle",
        format(start, { month: "long" }),
        () => {
          view.value = "Month";
          jump(start);
        },
      );
      const grid = el(panel, "div", "miniYear", "");
      daysGrid(grid, start, true, false);
      for (const button of grid.querySelectorAll("button")) {
        const day = button.dataset.day;
        button.onclick = () => {
          view.value = "Day";
          jump(local(day));
        };
        if (dates.has(day) || repeats.some((t) => occurs(t, day)))
          button.classList.add("marked");
      }
    }
    return;
  }
  calendar.className = "agenda";
  const query = $("#query").value.trim().toLowerCase();
  let rows;
  if (regular) {
    rows = [];
    const single = view.value === "Day";
    const first = single ? focus : month(focus);
    const count = single ? 1 : date(month(first, 1), -1).getDate();
    const items = visible();
    for (let n = 0; n < count; n++) {
      const day = key(date(first, n));
      for (const t of items) if (occurs(t, day)) rows.push({ t, day });
    }
    rows.sort(
      (a, b) =>
        a.day.localeCompare(b.day) ||
        (a.t.time || "").localeCompare(b.t.time || ""),
    );
  } else {
    const items = todo
      ? state.tasks.filter(
          (t) =>
            !state.lists[t.list]?.hidden &&
            matches(t, filter, key(now), isLate),
        )
      : visible();
    rows = items
      .filter((t) =>
        searching
          ? [
              t.name,
              t.location,
              t.notes,
              state.lists[t.list]?.name,
              ...(t.steps || []).map((s) => s.name),
            ]
              .join(" ")
              .toLowerCase()
              .includes(query)
          : todo || isLate(t),
      )
      .map((t) => ({ t, day: t.date }));
    rows.sort(
      (a, b) =>
        a.day.localeCompare(b.day) ||
        (b.t.priority || 0) - (a.t.priority || 0) ||
        (a.t.time || "").localeCompare(b.t.time || ""),
    );
  }
  let last;
  for (const { t, day } of rows) {
    if (last !== day)
      el(
        calendar,
        "h3",
        "",
        day ? format(local(day), { dateStyle: "full" }) : "No date",
      );
    drawTask(calendar, t, day);
    last = day;
  }
  if (!rows.length)
    el(
      calendar,
      "p",
      "empty",
      searching
        ? "No matches"
        : todo
          ? "No tasks in " + filter
          : overdue
            ? "No overdue tasks"
            : "Nothing scheduled",
    );
}
function firstVisibleList() {
  const index = state.lists.findIndex((list) => !list.hidden);
  return index < 0 ? null : index;
}
function edit(t = {}, list = false) {
  const existing = (list ? state.lists : state.tasks).includes(t);
  $("h2").textContent = list
    ? existing
      ? "Edit list"
      : "New list"
    : existing
      ? "Edit task"
      : "Add task";
  if (list)
    $("#fields").innerHTML =
      '<label>List name<input id="name" required maxlength="120" autofocus></label><label>Colour<input type="color" id="color"></label>';
  else $("#fields").replaceChildren($("#itemFields").content.cloneNode(true));
  el($("#fields"), "p", "", "").id = "conflict";
  $("#conflict").setAttribute("role", "alert");
  $("#save").disabled = false;
  $("#remove").disabled = false;
  $("#name").value = t.name || "";
  if (list) {
    $("#color").value = t.color || palette[state.lists.length % palette.length];
  } else {
    $("#time").value = t.time || "";
    $("#notes").value = t.notes || "";
    $("#due").value =
      t.date ?? (todo && filter !== "Today" ? "" : key(todo ? now : focus));
    $("#kind").value = t.event ? "event" : "task";
    $("#kind").disabled = existing;
    $("#location").value = t.location || "";
    $("#end").value = t.end || "";
    $("#allDay").checked = !t.time;
    $("#repeat").value = t.repeat || "";
    $("#priority").value =
      t.priority ?? (todo && filter === "Important" ? 2 : 0);
    $("#remind").value = t.remind || "";
    const updateFields = () => {
      const event = $("#kind").value === "event";
      const timed = !event || !$("#allDay").checked;
      $("h2").textContent =
        (existing ? "Edit " : "Add ") + (event ? "event" : "task");
      $("#fields").classList.toggle("eventEditor", event);
      $("#times").hidden = $("#clocks").hidden = !timed;
      $("#time").required = $("#end").required = event && timed;
      $("#due").required =
        event ||
        !!$("#repeat").value ||
        !!$("#remind").value ||
        !!$("#time").value;
      if (event && !$("#due").value) $("#due").value = key(focus);
      $("#hint").textContent = [
        $("#repeat").value
          ? event
            ? "Changes apply to the entire series."
            : "Completing creates the next task."
          : "",
        $("#remind").value
          ? "In-app reminder while Daymark is open. Untimed items use 09:00."
          : "",
      ].join(" ");
    };
    for (const id of ["kind", "repeat", "remind", "time", "allDay"])
      $("#" + id).onchange = updateFields;
    updateFields();
    attachPickers($("#fields"));
    function choice(parent, label, click) {
      const button = el($(parent), "button", "", label, click);
      button.type = "button";
      return button;
    }
    for (const [offset, label] of [
      "Today",
      "Tomorrow",
      "In a week",
    ].entries()) {
      choice("#dates", label, () => {
        $("#due").value = key(date(new Date(), [0, 1, 7][offset]));
      });
    }
    choice("#dates", "No date", () => {
      $("#due").value =
        $("#time").value =
        $("#repeat").value =
        $("#remind").value =
          "";
      updateFields();
    }).className = "taskOnly";
    for (const time of ["09:00", "12:00", "15:00", "18:00"]) {
      choice("#clocks", time, () => {
        $("#time").value = time;
        $("#end").value =
          String(Number(time.slice(0, 2)) + 1).padStart(2, "0") + ":00";
        updateFields();
      });
    }
    function addStep(step) {
      const row = el($("#steps"), "div", "step", "");
      const check = el(row, "input", "", "");
      check.type = "checkbox";
      check.checked = !!step?.done;
      check.ariaLabel = "Complete subtask";
      const input = el(row, "input", "", "");
      input.placeholder = "Subtask";
      input.ariaLabel = "Subtask";
      input.value = step?.name || "";
      input.maxLength = 160;
      const remove = el(row, "button", "", "×", () => row.remove());
      remove.type = "button";
      remove.ariaLabel = "Remove subtask";
      if (!step) input.focus();
    }
    (t.steps || []).forEach(addStep);
    $("#addStep").onclick = () => addStep();
    el($("#category"), "option", "", "No list").value = "";
    state.lists.forEach(
      (l, i) => (el($("#category"), "option", "", l.name).value = i),
    );
    $("#category").value = ("list" in t ? t.list : firstVisibleList()) ?? "";
    $("#done").checked = !!t.done;
  }
  $("#remove").hidden = !existing;
  $("#remove").onclick = () => {
    if (list) {
      const index = state.lists.indexOf(t);
      const destination = state.lists[index === 0 ? 1 : 0];
      if (
        !confirm(
          "Delete " +
            t.name +
            "? Its tasks will move to " +
            (destination?.name ?? "No list") +
            ".",
        )
      )
        return;
      state.lists.splice(index, 1);
      for (const task of state.tasks) {
        if (task.list === index) {
          task.list = destination ? 0 : null;
          if (destination) destination.hidden = false;
        } else if (task.list > index) task.list--;
      }
    } else {
      if (
        !confirm(
          t.event
            ? t.repeat
              ? "Delete this whole series?"
              : "Delete this event?"
            : "Delete this task?",
        )
      )
        return;
      state.tasks.splice(state.tasks.indexOf(t), 1);
    }
    dialog.close();
    save();
  };
  $("dialog form").onsubmit = (e) => {
    e.preventDefault();
    if ($("#save").disabled) return;
    const name = $("#name").value.trim();
    if (!name) return $("#name").focus();
    if (list) {
      Object.assign(t, { name, color: $("#color").value });
      if (!existing) state.lists.push(t);
    } else {
      const event = $("#kind").value === "event";
      const timed = event && !$("#allDay").checked;
      const item = {
        ...t,
        name,
        event,
        list: $("#category").value === "" ? null : Number($("#category").value),
        date: $("#due").value,
        notes: $("#notes").value.trim(),
        time: event && !timed ? "" : $("#time").value,
        end: timed ? $("#end").value : "",
        location: event ? $("#location").value.trim() : "",
        repeat: $("#repeat").value,
        remind: $("#remind").value,
        priority: event ? 0 : Number($("#priority").value),
        steps: event
          ? []
          : Array.from(document.querySelectorAll(".step"), (row) => ({
              done: row.children[0].checked,
              name: row.children[1].value.trim(),
            })).filter((step) => step.name),
      };
      if (!validItem(item)) {
        $("#conflict").textContent =
          "Check the date and times. Events must end later on the same day.";
        return;
      }
      Object.assign(t, item);
      complete(t, !event && $("#done").checked, state.tasks);
      if (!existing) state.tasks.push(t);
      if (t.list !== null) state.lists[t.list].hidden = false;
      showItem(t);
    }
    dialog.close();
    save();
  };
  dialog.showModal();
}
$("#undo").onclick = () => {
  if (!previous) return;
  state = JSON.parse(previous);
  previous = null;
  save(false);
};
$("#late").onclick = () => {
  overdue = !overdue;
  $("#bar").hidden = true;
  render();
};
function showItem(t) {
  $("#bar").hidden = true;
  overdue = false;
  if (t.event) todo = false;
  else if (!t.date) todo = true;
  if (todo && !matches(t, filter, key(new Date()), isLate))
    filter = t.done ? "Completed" : "Inbox";
  if (t.date) {
    focus = local(t.date);
    mini = month(focus);
  }
}
const entry = $("#entry");
function previewTask() {
  const parsed = parseEntry(entry.value, new Date(), todo ? null : focus);
  const { due, time, name, event, end, priority, repeat } = parsed;
  $("#when").textContent = [
    event ? "Event" : "Task",
    due ? format(due, { dateStyle: "medium" }) : "No date",
    time,
    end,
    repeat,
    priority === 2 ? "High" : priority === 1 ? "Medium" : "",
    name,
  ]
    .filter(Boolean)
    .join(" · ");
  return parsed;
}
function toggleQuick(open) {
  $("#quick").hidden = !open;
  $("#quickOpen").ariaExpanded = String(open);
  if (open) {
    $("#bar").hidden = true;
    render();
    entry.focus();
  }
}
$("#quickOpen").onclick = () => toggleQuick($("#quick").hidden);
entry.oninput = previewTask;
$("#quick").onsubmit = (e) => {
  e.preventDefault();
  const { name, due, time, end, repeat, event, priority } = previewTask();
  const t = {
    name,
    date: due ? key(due) : "",
    time,
    end,
    repeat,
    event,
    priority,
    list: firstVisibleList(),
    done: false,
  };
  if (!validItem(t)) {
    $("#when").textContent = "Enter a title and check the time range.";
    return entry.focus();
  }
  state.tasks.push(t);
  entry.value = "";
  showItem(t);
  save();
  entry.focus();
};
$("#add").onclick = () => edit();
$("#newList").onclick = () => edit({}, true);
$("#cancel").onclick = () => dialog.close();
$("#menu").onclick = () => {
  if (!matchMedia("(max-width:950px)").matches) {
    document.body.classList.toggle("collapsed");
    $("#menu").ariaLabel = document.body.classList.contains("collapsed")
      ? "Open sidebar"
      : "Collapse sidebar";
    return;
  }
  $("aside").classList.add("open");
  $("#closeSide").focus();
};
matchMedia("(max-width: 950px)").addEventListener("change", () => {
  $("aside").classList.remove("open");
});
$("#closeSide").onclick = () => $("aside").classList.remove("open");
$("#show").onchange = (e) => {
  state.show = e.target.checked;
  save();
};
$("#search").onclick = () => {
  toggleQuick(false);
  overdue = false;
  if ($("#bar").hidden) $("#query").value = "";
  $("#bar").hidden = false;
  $("#query").focus();
  render();
};
$("#query").oninput = render;
document.addEventListener("keydown", (event) => {
  if (document.querySelector("dialog[open]")) return;
  if (
    !event.target.closest("input,textarea,select,[contenteditable]") &&
    !event.altKey
  ) {
    if ((event.ctrlKey || event.metaKey) && event.key === "z" && previous) {
      event.preventDefault();
      $("#undo").click();
      return;
    }
    if (
      !event.ctrlKey &&
      !event.metaKey &&
      !event.repeat &&
      ["n", "e"].includes(event.key)
    ) {
      event.preventDefault();
      edit(event.key === "e" ? { event: true } : {});
      return;
    }
    if (!event.ctrlKey && !event.metaKey && event.key === "/") {
      event.preventDefault();
      $("#search").click();
      return;
    }
  }
  if (event.key !== "Escape") return;
  if ($("aside").classList.contains("open")) {
    $("#closeSide").click();
    $("#menu").focus();
  } else if (!$("#quick").hidden) {
    toggleQuick(false);
    $("#quickOpen").focus();
  } else if (!$("#bar").hidden) {
    $("#clear").click();
    $("#search").focus();
  }
});
$("main").addEventListener(
  "click",
  (event) => {
    if (!$("aside").classList.contains("open")) return;
    event.preventDefault();
    event.stopPropagation();
    $("#closeSide").click();
  },
  true,
);
$("#clear").onclick = () => {
  $("#bar").hidden = true;
  $("#query").value = "";
  render();
};
view.onchange = () => {
  overdue = false;
  $("#clear").click();
};
$("#today").onclick = () => {
  $("#bar").hidden = true;
  jump(date(new Date()));
};
for (const n of [-1, 1]) {
  const id = n === 1 ? "#next" : "#prev";
  $(id).onclick = () => {
    $("#bar").hidden = true;
    jump(
      view.value === "Day"
        ? date(focus, n)
        : view.value === "Year"
          ? month(focus, n * 12)
          : view.value === "Week"
            ? date(focus, n * 7)
            : month(focus, n),
    );
  };
  $(id + "Mini").onclick = () => {
    mini = month(mini, n);
    render();
  };
}
function refreshClock() {
  if (document.hidden || dialog.open || dragged) return;
  syncCalendar();
  const current = new Date();
  if (
    key(current) !== key(now) ||
    state.tasks.some(
      (task) =>
        task.time &&
        task.date === key(current) &&
        !task.done &&
        task.time >= now.toTimeString().slice(0, 5) &&
        task.time < current.toTimeString().slice(0, 5),
    )
  )
    render();
}
document.addEventListener("visibilitychange", refreshClock);
setInterval(refreshClock, 60000);

function actions(t) {
  const menu = $("#actions");
  menu.replaceChildren();
  el(menu, "strong", "", t.name);
  function action(name, fn) {
    el(menu, "button", "", name, () => {
      menu.close();
      if (state.tasks.includes(t)) fn();
    });
  }
  action("Edit", () => edit(t));
  action("Duplicate", () => {
    const copy = structuredClone(t);
    delete copy.uid;
    copy.done = false;
    copy.steps?.forEach((step) => (step.done = false));
    edit(copy);
  });
  action("Move to tomorrow", () =>
    reschedule(
      { item: t, occurrence: t.date || key(now) },
      key(date(new Date(), 1)),
    ),
  );
  if (!t.event)
    action(t.priority === 2 ? "Remove importance" : "Mark important", () => {
      t.priority = t.priority === 2 ? 0 : 2;
      save();
    });
  action("Cancel", () => {});
  menu.showModal();
}
const prefs = $("#preferences");
$("#settings").onclick = () => {
  $("#accent").value = state.accent || "#ef6047";
  $("#stats").checked = !!state.stats;
  $("#result").textContent = "";
  prefs.showModal();
};
$("#closePrefs").onclick = () => prefs.close();
$("#accent").onchange = (e) => {
  state.accent = e.target.value;
  save();
};
$("#resetAccent").onclick = () => {
  state.accent = $("#accent").value = "#ef6047";
  save();
};
$("#stats").onchange = (e) => {
  state.stats = e.target.checked;
  save();
};
function download(name, type, content) {
  const anchor = document.createElement("a");
  anchor.href = URL.createObjectURL(new Blob([content], { type }));
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(anchor.href), 3000);
}
$("#backup").onclick = () =>
  download("daymark.json", "application/json", JSON.stringify(state, null, 2));
$("#export").onclick = async () => {
  const { calendarFile } = await import("./calendar-file.js");
  download("daymark.ics", "text/calendar", calendarFile(state.tasks));
};
const file = $("#file");
for (const type of ["restore", "import"]) {
  $("#" + type).onclick = () => {
    file.value = "";
    file.accept = type === "restore" ? ".json" : ".ics";
    file.click();
  };
}
file.onchange = async () => {
  const source = file.files[0];
  if (!source) return;
  const original = snapshot;
  const result = $("#result");
  try {
    if (source.size > 16000000) throw Error();
    const content = await source.text();
    if (file.accept === ".json") {
      if (!content.trim()) throw Error();
      const replacement = readCalendar(content);
      if (original !== snapshot || !prefs.open) throw Error();
      if (
        !confirm(
          "Replace this calendar with " + replacement.tasks.length + " items?",
        )
      )
        return;
      state = replacement;
    } else {
      const { importCalendar } = await import("./calendar-file.js");
      const { items, skipped } = importCalendar(content);
      if (original !== snapshot || !prefs.open) throw Error();
      const ids = new Set(state.tasks.map((t) => t.uid));
      const fresh = items.filter((t) => {
        if (ids.has(t.uid)) return false;
        ids.add(t.uid);
        return true;
      });
      const summary =
        fresh.length +
        " new items, " +
        (items.length - fresh.length) +
        " duplicates, " +
        skipped +
        " unsupported.";
      result.textContent = summary;
      if (!fresh.length || !confirm(summary + " Import new items?")) return;
      state.tasks.push(...fresh);
    }
    const before = original;
    save();
    if (unsaved) {
      state = JSON.parse(before);
      snapshot = before;
      unsaved = stored !== snapshot;
      render();
      result.textContent =
        "Storage is full. Import cancelled and previous items restored.";
      return;
    }
    prefs.close();
  } catch {
    result.textContent =
      "Could not read this file. Choose a valid Daymark backup or calendar under 16 MB.";
  }
};
const notified = new Set();
function reminders() {
  const current = new Date();
  for (const t of state.tasks) {
    if (!t.remind || !t.date || t.done) continue;
    for (let offset = 0; offset <= 1; offset++) {
      const day = key(date(current, offset));
      if (!occurs(t, day)) continue;
      const at = new Date(day + "T" + (t.time || "09:00"));
      const token = t.uid + day + at.getTime() + t.remind;
      const delay = current - at + Number(t.remind) * 60000;
      if (delay < 0 || delay >= 60000 || notified.has(token)) continue;
      notified.add(token);
      const notice = el(
        $("#alerts"),
        "div",
        "notice",
        t.name + " · " + day + " " + (t.time || "09:00"),
      );
      el(notice, "button", "", "Dismiss", () => notice.remove());
    }
  }
}
render();
reminders();
setInterval(reminders, 30000);

storage.sync?.();
