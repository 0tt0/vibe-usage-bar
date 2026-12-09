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
import { C, Card, CardTitle, ICO, L, SvgIcon, TX, figureWeight, h, inkAlpha } from "./theme.js";

const RIGHT_WIDTH = L.cardContentWidth - L.leadingColumnWidth; // 464 − 160 = 304

// 读取中的占位行数 = 数据层 PROVIDER_IDS 的长度（UI 不 import 数据层）
const LOADING_ROWS = 4;
// 额度行标签列：11pt mono 的实测字步 6.6（规格示例「Fable」= 5 × 6.6 + 7 = 40）
const LABEL_ADVANCE = 6.6;
// 单品态一个额度窗口占的高度：24（标签 + 20pt 百分比 + 预测）+ 4 + 5（额度条）+ 4 + 16（重置）
const WINDOW_BLOCK_HEIGHT = 57;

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
        // 高 20（原值 22）：标题行只有 20（L.titleRowHeight），22 会在行外上下各溢 1pt，
        // 同一行右侧的刷新按钮与其它 chip（Chip / 筛选按钮）也都是 20。
        height: 20,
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
      tooltip: t("quota.refresh"),
    },
    [ICO({ name: "refresh", size: 12, color: C.secondary, tw: `hover:text-[${C.text}]` })],
  );
}

/* ---------------- 概览态 ---------------- */

// 左列：attentionCount/total 44/22 + 「个订阅要留意」+ 底部快用完/偏快两行
function overviewLeft(quota, loading) {
  const counts = quota.counts || { total: 0, attention: 0, urgent: 0, brisk: 0 };
  const shown = counts.total > 0;
  const big = shown
    ? [
        TX({ t: String(counts.attention), size: 44, mono: true, weight: figureWeight(), tracking: -2.64, tw: "leading-none" }),
        TX({ t: `/${counts.total}`, size: 22, mono: true, weight: figureWeight(), color: C.secondary, tw: "leading-none mb-[7px] ml-[1px]" }),
      ]
    : [TX({ t: "—", size: 44, weight: figureWeight(), color: C.empty, tw: "leading-none" })];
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
  // 条的上缝 1（原值 2）：名称行 18 + 1.5 + 条 16 + 1 = pitch 36.5，与 messageLine 的 mt 1 一致；
  // 取 2 时每行实际 37.5，四行共 150 > body 148，末行底部被 Scroll 裁掉 2pt。
  return h("Row", { height: BAR.height, alignItems: "center", tw: "mt-[1px]" }, [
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

// 取不到额度时：原因写在**产品名称下面**（左对齐，与名称文字对齐），
// 不再占右侧评论列——那里一右对齐就贴到卡片边，和名称也对不上。
// 工具有 mark 时名称缩进 20（13 + 7），没有 mark 就从左缘起。
function messageLine(item, indented) {
  const message = item.message || {};
  return h("Row", { height: 16, alignItems: "center", tw: indented ? "pl-[20px] mt-[1px]" : "mt-[1px]" }, [
    TX({
      t: message.title || "",
      size: 11,
      color: message.kind === "error" ? C.red : C.secondary,
      singleLine: true,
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
    [nameLine, hasBar ? barRow(item, quota) : messageLine(item, Boolean(mark))],
  );
}

// 读取中（首次打开、还没有任何快照）：50×10 占位 + 5pt 条，不写数字也不写结论（规格 §5）
function placeholderRows() {
  return Array.from({ length: LOADING_ROWS }, (_, index) =>
    h("Column", { key: `quota-placeholder-${index}`, height: L.quotaRowPitch, gap: 0, tw: "shrink-0" }, [
      h("Row", { height: 18, alignItems: "center", tw: "mt-[1.5px]" }, [
        h("Box", { width: 50, height: 10, radius: 3, tw: `bg-[${C.placeholder}]` }),
      ]),
      h("Row", { height: BAR.height, alignItems: "center", tw: "mt-[1px]" }, [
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
        TX({ t: primary.valueText, size: 44, mono: true, weight: figureWeight(), tracking: -2.64, tw: "leading-none" }),
        TX({ t: "%", size: 22, mono: true, weight: figureWeight(), color: C.secondary, tw: "leading-none mb-[7px]" }),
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

// 单品态的额度窗口：两行一块——上面「标签 + 20pt 百分比 + 预测」，下面重置时间。
// 原来一行横排（标签 11pt、百分比 13pt、预测、重置）信息散成四段，且只有 30 高，
// 塞进 148 的 body 里显得上重下空；两行块把百分比抬到 20pt，垂直居中后与左列环平衡。
// 块内容 = 24（标签行）+ 4 + 5（额度条）+ 4 + 16（重置）= 53；第 2 块起前面多一条分隔（1 + 下 3 = 4），
// 所以块高固定 57 是**含分隔的节距**，内层容器只能占 53——两者都取 57 时第 2 块起会溢出 4pt。
const WINDOW_SEPARATOR_HEIGHT = 4;

function windowRow(view, index, labelWidth) {
  const pct = Math.max(0, Math.min(100, Number.parseFloat(view.valueText) || 0));
  const barWidth = 200;
  const children = [
    h("Column", {
      height: WINDOW_BLOCK_HEIGHT - WINDOW_SEPARATOR_HEIGHT,
      gap: 4,
      // 悬停看细节：窗口时长 + 重置时刻（数字本身太小，靠 tooltip 补足「查看」信息）
      ...(view.tooltip ? { tooltip: view.tooltip } : {}),
    }, [
      h("Row", { height: 24, gap: 8, alignItems: "end" }, [
        TX({ t: view.label, size: 11, mono: true, color: C.secondary, tw: `w-[${labelWidth}px]` }),
        TX({ t: `${view.valueText}%`, size: 20, mono: true, weight: "medium", tw: "leading-none" }),
        TX({ t: view.forecast, size: 11, color: toneColor(view.comment.tone) }),
      ]),
      // 一条静默的额度条：只有百分比时右侧太单薄，给一个与概览态同源的进度参照。
      // 底轨用 ink 9%（与环的空轨同一档），已用段用 tone 色。
      h("Row", { height: 5, width: barWidth, tw: `rounded-full overflow-hidden bg-[${inkAlpha(0.09)}]` }, [
        h("Box", { width: Math.round((barWidth * pct) / 100), height: 5, tw: `bg-[${ringColor(view.comment.tone)}]` }),
      ]),
      h("Row", { height: 16, gap: 4, alignItems: "center", tw: `pl-[${labelWidth + 8}px]` }, [resetBlock(view)]),
    ]),
  ];
  if (index > 0) {
    children.unshift({ type: "Box", props: { height: 1, tw: `bg-[${C.menuLine}] mb-[${WINDOW_SEPARATOR_HEIGHT - 1}px]` } });
  }
  return h("Column", { key: view.key, height: WINDOW_BLOCK_HEIGHT, gap: 0, tw: "shrink-0" }, children);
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
    // 右侧内容靠左对齐，只垂直居中。不用 Scroll：窗口最多 2–3 个，148 足够，
    // 而 Scroll 会把不足宽度的内容水平居中（环与文字之间空出一大段）。
    h("Column", { width: RIGHT_WIDTH, height: L.quotaBodyHeight, gap: 0, alignItems: "start" }, [
      { type: "Spacer" },
      h("Column", { gap: 0 }, rows),
      { type: "Spacer" },
    ]),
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
