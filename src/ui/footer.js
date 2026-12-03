// 底部栏：38 高（上下 10 + 行 18），左右 28。
// 左「展开详情 ⌄」13pt 主色；右同步状态（图标 + 11pt 文案），点击重新拉取。

import { openInputsSettings, toast } from "../host.js";
import { t } from "../i18n.js";
import { reload, state, toggleExpanded } from "../store.js";
import { C, ICO, L, TX, h } from "./theme.js";
import { syncLabel } from "./labels.js";

// 打开宿主的「输入」设置页（API Key 在这里）；不支持时用原来的说明文案提示
function openSettings() {
  if (!openInputsSettings()) toast(t("error.noKey"));
}

function expandButton() {
  const expanded = !!state.expanded;
  const label = expanded ? t("footer.collapse") : t("footer.expand");
  return h("Row", { gap: 8, alignItems: "center", onClick: toggleExpanded }, [
    TX({ t: label, size: 13, color: C.text }),
    ICO({ name: expanded ? "chevronUp" : "chevronDown", size: 9, color: C.text, opacity: 0.7 }),
  ]);
}

// 同步状态：文案只从 view().sync 派生（措辞在 labels.syncLabel 一处定义）。
// prefix / num / suffix 三段零间距拼接：中文是「26 + 分钟前同步」，英文是「Synced + 26 + m ago」。
// 失败原因可能带 HTTP 状态码，只进 tooltip，不占主文案。
function SyncBlock(v, env) {
  const sync = syncLabel(v.sync);
  const refresh = () => reload(env);
  const tooltip = sync.detail || t("footer.syncTooltip");
  const retryLabel = t("footer.retry");

  if (sync.kind === "syncing") {
    return h("Row", { gap: 6, alignItems: "center" }, [
      { type: "Spinner", props: { tw: `size-[12px] text-[${C.secondary}]` } },
      TX({ t: sync.suffix, size: 11, color: C.secondary }),
    ]);
  }
  if (sync.kind === "error") {
    // 缺配置（缺 Key）时重试没有意义：按钮改成打开宿主的 inputs 设置页，仍保留原来的说明文案。
    // settings.open 必须在原生点击里同步调用，探测结果由 scheduled 预取；不支持就退回 toast 说明。
    if (v.keyMissing) {
      return h("Row", { gap: 6, alignItems: "center", onClick: openSettings }, [
        ICO({ name: "alert", size: 12, color: C.red }),
        TX({ t: sync.suffix, size: 11, color: C.strong, tooltip: t("error.noKey") }),
        TX({ t: t("footer.openSettings"), size: 11, weight: "medium", color: C.text }),
      ]);
    }
    return h("Row", { gap: 6, alignItems: "center", onClick: refresh }, [
      ICO({ name: "alert", size: 12, color: C.red }),
      TX({ t: sync.suffix, size: 11, color: C.strong, tooltip }),
      TX({ t: retryLabel, size: 11, weight: "medium", color: C.text, tw: "pl-0.5" }),
    ]);
  }
  return h("Row", { gap: 6, alignItems: "center", onClick: refresh }, [
    ICO({ name: "sync", size: 12, color: C.secondary }),
    h("Row", { gap: 0, alignItems: "center" }, [
      sync.prefix ? TX({ t: sync.prefix, size: 11, color: C.secondary }) : null,
      sync.num ? TX({ t: sync.num, size: 11, mono: true, color: C.secondary }) : null,
      TX({ t: sync.suffix, size: 11, color: C.secondary, tooltip }),
    ]),
  ]);
}

export function Footer(v, env) {
  return h(
    "Row",
    {
      height: L.footerHeight, // 含上下内边距（宿主按 border-box 计）
      alignItems: "center",
      paddingX: L.textInset,
      paddingTop: 10,
      paddingBottom: 10,
    },
    [expandButton(), { type: "Spacer" }, SyncBlock(v, env)],
  );
}
