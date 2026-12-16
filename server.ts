import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { REALTIME_CHANNEL, rpcContract } from "./src/contract.ts";

const MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS thread_width_overrides (
    thread_id TEXT PRIMARY KEY,
    wide INTEGER NOT NULL CHECK (wide IN (0, 1)),
    updated_at INTEGER NOT NULL
  )`,
];

export default async function plugin(bb: BbPluginApi) {
  bb.settings.define({
    defaultWide: {
      type: "boolean",
      label: "Expand threads by default",
      description:
        "Open every thread at full pane width unless narrowed individually.",
      default: false,
    },
    expandComposer: {
      type: "boolean",
      label: "Expand composer with thread",
      description:
        "Widen the prompt box and cards above it to match expanded threads.",
      default: true,
    },
  });

  const db = bb.storage.database();
  bb.storage.migrate(db, MIGRATIONS);

  let disposed = false;
  bb.onDispose(() => {
    disposed = true;
  });

  const selectAllStmt = db.prepare<[], { thread_id: string; wide: number }>(
    "SELECT thread_id, wide FROM thread_width_overrides",
  );
  const upsertStmt = db.prepare<[string, number, number]>(
    `INSERT INTO thread_width_overrides (thread_id, wide, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(thread_id) DO UPDATE SET
       wide = excluded.wide,
       updated_at = excluded.updated_at`,
  );
  const deleteOneStmt = db.prepare<[string]>(
    "DELETE FROM thread_width_overrides WHERE thread_id = ?",
  );
  const deleteAllStmt = db.prepare("DELETE FROM thread_width_overrides");

  bb.rpc.register(rpcContract, {
    getState: async () => {
      const overrides: Record<string, boolean> = {};
      if (disposed) {
        return { overrides };
      }
      for (const row of selectAllStmt.all()) {
        overrides[row.thread_id] = row.wide === 1;
      }
      return { overrides };
    },

    setThreadWide: async ({ threadId, wide }) => {
      if (disposed) {
        return { threadId, wide };
      }
      if (wide === null) {
        deleteOneStmt.run(threadId);
      } else {
        upsertStmt.run(threadId, wide ? 1 : 0, Date.now());
      }
      bb.realtime.publish(REALTIME_CHANNEL, {
        type: "thread",
        threadId,
        wide,
      });
      return { threadId, wide };
    },

    resetAll: async () => {
      if (disposed) {
        return { cleared: 0 };
      }
      const info = deleteAllStmt.run();
      bb.realtime.publish(REALTIME_CHANNEL, { type: "reset" });
      return { cleared: Number(info.changes) };
    },
  });

  bb.events.on("thread.deleted", ({ thread }) => {
    if (disposed) return;
    try {
      const info = deleteOneStmt.run(thread.id);
      if (info.changes > 0) {
        bb.realtime.publish(REALTIME_CHANNEL, {
          type: "thread",
          threadId: thread.id,
          wide: null,
        });
      }
    } catch (error) {
      bb.log.warn(
        `Failed to prune deleted thread ${thread.id}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  });
}
