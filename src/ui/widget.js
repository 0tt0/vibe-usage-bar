// 系统小组件：small / medium / large。
// 只用系统小组件子集（Column / Row / Box / Text / Icon / Divider / Spacer / Chart）：
// 不能 tw、不能回调、不能 grow，颜色只取 primary / secondary / accent / success / warning / error。
// 不 import ui/theme.js —— 它运行时加载 esm.sh 的 htm，Node 里 import 不了（见 AGENTS.md）。

import { tokens } from "../format.js";
import { t } from "../i18n.js";
import { rangeLabel } from "./labels.js";

import { MARK } from "../brand.js";

// 小组件 Icon 只认 svg 字符串，直接复用根图标的单色 mark。
const ICON = MARK;

// 卡片宽度按宿主最小值（KDE 300 DIP − 两侧 12）留余量，图表宽度只能写死（没有 grow）。
const MEDIUM_CHART_WIDTH = 152;
const LARGE_CHART_WIDTH = 260;

const node = (type, props, children) => {
  const out = { type, props: { ...(props || {}) } };
  const kids = (children || []).filter((child) => child);
  if (kids.length) out.children = kids;
  return out;
};

const text = (value, { size = 12, weight, color = "primary", maxLines } = {}) => {
  const props = { text: value == null ? "" : String(value), fontSize: size, color };
  if (weight) props.fontWeight = weight;
  if (maxLines) props.maxLines = maxLines;
  return { type: "Text", props };
};

const spacer = () => ({ type: "Spacer", props: {} });

// store 的 today 已经是「—」兜底，这里只防 view 缺字段。
const todayCost = (v) => (v && v.today && v.today.cost) || "—";
const todayTokens = (v) => (v && v.today && v.today.tokens) || "—";

// 头部右侧：还没同步过 / 同步中 / 同步出错 / 今日（措辞与面板底栏同一套）
function statusText(v) {
  if (!v || v.status === "idle") return t("sync.never");
  if (v.status === "loading") return t("sync.syncing");
  if (v.status === "error") return t("sync.failed");
  return t("widget.today");
}

function heading(v) {
  return node("Row", { gap: 6, alignItems: "center" }, [
    { type: "Icon", props: { svg: ICON, size: 12, color: "accent" } },
    text("Vibe Usage", { size: 12, weight: 600, maxLines: 1 }),
    spacer(),
    text(statusText(v), { size: 11, color: "secondary", maxLines: 1 }),
  ]);
}

// 今日费用（大字）+「Token」+ 今日 Token
function hero(v, size) {
  return node("Column", { gap: 2 }, [
    text(todayCost(v), { size, weight: 700, maxLines: 1 }),
    node("Row", { gap: 4, alignItems: "center" }, [
      text("Token", { size: 11, color: "secondary" }),
      text(todayTokens(v), { size: 12, weight: 600, maxLines: 1 }),
    ]),
  ]);
}

// 出错时保留上一次的值，只在底部补一行小字说明原因。
function errorLine(v) {
  if (!v || v.status !== "error") return null;
  return text(v.error || t("sync.failed"), { size: 10, color: "warning", maxLines: 1 });
}

// 面积图：points 取 v.series 的 y 值；limit 限定取末尾几个点，不传则用整条曲线。
function areaChart(v, { height, width, limit }) {
  const series = v && Array.isArray(v.series) ? v.series : [];
  const points = (limit ? series.slice(-limit) : series).map((point) =>
    point && Number.isFinite(point.y) ? point.y : 0,
  );
  if (!points.length) {
    return node("Box", { height, width }, [text("—", { size: 11, color: "secondary" })]);
  }
  return {
    type: "Chart",
    props: { type: "area", height, width, series: [{ color: "accent", points }] },
  };
}

function modelRows(v) {
  const models = v && v.dist && Array.isArray(v.dist.models) ? v.dist.models.slice(0, 3) : [];
  if (!models.length) return [text(t("widget.noModels"), { size: 11, color: "secondary" })];
  return models.map((model) =>
    node("Row", { gap: 6, alignItems: "center" }, [
      text(model.label, { size: 12, maxLines: 1 }),
      spacer(),
      text(tokens(model.tokens), { size: 12, weight: 600 }),
    ]),
  );
}

export function widget(v) {
  return { small: small(v), medium: medium(v), large: large(v) };
}

function small(v) {
  return node("Column", { gap: 4, padding: 12 }, [
    heading(v),
    spacer(),
    hero(v, 28),
    spacer(),
    errorLine(v),
  ]);
}

function medium(v) {
  return node("Column", { gap: 6, padding: 12 }, [
    heading(v),
    spacer(),
    node("Row", { gap: 16, alignItems: "end" }, [
      hero(v, 24),
      node("Column", { gap: 2, width: MEDIUM_CHART_WIDTH }, [
        areaChart(v, { height: 48, width: MEDIUM_CHART_WIDTH, limit: 7 }),
        node("Row", { gap: 4, alignItems: "center" }, [
          text(t("widget.last7d"), { size: 11, color: "secondary" }),
          spacer(),
          text("Token", { size: 11, color: "secondary" }),
        ]),
      ]),
    ]),
    errorLine(v),
    spacer(),
  ]);
}

function large(v) {
  return node("Column", { gap: 8, padding: 12 }, [
    heading(v),
    node("Row", { gap: 12, alignItems: "end" }, [
      hero(v, 30),
      spacer(),
      text(rangeLabel((v && v.range) || "today"), { size: 11, color: "secondary" }),
    ]),
    areaChart(v, { height: 64, width: LARGE_CHART_WIDTH }),
    { type: "Divider", props: { orientation: "horizontal" } },
    text(t("widget.topModels"), { size: 11, weight: 600, color: "secondary" }),
    ...modelRows(v),
    errorLine(v),
    spacer(),
  ]);
}
