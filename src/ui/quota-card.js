// 订阅配额卡（ModernQuotaCard.swift）：标题行 + 固定 148 body，两种形态原地切换
//   · 概览态：左列 attentionCount/total 大数 + 快用完/偏快，右侧每产品一行（名称 + chip + 刻度条 + 评论）
//   · 单品态：左列环（112）+ 环心百分比 + 「7d 已用/剩余」，右侧每个额度窗口一行（31 高）
// 行数超过 body 高度时由固定高的 Scroll 兜住，卡片本身不随数据行数长高。
//
// 与规格的偏离（均有代价原因，见 docs/bar-limits.md 的同名条目）：
//   · 环 148 → 112，且改为宿主原生 Chart(pie)：flyout 只有 520 宽，左列要和近期消耗卡的 160 列对齐；
//     自绘刻度环在这个尺寸下读起来像一圈虚线，所以环上没有 tick 与「预计」三角/刻线
//   · 悬停 tooltip / 拖拽换序 / 重置券胶囊 / 「另有 N 项」折叠：未实现
//   · 卡片级重试胶囊取代「每张卡各自的失败标题」：本卡把四个产品合成一张，失败在行内标注原因

import { t } from "../i18n.js";
import { retryQuota, selectQuota } from "../store.js";
import { MARKS } from "./quota-brand.js";
import { BAR, barCommands } from "./quota-gauge.js";
import { C, Card, CardTitle, ICO, L, SvgIcon, TX, h, inkAlpha } from "./theme.js";

const RIGHT_WIDTH = L.cardContentWidth - L.leadingColumnWidth; // 464 − 160 = 304

// 读取中的占位行数 = 数据层 PROVIDER_IDS 的长度（UI 不 import 数据层）
const LOADING_ROWS = 4;
// 额度行标签列：11pt mono 的实测字步 6.6（规格示例「Fable」= 5 × 6.6 + 7 = 40）
const LABEL_ADVANCE = 6.6;

const toneColor = (tone) => (tone === "danger" ? C.red : tone === "warning" ? C.amber : C.secondary);
// 环/条用绘图墨色（中性 ink），文字才用次级色：同一个 tone 两套颜色
const ringColor = (tone) => (tone === "danger" ? C.red : tone === "warning" ? C.amber : C.ink);

/* ---------------- 标题行右侧：刷新 / 重试 ---------------- */

function cardActions(quota) {
  if (quota.hasError) {
    return h(
      "Row",
      {
        key: "quota-retry",
        height: 22,
        gap: 4,
        alignItems: "center",
        tw: `rounded-full px-2 bg-[${C.chip}]`,
        onClick: () => retryQuota(),
      },
      [
        ICO({ name: "alert", size: 11, color: C.red }),
        TX({
          t: t("quota.retry"),
          size: 11,
          weight: "medium",
          color: C.text,
          tooltip: (quota.error && quota.error.message) ? [quota.error.message.title, quota.error.message.reason].filter(Boolean).join(" · ") : "",
        }),
      ],
    );
  }
  return h(
    "Row",
    {
      key: "quota-refresh",
      width: 20,
      height: 20,
      tw: "items-center justify-center",
      onClick: () => retryQuota(),
    },
    [ICO({ name: "sync", size: 12, color: C.secondary })],
  );
}

/* ---------------- 概览态 ---------------- */

// 左列：attentionCount/total 44/22 + 「个订阅要留意」+ 底部快用完/偏快两行
function overviewLeft(quota, loading) {
  const counts = quota.counts || { total: 0, attention: 0, urgent: 0, brisk: 0 };
  const shown = counts.total > 0;
  const big = shown
    ? [
        TX({ t: String(counts.attention), size: 44, mono: true, weight: "light", tracking: -2.64, tw: "leading-none" }),
        TX({ t: `/${counts.total}`, size: 22, mono: true, weight: "light", color: C.secondary, tw: "leading-none mb-[7px] ml-[1px]" }),
      ]
    : [TX({ t: "—", size: 44, weight: "light", color: C.empty, tw: "leading-none" })];
  // 读取中不写「还没有要看的订阅」：那是否定结论，不是未定
  const caption = shown ? t("quota.attention") : loading ? "" : t("quota.empty");

  return h("Column", { width: L.leadingColumnWidth, height: L.quotaBodyHeight, gap: 0 }, [
    h("Row", { height: 44, alignItems: "end" }, big),
    h("Row", { height: 18, alignItems: "center" }, [TX({ t: caption, size: 11, color: C.secondary })]),
    { type: "Spacer" },
    h("Row", { height: 18, gap: 10, alignItems: "center" }, [
      TX({ t: t("quota.fast"), size: 11, color: C.secondary, tw: "min-w-[36px]" }),
      TX({ t: String(counts.urgent), size: 13, mono: true, weight: "medium", color: counts.urgent > 0 ? C.red : C.secondary }),
    ]),
    h("Row", { height: 18, gap: 10, alignItems: "center" }, [
      TX({ t: t("quota.brisk"), size: 11, color: C.secondary, tw: "min-w-[36px]" }),
      TX({ t: String(counts.brisk), size: 13, mono: true, weight: "medium", color: counts.brisk > 0 ? C.amber : C.secondary }),
    ]),
  ]);
}

// 窗口 chip：`5h 12%`，底 text 10%
function percentChip(chip, key) {
  return h(
    "Row",
    { key, height: 16, gap: 3, alignItems: "center", tw: `rounded-full px-[6px] bg-[${C.chip}]` },
    [
      TX({ t: chip.label, size: 11, mono: true, color: C.secondary }),
      TX({ t: `${chip.pct}%`, size: 11, mono: true, color: C.text }),
    ],
  );
}

function barRow(item, quota) {
  const primary = item.primary;
  const used = quota.mode === "remaining" ? primary.remaining : primary.used;
  // 预计刻度同样跟随显示模式；窗口未到 15% 时 quotaView 不给 atReset
  const atReset = Number.isFinite(primary.atReset)
    ? quota.mode === "remaining"
      ? 100 - primary.atReset
      : primary.atReset
    : undefined;
  return h("Row", { height: BAR.height, alignItems: "center", tw: "mt-[2px]" }, [
    {
      type: "Canvas",
      key: `quota-bar-${item.id}`,
      props: {
        width: BAR.width,
        height: BAR.height,
        commands: barCommands({ used, atReset, tone: primary.comment.tone }),
      },
    },
    h("Box", { width: 12 }),
    TX({
      t: primary.comment.text,
      size: 11,
      color: toneColor(primary.comment.tone),
      tw: `w-[${L.quotaCommentWidth}px] text-right`,
    }),
  ]);
}

// 取不到额度时：进度条位置留空轨道，原因文字放到右侧评论列（与「余量 15%」同一列）。
// 上游是把原因画在条位置（规格 §5），这里按实际观感调整：右侧一列更整齐，也不挤掉产品名。
function messageRow(item) {
  const message = item.message || {};
  return h("Row", { height: BAR.height, alignItems: "center", tw: "mt-[2px]" }, [
    { type: "Spacer" },
    TX({
      t: message.title || "",
      size: 11,
      color: message.kind === "error" ? C.red : C.secondary,
      singleLine: true,
      tw: `w-[${RIGHT_WIDTH}px] text-right`,
      tooltip: [message.title, message.reason, message.hint].filter(Boolean).join(" · "),
    }),
  ]);
}

function productRow(item, quota) {
  const chips = (item.chips || []).map((chip, index) => percentChip(chip, `${item.id}-chip-${index}`));
  const mark = MARKS[item.id];
  const nameLine = h("Row", { height: 18, alignItems: "center", tw: "mt-[1.5px]" }, [
    // 没有授权图形的产品不画 mark，不要拿别的产品图标兜底
    mark ? SvgIcon({ svg: mark, size: 13, color: C.text, tw: "mr-[7px]" }) : null,
    TX({ t: item.name, size: 13, weight: "semibold", tracking: -0.13 }),
    item.plan ? TX({ t: item.plan, size: 11, color: C.secondary, tw: "pl-[7px]" }) : null,
    { type: "Spacer" },
    h("Row", { gap: 4, alignItems: "center" }, chips),
  ]);
  // 有窗口就画条（error 且保留了旧数据的行同样显示旧数，失败原因在标题的「重试」胶囊里）
  const hasBar = Boolean(item.primary);
  return h(
    "Column",
    {
      key: `quota-row-${item.id}`,
      height: L.quotaRowPitch,
      gap: 0,
      tw: "shrink-0",
      onClick: () => selectQuota(item.id),
    },
    [nameLine, hasBar ? barRow(item, quota) : messageRow(item)],
  );
}

// 读取中（首次打开、还没有任何快照）：50×10 占位 + 5pt 条，不写数字也不写结论（规格 §5）
function placeholderRows() {
  return Array.from({ length: LOADING_ROWS }, (_, index) =>
    h("Column", { key: `quota-placeholder-${index}`, height: L.quotaRowPitch, gap: 0, tw: "shrink-0" }, [
      h("Row", { height: 18, alignItems: "center", tw: "mt-[1.5px]" }, [
        h("Box", { width: 50, height: 10, radius: 3, tw: `bg-[${C.placeholder}]` }),
      ]),
      h("Row", { height: BAR.height, alignItems: "center", tw: "mt-[2px]" }, [
        h("Box", { width: BAR.width, height: 5, radius: 2.5, tw: `bg-[${C.placeholder}]` }),
      ]),
    ]),
  );
}

function overviewBody(quota) {
  const items = quota.items || [];
  // 还没有任何快照（首次打开前 / 读盘中）：idle 与 loading 都是「未定」，不是「没有」
  const loading = !items.length && (quota.status === "loading" || quota.status === "idle");
  const rows = items.length ? items.map((item) => productRow(item, quota)) : loading ? placeholderRows() : [];
  return h("Row", { height: L.quotaBodyHeight }, [
    overviewLeft(quota, loading),
    h("Scroll", { width: RIGHT_WIDTH, height: L.quotaBodyHeight }, h("Column", { gap: 0 }, rows)),
  ]);
}

/* ---------------- 单品态 ---------------- */

function ringBlock(item, quota) {
  const primary = item.primary;
  const used = quota.mode === "remaining" ? primary.remaining : primary.used;
  const size = L.quotaRingSize;
  const caption = `${primary.label} ${t(quota.mode === "remaining" ? "quota.left" : "quota.used")}`;
  const tone = primary.comment.tone;
  // 环形图用宿主原生 Chart(pie + innerRadius)：自绘 Canvas 的刻度环在 flyout 尺寸下
  // 读起来像一圈虚线 + 两个游离的点（弧端光点与预计三角），不如原生环形图稳。
  // 1% 这种极小占比也要看得见，所以中间段给一个最小可见值（仅影响画，不影响数字）；
  // 0 / 100 两端不能夹，否则 0% 也会亮一小段、100% 会留一道缝。
  const shown = used <= 0 ? 0 : used >= 100 ? 100 : Math.max(1.5, used);
  return h("Box", { width: size, height: size, tw: `relative ml-[-4px] mt-[${Math.round((L.quotaBodyHeight - size) / 2)}px]` }, [
    {
      type: "Chart",
      key: `quota-ring-${item.id}`,
      props: {
        type: "pie",
        height: size,
        innerRadius: 0.74,
        padAngle: 0,
        legend: false,
        axes: false,
        data: [
          // 中性环用绘图墨色（ink），文字才用次级色；空轨是内弧的 ink 9%
          { label: t("quota.used"), value: shown, color: ringColor(tone) },
          { label: t("quota.left"), value: 100 - shown, color: inkAlpha(0.09) },
        ],
      },
    },
    h("Column", { tw: "absolute inset-0 items-center justify-center", gap: 2 }, [
      item.status === "loading"
        ? { type: "Spinner", props: { tw: `size-[22px] text-[${C.secondary}]` } }
        : null,
      h("Row", { height: 44, alignItems: "end", ...(item.status === "loading" ? { tw: "hidden" } : {}) }, [
        TX({ t: primary.valueText, size: 44, mono: true, weight: "light", tracking: -2.64, tw: "leading-none" }),
        TX({ t: "%", size: 22, mono: true, weight: "light", color: C.secondary, tw: "leading-none mb-[7px]" }),
      ]),
      h("Row", { height: 14, gap: 4, alignItems: "center" }, [
        TX({ t: caption, size: 11, mono: true, color: C.secondary, tracking: 1.1, tw: "leading-none" }),
      ]),
    ]),
  ]);
}

function resetBlock(view) {
  if (!view.reset) return null;
  return h("Row", { gap: 3, alignItems: "center" }, [
    ICO({ name: "sync", size: 10, color: C.tertiary }),
    TX({ t: view.reset.text, size: 11, mono: true, color: C.tertiary }),
  ]);
}

function windowRow(view, index, labelWidth) {
  const children = [
    h("Row", {
      height: 30,
      gap: 8,
      alignItems: "center",
      // 悬停看细节：窗口时长 + 重置时刻（数字本身太小，靠 tooltip 补足「查看」信息）
      ...(view.tooltip ? { tooltip: view.tooltip } : {}),
    }, [
      TX({ t: view.label, size: 11, mono: true, color: C.secondary, tw: `w-[${labelWidth}px]` }),
      TX({ t: `${view.valueText}%`, size: 13, mono: true, weight: "medium", tw: "w-[52px]" }),
      TX({ t: view.forecast, size: 11, color: toneColor(view.comment.tone) }),
      { type: "Spacer" },
      resetBlock(view),
    ]),
  ];
  if (index > 0) children.unshift({ type: "Box", props: { height: 1, tw: `bg-[${C.menuLine}]` } });
  return h("Column", { key: view.key, height: L.quotaWinRowHeight, gap: 0, tw: "shrink-0" }, children);
}

// 标签列宽 = max(28, 实测 + 7)：同一张卡取各行最大值，百分比列才能在 52 处对齐
function labelColumn(views) {
  const widest = Math.max(0, ...views.map((view) => Math.round(String(view.label).length * LABEL_ADVANCE)));
  return Math.max(28, widest + 7);
}

function singleBody(item, quota) {
  const views = item.windows || [];
  const labelWidth = labelColumn(views);
  const rows = views.map((view, index) => windowRow(view, index, labelWidth));
  return h("Row", { height: L.quotaBodyHeight }, [
    h("Box", { width: L.leadingColumnWidth, height: L.quotaBodyHeight }, [ringBlock(item, quota)]),
    h("Scroll", { width: RIGHT_WIDTH, height: L.quotaBodyHeight }, h("Column", { gap: 0 }, rows)),
  ]);
}

/* ---------------- 入口 ---------------- */

function body(quota) {
  const selected = (quota.items || []).find((item) => item.id === quota.selected);
  if (!selected) return overviewBody(quota);
  // 失败但有旧窗口（mergeUsage 保留）时照旧画环与行，失败原因在标题的「重试」胶囊里
  if (!selected.primary) {
    // 单品没有额度：左列显示原因（环的位置留给空态），右侧列出提示
    const message = selected.message || {};
    return h("Row", { height: L.quotaBodyHeight }, [
      h("Row", { width: L.leadingColumnWidth, height: L.quotaBodyHeight, tw: "items-center justify-center" }, [
        TX({
          t: message.title || "",
          size: 13,
          color: message.kind === "error" ? C.red : C.secondary,
          tw: "text-center whitespace-normal",
        }),
      ]),
      h("Column", { width: RIGHT_WIDTH, height: L.quotaBodyHeight, gap: 0 }, [
        message.hint ? TX({ t: message.hint, size: 11, color: C.secondary, tw: "whitespace-normal" }) : null,
      ]),
    ]);
  }
  return singleBody(selected, quota);
}

export function QuotaCard(quota) {
  return Card({
    children: h("Column", { gap: L.cardSpacing }, [
      CardTitle({ title: t("quota.title"), children: cardActions(quota) }),
      body(quota),
    ]),
  });
}
