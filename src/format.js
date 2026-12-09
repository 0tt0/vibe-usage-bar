// 纯格式化函数：无状态、不依赖 $metrix，Node 下可直接 import 做断言。
// 时区相关函数一律接受 IANA tz 字符串，Intl 实现见 tz.js。

import { formatter, parts } from "./tz.js";

const TOKEN_UNITS = [
  [1e3, "K"],
  [1e6, "M"],
  [1e9, "B"],
  [1e12, "T"],
];

function isNum(n) {
  return typeof n === "number" && Number.isFinite(n);
}

// 缺失 / NaN / Infinity → 0（归一化后的字段用它兜底）
export function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

// 41.2 → "$41.20"；<0.01 → "$0.0012"；0 → "$0.00"
export function money(n) {
  if (!isNum(n)) return "—";
  if (n === 0) return "$0.00";
  if (Math.abs(n) < 0.01) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(2)}`;
}

// 大数字三段：41.2 → { symbol:"$", int:"41", frac:".20" }；>=100 去掉分位；null → null
export function bigMoney(n) {
  if (!isNum(n)) return null;
  if (Math.abs(n) >= 100) return { symbol: "$", int: String(Math.round(n)), frac: "" };
  if (n === 0) return { symbol: "$", int: "0", frac: ".00" };
  const digits = Math.abs(n) < 0.01 ? 4 : 2;
  const [int, frac] = n.toFixed(digits).split(".");
  return { symbol: "$", int, frac: `.${frac}` };
}

// 三位有效数字、去尾零；<1000 精确：65532100 → "65.5M"
export function tokens(n) {
  if (!isNum(n)) return "—";
  const abs = Math.abs(n);
  if (abs < 1000) return String(Math.round(n));
  for (const [size, suffix] of TOKEN_UNITS) {
    const value = abs / size;
    if (value < 999.5) return `${significant(value)}${suffix}`;
  }
  return `${significant(abs / 1e12)}T`;
}

function significant(v) {
  const fixed = v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2);
  return fixed.includes(".") ? fixed.replace(/\.?0+$/, "") : fixed;
}

// 刘海翼宽只有 ≥36 DIP（≈4 个字符）：先把数字压到 3 个字符，再按剩余位宽决定要不要 $。
// 12.4 → "$12" · 1234 → "$1k" · 12400 → "$12k" · 123400 → "123k"（放不下 $，省掉以免被裁）
const ABBREV_UNITS = [
  [1e3, "k"],
  [1e6, "M"],
  [1e9, "B"],
  [1e12, "T"],
];

// 三位有效数字、不带单位：1.2 / 12 / 123（每个都 ≤3 字符）
function abbrevDigits(value) {
  if (value >= 100) return String(Math.round(value));
  if (value >= 10) return String(Math.round(value));
  return String(Math.round(value * 10) / 10);
}

function abbrev(abs) {
  for (const [size, suffix] of ABBREV_UNITS) {
    if (abs / size < 999.5) return `${abbrevDigits(abs / size)}${suffix}`;
  }
  return `${abbrevDigits(abs / 1e12)}T`;
}

// 花费缩写：<1000 保留整元，更大走 k/M/B；整体硬上限 4 字符（宿主的翼宽只容 4 个字符）。
export function compactMoney(n) {
  if (!isNum(n)) return "—";
  const abs = Math.abs(n);
  if (abs < 1000) return `$${Math.round(abs)}`;
  const body = abbrev(abs);
  return body.length <= 3 ? `$${body}` : body;
}

// Token 缩写：同样 4 字符上限，单位本身就是语境，不加前缀。
export function compactTokens(n) {
  if (!isNum(n)) return "—";
  const abs = Math.abs(n);
  if (abs < 1000) return String(Math.round(abs));
  return abbrev(abs);
}

// 11520 → "3h 12m"；整点 → "4h"；<1h → "48m"；<60s → "47s"；0 → "0m"
export function duration(sec) {
  if (!isNum(sec)) return "—";
  const total = Math.round(sec);
  if (total <= 0) return "0m";
  if (total < 60) return `${total}s`;
  if (total < 3600) return `${Math.floor(total / 60)}m`;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return minutes === 0 ? `${hours}h` : `${hours}h ${String(minutes).padStart(2, "0")}m`;
}

// 毫秒差 → { num:"26", unit:"minute" }；<60s → { num:"", unit:"" }（文案由 i18n 的 sync.* 决定）
export function relativeTime(ms) {
  const sec = Math.max(0, Math.floor((isNum(ms) ? ms : 0) / 1000));
  if (sec < 60) return { num: "", unit: "" };
  const min = Math.floor(sec / 60);
  if (min < 60) return { num: String(min), unit: "minute" };
  const hours = Math.floor(min / 60);
  if (hours < 24) return { num: String(hours), unit: "hour" };
  return { num: String(Math.floor(hours / 24)), unit: "day" };
}

// 曲线顶部峰值标注：费用 >=10 整数、>=1 一位小数、<0.01 原样
export function axisValue(kind, v) {
  if (!isNum(v)) return "";
  if (kind === "cost") {
    if (v >= 10) return `$${Math.round(v)}`;
    if (v >= 1) return `$${v.toFixed(1)}`;
    return money(v);
  }
  if (kind === "tokens") return tokens(v);
  // 缓存读和总 Token 同一种写法（个数 + K/M/B）
  if (kind === "cached") return tokens(v);
  if (kind === "active") return duration(v);
  return "";
}

// ---- 四个大数字（近期消耗卡）----
// 和曲线峰值 / hover / 详情不同：这四个数字一律一位小数、四舍五入，整数也补 .0。
// 上游对照 RecentUsageDisplay.swift 的 RecentUsageNumber（bigCost / bigTokens / bigDuration / parts）。
// 语言显式传参（"zh" / "en"），不读全局状态。

// 整数 tenths（十分位）直接拼字，绕过浮点：73 → "7.3"
function tenthsText(tenths) {
  return `${Math.floor(tenths / 10)}.${tenths % 10}`;
}

// Σ 费用：二进制累加会攒噪声（0.5+0.42+0.41+0.12 → 1.4499999999999997），
// 每加一次都归一成 15 位有效数字的十进制，figureCost 才能把 1.45 的中点进位成 $1.5。
export function addCost(a, b) {
  const sum = a + b;
  return Number.isFinite(sum) ? Number(sum.toPrecision(15)) : sum;
}

// 44.5 → "$44.5"；1027 → "$1027.0"；没花钱 "$0.0"；花了但不到 0.05 "<$0.1"
export function figureCost(usd) {
  if (!isNum(usd) || usd <= 0) return "$0.0";
  // 先读成 15 位有效数字的十进制再放大 10 倍：0.35×3 = 1.0499999999999998 的噪声要先消失，
  // 否则 Math.round 会把 1.05 的中点舍下去。
  const tenths = Math.round(Number(usd.toPrecision(15)) * 10);
  return tenths === 0 ? "<$0.1" : `$${tenthsText(tenths)}`;
}

// zh 万 / 亿，其他 K / M / B；都写一位小数
const FIGURE_TOKEN_STEPS = {
  zh: [
    [1e4, "万"],
    [1e8, "亿"],
  ],
  en: [
    [1e3, "K"],
    [1e6, "M"],
    [1e9, "B"],
  ],
};

// 850 → "0.1万"（en "0.9K"）；65532100 → "6553.2万"；99999999 → "1.0亿"（进位换级）；0 → "0.0"
export function figureTokens(n, lang) {
  if (!isNum(n) || n <= 0) return "0.0";
  const steps = lang === "zh" ? FIGURE_TOKEN_STEPS.zh : FIGURE_TOKEN_STEPS.en;
  // 整数 half-up：n*10/factor 四舍五入到十分位，全程不出现浮点比较
  const tenths = index => Math.floor((n * 10 + steps[index][0] / 2) / steps[index][0]);
  // 从 n 够得到的最大一级起步；一级都不够（850 这种）就留在最小一级，写成 0.1万 / 0.9K
  let step = 0;
  for (let index = steps.length - 1; index >= 0; index -= 1) {
    if (n >= steps[index][0]) {
      step = index;
      break;
    }
  }
  // 先算 tenths 再进位换级：99999999 在万级算成 10000.0 万，才换成 1.0 亿
  while (step + 1 < steps.length && tenths(step) >= (10 * steps[step + 1][0]) / steps[step][0]) step += 1;
  const value = tenths(step);
  return value === 0 ? `<0.1${steps[step][1]}` : tenthsText(value) + steps[step][1];
}

// 一律按小时写一位小数：3600 → "1.0h"；13320 → "3.7h"；不到 3 分钟 "<0.1h"；0 → "0.0h"
export function figureDuration(sec) {
  if (!isNum(sec) || sec <= 0) return "0.0h";
  const tenths = Math.floor((sec * 10 + 1800) / 3600);
  return tenths === 0 ? "<0.1h" : `${tenthsText(tenths)}h`;
}

// 前导符号、整数、小数、单位各自成段，供 UI 分别排版字号
const FIGURE_NON_NUMBER = /^[^\d\s]+/;
const FIGURE_INTEGER = /^[\d,]+/;
const FIGURE_FRACTION = /^\.\d+/;

// "$44.5" → [$, 44, 5] 三段；"6553.2万" → [6553, 2, 万]；全串无 ASCII 数字（"—"）→ 单段 integer
export function figureParts(text) {
  const value = String(text ?? "");
  if (!/[0-9]/.test(value)) return [{ text: value, role: "integer" }];
  const parts = [];
  let rest = value;
  const symbol = FIGURE_NON_NUMBER.exec(rest);
  if (symbol) {
    parts.push({ text: symbol[0], role: "symbol" });
    rest = rest.slice(symbol[0].length);
  }
  while (rest) {
    const integer = FIGURE_INTEGER.exec(rest);
    if (integer) {
      parts.push({ text: integer[0], role: "integer" });
      rest = rest.slice(integer[0].length);
      continue;
    }
    const fraction = FIGURE_FRACTION.exec(rest);
    if (fraction) {
      parts.push({ text: fraction[0].slice(1), role: "fraction" });
      rest = rest.slice(fraction[0].length);
      continue;
    }
    if (rest[0] === " ") {
      rest = rest.slice(1);
      continue;
    }
    const unit = FIGURE_NON_NUMBER.exec(rest);
    parts.push({ text: unit[0], role: "unit" });
    rest = rest.slice(unit[0].length);
  }
  return parts;
}

export function clockLabel(date, tz) {
  const p = parts(date, formatter("clock", tz, { hour: "numeric", minute: "2-digit", hourCycle: "h23" }));
  return `${Number(p.hour)}:${p.minute}`;
}

export function dayLabel(date, tz) {
  const p = parts(date, formatter("day", tz, { month: "numeric", day: "2-digit" }));
  return `${Number(p.month)}/${Number(p.day)}`;
}
