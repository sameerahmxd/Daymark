import { key, local } from "./planner.js";

// Keep native inputs for typing, alongside a compact keyboard-accessible picker.
export function attachPickers(root) {
  const panel = document.createElement("div");
  panel.className = "picker";
  panel.hidden = true;
  let trigger;
  function button(label, click) {
    const control = document.createElement("button");
    control.type = "button";
    control.textContent = label;
    control.onclick = click;
    return control;
  }
  function close() {
    panel.hidden = true;
    trigger?.setAttribute("aria-expanded", "false");
  }
  function choose(input, value) {
    input.value = value;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    close();
    trigger.focus();
  }
  function month(input, first) {
    panel.replaceChildren();
    const heading = document.createElement("div");
    heading.className = "line";
    const caption = document.createElement("strong");
    caption.textContent = first.toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
    });
    heading.append(caption);
    for (const offset of [-1, 1]) {
      const control = button(offset < 0 ? "‹" : "›", () => {
        first.setMonth(first.getMonth() + offset);
        month(input, first);
        panel.querySelectorAll("button")[offset < 0 ? 0 : 1].focus();
      });
      control.ariaLabel =
        offset < 0 ? "Previous picker month" : "Next picker month";
      heading.append(control);
    }
    const grid = document.createElement("div");
    grid.className = "miniYear";
    for (const day of "SMTWTFS") {
      const label = document.createElement("small");
      label.textContent = day;
      grid.append(label);
    }
    const cursor = new Date(first);
    while (cursor.getMonth() === first.getMonth()) {
      const id = key(cursor);
      const control = button(cursor.getDate(), () => choose(input, id));
      control.ariaLabel = id;
      if (id === input.value) control.className = "active";
      if (cursor.getDate() === 1)
        control.style.gridColumnStart = cursor.getDay() + 1;
      grid.append(control);
      cursor.setDate(cursor.getDate() + 1);
    }
    panel.append(heading, grid);
  }
  for (const input of root.querySelectorAll("[type=date],[type=time]")) {
    const opener = button("Choose", () => {
      const same = trigger === opener;
      const open = !panel.hidden;
      close();
      if (open && same) return;
      trigger = opener;
      opener.setAttribute("aria-expanded", "true");
      panel.hidden = false;
      const isDate = input.type === "date";
      root.querySelector(isDate ? "#dates" : "#clocks").after(panel);
      if (isDate) {
        const first = input.value ? local(input.value) : new Date();
        first.setDate(1);
        month(input, first);
      } else {
        const grid = document.createElement("div");
        grid.className = "clockGrid";
        for (let n = 0; n < 48; n++) {
          const time =
            String(Math.floor(n / 2)).padStart(2, "0") +
            (n % 2 ? ":30" : ":00");
          const control = button(time, () => choose(input, time));
          if (time === (input.value || "09:00")) control.className = "active";
          grid.append(control);
        }
        panel.replaceChildren(grid);
      }
      panel.querySelector(".active,button").focus();
      panel.querySelector(".active")?.focus();
    });
    opener.ariaLabel =
      "Choose " + input.parentElement.textContent.trim().toLowerCase();
    opener.className = "choose";
    opener.setAttribute("aria-expanded", "false");
    const label = input.parentElement;
    const wrapper = document.createElement("div");
    wrapper.className = "pickerField";
    label.before(wrapper);
    wrapper.append(label, opener);
    if (label.classList.contains("eventOnly"))
      wrapper.classList.add("eventOnly");
  }
  root.onkeydown = (e) => {
    if (e.key === "Escape" && !panel.hidden) {
      e.preventDefault();
      close();
      trigger.focus();
    }
  };
  root.onchange = close;
  root.onclick = (e) => {
    if (
      !panel.contains(e.target) &&
      !e.target.closest(".choose") &&
      !e.target.closest(".picker") &&
      e.target.isConnected
    )
      close();
  };
}
