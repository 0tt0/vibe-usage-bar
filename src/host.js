// 宿主能力探测：$metrix 是 Worker 全局，Node 下不存在，所以一律先取 host() 再判定。
// 所有可选能力都走 canIUse()：未声明 / 旧宿主一律返回 false，调用方据此降级。

const host = () => (typeof $metrix !== "undefined" && $metrix ? $metrix : null);

export function timeZone() {
  const metrix = host();
  if (metrix && typeof metrix.timeZone === "string" && metrix.timeZone) return metrix.timeZone;
  try {
    return new Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

// 宿主显示语言（BCP 47，如 zh-Hans / en-US）；拿不到时返回 null，调用方沿用 navigator.language
export async function appLocale() {
  const metrix = host();
  if (!metrix || typeof metrix.system !== "function") return null;
  try {
    const locale = await metrix.system("app.locale");
    return locale ? String(locale) : null;
  } catch {
    return null;
  }
}

export function invalidate() {
  const metrix = host();
  if (metrix && typeof metrix.invalidate === "function") metrix.invalidate();
}

/* ---------------- 外观 ---------------- */

// 面板外观跟随系统深色模式：需要 <script apis="match-media">（build.mjs 的 APIS）。
// render 是同步的，所以这里只读缓存的 MediaQueryList；系统切换时 invalidate() 让 Worker
// 重渲染一次，下次 render 再读 matches。未声明 / 旧宿主 / matchMedia 抛错一律降级到 "dark"。
const DARK_QUERY = "(prefers-color-scheme: dark)";

let scheme; // MediaQueryList；null = 宿主不支持
let probed = false; // 探测过（成功或失败）就不再重试
let watching = false; // change 监听已尝试过挂（挂不上也只读启动时的一次）

function probeScheme() {
  probed = true;
  try {
    if (typeof matchMedia !== "function") return null;
    const query = matchMedia(DARK_QUERY);
    return query && typeof query.matches === "boolean" ? query : null;
  } catch {
    return null;
  }
}

function watchScheme(query) {
  try {
    if (typeof query.addEventListener === "function") query.addEventListener("change", invalidate);
    else if (typeof query.addListener === "function") query.addListener(invalidate);
  } catch {
    // 挂不上监听就只在每次 render 时读 matches
  }
}

export function appearance() {
  if (!probed) scheme = probeScheme();
  if (!scheme) return "dark";
  if (!watching) {
    watching = true;
    watchScheme(scheme);
  }
  return scheme.matches ? "dark" : "light";
}

// caniuse 覆盖可选能力（render.notch / html.render / settings.open …）与宿主路径；
// 未声明、旧宿主、staging 都返回 false，不需要额外声明
export async function canIUse(name) {
  const metrix = host();
  if (!metrix || typeof metrix.caniuse !== "function") return false;
  try {
    return !!(await metrix.caniuse(name));
  } catch {
    return false;
  }
}

export function toast(message) {
  const metrix = host();
  if (!metrix || typeof metrix.toast !== "function") return;
  try {
    metrix.toast(message);
  } catch {
    // toast 失败不影响主流程
  }
}

// 打开本看板的面板（通知点击用）。$metrix.panel.open 不需要声明，旧宿主回落到 togglePanel。
export function openPanel() {
  const metrix = host();
  if (!metrix) return;
  try {
    if (metrix.panel && typeof metrix.panel.open === "function") {
      void Promise.resolve(metrix.panel.open()).catch(() => {});
    } else if (typeof metrix.togglePanel === "function") {
      metrix.togglePanel();
    }
  } catch {
    // 面板不可用：静默
  }
}

// $metrix.settings.open 必须在原生点击回调里同步调用一次（0.4.2），所以探测放在 scheduled，
// 点击时只读缓存标志；返回 false 时调用方给出降级文案。
let settingsOpen = false;

export async function detectSettingsOpen() {
  settingsOpen = await canIUse("settings.open");
  return settingsOpen;
}

export function openInputsSettings() {
  const metrix = host();
  if (!settingsOpen || !metrix || !metrix.settings || typeof metrix.settings.open !== "function") return false;
  try {
    void Promise.resolve(metrix.settings.open({ section: "inputs" })).catch(() => {});
    return true;
  } catch {
    return false;
  }
}

// $metrix.secret 未声明或未设置时会 throw
export function secretValue(name) {
  const metrix = host();
  if (!metrix) return null;
  try {
    const value = metrix.secret(name);
    return value ? String(value).trim() || null : null;
  } catch {
    return null;
  }
}

// 宿主用户名（$metrix.userName，Worker 启动时的进程用户名）。钥匙串账号候选要用它。
export function userName() {
  const metrix = host();
  if (!metrix) return null;
  try {
    return typeof metrix.userName === "string" && metrix.userName ? metrix.userName : null;
  } catch {
    return null;
  }
}

// 系统凭据存储（macOS 钥匙串）：必须在 <permissions> 里声明同 service/account 的 <credential>。
// 未声明 / 旧宿主 / 用户拒绝授权都返回 null，调用方据此回落到文件路径或「未登录」。
export async function readCredentialText(service, account) {
  const metrix = host();
  if (!metrix || typeof metrix.readCredential !== "function" || !account) return null;
  if (!(await canIUse("readCredential"))) return null;
  try {
    const value = await metrix.readCredential(service, account);
    return value ? String(value) : null;
  } catch {
    return null;
  }
}

// 读不到文件（权限未授予 / 不存在）时返回 null
export async function readFileText(path) {
  const metrix = host();
  if (!metrix || typeof metrix.readFile !== "function") return null;
  try {
    return await metrix.readFile(path);
  } catch {
    return null;
  }
}
