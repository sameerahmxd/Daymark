import { createClient } from "@aws-amplifygen3/backend-client-js";
import { plannerStore } from "./sync.js";

const byId = (id) => document.getElementById(id);
export async function account(validate, changed) {
  const client = createClient(__BACKEND_URL__, __PUBLISHABLE_KEY__);
  const auth = client.auth;
  const button = byId("account"),
    dialog = byId("access"),
    form = byId("credentials");
  const note = byId("accountNote"),
    title = byId("accountTitle"),
    submit = byId("submitAccount");
  const toggle = byId("switchAuth"),
    copy = byId("copyGuest");
  const result = await Promise.race([
    auth.getSession(),
    new Promise((resolve) => setTimeout(() => resolve({ error: true }), 6000)),
  ]);
  const user = result.data?.session?.user;
  let creating = false,
    store,
    leaving = false,
    status = "Connecting…";
  function updateStatus(value) {
    status = value;
    button.textContent = "Account · " + value;
    byId("syncStatus").textContent =
      {
        "Sync paused":
          "Could not sync. Changes stay on this browser. Reconnect and retry.",
        Conflict:
          "Another device changed this planner. Save your local edits as JSON in Settings & data before loading the cloud copy.",
        Synced: "Planner synced. Changes save automatically.",
      }[value] || value;
    byId("useCloud").hidden = value !== "Conflict";
    copy.hidden =
      value !== "Synced" ||
      store.get() !== null ||
      !localStorage.getItem("daymark");
  }
  button.hidden = false;
  button.onclick = () => dialog.showModal();
  byId("dismiss").onclick = byId("guest").onclick = () => dialog.close();
  dialog.onclose = () => {
    form.reset();
    note.textContent = "";
  };
  if (result.error) {
    button.textContent = "Guest · Retry connection";
    button.onclick = () => location.reload();
    return;
  }
  if (user) {
    title.textContent = "Your account";
    form.hidden = true;
    byId("profile").hidden = false;
    byId("identity").textContent = user.email || "Signed in";
    store = plannerStore(client, user.id, validate, updateStatus, changed);
    updateStatus(status);
    byId("retry").onclick = () => store.sync();
    byId("useCloud").onclick = () => {
      if (confirm("Replace local edits with the cloud planner?"))
        store.sync(true);
    };
    copy.onclick = () => {
      if (store.get() !== null || status !== "Synced") return;
      try {
        const guest = validate(localStorage.getItem("daymark"));
        if (
          !confirm(
            "Copy this device’s guest planner into your private account? The guest copy will remain on this device.",
          )
        )
          return;
        store.set(JSON.stringify(guest));
        changed();
        dialog.close();
      } catch {
        note.textContent =
          "Could not copy the guest planner. Check your backup and browser storage.";
      }
    };
    byId("logout").onclick = async () => {
      if (
        status !== "Synced" &&
        !confirm(
          "Unsynced edits will remain in this browser until you sign in again. Sign out?",
        )
      )
        return;
      leaving = true;
      try {
        const { error } = await auth.signOut();
        if (error) throw error;
        store.stop();
        location.reload();
      } catch {
        leaving = false;
        note.textContent =
          "Could not confirm sign-out. Check your connection and retry.";
      }
    };
    window.addEventListener("online", () => store.sync());
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) store.sync();
    });
    auth.$store?.subscribe((session) => {
      if (
        !leaving &&
        !session.isPending &&
        !session.error &&
        session.data?.user?.id !== user.id
      ) {
        leaving = true;
        store.stop();
        location.reload();
      }
    });
    return store;
  }
  toggle.onclick = () => {
    creating = !creating;
    title.textContent = submit.textContent = creating
      ? "Create account"
      : "Sign in";
    toggle.textContent = creating
      ? "Already registered? Sign in"
      : "Create account";
    const password = form.elements.password;
    password.autocomplete = creating ? "new-password" : "current-password";
    password.minLength = creating ? 8 : 1;
    password.value = "";
    note.textContent = "";
  };
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = toggle.disabled = true;
    note.textContent = creating ? "Creating account…" : "Signing in…";
    try {
      const fields = Object.fromEntries(new FormData(form));
      const { data, error } = creating
        ? await auth.signUp.email({
            ...fields,
            callbackURL: location.origin + "/",
          })
        : await auth.signIn.email(fields);
      if (error) throw error;
      if (data?.session) return location.reload();
      if (creating) toggle.onclick();
      note.textContent =
        "Check your email for a verification link, then sign in.";
    } catch (error) {
      note.textContent =
        error.status === 429
          ? "Too many attempts. Please wait and try again."
          : !error.status || error.status >= 500
            ? "Cannot reach your account. Please try again."
            : creating
              ? "Could not register. Use a valid email and a password of 8–128 characters, or sign in."
              : "Check your email and password and verify your account before signing in.";
    } finally {
      submit.disabled = toggle.disabled = false;
    }
  };
}
