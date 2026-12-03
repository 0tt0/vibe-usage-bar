// 时区原语：Intl.DateTimeFormat 实例缓存 + 本地日历日 ↔ UTC 瞬时换算。
// 全仓唯一的时区实现：api / grid / aggregate / format 都从这里取，不再各自算本地零点。

const formatters = new Map();

// formatter 的 options 由调用方固定，缓存键取「用途 + 时区」，避免重复构造（构造是热点）
export function formatter(key, tz, options) {
  const zone = tz || "UTC";
  const id = `${key}|${zone}`;
  let f = formatters.get(id);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: zone, ...options });
    formatters.set(id, f);
  }
  return f;
}

export function parts(date, fmt) {
  const out = {};
  for (const part of fmt.formatToParts(date)) {
    if (part.type !== "literal") out[part.type] = part.value;
  }
  return out;
}

// 本地日期键："2026-05-20"
export function localDayKey(date, tz) {
  const p = parts(date, formatter("date", tz, { year: "numeric", month: "2-digit", day: "2-digit" }));
  return `${p.year}-${p.month}-${p.day}`;
}

// 本地小时键："2026-05-20T06"
export function localHourKey(date, tz) {
  const p = parts(date, formatter("hour", tz, { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }));
  return `${p.year}-${p.month}-${p.day}T${p.hour}`;
}

// at 所在本地日的零点（UTC 瞬时，毫秒）
export function startOfLocalDay(tz, at = Date.now()) {
  const p = parts(new Date(at), formatter("date", tz, { year: "numeric", month: "2-digit", day: "2-digit" }));
  return localInstant(Number(p.year), Number(p.month), Number(p.day), tz);
}

// "YYYY-MM-DD" → 该本地日的零点（UTC 瞬时，毫秒）。
// 不能用 Date.parse(`${day}T00:00:00`)：那按宿主进程时区解析，与 $metrix.timeZone 不同就整体偏移一天。
export function dayStart(tz, day) {
  const [year, month, date] = String(day).split("-").map(Number);
  return localInstant(year, month, date, tz);
}

// 本地日历日 → UTC 瞬时：先按 UTC 猜，再用两次偏移修正（覆盖 DST 切换）
function localInstant(year, month, day, tz) {
  const guess = Date.UTC(year, month - 1, day);
  const first = guess - offsetMs(guess, tz);
  return guess - offsetMs(first, tz);
}

function offsetMs(ms, tz) {
  const p = parts(new Date(ms), formatter("offset", tz, {
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }));
  const asUtc = Date.UTC(
    Number(p.year), Number(p.month) - 1, Number(p.day),
    Number(p.hour), Number(p.minute), Number(p.second),
  );
  return asUtc - Math.floor(ms / 1000) * 1000;
}
