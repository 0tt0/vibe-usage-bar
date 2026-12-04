// 面板根布局：头部栏（40）+ 4pt 空白 + 「近期消耗」卡（208）+ 底部栏（38）= 290。
// 展开详情时在卡片下方插入四张分布卡（8 + 2×252 + 8 = 520）与活跃热力图（8 + 160），总高 986。
// 头部在 header.js，底部在 footer.js，左列在 big-number.js，这里只做卡片组合与根布局。

import { t } from "../i18n.js";
import { RANGES, clearCustomRange, reload, setRange, state, toggleFilterMenu, view } from "../store.js";
import { C, Card, CardTitle, Chip, Hairline, ICO, L, TX, h } from "./theme.js";
import { CARD_HEIGHT, CARD_WIDTH } from "./card.js";
import { DETAILS_HEIGHT, Details } from "./details.js";
import { FilterMenu } from "./filters.js";
import { HEATMAP_HEIGHT, Heatmap } from "./heatmap.js";
import { Numbers } from "./big-number.js";
import { Trend } from "./chart.js";
import { customLabel, filterCount, rangeLabel } from "./labels.js";
import { Footer } from "./footer.js";
import { Header } from "./header.js";

// 展开区总高：分布卡 520 + 间距 8 + 热力图 160 = 688
const EXPANDED_HEIGHT = DETAILS_HEIGHT + L.cardSpacing + HEATMAP_HEIGHT;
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
    Hairline({ vertical: true, length: 12, color: C.chipDivider }), // 1 × 12，与 chip 行同高居中
    FilterButton(v),
  ]);
}

function RecentUsageCard(v) {
  return Card({
    children: h("Column", { gap: 8 }, [
      CardTitle({ title: t("panel.title"), children: ChipRow(v) }),
      h("Row", { height: L.cardBodyHeight }, [Numbers(v), Trend(v)]),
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
      // 筛选菜单是 Popover，但宿主按窗口高度裁剪：打开时把面板临时加高，菜单才有空间
      preferredHeight: L.panelHeight + (expanded ? EXPANDED_HEIGHT : 0) + (v.filterOpen ? FILTER_MENU_HEIGHT : 0),
      background: C.panel,
      gap: 0,
      fill: true, // 背景铺满内容区，避免边角露出宿主底色
      tw: "relative", // 覆盖层（筛选菜单）锚点用，不影响布局
      // 与另三个仓一致：面板里 Cmd/Ctrl+R 手动刷新
      shortcuts: { "CmdOrCtrl+R": () => reload(env) },
    },
    children: [
      Header(),
      // 卡片与展开区同属 paddingX 12 的列：标题下 4pt 空白 + 卡片间距 8
      h("Column", { paddingX: L.cardInset, paddingTop: L.headerGap, gap: L.cardSpacing }, [
        RecentUsageCard(v),
        expanded ? Details(v) : null,
        expanded ? Heatmap(v) : null,
      ]),
      Footer(v, env),
      // 筛选菜单：宿主绘制的覆盖层，不参与布局（高度仍是 290 / 986）
      FilterMenu(v),
    ].filter(Boolean),
  };
}
