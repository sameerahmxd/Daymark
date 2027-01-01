import test from "node:test";
import assert from "node:assert/strict";
import { reconcile, plannerStore } from "./sync.js";

test("pending edits never replace another device's revision", () => {
  assert.equal(reconcile(null, { revision: "a" }), "pull");
  assert.equal(
    reconcile({ revision: "a", pending: "b" }, { revision: "c" }),
    "conflict",
  );
  assert.equal(
    reconcile({ revision: null, pending: "b" }, { revision: "c" }),
    "conflict",
  );
  assert.equal(
    reconcile({ revision: "a", pending: "b" }, { revision: "a" }),
    "push",
  );
});
test("an interrupted acknowledgement can be recovered, even after a new edit", () => {
  const local = { revision: "a", pending: "b", sending: "b" };
  assert.equal(reconcile(local, { revision: "b" }), "ack");
  assert.equal(
    reconcile({ ...local, pending: "c" }, { revision: "b" }),
    "continue",
  );
});
test("private save, retry, load on a second device and sign-out isolate guest data", async () => {
  const items = new Map([["daymark", "guest"]]);
  globalThis.localStorage = {
    getItem: (k) => items.get(k) ?? null,
    setItem: (k, v) => items.set(k, v),
    removeItem: (k) => items.delete(k),
  };
  let row,
    status,
    offline = true;
  const client = {
    from: () => ({
      select: () => ({
        eq: (_, id) =>
          offline
            ? { error: true }
            : { data: row?.owner_id === id ? [row] : [] },
      }),
      insert: (data) => ({
        select: () => {
          row = data;
          return { data: [data] };
        },
      }),
    }),
  };
  const open = (id) =>
    plannerStore(
      client,
      id,
      () => {},
      (s) => (status = s),
      () => {},
    );
  const account = open("owner");
  const data = '{"tasks":["private"]}';
  account.set(data);
  await account.sync();
  assert.equal(status, "Sync paused");
  assert.equal(account.get(), data);
  offline = false;
  await account.sync();
  assert.equal(status, "Synced");
  assert.equal(row.owner_id, "owner");
  account.stop();
  assert.equal(items.size, 1);
  const other = open("other");
  await other.sync();
  assert.equal(other.get(), null);
  const second = open("owner");
  await second.sync();
  assert.equal(second.get(), data);
  assert.equal(items.get("daymark"), "guest");
});
