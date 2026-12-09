// 唯一可变状态 + 所有 setter。副作用（重算 view、重渲染、重新拉取、补热力图）由 store.js
// 通过 bindEffects 注入，这样 state.js 不 import derive / store，依赖保持单向。

import { FIGURES, readExpanded, readFigure, writeExpanded, writeFigure } from "./persist.js";

// 周期定义：文案在 i18n 的 range.*，这里只放 id（切语言后文案才是最新的）
export const RANGES = [
  { id: "today" },
  { id: "24h" },
  { id: "7d" },
  { id: "30d" },
  { id: "90d" },
];

const emptyFilters = () => ({ sources: [], models: [], projects: [], hostnames: [] });

// phase 是状态机唯一真源，view() 再映射成 UI 认的 status / faded / hasData：
//   boot 首帧未拉取 · loading 拉取中（无数据）· stale 切周期（有旧数据）· ready · empty · error
export const state = {
  range: "7d",
  phase: "boot",
  error: null,
  usage: null,
  activity: null,
  lastLoadedAt: 0,
  // 连续失败次数：告警机只看 >= 阈值那一次（成功即清零）
  failStreak: 0,
  // 最近一次失败是不是「没配置 Key」，底栏据此把「重试」换成「打开设置」
  keyMissing: false,
  // 宿主设置快照（env.inputs）：阈值告警与刘海都从这里取值，render / scheduled 各写一次
  inputs: null,
  // 阈值告警的刘海 activity：{ id, expiresAt }，由 alerts.js 在越过阈值时设置
  alertActivity: null,
  // 分享卡保存中的临时视图：{ src:"metrix-image://…" }。render() 据此把面板整块换成卡图
  card: null,
  // 分享按钮生成面板图期间置 true：头部那个位置换成 spinner，否则点下去毫无反馈
  // （截图 + 写剪贴板在 2x 下要几百毫秒）。
  sharing: false,
  // 展开态：只在模块初始化读一次存储，之后 setter 只写
  expanded: readExpanded(),
  // 曲线指标（四格数字条里选中哪一格）：同展开态，初始化读一次，之后 setter 只写
  figure: readFigure(),
  // 每张分布卡自己的 Token / 费用 口径（源码在会话内保留，不随面板打开复位）
  distMetrics: { models: "tokens", sources: "tokens", projects: "tokens", hostnames: "tokens" },
  // 小组件固定显示「今天」，与面板当前周期无关
  todayUsage: null,
  // 环比：上一周期的 usage
  prevUsage: null,
  // 热力图：最近 91 天的 usage（展开详情时才拉，缓存 6 小时）
  heatUsage: null,
  heatAt: 0,
  // 筛选：空数组表示该维度不过滤（模型筛选不影响 activity，源码同）
  filters: emptyFilters(),
  // 自定义日期：{ from:"YYYY-MM-DD", to:"YYYY-MM-DD" }；设置后 range 变 "custom"
  custom: null,
  // 筛选覆盖层是否打开
  filterOpen: false,
  // 订阅配额（quota/）：四个产品的最近一轮快照；selected 为 null 即概览态
  quotaItems: [],
  quotaStatus: "idle", // idle / loading / ready
  quotaSelected: null,
  quotaAt: 0,
  view: null,
};

// store.js 在模块初始化时注册真实实现
let effects = { commit() {}, refetch() {}, loadHeat() {}, loadQuota() {} };

export function bindEffects(next) {
  effects = next;
}

// 三个切周期入口共用：置加载态 → 重算视图 → 重新拉取
function beginQuery(patch) {
  Object.assign(state, patch);
  state.phase = state.usage ? "stale" : "loading";
  state.error = null;
  effects.commit();
  // commit 只重渲染，不会触发 scheduled：这里自己发起新周期的拉取
  effects.refetch();
}

export function setRange(id) {
  if (id === state.range || !RANGES.some(r => r.id === id)) return;
  beginQuery({ range: id });
}

export function setCustomRange(from, to) {
  if (!from || !to) return;
  const [start, end] = from <= to ? [from, to] : [to, from];
  beginQuery({ custom: { from: start, to: end }, range: "custom" });
}

export function clearCustomRange() {
  if (state.range !== "custom") return;
  beginQuery({ custom: null, range: "7d" });
}

export function toggleExpanded() {
  state.expanded = !state.expanded;
  writeExpanded(state.expanded);
  effects.commit();
  if (state.expanded) effects.loadHeat();
}

// 分享按钮的忙碌态：置 true 时头部把分享图标换成 spinner
// （截图 + 写剪贴板在 2x 下要几百毫秒，不给反馈会以为点击没生效）。
export function setSharing(on) {
  const next = Boolean(on);
  if (state.sharing === next) return;
  state.sharing = next;
  effects.commit();
}

// 点四格数字条的任一格：切曲线指标。非法 id 忽略，重复点已选中的格不重算
export function selectFigure(id) {
  if (id === state.figure || !FIGURES.includes(id)) return;
  state.figure = id;
  writeFigure(id);
  effects.commit();
}

export function toggleFilterMenu(open) {
  state.filterOpen = open === undefined ? !state.filterOpen : Boolean(open);
  effects.commit();
}

export function toggleFilter(dimension, id) {
  const list = state.filters[dimension];
  if (!list) return;
  const index = list.indexOf(id);
  if (index >= 0) list.splice(index, 1);
  else list.push(id);
  effects.commit();
}

export function clearFilters() {
  state.filters = emptyFilters();
  effects.commit();
}

export function toggleDistMetric(dimension) {
  if (!state.distMetrics[dimension]) return;
  state.distMetrics[dimension] = state.distMetrics[dimension] === "tokens" ? "cost" : "tokens";
  effects.commit();
}

// 概览 / 单品切换：再点同一个产品回到概览（设计规格 §1）
export function selectQuota(id) {
  state.quotaSelected = id && id !== state.quotaSelected ? id : null;
  effects.commit();
}

// 重试胶囊 / 「刷新额度」图标：绕过 5 分钟 TTL 强制重读
export function retryQuota() {
  effects.loadQuota(true);
}
