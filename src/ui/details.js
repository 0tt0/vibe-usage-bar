// 展开详情：四张分布卡（模型分布 · Token 构成 / 终端分布 · 工具分布），2×2 网格。
// 数值规格：卡片 244×252 = 16 内边距 + 标题行 20 + 8 + 内容区 192
//   内容区 192 = 顶 4 + 环 88 + 12 + 4 行 × 22
// 数据规则在 rows.js，环在 ring.js，行布局在 theme.MetricRow；这里只做卡片与网格。

import { t } from "../i18n.js";
import { toggleDistMetric } from "../store.js";
import { C, Card, CardTitle, Chip, L, MetricRow, TX, h } from "./theme.js";
import { buildList, displayRows, fmtShare, fmtValue, metricOf } from "./rows.js";
import { ringBlock } from "./ring.js";

// 顺序：行 1 模型 / Token 构成，行 2 终端 / 工具。Token 构成没有 Token·费用 切换。
// title 是 i18n 的 key，渲染时再取词（切语言要跟着变）。
const DIMS = [
  { id: "models", title: "dist.models", switchable: true, fixed: false },
  { id: "composition", title: "dist.composition", switchable: false, fixed: true },
  { id: "hostnames", title: "dist.hostnames", switchable: true, fixed: false },
  { id: "sources", title: "dist.sources", switchable: true, fixed: false },
];

// 「其余 N 个」行在卡内的 y：16 + 20 + 8 + 4 + 88 + 12 + 3×22 = 214
const ROW_TOP_IN_CARD =
  L.cardPadding + L.titleRowHeight + L.cardSpacing + L.ringTop + L.ringSize + L.ringToRows + 3 * L.distRowHeight;

// 详情区总高：与卡片之间的 8 + 两行卡片 + 行间 8 = 520
export const DETAILS_HEIGHT = L.cardSpacing + L.distCardHeight * 2 + L.cardSpacing;

/* ---------------- 单张卡 ---------------- */

function metricChips(dim, metric) {
  const costLabel = t("dist.cost");
  return h("Row", { gap: 2, tw: "-mr-2" }, [
    Chip({ label: "Token", selected: metric === "tokens", mono: true, onClick: () => toggleDistMetric(dim.id) }),
    Chip({ label: costLabel, selected: metric === "cost", mono: false, onClick: () => toggleDistMetric(dim.id) }),
  ]);
}

// 「其余 N 个」行与普通行同布局同高，点击展开浮层（数字仍用 mono 排）。
// 中英参数位置不同：「其余 + N + 个」/「N + more」，空的 prefix 不渲染。
const restLabel = (row) => (width) => {
  const prefix = t("dist.restPrefix");
  const suffix = t("dist.restSuffix");
  return h("Row", { width, tw: "items-center" }, [
    prefix ? TX({ t: prefix, size: 13, weight: "medium", color: C.secondary }) : null,
    TX({ t: String(row.rest), size: 13, mono: true, weight: "medium", color: C.secondary, tw: "px-[2px]" }),
    TX({ t: suffix, size: 13, weight: "medium", color: C.secondary }),
  ]);
};

function DistributionCard(v, dim) {
  const metric = metricOf(v, dim);
  const list = buildList(v, dim, metric);
  const rows = dim.fixed ? list.map((item, i) => ({ ...item, color: C.rank[i] })) : displayRows(list);
  const total = list.reduce((sum, item) => sum + item.value, 0);

  let phase = "figures";
  if (!v.hasData) phase = v.status === "loading" ? "loading" : "unavailable";
  else if (!list.length || !(total > 0)) phase = "empty";

  const body =
    phase === "figures"
      ? rows.map((row) =>
          MetricRow({
            label: row.rest ? restLabel(row) : row.label,
            value: fmtValue(row.value, metric),
            pct: fmtShare(row.share),
            color: row.color,
            onClick: row.rest ? () => toggleRemainder(dim.id) : undefined,
          }),
        )
      : [];

  return Card({
    tw: `w-[${L.distCardWidth}px] h-[${L.distCardHeight}px] shrink-0`,
    children: h("Column", { gap: L.cardSpacing }, [
      CardTitle({ title: t(dim.title), children: dim.switchable ? metricChips(dim, metric) : null }),
      h(
        "Column",
        { height: L.distBodyHeight, gap: L.ringToRows, tw: v.faded ? "opacity-[0.38]" : "" },
        [ringBlock(dim, phase, rows, total, metric), h("Column", { gap: 0 }, body)],
      ),
    ]),
  });
}

/* ---------------- 「其余 N 个」浮层 ---------------- */

let openRemainder = null;

function invalidate() {
  const m = globalThis.$metrix;
  if (m && typeof m.invalidate === "function") m.invalidate();
}

function toggleRemainder(id) {
  openRemainder = openRemainder === id ? null : id;
  invalidate();
}

function remainderOverlay(v) {
  if (!openRemainder) return null;
  const index = DIMS.findIndex((dim) => dim.id === openRemainder);
  if (index < 0) return null;
  const dim = DIMS[index];
  const metric = metricOf(v, dim);
  const list = buildList(v, dim, metric);
  if (list.length < 5) return null;

  const tail = list.slice(3, 12); // 上方最多放 9 行，超出部分截断
  const col = index % 2;
  const line = Math.floor(index / 2);
  const height = 10 + tail.length * L.distRowHeight;
  const top = line * (L.distCardHeight + L.cardSpacing) + Math.max(0, ROW_TOP_IN_CARD - 2 - height);
  const left = col * (L.distCardWidth + L.cardSpacing) + 7; // 左右各溢出卡片 9pt：7 = 16 − 9

  return Card({
    variant: "floating",
    radius: 9,
    pad: 0,
    tw: `absolute z-10 w-[${L.distCardWidth - 14}px] px-[9px] py-[5px]`,
    left,
    top,
    children: h(
      "Column",
      { gap: 0 },
      tail.map((item) =>
        MetricRow({
          label: item.label,
          value: fmtValue(item.value, metric),
          pct: fmtShare(item.share),
          color: C.rank[C.rank.length - 1],
        }),
      ),
    ),
  });
}

/* ---------------- 入口 ---------------- */

export function Details(v) {
  const cards = DIMS.map((dim) => DistributionCard(v, dim));
  return h("Box", { tw: "relative" }, [
    h("Column", { gap: L.cardSpacing }, [
      h("Row", { gap: L.cardSpacing }, [cards[0], cards[1]]),
      h("Row", { gap: L.cardSpacing }, [cards[2], cards[3]]),
    ]),
    remainderOverlay(v),
  ].filter(Boolean));
}
