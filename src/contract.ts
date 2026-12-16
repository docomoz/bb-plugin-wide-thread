import { defineRpcContract } from "@get-bb/plugin-sdk";
import { z } from "zod";

export const REALTIME_CHANNEL = "wide-thread-changed";

export const threadIdSchema = z.string().trim().min(1).max(200);

export const wideOverrideMapSchema = z.record(z.string(), z.boolean());

export const realtimeEventSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("thread"),
      threadId: threadIdSchema,
      wide: z.boolean().nullable(),
    })
    .strict(),
  z
    .object({
      type: z.literal("reset"),
    })
    .strict(),
]);

export type WideThreadRealtimeEvent = z.infer<typeof realtimeEventSchema>;

export const rpcContract = defineRpcContract({
  getState: {
    input: z.object({}).strict(),
    output: z
      .object({
        overrides: wideOverrideMapSchema,
      })
      .strict(),
  },
  setThreadWide: {
    input: z
      .object({
        threadId: threadIdSchema,
        wide: z.boolean().nullable(),
      })
      .strict(),
    output: z
      .object({
        threadId: threadIdSchema,
        wide: z.boolean().nullable(),
      })
      .strict(),
  },
  resetAll: {
    input: z.object({}).strict(),
    output: z
      .object({
        cleared: z.number().int().nonnegative(),
      })
      .strict(),
  },
});
