// 派生层：近期消耗卡的四格数字（figures）、曲线指标切换（series / peak）、
// 变淡的两条依据（usageEmpty / activeEmpty）。buildView() 只读 state，这里直接构造 fixture。
import test from "node:test";
import assert from "node:assert/strict";

// 时区固定成 UTC：自定义区间按本地日切槽，跟着机器时区跑断言就不稳
globalThis.$metrix = { timeZone: "UTC" };
// persist.js 在 state 初始化时会读一次 figure，先给个内存桩再 import
const memory = new Map();
globalThis.localStorage = {
  getItem: (key) => (memory.has(key) ? memory.get(key) : null),
  setItem: (key, value) => memory.set(key, String(value)),
  removeItem: (key) => memory.delete(key),
  clear: () => memory.clear(),
};

const { buildView } = await import("../src/derive.js");
const { setLang } = await import("../src/i18n.js");
const { bindEffects, selectFigure, state } = await import("../src/state.js");

setLang("en");

// 副作用桩：buildView 不碰 effects，只有 setter 会 commit
const commit = { count: 0 };
bindEffects({
  commit: () => {
    commit.count += 1;
  },
  refetch() {},
  loadHeat() {},
  loadQuota() {},
});

// 三日自定义区间 = 3 个日槽，槽位中心是 1/6 · 1/2 · 1（末槽固定贴右缘），便于断言 peak.x
const CUSTOM = { from: "2026-05-01", to: "2026-05-03" };

// 一个 usage bucket：未写的字段一律 0（bucketTokens 只认这几个）
const bucket = (day, fields) => ({
  bucketStart: `2026-05-0${day}T12:00:00Z`,
  source: "cli",
  model: "sonnet",
  project: "proj",
  hostname: "mac",
  estimatedCost: 0,
  inputTokens: 0,
  outputTokens: 0,
  cacheCreation5mTokens: 0,
  cacheCreation1hTokens: 0,
  reasoningOutputTokens: 0,
  cachedInputTokens: 0,
  ...fields,
});

// activity series：只给「第几天、活跃多少秒」
const activity = (days) => ({
  series: days.map(([day, seconds]) => ({
    periodStart: `2026-05-0${day}T12:00:00Z`,
    activeSeconds: seconds,
    workSeconds: 0,
  })),
  activeSeconds: days.reduce((sum, [, seconds]) => sum + seconds, 0),
  workSeconds: 0,
});

function reset({ buckets = [], activity: act = null, figure = "cost" } = {}) {
  state.range = "custom";
  state.custom = CUSTOM;
  state.phase = "ready";
  state.error = null;
  state.usage = { names: {}, buckets };
  state.activity = act;
  state.todayUsage = null;
  state.prevUsage = null;
  state.heatUsage = null;
  state.filters = { sources: [], models: [], projects: [], hostnames: [] };
  state.figure = figure;
  return buildView();
}

test("figures：四项都是字符串，大数字（千级 / 十亿级）不崩", () => {
  const view = reset({
    buckets: [
      bucket(1, {
        estimatedCost: 1027,
        inputTokens: 65_500_000,
        outputTokens: 32_100,
        cachedInputTokens: 1_200_000_000,
      }),
    ],
    activity: activity([[1, 13320]]),
  });

  assert.equal(view.figures.cost.text, "$1027.0");
  assert.equal(view.figures.tokens.text, "1.3B"); // 65,500,000 + 32,100 + 1,200,000,000
  assert.equal(view.figures.cached.text, "1.2B");
  assert.equal(view.figures.active.text, "3.7h");
  for (const key of ["cost", "tokens", "cached", "active"]) {
    assert.equal(typeof view.figures[key].text, "string", key);
    assert.doesNotMatch(view.figures[key].text, /NaN|undefined|Infinity/, key);
  }
  // 七位数的钱也只是一个字符串（排版时再缩字号，这层不管）
  const big = reset({ buckets: [bucket(1, { estimatedCost: 1_234_567.89 })] });
  assert.equal(big.figures.cost.text, "$1234567.9");
});

test("figures.cost：Σ 费用走 addCost，二进制噪声不会把 $1.5 舍成 $1.4", () => {
  const view = reset({
    buckets: [
      bucket(1, { estimatedCost: 0.5 }),
      bucket(2, { estimatedCost: 0.42 }),
      bucket(2, { estimatedCost: 0.41 }),
      bucket(3, { estimatedCost: 0.12 }),
    ],
  });
  // 槽位累加、跨槽求和都经 addCost（0.5+0.42+0.41+0.12 直接相加是 1.4499999999999997）
  assert.equal(view.figures.cost.text, "$1.5");
});

test("figures：无数据时四项全部写「—」，费用 / Token / 缓存变淡、活跃不算变淡", () => {
  const view = reset({});
  assert.equal(view.hasData, false);
  assert.equal(view.figures.cost.text, "—");
  assert.equal(view.figures.tokens.text, "—");
  assert.equal(view.figures.cached.text, "—");
  assert.equal(view.figures.active.text, "—");
  assert.equal(view.usageEmpty, true);
  assert.equal(view.activeEmpty, false);
  assert.deepEqual(
    ["cost", "tokens", "cached", "active"].map((key) => view.figures[key].muted),
    [true, true, true, false],
  );
});

test("series / peak 跟随 state.figure：费用 → 缓存 → 活跃", () => {
  const buckets = [
    bucket(1, { estimatedCost: 1, inputTokens: 2000, cacheCreation5mTokens: 500, outputTokens: 300, cachedInputTokens: 1000 }),
    bucket(2, { estimatedCost: 9, cachedInputTokens: 5000 }),
    bucket(3, { estimatedCost: 2, inputTokens: 100, outputTokens: 50 }),
  ];
  const act = activity([
    [1, 1800],
    [2, 3600],
    [3, 600],
  ]);

  const cost = reset({ buckets, activity: act });
  assert.equal(cost.figure, "cost");
  // 起点补 (0, 0) 后三个槽：1/6 · 1/2 · 1
  assert.deepEqual(
    cost.series.map((p) => p.y),
    [0, 1, 9, 2],
  );
  assert.equal(cost.peak.label, "$9.0");
  assert.equal(cost.peak.value, 9);

  selectFigure("cached");
  const cached = buildView();
  assert.equal(cached.figure, "cached");
  assert.deepEqual(
    cached.series.map((p) => p.y),
    [0, 1000, 5000, 0],
  );
  assert.equal(cached.peak.label, "5K"); // axisValue("cached", 5000) 与 tokens 同一写法

  selectFigure("active");
  const active = buildView();
  assert.deepEqual(
    active.series.map((p) => p.y),
    [0, 1800, 3600, 600],
  );
  assert.equal(active.peak.label, "1h");
});

test("peak.x：落在 0..1，且等于峰值所在槽的横坐标（中槽 1/2、末槽 1）", () => {
  const middle = reset({
    buckets: [bucket(1, { estimatedCost: 1 }), bucket(2, { estimatedCost: 9 }), bucket(3, { estimatedCost: 2 })],
  });
  assert.equal(middle.peak.x, 0.5);
  // series[0] 是 x=0 的补点，峰值槽是 series[1..] 里的第 2 个
  assert.equal(middle.peak.x, middle.series[2].x);

  const last = reset({
    buckets: [bucket(1, { estimatedCost: 1 }), bucket(2, { estimatedCost: 2 }), bucket(3, { estimatedCost: 9 })],
  });
  assert.equal(last.peak.x, 1);
  assert.equal(last.peak.x, last.series[3].x);

  for (const view of [middle, last]) {
    assert.ok(view.peak.x >= 0 && view.peak.x <= 1);
  }
});

test("peak：无数据或当前指标全零时为 null，不画虚线", () => {
  assert.equal(reset({}).peak, null);
  // 有活跃时长但选费用 → 费用序列全零
  const zeroCost = reset({ activity: activity([[1, 1800]]), figure: "cost" });
  assert.equal(zeroCost.hasData, true);
  assert.equal(zeroCost.peak, null);
  // 没有 activity 时选活跃 → 序列全零
  const noActivity = reset({ buckets: [bucket(1, { estimatedCost: 3 })], figure: "active" });
  assert.equal(noActivity.peak, null);
});

test("usageEmpty / activeEmpty：四条路径的变淡组合", () => {
  // 1) 既没用量也没活跃：费用 / Token / 缓存变淡，活跃不变淡（是「没读到」不是「读到 0」）
  const none = reset({});
  assert.equal(none.usageEmpty, true);
  assert.equal(none.activeEmpty, false);
  assert.equal(none.figures.active.text, "—");

  // 2) 有用量、活跃读到 0：活跃变淡并写 0.0h，其余三格正常
  const idle = reset({
    buckets: [bucket(1, { inputTokens: 1000 })],
    activity: activity([[1, 0]]),
  });
  assert.equal(idle.usageEmpty, false);
  assert.equal(idle.activeEmpty, true);
  assert.equal(idle.figures.active.text, "0.0h");
  assert.equal(idle.figures.active.muted, true);
  assert.deepEqual(
    ["cost", "tokens", "cached"].map((key) => idle.figures[key].muted),
    [false, false, false],
  );

  // 3) 只有活跃、没有用量：费用 / Token / 缓存写 0.0 但不变淡
  const activeOnly = reset({ activity: activity([[1, 1800]]) });
  assert.equal(activeOnly.usageEmpty, false);
  assert.equal(activeOnly.activeEmpty, false);
  assert.equal(activeOnly.figures.cost.text, "$0.0");
  assert.equal(activeOnly.figures.cached.text, "0.0");
  assert.deepEqual(
    ["cost", "tokens", "cached", "active"].map((key) => activeOnly.figures[key].muted),
    [false, false, false, false],
  );

  // 4) 两者都有：四格都不变淡
  const both = reset({
    buckets: [bucket(1, { estimatedCost: 1, cachedInputTokens: 900 })],
    activity: activity([[1, 600]]),
  });
  assert.equal(both.usageEmpty, false);
  assert.equal(both.activeEmpty, false);
  assert.deepEqual(
    ["cost", "tokens", "cached", "active"].map((key) => both.figures[key].muted),
    [false, false, false, false],
  );
});

test("没有 activity 时活跃格写「—」，但不算 activeEmpty", () => {
  const view = reset({ buckets: [bucket(1, { estimatedCost: 1 })], figure: "active" });
  assert.equal(view.hasData, true);
  assert.equal(view.figures.active.text, "—");
  assert.equal(view.activeEmpty, false);
});

test("aggregate 的 cached 序列与 tokens 序列不是同一条（tokens 含缓存写入与输出）", () => {
  reset({
    buckets: [
      bucket(1, { inputTokens: 2000, cacheCreation5mTokens: 500, outputTokens: 300, cachedInputTokens: 1000 }),
      bucket(2, { cachedInputTokens: 5000 }),
      bucket(3, { inputTokens: 100, outputTokens: 50 }),
    ],
  });

  selectFigure("tokens");
  const tokens = buildView().series.map((p) => p.y);
  selectFigure("cached");
  const cached = buildView().series.map((p) => p.y);
  // 槽 1：输入 2000 + 缓存写入 500 + 输出 300 + 缓存读 1000 = 3800；缓存只读那 1000
  assert.deepEqual(tokens, [0, 3800, 5000, 150]);
  assert.deepEqual(cached, [0, 1000, 5000, 0]);
  assert.notDeepEqual(cached, tokens);
  // 缓存读永远不大于总 Token
  tokens.forEach((value, i) => assert.ok(cached[i] <= value, `slot ${i}`));
});

test("selectFigure：非法 id 忽略、相同 id 不重算、合法 id 落 state 与存储", () => {
  reset({});
  commit.count = 0;

  selectFigure("cost"); // 已是费用
  assert.equal(commit.count, 0);
  selectFigure("work");
  selectFigure(undefined);
  assert.equal(state.figure, "cost");
  assert.equal(commit.count, 0);

  selectFigure("cached");
  assert.equal(state.figure, "cached");
  assert.equal(commit.count, 1);
  assert.equal(memory.get("vibe-usage:v1:figure"), "cached");
});
