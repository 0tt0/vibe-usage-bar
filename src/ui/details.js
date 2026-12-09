// 展开详情（卡片内的 inset well）：首行「AI 工时」+ 1 pt 细线，下面接四张分布卡
// （模型分布 · Token 构成 / 终端分布 · 工具分布），2×2 网格。
// 数值规格：卡片 226×252 = 16 内边距 + 标题行 20 + 8 + 内容区 192（网格宽 460，两卡各 226、间距 8）
//   内容区 192 = 顶 4 + 环 88 + 12 + 4 行 × 22
// 数据规则在 rows.js，环在 ring.js，行布局在 theme.MetricRow；这里只做卡片与网格。

import { t } from "../i18n.js";
import { toggleDistMetric } from "../store.js";
import { C, Card, CardTitle, Chip, Hairline, L, MetricRow, TX, Abs, currentTheme, h, textAlpha } from "./theme.js";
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

// 详情行下 6 → inset well 上下各 10 → AI 工时行 20 → 10 → 1 pt 细线 → 10 → 2×2 分布卡
// （上游 ModernPanelView 的 usageCard 展开分支 + ModernDetailsWorkTimeRow）。
export const DETAILS_GAP = 6;
export const DETAILS_WELL_PAD = 10;
const WORK_ROW_HEIGHT = 20;
const SECTION_GAP = 10;
// 细线以下（分布卡网格）在展开区内的 y，给「其余 N 个」浮层定位用
const GRID_TOP = WORK_ROW_HEIGHT + SECTION_GAP * 2 + 1;

export const DETAILS_CONTENT_HEIGHT = GRID_TOP + L.distCardHeight * 2 + L.cardSpacing; // 41 + 512 = 553
export const DETAILS_HEIGHT = DETAILS_GAP + DETAILS_WELL_PAD * 2 + DETAILS_CONTENT_HEIGHT; // 6 + 20 + 553 = 579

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
    // 亮色下卡片与父卡片同为 #EFF1F3，不给描边的话四张分布卡会糊成一块；
    // 深色已有 #1E2227→#181B1F 渐变和白顶边，不需要再加框。
    border: currentTheme() === "light",
    // 宽高走宿主的原生 prop（不是 tw 类）：底层的 w-[244px] 会被卡片内容撑开，
    // 两列里内容更宽的那张抢到 259pt、另一张被挤到 227pt，右列卡片就看起来被裁。
    width: L.distCardWidth,
    height: L.distCardHeight,
    tw: "shrink-0",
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
  // 网格现在在「AI 工时行 + 细线」下面，浮层的 y 要从网格顶端算起
  const top = GRID_TOP + line * (L.distCardHeight + L.cardSpacing) + Math.max(0, ROW_TOP_IN_CARD - 2 - height);
  const left = L.distGridInset + col * (L.distCardWidth + L.cardSpacing) + 7; // 左右各溢出卡片 9pt：7 = 16 − 9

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

// 展开区首行「AI 工时」：标签 12pt medium 62%，值 13pt mono medium 主色
// （上游 ModernDetailsWorkTimeRow；数值是 activity 的 workSeconds，读不到时是「—」）。
function WorkTimeRow(v) {
  return h("Row", { height: WORK_ROW_HEIGHT, gap: 8, alignItems: "center" }, [
    TX({ t: t("metric.work"), size: 12, weight: "medium", color: C.secondary }),
    { type: "Spacer" },
    TX({ t: v.work.text, size: 13, mono: true, weight: "medium", color: C.text }),
  ]);
}

// 展开区内容：AI 工时行 → 1 pt 细线 → 2×2 分布卡。
export function Details(v) {
  const cards = DIMS.map((dim) => DistributionCard(v, dim));
  return h("Box", { tw: "relative" }, [
    h("Column", { gap: SECTION_GAP }, [
      WorkTimeRow(v),
      // 上游 hairline = text 10%；theme.js 本轮冻结，用 textAlpha 现算。
      Hairline({ color: textAlpha(0.1) }),
      h("Column", { gap: L.cardSpacing }, [
        // 2×2 用绝对定位钉死像素：Row/Grid/fillEqually/fr 轨道都会被内容撑成不等宽
        // （左卡抢宽、右卡被压到裁掉）。网格宽 L.distGridWidth = 460（比卡片内容区 464 窄 4），
        // mx-auto 居中后左右各让出 2：两卡各（460 − 8）/ 2 = 226，间距 8。
        // 代价：卡片的左缘落在内容区 + 2（30）而不是 28，与卡片标题 / AI 工时行差 2pt。
        h("Box", { tw: "relative mx-auto", width: L.distGridWidth, height: L.distCardHeight * 2 + L.cardSpacing }, [
          Abs("left-0 top-0", cards[0]),
          Abs(`left-[${L.distCardWidth + L.cardSpacing}px] top-0`, cards[1]),
          Abs(`left-0 top-[${L.distCardHeight + L.cardSpacing}px]`, cards[2]),
          Abs(`left-[${L.distCardWidth + L.cardSpacing}px] top-[${L.distCardHeight + L.cardSpacing}px]`, cards[3]),
        ]),
      ]),
    ]),
    remainderOverlay(v),
  ].filter(Boolean));
}
