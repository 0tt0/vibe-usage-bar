// 纯格式化层：四个大数字（费用 / Token / 时长 / 分段）+ 费用十进制累加。
// 全是纯函数，不打网络、不碰全局；语言由调用方显式传参。
import test from "node:test";
import assert from "node:assert/strict";

const { addCost, figureCost, figureDuration, figureParts, figureTokens } = await import("../src/format.js");

const roles = parts => parts.map(part => `${part.role}:${part.text}`);

test("figureCost：一位小数、四舍五入，整数补 .0，没花钱 $0.0", () => {
  assert.equal(figureCost(44.5), "$44.5");
  assert.equal(figureCost(1027), "$1027.0");
  assert.equal(figureCost(0), "$0.0");
});

test("figureCost：花了但不到 0.05 写 <$0.1（0.04），正好 0.05 进到 $0.1", () => {
  assert.equal(figureCost(0.04), "<$0.1");
  assert.equal(figureCost(0.05), "$0.1");
});

test("figureCost：decimal 中点进位，二进制噪声（0.35×3、累加尾巴）仍然进上去", () => {
  assert.equal(0.35 * 3, 1.0499999999999998); // 噪声来源
  assert.equal(figureCost(0.35 * 3), "$1.1");
  assert.equal(figureCost(0.5 + 0.42 + 0.41 + 0.12), "$1.5");
  assert.equal(figureCost(44.95), "$45.0");
});

test("figureCost：负数 / NaN / Infinity 当没花钱，不抛异常", () => {
  assert.equal(figureCost(-1), "$0.0");
  assert.equal(figureCost(Number.NaN), "$0.0");
  assert.equal(figureCost(Number.POSITIVE_INFINITY), "$0.0");
  assert.equal(figureCost(Number.NEGATIVE_INFINITY), "$0.0");
});

test("figureTokens（zh）：万 / 亿，一位小数", () => {
  assert.equal(figureTokens(850, "zh"), "0.1万");
  assert.equal(figureTokens(65532100, "zh"), "6553.2万");
  assert.equal(figureTokens(0, "zh"), "0.0");
  assert.equal(figureTokens(1600000000, "zh"), "16.0亿");
});

test("figureTokens（zh）：99999999 先算 tenths 再进位换级 → 1.0亿", () => {
  assert.equal(figureTokens(99999999, "zh"), "1.0亿");
  assert.equal(figureTokens(99994999, "zh"), "9999.5万"); // 差一点，留在万级
});

test("figureTokens（en）：K / M / B，一位小数", () => {
  assert.equal(figureTokens(850, "en"), "0.9K");
  assert.equal(figureTokens(70800000, "en"), "70.8M");
  assert.equal(figureTokens(999950, "en"), "1.0M");
  assert.equal(figureTokens(1600000000, "en"), "1.6B");
});

test("figureTokens：不到一个单位 <0.1，零与非法值写 0.0", () => {
  assert.equal(figureTokens(49, "en"), "<0.1K"); // 49/1000 = 0.049 → 十分位 0
  assert.equal(figureTokens(50, "en"), "0.1K"); // 半分进位（half-up）
  assert.equal(figureTokens(400, "zh"), "<0.1万");
  assert.equal(figureTokens(0, "en"), "0.0");
  assert.equal(figureTokens(-5, "zh"), "0.0");
  assert.equal(figureTokens(Number.NaN, "en"), "0.0");
  assert.equal(figureTokens(Number.POSITIVE_INFINITY, "en"), "0.0");
});

test("figureDuration：一律按小时写一位小数", () => {
  assert.equal(figureDuration(3600), "1.0h");
  assert.equal(figureDuration(13320), "3.7h");
  assert.equal(figureDuration(262800), "73.0h");
  assert.equal(figureDuration(2900), "0.8h");
});

test("figureDuration：不到 3 分钟 <0.1h，零与非法值 0.0h", () => {
  assert.equal(figureDuration(100), "<0.1h");
  assert.equal(figureDuration(0), "0.0h");
  assert.equal(figureDuration(-60), "0.0h");
  assert.equal(figureDuration(Number.NaN), "0.0h");
  assert.equal(figureDuration(Number.POSITIVE_INFINITY), "0.0h");
});

test("figureParts：符号 / 整数 / 小数 / 单位各自成段", () => {
  assert.deepEqual(roles(figureParts("$44.5")), ["symbol:$", "integer:44", "fraction:5"]);
  assert.deepEqual(roles(figureParts("<$0.1")), ["symbol:<$", "integer:0", "fraction:1"]);
  assert.deepEqual(roles(figureParts("6553.2万")), ["integer:6553", "fraction:2", "unit:万"]);
  assert.deepEqual(roles(figureParts("70.8M")), ["integer:70", "fraction:8", "unit:M"]);
  assert.deepEqual(roles(figureParts("1,027.0")), ["integer:1,027", "fraction:0"]);
});

test("figureParts：无小数 / 无符号 / 空格跳过 / 全串无 ASCII 数字", () => {
  assert.deepEqual(roles(figureParts("73.0h")), ["integer:73", "fraction:0", "unit:h"]);
  assert.deepEqual(roles(figureParts("$1027.0")), ["symbol:$", "integer:1027", "fraction:0"]);
  assert.deepEqual(roles(figureParts("3h 12m")), ["integer:3", "unit:h", "integer:12", "unit:m"]);
  assert.deepEqual(roles(figureParts("—")), ["integer:—"]);
  assert.deepEqual(roles(figureParts("")), ["integer:"]);
});

test("addCost：每次相加归一成 15 位有效数字，累加后 figureCost 得到 $1.5", () => {
  const total = [0.5, 0.42, 0.41, 0.12].reduce(addCost, 0);
  assert.equal(total, 1.45);
  assert.equal(figureCost(total), "$1.5");
  assert.equal(addCost(0.1, 0.2), 0.3);
  assert.equal(addCost(0, 0), 0);
  assert.equal(addCost(Number.NaN, 1), Number.NaN);
});
