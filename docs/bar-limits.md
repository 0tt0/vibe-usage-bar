# vibe-usage-bar UI 层：Metrix.Bar 组件能力妥协清单

范围：`src/ui/theme.js` / `src/ui/panel.js` / `src/ui/chart.js`（头部栏 + 「近期消耗」卡 + 底部栏）。
所有尺寸/颜色/字号按 `/tmp/vibe-spec/recent-usage.md`；下列是「源码能力 → Metrix.Bar 能力」之间的每一处落差与替代方案。

## 1. 字体

| 源码 | 落差 | 替代 |
| --- | --- | --- |
| Schibsted Grotesk（Regular/Medium/SemiBold）+ PingFang SC 回落 | `.bar` 不能加载自定义字体 | 文本用系统字体（中文自动回落 PingFang SC）；字重走 tw `font-medium`/`font-semibold`；字距走 `letterSpacing` prop（品牌字标 −0.13） |
| JetBrains Mono（Light/Regular/Medium） | 同上 | 数字统一 `font-mono`（SF Mono）；大数字 `font-light` + span `letterSpacing: -2.64` |
| 中文 Medium 面故意比拉丁轻一档（cascade 技巧） | 无对应能力 | 中文与拉丁同字重，中文视觉略粗于源码 |

## 2. 大数字 `$41.20`（规格 3.2）

| 源码 | 落差 | 替代 |
| --- | --- | --- |
| `HStack(alignment: .firstTextBaseline)` 三段共用 baseline | Metrix 的 `Row` 只支持 `alignItems: start/center/end`，实测 tw `items-baseline` 被拒绝 | 改成**单个 `RichText` + 3 个 span**（22 / 44 / 22），baseline 由文本引擎自然统一 |
| `$` 后 `padding(.trailing, 1)` | span 只有 `paddingStart` | 整数 span `paddingStart: 1` |
| `.` 前 −3、cents 后 −4（负 padding） | `TextSpan` 无负 padding | 用整数 span 的 `letterSpacing: -2.64` 与小数 span `-1.1` 吸收 |
| 单位（M/万/h）`padding(.leading, 2)` | — | 非 `.` 开头的 frac span `paddingStart: 2` |
| `minimumScaleFactor(0.6)` 七位数缩放 | 无对应能力 | 未实现；≥6 位金额理论上会溢出 160pt 列（格式化 ≥100 已去分位，实际很少触发） |
| `contentTransition(.numericText)` 0.28s 滚动 | 可用 `contentTransition:{numeric:true}`，但缓动曲线与源码不同 | 未实现，数字直接替换 |

## 3. 曲线（规格 4）

| 源码 | 落差 | 替代 |
| --- | --- | --- |
| 自绘 Path（pchip 单调三次 + 渐变填充 + 1.5 描边 + 末端 r=3） | 原生 `Chart` 无法还原末端圆点、1×4 刻度、虚线峰值、精确 y 映射（18.5 / 126.5）、28%→2% 渐变，且自带 axes/hover/入场动画 | 用 `Canvas` 自绘：pchip（Fritsch–Carlson，限幅后永不过冲）→ 三次贝塞尔；填充用 4pt 高 `clip` 分带逐带设 alpha 模拟垂直渐变；`circle` 画末端点；整组 `transform translate[3,3]` 实现四周 3pt 留白 |
| `ink` 28%→2% 精确垂直渐变 | Canvas 的 `path` 只有纯色 | 4pt 分带（约 28 带），相邻带 alpha 差 <0.01，肉眼不可辨 |
| `lineCap/.lineJoin: round` | Canvas `path` 无端点/拐角参数 | 使用默认端点（差 0.75pt 圆头） |
| 峰值虚线 `dash[3,3]` 1pt | — | 原生 `Box` + `border-t border-dashed`（虚线节奏由渲染器决定） |
| hover 十字准线 + 单行/表格 tooltip（4.9） | Canvas 只有 `onFrame` 指针输入（60fps 常驻），无常驻 hover 事件 | 未实现 hover 层 |
| 刻度 1×4 @20%、峰值标注、零线 1pt ink 14% | — | 原生绝对定位 `Box`/`Text` 叠加，与 Canvas 共用同一坐标系 |

## 4. 卡片底板（规格 0.4）

| 源码 | 落差 | 替代 |
| --- | --- | --- |
| `#1E2227 → #181B1F` 垂直渐变 | Metrix 有 `linearGradient`，但文档未定义 `angle` 语义 | `linearGradient: { from, to, angle: 180 }`（按 CSS/SwiftUI 惯例 = top→bottom）。**无 GUI 截图可验证方向** |
| 顶部 1pt 白 7% 高光，用 `cornerRadius` 高的渐变遮罩只在顶部一条、向两角渐隐 | 无「描边 + 渐变遮罩」组合 | 1pt 顶部圆角线（`rounded-t-[10px]` + white 7%），两侧不做渐隐 |
| 投影 `black 45% radius 1 y 1` | — | `shadow { x:0, y:1, blur:1, spread:0, color:"#00000073" }` |

## 5. 控件与交互

| 源码 | 落差 | 替代 |
| --- | --- | --- |
| `modernHitArea()`：四周各外扩 4pt 命中区 | tw 的负 margin + padding 会干扰 flex 排布 | 未实现，命中区 = 视觉区 |
| 头部/底栏按钮 hover → text 100% | 无 group hover，只能给文字自身加 `hover:text-…` | 指针落在字形上才变色（chip、网页版/排行榜/设置、展开详情同理） |
| 「设置」入口 | Metrix 无「打开宿主设置页」API | 保留视觉位置与样式，但**不可点**（静态标签） |
| 筛选图标 `line.3.horizontal.decrease` + 筛选菜单（2.3） | 菜单不在本次范围 | 图标按规格渲染（12pt、26×20 画框），**不可点** |
| SF Symbol 图标（↗ / ⌄ / ⇅ / ⏻ / 感叹号） | 无 SF Symbols | 内联 SVG 单色遮罩（12×12 viewBox、`currentColor`、圆头描边），尺寸用 `fontSize` |
| 「电源」= 退出 Vibe Usage | Metrix 无「退出本 dashboard」 | 接 `$metrix.quit()`（退出整个 Metrix.Bar）；语义最近但影响面更大，需要产品确认 |
| 大数字点击切换指标 | — | `cycleBigMetric()` |
| 小统计行可点击（源码点行也换指标） | store 只暴露 `cycleBigMetric()`，没有「设为某指标」 | 行不可点（避免点「费用」却循环到别处） |
| chip 放不下时 `ViewThatFits` 回退（只留生效周期） | — | 未实现；520 宽下 5 个 chip + 筛选图标实测约 240pt，不会溢出 |
| `AI 工时` 标签溢出 36pt 标签列（`fixedSize`） | 无 fixedSize | 标签列用 `minWidth: 36`（不截断），该行值列右移 0.5pt，其余行仍对齐 46 |
| 行内 `RecentUsageWords(spacing: 4.5)` 词间距 | 无按词重排能力 | 直接用字符串（普通空格） |

## 6. 组件 prop 命名（实测修正，非规格落差）

`check` 实测结果，与文档表格不同：

- `Text` / `Icon` / `Link` **没有** `color` prop → 文字色走 `tw` 的 `text-[#RRGGBBAA]`，图标用 `textColor`。
- `Icon` **没有** `size` prop → 用 `fontSize`（= 画框边长）。
- `Spinner` 不接受 `size` / `color` → 用 `tw="size-[12px] text-[…]"`。
- `RichText` 的 span 字段是 `{ text, size, weight, color, letterSpacing, paddingStart }`（`TextSpan`），不是 `fontSize/textColor`。

## 7. 数据层相关（不属本文件，但影响验证）

`Metrix.Bar check vibe-usage.bar` 在 worker 初始化阶段报 `ReferenceError: Intl is not defined`。
根因不在 UI 层：`src/store.js` / `src/format.js` 在渲染路径上用 `Intl.DateTimeFormat`，而 Metrix.Bar 的 `Intl` 需要
`<script apis="… intl">` 显式开启（见 metrix-bar-format.md「Intl, Temporal, and time zones」），当前 `build.mjs` 只声明了
`apis="clipboard app"`。

已验证修复：把 `build.mjs` 的 `apis` 改成 `clipboard app intl` 后，用同一份 `src/` 产物打出的 `.bar` 在真机
`Metrix.Bar check -tree` 下**零诊断**并正常渲染出面板树。该文件不属本次改动范围，需由负责 `build.mjs` 的同学加一个词。

## 8. 已实现的验证

- `node --check` 三个文件均通过。
- `node build.mjs` 与 `node build.mjs --check` 通过。
- 真机 `Metrix.Bar check -tree`：用 stub store 产出 7 个变体（ready / loading+faded / loading+无数据 / empty / error+有数据 / error+无数据 / expanded），全部无诊断，逐节点核对了尺寸、字号、颜色、透明度与交互回调。
- 真机 `Metrix.Bar check -tree`：真实 `src/` 产物（`apis` 加 `intl` 后）同样零诊断，初始 idle 态渲染为「—」+ 空曲线 + 空轴行。
- 曲线数学单测（21 条断言）：峰值→18.5、零→126.5、点全部落在 [18.5, 126.5]、控制点不过冲、填充闭合到底边 128、渐变 28%→2% 单调、末端点 r=3 在最后一点、留白 3pt、空/单点/全零/非法值/peak.y 缺失与越界。
