// localStorage 持久化：数据缓存（冷启动首帧用）+ 展开态与曲线指标的选中记忆。
// 全部显式传参，不读全局状态：调用方给 range / usage / activity，避免 persist → state 反向依赖。

const CACHE_PREFIX = "vibe-usage:v1:";
const CACHE_TTL = 24 * 3600e3;
const EXPANDED_KEY = "vibe-usage:v1:expanded";
const FIGURE_KEY = "vibe-usage:v1:figure";

// 四个指标 id 的唯一来源：state.selectFigure 的合法性判断与 readFigure 的兜底都查这一份。
export const FIGURES = ["cost", "tokens", "cached", "active"];

export function storage() {
  try {
    return typeof localStorage !== "undefined" && localStorage ? localStorage : null;
  } catch {
    return null;
  }
}

export function readCache(range) {
  const store = storage();
  if (!store) return null;
  let cached = null;
  try {
    cached = JSON.parse(store.getItem(CACHE_PREFIX + range));
  } catch {
    return null;
  }
  if (!cached || !cached.usage || !cached.activity) return null;
  if (!Number.isFinite(cached.at) || Date.now() - cached.at > CACHE_TTL) return null;
  return cached;
}

export function writeCache(range, usage, activity, at) {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(CACHE_PREFIX + range, JSON.stringify({ usage, activity, at }));
  } catch {
    // 存储不可用或超配额时忽略：缓存只是加速，不影响正确性
  }
}

// 展开态只在模块初始化读一次；之后 setter 只写不读（否则 toggleExpanded 写后立刻被读回）
export function readExpanded() {
  const store = storage();
  if (!store) return false;
  try {
    return store.getItem(EXPANDED_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeExpanded(expanded) {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(EXPANDED_KEY, expanded ? "1" : "0");
  } catch {
    // 存储不可用时只影响记忆，不影响本次展开
  }
}

// 曲线指标：存过的值可能是旧版本的 / 手改的，不在四个 id 里一律回到费用
export function readFigure() {
  const store = storage();
  if (!store) return "cost";
  try {
    const saved = store.getItem(FIGURE_KEY);
    return FIGURES.includes(saved) ? saved : "cost";
  } catch {
    return "cost";
  }
}

export function writeFigure(figure) {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(FIGURE_KEY, String(figure));
  } catch {
    // 存储不可用时只影响记忆，不影响本次切换
  }
}
