# Vibe Usage 用量看板

[English](README.md) · **简体中文**

你的 AI 花费与 Token 消耗，就在菜单栏。

<img src="docs/screenshot.webp" width="520" alt="近 7 天：预估费用、总 Token、缓存 Token、活跃时长与趋势曲线">

<img src="docs/screenshot-light.webp" width="520" alt="浅色面板：跟随系统外观自动切换">

[Metrix.Bar](https://metrix.bar) 的菜单栏看板：读取你自己的 [vibefriends.com](https://vibefriends.com) 账号，显示今天——以及最近 90 天——到底花了多少。面板照着 macOS App [Vibe Usage](https://github.com/vibe-cafe/vibe-usage-app) 做，深色与浅色跟随系统外观。

## 安装

打开下面的链接，再打开下载到的文件即可——Metrix.Bar 能直接导入 `.bar` 看板。

- [`vibe-usage.bar`](https://cdn.jsdelivr.net/gh/0tt0/vibe-usage-bar@v0.3.0/vibe-usage.bar)

或者把下面这串粘到浏览器地址栏，直接从 CDN 导入：

```text
metrixbar://install?url=https%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2F0tt0%2Fvibe-usage-bar%40v0.3.0%2Fvibe-usage.bar&sha256=5bf4a961514199295da8b637533e1c68b66fc6644c803d2e7f739b05d8b1d971
```

GitHub 会过滤掉 Markdown 里的自定义 scheme，所以这行是待复制的文本而不是可点的链接。

## 连接账号

看板用的是 [vibe-usage CLI](https://github.com/vibe-cafe/vibe-usage) 的同一个 API Key，两种接法任选：

- **CLI 已经配好了**——看板读取 `~/.vibe-usage/config.json`，你授权这一个文件即可。
- **还没配**——把 `vbu_…` 的 Key 粘到看板设置里，存在系统钥匙串中。

Key 在 [vibefriends.com/usage/setup](https://vibefriends.com/usage/setup) 获取，或者先跑一次 `npx @vibe-cafe/vibe-usage`。

## 能做什么

**一张卡看完用量**——预估费用、总 Token、缓存 Token、活跃时长四个数字并排，点任一格就把下面的曲线切成那个指标；曲线带峰值标注、端点与时间刻度。

**周期**——今天、24H、7D、30D、90D，或者用筛选器自己选日期范围。

**展开详情**——AI 工时、模型构成与 Token 构成、设备分布与工具分布，每张卡都能在 Token 和费用之间切换，还有 13 周活跃热力图；内容超出面板时在卡片列内滚动，配额卡临时让位。

**订阅配额**——本机登录过的 CLI 各一张卡：Claude、Codex、Gemini、Grok。显示 5 小时窗口与每周窗口的已用百分比和重置倒计时，数据来自各家自己的用量接口。

**面板之外**
- **菜单栏**——费用与 Token 并排；设置里可以只显示费用、只显示 Token，或者只留图标。
- **右键菜单**——切换周期、把面板复制或保存成 PNG、打开网页版看板。
- **系统小组件**——小、中、大三档。
- **表头的分享按钮**把面板图片复制到剪贴板。
- **刘海与分享卡**（Plus）——刘海翼里显示今天的花费，展开后是今天加周期的摘要；右键可保存 800×480 的分享卡，带本周期费用、Token 与前几名模型。

**提醒**——在设置里设今天的费用或 Token 上限，越线时通知一次（连续三次同步失败也会通知一次）。

底部栏常驻上次同步时间，右侧「更新数据」一次同时刷新用量与全部订阅额度；同步中会禁用并降透明度，出错时标题变成「重试更新」。

<img src="docs/screenshot-details.webp" width="520" alt="展开详情：AI 工时、模型分布与 Token 构成">

<img src="docs/screenshot-filter.webp" width="520" alt="筛选菜单">

## 隐私

- **只看你自己的数据。** 所有数字都来自你的 vibefriends.com 账号，接口与口径和网页版看板一致。
- **一把 Key，交给系统保管。** Key 要么从 `~/.vibe-usage/config.json` 读取（你只授权这一个文件），要么存在 macOS 钥匙串里，不会写进看板自己的存储。
- **配额读取不出本机。** 订阅卡读取你机器上已有的 CLI 登录信息，再调用对应厂商的用量接口。Token 不会被刷新，过期了就显示「请先登录」并给出修复命令。

## 注意事项

- **刷新**——每 2 分钟一次；打开面板时如果上次读取已超过 60 秒，也会立刻刷新。
- **请求失败时**，屏幕上的数字保持上一次的好结果，底部显示同步出错并可重试，下一轮轮询会再试。
- **AI 工时显示 `—`**：服务器侧没有该账号的活动数据时，看板不猜数字。
- **没有选项的维度会被隐藏**——比如同步工具把项目记成 `unknown`（通常是没打开「上传项目名」），项目筛选就不会出现。

## 来源与许可

面板设计跟随 [vibe-cafe/vibe-usage-app](https://github.com/vibe-cafe/vibe-usage-app)（MIT）。数据来自你自己的 [vibefriends.com](https://vibefriends.com) 账号。与 Vibe Usage、vibefriends.com 及任何 AI 厂商均无关联。

从源码构建、架构说明与所规避的宿主怪癖都写在 [AGENTS.md](AGENTS.md) 里。

[MIT](LICENSE)
