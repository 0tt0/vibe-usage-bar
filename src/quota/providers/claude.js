// Claude Code：三级凭据回退
//   ① inputs.claudeCredentials 文件（设置里选的文件，默认 ~/.claude/.credentials.json）
//   ② 同一路径的兜底读取（设置留空时）
//   ③ macOS 钥匙串「Claude Code-credentials」（<credential> 授权 + caniuse 保护）
// GET https://api.anthropic.com/api/oauth/usage，five_hour / seven_day / seven_day_* → windows，
// extra_usage → extras。**不做 OAuth 刷新**：401 直接落成 missing（「登录已失效」），
// 少一个 anthropic-beta 之外的未公开接口依赖。

import { readCredentialWithFallback, readTextFile } from "../creds.js";
import { DAY, HOUR, PROVIDER_HINTS, PROVIDER_NAMES, PROVIDER_URLS } from "../types.js";
import { QuotaError, asNumber, asTime, clampPct, formatCents, pctOf, readText, requestJSON } from "../http.js";

const DEFAULT_PATH = "~/.claude/.credentials.json";
const USAGE_URL = "https://api.anthropic.com/api/oauth/usage";
const KEYCHAIN_SERVICE = "Claude Code-credentials";
const KEYCHAIN_ACCOUNT = "claude-code-user";

const PLANS = { pro: "Pro", max: "Max", team: "Team", enterprise: "Enterprise" };

// 凭据文件里是 { claudeAiOauth: { accessToken, subscriptionType } }；设置里也可能粘裸 token。
function parseCredentials(raw) {
  const text = String(raw || "").trim();
  if (!text) return null;
  if (!text.startsWith("{")) return { access: text };
  try {
    const root = JSON.parse(text);
    const inner = root.claudeAiOauth || root.claudeAiOAuth || root;
    const access = readText(inner.accessToken) || readText(inner.access_token);
    if (!access) return null;
    const subType = (readText(inner.subscriptionType) || "").toLowerCase();
    return { access, plan: subType ? PLANS[subType] : undefined };
  } catch {
    return null;
  }
}

async function readCredentialsText(credPath) {
  const path = (credPath || "").trim() || DEFAULT_PATH;
  const fromFile = await readTextFile(path);
  if (fromFile) return fromFile;
  const fromKeychain = await readCredentialWithFallback(KEYCHAIN_SERVICE, KEYCHAIN_ACCOUNT);
  if (fromKeychain) return fromKeychain;
  throw new QuotaError("quota.error.noCred", [], { missing: true });
}

export async function fetchClaude(options = {}) {
  const raw = await readCredentialsText(options.claudeCredentials);
  const cred = parseCredentials(raw);
  if (!cred) throw new QuotaError("quota.error.badCred");

  let data;
  try {
    data = await requestJSON(
      USAGE_URL,
      {
        headers: {
          Authorization: `Bearer ${cred.access}`,
          "anthropic-beta": "oauth-2025-04-20",
          Accept: "application/json",
        },
      },
      { rateLimitService: "Anthropic" },
    );
  } catch (error) {
    if (error && error.status === 401) throw new QuotaError("quota.error.claudeExpired", [], { missing: true });
    throw error;
  }

  const windows = [];
  const add = (key, span, name) => {
    const box = data[key];
    const used = asNumber(box && box.utilization);
    if (!box || used === undefined) return;
    windows.push({ key, span, name, used: clampPct(used), resetsAt: asTime(box.resets_at) });
  };
  add("five_hour", 5 * HOUR);
  add("seven_day", 7 * DAY);
  add("seven_day_opus", 7 * DAY, "Opus");
  add("seven_day_sonnet", 7 * DAY, "Sonnet");
  add("seven_day_oauth_apps", 7 * DAY, "OAuth apps");

  const extras = [];
  const extra = data.extra_usage;
  const extraUsed = asNumber(extra && extra.used_credits);
  const extraLimit = asNumber(extra && extra.monthly_limit);
  if (extra && extra.is_enabled === true && extraUsed !== undefined && extraLimit !== undefined && extraLimit > 0) {
    extras.push({
      id: "extra-usage",
      label: "quota.extra.usage",
      used: pctOf(extraUsed, extraLimit),
      value: `${formatCents(extraUsed)} / ${formatCents(extraLimit)}`,
      remainingValue: `${formatCents(Math.max(0, extraLimit - extraUsed))} / ${formatCents(extraLimit)}`,
    });
  }

  if (!windows.length && !extras.length) throw new QuotaError("quota.error.empty", [PROVIDER_NAMES.claude]);
  return {
    id: "claude",
    kind: "builtin",
    name: PROVIDER_NAMES.claude,
    url: PROVIDER_URLS.claude,
    status: "ok",
    plan: cred.plan,
    windows,
    extras: extras.length ? extras : undefined,
    hint: { key: PROVIDER_HINTS.claude },
  };
}
