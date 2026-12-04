// Codex（ChatGPT）：~/.codex/auth.json 的 tokens.access_token + account_id，
// GET https://chatgpt.com/backend-api/wham/usage，把 rate_limit 的 primary/secondary 窗口、
// code_review_rate_limit、additional_rate_limits[] 映射成 windows，credits 映射成 extras。
// 不做 OAuth 刷新：401/403 直接落成 missing（「登录已过期，运行 codex login」）。

import { readJSONFile } from "../creds.js";
import { PROVIDER_HINTS, PROVIDER_NAMES, PROVIDER_URLS } from "../types.js";
import { QuotaError, asNumber, asTime, clampPct, readText, requestJSON } from "../http.js";

const DEFAULT_PATH = "~/.codex/auth.json";
const USAGE_URL = "https://chatgpt.com/backend-api/wham/usage";

const PLANS = {
  free: "Free",
  go: "Go",
  plus: "Plus",
  pro: "Pro",
  prolite: "Pro Lite",
  team: "Team",
  business: "Business",
  enterprise: "Enterprise",
  edu: "Edu",
};

function planName(raw) {
  const key = (readText(raw) || "").toLowerCase().replace(/^chatgpt_/, "");
  if (!key) return undefined;
  if (PLANS[key]) return PLANS[key];
  return key
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

// primary_window / secondary_window → 窗口；limit_window_seconds 给 span，reset_at 或
// now + reset_after_seconds 给 resetsAt（两者都没给就不预测）。
function parseRateLimit(rate, prefix, name) {
  if (!rate || typeof rate !== "object") return [];
  const out = [];
  for (const slot of ["primary_window", "secondary_window"]) {
    const box = rate[slot];
    const used = asNumber(box && box.used_percent);
    if (!box || used === undefined) continue;
    const seconds = asNumber(box.limit_window_seconds) || 0;
    const resetAfter = asNumber(box.reset_after_seconds);
    out.push({
      key: `${prefix}:${seconds || slot}`,
      span: seconds > 0 ? seconds * 1000 : undefined,
      name,
      used: clampPct(used),
      resetsAt: asTime(box.reset_at) ?? (resetAfter !== undefined ? Date.now() + resetAfter * 1000 : undefined),
    });
  }
  return out;
}

export async function fetchCodex(options = {}) {
  const path = (options.codexAuth || DEFAULT_PATH).trim() || DEFAULT_PATH;
  const file = await readJSONFile(path);
  const tokens = (file && file.tokens) || {};
  const access = readText(tokens.access_token);
  const account = readText(tokens.account_id);
  if (!access) throw new QuotaError("quota.error.noCred", [], { missing: true });

  const headers = { Authorization: `Bearer ${access}`, Accept: "application/json" };
  if (account) headers["ChatGPT-Account-Id"] = account;

  let data;
  try {
    data = await requestJSON(USAGE_URL, { headers }, { rateLimitService: "ChatGPT" });
  } catch (error) {
    if (error && (error.status === 401 || error.status === 403)) {
      throw new QuotaError("quota.error.codexExpired", [], { missing: true });
    }
    throw error;
  }

  const windows = [
    ...parseRateLimit(data.rate_limit, "main"),
    ...parseRateLimit(data.code_review_rate_limit, "review", "Code review"),
  ];
  if (Array.isArray(data.additional_rate_limits)) {
    for (const item of data.additional_rate_limits) {
      if (!item || typeof item !== "object") continue;
      const limitName = readText(item.limit_name) || readText(item.metered_feature) || "Limit";
      windows.push(...parseRateLimit(item.rate_limit, `extra-${limitName}`, limitName));
    }
  }

  const extras = [];
  const credits = data.credits;
  if (credits && typeof credits === "object") {
    if (credits.unlimited === true) {
      extras.push({ id: "credits", label: "quota.extra.credits", value: "∞" });
    } else {
      const balance = asNumber(credits.balance);
      if (credits.has_credits && balance !== undefined && balance > 0) {
        extras.push({
          id: "credits",
          label: "quota.extra.credits",
          value: balance.toLocaleString("en-US", { maximumFractionDigits: 2 }),
        });
      }
    }
  }

  if (!windows.length && !extras.length) throw new QuotaError("quota.error.empty", [PROVIDER_NAMES.codex]);
  return {
    id: "codex",
    kind: "builtin",
    name: PROVIDER_NAMES.codex,
    url: PROVIDER_URLS.codex,
    status: "ok",
    plan: planName(data.plan_type),
    windows,
    extras: extras.length ? extras : undefined,
    hint: { key: PROVIDER_HINTS.codex },
  };
}
