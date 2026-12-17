Keep BB's comfortable 760px reading column for everyday conversations, and expand individual threads to full pane width whenever you inspect wide tables, slides, charts, diffs, or inline UI cards.

## What you get

- **One-click header toggle.** Click the width toggle button in the top-right corner of any thread header (beside the panel controls) to fill the pane width, and click again to return to 760px. Also available in the thread actions menu.
- **Remembered per thread.** Each thread keeps its own width choice across reloads, browser tabs, and devices via your BB server. In split view, a wide thread sits cleanly beside a narrow reading-width thread without affecting it.
- **Responsive wide width.** Expanded threads scale smoothly with your pane width (80% by default, floored at 960px on smaller panes and capped at 1600px on large monitors) so slides, charts, and tables get plenty of room without turning into an unreadable wall of text.
- **Keyboard command.** Run **Toggle wide thread** from the command palette or press `Alt+Shift+W` (rebindable in **Settings → Keyboard**).
- **Customizable in settings.** Tune the target pane percentage (60–100%), optional pixel ceiling (900–3200px or 0 for unlimited), default mode for new threads, and whether the composer expands with the thread.

## How it works

A lightweight header-row marker tags only the active thread pane and adds the width toggle to that pane's header controls, while a frontend content script injects scoped CSS for marked panes. Per-thread choices are stored in the plugin's local SQLite database on your BB server and mirrored to browser storage for instant paint without layout flash. Disabling or unloading the plugin immediately removes the injected stylesheet and header button and restores BB's default layout.

## Requirements

- BB `0.52` or later with Plugin SDK `0.6.255` or later.
- No external service, account, or API key is required.
- Relies on BB's thread pane layout selectors; a future BB layout change may require a plugin update.
