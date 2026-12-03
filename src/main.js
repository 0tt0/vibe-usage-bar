// Worker 入口：定时刷新 + 拉取式渲染 + 事件。
// 面板在 ui/panel.js，小组件在 ui/widget.js，菜单栏与右键菜单在 ui/tray.js。

import { appLocale } from "./host.js";
import { setLang } from "./i18n.js";
import { reload, state, view } from "./store.js";
import { panel } from "./ui/panel.js";
import { widget } from "./ui/widget.js";
import { trayContentSupported, trayMenu, trayOutput } from "./ui/tray.js";
import { copyPanel, savePanel } from "./share.js";

const openURL = url => {
  if (typeof $metrix !== "undefined" && $metrix && typeof $metrix.openURL === "function") $metrix.openURL(url);
};

const actions = {
  refresh: () => reload(),
  openWeb: () => openURL("https://vibefriends.com/usage"),
  openRank: () => openURL("https://vibefriends.com/usage/rank"),
  copyImage: () => copyPanel(),
  saveImage: () => savePanel(),
};

export default {
  async scheduled(env) {
    // 语言要在 view() 之前定下来：读宿主的 app.locale，失败沿用 navigator.language
    setLang(await appLocale());
    // render() 是同步的，菜单栏 content 的支持情况要先探测好
    await trayContentSupported();
    await reload(env);
  },

  render(env) {
    const v = view();
    const format = (env && env.inputs && env.inputs.trayFormat) || "both";
    return {
      tray: { ...trayOutput(v, format), menu: trayMenu(v, actions) },
      panel: panel(env),
      widget: widget(v),
    };
  },

  event(name, payload) {
    // 面板展开时，距上次读取超过 60 秒就补拉一次（与官方面板一致）
    if (name === "lifecycle" && payload && payload.type === "expand") {
      if (!state.lastLoadedAt || Date.now() - state.lastLoadedAt > 60e3) reload();
    }
  },
};
