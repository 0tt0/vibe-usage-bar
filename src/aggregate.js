// 聚合层：一遍遍历 usage.buckets，同时算出槽位累加、四维分布、筛选可选项、今日总量、按日热力。
// Token 口径只在 bucketTokens 里写一次。

import { addCost, money, num, tokens } from "./format.js";
import { slotIndex } from "./grid.js";
import { t } from "./i18n.js";
import { localDayKey, startOfLocalDay } from "./tz.js";

export const HEAT_DAYS = 91; // 13 周贡献图

const DIMENSIONS = ["models", "sources", "projects", "hostnames"];

// 输入 = 输入 + 两种缓存写入；输出 = 输出 + 推理；缓存 = 缓存读
export function bucketTokens(bucket) {
  return {
    input: num(bucket.inputTokens) + num(bucket.cacheCreation5mTokens) + num(bucket.cacheCreation1hTokens),
    output: num(bucket.outputTokens) + num(bucket.reasoningOutputTokens),
    cached: num(bucket.cachedInputTokens),
    cost: num(bucket.estimatedCost),
  };
}

// 筛选值统一用「显示名」：多个原始 model id 会映射到同一个显示名，
// 按 id 去重会在菜单里出现多行同名项。
export function displayName(dimension, bucket, names) {
  const table = names || {};
  if (dimension === "sources") return (table.sources && table.sources[bucket.source]) || bucket.source;
  if (dimension === "models") return (table.models && table.models[bucket.model]) || bucket.model;
  if (dimension === "projects") return bucket.project;
  return bucket.hostname;
}

// 空数组表示该维度不过滤；模型筛选不影响 activity（源码同）
export function matchesFilters(bucket, filters, names) {
  if (filters.sources.length && !filters.sources.includes(displayName("sources", bucket, names))) return false;
  if (filters.models.length && !filters.models.includes(displayName("models", bucket, names))) return false;
  if (filters.projects.length && !filters.projects.includes(displayName("projects", bucket, names))) return false;
  if (filters.hostnames.length && !filters.hostnames.includes(displayName("hostnames", bucket, names))) return false;
  return true;
}

// 单遍扫描：每个 bucket 只解析一次 Token 口径与槽位索引。
// grid 存在时累加到槽位并做四维分布（受 filters 影响），同时收集筛选可选项；
// 今日总量与按日热力不受筛选（与现状一致），它们的 usage 与主视图不是同一份数据。
export function scan(usage, { grid = null, tz, filters = null, heat = false } = {}) {
  const buckets = usage && Array.isArray(usage.buckets) ? usage.buckets : [];
  const names = (usage && usage.names) || {};
  const dist = { models: new Map(), sources: new Map(), projects: new Map(), hostnames: new Map() };
  const options = { models: new Map(), sources: new Map(), projects: new Map(), hostnames: new Map() };
  const composition = { input: 0, output: 0, cached: 0 };
  const today = { cost: 0, tokens: 0 };
  const byDay = heat ? new Map() : null;

  for (const bucket of buckets) {
    const part = bucketTokens(bucket);
    const total = part.input + part.output + part.cached;
    today.cost = addCost(today.cost, part.cost);
    today.tokens += total;
    if (byDay) {
      const key = localDayKey(new Date(bucket.bucketStart), tz);
      byDay.set(key, (byDay.get(key) || 0) + total);
    }
    if (!grid) continue;
    // 可选项来自未过滤的 buckets（与现状一致）
    for (const dimension of DIMENSIONS) addOption(options[dimension], displayName(dimension, bucket, names));
    if (filters && !matchesFilters(bucket, filters, names)) continue;
    const index = slotIndex(grid, bucket.bucketStart, tz);
    if (index < 0) continue;
    const slot = grid.slots[index];
    slot.input += part.input;
    slot.output += part.output;
    slot.cached += part.cached;
    slot.cost = addCost(slot.cost, part.cost);
    composition.input += part.input;
    composition.output += part.output;
    composition.cached += part.cached;
    for (const dimension of DIMENSIONS) {
      addDist(dist[dimension], displayName(dimension, bucket, names), total, part.cost);
    }
  }

  return { usage: usage || null, count: buckets.length, dist, composition, options, today, byDay };
}

// 槽位求和 + activity 回填
export function aggregate(grid, activity, tz) {
  if (activity && Array.isArray(activity.series)) {
    for (const period of activity.series) {
      const index = slotIndex(grid, period.periodStart, tz);
      if (index < 0) continue;
      grid.slots[index].active += num(period.activeSeconds);
      grid.slots[index].work += num(period.workSeconds);
    }
  }

  let cost = 0, tokenTotal = 0, cachedTotal = 0, active = 0, work = 0;
  for (const slot of grid.slots) {
    cost = addCost(cost, slot.cost);
    tokenTotal += slot.input + slot.output + slot.cached;
    cachedTotal += slot.cached;
    active += slot.active;
    work += slot.work;
  }

  const hasSeries = Boolean(activity && Array.isArray(activity.series) && activity.series.length);
  const root = { active: num(activity && activity.activeSeconds), work: num(activity && activity.workSeconds) };
  return {
    cost,
    // 总 Token = 输入（含 5m/1h 缓存写入）+ 输出（含推理）+ 缓存读
    tokens: tokenTotal,
    // 缓存只算读取（cachedInputTokens），不含上面输入里的缓存写入
    cached: cachedTotal,
    // 活跃时长只有 activity 有去重口径；sessions 的 activeSeconds 是并发累加值
    // （实测 90 天合计 2237h，超过墙钟），用它回退会得到荒谬数字，所以缺失时置 null。
    active: hasSeries ? (root.active > 0 ? root.active : active) : null,
    // AI 工时只有 activity 有，缺失时为 null（UI 显示 "—"）
    work: hasSeries ? (root.work > 0 ? root.work : work) : null,
  };
}

// 分布聚合：只统计落在当前槽位网格里的 bucket，按显示名分组。
// 排序按 Token 降序，share 是占该维度总量的比例；composition 是 Token 构成。
export function aggregateDist(scanned) {
  if (!scanned.count) return { models: [], sources: [], projects: [], hostnames: [], composition: [] };
  const { input, output, cached } = scanned.composition;
  const total = input + output + cached;
  const part = (label, value) => ({ label, tokens: value, share: total > 0 ? value / total : 0 });
  return {
    models: rank(scanned.dist.models),
    sources: rank(scanned.dist.sources),
    projects: rank(scanned.dist.projects),
    hostnames: rank(scanned.dist.hostnames),
    composition:
      total > 0 ? [part(t("dist.cache"), cached), part(t("dist.input"), input), part(t("dist.output"), output)] : [],
  };
}

// 小组件用的今日总量：不参与面板周期，只算费用与 Token
export function todayView(scanned) {
  if (!scanned.usage) return { cost: "—", tokens: "—", costValue: 0, tokenValue: 0 };
  const { cost, tokens: total } = scanned.today;
  return { cost: money(cost), tokens: tokens(total), costValue: cost, tokenValue: total };
}

// 贡献图：最近 91 天每日 Token，按 P92 分四档（0 = 无用量）
export function heatView(scanned, tz) {
  if (!scanned.count) return [];
  const days = [];
  let at = startOfLocalDay(tz, Date.now());
  for (let i = 0; i < HEAT_DAYS; i += 1) {
    const key = localDayKey(new Date(at), tz);
    days.unshift({ date: key, tokens: scanned.byDay.get(key) || 0 });
    at = startOfLocalDay(tz, at - 1);
  }
  const positives = days.map(day => day.tokens).filter(value => value > 0).sort((a, b) => a - b);
  const p92 = positives.length ? positives[Math.min(positives.length - 1, Math.floor(positives.length * 0.92))] : 0;
  return days.map(day => ({
    ...day,
    level: day.tokens <= 0 || p92 <= 0 ? 0 : Math.max(1, Math.min(4, Math.ceil((day.tokens / p92) * 4))),
  }));
}

// 环比：上一窗口的 usage 与当前费用
export function compareView(prevUsage, currentCost) {
  if (!prevUsage || !Array.isArray(prevUsage.buckets) || !prevUsage.buckets.length) return null;
  const previous = prevUsage.buckets.reduce((sum, bucket) => sum + num(bucket.estimatedCost), 0);
  if (!(previous > 0)) return null;
  const delta = (currentCost - previous) / previous;
  const percent = Math.round(Math.abs(delta) * 100);
  if (percent === 0) return { delta: 0, text: t("compare.flat"), direction: "flat" };
  return { delta, text: `${delta > 0 ? "+" : "-"}${percent}%`, direction: delta > 0 ? "up" : "down" };
}

export function seriesValues(grid, metric) {
  return grid.slots.map(slot => {
    if (metric === "tokens") return slot.input + slot.output + slot.cached;
    if (metric === "cached") return slot.cached;
    if (metric === "active") return slot.active;
    return slot.cost;
  });
}

function rank(map) {
  const total = [...map.values()].reduce((sum, item) => sum + item.tokens, 0);
  return [...map.entries()]
    .map(([label, item]) => ({ label, tokens: item.tokens, cost: item.cost, share: total > 0 ? item.tokens / total : 0 }))
    .sort((a, b) => b.tokens - a.tokens);
}

// unknown 是「CLI 上传被关」时的占位，空维度整组不渲染
function addDist(map, key, tokens, cost) {
  const label = key && String(key).trim();
  if (!label || label === "unknown") return;
  const cur = map.get(label) || { tokens: 0, cost: 0 };
  cur.tokens += tokens;
  cur.cost += cost;
  map.set(label, cur);
}

function addOption(map, key) {
  const label = key && String(key).trim();
  if (!label || label === "unknown" || map.has(label)) return;
  map.set(label, label);
}
