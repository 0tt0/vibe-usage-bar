// 筛选菜单（覆盖层）：两级结构。主视图选维度（工具 / 模型 / 项目 / 终端 + 自定义日期 + 动作行），
// 子视图选该维度的选项——四个维度全部铺开在 290 高的面板里会被裁成半行，所以改成子菜单。
// 数值来自 docs/spec-panel.md 2.3 与任务规格：宽 260、内距 6、行高 26、行圆角 6、
// 分隔线 1pt（水平缩进 8、垂直 3）、子视图选项超过 6 行整块限高 6×26 滚动。
// 覆盖层不占面板布局（Popover 由宿主绘制），panel.js 在打开时把面板临时加高。

import {
  clearCustomRange,
  clearFilters,
  setCustomRange,
  toggleFilter,
  toggleFilterMenu,
} from "../store.js";
import { t } from "../i18n.js";
import { C, Card, Hairline, ICO, TX, currentTheme, h } from "./theme.js";

const MENU_WIDTH = 320;   // 浮层宽：够放「维度 + 数值 + chevron」，比之前 260 宽松
const MENU_PAD = 12;
const MENU_RADIUS = 12;
const ROW_H = 28;
const ACTION_H = 26;
const ROW_INSET = 8;
const ROW_RADIUS = 6;
const ROW_GAP = 8;
const LAMP = 12;

const LABEL_W = 30; // 日期行标签列（「从 / 到」与英文 From / To 都要放得下）
const LIST_ROWS = 6; // 子视图选项超过 6 行时整块限高滚动
const LIST_MAX_H = ROW_H * LIST_ROWS; // 156

// title 是 i18n 的 key，渲染时再取词（切语言要跟着变）
const GROUPS = [
  { key: "sources", title: "filter.sources" },
  { key: "models", title: "filter.models" },
  { key: "projects", title: "filter.projects" },
  { key: "hostnames", title: "filter.hostnames" },
];

// 名称列固定宽：菜单宽 − 内边距 − 行内边距 − 灯 − 灯前间隔。
// 固定宽度而不是 flex-1：Text 的中间截断需要有界宽度，否则会撑破行。
const NAME_W = MENU_WIDTH - MENU_PAD * 2 - ROW_INSET * 2 - LAMP - ROW_GAP;

// 子视图状态：当前展开的维度（null = 主视图）。菜单关闭时重置。
let openGroup = null;

// 自定义日期的待应用值：改输入框只更新这里，点「应用」才真正查询，
// 否则选「从」的瞬间就会被当成单日区间。
let pendingFrom = "";
let pendingTo = "";
let wasOpen = false;

function isoDate(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// 子视图是纯前端状态，改完要显式触发重绘（store 的写操作自己会 invalidate）
function invalidate() {
  if (typeof $metrix !== "undefined" && $metrix && typeof $metrix.invalidate === "function") $metrix.invalidate();
}

function openGroupAt(key) {
  openGroup = key;
  invalidate();
}

function closeGroup() {
  if (openGroup === null) return;
  openGroup = null;
  invalidate();
}

/* ---------------- 浮层底板 ---------------- */

// 宿主 Modal 的表面跟随系统外观（浅色系统下是白底），所以自身透明化、内边距归零，
// 只保留我们自己的底板（深色是深灰渐变，亮色是近白渐变，见 theme.js 的 blockTop/blockBottom）：
// 圆角 12 + 纵向渐变 + 顶部高光 + 外描边 + 投影。
function shell(children) {
  return Card({
    variant: "floating",
    border: true,
    radius: MENU_RADIUS,
    pad: MENU_PAD,
    width: MENU_WIDTH,
    children,
  });
}

/* ---------------- 主视图：四个维度入口 ---------------- */

// 维度行：左 13pt 名称；右侧已选数量 > 0 时是 11pt mono 数字，否则是 chevron.right。
function groupRow(group, count) {
  const title = t(group.title);
  return h(
    "Row",
    {
      key: `group:${group.key}`,
      height: ROW_H,
      gap: ROW_GAP,
      alignItems: "center",
      tw: `px-[${ROW_INSET}px] rounded-[${ROW_RADIUS}px] hover:bg-[${C.menuLine}]`,
      onClick: () => openGroupAt(group.key),
    },
    [
      TX({ t: title, size: 13, color: C.text }),
      { type: "Spacer" },
      count > 0
        ? TX({ t: String(count), size: 11, mono: true, color: C.secondary })
        : ICO({ name: "chevronRight", size: 7.5 }),
    ],
  );
}

/* ---------------- 子视图：某个维度的选项 ---------------- */

// 选中灯：12×12 圆井，选中时中间 6×6 实心点（对应源码 lamp）。
function lamp(selected) {
  return h("Row", { width: LAMP, height: LAMP, tw: `rounded-full items-center justify-center bg-[${C.well}]` }, [
    selected ? h("Box", { width: 6, height: 6, radius: 3, tw: `bg-[${C.text}]` }) : null,
  ]);
}

function optionRow(dimension, option, selected) {
  return h(
    "Row",
    {
      key: `${dimension}:${option.id}`,
      height: ROW_H,
      gap: ROW_GAP,
      alignItems: "center",
      tw: `px-[${ROW_INSET}px] rounded-[${ROW_RADIUS}px] hover:bg-[${C.menuLine}]`,
      onClick: () => toggleFilter(dimension, option.id),
    },
    [
      {
        type: "Text",
        props: {
          text: option.label == null ? "" : String(option.label),
          fontSize: 13,
          width: NAME_W,
          truncateMiddle: true,
          tw: `truncate text-[${selected ? C.text : C.strong}]`,
        },
      },
      lamp(selected),
    ],
  );
}

// 空维度占位：主视图四行常驻（结构稳定），没有可选项的维度进来时给一行提示
function emptyRow() {
  const label = t("common.noOptions");
  return h("Row", { height: ROW_H, alignItems: "center", tw: `px-[${ROW_INSET}px]` }, [
    TX({ t: label, size: 11, color: C.secondary }),
  ]);
}

function subView(v, group) {
  const options = v.filterOptions || {};
  const filters = v.filters || {};
  const list = Array.isArray(options[group.key]) ? options[group.key] : [];
  const selected = Array.isArray(filters[group.key]) ? filters[group.key] : [];
  const rows = list.length
    ? list.map((option) => optionRow(group.key, option, selected.indexOf(option.id) >= 0))
    : [emptyRow()];
  // 超过 6 行整块限高滚动（滚动条隐藏），不足 6 行按实际高度
  const body =
    rows.length > LIST_ROWS
      ? [{ type: "Scroll", props: { maxHeight: LIST_MAX_H, scrollbars: false }, children: rows }]
      : rows;
  return body;
}

/* ---------------- 自定义日期 ---------------- */

function dateRow(label, value, onChange) {
  return h("Row", { height: ROW_H, gap: ROW_GAP, alignItems: "center", tw: `px-[${ROW_INSET}px]` }, [
    TX({ t: label, size: 11, color: C.secondary, tw: `w-[${LABEL_W}px]` }),
    // DateInput 是原生控件，不跟随面板外观；用 Themed 作用域把原生控件压成与面板同一套深/浅色
    h("Themed", { theme: currentTheme(), gap: 0, tw: "flex-1" }, [
      { type: "DateInput", props: { value: value || "", onChange, tw: "flex-1" } },
    ]),
  ]);
}

function applyCustom() {
  const from = pendingFrom || pendingTo;
  const to = pendingTo || pendingFrom;
  if (!from || !to) return;
  setCustomRange(from, to);
  toggleFilterMenu(false);
}

function customRows() {
  return [
    h("Box", { height: 2, shrink: 0 }),
    dateRow(t("filter.from"), pendingFrom, (value) => {
      pendingFrom = value;
      invalidate();
    }),
    dateRow(t("filter.to"), pendingTo, (value) => {
      pendingTo = value;
      invalidate();
    }),
    divider(),
    h("Row", { height: ACTION_H, alignItems: "center", justify: "end" }, [
      // 主按钮：填充 chip 底、按下有 hover，视觉上从「一排文字」里立出来
      h(
        "Row",
        {
          height: 24,
          alignItems: "center",
          padding: [0, 12],
          radius: 7,
          tw: `bg-[${C.chip}] hover:bg-[${C.menuLine}]`,
          onClick: applyCustom,
        },
        [TX({ t: t("filter.apply"), size: 12, color: C.text })],
      ),
    ]),
  ];
}

/* ---------------- 底部动作 ---------------- */

function actionRow(label, onClick) {
  return h(
    "Row",
    {
      height: ACTION_H,
      alignItems: "center",
      tw: `px-[${ROW_INSET}px] rounded-[${ROW_RADIUS}px] hover:bg-[${C.menuLine}]`,
      onClick,
    },
    [TX({ t: label, size: 13, color: C.secondary, hover: C.text })],
  );
}

function divider() {
  return h("Column", { tw: `px-[${ROW_INSET}px] py-[5px]` }, [Hairline({ color: C.chipDivider })]);
}

/* ---------------- 主视图 ---------------- */

function mainView(v) {
  const filters = v.filters || {};
  const countOf = (key) => (Array.isArray(filters[key]) ? filters[key].length : 0);
  const total = GROUPS.reduce((sum, group) => sum + countOf(group.key), 0);

  // 没有可选项的维度不渲染入口（真实数据里 project 恒为 unknown，会被剔除）
  const rows = GROUPS.filter((group) => {
    const list = (v.filterOptions || {})[group.key];
    return Array.isArray(list) && list.length > 0;
  }).map((group) => groupRow(group, countOf(group.key)));
  const actions = [];
  if (total > 0) actions.push(actionRow(t("filter.clear"), clearFilters));
  if (v.custom) actions.push(actionRow(t("filter.clearCustom"), clearCustomRange));

  return [...rows, divider(), ...customRows(v), ...actions];
}

/* ---------------- 入口：宿主 Modal 里的筛选浮层 ---------------- */

export function FilterMenu(v) {
  if (!v || !v.filterOpen) {
    openGroup = null; // 关闭后下次从主视图开始
    wasOpen = false;
    return null;
  }
  if (!wasOpen) {
    // 每次打开都从「当前区间或最近 7 天」起步，输入框不会显示宿主的今天默认值
    wasOpen = true;
    pendingFrom = (v.custom && v.custom.from) || isoDate(-6);
    pendingTo = (v.custom && v.custom.to) || isoDate(0);
  }

  const group = GROUPS.find((item) => item.key === openGroup) || null;
  if (!group) openGroup = null; // 未知维度回落到主视图

  return h(
    "Modal",
    {
      open: true,
      // 宿主表面跟随系统外观：透明化 + 去掉内边距，只留自己的深色底板
      background: "transparent",
      padding: 0,
      onDismiss: () => toggleFilterMenu(false),
    },
    [shell([headerRow(group), group ? subView(v, group) : mainView(v)])],
  );
}

// 浮层头部：子维度里左侧是「‹ 返回」，主视图是标题；右侧固定「完成」
function headerRow(group) {
  const back = group ? t("filter.back") : t("filter.title");
  return h("Row", { height: 24, gap: 6, alignItems: "center", tw: `pb-[2px]` }, [
    h("Row", { height: 24, alignItems: "center", ...(group ? { onClick: closeGroup } : {}) }, [
      TX({ t: back, size: group ? 11 : 13, color: group ? C.secondary : C.text, hover: C.text }),
    ]),
    { type: "Spacer" },
    h("Row", { height: 22, alignItems: "center", onClick: () => toggleFilterMenu(false) }, [
      TX({ t: t("filter.done"), size: 11, color: C.secondary, hover: C.text }),
    ]),
  ]);
}
