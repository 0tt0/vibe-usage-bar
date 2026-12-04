// 额度历史（小时级采样，localStorage）+ 预测。照 aiusage 的 history.ts：SQLite 采样在这里换成
// localStorage 存小时级 used，够 forecastWindow 的置信门槛用（它只回看 max(1h, span/7) 内的样本）。
//
// 采样键 = id:span:name（两者都缺时退化成 id::key）。同一窗口每 2 分钟刷新一次，但只在
// 距上次采样超过 1 小时时落一条，7 天 ≈ 168 条/窗口。

import { storage } from "../persist.js";
import { DAY, HOUR } from "./types.js";

const SAMPLES_KEY = "vibe-usage:quota:v1:samples";
const KEEP_MS = 7 * DAY;
const MIN_GAP = HOUR;

export function windowKey(id, window) {
  if (window.span !== undefined || window.name !== undefined) {
    return `${id}:${window.span ?? ""}:${window.name ?? ""}`;
  }
  return `${id}::${window.key ?? ""}`;
}

export function isTrendable(window, now = Date.now()) {
  return Boolean(
    window &&
      typeof window.span === "number" &&
      window.span > 0 &&
      typeof window.resetsAt === "number" &&
      Number.isFinite(window.resetsAt) &&
      window.resetsAt > now,
  );
}

function readAll() {
  const store = storage();
  if (!store) return {};
  try {
    const raw = JSON.parse(store.getItem(SAMPLES_KEY) || "{}");
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

function writeAll(all) {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(SAMPLES_KEY, JSON.stringify(all));
  } catch {
    // 存储不可用或超配额：历史只是预测的输入，丢掉不影响额度本身
  }
}

/** 取某窗口的采样（升序）。 */
export function readSamples(id, window) {
  const list = readAll()[windowKey(id, window)];
  return Array.isArray(list) ? list : [];
}

/**
 * 把这一轮的窗口追加进历史（不足 1 小时不追加），顺手清掉过期与上一周期的样本。
 * @param {{id: string, windows: any[]}[]} items
 */
export function recordSamples(items, now = Date.now()) {
  const all = readAll();
  for (const item of items || []) {
    if (!item || item.status !== "ok") continue;
    for (const window of item.windows || []) {
      const key = windowKey(item.id, window);
      const list = Array.isArray(all[key]) ? all[key] : [];
      const last = list[list.length - 1];
      if (!last || now - last.t >= MIN_GAP) list.push({ t: now, used: window.used });
      const start = isTrendable(window, now) ? window.resetsAt - window.span : 0;
      const floor = Math.max(now - KEEP_MS, start);
      all[key] = list.filter((point) => point && Number.isFinite(point.t) && point.t >= floor).slice(-200);
    }
  }
  writeAll(all);
}

/**
 * 预测窗口按当前速度能否撑到重置。
 * 置信门槛：已过 min(30min, span·8%)，且（used ≥ 15 或 已过比例 ≥ 12%）；
 * 不满足就给 atReset = used、rate = 0（不画预计刻度）。
 * @returns {import("./types.js").Forecast|null} 不可预测（无 span / 已过期）返回 null
 */
export function forecast(id, window, now = Date.now()) {
  if (!isTrendable(window, now)) return null;
  if (window.used >= 100) return { full: true, rate: 0, atReset: 100 };

  const { span, resetsAt } = window;
  const start = resetsAt - span;
  const elapsed = Math.max(0, now - start);
  const elapsedRatio = span > 0 ? elapsed / span : 0;
  const minObservation = Math.min(30 * 60e3, span * 0.08);
  const confident = elapsed >= minObservation && (window.used >= 15 || elapsedRatio >= 0.12);
  if (!confident) return { full: false, rate: 0, atReset: window.used };

  // 回看窗口随周期长度变长，短促爆发不会把周额度预测带偏
  const since = Math.max(start, now - Math.max(HOUR, span / 7));
  const base = readSamples(id, window).find((point) => point.t >= since && point.t <= now - 30 * 60e3);
  const from = base || { t: start, used: 0 };
  const rate = now > from.t ? Math.max(0, (window.used - from.used) / (now - from.t)) : 0;
  const runsOutAt = rate > 0 ? now + (100 - window.used) / rate : Number.POSITIVE_INFINITY;
  return {
    full: false,
    rate,
    runsOutAt: runsOutAt < resetsAt ? runsOutAt : undefined,
    atReset: Math.min(100, Math.round((window.used + rate * (resetsAt - now)) * 100) / 100),
  };
}

/** 最先阻塞的窗口排前面：满额 → 最早用完 → 当前 used 最高。 */
export function sortByUrgency(pairs, now = Date.now()) {
  const urgency = ({ item, window }) => {
    const fc = forecast(item.id, window, now);
    if (!fc) return Number.POSITIVE_INFINITY;
    return fc.full ? Number.NEGATIVE_INFINITY : fc.runsOutAt ?? Number.POSITIVE_INFINITY;
  };
  return pairs.slice().sort((a, b) => urgency(a) - urgency(b) || b.window.used - a.window.used);
}
