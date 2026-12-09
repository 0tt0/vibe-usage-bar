// 面板根布局：头部栏（40）+ 4pt 空白 + 概览行（34 + 4 下边距）+ 卡片列（可滚，可视 520）
// + 底部栏（38）= 640。卡片列 = 订阅配额卡（208）+ 8 +「近期消耗」卡（304），
// 展开详情时列内多出 AI 工时行 + 2×2 分布卡（579）与活跃热力图（8 + 160），在列内滚动。
// 头部在 header.js，概览行在 quota-row.js，配额卡在 quota-card.js，底部在 footer.js，
// 四格数字条在 strip.js，曲线在 chart.js，这里只做卡片组合与根布局。

import { t } from "../i18n.js";
import { RANGES, clearCustomRange, reload, setRange, state, toggleExpanded, toggleFilterMenu, view } from "../store.js";
import { C, Card, CardTitle, Chip, Hairline, ICO, L, TX, h } from "./theme.js";
import { CARD_HEIGHT, CARD_WIDTH } from "./card.js";
import { DETAILS_GAP, Details } from "./details.js";
import { FilterMenu } from "./filters.js";
import { Heatmap } from "./heatmap.js";
import { Strip } from "./strip.js";
import { Trend } from "./chart.js";
import { customLabel, filterCount, rangeLabel } from "./labels.js";
import { Footer } from "./footer.js";
import { Header } from "./header.js";
import { QuotaCard } from "./quota-card.js";
import { QuotaRow } from "./quota-row.js";

// 卡片列的可视高：面板 640 − 头部 40 − 头部下空白 4 − 概览行 38 − 页脚 38 = 520。
// 收起态内容正好 520（配额卡 208 + 8 + 近期消耗卡 304），展开态在列内滚动：
// 宿主按 preferredHeight 裁窗口、不会给面板加滚动条，所以面板高度必须固定在上限 640。
const COLUMN_HEIGHT =
  L.panelHeight - L.headerHeight - L.headerGap - L.overviewHeight_total - L.footerHeight;
// 筛选层已改为宿主 Modal（居中浮层 + 背板，见 ui/filters.js），不再是吸附在按钮下方、
// 会超出 flyout 底边的锚定 Popover；Modal 由宿主在面板内居中呈现，实测内容高约 230、
// 面板高约 330，两侧各留余量，所以无需再为它加高窗口。
const FILTER_MENU_HEIGHT = 0;

/* ---------------- 卡片：标题行 + chip 行 ---------------- */

// 筛选按钮：26×20 胶囊（画框 14 + 水平内边距 6），菜单打开时填充 chip 色。
// 有生效筛选时图标转 text 100%，并在图标后接 11pt 数字（源码的条件 chip 用「Codex +1」表达，这里用数量）。
function FilterButton(v) {
  const count = filterCount(v);
  const open = !!v.filterOpen;
  const active = open || count > 0;
  const cls = [
    "rounded-full items-center justify-center",
    count > 0 ? "px-[6px] gap-[2px]" : "w-[26px]",
    open ? `bg-[${C.chip}]` : "",
  ]
    .filter(Boolean)
    .join(" ");
  return h("Row", { key: "filter-button", height: 20, tw: cls, onClick: () => toggleFilterMenu() }, [
    ICO({ name: "filter", size: 12, color: active ? C.text : C.secondary }),
    count > 0
      ? TX({ t: String(count), size: 11, mono: true, color: C.text, tw: "leading-none", hover: C.text })
      : null,
  ]);
}

function ChipRow(v) {
  const chips = RANGES.map((r) =>
    Chip({
      label: rangeLabel(r.id),
      selected: v.range === r.id,
      mono: r.id !== "today", // 只有「今天」用比例字体
      onClick: () => setRange(r.id),
    }),
  );
  // 自定义区间：周期 chip 之后追加一个选中态 chip，点击清除自定义日期
  const custom = v.custom ? customLabel(v.custom) : "";
  return h("Row", { gap: 2, alignItems: "center" }, [
    ...chips,
    custom ? Chip({ label: custom, selected: true, mono: true, onClick: clearCustomRange }) : null,
    // 1 × 12，与 chip 行同高居中；左右各 4（原值 0，靠行 gap 2 当间距）：规格 2.2 的竖线是
    // `padding(.horizontal, 4)`，叠在 `HStack(spacing: 2)` 上，chip → 竖线 → 筛选图标都应为 6。
    Hairline({ vertical: true, length: 12, color: C.chipDivider, tw: "mx-[4px]" }),
    FilterButton(v),
  ]);
}

/* ---------------- 「近期消耗」卡 ---------------- */

// 详情行（20 高）：chevron +「详情」13pt medium，整行可点。
// 上游用 chevron.right 旋转 90° 表示展开；宿主没有旋转能力，就用 right / down 两个等价图形。
function DetailsRow() {
  const expanded = !!state.expanded;
  return h("Row", { height: L.detailsRowHeight, gap: 6, alignItems: "center", onClick: toggleExpanded }, [
    ICO({ name: expanded ? "chevronDown" : "chevronRight", size: 10, color: C.secondary }),
    TX({ t: t("details.toggle"), size: 13, weight: "medium", color: C.secondary, hover: C.text }),
  ]);
}

// 卡片 body：条 54（上伸 2.5）→ 10 → 曲线 148 → 14.5 → 详情行 20 = 244。
// 展开时在详情行下 6 pt 处接详情（AI 工时行 + 1 pt 细线 + 2×2 分布卡，见 details.js）。
// 不再包 inset well：本地分布卡自带圆角背景，套一层灰井底会变成「一条灰带 + 两张白卡」，
// 两侧留白也对不齐（上游的 well 装的是无背景的紧凑行，与这里的 4 张大卡不是同一形态）。
function UsageBody(v) {
  return h("Column", { gap: 0 }, [
    Strip(v),
    h("Box", { height: L.stripGap }),
    Trend(v),
    h("Box", { height: L.detailsGap }),
    DetailsRow(),
    state.expanded ? h("Box", { key: "details", tw: `mt-[${DETAILS_GAP}px]` }, [Details(v)]) : null,
  ]);
}

function RecentUsageCard(v) {
  return Card({
    children: h("Column", { gap: L.cardSpacing }, [
      CardTitle({ title: t("panel.title"), children: ChipRow(v) }),
      UsageBody(v),
    ]),
  });
}

/* ---------------- 入口 ---------------- */

export function panel(env) {
  // 保存分享卡时的临时视图：整块卡图，不带头部/底部，panel.screenshot 截到的就是卡本身
  if (state.card && state.card.src) {
    return {
      type: "Column",
      props: {
        preferredWidth: CARD_WIDTH,
        preferredHeight: CARD_HEIGHT,
        background: C.panel,
        gap: 0,
        fill: true,
      },
      children: [{ type: "Image", props: { src: state.card.src, width: CARD_WIDTH, height: CARD_HEIGHT } }],
    };
  }
  const v = view();
  const expanded = !!state.expanded;
  return {
    type: "Column",
    props: {
      preferredWidth: L.panelWidth,
      // 固定 640（宿主 flyout 上限）：展开详情靠中间那层 Scroll，不再撑高窗口
      preferredHeight: L.panelHeight,
      background: C.panel,
      gap: 0,
      fill: true, // 背景铺满内容区，避免边角露出宿主底色
      tw: "relative",
      // 与另三个仓一致：面板里 Cmd/Ctrl+R 手动刷新
      shortcuts: { "CmdOrCtrl+R": () => reload(env) },
    },
    children: [
      Header(),
      // 概览行自带左右 28 与下边距 12，所以不放进卡片列的 paddingX
      QuotaRow(v.quota),
      // 卡片与热力图同属 paddingX 12 的列，放进固定高的 Scroll：展开详情时列内滚动，
      // 概览行与页脚留在外面固定可见。
      // 展开时列内滚动，滚动条会占掉右侧约 28pt：2×2 网格固定 460 并 mx-auto 居中，
      // 比可用宽窄，所以不会被裁（实机验证过四角圆角完整）。
      h(
        "Scroll",
        {
          width: L.panelWidth,
          height: COLUMN_HEIGHT,
          marginTop: L.headerGap,
          scrollbars: false,
          scrollbarStyle: { trackWidth: 2, thumbWidth: 2, flush: true },
        },
        [
          h("Column", { width: L.panelWidth, paddingX: L.cardInset, gap: L.cardSpacing }, [
            QuotaCard(v.quota),
            RecentUsageCard(v),
            expanded ? Heatmap(v) : null,
          ]),
        ],
      ),
      Footer(v, env),
      // 筛选浮层：宿主 Modal 绘制，不参与面板布局
      FilterMenu(v),
    ].filter(Boolean),
  };
}
