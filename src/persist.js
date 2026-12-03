// localStorage 持久化：数据缓存（冷启动首帧用）+ 展开态记忆。
// 全部显式传参，不读全局状态：调用方给 range / usage / activity，避免 persist → state 反向依赖。

const CACHE_PREFIX = "vibe-usage:v1:";
const CACHE_TTL = 24 * 3600e3;
const EXPANDED_KEY = "vibe-usage:v1:expanded";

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
