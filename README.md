# Vibe Usage Bar

**English** · [简体中文](README.zh-CN.md)

Your AI spend and token burn, in the menu bar.

<img src="docs/screenshot-en.webp" width="520" alt="Today: cost, tokens and the trend curve">

Data comes from your own [vibefriends.com](https://vibefriends.com) account. The panel follows the macOS app [Vibe Usage](https://github.com/vibe-cafe/vibe-usage-app) — dark, quiet, readable at a glance.

## What you get

**Periods**: today, 24H, 7D, 30D, 90D — or pick your own date range.

**One card on the panel**
- Estimated cost (click it to switch to tokens or active time)
- How it compares with the previous period
- Trend curve with peak, end dot and time ticks
- Tokens, active time, AI work time

**Expand** (「展开详情」at the bottom)
- Model mix and token composition
- Device mix and tool mix
- Each card toggles between tokens and cost
- 13-week activity heatmap

**Outside the panel**
- Menu bar: cost and tokens side by side — switch to cost only, tokens only, or icon only in settings
- Right-click: switch period, copy/save the panel as PNG, open the web dashboard
- System widgets: small / medium / large
- Share button in the header: copies the panel image to the clipboard
- **Alerts**: set today's cost or token limit in settings — one notification when it is crossed (and after three failed syncs in a row)
- **Notch & share card**: Plus users see today's spend in the notch wing, today + period summaries when expanded; right-click → save an 800×480 card with the period's cost, tokens and top models

<img src="docs/screenshot-en-details.webp" width="520" alt="Expanded: model, token composition, device and tool breakdowns">

<img src="docs/screenshot-en-filter.webp" width="520" alt="Filter menu">

## Install

Open the link, then open the downloaded file — Metrix.Bar imports `.bar` files directly.

- [`vibe-usage.bar`](https://cdn.jsdelivr.net/gh/0tt0/vibe-usage-bar@v0.2.0/vibe-usage.bar)

Or paste this into your browser's address bar to import straight from the CDN:

```text
metrixbar://install?url=https%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2F0tt0%2Fvibe-usage-bar%40v0.2.0%2Fvibe-usage.bar&sha256=ff920aa0fff6459f25689c9b98669ef02ffbaeda0fea6e32685c81c6a3014813
```

GitHub strips custom schemes from rendered Markdown, so that link is copyable text rather than a clickable anchor.

## Connect your account

The dashboard uses the API key of the [vibe-usage CLI](https://github.com/vibe-cafe/vibe-usage):

- **CLI already set up**: it reads `~/.vibe-usage/config.json`; you approve the file access once.
- **Not yet**: paste a `vbu_…` key into the dashboard settings; it is stored in the system keychain.

Get a key at [vibefriends.com/usage/setup](https://vibefriends.com/usage/setup), or run `npx @vibe-cafe/vibe-usage` once.

## FAQ

**How often does it update?**
Every 2 minutes. Opening the panel also refreshes when the last read is older than 60 seconds.

**Why is 「AI 工时」showing `—`?**
That figure is computed server-side. When the server has no activity data for the account, the panel shows `—` instead of guessing.

**Why is there no 「项目」 filter?**
Your sync tool records the project as `unknown` (usually because “upload project names” is off). Dimensions with no options are hidden.

**Does it match the web dashboard?**
Yes. Cost, tokens and active time come from the same endpoints, with the same definitions as the web dashboard and the app.

**What else does it read?**
The key inside `~/.vibe-usage/config.json` (or the one you paste in settings), plus the four CLI credential files listed below. Nothing else.

**Where do the subscription quotas come from?**
The quota card reads each CLI's local login — Claude (`~/.claude/.credentials.json` or the macOS keychain), Codex (`~/.codex/auth.json`), Gemini (`~/.gemini/oauth_creds.json`), Grok (`~/.grok/auth.json`) — and calls that vendor's own usage endpoint. Tokens are never refreshed, so an expired login simply shows 「请先登录」with the command to fix it.

**What happens when a request fails?**
The last good numbers stay on screen, the footer shows 「同步出错」with a retry, and the next poll tries again.

## Development

See [AGENTS.md](AGENTS.md) for the architecture, the explicit state machine, the dependency policy and the host quirks this dashboard works around. `pnpm build` writes `vibe-usage.bar`; `pnpm check` verifies it matches `src/`.

## Credits & license

Data comes from your own [vibefriends.com](https://vibefriends.com) account. The panel design follows [vibe-cafe/vibe-usage-app](https://github.com/vibe-cafe/vibe-usage-app) (MIT). Not affiliated with Vibe Usage, vibefriends.com, or any AI vendor.

[MIT](LICENSE).
