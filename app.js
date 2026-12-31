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
    CircleCheck,
  },
});
const $ = (s) => document.querySelector(s);
function el(parent, tag, cls, text, click) {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = text;
  if (click) node.onclick = click;
  parent.append(node);
  return node;
}
const now = new Date(),
  date = (d, n = 0) =>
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
const examples = [
  [1, "Set monthly goals", 1, true],
  [3, "Team sync", 0],
  [3, "Grocery run", 3],
  [5, "Yoga class", 2],
  [7, "Coffee with Alex", 1],
  [9, "Design review", 0],
  [10, "Meal prep", 2],
  [12, "Pay bills", 3],
  [12, "Send proposal", 0],
  [14, "Movie night", 1],
  [16, "Sprint planning", 0],
  [17, "Dentist", 2],
  [19, "Book flights", 1],
  [19, "Clean kitchen", 3],
  [21, "Morning run", 2],
  [23, "Project kickoff", 0],
  [25, "Dinner plans", 1],
  [26, "Water plants", 3],
  [28, "Gym session", 2],
  [30, "Monthly report", 0],
  [31, "Family dinner", 1],
];
const state = JSON.parse(localStorage.getItem("daymark")) || {
  lists: ["Work", "Personal", "Health", "Home"].map((name, i) => ({
    name,
    color: palette[i],
  })),
  tasks: examples
    .map(([day, name, list, done]) => ({
      name,
      list,
      done,
      date: key(date(month(now), day - 1)),
      sample: true,
    }))
    .filter((t) => t.date.slice(0, 7) === key(now).slice(0, 7)),
  show: true,
};
let focus = date(now),
  mini = month(now);
const view = $("#view"),
  dialog = $("dialog"),
  calendar = $("#calendar");
function save() {
  localStorage.setItem("daymark", JSON.stringify(state));
  render();
}
function jump(d) {
  focus = d;
  mini = month(d);
  $("aside").classList.remove("open");
  render();
}
function drawTask(parent, t) {
  const row = el(parent, "div", "task" + (t.done ? " done" : ""), "", (e) =>
    e.stopPropagation(),
  );
  row.style.setProperty("--color", state.lists[t.list].color);
  const check = el(row, "button", "check", t.done ? "✓" : "", () => {
    t.done = !t.done;
    save();
  });
  check.ariaLabel = (t.done ? "Reopen " : "Complete ") + t.name;
  const btn = el(row, "button", "", "", () => edit(t));
  btn.title = t.name;
  el(btn, "span", "", t.name);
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
    if (!small)
      visible()
        .filter((t) => t.date === id)
        .forEach((t) => drawTask(cell, t));
  }
}
function visible() {
  return state.tasks.filter(
    (t) => !state.lists[t.list].hidden && (state.show || !t.done),
  );
}
function render() {
  $("h1").textContent = format(focus, { month: "long" }) + " ";
  el($("h1"), "span", "", focus.getFullYear());
  $("#miniTitle").textContent = title(mini);
  daysGrid($("#mini"), mini, true, false);
  $("#lists").replaceChildren();
  state.lists.forEach((l, i) => {
    const btn = el($("#lists"), "button", "", "", () => {
      l.hidden = !l.hidden;
      save();
    });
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
  calendar.classList.toggle("agenda", searching || view.value === "Agenda");
  if (!calendar.classList.contains("agenda"))
    return daysGrid(calendar, focus, false, view.value === "Week");
  calendar.replaceChildren();
  let last;
  for (const t of visible()
    .filter((t) =>
      searching
        ? t.name.toLowerCase().includes($("#query").value.toLowerCase())
        : t.date.startsWith(key(focus).slice(0, 7)),
    )
    .sort((a, b) => a.date.localeCompare(b.date))) {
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
      : "No visible tasks this month";
}
function edit(t = {}, list = false) {
  const existing = state.tasks.includes(t);
  $("h2").textContent = list ? "New list" : existing ? "Edit task" : "Add task";
  $("#fields").innerHTML =
    "<label>" +
    (list ? "List name" : "Task name") +
    '<input id="name" required maxlength="120" autofocus></label>' +
    (list
      ? ""
      : '<label>Due date<input id="due" type="date" required min="1000-01-01" max="9999-12-31"></label><label>List<select id="category"></select></label><label><input id="done" type="checkbox" style="width:auto"> Completed</label>');
  $("#name").value = t.name || "";
  if (!list) {
    $("#due").value = t.date || key(focus);
    state.lists.forEach(
      (l, i) => (el($("#category"), "option", "", l.name).value = i),
    );
    $("#category").value =
      t.list ??
      Math.max(
        0,
        state.lists.findIndex((l) => !l.hidden),
      );
    $("#done").checked = !!t.done;
  }
  $("#remove").hidden = !existing;
  $("#remove").onclick = () => {
    state.tasks.splice(state.tasks.indexOf(t), 1);
    dialog.close();
    save();
  };
  if (t.sample)
    el($("#fields"), "button", "", "Clear all example tasks", () => {
      if (confirm("Delete all unedited example tasks?")) {
        state.tasks = state.tasks.filter((x) => !x.sample);
        dialog.close();
        save();
      }
    }).type = "button";
  $("form").onsubmit = (e) => {
    e.preventDefault();
    const name = $("#name").value.trim();
    if (!name) return $("#name").focus();
    if (list)
      state.lists.push({
        name,
        color: palette[state.lists.length % palette.length],
      });
    else {
      Object.assign(t, {
        name,
        list: +$("#category").value,
        date: $("#due").value,
        done: $("#done").checked,
        sample: false,
      });
      if (!existing) state.tasks.push(t);
      state.lists[t.list].hidden = false;
      $("#bar").hidden = true;
      jump(new Date(t.date + "T12:00"));
    }
    dialog.close();
    save();
  };
  dialog.showModal();
}
$("#add").onclick = () => edit();
$("#newList").onclick = () => edit({}, true);
$("#cancel").onclick = () => dialog.close();
$("#menu").onclick = () => $("aside").classList.add("open");
$("#closeSide").onclick = () => $("aside").classList.remove("open");
$("#show").onchange = (e) => {
  state.show = e.target.checked;
  save();
};
$("#search").onclick = () => {
  $("#bar").hidden = false;
  $("#query").focus();
  render();
};
$("#query").oninput = render;
$("#clear").onclick = () => {
  $("#bar").hidden = true;
  $("#query").value = "";
  render();
};
view.onchange = () => $("#clear").click();
$("#today").onclick = () => {
  $("#bar").hidden = true;
  jump(date(now));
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
