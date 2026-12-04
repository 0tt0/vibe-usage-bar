// 四个内置产品的解析：把各家的真实响应形状喂进去，看归一结果与错误分支。
// 网络与文件读取都打桩（$metrix + fetch），不碰真实凭据。
import test from "node:test";
import assert from "node:assert/strict";

const HOUR = 3600e3;
const DAY = 86400e3;

// ---- 宿主打桩：$metrix.readFile / readCredential / caniuse ----
const files = new Map();
const keychain = new Map();
let caniuseAnswer = false;

globalThis.$metrix = {
  platform: "darwin",
  userName: "tester",
  readFile: async (path) => {
    if (!files.has(path)) throw new Error(`ENOENT: no such file ${path}`);
    return files.get(path);
  },
  readCredential: async (service) => keychain.get(service) ?? null,
  caniuse: async () => caniuseAnswer,
};

// ---- fetch 打桩：按 URL 路由 ----
let routes = new Map();
globalThis.fetch = async (url) => {
  const key = String(url);
  const hit = routes.get(key) ?? [...routes.entries()].find(([prefix]) => key.startsWith(prefix))?.[1];
  if (!hit) throw new Error(`unexpected fetch: ${key}`);
  const { status = 200, body = {} } = typeof hit === "function" ? hit() : hit;
  return new Response(typeof body === "string" ? body : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
};

const { setLang, t } = await import("../src/i18n.js");
setLang("en");

const { fetchClaude } = await import("../src/quota/providers/claude.js");
const { fetchCodex } = await import("../src/quota/providers/codex.js");
const { fetchGemini } = await import("../src/quota/providers/gemini.js");
const { fetchGrok } = await import("../src/quota/providers/grok.js");
const { loadAll, mergeUsage } = await import("../src/quota/index.js");

const reset = () => {
  files.clear();
  keychain.clear();
  routes = new Map();
  caniuseAnswer = false;
};

/** 断言抛出的是带 key 的 QuotaError（数据层用 key，不抛成品文案）。 */
const rejectsWith = async (promise, key, extra = {}) => {
  await assert.rejects(promise, (error) => {
    assert.equal(error.name, "QuotaError");
    assert.equal(error.key, key);
    if (extra.missing !== undefined) assert.equal(error.missing, extra.missing);
    return true;
  });
};

// ---------------------------------------------------------------- Claude

test("claude：five_hour / seven_day / opus 归一成窗口，plan 与 extra_usage 一起带出", async () => {
  reset();
  files.set("~/.claude/.credentials.json", JSON.stringify({
    claudeAiOauth: { accessToken: "sk-ant-oat01-test", subscriptionType: "max" },
  }));
  const nowSeconds = Math.round(Date.now() / 1000);
  routes.set("https://api.anthropic.com/api/oauth/usage", {
    body: {
      five_hour: { utilization: 42.6, resets_at: nowSeconds + 3600 },
      seven_day: { utilization: 128, resets_at: nowSeconds + 86400 },
      seven_day_opus: { utilization: 3, resets_at: nowSeconds + 86400 },
      extra_usage: { is_enabled: true, used_credits: 350, monthly_limit: 1000 },
    },
  });

  const usage = await fetchClaude({ claudeCredentials: "~/.claude/.credentials.json" });
  assert.equal(usage.status, "ok");
  assert.equal(usage.plan, "Max");
  // 顺序 = add() 的调用顺序：five_hour → seven_day → seven_day_opus
  assert.deepEqual(usage.windows.map((w) => [w.name, w.used, w.span]), [
    [undefined, 42.6, 5 * HOUR],
    [undefined, 100, 7 * DAY], // 上游给了 128%，钳到 100
    ["Opus", 3, 7 * DAY],
  ]);
  assert.equal(usage.windows[0].resetsAt, (nowSeconds + 3600) * 1000, "秒级时间戳要乘 1000");
  assert.equal(usage.extras.length, 1);
  assert.equal(usage.extras[0].value, "$3.50 / $10");
  assert.equal(usage.extras[0].used, 35);
  assert.equal(usage.extras[0].remainingValue, "$6.50 / $10");
});

test("claude：401 落成 missing（提示重新登录），不是 error", async () => {
  reset();
  files.set("~/.claude/.credentials.json", JSON.stringify({ claudeAiOauth: { accessToken: "expired" } }));
  routes.set("https://api.anthropic.com/api/oauth/usage", { status: 401, body: {} });
  await rejectsWith(fetchClaude({ claudeCredentials: "~/.claude/.credentials.json" }), "quota.error.claudeExpired", { missing: true });
});

test("claude：文件读不到时回退钥匙串；两者都没有就报未配置", async () => {
  reset();
  keychain.set("Claude Code-credentials", JSON.stringify({ claudeAiOauth: { accessToken: "from-keychain" } }));
  caniuseAnswer = true;
  routes.set("https://api.anthropic.com/api/oauth/usage", {
    body: { five_hour: { utilization: 10, resets_at: Math.round(Date.now() / 1000) + 3600 } },
  });

  const usage = await fetchClaude({ claudeCredentials: "~/.claude/.credentials.json" });
  assert.equal(usage.windows.length, 1);

  reset();
  await rejectsWith(fetchClaude({}), "quota.error.noCred", { missing: true });
});

test("claude：凭据格式坏了与上游空响应分别报错", async () => {
  reset();
  files.set("~/.claude/.credentials.json", "{not json");
  await rejectsWith(fetchClaude({ claudeCredentials: "~/.claude/.credentials.json" }), "quota.error.badCred");

  reset();
  files.set("~/.claude/.credentials.json", JSON.stringify({ claudeAiOauth: { accessToken: "ok" } }));
  routes.set("https://api.anthropic.com/api/oauth/usage", { body: {} });
  await rejectsWith(fetchClaude({ claudeCredentials: "~/.claude/.credentials.json" }), "quota.error.empty");
});

// ---------------------------------------------------------------- Codex

test("codex：primary/secondary 用 limit_window_seconds 定 span，reset_after_seconds 兜底", async () => {
  reset();
  files.set("~/.codex/auth.json", JSON.stringify({ tokens: { access_token: "codex-token", account_id: "acc-1" } }));
  routes.set("https://chatgpt.com/backend-api/wham/usage", {
    body: {
      plan_type: "chatgpt_plus",
      rate_limit: {
        primary_window: { used_percent: 55, limit_window_seconds: 18000, reset_after_seconds: 3600 },
        secondary_window: { used_percent: 12.5, limit_window_seconds: 604800, reset_at: 1900000000 },
      },
      code_review_rate_limit: { primary_window: { used_percent: 8, limit_window_seconds: 18000 } },
      credits: { unlimited: false, has_credits: true, balance: 1280.456 },
    },
  });

  const before = Date.now();
  const usage = await fetchCodex({ codexAuth: "~/.codex/auth.json" });
  assert.equal(usage.plan, "Plus");
  assert.equal(usage.windows.length, 3);
  const [primary, secondary, review] = usage.windows;
  assert.equal(primary.used, 55);
  assert.equal(primary.span, 18000 * 1000);
  assert.ok(primary.resetsAt >= before + 3600e3 - 1000, "reset_after_seconds 要落成绝对时间");
  assert.equal(secondary.resetsAt, 1900000000000);
  assert.equal(review.name, "Code review");
  assert.equal(usage.extras[0].value, "1,280.46");
});

test("codex：无限额度显示 ∞；403 落成 missing", async () => {
  reset();
  files.set("~/.codex/auth.json", JSON.stringify({ tokens: { access_token: "t" } }));
  routes.set("https://chatgpt.com/backend-api/wham/usage", {
    body: { rate_limit: { primary_window: { used_percent: 1, limit_window_seconds: 18000 } }, credits: { unlimited: true } },
  });
  const usage = await fetchCodex({ codexAuth: "~/.codex/auth.json" });
  assert.deepEqual(usage.extras, [{ id: "credits", label: "quota.extra.credits", value: "∞" }]);

  reset();
  files.set("~/.codex/auth.json", JSON.stringify({ tokens: { access_token: "t" } }));
  routes.set("https://chatgpt.com/backend-api/wham/usage", { status: 403, body: {} });
  await rejectsWith(fetchCodex({ codexAuth: "~/.codex/auth.json" }), "quota.error.codexExpired", { missing: true });
});

// ---------------------------------------------------------------- Gemini

test("gemini：remainingFraction 反算 used，plan 取 currentTier，缺 project 也能查", async () => {
  reset();
  files.set("~/.gemini/oauth_creds.json", JSON.stringify({ access_token: "g-token", project_id: "proj-1" }));
  routes.set("https://cloudcode-pa.googleapis.com/v1internal:loadCodeAssist", {
    body: { cloudaicompanionProject: { id: "proj-2" }, currentTier: { name: "Gemini Code Assist" } },
  });
  routes.set("https://cloudcode-pa.googleapis.com/v1internal:retrieveUserQuota", {
    body: {
      buckets: [
        { modelId: "gemini-2.5-pro", remainingFraction: 0.25, resetTime: "2026-01-02T03:04:05Z" },
        { modelId: "gemini-2.5-flash", remainingFraction: 1 },
        { modelId: "gemini-2.5-pro" }, // 没有 remainingFraction：跳过
        { remainingFraction: 0.5 }, // 没有 modelId：跳过
      ],
    },
  });

  const usage = await fetchGemini();
  assert.equal(usage.plan, "Gemini Code Assist");
  assert.deepEqual(usage.windows.map((w) => [w.name, w.used]), [
    ["2.5-pro", 75],
    ["2.5-flash", 0],
  ], "按 used 降序，且窗口没有 span（不参与预测）");
  assert.equal(usage.windows[0].span, undefined);
  assert.equal(usage.windows[0].resetsAt, Date.parse("2026-01-02T03:04:05Z"));
});

test("gemini：loadCodeAssist 失败不影响额度；token 过期与空 buckets 分别报错", async () => {
  reset();
  files.set("~/.gemini/oauth_creds.json", JSON.stringify({ access_token: "g", project_id: "p" }));
  routes.set("https://cloudcode-pa.googleapis.com/v1internal:loadCodeAssist", { status: 500, body: {} });
  routes.set("https://cloudcode-pa.googleapis.com/v1internal:retrieveUserQuota", {
    body: { buckets: [{ modelId: "gemini-2.5-pro", remainingFraction: 0.5 }] },
  });
  const usage = await fetchGemini();
  assert.equal(usage.plan, undefined);
  assert.equal(usage.windows.length, 1);

  reset();
  files.set("~/.gemini/oauth_creds.json", JSON.stringify({ access_token: "g", expiry_date: Date.now() - 1000 }));
  await rejectsWith(fetchGemini(), "quota.error.expired", { missing: true });

  reset();
  files.set("~/.gemini/oauth_creds.json", JSON.stringify({ access_token: "g" }));
  routes.set("https://cloudcode-pa.googleapis.com/v1internal:retrieveUserQuota", { body: { buckets: [] } });
  await rejectsWith(fetchGemini(), "quota.error.empty");
});

// ---------------------------------------------------------------- Grok

test("grok：从 auth.x.ai 作用域取 key，creditUsagePercent 与周期归一", async () => {
  reset();
  files.set("~/.grok/auth.json", JSON.stringify({
    "https://accounts.x.ai/sign-in": { key: "wrong-scope" },
    "https://auth.x.ai::abc": { key: "grok-key", expires_at: Date.now() + HOUR },
  }));
  routes.set("https://cli-chat-proxy.grok.com/v1/billing", {
    body: {
      config: {
        creditUsagePercent: 42.5,
        subscriptionTier: "grok_pro_super",
        currentPeriod: { start: 1800000000, end: 1800604800 },
      },
    },
  });

  const usage = await fetchGrok();
  assert.equal(usage.plan, "Pro Super");
  assert.equal(usage.windows.length, 1);
  assert.equal(usage.windows[0].used, 42.5);
  assert.equal(usage.windows[0].span, (1800604800 - 1800000000) * 1000);
  assert.equal(usage.windows[0].resetsAt, 1800604800000);
});

test("grok：没有 creditUsagePercent 报空，凭据过期报 missing", async () => {
  reset();
  files.set("~/.grok/auth.json", JSON.stringify({ "https://auth.x.ai": { key: "k" } }));
  routes.set("https://cli-chat-proxy.grok.com/v1/billing", { body: { config: {} } });
  await rejectsWith(fetchGrok(), "quota.error.empty");

  reset();
  files.set("~/.grok/auth.json", JSON.stringify({ "https://auth.x.ai": { key: "k", expires_at: Date.now() - 1000 } }));
  await rejectsWith(fetchGrok(), "quota.error.expired", { missing: true });
});

// ---------------------------------------------------------------- 编排

test("loadAll：单源失败不影响其他，且顺序固定", async () => {
  reset();
  files.set("~/.claude/.credentials.json", JSON.stringify({ claudeAiOauth: { accessToken: "c" } }));
  files.set("~/.grok/auth.json", JSON.stringify({ "https://auth.x.ai": { key: "g" } }));
  routes.set("https://api.anthropic.com/api/oauth/usage", {
    body: { five_hour: { utilization: 10, resets_at: Math.round(Date.now() / 1000) + 3600 } },
  });
  routes.set("https://cli-chat-proxy.grok.com/v1/billing", {
    body: { config: { creditUsagePercent: 10, currentPeriod: { start: 1800000000, end: 1800604800 } } },
  });
  // codex / gemini 的凭据文件缺失 → missing

  const list = await loadAll();
  assert.deepEqual(list.map((item) => item.id), ["claude", "codex", "gemini", "grok"]);
  assert.equal(list[0].status, "ok");
  assert.equal(list[1].status, "missing");
  assert.equal(list[2].status, "missing");
  assert.equal(list[1].error.key, "quota.error.noCred");
  assert.equal(list[1].hint.key, "quota.hint.codex");
  assert.equal(t(list[1].hint.key).length > 0, true);
});

test("loadAll：enabled 只跑指定产品", async () => {
  reset();
  const list = await loadAll({ enabled: ["grok"] });
  assert.deepEqual(list.map((item) => item.id), ["grok"]);
});

test("loadAll → mergeUsage：网络失败保留旧窗口，凭据缺失则清空", async () => {
  reset();
  files.set("~/.claude/.credentials.json", JSON.stringify({ claudeAiOauth: { accessToken: "c" } }));
  routes.set("https://api.anthropic.com/api/oauth/usage", {
    body: { five_hour: { utilization: 30, resets_at: Math.round(Date.now() / 1000) + 3600 } },
  });
  const [good] = await loadAll({ enabled: ["claude"] });
  assert.equal(good.status, "ok");

  // 上游 500 → status error：窗口要留着，只换文案
  reset();
  files.set("~/.claude/.credentials.json", JSON.stringify({ claudeAiOauth: { accessToken: "c" } }));
  routes.set("https://api.anthropic.com/api/oauth/usage", { status: 500, body: {} });
  const [failed] = await loadAll({ enabled: ["claude"] });
  assert.equal(failed.status, "error");
  const merged = mergeUsage(good, failed);
  assert.equal(merged.status, "error");
  assert.deepEqual(merged.windows, good.windows, "一次抖动不该把窗口清空");
  assert.equal(merged.hash, undefined);

  // 凭据没了 → missing：故意不保留旧窗口（该显示「未登录」而不是旧数字）
  reset();
  const [missing] = await loadAll({ enabled: ["claude"] });
  assert.equal(missing.status, "missing");
  assert.deepEqual(mergeUsage(good, missing).windows, []);
});
