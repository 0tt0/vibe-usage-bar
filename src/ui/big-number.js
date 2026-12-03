// 卡片左列（160 × 148）：大数字 44 + 指标标签 18 → Spacer → 三行小统计 18。
// 大数字是三段共用 first baseline 的 22/44/22；Row 不支持 baseline，所以用 alignItems:end
// 再按两种字号的 descent 差补偿（AGENTS.md「Row 不支持 items-baseline」）。

import { t } from "../i18n.js";
import { cycleBigMetric } from "../store.js";
import { C, L, TX, h } from "./theme.js";
import { METRICS, metricId } from "./labels.js";

function BigNumber(v, { loading, dim }) {
  if (loading) {
    return h("Row", { height: 44, alignItems: "end" }, [
      h("Box", { width: 108, height: 32, radius: 6, marginBottom: 5, tw: `bg-[${C.placeholder}]` }),
    ]);
  }
  const big = (v[metricId()] && v[metricId()].big) || null;
  const cSymbol = dim ? C.empty : C.tertiary;
  const cInt = dim ? C.empty : C.text;
  const cFrac = dim ? C.empty : C.secondary;

  if (!big) {
    return h("Row", { height: 44, alignItems: "end" }, [
      TX({ t: "—", size: 44, color: cInt, tw: "leading-none" }),
    ]);
  }

  // 三段共用 baseline：$ 22pt 50%、整数 44pt 100%、小数/单位 22pt 62%。
  const parts = [];
  if (big.symbol) {
    parts.push(TX({ t: String(big.symbol), size: 22, mono: true, color: cSymbol, tw: "leading-none -mr-[3px] mb-[7px]" }));
  }
  if (big.int !== undefined && big.int !== "") {
    parts.push(TX({ t: String(big.int), size: 44, mono: true, color: cInt, tracking: -2.64, tw: "leading-none" }));
  }
  if (big.frac) {
    const isCents = String(big.frac).startsWith(".");
    parts.push(
      TX({
        t: String(big.frac),
        size: 22,
        mono: true,
        color: cFrac,
        tracking: isCents ? -1.1 : undefined,
        tw: `leading-none mb-[7px] ${isCents ? "-ml-[3px]" : "pl-[2px]"}`,
      }),
    );
  }

  return h("Row", { height: 44, alignItems: "end", onClick: cycleBigMetric }, parts);
}

// 一行小统计：标签列 36（「AI 工时」故意溢出半点到 10pt 间隙里）+ 13pt mono 数值。
function StatRow({ label, value, loading, dim, blockWidth }) {
  const labelCell = TX({ t: label, size: 11, color: C.secondary, tw: "min-w-[36px]" });
  const valueCell = loading
    ? h("Box", { width: blockWidth, height: 10, radius: 3, tw: `bg-[${C.placeholder}]` })
    : TX({ t: value, size: 13, mono: true, weight: "medium", color: dim ? C.secondary : C.text });
  return h("Row", { height: 18, gap: 10, alignItems: "center" }, [labelCell, valueCell]);
}

// 「预估费用」标签行（高 18）：标签后面紧跟环比，避免右对齐到 160 列宽时
// 视觉上贴到曲线区、被误读成曲线标注。
// 环比只在大数字是费用口径时出现——Token / 活跃的百分比会读成同口径变化。
function MetricLabel(v, { loading }) {
  const compare = !loading && metricId() === "cost" ? v.compare : null;
  const color = compare && compare.direction === "up" ? C.red : C.secondary;
  const label = t(METRICS[metricId()]);
  return h("Row", { height: 18, gap: 8, alignItems: "center" }, [
    TX({ t: label, size: 11, color: C.secondary }),
    compare && compare.text ? TX({ t: compare.text, size: 11, color }) : null,
  ]);
}

export function Numbers(v) {
  const loading = v.status === "loading" && !v.hasData;
  const dim = !v.hasData && !loading; // 空态：数字统一 30%
  const rows = Array.isArray(v.rows) ? v.rows : [];
  const stats = rows.map((r, i) =>
    StatRow({ label: r.label, value: r.value, loading, dim, blockWidth: i === 0 ? 50 : 42 }),
  );
  return h(
    "Column",
    {
      width: L.leadingColumnWidth,
      height: L.cardBodyHeight,
      gap: 0,
      tw: v.faded ? "opacity-[0.38]" : "", // 切周期时数字列淡化
    },
    [BigNumber(v, { loading, dim }), MetricLabel(v, { loading }), { type: "Spacer" }, ...stats],
  );
}
