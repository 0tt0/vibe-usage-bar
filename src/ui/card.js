// 分享卡：800×480 的独立品牌卡，只放「当前区间」的结论（花费、Token、模型 Top 3、时间范围）。
// 只生成 HTML 字符串，渲染走 $metrix.html.render（share.js），面板里的临时预览走 Image 节点。
// 样式全部内联（assets 不参与），字体用系统字体：.bar 里既没有 Web 字体也没有 tw。

import { MARK_SMALL } from "../brand.js";
import { tokens } from "../format.js";
import { t } from "../i18n.js";
import { customLabel, rangeLabel } from "./labels.js";

export const CARD_WIDTH = 800;
export const CARD_HEIGHT = 480;

// 模型名来自 API（可能带 < > &），进 HTML 前必须转义
const esc = (value) =>
  String(value == null ? "" : value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));

// 时间范围：自定义区间用「M/D–M/D」，否则用周期文案（今天 / 24H / 7D …）
export function cardPeriod(v) {
  return (v.custom && customLabel(v.custom)) || rangeLabel(v.range);
}

const pct = (share) => `${Math.round((Number(share) || 0) * 100)}%`;

function modelRow(model) {
  return `<div class="model">
      <span class="model-name">${esc(model.label)}</span>
      <span class="model-value">${esc(tokens(model.tokens))}</span>
      <span class="model-share">${pct(model.share)}</span>
    </div>`;
}

function models(v) {
  const list = (v.dist && Array.isArray(v.dist.models) ? v.dist.models : []).slice(0, 3);
  if (!list.length) return `<div class="empty">${esc(t("widget.noModels"))}</div>`;
  return `<div class="models">${list.map(modelRow).join("")}</div>`;
}

// 分享卡固定用深色（与面板外观无关）：导出的 PNG 是发给别人的品牌卡，
// 深底才和 vibefriends.com 的截图一致，不跟 macOS 深浅色切换。
export function cardHTML(v) {
  const period = cardPeriod(v);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${CARD_WIDTH}px; height: ${CARD_HEIGHT}px; }
  body {
    display: flex; flex-direction: column; padding: 44px 48px;
    background: #131619; color: #E7EBEE;
    font: 15px/1.45 -apple-system, "Helvetica Neue", "PingFang SC", sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  header { display: flex; align-items: center; gap: 10px; }
  .mark { width: 20px; height: 20px; color: #E7EBEE; }
  .brand { font-size: 17px; font-weight: 600; letter-spacing: -0.2px; }
  .period { margin-left: auto; font-size: 14px; color: rgba(231, 235, 238, 0.62); }
  .hero { display: flex; align-items: flex-end; gap: 30px; margin-top: 34px; }
  .cost { font: 300 92px/0.95 "SF Mono", ui-monospace, Menlo, monospace; letter-spacing: -3px; }
  .stack { padding-bottom: 10px; }
  .label { font-size: 12px; color: rgba(231, 235, 238, 0.5); }
  .tokens { margin-top: 4px; font: 500 26px/1.2 "SF Mono", ui-monospace, Menlo, monospace; }
  .rule { height: 1px; margin-top: 32px; background: rgba(231, 235, 238, 0.14); }
  .section { margin-top: 26px; }
  .models { display: flex; gap: 24px; margin-top: 12px; }
  .model { display: flex; flex-direction: column; gap: 6px; flex: 1; min-width: 0; }
  .model-name { font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .model-value { font: 500 20px/1.2 "SF Mono", ui-monospace, Menlo, monospace; }
  .model-share { font-size: 12px; color: rgba(231, 235, 238, 0.5); }
  .empty { margin-top: 12px; font-size: 14px; color: rgba(231, 235, 238, 0.5); }
  footer { display: flex; gap: 12px; margin-top: auto; font-size: 12px; color: rgba(231, 235, 238, 0.5); }
</style></head>
<body>
  <header>
    <svg class="mark" viewBox="0 0 600 600" fill="currentColor">${MARK_SMALL.replace(/^<svg[^>]*>|<\/svg>$/g, "")}</svg>
    <span class="brand">${esc(t("card.title"))}</span>
    <span class="period">${esc(t("card.period"))} · ${esc(period)}</span>
  </header>
  <div class="hero">
    <div class="cost">${esc(v.cost.text)}</div>
    <div class="stack">
      <div class="label">${esc(t("metric.short.tokens"))}</div>
      <div class="tokens">${esc(v.tokens.text)}</div>
    </div>
  </div>
  <div class="rule"></div>
  <section class="section">
    <div class="label">${esc(t("widget.topModels"))}</div>
    ${models(v)}
  </section>
  <footer>
    <span>vibefriends.com/usage</span>
  </footer>
</body></html>`;
}

// 保存用的文件名：vibe-usage-card-YYYYMMDD.png（与面板图区分开）
export function cardFileName(now = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `vibe-usage-card-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}.png`;
}
