import assert from "node:assert/strict";
import test from "node:test";
import {
  COMPOSER_ATTR,
  WIDE_ATTR,
  WIDE_MAX_WIDTH_VAR,
  applyPaneWidthAttributes,
  buildWideMaxWidthValue,
  buildWideThreadCss,
  findThreadPaneRoot,
  sanitizeWideMaxWidthPx,
  sanitizeWideWidthPercent,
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

test("buildWideMaxWidthValue produces responsive clamp/max formulas and sanitizes bounds", () => {
  assert.equal(
    buildWideMaxWidthValue(),
    "min(100%, clamp(960px, 80%, 1600px))",
  );
  assert.equal(
    buildWideMaxWidthValue(85, 1400),
    "min(100%, clamp(960px, 85%, 1400px))",
  );
  assert.equal(
    buildWideMaxWidthValue(90, 900),
    "min(100%, clamp(900px, 90%, 900px))",
  );
  assert.equal(
    buildWideMaxWidthValue(100, 0),
    "min(100%, max(960px, 100%))",
  );
  assert.equal(sanitizeWideWidthPercent(30), 60);
  assert.equal(sanitizeWideWidthPercent(150), 100);
  assert.equal(sanitizeWideMaxWidthPx(0), 0);
  assert.equal(sanitizeWideMaxWidthPx(500), 900);
  assert.equal(sanitizeWideMaxWidthPx(5000), 3200);
});

test("buildWideThreadCss scopes transcript, wide-block vars, responsive width var, and composer rules", () => {
  const css = buildWideThreadCss();
  assert.match(css, /\[data-wide-thread="true"\] \[data-page-scroll-viewport\] > div/);
  assert.match(css, /padding-inline-end:\s*0 !important/);
  assert.match(css, /\[data-wide-thread="true"\] div:has\(\+ \[data-scroll-footer\]\)/);
  assert.match(
    css,
    /max-width:\s*var\(--bb-wide-thread-max-w, min\(100%, clamp\(960px, 80%, 1600px\)\)\) !important/,
  );
  assert.match(css, /--md-content-w:\s*100% !important/);
  assert.match(css, /--md-wide-block-max:\s*100% !important/);
  assert.match(css, /--md-wide-block-start-offset:\s*0px !important/);
  assert.doesNotMatch(css, /padding-right:\s*3rem/);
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

test("applyPaneWidthAttributes sets and clears wide, composer, and CSS var state", () => {
  const attrs = new Map<string, string>();
  const styleVars = new Map<string, string>();
  const fakePane = {
    setAttribute(name: string, value: string) {
      attrs.set(name, value);
    },
    removeAttribute(name: string) {
      attrs.delete(name);
    },
    style: {
      setProperty(name: string, value: string) {
        styleVars.set(name, value);
      },
      removeProperty(name: string) {
        styleVars.delete(name);
      },
    },
  };

  applyPaneWidthAttributes(fakePane, true, true, 80, 1600);
  assert.equal(attrs.get(WIDE_ATTR), "true");
  assert.equal(attrs.get(COMPOSER_ATTR), "true");
  assert.equal(
    styleVars.get(WIDE_MAX_WIDTH_VAR),
    "min(100%, clamp(960px, 80%, 1600px))",
  );

  applyPaneWidthAttributes(fakePane, true, false, 75, 1400);
  assert.equal(attrs.get(WIDE_ATTR), "true");
  assert.equal(attrs.get(COMPOSER_ATTR), "false");
  assert.equal(
    styleVars.get(WIDE_MAX_WIDTH_VAR),
    "min(100%, clamp(960px, 75%, 1400px))",
  );

  applyPaneWidthAttributes(fakePane, false, true);
  assert.equal(attrs.has(WIDE_ATTR), false);
  assert.equal(attrs.has(COMPOSER_ATTR), false);
  assert.equal(styleVars.has(WIDE_MAX_WIDTH_VAR), false);
});
