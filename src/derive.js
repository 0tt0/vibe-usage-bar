// 派生层：把 state 折算成 view()。纯读，不发起请求、不写 state（除调用方赋值的 state.view）。

import { aggregate, aggregateDist, compareView, heatView, scan, seriesValues, todayView } from "./aggregate.js";
import {
  axisValue,
  bigMoney,
  clockLabel,
  dayLabel,
  duration,
  figureCost,
  figureDuration,
  figureTokens,
  money,
  relativeTime,
  tokens,
} from "./format.js";
import { buildGrid } from "./grid.js";
import { timeZone } from "./host.js";
import { LANG, t } from "./i18n.js";
import { quotaView } from "./quota/view.js";
import { state } from "./state.js";

// phase → view().status：UI 只认 idle / loading / ready / error 这四个值
const STATUS = { boot: "idle", loading: "loading", stale: "loading", ready: "ready", empty: "ready", error: "error" };

export function buildView() {
  const tz = timeZone();
  const grid = buildGrid(state.range, state.custom, tz, Date.now());
  const main = scan(state.usage, { grid, tz, filters: state.filters });
  const totals = aggregate(grid, state.activity, tz);
  const hasData =
    totals.cost > 0 || totals.tokens > 0 || totals.cached > 0 || totals.active > 0 || (totals.work || 0) > 0;
  const status = STATUS[state.phase] || "idle";

  const shown = (value, format) => (hasData ? format(value) : "—");
  const text = {
    cost: shown(totals.cost, money),
    tokens: shown(totals.tokens, tokens),
    active: totals.active === null ? "—" : shown(totals.active, duration),
  };
  const workText = totals.work === null ? "—" : shown(totals.work, duration);

  // 四格数字条的四项：费用 / 总 Token / 缓存 Token / 活跃时长，一律 figure*（一位小数）。
  // 变淡各格自己回答自己：费用 / Token / 缓存在区间无用量时变淡，活跃只在「读到了 0」时变淡。
  const usageEmpty = !hasData;
  const activeEmpty = hasData && totals.active === 0;
  const lang = LANG();
  const figureText = (metric) => {
    if (!hasData) return "—";
    if (metric === "cost") return figureCost(totals.cost);
    if (metric === "tokens") return figureTokens(totals.tokens, lang);
    if (metric === "cached") return figureTokens(totals.cached, lang);
    return totals.active === null ? "—" : figureDuration(totals.active);
  };
  // 缺活跃时长（无 activity 系列）时活跃格永远是「—」，但它不是「读到 0」，所以不变淡
  const figureEntry = (metric) => ({ text: figureText(metric), muted: metric === "active" ? activeEmpty : usageEmpty });
  const figures = {
    cost: figureEntry("cost"),
    tokens: figureEntry("tokens"),
    cached: figureEntry("cached"),
    active: figureEntry("active"),
  };

  // 曲线跟随选中的指标（state.figure）：cost / tokens / cached / active 各自一条
  const values = seriesValues(grid, state.figure);
  // 槽位映射：普通槽在中点，最后一个槽固定在右缘 x=1（规格 4.1 / 4.7）；
  // 固定起始区间（今天 / 7D / 30D / 90D）额外从 x=0、value=0 起，滚动 24H 从第一个值起（规格 4.5）。
  const n = values.length;
  const slotX = (index) => (index === n - 1 ? 1 : (index + 0.5) / n);
  const points = values.map((y, i) => ({ x: slotX(i), y }));
  if (points.length) points.unshift({ x: 0, y: state.range === "24h" ? points[0].y : 0 });
  const series = hasData ? points : [];
  // 峰值 = 第一个最大的槽：value 取它，x 取它的横坐标（与 points 同一坐标系）
  let peakSlot = -1;
  for (let i = 0; i < values.length; i += 1) {
    if (peakSlot < 0 || values[i] > values[peakSlot]) peakSlot = i;
  }
  const max = peakSlot < 0 ? 0 : values[peakSlot];
  const peak = hasData && max > 0 ? { value: max, label: axisValue(state.figure, max), x: slotX(peakSlot) } : null;

  // 左列固定三段（App 版式）：Token / 活跃 / AI 工时；费用是大数字，不再进列表
  const rows = [
    { key: "tokens", label: t("metric.short.tokens"), value: text.tokens },
    { key: "active", label: t("metric.short.active"), value: text.active },
    { key: "work", label: t("metric.work"), value: workText },
  ];

  // 小组件固定看今天：today 周期下 todayUsage 就是 usage，复用同一遍扫描
  const todayUsage = state.todayUsage || (state.range === "today" ? state.usage : null);
  const todayScanned = todayUsage && todayUsage === state.usage ? main : scan(todayUsage, { tz });

  return {
    status,
    faded: status === "loading" && hasData,
    hasData,
    error: state.error,
    // 缺配置（不是网络失败）：底栏把「重试」换成「打开设置」
    keyMissing: state.keyMissing,
    range: state.range,
    cost: { text: text.cost, big: hasData ? bigMoney(totals.cost) : null },
    tokens: { text: text.tokens },
    active: { text: text.active },
    work: { text: workText },
    // 四格数字条：figure 是选中的指标，figures 是四格的文案 + 变淡，usageEmpty / activeEmpty 是变淡的两条依据
    figure: state.figure,
    figures,
    usageEmpty,
    activeEmpty,
    rows,
    series,
    axis: hasData ? buildAxis(grid, tz) : { start: "", ticks: [], end: "" },
    peak,
    dist: aggregateDist(main),
    distMetrics: { ...state.distMetrics },
    filters: { ...state.filters },
    filterOpen: state.filterOpen,
    filterOptions: filterOptions(main),
    custom: state.custom,
    today: todayView(todayScanned),
    compare: compareView(state.prevUsage, totals.cost),
    heatmap: heatView(scan(state.heatUsage, { tz, heat: true }), tz),
    lastLoadedAt: state.lastLoadedAt,
    sync: syncState(status),
    // 订阅配额：语言/口径/阈值全部在 quota/view.js 里定，这里只拦进去
    quota: quotaView(state.quotaItems, {
      selected: state.quotaSelected,
      status: state.quotaStatus,
      mode: state.inputs && state.inputs.quotaRemaining ? "remaining" : "used",
      tz,
    }),
  };
}

// 只给状态与相对时间的数字/单位，措辞在 ui/labels.js 的 syncLabel
function syncState(status) {
  const relative = state.lastLoadedAt ? relativeTime(Date.now() - state.lastLoadedAt) : null;
  if (status === "error") return { kind: "error", num: "", unit: "", detail: state.error };
  if (status === "loading") return { kind: "syncing", num: "", unit: "" };
  if (!relative) return { kind: "never", num: "", unit: "" };
  return { kind: "ok", num: relative.num, unit: relative.unit };
}

function buildAxis(grid, tz) {
  const slots = grid.slots;
  const count = slots.length;
  const label = grid.hourly
    ? start => clockLabel(new Date(start), tz)
    : start => dayLabel(new Date(start), tz);
  // 刻度按源码 tickSlots 选：小时从整点起按 1/2/3/4/6/8/12 中最近 1/3 的步长，
  // 天/周按 round(count/3)；x 取槽起点位置（规格 4.8）。
  const base = grid.hourly && slots[0].duration < 3599 ? 1 : 0;
  const third = (count - base) / 3;
  const step = grid.hourly
    ? [1, 2, 3, 4, 6, 8, 12].reduce((a, b) => (Math.abs(b - third) < Math.abs(a - third) ? b : a), 1)
    : Math.max(1, Math.round(third));
  const ticks = [];
  for (const i of [base + step, base + 2 * step]) {
    if (i <= 0 || i >= count) continue;
    const x = i / count;
    if (x <= 0.12 || x >= 0.85) continue;
    if (ticks.some((tick) => Math.abs(tick.x - x) < 1e-6)) continue;
    ticks.push({ x, label: label(slots[i].start) });
  }
  return { start: label(slots[0].start), ticks, end: t("axis.now") };
}

// 筛选可选项：来自当前周期原始 buckets（未过滤），按显示名排序，unknown 已剔除
function filterOptions(scanned) {
  const out = { sources: [], models: [], projects: [], hostnames: [] };
  for (const dimension of Object.keys(out)) {
    out[dimension] = [...scanned.options[dimension].entries()]
      .map(([id, label]) => ({ id, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }
  return out;
}
