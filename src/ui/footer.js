// 底部栏：38 高（上下 10 + 行 18），左右 28（上游 ModernFooterBar / ModernSyncStatus）。
// 左：同步状态 —— 时钟 +「26分钟前同步」/ 同步中 spinner / 出错标记 + 原因（超长省略，完整原因进 tooltip）
//     / 还没同步过。右侧「↻ 更新数据」（未链接时整块留空）。
// 宿主没有 SF Symbols，时钟 / 刷新两个图标是本文件里的内联 SVG（theme.js 本轮冻结，
// 下一批再收回 GLYPH 表，见 AGENTS.md「图标唯一来源」）。

import { relativeTime } from "../format.js";
import { openInputsSettings, toast } from "../host.js";
import { t } from "../i18n.js";
import { reload, retryQuota } from "../store.js";
import { C, ICO, L, TX, h, SvgIcon } from "./theme.js";
import { syncLabel } from "./labels.js";

const glyph = (d, width = 1.2) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 12" fill="none" stroke="currentColor" ` +
  `stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;

const FOOTER_GLYPH = {
  clock: glyph("M6 1.4a4.6 4.6 0 1 0 0 9.2 4.6 4.6 0 0 0 0-9.2M6 3.6V6l1.8 1.1", 1.1),
  refresh: glyph("M9.9 4.2A4.1 4.1 0 1 0 10.1 6M9.9 1.5v2.7H7.2"),
};

const footerIcon = (name, color = C.secondary) => SvgIcon({ svg: FOOTER_GLYPH[name], size: 12, color });

// 打开宿主的「输入」设置页（API Key 在这里）；不支持时用原来的说明文案提示
function openSettings() {
  if (!openInputsSettings()) toast(t("error.noKey"));
}

/* ---------------- 左：同步状态 ---------------- */

// 失败原因只取第一行（api.js 的原文可能带 HTTP 状态码或多行），完整原文进 tooltip
function syncReason(detail) {
  const line = String(detail || "").split("\n")[0].trim();
  return line.replace(/^同步失败[:：]\s*/, "");
}

const SYNC_AGO = { minute: "sync.minutesAgo", hour: "sync.hoursAgo", day: "sync.daysAgo" };

// 同步中时的「上次同步 …」：derive 在 syncing 状态下不带相对时间，这里按 lastLoadedAt 现算，
// 措辞仍走 sync.* 三段（数字是占位，和 ok 态同一套文案）。
function lastSyncText(lastLoadedAt) {
  if (!lastLoadedAt) return "";
  const relative = relativeTime(Date.now() - lastLoadedAt);
  const suffix = relative.num ? t(SYNC_AGO[relative.unit] || "sync.minutesAgo") : t("sync.justNow");
  return `${t("sync.prefix")}${relative.num}${suffix}`;
}

function SyncStatus(v, sync) {
  const tooltip = sync.detail || t("footer.syncTooltip");

  if (sync.kind === "syncing") {
    const last = lastSyncText(v.lastLoadedAt);
    return h("Row", { gap: 6, alignItems: "center" }, [
      { type: "Spinner", props: { tw: `size-[12px] text-[${C.secondary}]` } },
      TX({ t: last ? `${t("footer.syncing")} · ${last}` : t("footer.syncing"), size: 11, color: C.secondary }),
    ]);
  }

  if (sync.kind === "error") {
    // 缺配置（缺 Key）时重试没有意义：整块改成打开宿主的 inputs 设置页。
    // settings.open 必须在原生点击里同步调用，探测结果由 scheduled 预取；不支持就退回 toast 说明。
    const reason = syncReason(sync.detail);
    const link = !!v.keyMissing;
    return h("Row", { gap: 6, alignItems: "center", onClick: link ? openSettings : undefined }, [
      ICO({ name: "alert", size: 12, color: C.amber }),
      TX({ t: t("footer.syncError"), size: 11, color: C.strong, tooltip }),
      reason ? TX({ t: reason, size: 11, color: C.secondary, tw: "max-w-[212px] truncate", tooltip }) : null,
      link ? TX({ t: t("footer.openSettings"), size: 11, weight: "medium", color: C.text }) : null,
    ]);
  }

  // 正常 / 从未同步：时钟 + 三段文案（中文「26 + 分钟前同步」，英文「Synced + 26 + m ago」）
  if (sync.kind === "never") {
    return h("Row", { gap: 6, alignItems: "center" }, [footerIcon("clock"), TX({ t: t("footer.never"), size: 11, color: C.secondary })]);
  }
  return h("Row", { gap: 6, alignItems: "center" }, [
    footerIcon("clock"),
    h("Row", { gap: 0, alignItems: "center" }, [
      sync.prefix ? TX({ t: sync.prefix, size: 11, color: C.secondary }) : null,
      sync.num ? TX({ t: sync.num, size: 11, mono: true, color: C.secondary }) : null,
      TX({ t: sync.suffix, size: 11, color: C.secondary, tooltip }),
    ]),
  ]);
}

/* ---------------- 右：「更新数据」 ---------------- */

function ActionButton({ label, icon, onClick, dim = false }) {
  return h("Row", { gap: 4, alignItems: "center", onClick, tw: dim ? "opacity-[0.48]" : "" }, [
    footerIcon(icon),
    TX({ t: label, size: 11, color: C.secondary, hover: onClick ? C.text : undefined }),
  ]);
}

export function Footer(v, env) {
  const sync = syncLabel(v.sync);
  const syncing = sync.kind === "syncing";
  // 缺 Key = 没链接：右侧不显示「更新数据」
  const linked = !v.keyMissing;
  // 「更新数据」= 用量同步 + 所有订阅额度刷新（上游 updatePanelData）
  const update = () => {
    void reload(env);
    retryQuota();
  };

  return h(
    "Row",
    {
      height: L.footerHeight, // 含上下内边距（宿主按 border-box 计）
      alignItems: "center",
      paddingX: L.textInset,
      paddingTop: 10,
      paddingBottom: 10,
    },
    [
      SyncStatus(v, sync),
      { type: "Spacer" },
      linked
        ? ActionButton({
            label: sync.kind === "error" ? t("footer.retryUpdate") : t("footer.update"),
            icon: "refresh",
            onClick: syncing ? undefined : update,
            dim: syncing,
          })
        : null,
    ].filter(Boolean),
  );
}
