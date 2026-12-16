import assert from "node:assert/strict";
import test from "node:test";
import {
  COMPOSER_ATTR,
  WIDE_ATTR,
  applyPaneWidthAttributes,
  buildWideThreadCss,
  findThreadPaneRoot,
  type PaneCandidate,
} from "./layout.ts";

function makeNode(
  tagName: string,
  opts: {
    attrs?: Record<string, string>;
    threadWindows?: number;
    parent?: PaneCandidate | null;
  } = {},
): PaneCandidate {
  const attrs = opts.attrs ?? {};
  const count = opts.threadWindows ?? 0;
  return {
    tagName,
    parentElement: opts.parent ?? null,
    getAttribute: (name: string) => attrs[name] ?? null,
    querySelector: (selector: string) =>
      selector === "[data-thread-window]" && count > 0 ? {} : null,
    querySelectorAll: (selector: string) => ({
      length: selector === "[data-thread-window]" ? count : 0,
    }),
  };
}

test("buildWideThreadCss scopes transcript, wide-block vars, rail clearance, and composer rules", () => {
  const css = buildWideThreadCss();
  assert.match(css, /\[data-wide-thread="true"\] \[data-page-scroll-viewport\] > div/);
  assert.match(css, /padding-inline-end:\s*0 !important/);
  assert.match(css, /\[data-wide-thread="true"\] div:has\(\+ \[data-scroll-footer\]\)/);
  assert.match(css, /max-width:\s*none !important/);
  assert.match(css, /--md-content-w:\s*100% !important/);
  assert.match(css, /--md-wide-block-max:\s*100% !important/);
  assert.match(css, /--md-wide-block-start-offset:\s*0px !important/);
  assert.match(css, /\[data-thread-rail\]:not\(\.hidden\)/);
  assert.match(
    css,
    /\[data-wide-thread="true"\]\[data-wide-thread-composer="true"\] \.chat-prompt-box/,
  );
});

test("findThreadPaneRoot prefers thread-detail-timeline-panel ancestor", () => {
  const main = makeNode("MAIN", { threadWindows: 2 });
  const splitWrapper = makeNode("DIV", { parent: main, threadWindows: 2 });
  const panel = makeNode("DIV", {
    parent: splitWrapper,
    attrs: { "data-panel-id": "thread-detail-timeline-panel" },
    threadWindows: 1,
  });
  const headerWrap = makeNode("DIV", { parent: panel, threadWindows: 0 });
  const marker = makeNode("SPAN", { parent: headerWrap, threadWindows: 0 });

  assert.equal(findThreadPaneRoot(marker), panel);
});

test("findThreadPaneRoot falls back to nearest single-window ancestor and stops before multi-pane containers", () => {
  const main = makeNode("MAIN", { threadWindows: 2 });
  const splitContainer = makeNode("DIV", { parent: main, threadWindows: 2 });
  const singlePane = makeNode("DIV", {
    parent: splitContainer,
    threadWindows: 1,
  });
  const marker = makeNode("SPAN", { parent: singlePane, threadWindows: 0 });

  assert.equal(findThreadPaneRoot(marker), singlePane);

  const orphanMarker = makeNode("SPAN", {
    parent: splitContainer,
    threadWindows: 0,
  });
  assert.equal(findThreadPaneRoot(orphanMarker), null);
});

test("applyPaneWidthAttributes sets and clears wide and composer attributes", () => {
  const attrs = new Map<string, string>();
  const fakePane = {
    setAttribute(name: string, value: string) {
      attrs.set(name, value);
    },
    removeAttribute(name: string) {
      attrs.delete(name);
    },
  };

  applyPaneWidthAttributes(fakePane, true, true);
  assert.equal(attrs.get(WIDE_ATTR), "true");
  assert.equal(attrs.get(COMPOSER_ATTR), "true");

  applyPaneWidthAttributes(fakePane, true, false);
  assert.equal(attrs.get(WIDE_ATTR), "true");
  assert.equal(attrs.get(COMPOSER_ATTR), "false");

  applyPaneWidthAttributes(fakePane, false, true);
  assert.equal(attrs.has(WIDE_ATTR), false);
  assert.equal(attrs.has(COMPOSER_ATTR), false);
});
