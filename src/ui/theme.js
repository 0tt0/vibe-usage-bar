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

// 8 位 hex：面板里所有颜色都带透明度，避免依赖 color/opacity 修饰符。
const alpha = (hex, pct) => `#${hex}${Math.round((pct / 100) * 255).toString(16).padStart(2, "0").toUpperCase()}`;

// 双主题色板。两套键集必须完全一致，值对齐上游 ModernTheme.swift。
// 派生值（text / ink 的透明度、rank 末位）在 palette() 调用时按本主题的主色算，
// 不在模块加载阶段固化——否则切主题后停在旧色。
export function palette(name) {
  const light = name === "light";
  const text = light ? "171B1E" : "E7EBEE";
  const ink = light ? "2C3136" : "EDE9E1";

  return {
    panel: light ? "#E4E6E9" : "#131619",
    cardTop: light ? "#F4F5F7" : "#1E2227",
    cardBottom: light ? "#EFF1F3" : "#181B1F",
    // 卡片中间调：角落徽标靠它从图标块里「切」出来，值保持在 cardTop 与 cardBottom 之间。
    badgeRing: light ? "#F2F3F5" : "#1C1F24",
    // 浮层底板（筛选菜单 / 宿主 Modal）：深色是深底上的灰浮层；亮色是比 cardTop 再亮一档的近白，
    // 描边从「黑 45%」换成 text 14%（深色描边在浅底上等于没有）。
    blockTop: light ? "#FFFFFF" : "#2A2E34", // 浮层底板渐变上端
    blockBottom: light ? "#F7F8FA" : "#22262B", // 浮层底板渐变下端
    stroke: light ? alpha(text, 12) : "#00000073", // 浮层外描边（亮色 text 12%：14% 在近白底上偏脏）

    text: `#${text}`,
    strong: alpha(text, 86), // 同步出错 / 菜单未选中项
    secondary: alpha(text, light ? 68 : 62), // 次要文字 / 未选中 chip
    tertiary: alpha(text, light ? 56 : 50), // 单位、$ 符号
    empty: alpha(text, light ? 46 : 30), // 空态大数字
    chip: alpha(text, 10), // chip 选中填充
    chipDivider: alpha(text, 16), // chip 与筛选图标之间的竖线
    placeholder: alpha(text, 7), // 加载灰块
    dash: alpha(text, 12), // 峰值虚线
    tick: alpha(text, 20), // 曲线上小刻度
    baseline: alpha(text, 8), // 加载态基线
    // 顶边高光只有深色有：亮色卡片改走「平底 + 顶部 260 渐变叠层」（见 Card），不描白边。
    white: light ? "#FFFFFF00" : alpha("FFFFFF", 7), // 卡片顶边高光（规格 0.4）
    whiteFloating: light ? "#FFFFFF00" : alpha("FFFFFF", 8), // 浮层顶边高光（规格 4.10）

    ink: `#${ink}`, // 曲线墨色
    ink92: alpha(ink, 92), // 描边
    ink14: alpha(ink, 14), // 零线
    ink70: alpha(ink, 70), // 配额卡的「预计」刻度（设计规格：text 70%）
    ringOff: alpha(ink, 13), // 环的未点亮段

    amber: light ? "#AA691B" : "#D2BC8A", // 琥珀 = 超前（brisk）
    red: light ? "#B63B32" : "#E8796C", // 红 = 快用完 / 同步出错
    // 圆按钮选中面上的厂商 mark：深色主题用白（压在银灰面上），亮色主题用深（压在白面上）。
    markOn: light ? "#171B1E" : "#FFFFFF",

    // 订阅配额卡的圆按钮（上游没有这套压缩版 token，按井 / 面的关系推导）：
    // 深色：井底比卡片更深、选中面比卡片更亮（银灰）、未选中面接近卡片。
    // 亮色：井底 #D5D8DD 比卡片深；**选中 = 最白的实心面 + 深 mark + 满弧**，未选中面
    // 压到灰色（#E6E9EC→#DADDE1），不再用「选中变深」那套——实机上看着像被禁用。
    quotaWell: light ? "#D5D8DD" : "#121518", // 圆按钮井底 r15
    quotaFaceTopOn: light ? "#FFFFFF" : "#7C858E", // 选中态面渐变上端
    quotaFaceBottomOn: light ? "#F7F8FA" : "#4F565E",
    quotaFaceTopOff: light ? "#E6E9EC" : "#272B30", // 未选中面渐变（hover 用 #31363C→#25292D 未实现）
    quotaFaceBottomOff: light ? "#DADDE1" : "#1C1F23",
    quotaDot: light ? "#FFFFFF" : "#1D2025", // 「注意点」白点的底（徽标环，跟着卡片中间调）
    quotaDotOn: light ? "#171B1E" : "#D8D5CF", // 「注意点」白点（新版是白点，不是琥珀；亮色反相成深点）

    // 分布卡排名色：按位置给（第 4 名起用 text 透明度灰），只用于色块与环刻度，绝不用于文字。
    // 亮色整体压暗一档，浅底上才分得开。
    rank: light
      ? ["#3F6FA8", "#2F8B74", "#7C3F66", alpha(text, 30)]
      : ["#608ECA", "#4EB397", "#9C5B88", alpha(text, 26)],

    menuLine: alpha(text, 8), // 菜单行 hover / 分隔线
    well: light ? "#D5D8DD" : "#0D1013", // 选中灯的井底
  };
}

// 20+ 个文件直接读 C.xxx，所以切主题是原地改 C 的键（Object.assign），不换引用。
let themeName = "dark";

export const C = palette(themeName);

// 返回外观是否真的变了：调用方据此决定要不要重绘。
export function setTheme(name) {
  const next = name === "light" ? "light" : "dark";
  if (next === themeName) return false;
  themeName = next;
  Object.assign(C, palette(next));
  return true;
}

export function currentTheme() {
  return themeName;
}

// 主文本色的透明度（0..1）：随当前主题的 text 走，例如亮色卡片的下阴影。
export const textAlpha = (a) => alpha(C.text.slice(1, 7), Math.max(0, Math.min(1, a)) * 100);

// 绘图墨色的透明度（0..1）：随当前主题的 ink 走；调用时才读 C.ink，切主题后不会停在旧色。
export const inkAlpha = (a) => alpha(C.ink.slice(1, 7), Math.max(0, Math.min(1, a)) * 100);

// 大数字的字重：亮色下 mono 的 Light 面在浅底上偏细，升一档到 normal（上游 figureFace 亮色用 Regular）。
export const figureWeight = () => (themeName === "light" ? "normal" : "light");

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

  // 近期消耗卡的四格数字条 + 全宽曲线（上游 RecentUsageStripLayout）：
  // 条高 54 = 名称 14 + 数字 32 + 下边距 8；格步进 = 内容宽 / 4，格宽 = 步进 − 16（格间距）
  stripTop: -2.5, // 条比 body 顶端向上伸 2.5pt
  stripNameHeight: 14,
  stripValueHeight: 32,
  stripBottom: 8,
  stripGap: 10, // 条 → 曲线
  stripCurveHeight: 128,
  stripColumnStep: 0, // 派生：L.cardContentWidth / 4
  stripColumnWidth: 0, // 派生：step − 16
  // body 244 = 条与曲线的 209.5（−2.5 + 54 + 10 + 128 + 20 轴行）+ 详情间距 14.5 + 详情行 20
  usageBodyHeight: 244,
  detailsGap: 14.5,
  detailsRowHeight: 20,

  // 分布卡（展开详情）：内容区 192 = 顶 4 + 环 88 + 12 + 4 行 × 22
  distBodyHeight: 192,
  distRowHeight: 22,
  ringSize: 88,
  ringTop: 4, // 环距内容顶
  ringToRows: 12, // 环 → 列表

  // 概览行（新版面板 ModernPanelChrome.swift:75-140）+ 订阅配额卡
  overviewHeight: 34, // 行高（灯 + 30pt 圆按钮 + 齿轮）
  overviewGap: 4, // 行下边距；1:1 复刻后总高正好是宿主上限 640，比上游省 8（12 → 4）
  quotaButton: 30, // 圆按钮边长
  quotaButtonGap: 6, // 按钮间距
  quotaBodyHeight: 148, // 卡 body 固定高（与近期消耗卡同高，内容超了走 Scroll）
  quotaRingSize: 112, // 规格 148 在 flyout 里偏大，按 §6 允许的 104–112 压缩
  quotaRowPitch: 36.5, // 概览行 pitch：4 行必须塞进 148 的 body（4×36.5=146），否则第 4 行的说明会被裁掉
  quotaBarWidth: 0, // 派生：右列 − 评论列 50 − 12
  quotaCommentWidth: 50,
  quotaWinRowHeight: 31, // 单品态额度行高
};

// 派生值（复刻时必须一致）：28 / 40 / 38 / 488 / 456 / 208 / 290 / 244 / 252
L.textInset = L.cardInset + L.cardPadding;
L.headerHeight = 12 + L.titleRowHeight + 8;
L.footerHeight = 10 + 18 + 10;
// 卡片宽 = 面板 − 左右 12（496）。展开时 Scroll 会给滚动条留约 28pt，
// 但卡片列本身撑满 496 —— 2×2 网格单独缩到 460 并居中，才是真正不会被裁的部分。
L.cardWidth = L.panelWidth - L.cardInset * 2;
L.cardContentWidth = L.cardWidth - L.cardPadding * 2;
L.stripColumnStep = L.cardContentWidth / 4;
L.stripColumnWidth = L.stripColumnStep - 16;
L.quotaBarWidth = L.cardContentWidth - L.leadingColumnWidth - L.quotaCommentWidth - 12;
L.cardHeight = L.cardPadding * 2 + L.titleRowHeight + L.cardSpacing + L.cardBodyHeight;
// 近期消耗卡 304 = 32 + 20 + 8 + 244（四格数字条 + 全宽曲线 + 详情行）；配额卡仍是 208
L.usageCardHeight = L.cardPadding * 2 + L.titleRowHeight + L.cardSpacing + L.usageBodyHeight;
// 面板总高 = 头部 + 4 + 概览行 + 订阅配额卡 + 8 + 近期消耗卡 + 底部
// 640 = 40 + 4 + 38 + 208 + 8 + 304 + 38，正好顶到 flyout 上限 640 DIP，不需要滚动
L.overviewHeight_total = L.overviewHeight + L.overviewGap;
L.quotaCardHeight = L.cardPadding * 2 + L.titleRowHeight + L.cardSpacing + L.quotaBodyHeight;
L.panelHeight =
  L.headerHeight +
  L.headerGap +
  L.overviewHeight_total +
  L.quotaCardHeight +
  L.cardSpacing +
  L.usageCardHeight +
  L.footerHeight;
// 2×2 分布卡：网格整体固定 460pt（比卡片内容区窄），在容器里 mx-auto 居中。
// 宿主 Scroll 展开后可用宽只有约 467pt（滚动条吃掉 ~28pt），460 仍有余量；
// 收起态可用 496pt，居中后左右各 18pt——两个状态都不裁且对称。
L.distGridWidth = 460;
L.distCardWidth = (L.distGridWidth - L.cardSpacing) / 2;
L.distCardHeight = L.cardPadding * 2 + L.titleRowHeight + L.cardSpacing + L.distBodyHeight;
L.distRowInner = L.distCardWidth - L.cardPadding * 2;
L.distGridInset = 0;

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
  // 刷新（循环箭头）：配额卡标题右边那个按钮用它，不再是上下双箭头的 sync（看起来像「交换」）
  refresh: glyph("M9.9 4.2A4.1 4.1 0 1 0 10.1 6M9.9 1.5v2.7H7.2", 1.2),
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

// 亮色卡片**不再**用「顶部 260pt 渐变叠层」：宿主把 absolute 子节点排在普通子节点之上绘制，
// 叠层会盖住卡片内容（实测整块像蒙了一层白纱，文字与曲线全被冲淡）。亮色卡片直接用平底
// C.cardBottom，卡与卡的层次靠面板底色 C.panel 的深浅差（#E4E6E9 vs #EFF1F3）拉开。

// 底板：圆角 + 垂直渐变 + 顶部高光 + 投影。
//   variant "base"     → 深色卡片 #1E2227→#181B1F、白 7% 高光、y1 blur1 45%；
//                        亮色卡片平底 #EFF1F3、text 10% 的 y1 下阴影，无叠层、无描边、无高光
//   variant "floating" → 浮层 #2A2E34→#22262B（亮色近白）、白 8% 高光、y8 blur11 50%（border 可选）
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
  const light = !floating && currentTheme() === "light";
  const shadow = floating
    ? light
      ? // 亮色浮层：黑 50% 在浅底上发脏，换成 text 14% 的柔投影，浮起但不沉重
        { x: 0, y: 6, blur: 14, spread: 0, color: textAlpha(0.14) }
      : { x: 0, y: 8, blur: 11, spread: 0, color: "#00000080" }
    : light
      ? { x: 0, y: 1, blur: 1, spread: 0, color: textAlpha(0.1) } // 亮色：text 10% 的 1px 下阴影
      : { x: 0, y: 1, blur: 1, spread: 0, color: "#00000073" };
  return {
    type: "Box",
    props: {
      ...rest,
      radius,
      padding: pad,
      tw: cls("relative overflow-hidden", border && `border border-[${C.stroke}]`, tw),
      ...(light
        ? { background: C.cardBottom }
        : { linearGradient: floating ? { from: C.blockTop, to: C.blockBottom, angle: 180 } : { from: C.cardTop, to: C.cardBottom, angle: 180 } }),
      shadow,
    },
    children: [
      light ? null : TopHighlight({ radius, color: floating ? C.whiteFloating : C.white }),
      ...flatten([children]),
    ].filter(Boolean),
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
// 行尾不再额外缩：百分比右对齐到卡片内容右缘（与左侧 16 内边距对称）。
// 曾为 8，是为了避开滚动条遮住 pct；现在 2×2 网格固定 460 且居中，
// 卡片右缘距可用边界还有 30pt，不再需要这份额外留白——留着反而变成「左 16 右 24」。
const ROW_TRAILING = 0;
const NAME_MIN = 40;

const nameWidth = (valueText, inner) =>
  Math.max(NAME_MIN, inner - (SWATCH + 7 + 8 + PERCENT_W + ROW_TRAILING) - Math.ceil(String(valueText).length * MONO_ADVANCE) - 1);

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
//
export const MetricRow = ({ label, value, pct, color, onClick, height = L.distRowHeight, inner = L.distRowInner }) => {
  const valueText = String(value);
  const width = nameWidth(valueText, inner);
  // 行右侧补一个 cardPadding：pct 右对齐到「卡片内容右缘」，与左侧色块到卡片左缘的 16 对称。
  // 不用 width: inner + Spacer —— 宿主不保证 Row 严格取那个宽度，实测会把 pct 顶到卡片边上。
  const props = { height, gap: 0, alignItems: "center", paddingRight: L.cardPadding, tw: "shrink-0" };
  if (onClick) props.onClick = onClick;
  return h("Row", props, [
    h("Box", { width: SWATCH, height: SWATCH, radius: 2, tw: `mr-[7px] bg-[${color}]` }),
    typeof label === "function" ? label(width) : nameText(label, width),
    h("Box", { width: 8 }),
    TX({ t: valueText, size: 13, mono: true, weight: "medium", tracking: -0.26 }),
    { type: "Spacer" },
    TX({ t: pct, size: 11, mono: true, color: C.secondary, tw: `w-[${PERCENT_W}px] text-right` }),
  ]);
};
