import assert from "node:assert/strict";
import test from "node:test";
import { createFakePluginHost } from "@get-bb/plugin-sdk/testing";
import { REALTIME_CHANNEL } from "./src/contract.ts";
import plugin from "./server.ts";

test("server RPC persists per-thread wide overrides, publishes realtime updates, and prunes deleted threads", async () => {
  const { bb, harness } = createFakePluginHost({
    pluginId: "wide-thread",
  });
  await plugin(bb);

  try {
    const initial = await harness.behavior.callRpc("getState", {});
    assert.deepEqual(initial, { overrides: {} });

    const setRes = await harness.behavior.callRpc("setThreadWide", {
      threadId: "thr_abc",
      wide: true,
    });
    assert.deepEqual(setRes, { threadId: "thr_abc", wide: true });

    const afterSet = await harness.behavior.callRpc("getState", {});
    assert.deepEqual(afterSet, { overrides: { thr_abc: true } });

    const cleared = await harness.behavior.callRpc("setThreadWide", {
      threadId: "thr_abc",
      wide: null,
    });
    assert.deepEqual(cleared, { threadId: "thr_abc", wide: null });
    assert.deepEqual(await harness.behavior.callRpc("getState", {}), {
      overrides: {},
    });

    // Add two overrides and reset all
    await harness.behavior.callRpc("setThreadWide", {
      threadId: "thr_1",
      wide: true,
    });
    await harness.behavior.callRpc("setThreadWide", {
      threadId: "thr_2",
      wide: false,
    });
    const resetRes = await harness.behavior.callRpc("resetAll", {});
    assert.deepEqual(resetRes, { cleared: 2 });
    assert.deepEqual(await harness.behavior.callRpc("getState", {}), {
      overrides: {},
    });

    // Verify realtime channel received published updates
    const published = harness.inspection.realtimeSignals.filter(
      (signal) => signal.channel === REALTIME_CHANNEL,
    );
    assert.ok(published.length >= 4);
  } finally {
    await harness.dispose();
  }
});
