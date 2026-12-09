// 头部栏：40 高（上 12 + 标题行 20 + 下 8），左右 28。
// 左「Vibe Usage」，右侧三入口间距 16（网页版 ↗ / 排行榜 ↗ / 分享）。

import { t } from "../i18n.js";
import { state } from "../state.js";
import { C, ICO, L, TX, h } from "./theme.js";
import { LINKS } from "./labels.js";
import { copyPanel } from "../share.js";

function webLink(label, url) {
  return h("Row", { gap: 3, alignItems: "center" }, [
    { type: "Link", props: { text: label, url, tw: `text-[13px] text-[${C.secondary}] hover:text-[${C.text}]` } },
    ICO({ name: "arrowUpRight", size: 7, color: C.secondary, opacity: 0.8 }),
  ]);
}

// 分享：截图 → 剪贴板（顶部入口，与右键菜单里的「复制面板图」同一个动作）。
// 生成期间换成 spinner：点下去没反馅会让人以为没生效。
function shareButton() {
  return h(
    "Row",
    {
      key: "share-button",
      width: 14,
      height: 14,
      tw: "items-center justify-center",
      onClick: () => copyPanel(),
    },
    [
      state.sharing
        ? { type: "Spinner", props: { tw: `size-[12px] text-[${C.secondary}]` } }
        : ICO({ name: "share", size: 12, color: C.secondary }),
    ],
  );
}

export function Header() {
  return h(
    "Row",
    {
      height: L.headerHeight, // 含上下内边距（宿主按 border-box 计）
      gap: 16,
      alignItems: "center",
      paddingX: L.textInset,
      paddingTop: 12,
      paddingBottom: 8,
    },
    [
      TX({ t: "Vibe Usage", size: 13, weight: "semibold", tracking: -0.13 }),
      { type: "Spacer" },
      webLink(t("header.web"), LINKS.web),
      webLink(t("header.rank"), LINKS.rank),
      shareButton(),
    ],
  );
}
