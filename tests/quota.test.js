// 配额数据层：归一工具、历史与预测、失败合并、显示模型。
// 全是纯函数（或只读写 localStorage 的函数），不打网络。
import test from "node:test";
import assert from "node:assert/strict";

// history.js 用 localStorage 存采样，这里换成内存桩
const memory = new Map();
globalThis.localStorage = {
  getItem: (key) => (memory.has(key) ? memory.get(key) : null),
  setItem: (key, value) => memory.set(key, String(value)),
  removeItem: (key) => memory.delete(key),
  clear: () => memory.clear(),
};

const { setLang, t } = await import("../src/i18n.js");
const http = await import("../src/quota/http.js");
const history = await import("../src/quota/history.js");
const { mergeUsage } = await import("../src/quota/index.js");
const { quotaView } = await import("../src/quota/view.js");

// 文案断言一律走 t()，两种语言下都成立
setLang("en");

const HOUR = 3600e3;
const DAY = 86400e3;
const SAMPLES_KEY = "vibe-usage:quota:v1:samples";

const resetSamples = () => memory.delete(SAMPLES_KEY);

test("asNumber：只接受有限数值，空串与对象都当缺失", () => {
  assert.equal(http.asNumber(0), 0);
  assert.equal(http.asNumber("42.5"), 42.5);
  assert.equal(http.asNumber(""), undefined);
  assert.equal(http.asNumber(null), undefined);
  assert.equal(http.asNumber(undefined), undefined);
  assert.equal(http.asNumber(Number.POSITIVE_INFINITY), undefined);
  assert.equal(http.asNumber("abc"), undefined);
  assert.equal(http.asNumber({}), undefined);
});

test("asTime：秒级时间戳自动乘 1000，ISO 字符串与非法值", () => {
  assert.equal(http.asTime(1700000000), 1700000000000);
  assert.equal(http.asTime(1700000000000), 1700000000000);
  assert.equal(http.asTime("1700000000"), 1700000000000);
  assert.equal(http.asTime("2024-01-02T03:04:05Z"), Date.parse("2024-01-02T03:04:05Z"));
  assert.equal(http.asTime(0), undefined);
  assert.equal(http.asTime(""), undefined);
  assert.equal(http.asTime("nope"), undefined);
});

test("clampPct / pctOf：越界钳位，非数值不产生 NaN", () => {
  assert.equal(http.clampPct(-12), 0);
  assert.equal(http.clampPct(120), 100);
  assert.equal(http.clampPct(33.333), 33.33);
  assert.equal(http.clampPct(Number.NaN), 0);

  assert.equal(http.pctOf(5, 10), 50);
  assert.equal(http.pctOf(5, 0), undefined);
  assert.equal(http.pctOf(5, -1), undefined);
  assert.equal(http.pctOf(Number.NaN, 10), undefined);
});

test("formatCents：整美元不带小数，非数值给 em dash", () => {
  assert.equal(http.formatCents(300), "$3");
  assert.equal(http.formatCents(350), "$3.50");
  assert.equal(http.formatCents(0), "$0");
  assert.equal(http.formatCents(undefined), "—");
  assert.equal(http.formatCents(Number.NaN), "—");
});

test("parseWindowSpan：常见写法都能解析，非法返回 undefined", () => {
  assert.equal(http.parseWindowSpan("5h"), 5 * HOUR);
  assert.equal(http.parseWindowSpan("30m"), 30 * 60e3);
  assert.equal(http.parseWindowSpan("7d"), 7 * DAY);
  assert.equal(http.parseWindowSpan("2w"), 14 * DAY);
  assert.equal(http.parseWindowSpan("daily"), DAY);
  assert.equal(http.parseWindowSpan("weekly"), 7 * DAY);
  assert.equal(http.parseWindowSpan("monthly"), 30 * DAY);
  assert.equal(http.parseWindowSpan("0h"), undefined);
  assert.equal(http.parseWindowSpan(""), undefined);
  assert.equal(http.parseWindowSpan(null), undefined);
  assert.equal(http.parseWindowSpan("forever"), undefined);
});

test("windowKey：span 与 name 都参与键，缺两者时退到 key", () => {
  assert.equal(history.windowKey("claude", { span: 5 * HOUR }), "claude:18000000:");
  assert.equal(history.windowKey("gemini", { name: "2.5-pro" }), "gemini::2.5-pro");
  assert.equal(history.windowKey("codex", { key: "main:18000" }), "codex::main:18000");
});

test("isTrendable：缺 span 或已过重置点都不可预测", () => {
  const now = Date.now();
  assert.equal(history.isTrendable({ span: 5 * HOUR, resetsAt: now + HOUR }, now), true);
  assert.equal(history.isTrendable({ resetsAt: now + HOUR }, now), false);
  assert.equal(history.isTrendable({ span: 5 * HOUR }, now), false);
  assert.equal(history.isTrendable({ span: 5 * HOUR, resetsAt: now - 1 }, now), false);
  assert.equal(history.isTrendable({ span: 0, resetsAt: now + HOUR }, now), false);
});

test("forecast：不可预测返回 null，满额直接 full", () => {
  const now = Date.now();
  assert.equal(history.forecast("claude", { used: 20 }, now), null);

  const full = history.forecast("claude", { span: 5 * HOUR, resetsAt: now + HOUR, used: 100 }, now);
  assert.deepEqual(full, { full: true, rate: 0, atReset: 100 });
});

test("forecast：周期刚开始（观察不足 8%）时不给预测，只回填 atReset=used", () => {
  resetSamples();
  const now = Date.now();
  // 5h 窗口只过了 10 分钟 < min(30min, span·8% = 24min)，置信门槛没到
  const window = { span: 5 * HOUR, resetsAt: now + 5 * HOUR - 10 * 60e3, used: 10 };
  const fc = history.forecast("claude", window, now);
  assert.equal(fc.full, false);
  assert.equal(fc.rate, 0);
  assert.equal(fc.atReset, 10);
  assert.equal(fc.runsOutAt, undefined);
});

test("forecast：按样本算速率，只有早于重置用完才给 runsOutAt", () => {
  resetSamples();
  const now = Date.now();
  const span = 5 * HOUR;
  const resetsAt = now + 3 * HOUR; // 已过 2h（40% 的周期）
  const window = { span, resetsAt, used: 40 };

  // 慢消耗：45 分钟前 38% → 2.67 个百分点/小时 → 撑得到重置
  memory.set(SAMPLES_KEY, JSON.stringify({ "claude:18000000:": [{ t: now - 45 * 60e3, used: 38 }] }));
  const slow = history.forecast("claude", window, now);
  assert.equal(slow.full, false);
  assert.ok(slow.rate > 0, "速率应当为正");
  assert.equal(slow.runsOutAt, undefined, "撑得到重置就不给预计用完");
  assert.ok(slow.atReset > 40 && slow.atReset < 60, `atReset 应当是按当前速度到重置的百分比，实际 ${slow.atReset}`);

  // 快消耗：45 分钟前 5% → 46.7 个百分点/小时 → 约 1.3h 用完，早于重置
  memory.set(SAMPLES_KEY, JSON.stringify({ "claude:18000000:": [{ t: now - 45 * 60e3, used: 5 }] }));
  const fast = history.forecast("claude", window, now);
  assert.ok(fast.runsOutAt > now && fast.runsOutAt < resetsAt, "更快的消耗应当早于重置用完");
  assert.equal(fast.atReset, 100, "撑不到重置时 atReset 钳在 100");

  // 已经用满：不问速率，直接 full
  const full = history.forecast("claude", { ...window, used: 100 }, now);
  assert.deepEqual(full, { full: true, rate: 0, atReset: 100 });
});

test("sortByUrgency：满额最先，其次最早用完，再按 used 降序", () => {
  const now = Date.now();
  const resetsAt = now + 4 * HOUR;
  const span = 5 * HOUR;
  const pairs = [
    { item: { id: "a" }, window: { span, resetsAt, used: 20 }, index: 0 },
    { item: { id: "b" }, window: { span, resetsAt, used: 100 }, index: 1 },
    { item: { id: "c" }, window: { span, resetsAt, used: 60 }, index: 2 },
  ];
  const ordered = history.sortByUrgency(pairs, now);
  assert.equal(ordered[0].item.id, "b", "满额窗口必须排第一");
  assert.equal(ordered[2].item.id, "a", "用量最低的排最后");
  assert.deepEqual(ordered.map((p) => p.index).sort(), [0, 1, 2], "不丢元素");
});

test("recordSamples：每小时最多一条，且清掉上一周期的样本", () => {
  resetSamples();
  const now = Date.now();
  const span = 5 * HOUR;
  const window = { span, resetsAt: now + 2 * HOUR, used: 30 };
  const items = [{ id: "claude", status: "ok", windows: [window] }];

  history.recordSamples(items, now);
  history.recordSamples(items, now + 60e3); // 不足 1 小时：不追加
  let samples = history.readSamples("claude", window);
  assert.equal(samples.length, 1);

  history.recordSamples(items, now + 2 * HOUR);
  samples = history.readSamples("claude", window);
  assert.equal(samples.length, 2);
  assert.ok(samples.every((point) => point.t >= window.resetsAt - span), "不得残留上一周期样本");

  // 失败的产品不采样
  history.recordSamples([{ id: "codex", status: "error", windows: [window] }], now + 3 * HOUR);
  assert.equal(history.readSamples("codex", window).length, 0);
});

test("mergeUsage：成功刷新时间，失败保留旧窗口，无旧数据就用新卡片", () => {
  const older = { id: "claude", status: "ok", windows: [{ used: 42 }], extras: [], plan: "Max", updatedAt: 111 };
  const fresh = mergeUsage(older, { ...older, windows: [{ used: 50 }] });
  assert.deepEqual(fresh.windows, [{ used: 50 }]);
  assert.notEqual(fresh.updatedAt, 111);

  const failed = mergeUsage(older, { id: "claude", status: "error", windows: [], error: { key: "quota.error.failed" } });
  assert.equal(failed.status, "error");
  assert.deepEqual(failed.windows, [{ used: 42 }], "网络抖动不该把卡片清空");
  assert.equal(failed.plan, "Max");
  assert.equal(failed.updatedAt, 111);

  const noPrevious = mergeUsage(undefined, { id: "claude", status: "error", windows: [] });
  assert.deepEqual(noPrevious.windows, []);
});

const usage = (windows, extra = {}) => ({
  id: "claude",
  kind: "builtin",
  name: "Claude",
  status: "ok",
  url: "https://claude.ai/settings/usage",
  windows,
  extras: [],
  hint: { key: "quota.hint.claude" },
  ...extra,
});

test("quotaView：百分比取整规则与阈值分级", () => {
  const now = Date.now();
  const span = 5 * HOUR;
  const resetsAt = now + 3 * HOUR;
  const items = [
    usage([
      { span, resetsAt, used: 0.4 }, // 0 < used < 1 → "<1"
      { span: DAY, resetsAt, used: 99.7 }, // 99.5 ≤ used < 100 → ">99"，且 urgent
    ]),
  ];
  const view = quotaView(items, { tz: "UTC", now, mode: "used" });
  const [low, high] = view.items[0].windows;
  assert.equal(low.valueText, "<1");
  assert.equal(high.valueText, ">99");
  assert.equal(high.level, "urgent");
  assert.equal(view.items[0].level, "urgent", "一个窗口红，整行就红");
  assert.equal(view.counts.urgent, 1);
  assert.equal(view.counts.attention, 1);
});

test("quotaView：remaining 模式下数值取剩余，但超额/余量仍按进度差", () => {
  const now = Date.now();
  const span = 5 * HOUR;
  const resetsAt = now + 4 * HOUR; // 已过 20% 的时间
  const items = [usage([{ span, resetsAt, used: 60 }])];

  const used = quotaView(items, { tz: "UTC", now, mode: "used" });
  assert.equal(used.items[0].windows[0].valueText, "60");
  // 60% 用在 20% 的时间里 → 超额 40%，且按当前速度 40 分钟内用完 → 红
  assert.deepEqual(used.items[0].windows[0].comment, { text: t("quota.comment.over", "40"), tone: "danger" });

  const remaining = quotaView(items, { tz: "UTC", now, mode: "remaining" });
  assert.equal(remaining.items[0].windows[0].valueText, "40");
  assert.equal(remaining.items[0].arc, 40);
  assert.equal(remaining.items[0].windows[0].comment.text, t("quota.comment.over", "40"));
});

test("quotaView：行序红 → 琥珀 → 中性，selected 不合法时清空", () => {
  const now = Date.now();
  const span = 5 * HOUR;
  const resetsAt = now + 4 * HOUR;
  const calm = usage([{ span, resetsAt, used: 5 }], { id: "calm", name: "Calm" });
  const urgent = usage([{ span, resetsAt, used: 100 }], { id: "urgent", name: "Urgent" });
  const missing = {
    id: "missing",
    kind: "builtin",
    name: "Missing",
    status: "missing",
    windows: [],
    error: { key: "quota.error.noCred" },
    hint: { key: "quota.hint.gemini" },
  };

  const view = quotaView([calm, missing, urgent], { tz: "UTC", now, selected: "nope" });
  assert.equal(view.items[0].id, "urgent", "红排最前");
  assert.equal(view.items[1].id, "calm", "同为零风险时保持固定顺序");
  assert.equal(view.items[2].id, "missing");
  assert.equal(view.selected, null, "选中项不在列表里就清空");
  assert.equal(view.hasData, true);
  assert.equal(view.counts.total, 3);
  assert.equal(view.items.find((item) => item.id === "missing").whiteDot, true);
});

test("quotaView：未登录与失败分别给不同文案，失败可重试", () => {
  const now = Date.now();
  const missing = {
    id: "gemini",
    kind: "builtin",
    name: "Gemini",
    status: "missing",
    windows: [],
    error: { key: "quota.error.noCred" },
    hint: { key: "quota.hint.gemini" },
  };
  const failed = {
    id: "codex",
    kind: "builtin",
    name: "Codex",
    status: "error",
    windows: [],
    error: { key: "quota.error.http", args: [500] },
    hint: { key: "quota.hint.codex" },
  };

  const view = quotaView([missing, failed], { tz: "UTC", now, status: "done" });
  const gemini = view.items.find((item) => item.id === "gemini");
  const codex = view.items.find((item) => item.id === "codex");
  assert.equal(gemini.message.kind, "missing");
  assert.equal(gemini.message.title, t("quota.login", "Gemini"));
  assert.equal(gemini.message.retry, false);

  assert.equal(codex.message.kind, "error");
  assert.equal(codex.message.title, t("quota.unavailable"));
  assert.equal(codex.message.reason, t("quota.error.http", 500));
  assert.equal(codex.message.retry, true);
  assert.equal(view.hasError, true);
});

test("quotaView：loading 与 idle 下 ok 产品不显示错误文案", () => {
  const now = Date.now();
  const ok = usage([{ span: 5 * HOUR, resetsAt: now + HOUR, used: 10 }]);
  for (const status of ["idle", "loading"]) {
    const view = quotaView([ok], { tz: "UTC", now, status });
    assert.equal(view.items[0].message, null);
  }
  const pending = quotaView([{ ...ok, status: "loading" }], { tz: "UTC", now, status: "loading" });
  assert.equal(pending.items[0].message.kind, "loading");
});

test("quotaView：reset 文案分 HH:mm 与「N 天后」两种", () => {
  const now = Date.parse("2026-01-02T00:00:00Z");
  const items = [
    usage([
      { span: 5 * HOUR, resetsAt: now + 2 * HOUR, used: 10 },
      { span: 7 * DAY, resetsAt: now + 3 * DAY, used: 10 },
      { span: 5 * HOUR, resetsAt: now - 1, used: 10 },
    ]),
  ];
  const view = quotaView(items, { tz: "UTC", now });
  const [clock, days, expired] = view.items[0].windows;
  assert.equal(clock.reset.kind, "clock");
  assert.equal(clock.reset.text, "02:00");
  assert.equal(days.reset.kind, "days");
  assert.equal(days.reset.text, t("quota.reset.days", 3));
  assert.equal(expired.reset.kind, "expired");
});
