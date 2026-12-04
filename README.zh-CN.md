# Vibe Usage Bar

[English](README.md) · **简体中文**

在菜单栏里看你的 AI 花费和 Token。

<img src="docs/screenshot.webp" width="520" alt="今天：费用、Token 与趋势曲线">

数据来自你的 [vibefriends.com](https://vibefriends.com) 账号，界面照着 [Vibe Usage](https://github.com/vibe-cafe/vibe-usage-app) 的 macOS 面板做的——深色、克制、一眼读完。

## 你能看到

**周期**：今天 / 24H / 7D / 30D / 90D，也可以自己挑日期。

**首页一张卡**
- 预估费用（点一下可切成 Token 或活跃时长）
- 跟上一周期比多了还是少了
- 趋势曲线：峰值、末端圆点、时间刻度
- Token、活跃时长、AI 工时

**展开详情**（点底部「展开详情」）
- 模型分布、Token 构成
- 终端分布、工具分布
- 每张都能在 Token / 费用 之间切换
- 13 周活跃热力图

**面板之外**
- 菜单栏：费用 + Token 并排，设置里可切成仅费用 / 仅 Token / 仅图标
- 右键菜单：切周期、复制面板图、保存面板图、打开网页版
- 系统小组件：小 / 中 / 大三档
- 顶部分享按钮：一键把面板图复制到剪贴板
- **提醒**：设置里可填今日花费 / Token 阈值，越线只通知一次；同步连续失败 3 次也会提醒
- **刘海与分享卡**：Plus 用户能在刘海翼上看到今日花费，展开是今日与当前区间摘要；右键可保存 800×480 分享卡（区间花费、Token、Top 3 模型）

<img src="docs/screenshot-details.webp" width="520" alt="展开详情：模型、Token 构成、终端与工具分布">

<img src="docs/screenshot-filter.webp" width="520" alt="筛选菜单">

## 安装

打开下面的链接，再打开下载到的文件——Metrix.Bar 会直接导入 `.bar`。

- [`vibe-usage.bar`](https://cdn.jsdelivr.net/gh/0tt0/vibe-usage-bar@v0.2.0/vibe-usage.bar)

或者把这段粘到浏览器地址栏，从 CDN 直接导入：

```text
metrixbar://install?url=https%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2F0tt0%2Fvibe-usage-bar%40v0.2.0%2Fvibe-usage.bar&sha256=ff920aa0fff6459f25689c9b98669ef02ffbaeda0fea6e32685c81c6a3014813
```

GitHub 会过滤掉渲染后的自定义 scheme，所以上面是可复制的文本，不是可点的链接。

## 连接你的账号

看板用 [vibe-usage CLI](https://github.com/vibe-cafe/vibe-usage) 的 API Key：

- **跑过 CLI**：自动读 `~/.vibe-usage/config.json`，首次会问一次文件权限。
- **没跑过**：在看板设置里粘贴 `vbu_…` 开头的 Key，存在系统钥匙串里。

签发 Key：[vibefriends.com/usage/setup](https://vibefriends.com/usage/setup)，或者跑一次 `npx @vibe-cafe/vibe-usage`。

## 常见问题

**数据多久更新一次？**
每 2 分钟同步一次；打开面板时如果距上次超过 60 秒，会立刻补一次。

**「AI 工时」显示 `—` 是什么意思？**
这一项由服务端计算。服务端没有该账号的活动数据时，看板显示 `—`，不会拿别的数字凑。

**筛选里为什么没有「项目」？**
你的同步工具把项目名记成了 `unknown`（通常是关了「上传项目名称」）。没有可选项的维度不会显示。

**和网页版看到的一致吗？**
一致。费用、Token、活跃都走同一个接口，口径和网页版、App 相同。

**它会读我别的东西吗？**
只读 `~/.vibe-usage/config.json` 里的 Key（或你在设置里粘的 Key），以及下面订阅配额要用的四个 CLI 凭据文件，没有别的文件权限。

**订阅配额的数字从哪来？**
读各家 CLI 的本机登录态 —— Claude（`~/.claude/.credentials.json` 或 macOS 钥匙串）、Codex（`~/.codex/auth.json`）、Gemini（`~/.gemini/oauth_creds.json`）、Grok（`~/.grok/auth.json`），再直连各家自己的用量接口。不做 OAuth 刷新，登录失效就显示「请先登录」并给出该跑哪条命令。

**请求失败了会怎样？**
上一次的好数据会留在面板上，底部显示「同步出错」并可重试，下一次轮询会继续试。

## 开发

架构、显式状态机、依赖策略和踩过的宿主坑都在 [AGENTS.md](AGENTS.md)。`pnpm build` 生成 `vibe-usage.bar`，`pnpm check` 校验产物与 `src/` 一致。

## 致谢与许可

数据来自你自己的 [vibefriends.com](https://vibefriends.com) 账号。面板设计参考 [vibe-cafe/vibe-usage-app](https://github.com/vibe-cafe/vibe-usage-app)（MIT）。与 Vibe Usage、vibefriends.com 及任何 AI 厂商均无隶属关系。

[MIT](LICENSE)。
