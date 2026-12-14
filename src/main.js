// Worker 入口：定时刷新 + 拉取式渲染 + 事件。
// 面板在 ui/panel.js，小组件在 ui/widget.js，菜单栏与右键菜单在 ui/tray.js，刘海在 ui/notch.js，
// 阈值告警在 alerts.js。

import { consumeReset } from "./reset-deadline.js";
import { detectNotification, handleNotificationClick, syncAlerts } from "./alerts.js";
import { appLocale, appearance, detectSettingsOpen, invalidate } from "./host.js";
import { setLang } from "./i18n.js";
import { rebuildView, reload, reloadQuota, state, view } from "./store.js";
import { setTheme } from "./ui/theme.js";
import { notchOutput, notchSupported } from "./ui/notch.js";
import { panel } from "./ui/panel.js";
import { widget } from "./ui/widget.js";
import { trayContentSupported, trayMenu, trayOutput } from "./ui/tray.js";
import { copyPanel, saveCard, savePanel } from "./share.js";

const openURL = url => {
  if (typeof $metrix !== "undefined" && $metrix && typeof $metrix.openURL === "function") $metrix.openURL(url);
};

const actions = {
  refresh: () => reload(),
  openWeb: () => openURL("https://vibefriends.com/usage"),
  openRank: () => openURL("https://vibefriends.com/usage/rank"),
  copyImage: () => copyPanel(),
  saveImage: () => savePanel(),
  saveCard: () => saveCard(),
};

// 可选能力都要在 render 之前探测好：render 是同步的
// 配额显示口径（已用/剩余）属于 view() 的输入：值变了要重算，否则要等下一次 scheduled。
const readInputs = env => {
  if (!env || !env.inputs) return;
  const previous = state.inputs;
  state.inputs = env.inputs;
  if (previous && Boolean(previous.quotaRemaining) !== Boolean(env.inputs.quotaRemaining)) rebuildView();
};

export default {
  async scheduled(env) {
    // 语言要在 view() 之前定下来：读宿主的 app.locale，失败沿用 navigator.language
    setLang(await appLocale());
    readInputs(env);
    await Promise.all([trayContentSupported(), notchSupported(), detectNotification(), detectSettingsOpen()]);
    // 配额与用量并行：两者互不依赖，串行会让 15s 预算多出一轮 RTT
    await Promise.all([reload(env), reloadQuota()]);
    // 告警机只看状态变化：同一轮里连发两条也只会各发一次
    syncAlerts();
  },

  render(env) {
    // 外观先定下来：render 里所有 C.* 都在建树时求值，色板晚一步就还是上一轮的
    setTheme(appearance());
    // 改设置后立即生效，不必等下一轮 scheduled
    readInputs(env);
    const v = view();
    const format = (env && env.inputs && env.inputs.trayFormat) || "both";
    const notch = notchOutput(v);
    return {
      tray: { ...trayOutput(v, format), menu: trayMenu(v, actions) },
      panel: panel(env),
      widget: widget(v),
      ...(notch ? { notch } : {}),
    };
  },

  event(name, payload) {
    if (name === "deadline" && consumeReset(payload?.id)) return reloadQuota(true);
    // 通知点击：旧实例已被关闭时只有系统事件送达，按 tag 还原同一个动作
    if (name === "system" && payload && payload.type === "notification.click") {
      handleNotificationClick(payload.tag);
      return;
    }
    // 菜单栏 / 面板 / 刘海 / 小组件的消费需求变化 → 重取树
    if (name === "outputs") {
      invalidate();
      return;
    }
    // 面板展开时，距上次读取超过 60 秒就补拉一次（与官方面板一致）
    if (name === "lifecycle" && payload && payload.type === "expand") {
      if (!state.lastLoadedAt || Date.now() - state.lastLoadedAt > 60e3) reload();
      // 配额自带 5 分钟 TTL：这里无条件调，未过期时是空操作
      void reloadQuota();
    }
  },
};
