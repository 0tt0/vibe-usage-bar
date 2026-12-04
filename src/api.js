// 数据层网络部分：解析 API Key + 请求 vibefriends.com（只发 Authorization 头）。
import { readFileText, secretValue } from "./host.js";
import { t } from "./i18n.js";
import { dayStart, startOfLocalDay } from "./tz.js";

const BASE_URL = "https://vibefriends.com";
const CONFIG_PATH = "~/.vibe-usage/config.json";
const KEY_TTL = 5 * 60e3;
const TIMEOUT = 30e3;
const DAY = 86400e3;

// 缺 Key 是「没配置」而不是「请求失败」：UI 据此把重试换成「打开设置」入口
export class MissingKeyError extends Error {}


// 每次 render 都读 secret / 文件太浪费，解析结果缓存 5 分钟
let keyCache = { value: null, at: 0 };

// env 目前用不到：secret 走 $metrix.secret，配置走 $metrix.readFile
// 单飞：并发请求会在缓存写入前同时进入这里，每次都去 $metrix.readFile 读 config.json；
// 宿主对每个 Worker 有「16 个待处理文件读取」的预算，读爆之后同一轮的订阅额度读取会直接失败。
// 所以这里必须把并发压成一次读取。
let keyInflight = null;

async function resolveKey(env) {
  const now = Date.now();
  if (keyCache.at && now - keyCache.at < KEY_TTL) return keyCache.value;
  if (keyInflight) return keyInflight;
  keyInflight = (async () => {
    const key = secretValue("apiKey") || (await readConfigKey());
    keyCache = { value: key, at: Date.now() };
    return key;
  })().finally(() => { keyInflight = null; });
  return keyInflight;
}

async function readConfigKey() {
  const raw = await readFileText(CONFIG_PATH);
  if (!raw) return null;
  try {
    const config = JSON.parse(raw);
    const value = config && typeof config.apiKey === "string" ? config.apiKey.trim() : "";
    return value || null;
  } catch {
    return null;
  }
}

export function granularityFor(range, custom) {
  if (range === "custom" && custom && custom.from && custom.to) {
    return custom.from === custom.to ? "hour" : "day";
  }
  return range === "today" || range === "24h" ? "hour" : "day";
}

export async function fetchUsage(env, range, tz, custom) {
  const key = await requireKey(env);
  return normalizeUsage(await request(`/api/usage?${rangeQuery(range, tz, custom)}`, key));
}

// 任意窗口（环比、热力图用）：from/to 是毫秒时间戳
export async function fetchUsageWindow(env, from, to, tz) {
  const key = await requireKey(env);
  const params = new URLSearchParams();
  params.set("from", new Date(from).toISOString());
  params.set("to", new Date(to).toISOString());
  params.set("tz", tz);
  return normalizeUsage(await request(`/api/usage?${params}`, key));
}

export async function fetchActivity(env, range, tz, granularity, custom) {
  const key = await requireKey(env);
  const params = rangeQuery(range, tz, custom);
  params.set("granularity", granularity || granularityFor(range));
  return normalizeActivity(await request(`/api/usage/activity?${params}`, key));
}

async function requireKey(env) {
  const key = await resolveKey(env);
  if (!key) throw new MissingKeyError(t("error.noKey"));
  return key;
}

// today 用本地零点（from），24H 用滚动 days=1，其余 days=N，custom 用 from/to；tz 永远带
function rangeQuery(range, tz, custom) {
  const params = new URLSearchParams();
  if (range === "custom" && custom && custom.from && custom.to) {
    // 本地零点按 tz 换算；Date.parse(`${day}T00:00:00`) 会按宿主进程时区解析，跨时区整体偏移一天
    params.set("from", new Date(dayStart(tz, custom.from)).toISOString());
    params.set("to", new Date(dayStart(tz, custom.to) + DAY - 1).toISOString());
  } else if (range === "today") params.set("from", new Date(startOfLocalDay(tz)).toISOString());
  else if (range === "24h") params.set("days", "1");
  else params.set("days", String(Number.parseInt(range, 10) || 7));
  params.set("tz", tz);
  return params;
}

async function request(path, key) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT);
  try {
    const res = await fetch(`${BASE_URL}${path}`, {
      headers: { Authorization: `Bearer ${key}` },
      signal: controller.signal,
    });
    if (res.status === 401) throw new Error(t("error.keyInvalid"));
    if (!res.ok) throw new Error(t("error.httpFailed", res.status));
    return await res.json();
  } catch (err) {
    if (err && err.name === "AbortError") throw new Error(t("error.timeout"));
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function normalizeUsage(json) {
  const names = (json && json.names) || {};
  return {
    buckets: Array.isArray(json && json.buckets) ? json.buckets : [],
    // 显示名表：老服务器没有 names，全部回退到原始 id
    names: {
      sources: (names && names.sources) || {},
      models: (names && names.models) || {},
    },
  };
}

function normalizeActivity(json) {
  return {
    activeSeconds: Number(json && json.activeSeconds) || 0,
    workSeconds: Number(json && json.workSeconds) || 0,
    series: Array.isArray(json && json.series) ? json.series : [],
  };
}
