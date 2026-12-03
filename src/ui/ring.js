// 分布卡中心的环：内 30 → 外 43 的实心分段环（13pt 带宽，比刻度环更像饼图），Canvas 自绘。
// 段按份额占弧长、从正上方顺时针；只有一个份额时闭合成整环（不留缝）。
// 弧带用折线按 2° 步长逼近 —— Canvas 没有 A 命令。

import { C, L, TX, h } from "./theme.js";
import { fmtCenter, unitLabel } from "./rows.js";

const RING = L.ringSize;
const CENTER = RING / 2;
const R_IN = 30;
const R_OUT = 43;
const RING_GAP_RAD = 0.035; // 段间缝隙（弧度）

const r2 = (n) => Math.round(n * 100) / 100;

// 弧带路径：外弧 → 内弧反向 → 闭合。
function arcPath(from, to, rIn, rOut) {
  const steps = Math.max(2, Math.ceil((to - from) / (Math.PI / 90)));
  const path = [];
  for (let i = 0; i <= steps; i += 1) {
    const a = from + ((to - from) * i) / steps;
    path.push([i === 0 ? "M" : "L", r2(CENTER + Math.sin(a) * rOut), r2(CENTER - Math.cos(a) * rOut)]);
  }
  for (let i = steps; i >= 0; i -= 1) {
    const a = from + ((to - from) * i) / steps;
    path.push(["L", r2(CENTER + Math.sin(a) * rIn), r2(CENTER - Math.cos(a) * rIn)]);
  }
  path.push(["Z"]);
  return path;
}

function ringCommands(segments) {
  const list = segments.filter((seg) => Number(seg.share) > 0);
  if (!list.length) {
    return [{ op: "path", path: arcPath(0, Math.PI * 2, R_IN, R_OUT), width: 0, color: C.ringOff }];
  }
  const total = list.reduce((sum, seg) => sum + Number(seg.share), 0) || 1;
  const single = list.length === 1;
  const commands = [];
  let angle = 0;
  for (const seg of list) {
    const sweep = (Number(seg.share) / total) * Math.PI * 2;
    const from = single ? angle : angle + RING_GAP_RAD / 2;
    const to = single ? angle + sweep : angle + sweep - RING_GAP_RAD / 2;
    if (to > from) {
      commands.push({ op: "path", path: arcPath(from, to, R_IN, R_OUT), width: 0, color: seg.color });
    }
    angle += sweep;
  }
  return commands;
}

// 环心：数值 13pt mono + 单位 11pt（费用单位用比例字体）。
function centerNode(phase, total, metric) {
  if (phase === "loading") {
    return h("Box", { width: 44, height: 10, radius: 3, tw: `bg-[${C.placeholder}]` });
  }
  if (phase === "unavailable") return TX({ t: "—", size: 13, mono: true, weight: "medium", color: C.secondary });
  if (phase === "empty") return TX({ t: fmtCenter(0, metric), size: 13, mono: true, weight: "medium", color: C.empty });
  return TX({ t: fmtCenter(total, metric), size: 13, mono: true, weight: "medium", color: C.text });
}

// 环 + 环心文字：空 / 加载 / 读失败都只画未点亮的整环。
export function ringBlock(dim, phase, rows, total, metric) {
  const segments = phase === "figures" ? rows.map((row) => ({ share: row.share, color: row.color })) : [];
  return h("Box", { width: RING, height: RING, tw: `relative self-center mt-[${L.ringTop}px]` }, [
    {
      type: "Canvas",
      key: `ring-${dim.id}`,
      props: { width: RING, height: RING, commands: ringCommands(segments) },
    },
    h("Column", { tw: "absolute inset-0 items-center justify-center", gap: 0 }, [
      centerNode(phase, total, metric),
      TX({
        t: unitLabel(metric),
        size: 11,
        mono: metric !== "cost",
        color: C.secondary,
        tw: "leading-none pt-[2px]",
      }),
    ]),
  ]);
}
