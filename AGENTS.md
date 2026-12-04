# AGENTS.md

给接手这个仓库的 agent / 开发者看的实现说明。使用者文档见 [README](README.md)。

这个 dashboard 是 [vibe-usage-app](https://github.com/vibe-cafe/vibe-usage-app) 新版面板的 **1:1 复刻**：头部栏 + 概览行 + 订阅配额卡 + 「近期消耗」卡 + 底部栏。用量数据走 vibefriends.com 的 API，订阅配额直连各家 CLI 的用量接口（见「订阅配额」一节）。

## 架构

```
src/
├─ main.js            Worker 入口：scheduled / render / event
├─ store.js           编排 + 对外 facade（~140 行），re-export state 与所有 setter
├─ state.js           唯一可变状态 + setter（不 import derive，用 bindEffects 打断环）
├─ derive.js          view() 派生：buildView / buildAxis / syncState / filterOptions
├─ aggregate.js       单遍 scan()，外加分布 / 今日 / 热力 / 环比
├─ grid.js            周期定义与槽位网格（hour / day / week / custom）
├─ persist.js         localStorage（显式传参，不 import state）
├─ alerts.js          阈值告警机（今日花费 / Token、同步连续失败 → 原生通知 + 刘海 activity）
├─ host.js            $metrix 探测：timeZone / appLocale / invalidate / secret / readFile
├─ i18n.js            中英文案字典 + t()（语言取自宿主 app.locale）
├─ tz.js              时区与本地零点（dayStart / localDayKey / localHourKey）
├─ api.js             网络：Key 解析 + /api/usage、/api/usage/activity
├─ format.js          数字 /时长 / 相对时间（纯函数）
├─ brand.js           根图标 + 单色 mark（brand-mark.js 是 12 KB 官方 path）
├─ share.js           面板截图 → 剪贴板 / 另存 PNG
├─ quota/             订阅配额（纯数据层，不 import ui）
│  ├─ types.js        Window / ExtraMetric / ProviderUsage 模型 + 产品清单与用量页
│  ├─ http.js         requestJSON（超时覆盖到正文）+ asNumber/asTime/clampPct/parseWindowSpan
│  ├─ creds.js        本机凭据：<file> 授权文件 + <credential> 钥匙串（caniuse 保护）
│  ├─ history.js      localStorage 小时级采样 + forecast + sortByUrgency
│  ├─ providers/      claude / codex / gemini / grok（一个产品一个文件）
│  ├─ index.js        loadAll / loadProvider / mergeUsage（失败保留旧窗口）
│  └─ view.js         quotaView()：阈值 / 取整 / 文案 / 重置时间
└─ ui/
   ├─ theme.js        色板 / 布局常量 / 原子组件（Card / TopHighlight / Hairline / Abs / Center / MetricRow）
   ├─ panel.js        根布局 + 卡片组合
   ├─ header.js       头部栏（字标 / 网页版 / 排行榜 / 分享）
   ├─ footer.js       底部栏（展开详情 / 同步）
   ├─ big-number.js   三段大数字 + 环比
   ├─ details.js      展开详情网格；ring.js 环几何，rows.js 列表规则
   ├─ chart.js        趋势曲线；chart-path.js 是纯路径计算
   ├─ heatmap.js      13 周热力图
   ├─ filters.js      两级筛选菜单 + 自定义日期
   ├─ labels.js       METRICS / 周期文案 / 同步文案 / 外链
   ├─ widget.js       系统小组件
   ├─ notch.js        刘海 compact / minimal / expanded
   ├─ card.js         800×480 分享卡的 HTML（html.render 用）
   ├─ quota-row.js    概览行（灯 + 30pt 圆按钮 + 齿轮）
   ├─ quota-card.js   订阅配额卡（概览态 / 单品态）
   ├─ quota-gauge.js  配额的 Canvas 几何（刻度条 / 环 / 圆按钮弧）
   ├─ quota-brand.js  厂商 mark（单色内联 SVG）
   └─ tray.js         菜单栏 title / content + 右键菜单
```

依赖方向严格单向：`ui → store → derive → aggregate → grid → tz`；`state` / `persist` / `host` / `i18n` 是叶子。`state` 不 import `derive`，两者用 `bindEffects({ commit, refetch, loadHeat, loadQuota })` 连接，避免环。`quota/` 自己成一层：`quota/provider → quota/http + creds`，`quota/view` 只读 `i18n` / `tz` / `history`，**不 import ui**。

依赖方向单向：`ui/* → ui/theme → store → api / format`。`api.js` 不引用任何 UI。

`brand.js` 单独存在是因为 `build.mjs` 需要它注入根元素图标，而 `theme.js` 会 import esm.sh 的 htm —— Node 无法加载 https 模块。

## 规格是唯一事实来源

`docs/spec-panel.md` 是从 SwiftUI 源码逐项提取的数值规格（面板 520、头部 40、卡片 208、body 148、底部 38、字号只有 44/22/13/11……）。**改 UI 前先读它**，任何"大约"都是回退。

`docs/bar-limits.md` 是宿主能力落差清单（每条都写了对策）；API 的字段与时间范围编码直接看本文件「数据来源」「数据口径」两节和 `src/api.js`。

## 状态机

全部在 `store.js`，都是显式字段。

| 机器 | 字段 | 状态 | 说明 |
| --- | --- | --- | --- |
| fetch | `status` | `idle` / `loading` / `ready` / `error` | `inflight` Promise 去重；失败保留旧数据 |
| phase | 派生 | `hasData` / `faded` | 有数据就是 ready；切周期时旧数据淡出（数字 0.38、曲线 0.3） |
| range | `range` | `today` / `24h` / `7d` / `30d` / `90d` | 默认 `today`（与 App 一致）；切周期立刻重新拉取 |
| big | `bigMetric` | `cost` / `tokens` / `active` | 点大数字循环切换 |
| expand | `expanded` | `true` / `false` | 底部「展开详情」 |

## 数据来源（实测）

- `GET https://vibefriends.com/api/usage?days=7&tz=Asia/Shanghai` → `{ buckets[], sessions[], hasAnyData }`
- `GET https://vibefriends.com/api/usage/activity?days=7&tz=…&granularity=day` → `{ activeSeconds, workSeconds, series[] }`
- 认证只有 `Authorization: Bearer vbu_…`；Key 优先取设置里的 secret，再读 `~/.vibe-usage/config.json`。

**`/api/usage/activity` 可能返回空 series**（早期实测出现过 `activeSeconds: 0`、`firstBucketStart: null`，后来同一 Key 又有数据）。`sessions[].activeSeconds` 是并发累加值（90 天合计 2237h，超过 90 天墙钟时间），**不能**拿它回退，所以 activity 为空时活跃与 AI 工时显示 `—` 而不是 0，也不要用 sessions 估算。

分布卡口径（`aggregateDist`）：只统计落在当前槽位网格里的 bucket，按显示名（`names.models` / `names.sources`）分组，`unknown` 剔除；`composition` 固定 缓存 / 输入 / 输出。

## 订阅配额（`src/quota/`）

产品清单固定四个：`claude / codex / gemini / grok`。**不做**中转站、Cursor（3.27 起加密了本机登录，读不到凭据）、Kimi、ZCode、AGY、OpenCode。

| 产品 | 凭据 | 请求 | 映射 |
| --- | --- | --- | --- |
| Claude | `inputs.claudeCredentials` 文件 → 默认 `~/.claude/.credentials.json` → 钥匙串 `Claude Code-credentials`（`{{ user.name }}`） | `GET api.anthropic.com/api/oauth/usage`（`anthropic-beta: oauth-2025-04-20`） | `five_hour` 5h / `seven_day` 7d / `seven_day_{opus,sonnet,oauth_apps}` 7d+name；`utilization` 已是百分比；`extra_usage` → extras |
| Codex | `~/.codex/auth.json` 的 `tokens.access_token` + `account_id` | `GET chatgpt.com/backend-api/wham/usage`（`ChatGPT-Account-Id`） | `rate_limit.{primary,secondary}_window`（`used_percent` / `limit_window_seconds`→span / `reset_at` 或 `now+reset_after_seconds`）；`code_review_rate_limit`、`additional_rate_limits[]`；`credits` → extras |
| Gemini | `~/.gemini/oauth_creds.json` | `POST cloudcode-pa.googleapis.com/v1internal:loadCodeAssist` → `:retrieveUserQuota` | `buckets[]`：`remainingFraction → used=(1−f)·100`、`modelId → name`、`resetTime → resetsAt`；**没有 span，不参与预测** |
| Grok | `~/.grok/auth.json` 里 x.ai 作用域条目 | `GET cli-chat-proxy.grok.com/v1/billing?format=credits` | `creditUsagePercent`、`currentPeriod.start/end`（span + resetsAt）、`subscriptionTier` |

- **不做 OAuth 刷新**（Claude `platform.claude.com/v1/oauth/token`、Codex `auth.openai.com/oauth/token` 都在规格里，但属于未公开接口）：401/403 直接落成 `status:"missing"` + 「登录已失效」。省掉的不只是代码，还有一个可随时变更的端点。
- 单个产品失败不影响其他（`loadAll` 并发）；`mergeUsage` 在 `status:"error"` 且上一轮有窗口时**保留旧数据只换文案**。
- `state.quotaItems` 是最近一轮快照，5 分钟 TTL（`store.reloadQuota`），不随 `refresh="2m"` 每轮真打四家接口；手动「刷新额度」「重试」绕过 TTL。
- 历史采样：`localStorage` 的 `vibe-usage:quota:v1:samples`，每个窗口每小时一条、保留 7 天。`quota/history.js` 的 `forecast()` 照 aiusage `history.ts:198-261`：置信门槛 `已过 ≥ min(30min, span·8%)` 且（`used ≥ 15` 或 `已过比例 ≥ 12%`），否则不给预计刻度。
- 阈值与文案全在 `quota/view.js`：`remaining<10` 红；已过 15% 才判琥珀；提前 ≥15min 耗尽且（`remaining<10` 或 `eta ≤ 1h`）红；`lag>5` 琥珀。取整 `0` / `<1` / `>99` / `round()`。
- `error` / `hint` 存的是 i18n key（`{key,args}`）而不是成品文案：语言在 render 期才定，烙进状态会在切语言后失真。
- 全局显示口径：设置里的 `quotaRemaining`（bool）切「已用 / 剩余」，环心、chip、行、圆按钮弧一起跟随。


## 与 vibe-usage-app 的差异（技术原因）

这是视觉复刻，不是移植。README 只对使用者讲「能看到什么」，这里记「为什么和上游不一样」：

| | vibe-usage-app | 本看板 | 原因 |
| --- | --- | --- | --- |
| 订阅配额卡 | Codex / Claude / Gemini / Grok 额度圆环 | 已包含（数据来自各家用量接口，无本机进程依赖） | 环 148→112 并改用宿主原生 `Chart(pie)`：520 宽 flyout 放不下 148 环与 160 左列，自绘刻度环缩到 112 后像一圈虚线；Cursor 已移除（3.27 起加密本机登录） |
| 产品 Tab 行 | 产品图标 + 齿轮 | 未包含 | 它只为选订阅服务，没有配额卡就没有意义 |
| 字体 | Schibsted Grotesk + JetBrains Mono | 系统字体 + SF Mono | `.bar` 无法加载 Web 字体；字号/字重/字距用 `tw`（`text-[44px]`、`font-light`、`tracking-[-2.64px]`）还原 |
| 分布环 | 72 根刻度线 | 实心分段环 | 用户明确要求「真实饼图」；`Canvas` 没有 `A` 命令，弧用 2° 折线逼近 |
| 设置入口 | App 内设置页 | 无 | 宿主没有「打开本 dashboard 设置」的 API，留着一个点不动的按钮不如删掉 |
| 电源按钮 | 退出 App | 收起面板 | `$metrix.quit()` 会退出整个 Metrix.Bar，破坏性太大 |
| 推荐/皮肤/排行榜 | 有 | 无 | 分别依赖宿主与网页账号体系，不在本看板范围内 |

数值全部照 `ModernTheme`：12 pt 卡片外边距、28 pt 文字边、10 pt 圆角、20 pt chip、1.5 pt 描边、18.5 px 峰值虚线、126.5 px 零线。逐项见 `docs/spec-panel.md`。

## 数据口径与用户可见限制

- **费用**：`Σ estimatedCost ?? 0`；Token = `输入(含 5m/1h 缓存写) + 输出(含 reasoning) + 缓存读`。
- **活跃 / AI 工时**：只取 `/api/usage/activity` 的去重口径。`sessions[].activeSeconds` 是并发累加值（实测 90 天合计 2237h，超过 90 天墙钟），**不能**拿来回退；activity 为空就显示 `—`。
- **模型筛选不影响活跃**：与 App 一致，activity 只接受 source/hostname。
- **「项目」维度常为空**：CLI 关闭「上传项目名称」时 project 恒为 `unknown`，`filterOptions` 会剔除它，整个维度入口不渲染。
- **今天 vs 24H**：今天从本地零点起、按小时分桶；24H 是滚动 24 小时。两者都用小时粒度，但起点不同。
- **时区**：一律按 `$metrix.timeZone`（IANA）。`Date.parse(\`${day}T00:00:00\`)` 会按宿主进程时区解析，跨时区会整体偏移一天 —— 自定义日期必须走 `tz.dayStart()`。

## 依赖策略

唯一第三方库是 `htm`（`https://esm.sh/htm@3.1.1`），只在 UI 层用；**数据层零依赖**。

`build.mjs` 把 `https://*` 设为 external，所以每个第三方包都是 Worker 冷启动时一次独立的 esm.sh 请求——15s hook 预算的瓶颈在**模块数量**，不在包体。实测（同一份 dashboard，`check -scheduled`）：

| 网络层 | 冷启动耗时 |
| --- | --- |
| 原生 `fetch`（当前） | **2.7 s** |
| `ofetch@1.4.1` | **5.2 s** |

ofetch 只省掉 `request()` 的 18 行，却让冷启动多 2.5 s，而且默认 `retry: 1` 会把 30 s 超时变成 60 s、默认加 `accept` 头（本仓只允许传 `Authorization`）。所以**不引入**。

同样不引入：`dayjs`（timezone 插件内部仍是 `Intl`，省不掉 `apis="intl"`，还多 2–3 个 RTT）、`ufo`（`URLSearchParams` 已够）、`destr`（原生 `JSON.parse` 失败时报错更诚实）、`es-toolkit`/`date-fns`（同组织其他项目实测超预算 / 冷启动 6.2 s）、`pretty-bytes`（Token 单位是 K/M/B 不是字节）、`zod`（API 结构简单，校验收益小于体积）。

图形全部用原生能力：曲线和饼图用 `Canvas`，图标用内联 SVG。

## 构建与校验

```sh
pnpm install
pnpm build   # src/ → vibe-usage.bar
pnpm check   # XML、脚本语法、与 src/ 构建一致
pnpm test    # node --test tests/*.test.js：归一工具、预测、失败合并、四个 provider 的响应解析
```

- `pnpm-workspace.yaml` 的 `allowBuilds: esbuild` 是 pnpm 12 的构建脚本授权；`package.json` 里的 `pnpm.onlyBuiltDependencies` 在 pnpm 12 已被忽略（实测打 WARN），不要再往 package.json 里加。

宿主的 app 二进制自带 `check` 子命令，可以在不连本地 API 的情况下跑真实 Worker 与渲染树：

```sh
/Applications/Metrix.Bar.app/Contents/MacOS/Metrix.Bar check -scheduled -tree vibe-usage.bar
```

它**会真实发网络请求**（读 `~/.vibe-usage/config.json` 的 Key）。诊断信息以 `path: unknown prop` 形式打在树前面，出现即代表有非法 prop。

## 宿主能力边界（实测踩出来的）

- **`Intl` 需要 `apis="intl"`**：不声明时 Worker 里 `Intl is not defined`，整个脚本初始化失败。`<script apis="intl clipboard">`。
- **`Link` 没有 `color` / `textColor` prop**：颜色只能用 `tw` 的 `text-[#…]`。
- **自定义字体加载不了**：Schibsted Grotesk / JetBrains Mono 不可用，数字统一 `font-mono`，靠 `font-light` 与 `tracking` 还原。
- **`Row` 不支持 `items-baseline`**：大数字三段改用单个 `RichText` + span，基线由文本引擎统一。
- **`Chart` 还原不了这张曲线**（末端点、峰值虚线、精确 y 映射、渐变），所以用 `Canvas` 自绘 + 原生绝对定位叠加。
- **`$metrix.quit()` 语义是退出整个 Metrix.Bar**，不是退出单个 dashboard；电源按钮沿用该行为。
- **`.bar` 的 fetch 只能传 `Authorization`**，不要加 `User-Agent` / `Content-Type`。
- **Popover 会被窗口裁剪，但别靠加高面板绕**：筛选菜单是 Popover，宿主按窗口高度裁它。两级菜单最坏 194（子视图 6 行），从筛选按钮下方 85 起算仍在 290 面板内，所以**不加高**——加高 `preferredHeight` 会在底部露出宿主浅色底（`fill: true` 也铺不满）。菜单要长就先压缩行数或分页。
- **tray.content 的 Icon 只收 ≤2048 字节的内联 SVG**：`brand.js` 的官方 path 有 12 KB，会被宿主拒绝（`tray.content invalid or unsupported Icon prop "svg"`）。菜单栏用 `MARK_SMALL`（384 B 的几何简化版），别把 `MARK` 塞进去。
- **菜单栏宽度必须按内容算**：`tray.content` 的 `width` 是硬裁剪边界，固定值在 `$12.68` 这种位数变多时会把字裁掉一截。`tray.js` 用 `charW = 字符数 × 字号 × 0.62` 动态算宽（+ 图标 14 + 间距 5 + 呼吸 4，clamp 到 16..240），别再用固定宽度或 `Spacer`。
- **原生控件不跟随面板深色**：`DateInput` 默认白底。用 `h("Themed", { theme: "dark" })` 包住它。根节点不能直接写 `theme`（`Column` 没有这个 prop，宿主报 `unknown prop`）。
- **筛选值用显示名**：多个原始 model id 会映射到同一个显示名，按 id 去重会在菜单里出现多行同名项；`displayName()` 统一口径。
- **`project` 在真实数据里恒为 `unknown`**（CLI 上传被关时），空维度整组不渲染。

## 截图

README 的图由 Metrix.Bar 本地 API 真实渲染：

```sh
POST /v0/check  {"source": "...", "scheduled": true, "screenshot": {"theme": "dark", "width": 520, "height": 290, "scale": 2}}
# 展开态：把源码里 `expanded: false` 临时替换成 true，高度 810
```
