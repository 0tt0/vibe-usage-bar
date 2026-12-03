// 菜单栏：title / icon / content（渲染输出）+ 右键菜单。
// content 需要 caniuse("render.tray.content")，而 render() 是同步的：
// trayContentSupported() 在 scheduled / event 里提前 await 探测，结果缓存后供 trayOutput 读取。
// 不 import ui/theme.js（它依赖 esm.sh 的 htm，Node 里 import 不了）。

import { MARK, MARK_SMALL } from "../brand.js";
import { t } from "../i18n.js";
import { RANGES, setRange } from "../store.js";
import { rangeLabel } from "./labels.js";

// 菜单栏图标：与根图标同一个 U mark，走 data: URI + iconTemplate 让系统取单色。
const ICON = "data:image/svg+xml," + encodeURIComponent(MARK);

// content 根节点只能是 16..240 × 22 的 Row/Column，节点数上限 64。
// 宽度必须按内容算：固定 76 在 `$12.68` 这种位数变多时会把字体裁掉一截（宿主按 width 裁剪）。
// SF Pro 数字约 0.6em/字符，取 0.62 留余量，再加左右各 2pt 呼吸。
const ICON_W = 14;
const GAP = 7; // 图标与文字之间也要留够：图标块比字面宽，5pt 时视觉上会贴住
const PAD = 4;
const charW = (text, size) => Math.ceil(String(text).length * size * 0.62);
const clampW = (w) => Math.max(16, Math.min(240, Math.ceil(w)));

let contentSupported = false;
let iconSupported = false;
let contentProbe = null;

// 探测一次并缓存；重复调用复用同一个 Promise。
export function trayContentSupported() {
  if (!contentProbe) contentProbe = probeTrayContent();
  return contentProbe;
}

async function probeTrayContent() {
  const probe = async (name) => {
    try {
      return typeof $metrix !== "undefined" && !!$metrix && typeof $metrix.caniuse === "function" && !!(await $metrix.caniuse(name));
    } catch {
      return false;
    }
  };
  contentSupported = await probe("render.tray.content");
  iconSupported = contentSupported && (await probe("render.tray.content.icon"));
  return contentSupported;
}

const todayValue = (v, key) => (v && v.today && v.today[key]) || "—";

// format: both | cost | tokens | icon（来自 inputs.trayFormat）
export function trayOutput(v, format = "both") {
  const cost = todayValue(v, "cost");
  const tokens = todayValue(v, "tokens");
  const mode = ["both", "cost", "tokens", "icon"].includes(format) ? format : "both";
  const title = mode === "icon" ? "" : mode === "tokens" ? tokens : mode === "cost" ? cost : `${cost} · ${tokens}`;
  const output = { title, icon: ICON, iconTemplate: true, tooltip: `${cost} · ${tokens}` };
  if (!contentSupported) return output;

  const parts =
    mode === "both"
      ? [
          { text: cost, size: 12, weight: 600 },
          { text: tokens, size: 11, weight: 400 },
        ]
      : mode === "cost"
        ? [{ text: cost, size: 12, weight: 600 }]
        : mode === "tokens"
          ? [{ text: tokens, size: 12, weight: 600 }]
          : [];

  const children = [];
  if (iconSupported) children.push({ type: "Icon", props: { svg: MARK_SMALL, fontSize: ICON_W } });
  for (const part of parts) {
    children.push({ type: "Text", props: { text: part.text, fontSize: part.size, fontWeight: part.weight } });
  }

  // 图标也算一个节点：只有一个文字时 gap 不能是 0，否则图标会贴住数字
  const gaps = Math.max(0, children.length - 1);
  const gap = gaps > 0 ? GAP : 0;
  const width = clampW(
    (iconSupported ? ICON_W : 0) + gaps * GAP + parts.reduce((sum, part) => sum + charW(part.text, part.size), 0) + PAD,
  );
  output.content = {
    type: "Row",
    props: { width, height: 22, gap, alignItems: "center", justify: "center" },
    children,
  };
  return output;
}

const run = (action) => () => {
  if (typeof action === "function") action();
};

// 周期切换直接调 store 的 setRange（与面板 chip 一致）；actions 只负责外部动作。
export function trayMenu(v, actions = {}) {
  const current = v && v.range;
  const items = RANGES.map((range) => ({
    id: `range-${range.id}`,
    label: rangeLabel(range.id),
    checked: range.id === current,
    onClick: () => setRange(range.id),
  }));
  // 刷新由宿主自带的 Refresh 项负责，这里不再重复
  items.push({ separator: true });
  items.push({ id: "copy-image", label: t("tray.copyImage"), onClick: run(actions.copyImage) });
  items.push({ id: "save-image", label: t("tray.saveImage"), onClick: run(actions.saveImage) });
  items.push({ id: "open-web", label: t("tray.openWeb"), onClick: run(actions.openWeb) });
  items.push({ id: "open-rank", label: t("tray.openRank"), onClick: run(actions.openRank) });
  return items;
}
