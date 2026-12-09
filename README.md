# Vibe Usage Bar

**English** · [简体中文](README.zh-CN.md)

Your AI spend and token burn, in the menu bar.

<img src="docs/screenshot-en.webp" width="520" alt="Last 7 days: estimated cost, total tokens, cached tokens, active time and the trend curve">

<img src="docs/screenshot-en-light.webp" width="520" alt="Light panel: follows the system appearance">

A menu bar dashboard for [Metrix.Bar](https://metrix.bar) that reads your own [vibefriends.com](https://vibefriends.com) account and shows what today — and the last 90 days — actually cost. The panel follows the macOS app [Vibe Usage](https://github.com/vibe-cafe/vibe-usage-app), in dark or light, following the system appearance.

## Install

Open the link, then open the downloaded file — Metrix.Bar imports `.bar` dashboards directly.

- [`vibe-usage.bar`](https://cdn.jsdelivr.net/gh/0tt0/vibe-usage-bar@v0.3.0/vibe-usage.bar)

Or paste this into your browser's address bar to import straight from the CDN:

```text
metrixbar://install?url=https%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2F0tt0%2Fvibe-usage-bar%40v0.3.0%2Fvibe-usage.bar&sha256=5bf4a961514199295da8b637533e1c68b66fc6644c803d2e7f739b05d8b1d971
```

GitHub strips custom schemes from rendered Markdown, so that link is copyable text rather than a clickable anchor.

## Connect your account

The dashboard uses the same API key as the [vibe-usage CLI](https://github.com/vibe-cafe/vibe-usage). Two ways, pick whichever fits:

- **The CLI is already set up** — the dashboard reads `~/.vibe-usage/config.json` and asks you to approve that one file.
- **Not yet** — paste a `vbu_…` key into the dashboard settings and it is stored in the system keychain.

Get a key at [vibefriends.com/usage/setup](https://vibefriends.com/usage/setup), or run `npx @vibe-cafe/vibe-usage` once.

## What you get

**One card, the whole picture** — estimated cost, total tokens, cached tokens and active time sit side by side; click any figure to switch the curve below to that metric. The curve keeps its peak label, end dot and time ticks.

**Periods** — today, 24H, 7D, 30D, 90D, or your own date range from the filter.

**Expanded details** — AI work time, model mix and token composition, device mix and tool mix, each card toggling between tokens and cost, plus a 13-week activity heatmap. When the content outgrows the panel it scrolls inside the card column and the quota card steps aside.

**Subscription quotas** — one card per CLI whose login is on this machine: Claude, Codex, Gemini and Grok. It shows the 5-hour and weekly windows with used percentage and reset countdown, read from that vendor's own usage endpoint.

**Outside the panel**
- **Menu bar** — cost and tokens side by side; switch to cost only, tokens only, or icon only in settings.
- **Right-click** — switch period, copy or save the panel as PNG, open the web dashboard.
- **System widgets** — small, medium and large.
- **Share button** in the header copies the panel image to the clipboard.
- **Notch and share card** (Plus) — today's spend in the notch wing, today plus period summaries when expanded; right-click to save an 800×480 card with the period's cost, tokens and top models.

**Alerts** — set a daily cost or token limit in settings and get one notification when it is crossed (and one after three failed syncs in a row).

The footer always shows when the last sync happened; **Update** on the right refreshes usage and every enabled quota in one go — disabled and dimmed while syncing, retitled **Retry update** when it failed.

<img src="docs/screenshot-en-details.webp" width="520" alt="Expanded: AI work time, model mix and token composition">

<img src="docs/screenshot-en-filter.webp" width="520" alt="Filter menu">

## Privacy

- **Only your own data.** Everything shown comes from your vibefriends.com account, with the same endpoints and the same definitions as the web dashboard.
- **One key, stored by the system.** The key is either read from `~/.vibe-usage/config.json` (you approve that file once) or kept in the macOS keychain. It is never written to the dashboard's own storage.
- **Quota reads stay local.** For the subscription cards the dashboard reads the CLI logins already on your machine and calls that vendor's usage endpoint. Tokens are never refreshed, so an expired login simply shows "sign in first" with the command to fix it.

## Good to know

- **Refresh** — every 2 minutes, and again when you open the panel if the last read is older than 60 seconds.
- **When a request fails**, the last good numbers stay on screen, the footer shows a sync error with a retry, and the next poll tries again.
- **AI work time shows `—`** when the server has no activity data for the account; the panel does not guess.
- **A dimension with no options is hidden** — for example the project filter disappears when your sync tool records the project as `unknown` (usually because "upload project names" is off).

## Credits & license

The panel design follows [vibe-cafe/vibe-usage-app](https://github.com/vibe-cafe/vibe-usage-app) (MIT). Data comes from your own [vibefriends.com](https://vibefriends.com) account. Not affiliated with Vibe Usage, vibefriends.com, or any AI vendor.

Building from source, the architecture and the host quirks we work around are documented in [AGENTS.md](AGENTS.md).

[MIT](LICENSE)
