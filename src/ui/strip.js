// 「近期消耗」卡的四格数字条（464 × 54）：预估费用 / 总 Token / 缓存 Token / 活跃时长。
// 上游对照 VibeUsage/Views/Modern/RecentUsageStrip.swift：
//   条 54 = 名称 14 + 数值 32 + 下沿 8，整条比 body 顶端向上伸 2.5（L.stripTop）；
//   四格按 116 步进（前 3 格 100 = 116 − 间隙 16，最后一格占满到 464）；
//   四个数字共用一个字号：30 pt 放得下就 30 pt，任一格放不下就四格一起降，最小 20 pt；
//   选中格底部 1.5 pt ink 92% 亮线盖在整条的 1 pt hairline 上。
// 宿主差异：Row 不支持 items-baseline（AGENTS.md 差异 #12），符号 / 单位用
// alignItems:end + marginBottom 抬到与数字同一条基线，见 baselineLift()。

import { figureParts } from "../format.js";
import { t } from "../i18n.js";
import { selectFigure } from "../store.js";
import { C, Card, L, TX, figureWeight, h, textAlpha } from "./theme.js";
import { peakLabelFrame } from "./chart.js";

const METRICS = ["cost", "tokens", "cached", "active"];
const GAP = 16;
const STRIP_WIDTH = L.cardContentWidth; // 464
const STRIP_HEIGHT = L.stripNameHeight + L.stripValueHeight + L.stripBottom; // 54
const FULL_SIZE = 30;
const MIN_SIZE = 20;
const SYMBOL_GAP = 2.5; // 符号与数字之间的缝
const TRACKING = 0.06; // 上游 figureTracking 的绝对值（−0.06 em）
const POINT_TIGHTENING = 0.1; // 小数点两侧各收 0.1 em
const HOVER_TOP = STRIP_HEIGHT + 4; // 浮层挂在条下缘 4 pt
const HOVER_HEIGHT = 16 + 6 + 7; // 行高 16 + 上 6 + 下 7（与 HoverBlock 的 px/pt/pb 一致；改一处要改两处）

// 上游 hairline = text 10%（docs/upstream-sync.md 2.2）；theme.js 本轮冻结、色板里没有这个键，
// 用 textAlpha 现算，不新增 token。
const hairline = () => textAlpha(0.1);

const round2 = (n) => Math.round(n * 100) / 100;
const px = (n) => `${round2(n)}px`;
const columnX = (metric) => METRICS.indexOf(metric) * L.stripColumnStep;
const cellWidth = (metric) => (metric === "active" ? L.stripColumnStep : L.stripColumnWidth);

/* ---------------- 字号与宽度（上游 RecentUsageStripNumber） ---------------- */

// 单位字号是数字的六成，最小 11 pt
const unitSize = (size) => Math.max(11, Math.round(size * 0.6));

// 一段等宽字：字距收紧不作用在一段的最后一个字后面，所以每段补回 0.06 em
const run = (count, size) => count * (0.6 - TRACKING) * size + TRACKING * size;

// 一个数字按 size 写出来占多宽（上游 RecentUsageStripNumber.width）。
// 整数 / 小数 0.6 em 一字；符号是六成字号 + 2.5 pt 缝；单位按字符宽度（ASCII 0.6 em、汉字 1 em）
// + 左距 2k，后面紧跟整数时再 + 7k（k = size / 44）。
export function measure(parts, size) {
  const k = size / 44;
  const unit = unitSize(size);
  let width = 0;
  parts.forEach((part, index) => {
    if (part.role === "symbol") width += part.text.length * 0.6 * unit + SYMBOL_GAP;
    else if (part.role === "integer") width += run(part.text.length, size);
    else if (part.role === "fraction") width += (0.6 - 2 * POINT_TIGHTENING) * size + run(part.text.length, size);
    else if (part.role === "unit") {
      width += [...part.text].reduce((sum, ch) => sum + (ch.codePointAt(0) < 128 ? 0.6 : 1) * unit, 0) + 2 * k;
      const next = parts[index + 1];
      if (next && next.role === "integer") width += 7 * k;
    }
  });
  return width;
}

// 四格共用一个字号：30 pt 放得下就 30，否则按比例取整降，最小 20；按比例算出的字号还放不下就再减 1。
export function stripSize(figures) {
  const list = METRICS.map((metric) => figureParts(figures[metric] ? figures[metric].text : "—"));
  const widest = (size) => Math.max(...list.map((parts) => measure(parts, size)));
  if (widest(FULL_SIZE) <= L.stripColumnWidth) return FULL_SIZE;
  let size = Math.max(MIN_SIZE, Math.floor((FULL_SIZE * L.stripColumnWidth) / widest(FULL_SIZE)));
  while (size > MIN_SIZE && widest(size) > L.stripColumnWidth) size -= 1;
  return size;
}

// 基线补偿：底对齐后小字号那段的 baseline 会比数字低，差值是两种字号 descent 的差，
// 按 0.2 em 抬（0.24 试算后在 2x 截图里量到单位比数字高 1.5 px，改成 0.2 后 30/18 那对抬 2.4 pt，
// 单位与数字的底线齐平）。
const baselineLift = (size) => round2(0.2 * (size - unitSize(size)));

/* ---------------- 单格 ---------------- */

const nameText = (name) => ({
  type: "Text",
  props: { text: name, fontSize: 11, tw: "whitespace-nowrap" },
});

// 单位（含符号）比数字高一档：深色 light → normal，亮色 normal → medium。
// theme.js 没有专门的 unit face，映射写在这里，不动色板。
const unitWeight = () => (figureWeight() === "normal" ? "medium" : "normal");

function partNode(part, index, parts, size, tone) {
  const unit = unitSize(size);
  const k = size / 44;
  const isDigit = part.role === "integer" || part.role === "fraction";
  const weight = isDigit ? figureWeight() : unitWeight();
  const color = tone.dash
    ? C.tertiary
    : tone.muted
      ? C.empty
      : part.role === "symbol"
        ? C.tertiary
        : part.role === "unit"
          ? C.secondary
          : C.text;
  const key = `${part.role}-${index}`;

  if (part.role === "symbol") {
    return TX({
      key,
      t: part.text,
      size: unit,
      mono: true,
      weight,
      color,
      tw: `mr-[${px(SYMBOL_GAP)}] mb-[${px(baselineLift(size))}]`,
    });
  }
  if (part.role === "fraction") {
    // 小数点两侧各收 0.1 em：宿主没有负 padding，用负外边距把「.」和数字各拉近一点
    const point = -POINT_TIGHTENING * size;
    return [
      TX({ key: `${key}-point`, t: ".", size, mono: true, weight, color, tw: `ml-[${px(point)}] mr-[${px(point)}]` }),
      TX({ key, t: part.text, size, mono: true, weight, color, tracking: round2(-TRACKING * size) }),
    ];
  }
  if (part.role === "unit") {
    const next = parts[index + 1];
    const right = next && next.role === "integer" ? 7 * k : 0;
    return TX({
      key,
      t: part.text,
      size: unit,
      mono: true,
      weight,
      color,
      tw: `ml-[${px(2 * k)}] mr-[${px(right)}] mb-[${px(baselineLift(size))}]`,
    });
  }
  return TX({ key, t: part.text, size, mono: true, weight, color, tracking: round2(-TRACKING * size) });
}

/* ---------------- 浮层 ---------------- */

// 浮层文案：选中格给精确值（条上是一位小数）+ 一行说明。
// 费用格额外给环比（沿用「环比 +12%」那套键），因为它没有别的说明可用。
// 缓存没有精确值可用（view() 只给一位小数的 figures.cached.text），所以主行照抄条上值、
// 副行说明口径，不假装成精确值。
function hoverLines(v, metric) {
  const compare = v.compare;
  if (metric === "cost") {
    return {
      primary: v.cost.text,
      secondary: compare && compare.text ? `${t("环比")} ${compare.text}` : t("figure.cost"),
    };
  }
  if (metric === "tokens") return { primary: v.tokens.text, secondary: t("figure.tokens") };
  if (metric === "cached") return { primary: v.figures.cached.text, secondary: t("figure.cachedHint") };
  return { primary: v.active.text, secondary: t("figure.active") };
}

// 字步估算：宿主没有测量回调，mono 11pt 一个字 0.6 em，比例字体里汉字 1 em、拉丁 0.6 em。
const advance = (text, size = 11) =>
  [...String(text == null ? "" : text)].reduce((sum, ch) => sum + (ch.codePointAt(0) < 128 ? 0.6 : 1) * size, 0);

// 浮层宽度 = 左右 padding 各 10 + 主值（mono 12）+ （间距 8 + 副行 11）。
// 宁可算宽一点：副行用 truncate 收尾，算窄了文字就会被截。
const hoverWidth = (primary, secondary) =>
  10 + advance(primary, 12) + (secondary ? 8 + advance(secondary, 11) : 0) + 10;

const intersects = (a, b) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

// 浮层位置（上游 RecentUsageStripHover.frame）：贴在本格左侧、条下缘 4 pt；
// 右边放不下就右对齐到 464 − 12；与峰值标注（含 4 pt 余量）相交时下移到标注下方；
// 浮层比标注宽、能整块盖住标注时改为水平夹在标注的 x 区间里。
// peak 是 chart 侧算好的标注矩形，这里已换算到条的坐标系（条高 54 + 条与曲线的间距 10）。
function hoverFrame(metric, width, peak) {
  const preferred = Math.max(0, columnX(metric) - (metric === "active" ? 44 : 2));
  let x = preferred + width >= STRIP_WIDTH - 12 ? STRIP_WIDTH - width : preferred;
  x = Math.max(0, x);
  let y = HOVER_TOP;
  if (!peak) return { x, y };

  const padded = { x: peak.x - 4, y: peak.y - 4, width: peak.width + 8, height: peak.height + 8 };
  if (!intersects({ x, y, width, height: HOVER_HEIGHT }, padded)) return { x, y };
  const leftEdge = Math.max(0, padded.x);
  const rightEdge = Math.min(STRIP_WIDTH, padded.x + padded.width);
  if (width >= rightEdge - leftEdge && y <= padded.y && y + HOVER_HEIGHT >= padded.y + padded.height) {
    x = Math.min(leftEdge, Math.max(x, rightEdge - width));
  } else {
    y = padded.y + padded.height;
  }
  return { x, y };
}

// 悬停浮层：比正文小一号的读数块（圆角 8、内边距 10/6/7，主值 mono 12）。
// 亮色底板见 theme.js 的 floating variant（近白 + text 12% 描边 + 柔投影）。
function HoverBlock({ left, top, width, primary, secondary }) {
  return Card({
    variant: "floating",
    radius: 8,
    pad: 0,
    tw: `absolute left-[${px(left)}] top-[${px(top)}] w-[${px(width)}] px-[10px] pt-[6px] pb-[7px] pointer-events-none`,
    children: h("Row", { height: 16, gap: 8, alignItems: "center" }, [
      primary ? TX({ t: primary, size: 12, mono: true, weight: "medium", color: C.text }) : null,
      secondary ? TX({ t: secondary, size: 11, color: C.secondary, singleLine: true, tw: `max-w-[${px(Math.max(80, width - 20))}] truncate` }) : null,
    ]),
  });
}

/* ---------------- 整条 ---------------- */

function Cell(v, metric, size) {
  const entry = v.figures[metric] || { text: "—", muted: false };
  const faded = !!v.faded;
  const selected = v.figure === metric;
  const width = cellWidth(metric);
  const parts = figureParts(entry.text);
  // 没读到的「—」一律退到 tertiary，不和读到的数字抢
  const tone = { muted: !!entry.muted, dash: !/[0-9]/.test(entry.text) };

  const cells = h("Column", { height: STRIP_HEIGHT, gap: 0 }, [
    // 名称颜色靠父节点的 textColor 继承：宿主没有 group-hover，只有让整格的 hover 落在
    // 父节点上、再让没有显式颜色的 Text 继承，才能做到「指针在数值区时名称也亮到 72%」。
    nameText(t(`figure.${metric}`)),
    h("Row", { height: L.stripValueHeight, gap: 0, alignItems: "end" }, parts.map((part, i) => partNode(part, i, parts, size, tone))),
  ]);

  // 整格的 hover / 点击都挂在格根节点上：指针落在命中层或数值区时根节点同样是 :hover /
  // 点击的祖先，名称与选中状态都跟着走。faded（切周期中）时两者都不挂。
  const root = {
    key: `strip-${metric}`,
    width,
    height: STRIP_HEIGHT,
    tw: "relative",
    textColor: selected ? textAlpha(0.72) : textAlpha(0.45),
  };
  if (!faded) {
    root.hover = { textColor: textAlpha(0.72) };
    root.onClick = () => selectFigure(metric);
  }

  // 浮层只给「选中指标」与费用格：前者是精确值入口，后者额外给环比
  const hoverable = !faded && v.hasData && (selected || metric === "cost");
  if (!hoverable) return h("Box", root, [cells]);

  const lines = hoverLines(v, metric);
  const blockWidth = hoverWidth(lines.primary, lines.secondary);
  const label = peakLabelFrame(v.peak);
  const peak = label ? { ...label, y: label.y + STRIP_HEIGHT + L.stripGap } : null;
  const frame = hoverFrame(metric, blockWidth, peak);

  return h(
    "Box",
    root,
    [
      cells,
      // 命中层：整格透明、hover 时才显形；浮层是它的子节点，所以指针落到浮层上时
      // 命中链仍在层内，不会闪。faded 时整层不渲染（不可点、也不弹浮层）。
      h(
        "Box",
        {
          key: `strip-hit-${metric}`,
          tw: `absolute left-0 top-0 w-[${width}px] h-[${STRIP_HEIGHT}px] z-[1] opacity-0 hover:opacity-100`,
          onClick: () => selectFigure(metric),
        },
        [
          HoverBlock({
            left: frame.x - columnX(metric),
            top: frame.y,
            width: blockWidth,
            primary: lines.primary,
            secondary: lines.secondary,
          }),
        ],
      ),
    ],
  );
}

export function Strip(v) {
  const size = stripSize(v.figures);
  const cells = METRICS.map((metric) => Cell(v, metric, size));
  return h(
    "Box",
    {
      width: STRIP_WIDTH,
      height: STRIP_HEIGHT,
      tw: `relative z-[2] mt-[${px(L.stripTop)}] ${v.faded ? "opacity-[0.38]" : ""}`.trim(),
    },
    [
      h("Row", { height: STRIP_HEIGHT, gap: GAP, alignItems: "start" }, cells),
      // 整条底部 1 pt hairline；选中格再加 1.5 pt ink 92%，盖在它上面
      h("Box", { height: 1, tw: `absolute left-0 right-0 bottom-0 bg-[${hairline()}]` }),
      v.figure && !v.faded
        ? h("Box", {
            height: 1.5,
            tw: `absolute bottom-0 bg-[${C.ink92}]`,
            left: columnX(v.figure),
            width: cellWidth(v.figure),
          })
        : null,
    ].filter(Boolean),
  );
}
