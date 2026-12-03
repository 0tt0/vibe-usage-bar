// 派生层：把 state 折算成 view()。纯读，不发起请求、不写 state（除调用方赋值的 state.view）。

import { aggregate, aggregateDist, compareView, heatView, scan, seriesValues, todayView } from "./aggregate.js";
import { axisValue, bigMoney, clockLabel, dayLabel, duration, money, relativeTime, tokens } from "./format.js";
import { buildGrid } from "./grid.js";
import { timeZone } from "./host.js";
import { t } from "./i18n.js";
import { BIG_METRICS, state } from "./state.js";

// 峰值虚线在曲线区的固定像素 y（曲线区高 128，见 CONTRACT 的 peak.y）
const PEAK_Y = 18.5;
const METRIC_LABELS = { cost: "metric.short.cost", tokens: "metric.short.tokens", active: "metric.short.active" };

// phase → view().status：UI 只认 idle / loading / ready / error 这四个值
const STATUS = { boot: "idle", loading: "loading", stale: "loading", ready: "ready", empty: "ready", error: "error" };

export function buildView() {
  const tz = timeZone();
  const grid = buildGrid(state.range, state.custom, tz, Date.now());
  const main = scan(state.usage, { grid, tz, filters: state.filters });
  const totals = aggregate(grid, state.activity, tz);
  const hasData = totals.cost > 0 || totals.tokens > 0 || totals.active > 0 || (totals.work || 0) > 0;
  const status = STATUS[state.phase] || "idle";

  const shown = (value, format) => (hasData ? format(value) : "—");
  const text = {
    cost: shown(totals.cost, money),
    tokens: shown(totals.tokens, tokens),
    active: totals.active === null ? "—" : shown(totals.active, duration),
  };
  const workText = totals.work === null ? "—" : shown(totals.work, duration);

  const values = seriesValues(grid, state.bigMetric);
  const max = values.reduce((a, b) => Math.max(a, b), 0);
  // 槽位映射：普通槽在中点，最后一个槽固定在右缘 x=1（规格 4.1 / 4.7）；
  // 固定起始区间（今天 / 7D / 30D / 90D）额外从 x=0、value=0 起，滚动 24H 从第一个值起（规格 4.5）。
  const n = values.length;
  const points = values.map((y, i) => ({ x: i === n - 1 ? 1 : (i + 0.5) / n, y }));
  if (points.length) points.unshift({ x: 0, y: state.range === "24h" ? points[0].y : 0 });
  const series = hasData ? points : [];
  const peak = hasData && max > 0 ? { value: max, label: axisValue(state.bigMetric, max), y: PEAK_Y } : null;

  const rows = BIG_METRICS.filter(key => key !== state.bigMetric).map(key => ({
    key,
    label: t(METRIC_LABELS[key]),
    value: text[key],
  }));
  rows.push({ key: "work", label: t("metric.work"), value: workText });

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
    tokens: { text: text.tokens, big: hasData ? splitBig(text.tokens) : null },
    active: { text: text.active, big: hasData ? splitBig(text.active) : null },
    work: { text: workText },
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
  };
}

// 非费用的大数字：数字段 + 单位/余数段，两段拼起来等于 text
function splitBig(text) {
  const m = /^([\d.,]+)(.*)$/.exec(text);
  return m ? { symbol: "", int: m[1], frac: m[2] } : null;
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
