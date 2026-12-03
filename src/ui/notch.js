// 刘海（notch）：compact 两翼各一个元素，展开态放今日与当前区间的摘要。
// 翼宽只有 ≥36 DIP、约 4 个字符，所以右翼一律用 format.js 的 compactMoney / compactTokens。
// render() 是同步的，探测（caniuse("render.notch") / render.notch.activity）在 scheduled 里预取。
//
// 节点沿用小组件那套受限子集（Column / Row / Text / Icon / Divider / Spacer，不用 tw、不用 Card），
// 但属性按刘海所在的面板树写（fontSize / textColor / singleLine）：刘海是面板树而不是小组件树。

import { MARK_SMALL } from "../brand.js";
import { compactMoney, compactTokens } from "../format.js";
import { canIUse } from "../host.js";
import { t } from "../i18n.js";
import { state } from "../store.js";
import { rangeLabel } from "./labels.js";

// 岛面恒为黑色（深浅色外观都是），所以固定用面板深色文字色，不跟随主题
const INK = "#E7EBEE";
const MUTED = "#E7EBEEC4"; // 77%：刘海是纯黑底，62% 的标签在真机截图里几乎读不出来
const RED = "#E8796C";

const node = (type, props, children) => {
  const out = { type, props: { ...(props || {}) } };
  const kids = (children || []).filter(Boolean);
  if (kids.length) out.children = kids;
  return out;
};

const text = (value, { size = 12, weight, color = INK } = {}) => {
  const props = { text: value == null ? "" : String(value), fontSize: size, textColor: color, singleLine: true };
  if (weight) props.fontWeight = weight;
  return { type: "Text", props };
};

const spacer = () => ({ type: "Spacer", props: {} });
const mark = (size, color) => ({ type: "Icon", props: { svg: MARK_SMALL, fontSize: size, textColor: color } });

// 一组「标签在上、数值在下」的小指标：比原来一行六段更易读，也不依赖等宽。
const stat = (label, value) =>
  node("Column", { gap: 2, alignItems: "start" }, [
    text(label, { size: 10, color: MUTED }),
    text(value, { size: 13, weight: 600 }),
  ]);

let supported = false;
let activitySupported = false;
let probe = null;

// 探测一次并缓存；重复调用复用同一个 Promise（render 只读 supported / activitySupported）
export function notchSupported() {
  if (!probe) probe = probeNotch();
  return probe;
}

async function probeNotch() {
  supported = await canIUse("render.notch");
  activitySupported = supported && (await canIUse("render.notch.activity"));
  return supported;
}

// 右翼：4 个字符的上限内换一种「菜单栏还没展示」的口径，避免和 tray.content 说同一件事。
// trayFormat 是「仅费用」时菜单栏已有费用，这里改放 Token；其余情况放费用缩写。
function trailing(v, format) {
  const value = format === "cost" ? compactTokens(v.today.tokenValue) : compactMoney(v.today.costValue);
  return text(value, { size: 12, weight: 600 });
}

// 展开态：今日（大字）+ 当前区间摘要 + 环比；宽高都远小于 460×340 上限
function expanded(v) {
  const compare = v.compare;
  // 三层结构：① 标题 + 区间 ② 今日花费（主指标）+ 今日 Token ③ 区间三项等距 + 环比。
  // 刘海展开态只支持 Row/Column/Text/Icon/Spacer/Divider 这套受限节点，没有 tw / Card。
  // 品牌 mark 在 12px 下只剩一个「缺口方框」，读起来像占位符，所以标题改用纯文字（与 codex 版刘海一致）。
  return node("Column", { gap: 10, padding: 14 }, [
    node("Row", { gap: 6, alignItems: "center" }, [
      text("Vibe Usage", { size: 12, weight: 600 }),
      spacer(),
      text(rangeLabel(v.range), { size: 11, color: MUTED }),
    ]),
    node("Row", { gap: 8, alignItems: "end" }, [
      text(v.today.cost, { size: 24, weight: 700 }),
      text(t("widget.today"), { size: 11, color: MUTED }),
      spacer(),
      text(v.today.tokens, { size: 12, weight: 600 }),
      text(t("metric.short.tokens"), { size: 11, color: MUTED }),
    ]),
    { type: "Divider", props: { orientation: "horizontal" } },
    node("Row", { gap: 18, alignItems: "start" }, [
      stat(t("metric.short.cost"), v.cost.text),
      stat(t("metric.short.tokens"), v.tokens.text),
      stat(t("metric.short.active"), v.active.text),
    ]),
    compare && compare.text
      ? node("Row", { gap: 6, alignItems: "center" }, [
          text(t("环比"), { size: 10, color: MUTED }),
          text(compare.text, { size: 11, weight: 600, color: compare.direction === "up" ? RED : INK }),
        ])
      : null,
  ]);
}

export function notchOutput(v) {
  if (!supported || !v) return null;
  const format = state.inputs && state.inputs.trayFormat;
  const output = {
    compact: { leading: mark(15, INK), trailing: trailing(v, format) },
    minimal: mark(14, INK),
    expanded: expanded(v),
  };
  // 阈值告警时临时占用刘海；过期后不再返回，宿主自动恢复原来的顺序
  const activity = state.alertActivity;
  if (activitySupported && activity && activity.expiresAt > Date.now()) output.activity = activity;
  return output;
}
