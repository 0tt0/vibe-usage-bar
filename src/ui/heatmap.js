// 活跃热力图：13 周 × 7 天 = 91 格，放详情区末尾，全宽 496（与四张分布卡同列）。
// 几何（与卡片同一套 token）：
//   卡片 496 = 16 内距 + 464 内容 + 16 内距
//   格子 28×10、间距 5 → 13 列 = 424（居中于 464），7 行 = 7×10 + 6×5 = 100
//   卡片总高 = 16 + 20(标题行) + 8 + 100 + 16 = 160
// 91 个 rect 用原生节点太碎，整块交给一个 Canvas 画完。

import { t } from "../i18n.js";
import { C, Card, CardTitle, L, TX, h, textAlpha } from "./theme.js";

/* ---------------- 尺寸 ---------------- */

const CONTENT_W = L.cardContentWidth; // 464
const COLS = 13; // 周
const ROWS = 7; // 周一 → 周日
const SLOTS = COLS * ROWS; // 91
const CELL_W = 28;
const CELL_H = 10;
const CELL_GAP = 5;
const CELL_RADIUS = 2;
const GRID_H = ROWS * CELL_H + (ROWS - 1) * CELL_GAP; // 100
const GRID_W = COLS * CELL_W + (COLS - 1) * CELL_GAP; // 424
const GRID_X = Math.round((CONTENT_W - GRID_W) / 2); // 20，居中
const TITLE_GAP = L.cardSpacing;

// 详情区新增高度（panel.js 用来算 preferredHeight）
export const HEATMAP_HEIGHT = L.cardPadding * 2 + L.titleRowHeight + TITLE_GAP + GRID_H; // 160

/* ---------------- 颜色（5 档：0 = 无用量，1–4 = 文本色 16/28/42/58%） ---------------- */

// 每次绘制都按当前主题的 text 现算：模块级缓存会在切主题后停在旧色。
const levels = () => [textAlpha(0.12), textAlpha(0.16), textAlpha(0.28), textAlpha(0.42), textAlpha(0.58)];

/* ---------------- 数据 → 网格 ---------------- */

// getDay()：周日 = 0；这里转成周一 = 0 的行号。
function weekday(date) {
  const d = new Date(`${date}T00:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  return (d.getDay() + 6) % 7;
}

const levelOf = (value) => Math.max(0, Math.min(4, Math.round(Number(value) || 0)));

// 数据按日期升序。行列必须对齐真实星期（p mod 7 = 星期行），
// 且最后一天（今天）要落在第 13 列、它自己的星期行上，所以从尾部反推偏移；
// 偏移为负时丢掉最旧的几天（它们落在网格外）。
function place(days) {
  if (!days.length) return [];
  const lastWeekday = weekday(days[days.length - 1].date);
  const offset = (COLS - 1) * ROWS + (lastWeekday === null ? 0 : lastWeekday) - (days.length - 1);

  const cells = [];
  days.forEach((day, i) => {
    const p = i + offset;
    if (p < 0 || p > SLOTS - 1) return; // 被挤掉的旧数据
    const row = p % ROWS;
    cells.push({ col: (p - row) / ROWS, row, level: levelOf(day.level) });
  });
  return cells;
}

// 空数据：整块画 level 0，保持卡片高度与版式不变。
function blankCells() {
  const cells = [];
  for (let col = 0; col < COLS; col += 1) {
    for (let row = 0; row < ROWS; row += 1) cells.push({ col, row, level: 0 });
  }
  return cells;
}

function commands(cells) {
  const shades = levels();
  return cells.map((cell) => ({
    op: "rect",
    rect: {
      x: GRID_X + cell.col * (CELL_W + CELL_GAP),
      y: cell.row * (CELL_H + CELL_GAP),
      width: CELL_W,
      height: CELL_H,
    },
    radius: CELL_RADIUS,
    color: shades[cell.level],
  }));
}

/* ---------------- 组件 ---------------- */

export function Heatmap(v) {
  const days = Array.isArray(v.heatmap) ? v.heatmap.filter((day) => day && day.date) : [];
  const cells = place(days);
  const noData = t("common.noData");
  const empty = cells.length === 0;
  const subtitle = t("heat.subtitle");

  return Card({
    tw: `w-[${L.cardWidth}px] h-[${HEATMAP_HEIGHT}px] shrink-0`,
    children: h("Column", { gap: TITLE_GAP }, [
      CardTitle({
        title: t("heat.title"),
        children: TX({ t: subtitle, size: 11, color: C.secondary }),
      }),
      h("Box", { width: CONTENT_W, height: GRID_H, tw: "relative" }, [
        {
          type: "Canvas",
          key: "heatmap",
          props: {
            width: CONTENT_W,
            height: GRID_H,
            commands: commands(empty ? blankCells() : cells),
          },
        },
        empty
          ? TX({ t: noData, size: 11, color: C.secondary, tw: "absolute right-0 bottom-0 h-[18px] leading-[18px]" })
          : null,
      ]),
    ]),
  });
}
