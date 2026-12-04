// 订阅配额的 Canvas 几何：概览刻度条 / 30pt 圆按钮的进度弧。
// 纯函数（数据 → Canvas 指令），不碰节点、不读 state；组件在 quota-card.js / quota-row.js。
//
// 规格来自 ModernQuotaGauges.swift（见 docs 里的设计盘点）：
//   概览条 61 个 1.5×5 tick（step=(242−1.5)/60，y 5）+ 下方 2.5pt 轨道 y 12
//   + 预计标记：5×4 三角（y0→4）+ 1.5×5 刻线（y11→16），都在 text 70%
// 单品态的环已改用宿主的原生 Chart(pie)，不再用 Canvas 自绘刻度环。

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

// 0 = 12 点，顺时针；单半径折线（Canvas 没有 A 命令，用 2° 折线逼近）
export function arcPath(cx, cy, radius, fromRad, toRad) {
  const steps = Math.max(2, Math.ceil(Math.abs(toRad - fromRad) / (Math.PI / 90)));
  const path = [];
  for (let i = 0; i <= steps; i += 1) {
    const angle = fromRad + ((toRad - fromRad) * i) / steps;
    path.push([i === 0 ? "M" : "L", r2(cx + Math.sin(angle) * radius), r2(cy - Math.cos(angle) * radius)]);
  }
  return path;
}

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
    // 刻线：1.5×5，跨过下方的轨道（规格 y11→16）
    commands.push({
      op: "rect",
      rect: { x: r2(x - 0.75), y: 11, width: 1.5, height: 5 },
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
