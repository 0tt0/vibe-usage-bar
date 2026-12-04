// 色板 / 布局常量 / 原子组件。只依赖 htm，不 import store。
// 所有数值来自 ModernTheme.swift 与 docs/spec-panel.md 的规格表，改这里等于改全局。

import htm from "https://esm.sh/htm@3.1.1";

/* ---------------- htm 绑定 ---------------- */

const flatten = (list, out = []) => {
  for (const c of list) {
    if (Array.isArray(c)) flatten(c, out);
    else if (c === null || c === undefined || c === false || c === true || c === "") continue;
    else out.push(c);
  }
  return out;
};

// htm 的 h：函数组件直接调用，原生组件返回 { type, props, children }。
export const h = (type, props, ...children) => {
  const p = { ...(props || {}) };
  const kids = flatten(children);
  if (kids.length) p.children = kids;
  if (typeof type === "function") return type(p);
  const node = { type, props: p };
  if (p.children) {
    node.children = p.children;
    delete p.children;
  }
  return node;
};

// 内部 htm 绑定：组件统一用 h()，模板写法留给需要内联嵌套的场景，故不对外导出。
const html = htm.bind(h);

const cls = (...parts) => parts.filter(Boolean).join(" ");

/* ---------------- 颜色 ---------------- */

const TXT = "E7EBEE";
const INK = "EDE9E1";

// 8 位 hex：面板里所有颜色都带透明度，避免依赖 color/opacity 修饰符。
const alpha = (hex, pct) => `#${hex}${Math.round((pct / 100) * 255).toString(16).padStart(2, "0").toUpperCase()}`;

export const C = {
  panel: "#131619",
  cardTop: "#1E2227",
  cardBottom: "#181B1F",
  blockTop: "#2A2E34", // 浮层底板渐变上端
  blockBottom: "#22262B", // 浮层底板渐变下端
  stroke: "#00000073", // 浮层外描边（黑 45%）

  text: `#${TXT}`,
  strong: alpha(TXT, 86), // 同步出错 / 菜单未选中项
  secondary: alpha(TXT, 62), // 次要文字 / 未选中 chip
  tertiary: alpha(TXT, 50), // 单位、$ 符号
  empty: alpha(TXT, 30), // 空态大数字
  chip: alpha(TXT, 10), // chip 选中填充
  chipDivider: alpha(TXT, 16), // chip 与筛选图标之间的竖线
  placeholder: alpha(TXT, 7), // 加载灰块
  dash: alpha(TXT, 12), // 峰值虚线
  tick: alpha(TXT, 20), // 曲线上小刻度
  baseline: alpha(TXT, 8), // 加载态基线
  white: alpha("FFFFFF", 7), // 卡片顶边高光（规格 0.4）
  whiteFloating: alpha("FFFFFF", 8), // 浮层顶边高光（规格 4.10）

  ink: `#${INK}`, // 曲线墨色
  ink92: alpha(INK, 92), // 描边
  ink14: alpha(INK, 14), // 零线
  ink70: alpha(INK, 70), // 配额卡的「预计」刻度（设计规格：text 70%）

  // 订阅配额卡专用（设计规格 §4 的 token，本仓 C.* 里原本没有）：
  // 琥珀 = 超前（brisk），红 = 快用完/错误，与 C.red 同色；井/面是圆按钮的底色。
  amber: "#E7B369",
  quotaWell: "#121518", // 圆按钮井底 r15
  quotaFaceTopOn: "#7C858E", // 选中态面渐变上端
  quotaFaceBottomOn: "#4F565E",
  quotaFaceTopOff: "#272B30", // 未选中面渐变（hover 用 #31363C→#25292D 未实现）
  quotaFaceBottomOff: "#1C1F23",
  quotaDot: "#1D2025", // 「注意点」白点的底
  quotaDotOn: "#D8D5CF", // 「注意点」白点（新版是白点，不是琥珀）

  red: "#E8796C", // 同步出错

  // 分布卡排名色：按位置给（第 4 名起用 26% 灰），只用于色块与环刻度，绝不用于文字。
  rank: ["#608ECA", "#4EB397", "#9C5B88", alpha(TXT, 26)],
  ringOff: alpha(INK, 13), // 环的未点亮段

  menuLine: alpha(TXT, 8), // 菜单行 hover / 分隔线
  well: "#0D1013", // 选中灯的井底
};

export const inkAlpha = (a) => alpha(INK, Math.max(0, Math.min(1, a)) * 100);

/* ---------------- 布局常量 ---------------- */

export const L = {
  panelWidth: 520,
  cardInset: 12,
  cardPadding: 16,
  cardRadius: 10,
  cardSpacing: 8, // 标题行 → body；卡片之间
  leadingColumnWidth: 160,
  cardBodyHeight: 148,
  headerGap: 4, // 无「概览」行时标题下的 4pt 空白
  titleRowHeight: 20,

  // 分布卡（展开详情）：内容区 192 = 顶 4 + 环 88 + 12 + 4 行 × 22
  distBodyHeight: 192,
  distRowHeight: 22,
  ringSize: 88,
  ringTop: 4, // 环距内容顶
  ringToRows: 12, // 环 → 列表

  // 概览行（新版面板 ModernPanelChrome.swift:75-140）+ 订阅配额卡
  overviewHeight: 34, // 行高（灯 + 30pt 圆按钮 + 齿轮）
  overviewGap: 12, // 行下边距
  quotaButton: 30, // 圆按钮边长
  quotaButtonGap: 6, // 按钮间距
  quotaBodyHeight: 148, // 卡 body 固定高（与近期消耗卡同高，内容超了走 Scroll）
  quotaRingSize: 112, // 规格 148 在 flyout 里偏大，按 §6 允许的 104–112 压缩
  quotaRowPitch: 36.5, // 概览行 pitch：4 行必须塞进 148 的 body（4×36.5=146），否则第 4 行的说明会被裁掉
  quotaBarWidth: 242, // 概览条宽（右列 304 = 242 + 评论 50 + 12）
  quotaCommentWidth: 50,
  quotaWinRowHeight: 31, // 单品态额度行高
};

// 派生值（复刻时必须一致）：28 / 40 / 38 / 496 / 464 / 208 / 290 / 244 / 252
L.textInset = L.cardInset + L.cardPadding;
L.headerHeight = 12 + L.titleRowHeight + 8;
L.footerHeight = 10 + 18 + 10;
L.cardWidth = L.panelWidth - L.cardInset * 2;
L.cardContentWidth = L.cardWidth - L.cardPadding * 2;
L.cardHeight = L.cardPadding * 2 + L.titleRowHeight + L.cardSpacing + L.cardBodyHeight;
// 面板总高 = 头部 + 4 + 概览行 + 订阅配额卡 + 8 + 近期消耗卡 + 底部
// 旧版 290 变成 552（40 + 4 + 46 + 208 + 8 + 208 + 38）：flyout 上限 640 DIP，不需要滚动
L.overviewHeight_total = L.overviewHeight + L.overviewGap;
L.quotaCardHeight = L.cardPadding * 2 + L.titleRowHeight + L.cardSpacing + L.quotaBodyHeight;
L.panelHeight =
  L.headerHeight +
  L.headerGap +
  L.overviewHeight_total +
  L.quotaCardHeight +
  L.cardSpacing +
  L.cardHeight +
  L.footerHeight;
L.distCardWidth = (L.cardWidth - L.cardSpacing) / 2;
L.distCardHeight = L.cardPadding * 2 + L.titleRowHeight + L.cardSpacing + L.distBodyHeight;
L.distRowInner = L.distCardWidth - L.cardPadding * 2;

/* ---------------- 图标（内联 SVG，单色遮罩） ---------------- */

const glyph = (d, width = 1.4) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 12" fill="none" stroke="currentColor" ` +
  `stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;

// 24 画框版（直接用 lucide 的路径，避免手挤 12 画框把形状画错）
const glyph24 = (d, width = 1.6) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" ` +
  `stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;

// 图标唯一来源：ICO({ name }) 取用；新增图标加在这里，别再往 UI 文件里塞 SVG 字符串。
const GLYPH = {
  arrowUpRight: glyph("M3.6 8.4 8.4 3.6M4.9 3.6h3.5v3.5", 1.5),
  chevronDown: glyph("M2.6 4.4 6 7.8l3.4-3.4", 1.6),
  chevronUp: glyph("M2.6 7.6 6 4.2l3.4 3.4", 1.6),
  chevronRight: glyph("M4.4 2.6 7.8 6l-3.4 3.4", 1.6),
  filter: glyph("M1.2 3.4h9.6M3.2 6h5.6M5 8.6h2", 1.2),
  sync: glyph("M4 2.6v6.8M1.7 5 4 2.6 6.3 5M8 9.4V2.6M5.7 7 8 9.4l2.3-2.4", 1.4),
  share: glyph("M6 1.5v5.4M4.1 3.2 6 1.3l1.9 1.9M2.4 5.6H1.7v4.9h8.6V5.6h-.7", 1.2),
  alert: glyph("M6 1.4a4.6 4.6 0 1 0 0 9.2 4.6 4.6 0 0 0 0-9.2M6 3.6v2.9M6 8.3v.15", 1.2),
  dot: glyph("M6 6v.01", 2),
  // 齿轮：直接用 lucide 的 settings 路径（24 画框），手挤 12 画框会画成太阳
  gear: glyph24("M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z", 1.7),
};

// 直接给内联 SVG 的图标（厂商 mark 用：path 来自 quota-brand.js，不经 GLYPH 表）
export const SvgIcon = ({ svg, size = 12, color = C.text, tw = "" }) => {
  const props = { svg, fontSize: size, textColor: color };
  if (tw) props.tw = tw;
  return { type: "Icon", props };
};

/* ---------------- 原子组件 ---------------- */

// 文本：字号只有 44 / 22 / 13 / 11 四档（见规格 0.3）。
// 颜色走 tw（Text 没有 color prop，只有 textColor / tw）。
export const TX = ({ t, size = 13, color = C.text, mono = false, weight, tracking, hover, tw = "", ...rest }) => {
  const props = {
    text: t == null ? "" : String(t),
    fontSize: size,
    tw: cls(
      mono && "font-mono",
      weight && `font-${weight}`,
      "whitespace-nowrap",
      `text-[${color}]`,
      hover && `hover:text-[${hover}]`,
      tw,
    ),
  };
  if (tracking !== undefined) props.letterSpacing = tracking;
  return { type: "Text", props: { ...props, ...rest } };
};

// 图标：内联 SVG，fontSize 决定画框边长（Icon 没有 size / color prop）。
export const ICO = ({ name, size = 12, color = C.secondary, opacity, tw = "" }) => {
  const props = { svg: GLYPH[name] || GLYPH.dot, fontSize: size, textColor: color };
  const classes = cls(opacity !== undefined && `opacity-[${opacity}]`, tw);
  if (classes) props.tw = classes;
  return { type: "Icon", props };
};

// 卡片顶边 1pt 高光：只在顶部一条、向两角渐隐（规格 0.4 / 4.10）。Card 内部使用。
const TopHighlight = ({ radius = L.cardRadius, color = C.white }) => ({
  type: "Box",
  props: { tw: `absolute left-0 right-0 top-0 h-px rounded-t-[${radius}px] bg-[${color}]` },
});

// 底板：圆角 + 垂直渐变 + 顶部高光 + 投影。
//   variant "base"     → 卡片 #1E2227→#181B1F、白 7% 高光、y1 blur1 45%
//   variant "floating" → 浮层 #2A2E34→#22262B、白 8% 高光、y8 blur11 50%（border 可选）
export const Card = ({
  children = [],
  tw = "",
  pad = L.cardPadding,
  radius = L.cardRadius,
  variant = "base",
  border = false,
  ...rest
}) => {
  const floating = variant === "floating";
  return {
    type: "Box",
    props: {
      ...rest,
      radius,
      padding: pad,
      tw: cls("relative overflow-hidden", border && `border border-[${C.stroke}]`, tw),
      linearGradient: floating
        ? { from: C.blockTop, to: C.blockBottom, angle: 180 }
        : { from: C.cardTop, to: C.cardBottom, angle: 180 },
      shadow: floating
        ? { x: 0, y: 8, blur: 11, spread: 0, color: "#00000080" }
        : { x: 0, y: 1, blur: 1, spread: 0, color: "#00000073" },
    },
    children: [TopHighlight({ radius, color: floating ? C.whiteFloating : C.white }), ...flatten([children])],
  };
};

// 卡片标题行：高 20，标题 13 semibold 62%，右侧放控件。
export const CardTitle = ({ title, children }) =>
  h(
    "Row",
    { height: L.titleRowHeight, gap: 8, alignItems: "center" },
    TX({ t: title, size: 13, weight: "semibold", color: C.secondary }),
    { type: "Spacer" },
    children,
  );

// 时间范围 chip：高 20、水平 8、Capsule。
export const Chip = ({ label, selected = false, mono = false, onClick }) =>
  h(
    "Row",
    {
      height: 20, // chip 高 20（与标题行同高）
      tw: cls("rounded-full px-2 items-center justify-center", selected && `bg-[${C.chip}]`),
      onClick,
    },
    TX({
      t: label,
      size: 11,
      mono,
      weight: selected ? "medium" : undefined,
      color: selected ? C.text : C.secondary,
      tw: "leading-none",
      hover: C.text,
    }),
  );

// 1pt 分隔线：vertical → 1 × length，否则 length × 1（length 省略时铺满主轴）。
export const Hairline = ({ vertical = false, length, color, dashed = false, tw = "" }) => {
  const props = vertical ? { width: 1 } : { height: 1 };
  if (length !== undefined) props[vertical ? "height" : "width"] = length;
  props.tw = cls(dashed ? `border-t border-dashed border-[${color}]` : `bg-[${color}]`, tw);
  return { type: "Box", props };
};

// 绝对定位层 / 居中层：chart、heatmap、filters、panel 里手写了很多次。
export const Abs = (tw, children, props = {}) => {
  const node = { type: "Box", props: { ...props, tw: `absolute ${tw}`.trim() } };
  const kids = flatten([children]);
  if (kids.length) node.children = kids;
  return node;
};

export const Center = (tw, children) => {
  const node = { type: "Row", props: { tw: `absolute inset-0 justify-center items-center ${tw}`.trim() } };
  const kids = flatten([children]);
  if (kids.length) node.children = kids;
  return node;
};

// 「色块 + 名称 + 数值 + 百分比」行（分布卡 4 行 + 「其余 N 个」浮层共用）。
// 名称占剩余宽度、中间截断；数值紧贴百分比左侧；两者之间最小 8pt。
// 名称宽度 = 行宽 − 色块(7+7) − 最小间隔 8 − 数值宽 − 百分比 32。
// 13pt mono + tracking −0.26 的实测字步（Text 不支持 flex 收缩，名称列宽按数值长度算）。
const MONO_ADVANCE = 7.5;
const SWATCH = 7;
const PERCENT_W = 32;
const NAME_MIN = 40;

const nameWidth = (valueText, inner) =>
  Math.max(NAME_MIN, inner - (SWATCH + 7 + 8 + PERCENT_W) - Math.ceil(String(valueText).length * MONO_ADVANCE) - 1);

// 名称要中间截断：TX 统一带 whitespace-nowrap，会让 truncateMiddle 失效（只裁不省略），
// 所以名称直接用原生 Text 节点。
const nameText = (label, width) => ({
  type: "Text",
  props: {
    text: label == null ? "" : String(label),
    fontSize: 13,
    width,
    truncateMiddle: true,
    tw: `font-medium truncate text-[${C.text}]`,
  },
});

// label 传字符串（名称）或 (width) => 节点（如「其余 N 个」）；value / pct 由调用方先格式化。
export const MetricRow = ({ label, value, pct, color, onClick, height = L.distRowHeight, inner = L.distRowInner }) => {
  const valueText = String(value);
  const width = nameWidth(valueText, inner);
  const props = { height, gap: 0, alignItems: "center", tw: "shrink-0" };
  if (onClick) props.onClick = onClick;
  return h("Row", props, [
    h("Box", { width: SWATCH, height: SWATCH, radius: 2, tw: `mr-[7px] bg-[${color}]` }),
    typeof label === "function" ? label(width) : nameText(label, width),
    h("Box", { width: 8 }),
    TX({ t: valueText, size: 13, mono: true, weight: "medium", tracking: -0.26 }),
    TX({ t: pct, size: 11, mono: true, color: C.secondary, tw: `w-[${PERCENT_W}px] text-right` }),
  ]);
};
