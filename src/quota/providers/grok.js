// Grok CLI：~/.grok/auth.json 里取 x.ai 作用域的条目（key 以 https://auth.x.ai 开头或含 /sign-in），
// GET https://cli-chat-proxy.grok.com/v1/billing?format=credits，
// config.creditUsagePercent → used，currentPeriod.start/end（或 billingPeriodEnd）→ span + resetsAt。
// 同样不做 token 刷新：过期就落成 missing。

import { readJSONFile } from "../creds.js";
import { PROVIDER_HINTS, PROVIDER_NAMES, PROVIDER_URLS } from "../types.js";
import { QuotaError, asNumber, asTime, clampPct, readText, requestJSON } from "../http.js";

const DEFAULT_PATH = "~/.grok/auth.json";
const BILLING_URL = "https://cli-chat-proxy.grok.com/v1/billing?format=credits";

function pickEntry(file) {
  let entry;
  for (const [scope, value] of Object.entries(file || {})) {
    if (!value || typeof value !== "object") continue;
    if (!readText(value.key)) continue;
    if (scope.startsWith("https://auth.x.ai") || scope.includes("/sign-in")) entry = value;
  }
  return entry;
}

// "grok_pro_super" → "Pro Super"；空则 undefined
function planName(raw) {
  const text = readText(raw);
  if (!text) return undefined;
  const parts = text
    .replace(/^grok[_-]?/i, "")
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase());
  return parts.join(" ") || "Grok";
}

export async function fetchGrok() {
  const file = await readJSONFile(DEFAULT_PATH);
  const entry = pickEntry(file);
  const access = readText(entry && entry.key);
  if (!access) throw new QuotaError("quota.error.noCred", [], { missing: true });
  const expiry = asTime(entry.expires_at);
  if (expiry && expiry < Date.now()) throw new QuotaError("quota.error.expired", [], { missing: true });

  const data = await requestJSON(
    BILLING_URL,
    {
      headers: {
        Authorization: `Bearer ${access}`,
        "X-XAI-Token-Auth": "xai-grok-cli",
        Accept: "application/json",
      },
    },
    { rateLimitService: "Grok" },
  );

  const config = data.config || {};
  const used = asNumber(config.creditUsagePercent);
  if (used === undefined) throw new QuotaError("quota.error.empty", [PROVIDER_NAMES.grok]);
  const period = config.currentPeriod || {};
  const start = asTime(period.start);
  const end = asTime(period.end) ?? asTime(config.billingPeriodEnd);
  return {
    id: "grok",
    kind: "builtin",
    name: PROVIDER_NAMES.grok,
    url: PROVIDER_URLS.grok,
    status: "ok",
    plan: planName(config.subscriptionTier || data.subscriptionTier),
    windows: [
      {
        span: start && end && end > start ? end - start : undefined,
        used: clampPct(used),
        resetsAt: end,
      },
    ],
    hint: { key: PROVIDER_HINTS.grok },
  };
}
