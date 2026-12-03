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
  if (kind === "active") return duration(v);
  return "";
}

export function clockLabel(date, tz) {
  const p = parts(date, formatter("clock", tz, { hour: "numeric", minute: "2-digit", hourCycle: "h23" }));
  return `${Number(p.hour)}:${p.minute}`;
}

export function dayLabel(date, tz) {
  const p = parts(date, formatter("day", tz, { month: "numeric", day: "2-digit" }));
  return `${Number(p.month)}/${Number(p.day)}`;
}
