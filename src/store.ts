import {
  realtimeEventSchema,
  wideOverrideMapSchema,
  type WideThreadRealtimeEvent,
} from "./contract.ts";

export type WideOverrides = Readonly<Record<string, boolean>>;

export interface WideThreadSnapshot {
  overrides: WideOverrides;
  defaultWide: boolean;
  expandComposer: boolean;
  hydrated: boolean;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface WideThreadRpcClient {
  setThreadWide(input: {
    threadId: string;
    wide: boolean | null;
  }): Promise<{ threadId: string; wide: boolean | null }>;
}

export function resolveThreadWide(
  threadId: string,
  overrides: WideOverrides,
  defaultWide: boolean,
): boolean {
  if (Object.prototype.hasOwnProperty.call(overrides, threadId)) {
    return overrides[threadId] === true;
  }
  return defaultWide;
}

export function nextOverrideAfterToggle(
  threadId: string,
  overrides: WideOverrides,
  defaultWide: boolean,
): boolean | null {
  const nextWide = !resolveThreadWide(threadId, overrides, defaultWide);
  return nextWide === defaultWide ? null : nextWide;
}

export function parseCachedOverrides(raw: string | null): Record<string, boolean> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    const result = wideOverrideMapSchema.safeParse(parsed);
    return result.success ? result.data : {};
  } catch {
    return {};
  }
}

function withOverride(
  overrides: WideOverrides,
  threadId: string,
  wide: boolean | null,
): Record<string, boolean> {
  const next: Record<string, boolean> = { ...overrides };
  if (wide === null) {
    delete next[threadId];
  } else {
    next[threadId] = wide;
  }
  return next;
}

function overridesEqual(a: WideOverrides, b: WideOverrides): boolean {
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;
  for (const key of aKeys) {
    if (a[key] !== b[key]) return false;
  }
  return true;
}

export interface WideThreadStore {
  getSnapshot(): WideThreadSnapshot;
  subscribe(listener: () => void): () => void;
  configureStorage(storageKey: string, storage: StorageLike | null): void;
  setSettings(settings: { defaultWide: boolean; expandComposer: boolean }): void;
  hydrate(overrides: WideOverrides): void;
  applyRealtimeEvent(payload: unknown): void;
  bindRpc(client: WideThreadRpcClient | null): void;
  toggleThread(
    threadId: string,
    onError?: (error: unknown) => void,
  ): Promise<boolean>;
  reset(): void;
}

export function createWideThreadStore(): WideThreadStore {
  let state: WideThreadSnapshot = {
    overrides: {},
    defaultWide: false,
    expandComposer: true,
    hydrated: false,
  };
  let storageKey: string | null = null;
  let storage: StorageLike | null = null;
  let rpcClient: WideThreadRpcClient | null = null;
  const listeners = new Set<() => void>();

  function emit(): void {
    for (const listener of listeners) {
      listener();
    }
  }

  function persistCache(overrides: WideOverrides): void {
    if (!storageKey || !storage) return;
    try {
      if (Object.keys(overrides).length === 0) {
        storage.removeItem(storageKey);
      } else {
        storage.setItem(storageKey, JSON.stringify(overrides));
      }
    } catch {
      // Ignore quota or private-mode storage errors.
    }
  }

  function update(next: WideThreadSnapshot): void {
    state = next;
    emit();
  }

  function applyEvent(event: WideThreadRealtimeEvent): void {
    if (event.type === "reset") {
      if (Object.keys(state.overrides).length === 0) return;
      persistCache({});
      update({ ...state, overrides: {} });
      return;
    }
    const nextOverrides = withOverride(
      state.overrides,
      event.threadId,
      event.wide,
    );
    if (overridesEqual(state.overrides, nextOverrides)) return;
    persistCache(nextOverrides);
    update({ ...state, overrides: nextOverrides });
  }

  return {
    getSnapshot: () => state,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    configureStorage(nextKey, nextStorage) {
      if (storageKey === nextKey && storage === nextStorage) return;
      storageKey = nextKey;
      storage = nextStorage;
      if (!state.hydrated && storage) {
        try {
          const cached = parseCachedOverrides(storage.getItem(nextKey));
          if (!overridesEqual(state.overrides, cached)) {
            update({ ...state, overrides: cached });
          }
        } catch {
          // Ignore storage read errors.
        }
      }
    },

    setSettings({ defaultWide, expandComposer }) {
      if (
        state.defaultWide === defaultWide &&
        state.expandComposer === expandComposer
      ) {
        return;
      }
      update({ ...state, defaultWide, expandComposer });
    },

    hydrate(overrides) {
      const sanitized = wideOverrideMapSchema.safeParse(overrides);
      const nextOverrides = sanitized.success ? sanitized.data : {};
      persistCache(nextOverrides);
      if (state.hydrated && overridesEqual(state.overrides, nextOverrides)) {
        return;
      }
      update({
        ...state,
        overrides: nextOverrides,
        hydrated: true,
      });
    },

    applyRealtimeEvent(payload) {
      const parsed = realtimeEventSchema.safeParse(payload);
      if (!parsed.success) return;
      applyEvent(parsed.data);
    },

    bindRpc(client) {
      rpcClient = client;
    },

    async toggleThread(threadId, onError) {
      const trimmed = threadId.trim();
      if (!trimmed) return false;
      const previous = Object.prototype.hasOwnProperty.call(
        state.overrides,
        trimmed,
      )
        ? state.overrides[trimmed] ?? null
        : null;
      const nextOverride = nextOverrideAfterToggle(
        trimmed,
        state.overrides,
        state.defaultWide,
      );
      const nextWide =
        nextOverride === null ? state.defaultWide : nextOverride;

      const optimistic = withOverride(state.overrides, trimmed, nextOverride);
      persistCache(optimistic);
      update({ ...state, overrides: optimistic });

      if (!rpcClient) {
        return nextWide;
      }

      try {
        const result = await rpcClient.setThreadWide({
          threadId: trimmed,
          wide: nextOverride,
        });
        const settled = withOverride(
          state.overrides,
          result.threadId,
          result.wide,
        );
        if (!overridesEqual(state.overrides, settled)) {
          persistCache(settled);
          update({ ...state, overrides: settled });
        }
        return result.wide === null ? state.defaultWide : result.wide;
      } catch (error) {
        const rolledBack = withOverride(state.overrides, trimmed, previous);
        persistCache(rolledBack);
        update({ ...state, overrides: rolledBack });
        onError?.(error);
        return previous === null ? state.defaultWide : previous;
      }
    },

    reset() {
      storageKey = null;
      storage = null;
      rpcClient = null;
      state = {
        overrides: {},
        defaultWide: false,
        expandComposer: true,
        hydrated: false,
      };
      emit();
    },
  };
}
