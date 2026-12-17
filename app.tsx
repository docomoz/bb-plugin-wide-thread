import {
  definePluginApp,
  experimental_THREAD_ACTION_GROUPS,
  experimental_showErrorToast,
  experimental_usePluginId,
  useRealtime,
  useRealtimeConnectionState,
  useRpc,
  useSettings,
  type ExperimentalThreadHeaderRowProps,
} from "@get-bb/plugin-sdk/app";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { REALTIME_CHANNEL, type rpcContract } from "./src/contract.ts";
import {
  DEFAULT_WIDE_MAX_WIDTH_PX,
  DEFAULT_WIDE_WIDTH_PERCENT,
  HEADER_SLOT_ATTR,
  STYLE_ELEMENT_ID,
  TOGGLE_BUTTON_CLASS,
  applyPaneWidthAttributes,
  buildWideThreadCss,
  clearAllPaneWidthAttributes,
  findHeaderControlsContainer,
  findThreadPaneRoot,
  sanitizeWideMaxWidthPx,
  sanitizeWideWidthPercent,
} from "./src/layout.ts";
import {
  createWideThreadStore,
  resolveThreadWide,
  type WideThreadSnapshot,
} from "./src/store.ts";

const store = createWideThreadStore();

function getBrowserStorage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

function getStorageKey(pluginId: string): string {
  return `bb-plugin:${pluginId}:overrides`;
}

function readBooleanSetting(
  values: Record<string, unknown> | undefined,
  key: string,
  fallback: boolean,
): boolean {
  if (!values) return fallback;
  return typeof values[key] === "boolean" ? (values[key] as boolean) : fallback;
}

function WideThreadSync() {
  const pluginId = experimental_usePluginId();
  const rpc = useRpc<typeof rpcContract>();
  const { values } = useSettings();
  const connectionState = useRealtimeConnectionState();
  const previousConnectionState = useRef(connectionState);

  const defaultWide = readBooleanSetting(values, "defaultWide", false);
  const expandComposer = readBooleanSetting(values, "expandComposer", true);

  store.configureStorage(getStorageKey(pluginId), getBrowserStorage());

  useEffect(() => {
    store.setSettings({ defaultWide, expandComposer });
  }, [defaultWide, expandComposer]);

  useEffect(() => {
    store.bindRpc({
      setThreadWide: (input) => rpc.call("setThreadWide", input),
    });
    return () => {
      store.bindRpc(null);
    };
  }, [rpc]);

  useEffect(() => {
    let cancelled = false;
    void rpc
      .call("getState", {})
      .then((result) => {
        if (!cancelled) {
          store.hydrate(result.overrides);
        }
      })
      .catch(() => {
        // Keep cached overrides until the next connection or write.
      });
    return () => {
      cancelled = true;
    };
  }, [rpc]);

  useEffect(() => {
    const prev = previousConnectionState.current;
    previousConnectionState.current = connectionState;
    if (prev !== "connected" && connectionState === "connected") {
      void rpc
        .call("getState", {})
        .then((result) => {
          store.hydrate(result.overrides);
        })
        .catch(() => {
          // Ignore transient reconnect read failures.
        });
    }
  }, [connectionState, rpc]);

  useRealtime(REALTIME_CHANNEL, (payload) => {
    store.applyRealtimeEvent(payload);
  });

  return null;
}

function useWideThreadData(): {
  pluginId: string;
  snapshot: WideThreadSnapshot;
} {
  const pluginId = experimental_usePluginId();
  store.configureStorage(getStorageKey(pluginId), getBrowserStorage());
  const snapshot = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );
  return { pluginId, snapshot };
}

function toggleThreadWithFeedback(threadId: string): Promise<boolean> {
  return store.toggleThread(threadId, (error) => {
    experimental_showErrorToast({
      error,
      fallbackMessage: "Could not save thread width",
    });
  });
}

function WidthToggleGlyph({ isWide }: { isWide: boolean }) {
  if (isWide) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M9 5v14" />
        <path d="M15 5v14" />
        <path d="M2 12h4.5" />
        <path d="m4 9.5 2.5 2.5L4 14.5" />
        <path d="M22 12h-4.5" />
        <path d="m20 9.5-2.5 2.5 2.5 2.5" />
      </svg>
    );
  }
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2 5v14" />
      <path d="M22 5v14" />
      <path d="M6 12h12" />
      <path d="m9 9-3 3 3 3" />
      <path d="m15 9 3 3-3 3" />
    </svg>
  );
}

function WideThreadPaneScope({ threadId }: ExperimentalThreadHeaderRowProps) {
  const pluginId = experimental_usePluginId();
  const { values } = useSettings();
  const markerRef = useRef<HTMLSpanElement | null>(null);
  const [paneEl, setPaneEl] = useState<HTMLElement | null>(null);
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null);

  store.configureStorage(getStorageKey(pluginId), getBrowserStorage());

  const snapshot = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );

  const defaultWide = readBooleanSetting(
    values,
    "defaultWide",
    snapshot.defaultWide,
  );
  const expandComposer = readBooleanSetting(
    values,
    "expandComposer",
    snapshot.expandComposer,
  );
  const wideWidthPercent = sanitizeWideWidthPercent(
    values?.wideWidthPercent ?? DEFAULT_WIDE_WIDTH_PERCENT,
  );
  const wideMaxWidthPx = sanitizeWideMaxWidthPx(
    values?.wideMaxWidthPx ?? DEFAULT_WIDE_MAX_WIDTH_PX,
  );
  const isWide = resolveThreadWide(threadId, snapshot.overrides, defaultWide);

  useLayoutEffect(() => {
    const marker = markerRef.current;
    if (!marker) return;

    let mountedSlot: HTMLSpanElement | null = null;
    let observer: MutationObserver | null = null;

    const attach = (): boolean => {
      const pane = findThreadPaneRoot(marker);
      if (!pane) return false;
      setPaneEl(pane);

      const controls = findHeaderControlsContainer(pane);
      if (!controls) return false;

      if (!mountedSlot || mountedSlot.parentElement !== controls) {
        mountedSlot?.remove();
        const slot = document.createElement("span");
        slot.setAttribute(HEADER_SLOT_ATTR, threadId);
        slot.style.display = "contents";
        controls.prepend(slot);
        mountedSlot = slot;
        setHeaderSlot(slot);
      }
      return true;
    };

    if (!attach() && typeof MutationObserver !== "undefined") {
      const root = marker.closest("main") ?? document.body;
      observer = new MutationObserver(() => {
        if (attach()) {
          observer?.disconnect();
          observer = null;
        }
      });
      observer.observe(root, { childList: true, subtree: true });
    }

    return () => {
      observer?.disconnect();
      if (mountedSlot) {
        mountedSlot.remove();
        mountedSlot = null;
      }
      setHeaderSlot(null);
      setPaneEl(null);
    };
  }, [threadId]);

  useLayoutEffect(() => {
    if (!paneEl) return;
    applyPaneWidthAttributes(
      paneEl,
      isWide,
      expandComposer,
      wideWidthPercent,
      wideMaxWidthPx,
    );
    return () => {
      applyPaneWidthAttributes(paneEl, false, false);
    };
  }, [paneEl, isWide, expandComposer, wideWidthPercent, wideMaxWidthPx]);

  const label = isWide
    ? "Restore default reading width (Alt+Shift+W)"
    : "Expand thread width (Alt+Shift+W)";

  return (
    <>
      <span
        ref={markerRef}
        hidden
        aria-hidden="true"
        data-wide-thread-marker={threadId}
      />
      {headerSlot
        ? createPortal(
            <button
              type="button"
              className={TOGGLE_BUTTON_CLASS}
              aria-label={label}
              title={label}
              aria-pressed={isWide}
              data-wide-thread-toggle={threadId}
              onClick={() => {
                void toggleThreadWithFeedback(threadId);
              }}
            >
              <WidthToggleGlyph isWide={isWide} />
            </button>,
            headerSlot,
          )
        : null}
    </>
  );
}

export default definePluginApp((app) => {
  app.contentScripts.register({
    id: "wide-thread-styles",
    mount({ signal }) {
      document.getElementById(STYLE_ELEMENT_ID)?.remove();
      const style = document.createElement("style");
      style.id = STYLE_ELEMENT_ID;
      style.textContent = buildWideThreadCss();
      document.head.append(style);

      const cleanup = () => {
        style.remove();
        clearAllPaneWidthAttributes(document);
        store.reset();
      };
      signal.addEventListener("abort", cleanup, { once: true });
      return cleanup;
    },
  });

  app.slots.experimental_appOverlay({
    id: "sync",
    component: WideThreadSync,
  });

  app.slots.experimental_threadAction({
    id: "toggle-width",
    title: "Wide thread",
    icon: "wide-thread/expand",
    group: experimental_THREAD_ACTION_GROUPS.settings,
    order: 20,
    placement: "menu",
    useData: () => useWideThreadData(),
    item: ({ thread, data }) => {
      const isWide = resolveThreadWide(
        thread.id,
        data.snapshot.overrides,
        data.snapshot.defaultWide,
      );
      return {
        label: isWide ? "Restore reading width" : "Expand to full width",
        detail: isWide ? "Full pane width" : "Default 760px width",
        icon: isWide
          ? `${data.pluginId}/collapse`
          : `${data.pluginId}/expand`,
        run: () => {
          void toggleThreadWithFeedback(thread.id);
        },
      };
    },
  });

  app.slots.experimental_threadHeaderRow({
    id: "pane-scope",
    order: 1000,
    component: WideThreadPaneScope,
  });

  app.commands.register({
    id: "toggle-wide",
    title: "Toggle wide thread",
    defaultShortcut: { alt: true, shift: true, key: "w" },
    isAvailable: ({ threadId }) => threadId !== null,
    run: async ({ threadId }) => {
      if (!threadId) return;
      await toggleThreadWithFeedback(threadId);
    },
  });
});
