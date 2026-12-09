// 分享：面板图 → 剪贴板 / 另存 PNG，以及 800×480 的品牌分享卡（$metrix.html.render）。
// 所有失败路径都 toast，不向 UI 抛错（点击回调里不能留下未捕获的 rejection）。

import { canIUse, invalidate, toast } from "./host.js";
import { t } from "./i18n.js";
import { state, setSharing, view } from "./store.js";
import { CARD_HEIGHT, CARD_WIDTH, cardFileName, cardHTML } from "./ui/card.js";

// toast 文案在 i18n 的 toast.*：成功句带「已」，失败句带「失败」，句式统一；细节（错误原文）跟在冒号后。

function host() {
  return typeof $metrix !== "undefined" && $metrix ? $metrix : null;
}

const reason = (err) => String((err && err.message) || err || t("error.unknown"));

// 截图固定 2x + 深色，与 README 里的预览一致。
async function capture(metrix) {
  if (!metrix.panel || typeof metrix.panel.screenshot !== "function") {
    throw new Error(t("toast.noScreenshot"));
  }
  return metrix.panel.screenshot({ output: "blob", scale: 2, theme: "dark" });
}

// 另存需要 dialog 能力 + showSaveDialog + writeFile（宿主没有 $metrix.dialog.save）
async function saveSupported(metrix) {
  if (typeof metrix.showSaveDialog !== "function" || typeof metrix.writeFile !== "function") return false;
  return canIUse("dialog");
}

export async function copyPanel() {
  const metrix = host();
  if (!metrix) return toast(t("toast.noScreenshot"));
  // 头部那个位置在生成期间换成 spinner：截图 + 写剪贴板在 2x 下要几百毫秒
  setSharing(true);
  try {
    if (!(await canIUse("panel.screenshot"))) return toast(t("toast.noScreenshot"));
    if (typeof navigator === "undefined" || !navigator.clipboard || typeof ClipboardItem !== "function") {
      return toast(t("toast.noClipboard"));
    }
    const blob = await capture(metrix);
    if (!blob) return toast(t("toast.captureFailed"));
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    toast(t("toast.copied"));
  } catch (err) {
    toast(t("toast.copyFailed", reason(err)));
  } finally {
    setSharing(false);
  }
}

// 弹保存框并写入字节；用户取消返回 { cancelled: true }，不算失败
async function saveBlob(metrix, blob, defaultPath) {
  const dest = await metrix.showSaveDialog({ defaultPath });
  if (!dest) return { cancelled: true };
  await metrix.writeFile(dest, await blob.arrayBuffer());
  return { path: dest };
}

export async function savePanel() {
  const metrix = host();
  if (!metrix) return toast(t("toast.noScreenshot"));
  try {
    if (!(await canIUse("panel.screenshot"))) return toast(t("toast.noScreenshot"));
    if (!(await saveSupported(metrix))) return toast(t("toast.noSaveDialog"));
    const blob = await capture(metrix);
    if (!blob) return toast(t("toast.captureFailed"));
    const result = await saveBlob(metrix, blob, fileName());
    if (result.cancelled) return; // 用户取消
    toast(t("toast.saved", result.path));
  } catch (err) {
    toast(t("toast.saveFailed", reason(err)));
  }
}

/* ---------------- 分享卡：html.render → 临时卡视图 → 截图取字节 ---------------- */
// 宿主 0.4.2 的已知空缺：$metrix.html.render 只返回不透明的 metrix-image:// 引用，
// 没有 image-ref → 字节的 API（image.load / readFile 都取不到 PNG 字节），writeFile 只收
// string/ArrayBuffer/TypedArray。所以卡必须先作为 Image 节点由 panel 提交，再用
// panel.screenshot 取 PNG 字节。以后宿主补了「image → bytes」就能删掉这段 swap，直接写字节。
//
// 回退顺序：canIUse("html.render") 或 panel.state().open 不满足 → savePanel()；
// 渲染/截图/写盘任一步失败 → 撤销卡视图后 savePanel()。

// Worker 没有 rAF：两次 setTimeout（0 与 ~60ms）让宿主完成一次 render 提交再截
const settle = () =>
  new Promise((resolve) => setTimeout(resolve, 0)).then(() => new Promise((resolve) => setTimeout(resolve, 60)));

async function panelOpen(metrix) {
  if (!metrix.panel || typeof metrix.panel.state !== "function" || typeof metrix.panel.open !== "function") return false;
  const current = await metrix.panel.state();
  if (current && current.open) return true;
  const opened = await metrix.panel.open();
  return !!(opened && opened.open);
}

function restorePanel() {
  if (!state.card) return;
  state.card = null;
  invalidate();
}

function reveal(metrix, path) {
  if (!metrix || typeof metrix.showItemInFolder !== "function") return;
  try {
    // 保存目的地不在 <file> 授权里时宿主会拒绝：定位失败不影响文件已经写好
    void Promise.resolve(metrix.showItemInFolder(path)).catch(() => {});
  } catch {
    /* 忽略 */
  }
}

export async function saveCard() {
  const metrix = host();
  if (!metrix) return toast(t("toast.noScreenshot"));

  // 回退：撤销卡视图并等宿主提交一次普通面板，再走面板截图
  const fallback = async () => {
    restorePanel();
    await settle();
    return savePanel();
  };

  let opened = false;
  try {
    // panel.open() 需要在原生点击激活里尽早发起：先同步发起、再等 caniuse，
    // 否则多一次 await 之后可能已经丢掉激活，右键菜单里点「保存分享卡」会静默失败。
    const opening = Promise.resolve(panelOpen(metrix)).catch(() => false);
    opened = (await canIUse("html.render")) && (await opening);
  } catch {
    opened = false;
  }
  if (!opened) return fallback();

  try {
    // 保存框能力缺失时由 savePanel 给出原来的「不支持另存为」提示，这里不重复 toast
    if (!(await saveSupported(metrix))) return fallback();
    const image = await metrix.html.render({
      html: cardHTML(view()),
      viewport: { width: CARD_WIDTH, height: CARD_HEIGHT, scale: 1 },
      readyScript: "await document.fonts.ready;",
      timeoutMs: 6000,
    });
    if (!image || !image.src) throw new Error(t("toast.captureFailed"));

    // 临时把面板换成整块卡图（不留 Header / Footer），截到的才是卡本身
    state.card = { src: image.src };
    invalidate();
    await settle();
    // 注意：scale 2 → 落盘的 PNG 是 1600×960（视口仍是 800×480）
    const blob = await metrix.panel.screenshot({
      output: "blob",
      width: CARD_WIDTH,
      height: CARD_HEIGHT,
      scale: 2,
      theme: "dark",
    });
    if (!blob) throw new Error(t("toast.captureFailed"));

    const result = await saveBlob(metrix, blob, cardFileName());
    if (result.cancelled) return; // 用户取消：finally 恢复面板，不报错
    toast(t("toast.cardSaved", result.path));
    reveal(metrix, result.path);
    return;
  } catch {
    toast(t("toast.cardFallback"));
    return fallback();
  } finally {
    restorePanel();
  }
}

function fileName() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `vibe-usage-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}.png`;
}
