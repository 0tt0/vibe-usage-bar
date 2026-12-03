// 槽位网格：把周期映射成等距槽位（小时 / 本地日 / 周）并给出槽位索引。
// 纯函数：custom 区间与 now 由调用方显式传入，不读全局状态。

import { dayStart, localDayKey, localHourKey, startOfLocalDay } from "./tz.js";

const HOUR = 3600e3;
const DAY = 86400e3;

// days：usage 查询的 days=N；hourly：槽位是否按小时；groupDays：90D 按周聚合
export const RANGE_SPEC = {
  today: { days: 1, hourly: true, fromMidnight: true },
  "24h": { days: 1, hourly: true },
  "7d": { days: 7 },
  "30d": { days: 30 },
  "90d": { days: 90, groupDays: 7 },
};

export function buildGrid(range, custom, tz, now) {
  if (range === "custom" && custom) return customGrid(custom, tz);
  const spec = RANGE_SPEC[range] || RANGE_SPEC["7d"];
  const raw = spec.hourly ? hourSlots(spec, tz, now) : daySlots(spec, tz, now);
  return makeGrid(spec.groupDays ? groupSlots(raw, spec.groupDays) : raw, Boolean(spec.hourly));
}

// 小时槽：今天从本地零点、24H 从 now-24h 起，都按 3600s 对齐到整点
export function hourSlots(spec, tz, now) {
  const anchor = spec.fromMidnight ? startOfLocalDay(tz, now) : now - spec.days * DAY;
  const start = Math.floor(anchor / HOUR) * HOUR;
  const count = Math.max(1, Math.ceil((now - start) / HOUR));
  const out = [];
  for (let i = 0; i < count; i++) {
    const at = start + i * HOUR;
    out.push({ start: at, keys: [localHourKey(new Date(at), tz)] });
  }
  return out;
}

// 日槽：含今天共 N 天，每格是本地零点
export function daySlots(spec, tz, now) {
  const starts = [];
  let at = startOfLocalDay(tz, now);
  for (let i = 0; i < spec.days; i++) {
    starts.unshift(at);
    at = startOfLocalDay(tz, at - 1);
  }
  return starts.map(start => ({ start, keys: [localDayKey(new Date(start), tz)] }));
}

// 从最后一天向前每 7 天分组（90D），首格可能是短周
export function groupSlots(raw, size) {
  const out = [];
  for (let end = raw.length; end > 0; end -= size) {
    const group = raw.slice(Math.max(0, end - size), end);
    out.unshift({ start: group[0].start, keys: group.flatMap(cell => cell.keys) });
  }
  return out;
}

// 自定义区间：单日按小时、多日按本地日
export function customGrid(custom, tz) {
  const from = dayStart(tz, custom.from);
  const to = dayStart(tz, custom.to);
  const days = Math.max(1, Math.round((to - from) / DAY) + 1);
  const hourly = days === 1;
  const raw = [];
  if (hourly) {
    const end = to + DAY;
    for (let at = from; at < end; at += HOUR) raw.push({ start: at, keys: [localHourKey(new Date(at), tz)] });
  } else {
    let at = from;
    for (let i = 0; i < days; i += 1) {
      raw.push({ start: at, keys: [localDayKey(new Date(at), tz)] });
      at = startOfLocalDay(tz, at + DAY);
    }
  }
  return makeGrid(raw, hourly);
}

// 槽位时长（秒）：用相邻槽差，最后一格沿用前一格（小时 3600 / 天 86400）
function makeGrid(cells, hourly) {
  const index = new Map();
  const slots = cells.map((cell, i) => {
    for (const key of cell.keys) index.set(key, i);
    const next = cells[i + 1];
    const prev = cells[i - 1];
    const duration = next ? (next.start - cell.start) / 1000 : prev ? (cell.start - prev.start) / 1000 : hourly ? 3600 : 86400;
    return { start: cell.start, duration, cost: 0, input: 0, output: 0, cached: 0, active: 0, work: 0 };
  });
  return { slots, index, hourly };
}

// bucketStart/periodStart 是 UTC 瞬时：先换成本地日/小时键，再定位槽位
export function slotIndex(grid, iso, tz) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return -1;
  const key = grid.hourly ? localHourKey(date, tz) : localDayKey(date, tz);
  const index = grid.index.get(key);
  return index === undefined ? -1 : index;
}

// 环比窗口：与当前周期等长的上一段
export function previousWindow(range, custom, tz, now = Date.now()) {
  if (range === "24h") return { from: now - 2 * DAY, to: now - DAY };
  if (range === "custom" && custom) {
    const from = dayStart(tz, custom.from);
    const to = dayStart(tz, custom.to) + DAY - 1;
    const length = Math.max(HOUR, to - from + 1);
    return { from: from - length, to: from - 1 };
  }
  const spec = RANGE_SPEC[range] || RANGE_SPEC["7d"];
  const start = spec.fromMidnight ? startOfLocalDay(tz, now) : startOfLocalDay(tz, now) - (spec.days - 1) * DAY;
  const length = Math.max(HOUR, now - start);
  return { from: start - length, to: start - 1 };
}
