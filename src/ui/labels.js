// 面板文案与派生小工具：指标标签、周期标签、自定义区间、筛选计数、同步状态措辞、外链地址。
// 只读 store 的 state / view，不 import theme —— 小组件（widget.js）也要用同一套文案。
// 所有文案经 i18n 的 t() 取，语言在 scheduled 里由宿主 app.locale 决定。

import { t } from "../i18n.js";
import { state } from "../store.js";

// 外链地址：头部两个入口与右键菜单指向同一处。
export const LINKS = {
  web: "https://vibefriends.com/usage",
  rank: "https://vibefriends.com/usage/rank",
};

// 大数字当前指标 → 标签 key（规格 3.3）
export const METRICS = {
  cost: "metric.cost",
  tokens: "metric.tokens",
  active: "metric.active",
};

export const metricId = () => (METRICS[state.bigMetric] ? state.bigMetric : "cost");

// 周期 chip / 菜单文案（同一份 key，面板与右键菜单共用）
export const rangeLabel = (id) => t(`range.${id}`);

// 自定义区间 chip 文案：MM/DD–MM/DD（与源码一致，不带年份、不补前导零）
export function customLabel(custom) {
  const mmdd = (date) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || ""));
    return m ? `${Number(m[2])}/${Number(m[3])}` : "";
  };
  const from = mmdd(custom && custom.from);
  const to = mmdd(custom && custom.to);
  return from && to ? `${from}–${to}` : "";
}

// 生效筛选数量（四个维度求和），用于筛选按钮上的数字
export function filterCount(v) {
  const filters = v.filters || {};
  return ["sources", "models", "projects", "hostnames"].reduce(
    (sum, key) => sum + (Array.isArray(filters[key]) ? filters[key].length : 0),
    0,
  );
}

const AGO_KEY = { minute: "sync.minutesAgo", hour: "sync.hoursAgo", day: "sync.daysAgo" };

// 同步状态的文案唯一出口（面板底栏 / 小组件共用）：
// 刚刚同步 / N 分钟前同步 / N 小时前同步 / N 天前同步 / 同步中 / 同步出错 / 还没同步过。
// store 只给 kind + 相对时间的数字与单位，措辞在这里定。
// 中英的参数位置不同（「26 分钟前同步」/「Synced 26m ago」），所以拆成 prefix / num / suffix 三段，
// 数字单独用 mono 排（规格 5.3），空段渲染方跳过。
export function syncLabel(sync) {
  const kind = (sync && sync.kind) || "never";
  if (kind === "syncing") return { kind, prefix: "", num: "", suffix: t("sync.syncing"), detail: "" };
  if (kind === "error") {
    return { kind, prefix: "", num: "", suffix: t("sync.failed"), detail: (sync && sync.detail) || "" };
  }
  if (kind !== "ok") return { kind: "never", prefix: "", num: "", suffix: t("sync.never"), detail: "" };
  // ok 但没有数字：不到 60 秒（刚刚同步）
  if (!sync.num) return { kind, prefix: "", num: "", suffix: t("sync.justNow"), detail: "" };
  return { kind, prefix: t("sync.prefix"), num: sync.num, suffix: t(AGO_KEY[sync.unit] || "sync.minutesAgo"), detail: "" };
}
