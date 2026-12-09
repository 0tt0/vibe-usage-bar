// 趋势曲线的纯函数部分：数据 → 像素、Fritsch–Carlson 单调三次（pchip）→ Bézier、Canvas 指令。
// 不碰节点、不读 state，组件在 chart.js。

import { C, L, inkAlpha } from "./theme.js";

export const PLOT = {
  axisHeight: 18,
  axisGap: 2,
  // 曲线与四格数字条同宽：464（上游 RecentUsageStrip.width = 面板内文字宽）
  width: L.cardContentWidth,
  height: L.stripCurveHeight, // 128（RecentUsageStripLayout.stripCurveHeight）
  peakY: 18.5, // labelBottom 14 + markerRadius 4 + 0.5
  zeroY: 126.5, // height − 1.5
  endDotRadius: 3,
  bleed: 3, // 画布四周留白，避免末端圆点被裁
};

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const r2 = (n) => Math.round(n * 100) / 100;

// series[].x 是 0…1 的槽位中心比例，y 是原始值；峰值映射到 peakY，零映射到 zeroY。
export function project(series, peakY) {
  const list = Array.isArray(series)
    ? series.filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y))
    : [];
  if (!list.length) return { points: [], topY: PLOT.peakY };

  let vmax = 0;
  for (const p of list) vmax = Math.max(vmax, p.y);
  const topY = clamp(Number.isFinite(peakY) ? peakY : PLOT.peakY, PLOT.peakY, PLOT.zeroY);
  const scale = vmax > 0 ? (PLOT.zeroY - topY) / vmax : 0;

  const points = [];
  for (const p of list) {
    const x = r2(clamp(p.x, 0, 1) * PLOT.width);
    if (points.length && x <= points[points.length - 1].x) continue; // x 必须严格递增
    points.push({ x, y: r2(PLOT.zeroY - Math.max(0, p.y) * scale) });
  }
  return { points, topY };
}

/* ---------------- 单调三次插值（与源码 pchip 一致，永不过冲） ---------------- */

function tangents(points) {
  const n = points.length;
  const hStep = [];
  const delta = [];
  for (let i = 0; i < n - 1; i += 1) {
    const hx = points[i + 1].x - points[i].x;
    hStep[i] = hx;
    delta[i] = hx === 0 ? 0 : (points[i + 1].y - points[i].y) / hx;
  }
  const m = new Array(n).fill(0);
  if (n === 1) return m;
  m[0] = delta[0];
  m[n - 1] = delta[n - 2];
  for (let i = 1; i < n - 1; i += 1) {
    if (delta[i - 1] * delta[i] <= 0) m[i] = 0;
    else {
      const w1 = 2 * hStep[i] + hStep[i - 1];
      const w2 = hStep[i] + 2 * hStep[i - 1];
      m[i] = (w1 + w2) / (w1 / delta[i - 1] + w2 / delta[i]);
    }
  }
  // 限幅，保证单调（不越过峰值、不低于零）
  for (let i = 0; i < n - 1; i += 1) {
    if (delta[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i] / delta[i];
    const b = m[i + 1] / delta[i];
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * delta[i];
      m[i + 1] = t * b * delta[i];
    }
  }
  return m;
}

// 只含曲线的 path（M + 若干 C）。
function strokePath(points) {
  if (!points.length) return [];
  const path = [["M", points[0].x, points[0].y]];
  if (points.length === 1) return path;
  const m = tangents(points);
  for (let i = 0; i < points.length - 1; i += 1) {
    const hx = points[i + 1].x - points[i].x;
    path.push([
      "C",
      r2(points[i].x + hx / 3),
      r2(points[i].y + (m[i] * hx) / 3),
      r2(points[i + 1].x - hx / 3),
      r2(points[i + 1].y - (m[i + 1] * hx) / 3),
      r2(points[i + 1].x),
      r2(points[i + 1].y),
    ]);
  }
  return path;
}

// 曲线 → 首尾垂到底边闭合的填充 path。
function fillPath(points) {
  if (!points.length) return [];
  const line = strokePath(points);
  const first = points[0];
  const last = points[points.length - 1];
  return [...line, ["L", last.x, PLOT.height], ["L", first.x, PLOT.height], ["Z"]];
}

/* ---------------- Canvas 指令 ---------------- */

// ink 28%（曲线最高点）→ 2%（底边）的垂直渐变，用 4pt 分带 clip 还原。
export function curveCommands(points, topY) {
  if (!points.length) return [];
  const commands = [];
  const fill = fillPath(points);
  const top = Math.floor(clamp(topY, PLOT.peakY, PLOT.height));
  const span = Math.max(1, PLOT.height - top);
  for (let y = top; y < PLOT.height; y += 4) {
    const band = Math.min(4, PLOT.height - y);
    const t = (y + band / 2 - top) / span;
    commands.push({
      op: "clip",
      rect: { x: 0, y, width: PLOT.width, height: band },
      commands: [{ op: "path", path: fill, width: 0, color: inkAlpha(0.28 + (0.02 - 0.28) * t) }],
    });
  }
  commands.push({ op: "path", path: strokePath(points), width: 1.5, color: C.ink92 });
  const end = points[points.length - 1];
  commands.push({ op: "circle", x: end.x, y: end.y, radius: PLOT.endDotRadius, color: C.ink });
  return [{ op: "transform", translate: [PLOT.bleed, PLOT.bleed], commands }];
}
