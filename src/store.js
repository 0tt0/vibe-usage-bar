// 数据层编排：拉取（去重 + 缓存）、热力图补拉、view() 门面。
// 状态与 setter 在 state.js，派生在 derive.js；这里只做网络与生命周期。

import { scheduleReset } from "./reset-deadline.js";
import { HEAT_DAYS } from "./aggregate.js";
import { MissingKeyError, fetchActivity, fetchUsage, fetchUsageWindow, granularityFor } from "./api.js";
import { buildView } from "./derive.js";
import { previousWindow } from "./grid.js";
import { invalidate, timeZone } from "./host.js";
import { t } from "./i18n.js";
import { readCache, writeCache } from "./persist.js";
import { recordSamples } from "./quota/history.js";
import { loadAll, mergeUsage } from "./quota/index.js";
import { bindEffects, state } from "./state.js";

// 对外 API 与拆分前完全一致：state 与所有 setter 都从 store.js 取
export {
  RANGES,
  clearCustomRange,
  clearFilters,
  retryQuota,
  selectFigure,
  selectQuota,
  setCustomRange,
  setRange,
  setSharing,
  toggleDistMetric,
  toggleExpanded,
  toggleFilter,
  toggleFilterMenu,
} from "./state.js";
export { state };

const HOUR = 3600e3;
const DAY = 86400e3;
const HEAT_TTL = 6 * HOUR;
// 配额接口是四家不同站点，比 vibefriends 贵：scheduled 每 2 分钟跑一次，但只在过期后才真读
const QUOTA_TTL = 5 * 60e3;

let inflight = null;
let heatInflight = null;
let quotaInflight = null;
let lastEnv = null;

// 拉当前 range；同一时刻只发一轮请求，range 中途切换会自动改拉新周期
export function reload(env) {
  if (env !== undefined) lastEnv = env;
  if (inflight) return inflight;
  const task = (async () => {
    let range = state.range;
    for (;;) {
      await fetchAll(lastEnv, range);
      if (state.range === range) break;
      range = state.range;
    }
  })();
  inflight = task.finally(() => {
    inflight = null;
  });
  return inflight;
}

export function view() {
  if (!state.view) rebuild();
  return state.view;
}

// 设置变更（如配额 used/remaining 口径）后重算 view：不写状态、不触发拉取
export function rebuildView() {
  rebuild();
}

/**
 * 读订阅配额。四家并发、单家失败不影响其他（quota/index.js 已把异常折成卡片）。
 * @param {boolean} [force] 绕过 TTL（手动重试 / 刷新额度）
 */
export function reloadQuota(force = false) {
  if (quotaInflight) return quotaInflight;
  if (!force && state.quotaAt && Date.now() - state.quotaAt < QUOTA_TTL) return Promise.resolve();
  state.quotaStatus = "loading";
  rebuild();
  invalidate();
  quotaInflight = (async () => {
    const inputs = state.inputs || {};
    try {
      const next = await loadAll({
        claudeCredentials: inputs.claudeCredentials || "",
        enabled: enabledProviders(inputs),
      });
      // 失败合并：error 且上一轮有窗口时保留旧数据，只换文案（quota/index.js mergeUsage）
      const previous = new Map(state.quotaItems.map((item) => [item.id, item]));
      state.quotaItems = next.map((item) => mergeUsage(previous.get(item.id), item));
      state.quotaStatus = "ready";
      state.quotaAt = Date.now();
      recordSamples(state.quotaItems);
      await scheduleReset(state.quotaItems);
    } finally {
      quotaInflight = null;
      rebuild();
      invalidate();
    }
  })();
  return quotaInflight;
}

// 用户在设置里选的产品：四个 bool 输入，默认全开；全关时配额卡显示空态
const QUOTA_TOGGLES = {
  claude: "quotaClaude",
  codex: "quotaCodex",
  gemini: "quotaGemini",
  grok: "quotaGrok",
};

function enabledProviders(inputs) {
  const source = inputs || {};
  return Object.keys(QUOTA_TOGGLES).filter((id) => source[QUOTA_TOGGLES[id]] !== false);
}

async function fetchAll(env, range) {
  const tz = timeZone();
  state.phase = state.usage ? "stale" : "loading";
  state.error = null;
  rebuild();
  invalidate();
  try {
    const prev = previousWindow(range, state.custom, tz);
    const [usage, activity, todayUsage, prevUsage] = await Promise.all([
      fetchUsage(env, range, tz, state.custom),
      fetchActivity(env, range, tz, granularityFor(range, state.custom), state.custom),
      // 小组件固定显示今天：非 today 周期时额外拉一次今日用量（失败不影响主视图）
      range === "today" ? Promise.resolve(null) : fetchUsage(env, "today", tz).catch(() => null),
      // 环比：同长度的上一段窗口
      prev ? fetchUsageWindow(env, prev.from, prev.to, tz).catch(() => null) : Promise.resolve(null),
    ]);
    if (state.range !== range) return;
    state.usage = usage;
    state.activity = activity;
    state.todayUsage = todayUsage || (range === "today" ? usage : state.todayUsage);
    if (prevUsage) state.prevUsage = prevUsage;
    state.phase = usage.buckets.length || activity.series.length || activity.activeSeconds > 0 ? "ready" : "empty";
    state.lastLoadedAt = Date.now();
    state.failStreak = 0;
    state.keyMissing = false;
    writeCache(range, usage, activity, state.lastLoadedAt);
    // 展开状态下顺带把热力图数据补齐（缓存 6 小时）
    if (state.expanded) await loadHeat(env);
  } catch (err) {
    if (state.range !== range) return;
    // 失败保留旧 usage/activity，只把状态置为 error
    state.phase = "error";
    state.error = err?.message ?? t("chart.loadFailed");
    // 连续失败计数供告警机用；缺 Key 是配置问题，不是网络抖动
    state.failStreak += 1;
    state.keyMissing = err instanceof MissingKeyError;
  } finally {
    if (state.range === range) {
      rebuild();
      invalidate();
    }
  }
}

// 热力图只在展开详情时拉，失败静默（不影响面板其它部分）
async function loadHeat(env) {
  if (heatInflight) return heatInflight;
  if (state.heatUsage && Date.now() - state.heatAt < HEAT_TTL) return undefined;
  heatInflight = (async () => {
    try {
      const tz = timeZone();
      const now = Date.now();
      state.heatUsage = await fetchUsageWindow(env, now - HEAT_DAYS * DAY, now, tz);
      state.heatAt = now;
      rebuild();
      invalidate();
    } catch {
      // 热力图是附加信息：失败就保持空网格，不写 state.error，下次展开再试
    }
  })().finally(() => {
    heatInflight = null;
  });
  return heatInflight;
}

function rebuild() {
  state.view = buildView();
}

bindEffects({
  commit() {
    rebuild();
    invalidate();
  },
  refetch() {
    void reload(lastEnv);
  },
  loadHeat() {
    void loadHeat(lastEnv);
  },
  loadQuota(force) {
    void reloadQuota(force);
  },
});

// 冷启动先吃缓存（过期 24h 丢弃），首次渲染就有内容
const cached = readCache(state.range);
if (cached) {
  state.usage = cached.usage;
  state.activity = cached.activity;
  state.lastLoadedAt = cached.at;
}
rebuild();
