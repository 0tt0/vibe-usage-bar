// 配额数据层的网络与纯函数工具。
// fetchWithTimeout 照 aiusage 的 shared/http.ts：超时覆盖到正文读取，避免收到响应头后无限等待。
// 数值归一（asNumber / asTime / clampPct / parseWindowSpan）同样照搬，语义见各函数注释。

/** 带 i18n key 的错误：状态里存 key，渲染期再翻译（见 types.js 顶部说明）。 */
export class QuotaError extends Error {
  /**
   * @param {string} key   i18n key
   * @param {any[]} [args] t() 的参数
   * @param {{missing?: boolean, status?: number}} [extra] missing=true → 未配置凭据（卡片显示「未登录」）
   */
  constructor(key, args = [], extra = {}) {
    super(key);
    this.name = "QuotaError";
    this.key = key;
    this.args = args;
    this.missing = !!extra.missing;
    this.status = extra.status;
  }
}

function isQuotaError(error) {
  return error instanceof QuotaError;
}

/** 把任意异常折成 { key, args, missing }：未配置凭据与网络失败要分开显示。 */
export function errorState(error) {
  if (isQuotaError(error)) {
    return { key: error.key, args: error.args, missing: error.missing, status: error.status };
  }
  const text = String((error && error.message) || error || "quota.error.failed");
  // 读文件失败（权限未授予 / 不存在 / 空文件）同样是「没有凭据」，不是读取错误
  const missing = /ENOENT|空文件|not found|no such file|does not exist|未配置凭据/i.test(text);
  return { key: missing ? "quota.error.noCred" : "quota.error.failed", args: [], missing, status: undefined };
}

/**
 * fetch + 超时 + JSON。
 * @param {string} url
 * @param {RequestInit} [init]
 * @param {{rateLimitService?: string, timeoutMs?: number}} [options]
 * @returns {Promise<Record<string, any>>}
 */
export async function requestJSON(url, init = {}, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs || 12e3);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    // 正文读取也计入超时：拿到响应头后挂住的连接同样要失败
    const body = await response.text();
    if (response.status === 429 && options.rateLimitService) {
      throw new QuotaError("quota.error.rateLimited", [options.rateLimitService], { status: 429 });
    }
    if (!response.ok) {
      throw new QuotaError("quota.error.http", [response.status], { status: response.status });
    }
    try {
      return JSON.parse(body);
    } catch {
      throw new QuotaError("quota.error.notJson", [], { status: response.status });
    }
  } catch (error) {
    if (error && error.name === "AbortError") throw new QuotaError("quota.error.timeout");
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export function asNumber(value) {
  if (value === null || value === undefined || value === "") return undefined;
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? n : undefined;
}

/** 秒级时间戳（<1e10）自动 ×1000；也接受 ISO 字符串。 */
export function asTime(value) {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return value < 1e10 ? value * 1000 : value;
  }
  if (typeof value !== "string" || !value.trim()) return undefined;
  const n = Number(value);
  if (Number.isFinite(n) && n > 0) return n < 1e10 ? n * 1000 : n;
  const t = Date.parse(value);
  return Number.isFinite(t) ? t : undefined;
}

export function readText(value) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

/** 保留两位小数，钳在 0–100。非数值（NaN / 字符串）当 0——宁可画空进度也不能把 NaN 交给渲染层。 */
export function clampPct(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.max(0, Math.min(100, value)) * 100) / 100;
}

/** used/limit → 百分比；limit 缺失或 ≤0 时返回 undefined（不画进度条）。 */
export function pctOf(used, limit) {
  if (!Number.isFinite(used) || !Number.isFinite(limit) || limit <= 0) return undefined;
  return clampPct((used / limit) * 100);
}

/** 分 → "$3" / "$3.50"；不是有限数时给 em dash，不渲染 "$NaN"。 */
export function formatCents(cents) {
  if (!Number.isFinite(cents)) return "—";
  const dollars = cents / 100;
  return `$${cents % 100 ? dollars.toFixed(2) : dollars.toFixed(0)}`;
}

/** "daily" / "5h" / "30m" / "7d" / "2w" → 时长 ms；解析不出返回 undefined。 */
export function parseWindowSpan(raw) {
  const text = String(raw == null ? "" : raw).trim().toLowerCase();
  if (text === "daily" || text === "day") return 86400e3;
  if (text === "weekly" || text === "week") return 7 * 86400e3;
  if (text === "monthly" || text === "month") return 30 * 86400e3;
  const match = /^(\d+(?:\.\d+)?)\s*(m|min|h|hr|d|w)$/.exec(text);
  if (!match) return undefined;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return undefined;
  const unit = match[2];
  if (unit === "m" || unit === "min") return amount * 60e3;
  if (unit === "h" || unit === "hr") return amount * 3600e3;
  if (unit === "d") return amount * 86400e3;
  return amount * 7 * 86400e3;
}
