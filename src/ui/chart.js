// 全宽趋势曲线：464 × 128 曲线区 + 2pt 间隔 + 18 轴行（148）。
// 曲线本体用 Canvas 自绘（原生 Chart 无法还原末端点/刻度/精确 y 映射/渐变），
// 零线、刻度、峰值标注、轴标签用绝对定位的原生节点叠加。像素映射与插值在 chart-path.js。
// 峰值虚线已按上游删除（docs/upstream-sync.md 2.1）；峰值标注跟随峰值横坐标。

import { t } from "../i18n.js";
import { Abs, C, Center, Hairline, TX, h } from "./theme.js";
import { PLOT, curveCommands, project } from "./chart-path.js";

/* ---------------- 峰值标注 ---------------- */

// 上游 RecentUsagePlotLayout：标注带 y 2…14（11pt 字、12pt 行），曲线永不进这条带。
const LABEL_TOP = 2;
const LABEL_HEIGHT = 12;
const LABEL_EDGE = 16; // 左右各夹 16

// 标签宽度：宿主没有测量回调（没有 onGeometryChange），按 mono 11pt 的字步估——
// axisValue 产出的峰值文案（$9.4 / 15M / 48m）全是 ASCII，一个字 0.6 em。
export const peakLabelWidth = (text) => String(text == null ? "" : text).length * 11 * 0.6;

// 峰值标注矩形：文字中心对齐峰值横坐标，左右夹在 16 pt 内（上游 peakLabelFrame）。
// 坐标相对曲线区左上角。strip 的 hover 浮层要避让这个矩形，所以两边共用这一个纯函数，
// 不用模块级「本轮渲染的矩形」变量——那会受渲染顺序影响拿到上一轮的陈旧值。
export function peakLabelFrame(peak) {
  if (!peak || !peak.label) return null;
  const width = peakLabelWidth(peak.label);
  const x = Math.max(0, Math.min(1, peak.x)) * PLOT.width;
  const limit = Math.max(LABEL_EDGE, PLOT.width - LABEL_EDGE - width);
  const centered = Math.round((x - width / 2) * 10) / 10;
  return { x: Math.max(LABEL_EDGE, Math.min(limit, centered)), y: LABEL_TOP, width, height: LABEL_HEIGHT };
}

/* ---------------- 状态文案 ---------------- */

// 错误原文（可能带 HTTP 状态码）只进 tooltip，主文案保持一句人话。
// api.js 的错误消息跟着语言变，所以两种措辞都要能认出来。
function errorLabel(err) {
  const text = String(err || "");
  if (/key/i.test(text)) return t("chart.invalidKey");
  if (/超时|timed out|timeout/i.test(text)) return t("chart.timeout");
  return t("chart.loadFailed");
}

// 加载 / 淡出 / 空态 / 失败的居中提示
function busyLabel(text) {
  return Center("gap-1.5", [
    { type: "Spinner", props: { tw: `size-[12px] text-[${C.secondary}]` } },
    TX({ t: text, size: 11, color: C.secondary }),
  ]);
}

function messageLabel(text, { size = 13, color = C.secondary, tw = "", tooltip } = {}) {
  return Center("", [TX({ t: text, size, color, tw, tooltip })]);
}

// 曲线区（不含轴行）。
function Plot(v, points) {
  const faded = !!v.faded;
  const loading = v.status === "loading" && !v.hasData;
  const empty = v.status === "ready" && !v.hasData && !loading && !v.error;
  const hasCurve = points.length > 0 && !loading;

  const layers = [];

  if (hasCurve) {
    const marks = [];
    // 峰值 === null（全零 / 读不到该指标）时不画标注，也就没有孤零零的「0」
    const peak = faded ? null : peakLabelFrame(v.peak);
    if (peak) {
      marks.push(
        Abs(
          `left-[${peak.x}px] top-[${LABEL_TOP}px]`,
          TX({ t: v.peak.label, size: 11, mono: true, color: C.secondary }),
        ),
      );
    }
    const ticks = (v.axis && Array.isArray(v.axis.ticks) ? v.axis.ticks : []) || [];
    if (!faded) {
      for (const tick of ticks) {
        if (!tick || !Number.isFinite(tick.x)) continue;
        marks.push(
          Hairline({
            vertical: true,
            length: 4,
            color: C.tick,
            tw: `absolute top-[124px] left-[${Math.round(Math.max(0, Math.min(1, tick.x)) * PLOT.width)}px]`,
          }),
        );
      }
    }
    layers.push(
      h("Box", { tw: `absolute left-0 top-0 w-[${PLOT.width}px] h-[${PLOT.height}px] ${faded ? "opacity-30" : ""}` }, [
        {
          type: "Canvas",
          key: "trend",
          props: {
            width: PLOT.width + PLOT.bleed * 2,
            height: PLOT.height + PLOT.bleed * 2,
            tw: `absolute left-[-${PLOT.bleed}px] top-[-${PLOT.bleed}px]`,
            commands: curveCommands(points, PLOT.peakY),
          },
        },
        Hairline({ color: C.ink14, tw: "absolute left-0 right-0 bottom-0" }),
        ...marks,
      ]),
    );
  } else {
    // 无曲线时只画基线（加载态 8%，其余 14%）
    layers.push(Hairline({ color: loading ? C.baseline : C.ink14, tw: "absolute left-0 right-0 bottom-0" }));
  }

  if (loading || (faded && hasCurve)) layers.push(busyLabel(t("common.loading")));
  else if (empty) layers.push(messageLabel(t("common.noData")));
  else if (!hasCurve && v.error) {
    // 失败文案：11pt，最多两行、居中；完整原因在 tooltip 里
    layers.push(
      messageLabel(errorLabel(v.error), {
        size: 11,
        tw: "whitespace-normal line-clamp-2 text-center",
        tooltip: String(v.error),
      }),
    );
  }

  return h("Box", { width: PLOT.width, height: PLOT.height, tw: "relative" }, layers);
}

// 轴标签行：起点左对齐、中间刻度居中于 x·W − 40、终点右对齐。
function Axis(v, hasCurve) {
  const axis = v.axis || {};
  const ticks = Array.isArray(axis.ticks) ? axis.ticks : [];
  const end = axis.end;
  const endIsWord = typeof end === "string" && end.length > 0 && !/^\d/.test(end);
  const children = [];

  if (hasCurve && axis.start) {
    children.push(
      TX({ t: axis.start, size: 11, mono: true, color: C.secondary, tw: "absolute left-0 top-0 h-[18px] leading-[18px]" }),
    );
  }
  if (hasCurve) {
    for (const tick of ticks) {
      if (!tick || !Number.isFinite(tick.x) || !tick.label) continue;
      const x = Math.round(Math.max(0, Math.min(1, tick.x)) * PLOT.width - 40);
      children.push(
        TX({
          t: tick.label,
          size: 11,
          mono: true,
          color: C.secondary,
          tw: `absolute top-0 left-[${x}px] w-[80px] h-[18px] leading-[18px] text-center`,
        }),
      );
    }
  }
  if (hasCurve && end) {
    // 结束标签「现在 / 今天」用 11pt Medium + 主色，过去的日期用 mono + 62%
    children.push(
      endIsWord
        ? TX({ t: end, size: 11, weight: "medium", color: C.text, tw: "absolute right-0 top-0 h-[18px] leading-[18px]" })
        : TX({ t: end, size: 11, mono: true, color: C.secondary, tw: "absolute right-0 top-0 h-[18px] leading-[18px]" }),
    );
  }

  return h("Box", { width: PLOT.width, height: PLOT.axisHeight, tw: "relative" }, children);
}

// 全宽曲线列：128 曲线区 + 2 间隔 + 18 轴行 = 148。
export function Trend(v) {
  const { points } = project(v.series);
  const hasCurve = points.length > 0 && !(v.status === "loading" && !v.hasData);
  return h(
    "Column",
    { width: PLOT.width, height: PLOT.height + PLOT.axisGap + PLOT.axisHeight, gap: PLOT.axisGap, tw: "shrink-0" },
    Plot(v, points),
    Axis(v, hasCurve),
  );
}
