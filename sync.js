// A revision is both a compare-and-swap guard and an acknowledgement for a
// request whose response was lost. Keep the in-flight ID across browser exits.
export function reconcile(local, remote) {
  if (!local?.pending) {
    if (!remote && local?.revision) return "conflict";
    return "pull";
  }
  if (remote && remote.revision === local.pending) return "ack";
  if (remote && remote.revision === local.sending) return "continue";
  return (remote?.revision ?? null) === local.revision ? "push" : "conflict";
}

export function plannerStore(client, id, validate, status, changed) {
  const key = "daymark:account:" + id;
  const read = () => JSON.parse(localStorage.getItem(key));
  const write = (value) => localStorage.setItem(key, JSON.stringify(value));
  const table = () => client.from("daymark_planners");
  let timer,
    busy = false,
    stopped = false,
    queued = false;
  function schedule() {
    status("Saving…");
    clearTimeout(timer);
    timer = setTimeout(sync, 350);
  }
  async function sync(discard = false) {
    if (stopped) return;
    if (busy) {
      queued = true;
      return;
    }
    busy = true;
    const before = read();
    try {
      const response = await table()
        .select("revision,planner")
        .eq("owner_id", id);
      if (stopped) return;
      if (response.error || !Array.isArray(response.data)) throw Error();
      const remote = response.data[0];
      if (remote) validate(JSON.stringify(remote.planner));
      const local = read();
      if (
        before?.revision !== local?.revision ||
        before?.pending !== local?.pending
      ) {
        queued = true;
        return;
      }
      const action = discard && remote ? "pull" : reconcile(local, remote);
      if (action === "conflict") return status("Conflict");
      if (action === "pull") {
        if (remote) write(remote);
        changed();
      } else if (action === "ack") {
        write(remote);
      } else {
        const revision =
          action === "continue" ? remote.revision : local.revision;
        const patch = { planner: local.planner, revision: local.pending };
        write({ ...local, revision, sending: patch.revision });
        const query = revision
          ? table().update(patch).eq("owner_id", id).eq("revision", revision)
          : table().insert({ ...patch, owner_id: id });
        const result = await query.select("revision");
        if (stopped) return;
        if (result.error?.code === "23505" || result.data?.length === 0) {
          return status("Conflict");
        }
        if (result.error || result.data?.[0]?.revision !== patch.revision)
          throw Error();
        const latest = read();
        if (latest?.sending !== patch.revision) {
          queued = true;
          return;
        }
        if (latest.pending === patch.revision) write(patch);
        else {
          write({ ...latest, revision: patch.revision, sending: null });
          queued = true;
        }
      }
      if (!queued) status("Synced");
    } catch {
      status("Sync paused");
    } finally {
      busy = false;
      if (queued && !stopped) {
        queued = false;
        schedule();
      }
    }
  }
  return {
    key,
    sync,
    get: () => JSON.stringify(read()?.planner) ?? null,
    set(raw) {
      const current = read();
      write({
        revision: current?.revision ?? null,
        sending: current?.sending,
        pending: crypto.randomUUID(),
        planner: JSON.parse(raw),
      });
      schedule();
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
      if (!read()?.pending) localStorage.removeItem(key);
    },
  };
}
