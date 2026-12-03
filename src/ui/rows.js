// 分布卡的数据规则（纯函数）：按口径取值、过滤 0、降序（并列按名称）、
// 前 3 + 「其余 N 个」聚合，以及金额 / Token / 百分比 / 单位文案。
// 布局在 theme.MetricRow，环在 ring.js，这里不碰节点。

import { money, tokens } from "../format.js";
import { t } from "../i18n.js";
import { C } from "./theme.js";

const LIST_MAX = 4; // 卡片内最多 4 行

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

// 卡片当前口径：可切换的维度看 distMetrics，Token 构成固定 Token。
export const metricOf = (v, dim) =>
  dim.switchable ? ((v.distMetrics && v.distMetrics[dim.id]) === "cost" ? "cost" : "tokens") : "tokens";

// 按当前口径取值、降序（并列按名称升序）、重算占比。
// Token 构成：固定 3 行、固定顺序，不排序不过滤。
export function buildList(v, dim, metric) {
  const raw = (v.dist && Array.isArray(v.dist[dim.id]) ? v.dist[dim.id] : []).map((item) => ({
    label: item && item.label != null ? String(item.label) : "",
    tokens: num(item && item.tokens),
    cost: num(item && item.cost),
  }));
  if (dim.fixed) {
    const total = raw.reduce((sum, item) => sum + item.tokens, 0);
    return raw.map((item) => ({
      label: item.label,
      value: item.tokens,
      share: total > 0 ? item.tokens / total : 0,
    }));
  }
  const value = (item) => (metric === "cost" ? item.cost : item.tokens);
  const list = raw
    .filter((item) => value(item) > 0)
    .map((item) => ({ label: item.label, value: value(item) }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
  const total = list.reduce((sum, item) => sum + item.value, 0);
  return list.map((item) => ({ ...item, share: total > 0 ? item.value / total : 0 }));
}

// 前 3 名 + 「其余 N 个」（总数 ≥ 5 时）；总数 ≤ 4 全部列出。
export function displayRows(list) {
  if (list.length <= LIST_MAX) {
    return list.map((item, i) => ({ ...item, color: C.rank[Math.min(i, C.rank.length - 1)] }));
  }
  const head = list.slice(0, 3).map((item, i) => ({ ...item, color: C.rank[i] }));
  const tail = list.slice(3);
  return [
    ...head,
    {
      label: "",
      rest: tail.length,
      value: tail.reduce((sum, item) => sum + item.value, 0),
      share: tail.reduce((sum, item) => sum + item.share, 0),
      color: C.rank[C.rank.length - 1],
    },
  ];
}

export const fmtValue = (value, metric) => (metric === "cost" ? money(value) : tokens(value));

// 环心：Token 用紧凑形式；费用沿用大数字规则（≥ $100 去掉分位，$0 不写小数）。
export function fmtCenter(total, metric) {
  if (metric !== "cost") return tokens(total);
  if (!(total > 0)) return "$0";
  return total >= 100 ? `$${Math.round(total)}` : money(total);
}

export function fmtShare(share) {
  const safe = Math.max(0, num(share));
  const pct = Math.round(safe * 100);
  if (pct === 0 && safe > 0) return "<1%";
  return `${pct}%`;
}

export const unitLabel = (metric) => t(metric === "cost" ? "metric.short.cost" : "metric.short.tokens");
