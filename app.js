import { parseTask } from "./quick.js";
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
const key = (d) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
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
  if (!raw)
    return {
      version: 2,
      lists: [],
      tasks: [],
      show: true,
    };
  const saved = JSON.parse(raw);
  if (
    !Array.isArray(saved.tasks) ||
    !Array.isArray(saved.lists) ||
    saved.lists.some(
      (list) =>
        typeof list?.name !== "string" || typeof list.color !== "string",
    ) ||
    saved.tasks.some(
      (task) =>
        (task?.list !== null &&
          (!Number.isInteger(task?.list) || !saved.lists[task.list])) ||
        typeof task.name !== "string" ||
        typeof task.date !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(task.date) ||
        key(new Date(task.date + "T12:00")) !== task.date ||
        (task.time != null && typeof task.time !== "string"),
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
    saved.version = 2;
  }
  return saved;
}
let state, stored;
try {
  stored = localStorage.getItem("daymark");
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
  task.date = day;

  save();
}
let focus = date(now),
  mini = month(now);
const view = $("#view"),
  dialog = $("dialog"),
  calendar = $("#calendar");
let previous;
let snapshot = JSON.stringify(state);
let overdue = false;
// An open editor holds references into the current calendar. Keep drafts visible
// until the user closes them, and reject writes based on an outdated copy.
let unsaved = false;
function syncCalendar() {
  if (unsaved || dragged) return;
  try {
    const raw = localStorage.getItem("daymark");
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
  if (event.key === "daymark" || event.key === null) syncCalendar();
});
dialog.addEventListener("close", syncCalendar);
function save(remember = true) {
  if (remember) previous = snapshot;
  snapshot = JSON.stringify(state);
  $("#undo").disabled = !previous;
  try {
    if (localStorage.getItem("daymark") !== stored) {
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
    localStorage.setItem("daymark", snapshot);
    stored = snapshot;
    unsaved = false;
    warning.textContent = "";
  } catch {
    unsaved = true;
    warning.textContent =
      "Changes are only in memory. Free browser storage and save again before leaving.";
  }
  render();
}
function jump(d) {
  overdue = false;
  focus = d;
  mini = month(d);
  $("aside").classList.remove("open");
  render();
}
function drawTask(parent, t) {
  const row = el(parent, "div", "task" + (t.done ? " done" : ""), "", (e) =>
    e.stopPropagation(),
  );
  row.style.setProperty("--color", state.lists[t.list]?.color ?? palette[0]);
  const check = el(row, "button", "check", t.done ? "✓" : "", () => {
    t.done = !t.done;

    save();
  });
  check.ariaLabel = (t.done ? "Reopen " : "Complete ") + t.name;
  const btn = el(row, "button", "", "", () => edit(t));
  const label = [t.time, t.name].filter(Boolean).join(" ");
  btn.title = [label, t.notes].filter(Boolean).join("\n");
  el(btn, "span", "", label);
  row.draggable = true;
  row.ondragstart = (e) => {
    dragged = t;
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
  if (!small)
    for (const task of visible()) {
      if (!byDay.has(task.date)) byDay.set(task.date, []);
      byDay.get(task.date).push(task);
    }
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
      byDay.get(id)?.forEach((t) => drawTask(cell, t));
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
    !task.done &&
    (task.date < today ||
      (task.date === today &&
        task.time &&
        task.time < now.toTimeString().slice(0, 5)))
  );
}
function render() {
  now = new Date();
  $("#late").textContent =
    "Overdue · " +
    state.tasks.filter((t) => !state.lists[t.list]?.hidden && isLate(t)).length;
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
  const searching = !$("#bar").hidden;
  calendar.classList.toggle(
    "agenda",
    searching || overdue || view.value === "Agenda",
  );
  if (!calendar.classList.contains("agenda"))
    return daysGrid(calendar, focus, false, view.value === "Week");
  calendar.replaceChildren();
  let last;
  for (const t of visible().filter((t) =>
    searching
      ? [t.name, t.notes, state.lists[t.list]?.name]
          .join(" ")
          .toLowerCase()
          .includes($("#query").value.trim().toLowerCase())
      : overdue
        ? isLate(t)
        : t.date.startsWith(key(focus).slice(0, 7)),
  )) {
    if (t.date !== last)
      el(
        calendar,
        "h3",
        "",
        format(new Date(t.date + "T12:00"), { dateStyle: "full" }),
      );
    drawTask(calendar, t);
    last = t.date;
  }
  if (!last)
    calendar.textContent = searching
      ? "No matching tasks"
      : overdue
        ? "No overdue tasks"
        : "No visible tasks this month";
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
  $("#fields").innerHTML =
    "<label>" +
    (list ? "List name" : "Task name") +
    '<input id="name" required maxlength="120" autofocus></label>' +
    (list
      ? '<label>Colour<input type="color" id="color"></label>'
      : '<label>Due date<input id="due" type="date" required min="1000-01-01" max="9999-12-31"></label><label>List<select id="category"></select></label><label>Time (optional)<input type="time" id="time"></label><label>Notes<textarea id="notes" maxlength="2000" rows="3"></textarea></label><label><input id="done" type="checkbox" style="width:auto"> Completed</label>');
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
    $("#due").value = t.date || key(focus);
    el($("#category"), "option", "", "No list").value = "";
    state.lists.forEach(
      (l, i) => (el($("#category"), "option", "", l.name).value = i),
    );
    $("#category").value = (existing ? t.list : firstVisibleList()) ?? "";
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
      if (!confirm("Delete this task?")) return;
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
      Object.assign(t, {
        name,
        list: $("#category").value === "" ? null : Number($("#category").value),
        date: $("#due").value,
        done: $("#done").checked,
        notes: $("#notes").value.trim(),
        time: $("#time").value,
      });
      if (!existing) state.tasks.push(t);
      if (t.list !== null) state.lists[t.list].hidden = false;
      $("#bar").hidden = true;
      overdue = false;
      focus = new Date(t.date + "T12:00");
      mini = month(focus);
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
const entry = $("#entry");
function previewTask() {
  const task = parseTask(entry.value, new Date(), focus);
  $("#when").textContent =
    format(task.due, { dateStyle: "medium" }) +
    (task.time ? " · " + task.time : "") +
    (task.name ? " — " + task.name : "");
  return task;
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
$("#quick").onsubmit = (event) => {
  event.preventDefault();
  const { name, due, time } = previewTask();
  if (!name) return entry.focus();
  const list = firstVisibleList();
  state.tasks.push({ name, date: key(due), time, list, done: false });
  entry.value = "";
  overdue = false;
  focus = due;
  mini = month(due);
  save();
  entry.focus();
};
$("#add").onclick = () => edit();
$("#newList").onclick = () => edit({}, true);
$("#cancel").onclick = () => dialog.close();
$("#menu").onclick = () => {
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
  if (dialog.open) return;
  if (
    !event.target.closest("input,textarea,select,[contenteditable]") &&
    !event.altKey
  ) {
    if ((event.ctrlKey || event.metaKey) && event.key === "z" && previous) {
      event.preventDefault();
      $("#undo").click();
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
    jump(view.value === "Week" ? date(focus, n * 7) : month(focus, n));
  };
  $(id + "Mini").onclick = () => {
    mini = month(mini, n);
    render();
  };
}
render();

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
