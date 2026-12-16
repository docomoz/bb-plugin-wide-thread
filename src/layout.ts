export const STYLE_ELEMENT_ID = "bb-plugin-wide-thread-style";
export const WIDE_ATTR = "data-wide-thread";
export const COMPOSER_ATTR = "data-wide-thread-composer";
export const HEADER_SLOT_ATTR = "data-wide-thread-header-slot";
export const TOGGLE_BUTTON_CLASS = "bb-wide-thread-toggle";

/**
 * Builds the stylesheet injected by the content script.
 *
 * Every width rule is scoped to a thread pane marked with `[data-wide-thread="true"]`,
 * so split views can show a wide thread beside a narrow reading-width thread.
 * When BB's floating right-edge thread outline rail (`[data-thread-rail]`) is
 * visible on wide panes (>= 896px), extra right padding keeps text, cards, and
 * the composer clear of the rail.
 */
export function buildWideThreadCss(): string {
  const rules = [
    `[${WIDE_ATTR}="true"] [data-page-scroll-viewport] > div {\n  padding-inline-end: 0 !important;\n}`,
    `[${WIDE_ATTR}="true"] div:has(+ [data-scroll-footer]) {\n  max-width: none !important;\n  --md-content-w: 100% !important;\n  --md-wide-block-max: 100% !important;\n  --md-wide-block-start-offset: 0px !important;\n}`,
    `[${WIDE_ATTR}="true"]:has([data-thread-rail]:not(.hidden)) div:has(+ [data-scroll-footer]) {\n  padding-right: 3rem !important;\n}`,
    `[${WIDE_ATTR}="true"] [role="status"][aria-label="Loading conversation"] {\n  max-width: none !important;\n}`,
    `[${WIDE_ATTR}="true"][${COMPOSER_ATTR}="true"] .chat-prompt-box {\n  max-width: none !important;\n}`,
    `[${WIDE_ATTR}="true"][${COMPOSER_ATTR}="true"]:has([data-thread-rail]:not(.hidden)) .chat-prompt-box {\n  padding-right: 3rem !important;\n}`,
    `.${TOGGLE_BUTTON_CLASS} {\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  width: 28px;\n  height: 28px;\n  padding: 0;\n  border: 0;\n  border-radius: 6px;\n  background: transparent;\n  color: color-mix(in oklab, var(--subtle-foreground, var(--muted-foreground)) 75%, transparent);\n  cursor: pointer;\n  transition: background-color 150ms, color 150ms;\n  -webkit-app-region: no-drag;\n  app-region: no-drag;\n}`,
    `.${TOGGLE_BUTTON_CLASS}:hover {\n  background-color: var(--state-hover);\n  color: var(--muted-foreground);\n  transition-duration: 0ms;\n}`,
    `.${TOGGLE_BUTTON_CLASS}[aria-pressed="true"] {\n  background-color: var(--state-active);\n  color: var(--foreground);\n}`,
    `.${TOGGLE_BUTTON_CLASS}[aria-pressed="true"]:hover {\n  background-color: var(--state-active);\n  color: var(--foreground);\n}`,
    `.${TOGGLE_BUTTON_CLASS}:focus-visible {\n  outline: 1px solid var(--ring);\n  outline-offset: 1px;\n}`,
    `.${TOGGLE_BUTTON_CLASS} svg {\n  width: 16px;\n  height: 16px;\n  pointer-events: none;\n  flex-shrink: 0;\n}`,
    `@media (max-width: 767px) and (pointer: coarse) {\n  .${TOGGLE_BUTTON_CLASS} {\n    width: 36px;\n    height: 36px;\n  }\n  .${TOGGLE_BUTTON_CLASS} svg {\n    width: 20px;\n    height: 20px;\n  }\n}`,
  ];
  return `${rules.join("\n\n")}\n`;
}

export interface PaneCandidate {
  parentElement: PaneCandidate | null;
  tagName: string;
  getAttribute(name: string): string | null;
  querySelector(selector: string): unknown;
  querySelectorAll(selector: string): { length: number };
}

/**
 * Finds the enclosing single-thread pane container for a marker mounted inside
 * `experimental_threadHeaderRow`.
 *
 * Prefers BB's timeline panel (`[data-panel-id="thread-detail-timeline-panel"]`)
 * and otherwise selects the nearest ancestor containing exactly one
 * `[data-thread-window]`, so multi-pane split layouts never bleed across panes.
 */
export function findThreadPaneRoot<T extends PaneCandidate>(
  marker: T | null,
): T | null {
  let current = marker?.parentElement as T | null | undefined;
  while (current) {
    const tag = current.tagName.toUpperCase();
    if (tag === "BODY" || tag === "HTML" || tag === "MAIN") {
      return null;
    }
    if (current.getAttribute("data-panel-id") === "thread-detail-timeline-panel") {
      return current;
    }
    const windows = current.querySelectorAll("[data-thread-window]");
    if (windows.length === 1) {
      return current;
    }
    if (windows.length > 1) {
      return null;
    }
    current = current.parentElement as T | null | undefined;
  }
  return null;
}

/**
 * Locates the right-side header layout controls container inside a thread pane
 * (where BB renders the context pin and right-panel toggle buttons).
 */
export function findHeaderControlsContainer(
  pane: HTMLElement,
): HTMLElement | null {
  const rightPanelButton =
    pane.querySelector<HTMLElement>('button:has([data-icon="PanelRight"])') ??
    pane.querySelector<HTMLElement>('button:has([data-icon="LayoutList"])') ??
    pane.querySelector<HTMLElement>(
      'button[aria-label*="right panel" i], button[aria-label*="thread context" i]',
    );
  return rightPanelButton?.parentElement ?? null;
}

export function applyPaneWidthAttributes(
  pane: Pick<HTMLElement, "setAttribute" | "removeAttribute">,
  isWide: boolean,
  expandComposer: boolean,
): void {
  if (isWide) {
    pane.setAttribute(WIDE_ATTR, "true");
    pane.setAttribute(COMPOSER_ATTR, expandComposer ? "true" : "false");
  } else {
    pane.removeAttribute(WIDE_ATTR);
    pane.removeAttribute(COMPOSER_ATTR);
  }
}

export function clearAllPaneWidthAttributes(root: ParentNode = document): void {
  for (const el of root.querySelectorAll(`[${WIDE_ATTR}], [${COMPOSER_ATTR}]`)) {
    el.removeAttribute(WIDE_ATTR);
    el.removeAttribute(COMPOSER_ATTR);
  }
  for (const slot of root.querySelectorAll(`[${HEADER_SLOT_ATTR}]`)) {
    slot.remove();
  }
}
