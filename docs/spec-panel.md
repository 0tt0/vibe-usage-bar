# 新版面板视觉规格：头部栏 / 「近期消耗」卡 / 底部栏

面向 Metrix.Bar 原生组件 1:1 复刻。所有数值取自源码，标注 `文件:行号`。

---

## 0. 全局 token（先落地这些，后面全部引用）

### 0.1 布局常量 — `VibeUsage/Views/Modern/ModernTheme.swift:16-38`

| 名称 | 值 | 说明 |
|---|---|---|
| `panelWidth` | 520 | 面板固定宽，永不变化 |
| `panelCornerRadius` | 16 | 面板圆角 |
| `cardInset` | 12 | 卡片距面板左右边 |
| `cardPadding` | 16 | 卡片内边距 |
| `textInset` | 28 | 面板内文字左/右边（12+16） |
| `cardSpacing` | 8 | 卡片之间垂直间距 |
| `cardCornerRadius` | 10 | 卡片圆角（continuous） |
| `leadingColumnWidth` | **160** | 卡片左列宽（大数字/统计列） |
| `cardBodyHeight` | **148** | 卡片 body 高（订阅配额与近期消耗共用） |

推导值（复刻时必须一致）：

- 卡片外宽 = 520 − 12×2 = **496**
- 卡片内容宽 = 496 − 16×2 = **464**
- 曲线列宽 = 464 − 160 = **304**
- 卡片总高 = 16 + 20(标题行) + 8 + 148 + 16 = **208**
- 卡片 body 起始 y（相对卡片顶）= 16 + 20 + 8 = **44**

### 0.2 颜色 — `ModernTheme.swift:42-78`

| 名称 | Hex | Opacity | 用途 |
|---|---|---|---|
| `panel` | `#131619` | 100% | 面板底 |
| `cardTop` | `#1E2227` | 100% | 卡片渐变上端 |
| `cardBottom` | `#181B1F` | 100% | 卡片渐变下端 |
| `text` | `#E7EBEE` | 100% | 主文字 |
| `strongText` | `#E7EBEE` | 86% | 次强文字（「同步出错」） |
| `secondaryText` | `#E7EBEE` | 62% | 次要文字 / 未选中 chip |
| `tertiaryText` | `#E7EBEE` | 50% | 单位、小图标、`$` 符号 |
| `separator` | `#E7EBEE` | 14% | 头部/底部竖分隔线 |
| `chip` | `#E7EBEE` | 10% | chip 选中填充 |
| `placeholder` | `#E7EBEE` | 7% | 加载灰块 |
| `prominentLabel` | `#16191C` | 100% | 主按钮上的字色 |
| `amber` | `#E7B369` | 100% | 用得快 |
| `red` | `#E8796C` | 100% | 快用完 / 错误 |
| `ink`（曲线墨色） | `#EDE9E1` = rgb(237,233,225) | 见各处 | 曲线、末端点、hover 环 |
| `blockTop` | `#2A2E34` | 100% | 浮层/hover 块渐变上端 |
| `blockBottom` | `#22262B` | 100% | 浮层/hover 块渐变下端 |
| `markerFill` | `#1B1E23` | 100% | hover 圆点填充 |

`RecentUsageStyle` 定义在 `ModernRecentUsage.swift:40-47`。

### 0.3 字体 — `ModernTheme.swift:82-113`

- 拉丁/数字：**Schibsted Grotesk**（Regular / Medium / SemiBold），中文回落 **PingFang SC**（Medium 面故意用 Regular 面的 cascade list，即中文比拉丁轻一档）。
- 数字：**JetBrains Mono**（Light / Regular / Medium）。
- 全项目只有 4 个字号：**44 / 22 / 13 / 11**。

### 0.4 卡片底板 — `ModernTheme.swift:118-136`（`ModernCardBackground`）

- 圆角 10（continuous），`#1E2227 → #181B1F` 垂直渐变。
- 顶部高光：`strokeBorder(white 7%, lineWidth 1)`，用 `cornerRadius`(10) 高的自上而下渐变遮罩 → 只在顶部 1pt 一条、向两角渐隐。
- 投影：`black 45%, radius 1, x 0, y 1`。

### 0.5 命中区扩展 — `ModernPanelChrome.swift:355-359`

`modernHitArea()` = `padding(4)` → `contentShape` → `padding(-4)`：文字/图标**视觉位置不变**，点击热区四周各外扩 4pt。所有头部/底部小按钮都有。

---

## 1. 头部栏（`ModernHeaderBar`，`ModernPanelChrome.swift:9-70`）

### 1.1 容器

| 项 | 值 |
|---|---|
| 结构 | `HStack(spacing: 0)` |
| 高度 | **20**（`frame(height: 20)`，:48） |
| 内边距 | 上 **12**（:49）、下 **8**（:50）、左右 **28**（:51） |
| 头部总高 | **40**（12 + 20 + 8） |
| 左 | 「Vibe Usage」 |
| 中 | `Spacer(minLength: 12)` |
| 右 | 一个 `HStack(spacing: 16)`（:38），整体 `.font(text(13))` |

### 1.2 左侧字标

| 项 | 值 |
|---|---|
| 文案 | `Vibe Usage`（`AppConfig.displayName`，`VibeUsage/Models/AppConfig.swift:20`） |
| 字号/字重 | 13，**SemiBold**（`text(13, .semibold)`，:16） |
| 字距 | `tracking(-0.13)`（:17，即 −0.01em） |
| 颜色 | `text` `#E7EBEE` 100% |

### 1.3 右侧三入口（间距 16）

顺序：**网页版 ↗ / 排行榜 ↗ / 设置**。

**网页版 / 排行榜**（`webLink`，:55-69）

| 项 | 值 |
|---|---|
| 文案 | 「网页版」「排行榜」（无空格、无标点） |
| 字号 | 13，Regular（继承外层 `.font(text(13))`） |
| 文字+箭头间距 | **3**（`HStack(spacing: 3)`，:58） |
| 箭头 | SF Symbol `arrow.up.right`，**7pt bold**（:61），`opacity(0.8)` |
| 颜色 | `secondaryText` `#E7EBEE` 62%；hover → `text` 100% |
| 按下 | `opacity(0.7)` |
| 点击 | 打开 `usageServer.url(for:)`（`usage` / `rank`） |

**设置**（:41-46）

| 项 | 值 |
|---|---|
| 文案 | 「设置」 |
| 字号 | 13，Regular |
| 颜色 | `secondaryText` 62%；hover → `text` 100% |
| 无箭头、无图标、无底色 | — |

### 1.4 「发现更新」chip（条件出现，`hasUpdate == true`）

| 项 | 值 |
|---|---|
| 位置 | 紧接字标右侧，`padding(.leading, 8)`（:33） |
| 结构 | `HStack(spacing: 4)`：`arrow.up`（8pt bold）+「发现更新」`text(11, .medium)` |
| 尺寸 | 高 **18**（`frame(height: 18)`，:30）；左内边距 **6**、右内边距 **8**（:28-29） |
| 形状 | Capsule，填充 `chip` = `#E7EBEE` 10% |
| 颜色 | 文字/图标 `text` 100% |

### 1.5 分隔

- 头部栏内部**无横线、无竖线**；三个右侧入口仅靠 16pt 间距分隔。
- 头部与下方内容之间也**无分隔线**；当启用订阅 ≥2 时下方是 34pt 高的「概览」行（`ModernPanelChrome.swift:80-116`），否则插入 `Color.clear.frame(height: 4)`（`ModernPanelView.swift:107`）。

### 1.6 hover / 按下态汇总

所有头部按钮（含「设置」）共用 `ModernTextButtonStyle`（:300-345）：
- 默认 `color`（传 `secondaryText`）；
- hover 且 enabled → `text` 100%；
- 按下 → 整体 `opacity(0.7)`。

---

## 2. 「近期消耗」卡片

### 2.1 卡片与标题行（`ModernPanelView.swift:194-214`，`ModernCard`）

| 项 | 值 |
|---|---|
| 卡片 | 宽 496、圆角 10、渐变底（见 0.4）、内边距 16 |
| 标题行 | `HStack(spacing: 8)`，高 **20**（:208） |
| 标题 | 「近期消耗」，`text(13, .semibold)`，`secondaryText` 62%（:202-204） |
| 标题行右 | `RecentUsageControls()`（仅 `appState.isConfigured` 时出现，`ModernPanelView.swift:172-174`） |
| 标题 → body | **8**（`VStack(spacing: 8)`，:200） |
| body | 高 **148**，宽 464 |

### 2.2 时间范围 chip 行 + 筛选图标（`RecentUsageControls`，`ModernUsageFilters.swift:61-147`）

**容器**

| 项 | 值 |
|---|---|
| 结构 | `HStack(spacing: 2)`（:68），末尾接 `filterButton` |
| 右外挂 | `.padding(.trailing, -7)`（:78）——筛选图标的 6pt 内边距故意溢出到文字边（28pt）之外，视觉右缘落在 35pt 处 |
| 溢出策略 | `ViewThatFits(in: .horizontal)`：先试「全部 5 个周期 + 生效条件」，放不下则只保留**生效中**的周期（:71-75） |

**单个 chip（`RecentUsageChip`，:201-223）**

| 项 | 值 |
|---|---|
| 高 | **20**（`frame(height: 20)`，:213） |
| 水平内边距 | **8**（:212） |
| 圆角 | **Capsule**（全圆角） |
| 选中填充 | `ModernTheme.chip` = `#E7EBEE` **10%** |
| 未选中填充 | `.clear`（透明） |
| 字号 | **11** |
| 字重 | 选中 **Medium**，未选中 **Regular**（:208-209） |
| 字体族 | 「今天」用 `text()`（Schibsted Grotesk）；**其余全部用 `mono()`（JetBrains Mono）**——判定条件 `range != .today`（:90、:96） |
| 颜色 | 选中 `text` 100%；未选中 `secondaryText` 62%；hover → `text` 100% |
| 截断 | `lineLimit(1)` + `truncationMode(.middle)` |
| 文案 | `今天` / `24H` / `7D` / `30D` / `90D`（`UsageFilterSummary.periodLabel`，`RecentUsageDisplay.swift:474-483`）；自定义时额外一个 `11/3–11/18` 形式的 mono 选中 chip |
| 条件 chip 文案 | `UsageFilterSummary.label`：单值 `Codex`，多值 `Codex +1`（首个 + 数量），`RecentUsageDisplay.swift:436-443`；自定义区间 `11/3–11/18`（:445-452） |

**周期 chip 与条件 chip 之间的竖线**（:97-102）

| 项 | 值 |
|---|---|
| 尺寸 | 1 × **12** |
| 颜色 | `text` **16%**（注意：不是 `separator` 的 14%） |
| 外边距 | 水平各 **4**（`padding(.horizontal, 4)`） |
| 条件 | 至少有一个周期 chip，且（显示了全部周期 或 存在生效条件） |

**筛选图标**（:116-137）

| 项 | 值 |
|---|---|
| 图标 | SF Symbol `line.3.horizontal.decrease` |
| 字号 | **12**，Regular（:120） |
| 画框 | 14 × **20**（:121）+ 水平 padding **6** → 占位 26 × 20 |
| 形状 | Capsule |
| 背景 | 菜单打开时 `chip`（`#E7EBEE` 10%），否则透明 |
| 颜色 | 关闭时 `secondaryText` 62%；打开时 `text` 100%；hover → `text` |
| 提示 | tooltip「筛选」，a11y「筛选」 |

### 2.3 筛选菜单外观（`UsageFilterMenuOverlay`，`ModernUsageFilters.swift:226-256`）

面板级 overlay 绘制（可覆盖下方卡片与底栏），锚定筛选图标。

| 项 | 值 |
|---|---|
| 主菜单宽 | **186**（:255） |
| 内边距 | **6**（:256） |
| 行高 | **26**（:257） |
| 主菜单总高 | 6×2 + 26×4 + **7**（分隔块）+ **24**（「清除筛选」行）= **135**（:259） |
| 位置 | 右缘与图标对齐（`x = anchor.maxX - width`），y = 图标顶 + **24**；距面板边至少 **8**（`edgeInset`，:258） |
| 子菜单 | 在主菜单左侧 **4** 处展开，首行与该行齐平；宽度：时间 **204**、终端 **184**、工具 **150**、模型 **184**（:388-395） |
| 行 | 圆角 **6**，左右 padding **8**，hover/展开时填充 `text` **8%**（:349-376） |
| 行内 | 标签 `text(11)` `secondaryText`；值 `text(13)`/`mono(13)`，已设置 → `text` + Medium，未设置 → `strongText`；行尾 `chevron.right` **7.5 bold** `secondaryText` |
| 分隔线 | 1pt，`text` **8%**，水平缩进 8，垂直 padding 3 |
| 「清除筛选」 | 24pt 行，`text(13)` Regular，`secondaryText` |
| 灯（lamp） | 12 × 12 圆井；亮 `#EEF0F2`、暗 `#2B3036`、井底 `#0D1013`；半选时中间一条 6×2 的 `#C9CDD1` |
| 浮层底板 | `RecentUsageBlockBackground(cornerRadius: 10)`（见 2.8） |

---

## 3. 左侧统计列（`RecentUsageNumbers`，`ModernRecentUsage.swift:293-440`）

### 3.1 列布局

| 项 | 值 |
|---|---|
| 宽 | **160**（`ModernTheme.leadingColumnWidth`） |
| 高 | **148** |
| 结构 | `VStack(alignment: .leading, spacing: 0)`：顶部组（大数字 + 标签 18）→ `Spacer(minLength: 0)` → 底部三行（各 18） |
| 大数字占位 | `frame(height: 58).padding(.vertical, -7)` → 实际 44（:466-467，模拟 CSS `line-height: 1`） |
| 顶部组高 | 44 + 18 = **62** |
| 底部行组高 | 3 × 18 = **54** |
| 剩余空隙 | 148 − 62 − 54 = **32**（由 Spacer 吸收，数字贴顶、三行贴底） |

### 3.2 大数字 `$41.20` 的三段（`RecentUsageBigNumber`，:442-532）

对齐方式：`HStack(alignment: .firstTextBaseline, spacing: 0)`——**三段共用 first text baseline**，不是居中对齐。

| 段 | 字号 | 字重 | 字体 | 颜色 | 字距/微调 |
|---|---|---|---|---|---|
| `$`（symbol） | **22** | Light | JetBrains Mono | `tertiaryText` = `#E7EBEE` **50%** | `tracking(1)`（合并 Text 路径，:482）/ 拆分路径 `padding(.trailing, 1)`（:504） |
| `41`（integer） | **44** | Light | JetBrains Mono | `text` 100% | `tracking(-2.64)`（:484、:508，即 −0.06em） |
| `.20`（fraction） | **22** | Light | JetBrains Mono | `secondaryText` = `#E7EBEE` **62%** | `.` 前 −3 后 −4（:511）；cents `tracking(-1.1)`（:513） |
| 单位（`M`/`万`/`h` 等） | **22** | Light | JetBrains Mono | `secondaryText` 62% | `padding(.leading, 2)`；若下一段是 integer 再 `padding(.trailing, 7)`（:520-521） |

其它：

- `lineLimit(1)`、`minimumScaleFactor(0.6)`（:462-463）——七位数金额会缩不放行。
- 变灰态（134s，「暂无数据」）：三段统一 `text` **30%**（:461、:481、:503、:515、:519）。
- 数字滚动：`contentTransition(.numericText(value:))` + `.easeInOut(duration: 0.28)`（:526-531）。
- 点击大数字 → 切换单位（费用 人民币/美元；Token M,B / 万,亿）。`$` 为美元，人民币用 **`¥`（半角）**，不是全角 `￥`（`RecentUsageDisplay.swift:77-80`）。

### 3.3 「预估费用」标签

| 项 | 值 |
|---|---|
| 文案 | `预估费用`（费用）／`总 Token`（Token）／`活跃时长`（活跃）（`RecentUsageDisplay.swift:206-212`） |
| 字号/字重 | **11**，Regular |
| 颜色 | `secondaryText` 62% |
| 高度 | **18**（`frame(height: 18)`，:315） |
| 位置 | 大数字正下方，左对齐 |

### 3.4 三行小统计（`RecentUsageRowLabel`，:558-618）

顺序固定：**另外两个指标**（费用/Token/活跃 中除当前大数字外的两个）→ **AI 工时**（`RecentUsageFigures.rows(besides:)`，`RecentUsageDisplay.swift:229-231`）。

| 项 | 值 |
|---|---|
| 行高 | **18** |
| 结构 | `HStack(spacing: 10)` |
| 标签字号 | **11**，Regular |
| 标签颜色 | `secondaryText` 62%；可点击行 hover → `text` 100%（AI 工时不可点，不亮） |
| 标签列宽 | **36**（`frame(width: 36, alignment: .leading)`，:586）；「AI 工时」故意溢出半点到 10pt 间隙里而非截断（`fixedSize()`） |
| 数值字号 | **13**，**Medium**，JetBrains Mono（`mono(13, .medium)`，:601） |
| 数值颜色 | `text` 100%；变灰态 → `secondaryText` 62%（:602） |
| 词间距 | 4.5（`RecentUsageWords(spacing: 4.5)`，:600），`firstTextBaseline` 对齐——比字体自带空格更紧，对应设计稿负 `word-spacing` |
| 行标签 | `费用` / `Token` / `活跃` / `AI 工时`（`RecentUsageDisplay.swift:214-222`） |

### 3.5 数值格式规则

| 指标 | 规则 | 例子 | 源码 |
|---|---|---|---|
| 费用 | `$%.2f`；<0.01 用 `$%.4f`；0 → `$0.00`；人民币 `¥`，固定汇率 7 | `$41.20`、`$0.0012` | `Formatters.swift:37-42`、`RecentUsageDisplay.swift:77-80` |
| 费用（大数字，≥100） | **去掉分位**，四舍五入到整数 | `$124`（悬停才看精确 `$124.37`） | `RecentUsageDisplay.swift:34-46` |
| Token | K/M/B，**三位有效数字**，去尾零；<1000 精确 | `65.5M`、`1.04B`、`421M`、`210K` | `Formatters.swift:105-121` |
| Token（中文单位） | 只用 万/亿，<10000 精确 | `6550万`、`1.2亿` | `Formatters.swift:124-133` |
| 时长 | `<60s` → `Ns`；<1h → `Nm`；整点 → `Nh`；否则 `%dh %02dm`（分钟补零） | `3h 12m`、`4h 28m`、`19h 05m`、`47h`、`48m`、`0m` | `RecentUsageDisplay.swift:49-58` |
| 精确值（hover） | 费用 `$%.4f`；Token `en_US` 千分位 | `$41.2037`、`65,532,100` | `RecentUsageDisplay.swift:186-198` |

> 注意：`4h 28m` 与 `3h 12m` 是**同一个 formatter**，空格是普通空格；渲染时按空格切词、用 4.5pt 间距重排（`RecentUsageWords`，:620-645）。

---

## 4. 趋势曲线（右侧 304 × 128）

### 4.1 坐标系与尺寸（`RecentUsagePlotLayout`，:703-747）

| 项 | 值 |
|---|---|
| 曲线区 | 宽 **304**（自适应）、高 **128**（`cardBodyHeight 148 − spacing 2 − axisHeight 18`，:706） |
| 曲线区 → 轴标签 | **2**（`spacing`，:705） |
| 轴标签行高 | **18**（`axisHeight`，:704） |
| x 轴 | 归一化 0…1，映射到 304；第 0 个 slot 的左缘 = 0，最后一个 slot 的右缘 = 1 |
| y 轴 | 峰值映射到 `peakY`，零线在 `height − 1.5` |
| 峰值虚线 y | **18.5**（`labelBottom 14 + markerRadius 4 + 0.5`，:718） |
| 零线 y | **126.5**（`height − 1.5`，:727） |
| y 公式 | `y = 126.5 − value/peak × (126.5 − 18.5)`（:726-730） |
| 峰值标注带 | y 2…14（高 12），曲线永不进入该带 |

### 4.2 顶部峰值标注 `$9.4`

| 项 | 值 |
|---|---|
| 文案 | `axisLabel`：费用 ≥10 → 整数（`$63`）；≥1 → 1 位小数（`$9.4`）；<0.01 → 原样；Token → `15M`/`1510万`；活跃 → `48m`（`RecentUsageDisplay.swift:355-380`） |
| 字体 | JetBrains Mono **11** Regular |
| 颜色 | `secondaryText` 62% |
| 位置 | 左上角，`offset(y: 2)`，`fixedSize()`（:816-825） |
| 高度 | 12 |

### 4.3 峰值虚线

| 项 | 值 |
|---|---|
| 线宽 | **1** |
| 虚线 | `dash: [3, 3]`（:829） |
| 颜色 | `text` **12%**（`#E7EBEE` 12%，注意比 `separator` 更淡） |
| 范围 | 通宽（edge to edge），y 偏移 = `peakY − 0.5` = 18.0（:831） |

### 4.4 渐变填充

| 项 | 值 |
|---|---|
| 范围 | 曲线 → 曲线首尾垂到 `size.height`（底边）闭合（:914-921） |
| 渐变 | `ink` **28%**（曲线最高点处）→ `ink` **2%**（底边），纯垂直（:922-926） |

### 4.5 描边

| 项 | 值 |
|---|---|
| 线宽 | **1.5**（:927） |
| 端点/拐角 | `lineCap: .round`、`lineJoin: .round` |
| 颜色 | `ink` **92%**（`#EDE9E1` @92%） |
| 插值 | **Fritsch–Carlson 单调三次**（pchip）Bézier，永不过冲（不越过峰值线、不低于 0），代码 :934-971 |
| 起点规则 | 固定起始区间（今天/7D/…）从 x=0、value=0 起；滚动 24H 从第一个值起（`RecentUsageDisplay.swift:322-330`） |

### 4.6 基线

| 项 | 值 |
|---|---|
| 位置 | `y = height − 0.5`（= 127.5） |
| 线宽 | **1** |
| 颜色 | `ink` **14%**（:911） |

### 4.7 末端圆点

| 项 | 值 |
|---|---|
| 半径 | **3**（`endDotRadius`，:714）→ 直径 6 |
| 位置 | 最后一个点（x = 右缘） |
| 填充 | `ink` 100% |
| 画布额外留白 | 宽、高各 +3，保证点不被裁（:930-932） |

### 4.8 X 轴刻度

**曲线上的小竖标**（:780-786）

| 项 | 值 |
|---|---|
| 尺寸 | 1 × **4**，贴曲线区底（`y = height − 4` = 124） |
| 颜色 | `text` **20%** |
| 位置 | x 取整（`.rounded()`） |
| 出现条件 | 非 faded 且曲线有已知点 |

**轴标签行**（`axis`，:842-873）

| 元素 | 字号/字重 | 颜色 | 位置 |
|---|---|---|---|
| 起始标签（`9:00` / `昨天 21:00` / `11/18`） | mono **11** Regular | `secondaryText` 62% | 左对齐；按空格切词，间距 **4.4** |
| 中间刻度（`11:00`、`13:00`） | mono **11** Regular | `secondaryText` 62% | 每项 `frame(width: 80)` 居中于 `x·W − 40` |
| 结束标签「现在」/「今天」 | `text(11, .medium)`（**拉丁比例字体、Medium**） | `text` **100%** | 右对齐 |
| 结束标签（过去的日期如 `11/18`） | mono **11** Regular | `secondaryText` 62% | 右对齐 |

- 判定「现在/今天」：`chart.endLabel.first?.isNumber != true`（:864）。
- `lineLimit(1)`，行高 18。
- 刻度取值：`tickSlots` 在 ~1/3、~2/3 处取两个整点/整日，且只在 `0.12 < x < 0.85` 内保留（`RecentUsageDisplay.swift:388-402`、:338-341）。
- 小时刻度步长从 `[1,2,3,4,6,8,12]` 里选最接近 `(slots−base)/3` 的。

### 4.9 hover（134b/134c/134l）

| 元素 | 规格 |
|---|---|
| 十字准线 | 1pt 宽，`text` **30%**，从点的 y 到底边（:886-890） |
| 圆点 | 直径 **8**（r=4），填充 `#1B1E23`，描边 `ink` **1.5**（:891-895） |
| 单行 tooltip（费用/活跃） | `HStack(spacing: 8)`：时段 mono(11) 62% + 值 mono(11,.medium) 100%；高 **22**，水平 padding **8**，圆角 **6**，块底（:1006-1016） |
| 表格 tooltip（Token/活跃） | `VStack(spacing: 2)`：时段 mono(11,.medium) 高 16；`Grid(horizontalSpacing: 14)`，每行高 16，标签 text(11) 62%、值 mono(11) 100% 右对齐；padding 左右 10 / 上 7 / 下 8；圆角 **8**（:1017-1046） |
| 单行 tooltip 定位 | 点上 **10pt**，水平居中；左右最多出界 −12；若顶部留白 < −6 或会压住峰值标注 → 改到点下 10pt（`lineTooltipOrigin`，:733-744） |
| 表格 tooltip 定位 | 点右半侧 → 点左 14 处右对齐；否则点右 14（:999-1001） |

### 4.10 浮层块底（`RecentUsageBlockBackground`，:674-698）

- 圆角可变（tooltip 6/8、菜单 10、hover 块 7）。
- `#2A2E34 → #22262B` 垂直渐变。
- 顶部 1pt 白 **8%** 高光，遮罩高度 = 圆角值。
- 投影 `black 50%, radius 11, y 8`。
- 外圈 `inset(by: -1)` 描边 `black 45%`，1pt。

---

## 5. 底部栏（`ModernFooterBar`，`ModernPanelChrome.swift:150-201`）

### 5.1 容器

| 项 | 值 |
|---|---|
| 结构 | `HStack(spacing: 0)` |
| 高度 | **18**（`frame(height: 18)`，:196） |
| 内边距 | 垂直 **10**（:197）、水平 **28**（:198） |
| 底栏总高 | **38**（10 + 18 + 10） |
| 默认字体/色 | `.font(text(11))`、`secondaryText` 62%（:193-195） |
| 分隔线 | **无顶部分隔线** |

### 5.2 左：「展开详情 ⌄」

| 项 | 值 |
|---|---|
| 文案 | `展开详情` / `收起详情`（展开后） |
| 字号 | **13**，Regular |
| 颜色 | `text` **100%**（不是 secondary）；hover 保持 text；按下 opacity 0.7 |
| 图标 | SF `chevron.down` / `chevron.up`，**8pt semibold**，`opacity(0.7)` |
| 文字↔图标间距 | **8**（`HStack(spacing: 8)`，:159） |
| 条件 | 仅 `isConfigured` 时出现 |

### 5.3 右：「⇅ 26 分钟前同步 | ⏻」

右侧是一个 `HStack(spacing: 0)`，元素顺序：同步按钮 → 竖分隔 → 电源。

**同步按钮**（`ModernSyncButton`，:228-300）

| 项 | 值 |
|---|---|
| 图标 | SF `arrow.up.arrow.down`，**9pt semibold**，画框 12 × 12（:292-296） |
| 图标↔文字 | **6**（`HStack(spacing: 6)`，:255） |
| 数字 | `26` 用 **mono(11)** Regular（:281-283）——数字与「分钟前同步」用零间距拼接 |
| 文案 | `{n} 分钟前同步` / `刚刚同步` / `{n} 小时前同步` / `{n} 天前同步` / `还没同步过` |
| 颜色 | `secondaryText` 62%；hover → `text` |
| 刷新节奏 | `TimelineView(.periodic(from: .now, by: 30))`——每 30 秒重算相对时间（:237） |
| 相对时间规则 | <60s → `刚刚`；<1h → `N 分钟前`；<24h → `N 小时前`；否则 `N 天前`（`Formatters.swift:157-163`，数字与单位之间有**一个半角空格**，但 footer 会把数字切出来用 mono 排，故视觉间距由 mono 数字右缘决定） |
| tooltip | 「同步用量」；失败时是完整错误原文 |

同步按钮的其它状态：

| 状态 | 外观 |
|---|---|
| 同步中 | `ModernSpinner(size: 12)` + 「同步中」，按钮 `disabled` |
| 同步出错 | `exclamationmark.circle` **9.5 medium**、`red` `#E8796C`、12×12 框；「同步出错」`strongText` 86%；原因 11pt `secondaryText`（单行尾部截断）；「重试」**text(11,.medium)** `text` 100%，`padding(.leading, 2)` |
| 从未同步 | 图标 + 「还没同步过」 |

**竖分隔**（:177-179）

| 项 | 值 |
|---|---|
| 尺寸 | 1 × **12** |
| 颜色 | `separator` = `#E7EBEE` **14%** |
| 外边距 | 水平各 **10**（`padding(.horizontal, 10)`） |

**电源按钮**（:181-191）

| 项 | 值 |
|---|---|
| 图标 | SF `power`，**9.5pt medium**，12 × 12 框 |
| 颜色 | `secondaryText` 62%；hover → `text` |
| tooltip | 「退出 Vibe Usage」 |

### 5.4 未登录态

只保留电源图标：`isConfigured` 为 false 时「展开详情」与同步按钮都不渲染（:155、:173），电源靠 `Spacer(minLength: 12)` 推到最右。

---

## 6. 文案与状态条件总表

### 6.1 全部文案（中文原文）

| 位置 | 文案 | 出现条件 |
|---|---|---|
| 头部左 | `Vibe Usage` | 恒显 |
| 头部左 chip | `发现更新` | Sparkle 有可用更新 |
| 头部右 | `网页版` `排行榜` `设置` | 恒显 |
| 卡片标题 | `近期消耗` | 恒显 |
| chip | `今天` `24H` `7D` `30D` `90D` | 恒显（宽度不足时仅保留生效项） |
| chip | `11/3–11/18` | 自定义日期生效 |
| chip | `Codex` / `Codex +1` / `终端名` / `模型名` | 对应筛选生效 |
| 筛选 tooltip | `筛选` | — |
| 大数字标签 | `预估费用` / `总 Token` / `活跃时长` | 随大数字指标 |
| 小行标签 | `费用` / `Token` / `活跃` / `AI 工时` | 固定顺序 |
| 空态 | `暂无数据` | 该周期成功读取但无用量（134s） |
| 加载 | `加载中` | 读取中（134q） |
| 未读数 | `—` | 读取结束但无该周期数据（**永不显示 0**） |
| 零用量 | `$0` / `0m` | 成功读取且确实为 0 |
| 峰值 | `$9.4` 等 | 曲线有已知点 |
| 轴 | `9:00` `11:00` `13:00` `现在` / `今天` / `11/18` / `昨天 21:00` | 按周期粒度 |
| hover | `11:00–12:00`、`11/18`、`11/18–11/24`、`昨天 21:00–22:00` | 指针悬停 |
| hover 表行 | `总 Token` `输出` `输入` `缓存` / `活跃` `AI 工时` `平均同时` | 指标对应 |
| hover 提示 | `点一下换成人民币` / `点一下换成美元` / `点一下换成 M、B` / `点一下换成万、亿` | 悬停大数字 |
| 底栏左 | `展开详情` / `收起详情` | 已登录 |
| 底栏右 | `{n} 分钟前同步` 等、`同步中`、`同步出错`、`重试`、`还没同步过` | 同步状态 |
| 未登录 body | `登录后可以看用量` + `登录并链接数据` | 未链接 |
| 未登录 body | `等待浏览器确认…` + `浏览器里显示的验证码和下面一样，再点确认。` + 验证码 + `取消，重新开始` | 设备码流程中 |
| 未登录 body | `登录没成功` + 原因 + `重新登录` | 登录失败 |

### 6.2 未登录态（`ModernSignInBody`，`VibeUsage/Views/Modern/ModernSignInBody.swift`）

- 卡片标题行仍在，但**不显示 chip 行**（`RecentUsageControls` 被 `isConfigured` 挡住，`ModernPanelView.swift:173`）。
- body 仍为 148 高、内容顶对齐（`padding(.top, 3)`，:62-64）。
- 标题：**13 Medium**，`text` 100%，高 18（:70-74）。
- 说明行：**11** Regular，`secondaryText` 62%，`minHeight 16`，`padding(.top, 2)`，最多 2 行（:85-94）。
- 动作区：`HStack(spacing: 14)`，高 26，`padding(.top, 12)`（:96-101）。
- 主按钮（`ModernPrimaryButtonStyle`，`ModernPanelChrome.swift:328-340`）：13 SemiBold，字色 `#16191C`，水平 padding **13**，高 **26**，白色 capsule，按下 opacity 0.8。
- 验证码：mono **22 Medium**，`tracking(0.44)`；未到达前用 20 高的 `placeholder` 圆角 5 占位。
- 失败图标：`exclamationmark.circle` 9.5 medium，`red`，12×12。

### 6.3 加载态（134q）

| 元素 | 外观 | 源码 |
|---|---|---|
| 大数字 | 灰块 **108 × 32**，圆角 **6**，`placeholder`（7%），底对齐并 `padding(.bottom, 5)`，外框高 44 | :1061-1069 |
| 大数字标签 | 正常显示（`预估费用`） | :348-351 |
| 小行数值 | 灰块 高 **10**，圆角 **3**，第一行宽 **50**、其余 **42** | :1071-1100、:608-613 |
| 曲线 | 只画基线 1pt `text` **8%** + 居中「加载中」（`ModernSpinner(12)` + 11pt 62%） | :1104-1126、:1049-1059 |
| 轴 | 空占位 18 | :1122 |

### 6.4 淡出态（134r，切周期时旧数据保留）

- 数字列 `opacity(0.38)`（:236）。
- 曲线 `opacity(0.3)`，且不画峰值虚线、不画刻度、不响应 hover（:772-778）。
- 曲线区中央叠「加载中」（`isLoading` → `RecentUsageLoadingLabel`）。
- 旧周期结束后淡出立即消失。

### 6.5 空态（134s）

- 左列数字全部变 **30%**（不是 38%）。
- 曲线位置只放 `暂无数据`：**13** Regular，`secondaryText` 62%，在 128 高的曲线区内**居中**（水平 maxWidth 撑满），下方留 18 的空轴位；**无轴、无第二行说明**（:271-287）。
- 不再绘制任何曲线元素。

### 6.6 读取失败 / 无数据

- 该周期读取结束但无数据 → 大数字与对应小行显示 **`—`**（不是 0），曲线区只画基线（无峰值标注、无轴标签）。
- 若已有旧的成功读数，则保留旧数字，仅失败刷新不改变画面。
- 账号 / 服务器切换时立即丢弃保留的数字。

---

## 7. 复刻检查清单（易错点）

1. 面板宽 **520** 固定；卡片内文字边必须落在 **28pt**。
2. 头部 40 高、底部 38 高、卡片 208 高、body **148** 高——四者都不可"大约"。
3. 只有 4 个字号：44 / 22 / 13 / 11。
4. `$` 是 22pt **50%**，整数是 44pt **100%**，`.20` 是 22pt **62%**，三者**共用 first baseline**，整数带 `tracking(-2.64)`。
5. chip 只有「今天」用比例字体，其余（24H/7D/30D/90D/自定义日期/筛选 chip）都用 **mono**。
6. 曲线峰值虚线在 y=**18.5**，零线在 y=**126.5**；曲线永不低于 18.5，永不低于 0。
7. 描边 **1.5**、末端点 r=**3**、hover 点 r=**4**、曲线上小刻度 1×**4** @20%。
8. 「现在 / 今天」是 11pt **Medium + 100% 主色**；其它轴标签是 mono 11 + 62%。
9. 底栏「展开详情」是 **13pt + 100% 主色**（比底栏其它文字更亮更大）。
10. 未读数一律 `—`，绝不出现 0；零用量才是 `$0` / `0m`。
