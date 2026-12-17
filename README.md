# Wide Thread for BB

Expand any BB thread and its composer to fill the available pane width in one click, remembered per thread for charts, slides, wide tables, diffs, and inline UI cards.

## Features

- **Thread header toggle:** Click the width toggle icon in the top-right corner of any thread header (beside the panel controls) to switch between BB's 760px reading column and full pane width. Also available in the thread actions menu.
- **Per-thread memory, synced across windows:** Keep everyday chats at 760px while specific threads stay expanded across reloads, tabs, and devices.
- **Split-view safe:** Expanding one pane leaves neighboring split panes untouched.
- **Responsive width scaling:** Expands to 80% of the pane width by default (with a 960px floor on compact panes and a 1600px ceiling on large/ultrawide monitors), centered with symmetric 16px padding so prose stays comfortable to read while charts, slides, and tables get room to breathe.
- **Command palette & shortcut:** Run **Toggle wide thread** from the command palette or press `Alt+Shift+W` (rebindable in **Settings → Keyboard**).
- **Configurable defaults:** Toggle **Expand threads by default** and **Expand composer with thread** in the plugin's settings page.

## Installation

Install from GitHub:

```sh
bb plugin install git:https://github.com/docomoz/bb-plugin-wide-thread.git@semver:^0.1.0
```

Or search for **Wide Thread** in BB's plugin marketplace.

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| Expand threads by default | `false` | Open every thread at full pane width unless narrowed individually. |
| Expand composer with thread | `true` | Widen the prompt box and cards above it to match expanded threads. |
| Wide width (% of pane) | `80` | Target width of expanded threads as a percentage of the pane (60–100). |
| Maximum width in px (0 = no cap) | `1600` | Upper pixel limit on large/ultrawide monitors (900–3200, or 0 for no cap). |

## Development

```sh
npm install
npm run typecheck
npm test
bb plugin build
bb plugin publish --check
```

## License

MIT
