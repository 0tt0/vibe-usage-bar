// 文案字典：语言跟随宿主（Metrix.Bar）显示语言。
// 初始值取 Worker 创建时的 navigator.language 快照（BCP 47），main.js 读到 $metrix.system("app.locale")
// 后由 setLang 覆盖。没有 languagechange 事件，切换系统/宿主语言后要重载看板才生效。
// 中文文案是 docs/spec-panel.md 里的规格原文，不要改措辞。

let lang = "en";
try {
  if (typeof navigator !== "undefined" && String(navigator.language || "").toLowerCase().startsWith("zh")) lang = "zh";
} catch {
  /* 没有 navigator：保持 en */
}

export const LANG = () => lang;

export function setLang(locale) {
  const tag = String(locale || "").toLowerCase();
  if (tag.startsWith("zh")) lang = "zh";
  else if (/^[a-z]{2}(-|$)/.test(tag)) lang = "en";
}

// 键名用语义化英文；{0} / {1} 是参数占位。
// 少数句式在中英里参数位置不同（「26 分钟前同步」vs「Synced 26m ago」），拆成 prefix / num / suffix 三段，
// 数字单独用 mono 排（规格 5.3），空段由调用方跳过。
const I18N = {
  zh: {
    "panel.title": "近期消耗",
    "header.web": "网页版",
    "header.rank": "排行榜",
    "footer.expand": "展开详情",
    "footer.collapse": "收起详情",
    "footer.retry": "重试",
    "footer.syncTooltip": "同步用量",

    "metric.cost": "预估费用",
    "metric.tokens": "总 Token",
    "metric.active": "活跃时长",
    "metric.short.cost": "费用",
    "metric.short.tokens": "Token",
    "metric.short.active": "活跃",
    "metric.work": "AI 工时",
    "compare.flat": "持平",

    "range.today": "今天",
    "range.24h": "24H",
    "range.7d": "7D",
    "range.30d": "30D",
    "range.90d": "90D",

    "dist.models": "模型分布",
    "dist.composition": "Token 构成",
    "dist.hostnames": "终端分布",
    "dist.sources": "工具分布",
    "dist.cost": "费用",
    "dist.cache": "缓存",
    "dist.input": "输入",
    "dist.output": "输出",
    "dist.restPrefix": "其余",
    "dist.restSuffix": "个",

    "heat.title": "活跃热力图",
    "heat.subtitle": "最近 13 周 · Token",

    "common.noData": "暂无数据",
    "common.loading": "加载中",
    "common.noOptions": "暂无选项",
    "axis.now": "现在",

    "chart.invalidKey": "API Key 无效",
    "chart.timeout": "读取超时",
    "chart.loadFailed": "读取失败",

    "sync.justNow": "刚刚同步",
    "sync.syncing": "同步中",
    "sync.failed": "同步出错",
    "sync.never": "还没同步过",
    "sync.prefix": "",
    "sync.minutesAgo": "分钟前同步",
    "sync.hoursAgo": "小时前同步",
    "sync.daysAgo": "天前同步",

    "filter.sources": "工具",
    "filter.models": "模型",
    "filter.projects": "项目",
    "filter.hostnames": "终端",
    "filter.back": "‹ 返回",
    "filter.from": "从",
    "filter.to": "到",
    "filter.apply": "应用",
    "filter.clear": "清除筛选",
    "filter.clearCustom": "清除自定义日期",

    "error.noKey": "未找到 API Key：请在设置里填写，或先在本机运行 vibe-usage 登录",
    "error.keyInvalid": "API Key 无效或已过期，请在设置里重新填写",
    "error.httpFailed": "读取用量失败（HTTP {0}）",
    "error.timeout": "读取用量超时（30 秒），请稍后重试",
    "error.unknown": "未知错误",

    "toast.noScreenshot": "当前环境不支持截图",
    "toast.noClipboard": "当前环境不支持写剪贴板",
    "toast.noSaveDialog": "当前环境不支持另存为文件",
    "toast.captureFailed": "截图失败",
    "toast.copied": "已复制面板图",
    "toast.copyFailed": "复制失败：{0}",
    "toast.saved": "已保存 {0}",
    "toast.saveFailed": "保存失败：{0}",

    "widget.today": "今日",
    "widget.noModels": "暂无模型数据",
    "widget.topModels": "Top 3 模型",
    "widget.last7d": "近 7 天",

    "tray.copyImage": "复制面板图",
    "tray.saveImage": "保存面板图",
    "tray.openWeb": "打开网页版",
    "tray.openRank": "打开排行榜",
  },
  en: {
    "panel.title": "Recent usage",
    "header.web": "Web",
    "header.rank": "Leaderboard",
    "footer.expand": "Details",
    "footer.collapse": "Hide details",
    "footer.retry": "Retry",
    "footer.syncTooltip": "Sync usage",

    "metric.cost": "Est. cost",
    "metric.tokens": "Total tokens",
    "metric.active": "Active time",
    "metric.short.cost": "Cost",
    "metric.short.tokens": "Token",
    "metric.short.active": "Active",
    "metric.work": "AI time",
    "compare.flat": "Flat",

    "range.today": "Today",
    "range.24h": "24H",
    "range.7d": "7D",
    "range.30d": "30D",
    "range.90d": "90D",

    "dist.models": "Models",
    "dist.composition": "Token mix",
    "dist.hostnames": "Devices",
    "dist.sources": "Tools",
    "dist.cost": "Cost",
    "dist.cache": "Cache",
    "dist.input": "Input",
    "dist.output": "Output",
    "dist.restPrefix": "",
    "dist.restSuffix": " more",

    "heat.title": "Activity heatmap",
    "heat.subtitle": "Last 13 weeks · Token",

    "common.noData": "No data",
    "common.loading": "Loading",
    "common.noOptions": "No options",
    "axis.now": "Now",

    "chart.invalidKey": "Invalid API key",
    "chart.timeout": "Read timed out",
    "chart.loadFailed": "Couldn't load",

    "sync.justNow": "Synced just now",
    "sync.syncing": "Syncing",
    "sync.failed": "Sync failed",
    "sync.never": "Never synced",
    "sync.prefix": "Synced ",
    "sync.minutesAgo": "m ago",
    "sync.hoursAgo": "h ago",
    "sync.daysAgo": "d ago",

    "filter.sources": "Tools",
    "filter.models": "Models",
    "filter.projects": "Projects",
    "filter.hostnames": "Devices",
    "filter.back": "‹ Back",
    "filter.from": "From",
    "filter.to": "To",
    "filter.apply": "Apply",
    "filter.clear": "Clear filters",
    "filter.clearCustom": "Clear dates",

    "error.noKey": "No API key found: set it in Settings, or run vibe-usage login on this machine first",
    "error.keyInvalid": "API key is invalid or expired, please re-enter it in Settings",
    "error.httpFailed": "Couldn't load usage (HTTP {0})",
    "error.timeout": "Loading usage timed out (30s), please try again later",
    "error.unknown": "Unknown error",

    "toast.noScreenshot": "Screenshots aren't supported here",
    "toast.noClipboard": "Writing to the clipboard isn't supported here",
    "toast.noSaveDialog": "Saving to a file isn't supported here",
    "toast.captureFailed": "Screenshot failed",
    "toast.copied": "Panel image copied",
    "toast.copyFailed": "Copy failed: {0}",
    "toast.saved": "Saved {0}",
    "toast.saveFailed": "Save failed: {0}",

    "widget.today": "Today",
    "widget.noModels": "No model data",
    "widget.topModels": "Top 3 models",
    "widget.last7d": "Last 7 days",

    "tray.copyImage": "Copy panel image",
    "tray.saveImage": "Save panel image",
    "tray.openWeb": "Open web",
    "tray.openRank": "Open leaderboard",
  },
};

export const t = (key, ...args) => {
  const text = I18N[lang][key] ?? I18N.en[key] ?? key;
  if (!args.length) return text;
  return text.replace(/\{(\d+)\}/g, (whole, index) => {
    const value = args[Number(index)];
    return value === undefined || value === null ? whole : String(value);
  });
};
