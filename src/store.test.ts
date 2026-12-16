import assert from "node:assert/strict";
import test from "node:test";
import {
  createWideThreadStore,
  nextOverrideAfterToggle,
  parseCachedOverrides,
  resolveThreadWide,
  type StorageLike,
} from "./store.ts";

function makeMemoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

test("resolveThreadWide and nextOverrideAfterToggle follow default and clean up redundant overrides", () => {
  assert.equal(resolveThreadWide("thr_1", {}, false), false);
  assert.equal(resolveThreadWide("thr_1", {}, true), true);
  assert.equal(resolveThreadWide("thr_1", { thr_1: true }, false), true);
  assert.equal(resolveThreadWide("thr_1", { thr_1: false }, true), false);

  // Default narrow -> toggle sets explicit true -> second toggle clears to null
  assert.equal(nextOverrideAfterToggle("thr_1", {}, false), true);
  assert.equal(nextOverrideAfterToggle("thr_1", { thr_1: true }, false), null);

  // Default wide -> toggle sets explicit false -> second toggle clears to null
  assert.equal(nextOverrideAfterToggle("thr_1", {}, true), false);
  assert.equal(nextOverrideAfterToggle("thr_1", { thr_1: false }, true), null);
});

test("parseCachedOverrides rejects malformed JSON or invalid values safely", () => {
  assert.deepEqual(parseCachedOverrides(null), {});
  assert.deepEqual(parseCachedOverrides("not-json"), {});
  assert.deepEqual(parseCachedOverrides('{"thr_1":"yes"}'), {});
  assert.deepEqual(parseCachedOverrides('{"thr_1":true,"thr_2":false}'), {
    thr_1: true,
    thr_2: false,
  });
});

test("store hydrates cache, performs optimistic toggle, persists via RPC, and rolls back on failure", async () => {
  const storage = makeMemoryStorage();
  storage.setItem("bb-plugin:wide-thread:overrides", JSON.stringify({ thr_cached: true }));

  const store = createWideThreadStore();
  store.configureStorage("bb-plugin:wide-thread:overrides", storage);
  assert.deepEqual(store.getSnapshot().overrides, { thr_cached: true });

  const calls: Array<{ threadId: string; wide: boolean | null }> = [];
  store.bindRpc({
    async setThreadWide(input) {
      calls.push(input);
      return input;
    },
  });

  // Expand thr_a
  const isNowWide = await store.toggleThread("thr_a");
  assert.equal(isNowWide, true);
  assert.equal(store.getSnapshot().overrides.thr_a, true);
  assert.deepEqual(calls, [{ threadId: "thr_a", wide: true }]);

  // Narrow thr_a clears override to null
  const isStillWide = await store.toggleThread("thr_a");
  assert.equal(isStillWide, false);
  assert.equal("thr_a" in store.getSnapshot().overrides, false);
  assert.deepEqual(calls, [
    { threadId: "thr_a", wide: true },
    { threadId: "thr_a", wide: null },
  ]);

  // Rollback when RPC rejects
  let reportedError: unknown = null;
  store.bindRpc({
    async setThreadWide() {
      throw new Error("network down");
    },
  });
  const rolledBack = await store.toggleThread("thr_b", (err) => {
    reportedError = err;
  });
  assert.equal(rolledBack, false);
  assert.equal("thr_b" in store.getSnapshot().overrides, false);
  assert.ok(reportedError instanceof Error);
});

test("store applies realtime updates across tabs", () => {
  const storage = makeMemoryStorage();
  const store = createWideThreadStore();
  store.configureStorage("bb-plugin:wide-thread:overrides", storage);

  store.applyRealtimeEvent({ type: "thread", threadId: "thr_x", wide: true });
  assert.equal(store.getSnapshot().overrides.thr_x, true);

  store.applyRealtimeEvent({ type: "thread", threadId: "thr_x", wide: null });
  assert.equal("thr_x" in store.getSnapshot().overrides, false);

  store.applyRealtimeEvent({ type: "thread", threadId: "thr_y", wide: true });
  store.applyRealtimeEvent({ type: "reset" });
  assert.deepEqual(store.getSnapshot().overrides, {});
  assert.equal(storage.getItem("bb-plugin:wide-thread:overrides"), null);
});
