// 订阅配额的数据模型（无 TS，用 JSDoc 表达契约）。
// 字段照搬 aiusage.bar 的 src/types.ts，只保留本看板用到的那部分：
//   Window       一个额度窗口（5h / 7d / 按模型的桶）
//   ExtraMetric  无量纲指标（积分、余额）
//   ProviderUsage 一个产品一次读取的完整结果
//
// 与 aiusage 的唯一差异：`error` / `hint` 存的是 i18n key（{ key, args }）而不是成品文案。
// 本看板中英双语，语言在 render 期由宿主 app.locale 决定，把译文烙进状态会在切语言后失真。

export const HOUR = 3600e3;
export const DAY = 86400e3;

/**
 * @typedef {Object} Window
 * @property {string=} key   同 span/name 都缺时的兜底标识（如 codex 的 "main:18000"）
 * @property {number=} span  窗口时长 ms；缺省表示这不是时间窗（Gemini 的按模型桶），不可预测
 * @property {string=} name  模型/功能名（Opus、Code review、gemini-2.5-pro）
 * @property {number} used   已用百分比 0–100，永远是 used 语义（Gemini 由 1−remainingFraction 反算）
 * @property {number=} resetsAt 重置时间戳 ms
 * @property {string=} detail          "$3.00 / $10.00"
 * @property {string=} remainingDetail "剩余 / 上限"
 */

/**
 * @typedef {Object} ExtraMetric
 * @property {string} id
 * @property {string} label      文案 key（如 quota.extra.credits）
 * @property {string} value      已格式化的值（"∞"、"1,280"）
 * @property {string=} remainingValue 显示剩余时替换 value
 * @property {number=} used      有上限时给进度条用 0–100
 * @property {"accent"|"warning"|"danger"|"muted"=} tone
 * @property {boolean=} summary  该产品的主余额（无百分比窗口时兜底显示）
 */

/**
 * @typedef {Object} ProviderStatus
 * @property {"ok"|"error"|"missing"|"loading"} status
 */

/**
 * @typedef {Object} ProviderUsage
 * @property {string} id        "claude" | "codex" | "gemini" | "grok" | "cursor"
 * @property {"builtin"|"relay"} kind
 * @property {string} name      显示名（品牌名，不翻译）
 * @property {"ok"|"error"|"missing"|"loading"} status
 * @property {string=} plan     套餐（Pro / Max / Plus …）
 * @property {string=} url      点击跳转的用量页
 * @property {Window[]} windows
 * @property {ExtraMetric[]=} extras
 * @property {{key: string, args?: any[]}=} error
 * @property {{key: string, args?: any[]}=} hint
 * @property {number=} updatedAt 最近一次成功抓取的时间戳
 */

/**
 * @typedef {Object} QuotaHistoryPoint
 * @property {number} t    采样时间戳 ms
 * @property {number} used 已用百分比
 */

/**
 * @typedef {Object} Forecast
 * @property {boolean} full           已经用满
 * @property {number} rate            每分钟百分点（0 表示样本不足，不预测）
 * @property {number=} runsOutAt      预计用完时间戳（早于 resetsAt 才给）
 * @property {number} atReset         按当前速度到重置时的已用百分比（0–100）
 */

/** 产品清单：五个内置产品（cursor 是占位，取不到本机凭据）。 */
export const PROVIDER_IDS = ["claude", "codex", "gemini", "grok", "cursor"];

/** 品牌名不翻译。 */
export const PROVIDER_NAMES = {
  claude: "Claude",
  codex: "Codex",
  gemini: "Gemini",
  grok: "Grok",
  cursor: "Cursor",
};

/** 各产品用量页（行点击跳转）。 */
export const PROVIDER_URLS = {
  claude: "https://claude.ai/settings/usage",
  codex: "https://chatgpt.com/settings/usage?tab=overview",
  gemini: "https://gemini.google.com",
  grok: "https://grok.com",
  cursor: "https://cursor.com/settings",
};

/** 未登录时的操作提示（i18n key）。 */
export const PROVIDER_HINTS = {
  claude: "quota.hint.claude",
  codex: "quota.hint.codex",
  gemini: "quota.hint.gemini",
  grok: "quota.hint.grok",
  cursor: "quota.hint.cursor",
};
