// 阈值告警机：今日花费 / 今日 Token 越过阈值、同步连续失败 N 次。
// 只在「状态变化」时发一条原生通知：越过时发，回落（或成功）后复位，下次再越才重新发。
// tag 复用自己的旧通知（不堆叠），group 归到同一组；点击打开面板并切到提醒对应的区间。
// 阈值来自 inputs 的 number 字段（type="number"），留空即 null → 不提醒（向后兼容）。

import { money, tokens } from "./format.js";
import { canIUse, invalidate, openPanel } from "./host.js";
import { t } from "./i18n.js";
import { setRange, state, view } from "./store.js";

const GROUP = "vibe-usage";
const SYNC_FAIL_LIMIT = 3;
// 刘海 activity 上限 8 小时；告警只在半小时内占岛，随后自动让位
const ACTIVITY_MS = 30 * 60e3;
const TAGS = { cost: "cost-alert", tokens: "token-alert", sync: "sync-failed" };

// 上次是否已越过：true → 已经提醒过，只有回落后再越线才重新发。
// 必须落盘并按天重置：宿主重建 Worker（重装/重载/重启）后内存状态会丢，
// 若当天花费仍在阈值上，会再提醒一次，与 README「越线只通知一次」不符。
const OVER_KEY = "vibe-usage:v1:over";
const today = () => new Date().toISOString().slice(0, 10);

function loadOver() {
  try {
    const raw = JSON.parse(localStorage.getItem(OVER_KEY));
    if (raw && raw.date === today()) return { cost: !!raw.cost, tokens: !!raw.tokens, sync: !!raw.sync };
  } catch { /* 读不到就从头算 */ }
  return { cost: false, tokens: false, sync: false };
}

function saveOver() {
  try { localStorage.setItem(OVER_KEY, JSON.stringify({ date: today(), ...over })); } catch { /* 忽略 */ }
}

const over = loadOver();

let supported = false;

// notification 是可选能力：scheduled 里探测一次（Notification 构造需要 apis="notification"）
export async function detectNotification() {
  supported = typeof Notification === "function" && (await canIUse("notification"));
  return supported;
}

// inputs 的 number 字段：清空后是 null，非法值按「不提醒」处理
function threshold(name) {
  const raw = state.inputs ? state.inputs[name] : null;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

// 返回 true 表示「这一轮刚越过」（状态变化），false 表示没变 / 已回落
function crossing(key, limit, value) {
  const on = limit > 0 && value >= limit;
  const changed = on && !over[key];
  if (over[key] !== on) {
    over[key] = on;
    saveOver();
  }
  return changed;
}

function notify(tag, subtitle, body, { range = null, activity = false } = {}) {
  if (supported) {
    try {
      const note = new Notification(t("alert.title"), { subtitle, body, tag, group: GROUP });
      note.onclick = () => openAlert({ range });
    } catch {
      // 宿主拒绝（未授权 / 平台不支持）时静默，下一轮状态机继续工作
    }
  }
  // 阈值告警顺带占用刘海：新 id 才算一次新 activity，同一 id 不会续期
  if (activity) state.alertActivity = { id: `${tag}:${Date.now()}`, expiresAt: Date.now() + ACTIVITY_MS };
  invalidate();
}

function openAlert({ range }) {
  if (range) setRange(range);
  openPanel();
  invalidate();
}

// scheduled 在 reload() 之后调用：此时 view().today 已是本次同步的今日总量
export function syncAlerts() {
  const today = view().today;
  const costLimit = threshold("costAlert");
  const tokenLimit = threshold("tokenAlert");

  if (crossing("cost", costLimit, today.costValue)) {
    notify(TAGS.cost, t("alert.cost.title"), t("alert.cost.body", money(today.costValue), money(costLimit)), {
      range: "today",
      activity: true,
    });
  }
  if (crossing("tokens", tokenLimit, today.tokenValue)) {
    notify(TAGS.tokens, t("alert.tokens.title"), t("alert.tokens.body", tokens(today.tokenValue), tokens(tokenLimit)), {
      range: "today",
      activity: true,
    });
  }
  if (crossing("sync", SYNC_FAIL_LIMIT, state.failStreak)) {
    const detail = state.error || t("chart.loadFailed");
    notify(TAGS.sync, t("alert.sync.title"), t("alert.sync.body", String(state.failStreak), detail), { range: null });
  }
}

// 通知点击也可能只以 event("system", {type:"notification.click"}) 送达（旧实例已被关闭时）
export function handleNotificationClick(tag) {
  const alert = Object.keys(TAGS).find((key) => TAGS[key] === tag);
  if (!alert) return false;
  openAlert({ range: alert === "sync" ? null : "today" });
  return true;
}
