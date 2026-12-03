// Vibe Usage 官方 mark：带缺口的方框 + 像素风 U（取自 vibe-usage-app 的 icon-source.svg）。
// 构建脚本也从这里取根元素图标，故与 UI 图标分开。

import { U_PATH } from "./brand-mark.js";

// 官方像素 U 的精确 path（12 KB，用于根图标）
const U = U_PATH;
// 方框的五段（右上角缺一块，和官方图标一致）。
const FRAME =
  '<rect x="60" y="540" width="480" height="60"/>' +
  '<rect x="60" width="420" height="60"/>' +
  '<rect x="540" y="120" width="60" height="480"/>' +
  '<rect width="60" height="540"/>' +
  '<rect x="480" y="60" width="60" height="60"/>';

// 根元素图标（白底黑 mark），用于主窗口 / 目录 / 侧边栏
export const ICON =
  "data:image/svg+xml," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600"><rect width="600" height="600" fill="#fff"/><g fill="#000">${FRAME}<path d="${U}"/></g></svg>`
  );

// 菜单栏 tray.content 的 Icon 只收 ≤2048 UTF-8 字节的内联 SVG，而上面的官方 path 有 12 KB。
// 这里用同一构图的几何简化版（方框 + 圆角 U，约 0.4 KB），18 px 下看不出差别。
const U_SMALL = "M222 177V323A78 98 0 0 0 378 323V177H358.5V323A58.5 78.5 0 0 1 241.5 323V177Z";
export const MARK_SMALL =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" fill="currentColor">${FRAME}<path d="${U_SMALL}"/></svg>`;

// 单色 mark（透明底，currentColor）：菜单栏 template 与小组件 Icon 都用它。
// 与根图标同一个构图（缺口方框 + U），只是没有白底，系统按 alpha 取单色。
export const MARK =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" fill="currentColor">${FRAME}<path d="${U}"/></svg>`;
