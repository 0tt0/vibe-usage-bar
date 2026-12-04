// 配额显示模型：把数据层的 ProviderUsage[] 折成 UI 直接可画的结构（文案已按当前语言翻译）。
// 这里也是设计规格里所有阈值/取整/措辞的唯一出口：
//   · 取整：0 保留、0<v<1 写「<1」、used≥99.5 写「>99」、其余 round()
//   · 阈值：remaining<10 红；已过 15% 才出预测、才判琥珀；提前 ≥15min 用完且（remaining<10 或 eta≤1h）红；lag>5 琥珀
//   · 措辞：超额 N% / 余量 N% / 进度正常 / 已用完 / 够了 / 够用到重置 / 约 N 后用完
//   · 重置时间：<24h 写 HH:mm，否则写「N天后」

import { t } from "../i18n.js";
import { formatter, parts } from "../tz.js";
import { forecast, isTrendable, sortByUrgency } from "./history.js";

const QUOTA_MODE = { used: "used", remaining: "remaining" };

// 周期过了 15% 才出预测（文案 +「预计」刻度），也才可能判琥珀（规格 §3）
const FORECAST_MIN_ELAPSED = 0.15;

/** 百分比取整（设计规格 §3）。 */
function percentText(value) {
  if (!Number.isFinite(value)) return "—";
  if (value === 0) return "0";
  if (value > 0 && value < 1) return "<1";
  if (value >= 99.5 && value < 100) return ">99";
  return String(Math.round(value));
}

/** 窗口标签：有 name 用 name（Opus / Code review / 2.5-pro），否则用 span（5h / 7d / 30m）。 */
function windowLabel(window) {
  if (window.name) return window.name;
  if (typeof window.span === "number" && window.span > 0) {
    const minutes = window.span / 60e3;
    if (minutes < 60) return `${Math.round(minutes)}m`;
    const hours = minutes / 60;
    if (hours < 24) return `${Math.round(hours)}h`;
    return `${Math.round(hours / 24)}d`;
  }
  return t("quota.window.quota");
}

// 预计用完的间隔：<1h 取分钟、<24h 取小时、否则取天（ModernQuotaCard.swift:51-66）
function durationText(ms) {
  const minutes = Math.max(1, Math.round(ms / 60e3));
  if (minutes < 60) return t("quota.duration.minutes", minutes);
  const hours = Math.round(minutes / 60);
  if (hours < 24) return t("quota.duration.hours", hours);
  return t("quota.duration.days", Math.round(hours / 24));
}

// 重置时刻 HH:mm（两位数小时，与规格的「17:10」一致；format.clockLabel 去掉了前导零）
function hourMinute(ts, tz) {
  const p = parts(new Date(ts), formatter("quotaReset", tz, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }));
  return `${p.hour}:${p.minute}`;
}

/** 重置时间：<24h 写 HH:mm，否则「N天后」。expired 表示已过重置点。 */
function resetText(resetsAt, now, tz) {
  if (!Number.isFinite(resetsAt)) return null;
  const left = resetsAt - now;
  if (left <= 0) return { kind: "expired", text: t("quota.reset.done") };
  if (left < 86400e3) return { kind: "clock", text: hourMinute(resetsAt, tz) };
  return { kind: "days", text: t("quota.reset.days", Math.ceil(left / 86400e3)) };
}

// 一个窗口的完整显示数据：模式决定每个数字给 used 还是 remaining，
// 但「超额/余量」永远按进度差（lag）算，与模式无关。
function windowView(item, window, { now, tz, mode }) {
  const fc = forecast(item.id, window, now);
  const trendable = isTrendable(window, now);
  const start = trendable ? window.resetsAt - window.span : undefined;
  const elapsedRatio = trendable ? Math.max(0, Math.min(1, (now - start) / window.span)) : 0;
  const lag = trendable ? window.used - elapsedRatio * 100 : 0;
  const remaining = 100 - window.used;
  const hasForecast = trendable && elapsedRatio >= FORECAST_MIN_ELAPSED;

  let level = "calm";
  if (window.used >= 99.5) level = "urgent";
  else if (remaining < 10) level = "urgent";
  else if (hasForecast) {
    if (fc && fc.runsOutAt) {
      const eta = fc.runsOutAt - now;
      const early = window.resetsAt - fc.runsOutAt; // 提前多久耗尽
      if (early >= 15 * 60e3 && eta <= 3600e3) level = "urgent";
      else if (lag > 5) level = "brisk";
    } else if (lag > 5) level = "brisk";
  }

  let comment;
  if (window.used >= 99.5) comment = t("quota.comment.exhausted");
  else if (lag > 5) comment = t("quota.comment.over", percentText(lag));
  else if (lag < -5) comment = t("quota.comment.spare", percentText(-lag));
  else comment = t("quota.comment.onTrack");
  // 颜色只由等级决定：红 = 快用完，琥珀 = 偏快，其余中性（阈值见文件头）
  const tone = level === "urgent" ? "danger" : level === "brisk" ? "warning" : "muted";

  // 预测文案：撑不到重置写「约 N 后用完」，否则「够用到重置」
  let forecastText = t("quota.comment.lasts");
  if (hasForecast && fc && fc.runsOutAt) forecastText = t("quota.comment.runsOut", durationText(fc.runsOutAt - now));

  const value = mode === QUOTA_MODE.remaining ? remaining : window.used;
  return {
    // 键必须把 span 与 name 都用上：Claude 的 seven_day / seven_day_opus 只差 name
    key: `${item.id}:${window.span ?? ""}:${window.name ?? window.key ?? ""}`,
    label: windowLabel(window),
    span: window.span,
    used: window.used,
    remaining,
    valueText: percentText(value),
    level,
    comment: { text: comment, tone },
    forecast: forecastText,
    reset: resetText(window.resetsAt, now, tz),
    // 悬停补充：窗口时长 + 重置时刻（这一行本身只放得下标签、百分比、预测、重置）
    tooltip: [
      windowLabel(window),
      Number.isFinite(window.span) ? t("quota.windowLen", durationText(window.span)) : "",
      window.resetsAt ? t("quota.resetAt", hourMinute(window.resetsAt, tz)) : "",
    ].filter(Boolean).join(" · "),
    trendable,
    atReset: hasForecast && fc ? fc.atReset : undefined,
  };
}

function chipsFor(windows, limit = 2) {
  // 概览行的 chip：短的窗口在前（5h 7d），没有 span 的按 used 降序排
  const sorted = windows.slice().sort((a, b) => {
    const av = typeof a.span === "number" ? a.span : Number.POSITIVE_INFINITY;
    const bv = typeof b.span === "number" ? b.span : Number.POSITIVE_INFINITY;
    return av - bv || b.used - a.used;
  });
  return sorted.slice(0, limit);
}

/**
 * @param {import("./types.js").ProviderUsage[]} items
 * @param {{selected?: string|null, status?: string, mode?: string, tz: string, now?: number}} options
 */
export function quotaView(items = [], options = {}) {
  const now = options.now || Date.now();
  const tz = options.tz;
  const mode = options.mode === QUOTA_MODE.remaining ? QUOTA_MODE.remaining : QUOTA_MODE.used;
  const status = options.status || "idle";
  const selected = options.selected || null;

  const views = items.map((item) => {
    const windows = item.windows || [];
    const windowViews = windows.map((window) => windowView(item, window, { now, tz, mode }));
    // 行内/环上取最紧急的窗口：满额 → 最早用完 → used 最高（sortByUrgency 保留 index 字段）
    const ordered = sortByUrgency(
      windows.map((window, index) => ({ item, window, index })),
      now,
    );
    const primary = ordered.length ? windowViews[ordered[0].index] : null;

    let level = "none";
    if (item.status === "ok" && windowViews.length) {
      level = "calm";
      if (windowViews.some((view) => view.level === "urgent")) level = "urgent";
      else if (windowViews.some((view) => view.level === "brisk")) level = "brisk";
    }

    const chips = chipsFor(windowViews).map((view) => ({ label: view.label, pct: view.valueText }));
    return {
      id: item.id,
      name: item.name,
      plan: item.plan || "",
      url: item.url || "",
      status: item.status,
      extras: item.extras || [],
      windows: windowViews,
      chips,
      primary,
      level,
      // 圆按钮：进度弧取最紧急窗口的 used；取不到数据画白点；额度用尽画 12 点红点
      arc: primary ? (mode === QUOTA_MODE.remaining ? primary.remaining : primary.used) : null,
      full: Boolean(primary && primary.used >= 99.5),
      whiteDot: item.status === "missing" || item.status === "error",
      message: messageFor(item, status),
      selected: item.id === selected,
    };
  });

  // 上游口径：total = 已启用订阅数（= 我们列出的产品数），attention = 红/琥珀计数；
  // 行序按 tone 排序（红 → 琥珀 → 中性），同级保留固定顺序。
  const withData = views.filter((view) => view.status === "ok");
  const urgent = views.filter((view) => view.level === "urgent").length;
  const brisk = views.filter((view) => view.level === "brisk").length;
  const rank = { urgent: 2, brisk: 1, neutral: 0 };
  views.sort((a, b) => (rank[b.level] || 0) - (rank[a.level] || 0));

  return {
    status,
    mode,
    selected: views.some((view) => view.id === selected) ? selected : null,
    items: views,
    counts: { total: views.length, attention: urgent + brisk, urgent, brisk },
    hasData: withData.length > 0,
    hasError: views.some((view) => view.status === "error"),
    error: views.find((view) => view.status === "error") || null,
  };
}

// 读不到数据时的文案：未登录 / 上限文案 / 失败原因 + 操作提示
function messageFor(item, status) {
  if (status === "idle" || status === "loading") {
    return item.status === "ok" ? null : { kind: "loading", title: t("quota.loading"), hint: "", retry: false };
  }
  if (item.status === "ok") return null;
  if (item.status === "missing") {
    const errorKey = item.error && item.error.key;
    const title = errorKey === "quota.error.noCred" ? t("quota.login", item.name) : t(errorKey, ...(item.error.args || []));
    return {
      kind: "missing",
      title,
      hint: item.hint ? t(item.hint.key) : "",
      retry: false,
    };
  }
  return {
    kind: "error",
    title: t("quota.unavailable"),
    reason: item.error ? t(item.error.key, ...(item.error.args || [])) : "",
    hint: item.hint ? t(item.hint.key) : "",
    retry: true,
  };
}
