# 模块契约（数据层 ↔ UI 层）

写代码前先读这一页。两边各自实现，只通过这里的接口耦合。

## 文件归属

| 文件 | 负责 | 说明 |
| --- | --- | --- |
| `src/api.js` | 数据层 | Key 解析 + 两个 GET，不引用 UI |
| `src/quota/*` | 数据层 | 订阅配额：五家产品的取数、历史采样、预测与显示模型（不引用 UI） |
| `src/tz.js` / `src/format.js` | 数据层 | 时区计算、数字/时长格式化（纯函数） |
| `src/grid.js` | 数据层 | 周期定义与槽位网格 |
| `src/aggregate.js` | 数据层 | 单遍扫描 + 分布/今日/热力/环比 |
| `src/derive.js` | 数据层 | `view()` 派生 |
| `src/state.js` / `src/persist.js` / `src/host.js` | 数据层 | 状态、缓存、宿主探测（叶子） |
| `src/store.js` | 编排 | `reload` / `view` / facade 导出 |
| `src/ui/theme.js` | UI 层 | 色板 / 布局 / 原子组件（htm） |
| `src/ui/*.js` | UI 层 | panel / header / footer / big-number / details / ring / rows / chart / heatmap / filters / labels / quota-row / quota-card / quota-gauge / widget / tray |
| `src/main.js` | 接线 | `scheduled` / `render` / `event` |
| `build.mjs` | 构建 | 注入 `.bar` 模板 |

## 数据来源（已实测）

- `GET https://vibefriends.com/api/usage?days=7&tz=Asia/Shanghai`
  → `{ account, buckets[], sessions[], hasAnyData, names }`
- `GET https://vibefriends.com/api/usage/activity?days=7&tz=...&granularity=day|hour`
  → `{ activeSeconds, workSeconds, parallel, series[{periodStart,activeSeconds,workSeconds}], firstBucketStart, since }`
- 认证：`Authorization: Bearer vbu_…`
- Key 顺序：① 设置里的 secret input `apiKey`；② 本机 `~/.vibe-usage/config.json` 的 `apiKey`（经 `<file>` 权限 + `$metrix.readFile`）。两者都支持，secret 优先。

**重要**：实测该账号 `/api/usage/activity` 返回空 series（`activeSeconds: 0`）。因此：

- 活跃时长优先用 activity；为空时回退 `Σ sessions[].activeSeconds`。
- AI 工时只有 activity 有；为空时显示 `—`（不是 0）。

## 时间范围

| UI | 查询 | 粒度 |
| --- | --- | --- |
| `今天` | `from=<本地零点 ISO>` | hour |
| `24H` | `days=1` | hour |
| `7D` | `days=7` | day |
| `30D` | `days=30` | day |
| `90D` | `days=90` | day（客户端按周聚合） |

`tz` 始终带 `$metrix.timeZone`（或 `Intl.DateTimeFormat().resolvedOptions().timeZone`）。

## `format.js` 导出

```js
export function money(n)                 // 41.2 → "$41.20"；<0.01 → "$0.0012"；0 → "$0.00"
export function bigMoney(n)              // 41.2 → { symbol:"$", int:"41", frac:".20" }；>=100 去掉分位；null → null
export function tokens(n)                // 65532100 → "65.5M"（三位有效数字、去尾零）；<1000 精确
export function duration(sec)            // 11520 → "3h 12m"；整点 → "4h"；<1h → "48m"；<60s → "47s"
export function relativeTime(ms)         // → { num:"26", text:"分钟前" }；<60s → { num:"", text:"刚刚" }
export function periodLabel(range)       // "today" → "今天"，"24h" → "24H" …
export function axisValue(kind, v)       // kind: "cost"|"tokens"|"active" → 曲线顶部峰值标注
export function clockLabel(date, tz)     // → "9:00"
export function dayLabel(date, tz)       // → "11/18"
```

## 订阅配额（`src/quota/` ↔ `src/ui/quota-*.js`）

`loadAll({ claudeCredentials })` → `ProviderUsage[]`（顺序固定 = `claude / codex / gemini / grok / cursor`）；
单个产品失败不抛异常，折成 `status:"error" | "missing"` 卡片。`mergeUsage(prev, next)` 在失败且有旧窗口时保留旧数据。

`view().quota` 是 UI 唯一入口：

```js
{
  status: "idle" | "loading" | "ready",
  mode: "used" | "remaining",        // 来自设置 quotaRemaining
  selected: string | null,           // null = 概览态
  counts: { total, attention, urgent, brisk },   // total = 有额度的订阅数
  hasData: boolean, hasError: boolean,
  items: [{
    id, name, plan, url, status, extras,
    chips:  [{ label:"5h", pct:"62" }],          // 概览行最多两个，短的在前
    primary: { label, used, remaining, value, valueText, comment:{text,tone}, forecast, reset:{kind,text}, trendable, atReset },
    windows: [ …每个额度窗口一行（单品态）… ],
    level: "urgent" | "brisk" | "calm" | "none",
    arc: number | null,                          // 30pt 圆按钮的进度弧
    full: boolean,                               // 用尽 → 12 点红点
    whiteDot: boolean,                           // 取不到数据 → 右上角白点
    message: { kind:"error"|"missing"|"loading", title, reason?, hint, retry } | null,
    selected: boolean,
  }],
}
```

`error` / `hint` 在数据层是 i18n key（`{key, args}`），译文只在 `quota/view.js` 里取。
UI 组件：`QuotaRow(quota)`（概览行）、`QuotaCard(quota)`（卡）；Canvas 几何在 `quota-gauge.js`（`barCommands` / `ringCommands` / `buttonCommands`）。

## `store.js` 导出

```js
export const state                        // { range, status, error, usage, activity, lastLoadedAt, expanded, quota… }
export const RANGES                       // [{ id:"today", label:"今天" }, …]
export async function reload(env)          // 拉当前 range（去重、保留旧数据）
export async function refresh(env)         // 手动刷新（同一函数即可）
export function setRange(id)               // 切周期，触发 invalidate
export function toggleFilterMenu(open?)
export function toggleFilter(dimension, id)
export function clearFilters()
export function setCustomRange(from, to)
export function clearCustomRange()
export function toggleExpanded()
export function selectQuota(id?)           // 概览 / 单品切换（再点同一个回概览）
export function retryQuota()               // 绕过 5 分钟 TTL 重读配额
export function reloadQuota(force?)        // scheduled 用；未过期是空操作
export function view()                     // 见下，UI 唯一数据入口
```

`view()` 返回：

```js
{
  status: "idle"|"loading"|"ready"|"error",
  faded: boolean,          // 切周期时旧数据保留并淡化
  hasData: boolean,        // 该周期成功读取且有数据
  error: string|null,
  range: string,
  cost: { text:"$41.20", big:{symbol,int,frac}|null },   // big 为 null → 显示 "—"
  tokens: { text:"65.5M" },
  active: { text:"3h 12m" },
  work: { text:"4h 28m"|"—" },
  rows: [ { key:"tokens"|"active"|"work", label, value } ], // 固定：Token / 活跃 / AI 工时（费用在大数字）
  series: [ { x:0..1, y:number } ],   // 已归一；空数组表示无曲线
  axis: { start:"9:00", ticks:[{x:0.33,label:"11:00"},{x:0.66,label:"13:00"}], end:"现在" },
  peak: { y: 18.5..126.5, label:"$9.4" } | null,
  dist: {                                  // 展开详情用；按当前周期与槽位过滤
    models:    [{ label, tokens, cost, share }],   // Token 降序，unknown 已剔除
    sources:   [{ label, tokens, cost, share }],
    projects:  [{ label, tokens, cost, share }],
    hostnames: [{ label, tokens, cost, share }],
    composition: [{ label:"缓存"|"输入"|"输出", tokens, share }],
  },
  distMetrics: { models:"tokens"|"cost", sources:…, projects:…, hostnames:… },
  today: { cost:"$12.34", tokens:"65.5M", costValue, tokenValue },  // 小组件用，固定今日
  compare: { delta: 0.23, text:"+23%", direction:"up"|"down"|"flat" } | null,
  heatmap: [{ date:"2026-09-04", tokens: 12345, level: 0..4 }],  // 91 天，升序
  filters: { sources:[], models:[], projects:[], hostnames:[] },
  filterOptions: { sources:[{id,label}], models:[…], projects:[…], hostnames:[…] },
  filterOpen: boolean,
  custom: { from:"YYYY-MM-DD", to:"YYYY-MM-DD" } | null,
  lastLoadedAt: number,
  sync: { kind:"ok"|"syncing"|"error"|"never", text:"26", suffix:"分钟前同步", detail?:string },
  quota: { … },   // 见「订阅配额」一节
}
```

`series[].x` 为 0…1 的槽位中心比例；`y` 是原始数值（不是像素），UI 按 `peak` 自行映射。

## 模块契约

```js
// src/ui/details.js
export function Details(v)            // 244×252 四卡网格，读 v.dist / v.distMetrics；切口径调 toggleDistMetric(dim)

// src/ui/widget.js
export function widget(v)             // → { small, medium, large }，用 v.today 与 v.series / v.dist

// src/ui/tray.js
export function trayOutput(v)         // → { title, icon?, content? }（content 需 caniuse("render.tray.content")）
export function trayMenu(v)           // → MenuItem[]

// src/share.js
export async function copyPanel(v)    // 截图 → 剪贴板
export async function savePanel(v)    // 截图 → 保存 PNG
```

`dist` 的每项是 `{ label, tokens, cost, share }`，`share` 是按 Token 算的；UI 切到「费用」口径时自行按 `cost` 重算排序与占比。

## 布局常量（两端共用，UI 层实现）

```
panelWidth 520 · cardInset 12 · cardPadding 16 · textInset 28
cardCornerRadius 10 · cardSpacing 8 · leadingColumnWidth 160
cardBodyHeight 148 · headerHeight 40 · footerHeight 38
```

## 颜色

```
panel #131619 · cardTop #1E2227 · cardBottom #181B1F
text #E7EBEE · secondary 62% · tertiary 50% · separator 14% · chip 10% · placeholder 7%
amber #E7B369 · red #E8796C · ink #EDE9E1
```

## 字体

`.bar` 不能加载 Schibsted Grotesk / JetBrains Mono。替代：

- 文本 → 系统字体（默认，中文 PingFang SC）
- 数字 → `font-mono`（SF Mono），用 `tw` 的 `text-[44px]`、`font-light`、`tracking-[-2.64px]` 还原字号/字重/字距
