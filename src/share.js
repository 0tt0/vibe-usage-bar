// 分享图：面板截图 → 剪贴板 / 另存 PNG。
// 所有失败路径都 toast，不向 UI 抛错（点击回调里不能留下未捕获的 rejection）。

import { t } from "./i18n.js";

// toast 文案在 i18n 的 toast.*：成功句带「已」，失败句带「失败」，句式统一；细节（错误原文）跟在冒号后。

function host() {
  return typeof $metrix !== "undefined" && $metrix ? $metrix : null;
}

function toast(message) {
  const metrix = host();
  if (metrix && typeof metrix.toast === "function") metrix.toast(message);
}

const reason = (err) => String((err && err.message) || err || t("error.unknown"));

async function supported(metrix, name) {
  if (typeof metrix.caniuse !== "function") return false;
  try {
    return !!(await metrix.caniuse(name));
  } catch {
    return false;
  }
}

// 截图固定 2x + 深色，与 README 里的预览一致。
async function capture(metrix) {
  if (!metrix.panel || typeof metrix.panel.screenshot !== "function") {
    throw new Error(t("toast.noScreenshot"));
  }
  return metrix.panel.screenshot({ output: "blob", scale: 2, theme: "dark" });
}

export async function copyPanel() {
  const metrix = host();
  if (!metrix) return toast(t("toast.noScreenshot"));
  try {
    if (!(await supported(metrix, "panel.screenshot"))) return toast(t("toast.noScreenshot"));
    if (typeof navigator === "undefined" || !navigator.clipboard || typeof ClipboardItem !== "function") {
      return toast(t("toast.noClipboard"));
    }
    const blob = await capture(metrix);
    if (!blob) return toast(t("toast.captureFailed"));
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    toast(t("toast.copied"));
  } catch (err) {
    toast(t("toast.copyFailed", reason(err)));
  }
}

// 宿主没有 $metrix.dialog.save：另存走 dialog 能力 + showSaveDialog + writeFile(Blob 字节)。
export async function savePanel() {
  const metrix = host();
  if (!metrix) return toast(t("toast.noScreenshot"));
  try {
    if (!(await supported(metrix, "panel.screenshot"))) return toast(t("toast.noScreenshot"));
    if (
      typeof metrix.showSaveDialog !== "function" ||
      typeof metrix.writeFile !== "function" ||
      !(await supported(metrix, "dialog"))
    ) {
      return toast(t("toast.noSaveDialog"));
    }
    const blob = await capture(metrix);
    if (!blob) return toast(t("toast.captureFailed"));
    const dest = await metrix.showSaveDialog({ defaultPath: fileName() });
    if (!dest) return; // 用户取消
    await metrix.writeFile(dest, await blob.arrayBuffer());
    toast(t("toast.saved", dest));
  } catch (err) {
    toast(t("toast.saveFailed", reason(err)));
  }
}

function fileName() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `vibe-usage-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}.png`;
}
