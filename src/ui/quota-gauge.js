// 订阅配额的 Canvas 几何：概览刻度条 / 单品格环 / 30pt 圆按钮的进度弧。
// 纯函数（数据 → Canvas 指令），不碰节点、不读 state；组件在 quota-card.js / quota-row.js。
//
// 规格来自 ModernQuotaGauges.swift（见 docs 里的设计盘点）：
//   概览条 61 个 1.5×5 tick（step=(242−1.5)/60，y 5）+ 下方 2.5pt 轨道 y 12 + 预计三角 5×4（y0→4）
//   环 96 个 1.5×6 tick（r 61→67）+ 内弧 r56 w6 + 预计 1.5×6 刻（r 51→57）+ 5×4 三角（r 74→70）
// 环在 flyout 里按 §6 压到 112（比例 112/148），tick 数按比例减到 72。

import { C, L, inkAlpha } from "./theme.js";

const r2 = (n) => Math.round(n * 100) / 100;
const clamp01 = (n) => Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0));

/* ---------------- 颜色：中性墨色 / 琥珀 / 红 ---------------- */

// 中性与琥珀/红走同一套「沿线渐亮」：中性 tick 45%→90%，琥珀红 62%→100%
function tickColor(progress, tone) {
  const t = clamp01(progress);
  if (tone === "warning") return withAlpha(C.amber, 0.62 + 0.38 * t);
  if (tone === "danger") return withAlpha(C.red, 0.62 + 0.38 * t);
  return inkAlpha(0.45 + 0.45 * t);
}

// 实线进度（轨道/内弧）：中性 45%→95%，琥珀红 62%→100%
function solidColor(tone) {
  if (tone === "warning") return withAlpha(C.amber, 1);
  if (tone === "danger") return withAlpha(C.red, 1);
  return inkAlpha(0.95);
}

// "#RRGGBB" + alpha(0..1) → "#RRGGBBAA"
function withAlpha(hex, alpha) {
  const value = Math.round(clamp01(alpha) * 255)
    .toString(16)
    .padStart(2, "0")
    .toUpperCase();
  return `${hex}${value}`;
}

/* ---------------- 弧线路径（Canvas 没有 A 命令，用 2° 折线逼近） ---------------- */

// 0 = 12 点，顺时针；返回弧带（内外半径）或单半径折线
export function arcPath(cx, cy, radius, fromRad, toRad) {
  const steps = Math.max(2, Math.ceil(Math.abs(toRad - fromRad) / (Math.PI / 90)));
  const path = [];
  for (let i = 0; i <= steps; i += 1) {
    const angle = fromRad + ((toRad - fromRad) * i) / steps;
    path.push([i === 0 ? "M" : "L", r2(cx + Math.sin(angle) * radius), r2(cy - Math.cos(angle) * radius)]);
  }
  return path;
}

const pointOn = (cx, cy, radius, angle) => [r2(cx + Math.sin(angle) * radius), r2(cy - Math.cos(angle) * radius)];

/* ---------------- 概览刻度条 ---------------- */

export const BAR = {
  width: L.quotaBarWidth,
  height: 16,
  ticks: 61,
  tickWidth: 1.5,
  tickHeight: 5,
  tickY: 5,
  trackY: 12,
  trackHeight: 2.5,
};

/**
 * @param {{used: number, atReset?: number, tone?: string}} gauge
 *   used 是「进度」百分比（按显示模式换算后传进来），atReset 是预计到重置时的进度
 */
export function barCommands({ used, atReset, tone }) {
  const commands = [];
  const lit = clamp01(used / 100);
  const step = (BAR.width - BAR.tickWidth) / (BAR.ticks - 1);
  for (let i = 0; i < BAR.ticks; i += 1) {
    const progress = i / (BAR.ticks - 1);
    commands.push({
      op: "rect",
      rect: { x: r2(i * step), y: BAR.tickY, width: BAR.tickWidth, height: BAR.tickHeight },
      color: progress <= lit ? tickColor(progress, tone) : inkAlpha(0.13),
    });
  }
  commands.push({
    op: "rect",
    rect: { x: 0, y: BAR.trackY, width: BAR.width, height: BAR.trackHeight },
    color: inkAlpha(0.11),
  });
  if (lit > 0) {
    commands.push({
      op: "rect",
      rect: { x: 0, y: BAR.trackY, width: r2(BAR.width * lit), height: BAR.trackHeight },
      color: solidColor(tone),
    });
  }
  if (Number.isFinite(atReset)) {
    const x = r2(Math.max(2.5, Math.min(BAR.width - 2.5, (BAR.width * clamp01(atReset / 100)) || 0)));
    commands.push({
      op: "path",
      path: [
        ["M", r2(x - 2.5), 0],
        ["L", r2(x + 2.5), 0],
        ["L", x, 4],
        ["Z"],
      ],
      width: 0,
      color: C.ink70,
    });
  }
  return commands;
}

/* ---------------- 单品格环 ---------------- */

const RING = L.quotaRingSize; // 112
const CENTER = RING / 2; // 56
const TICKS = 72;
const TICK_IN = 46;
const TICK_OUT = 50.5;
const TICK_WIDTH = 1.15;
const ARC_RADIUS = 42;
const ARC_WIDTH = 4.5;
const FORECAST_IN = 38.6; // 规格 r51→57 按 0.757 缩小
const FORECAST_OUT = 43.1;
const TRIANGLE_IN = 56;
const TRIANGLE_OUT = 53;

export const RING_BOX = { size: RING, center: CENTER, arcWidth: ARC_WIDTH };

export function ringCommands({ used, atReset, tone }) {
  const commands = [];
  const lit = clamp01(used / 100);

  // 外圈刻度：已用部分沿线渐亮，其余 ink 13%
  for (let i = 0; i < TICKS; i += 1) {
    const progress = i / TICKS;
    const angle = progress * Math.PI * 2;
    const [x1, y1] = pointOn(CENTER, CENTER, TICK_IN, angle);
    const [x2, y2] = pointOn(CENTER, CENTER, TICK_OUT, angle);
    commands.push({
      op: "line",
      x: x1,
      y: y1,
      x2,
      y2,
      width: TICK_WIDTH,
      color: progress <= lit ? tickColor(progress, tone) : inkAlpha(0.13),
    });
  }

  // 内圈空轨 + 已用实弧
  commands.push({ op: "path", path: arcPath(CENTER, CENTER, ARC_RADIUS, -0.0001, Math.PI * 2 - 0.0001), width: ARC_WIDTH, color: inkAlpha(0.09) });
  if (lit > 0) {
    commands.push({
      op: "path",
      path: arcPath(CENTER, CENTER, ARC_RADIUS, -0.0001, Math.PI * 2 * lit),
      width: ARC_WIDTH,
      color: solidColor(tone),
    });
  }

  // 预计位：环上的 1.5×6 径向刻 + 外侧 5×4 三角（都指向圆心）
  if (Number.isFinite(atReset)) {
    const angle = clamp01(atReset / 100) * Math.PI * 2;
    const [ix1, iy1] = pointOn(CENTER, CENTER, FORECAST_IN, angle);
    const [ix2, iy2] = pointOn(CENTER, CENTER, FORECAST_OUT, angle);
    commands.push({ op: "line", x: ix1, y: iy1, x2: ix2, y2: iy2, width: TICK_WIDTH, color: C.ink70 });

    const [t1x, t1y] = pointOn(CENTER, CENTER, TRIANGLE_IN, angle);
    const left = angle - 0.055;
    const right = angle + 0.055;
    const [l1x, l1y] = pointOn(CENTER, CENTER, TRIANGLE_OUT, left);
    const [l2x, l2y] = pointOn(CENTER, CENTER, TRIANGLE_OUT, right);
    commands.push({
      op: "path",
      path: [
        ["M", l1x, l1y],
        ["L", l2x, l2y],
        ["L", t1x, t1y],
        ["Z"],
      ],
      width: 0,
      color: C.ink70,
    });
  }
  return commands;
}

/* ---------------- 30pt 圆按钮 ---------------- */

const BUTTON = L.quotaButton; // 30
const ARC_R = 13.25; // 井 r15 − 弧线宽 2 / 2 内缩

export function buttonCommands({ arc, selected }) {
  const commands = [
    { op: "path", path: arcPath(BUTTON / 2, BUTTON / 2, ARC_R, -0.0001, Math.PI * 2 - 0.0001), width: 2, color: inkAlpha(0.13) },
  ];
  const lit = clamp01((arc || 0) / 100);
  if (lit > 0) {
    commands.push({
      op: "path",
      path: arcPath(BUTTON / 2, BUTTON / 2, ARC_R, -0.0001, Math.PI * 2 * lit),
      width: 2,
      // 选中态 ink 0.58→1.0，未选中压暗（规格 §1）
      color: inkAlpha(selected ? 0.58 + 0.42 * lit : 0.3 + 0.24 * lit),
    });
  }
  return commands;
}
