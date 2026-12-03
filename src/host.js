// 宿主能力探测：$metrix 是 Worker 全局，Node 下不存在，所以一律先 typeof 判定再取。

export function timeZone() {
  if (typeof $metrix !== "undefined" && $metrix && typeof $metrix.timeZone === "string" && $metrix.timeZone) {
    return $metrix.timeZone;
  }
  try {
    return new Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

// 宿主显示语言（BCP 47，如 zh-Hans / en-US）；拿不到时返回 null，调用方沿用 navigator.language
export async function appLocale() {
  if (typeof $metrix === "undefined" || !$metrix || typeof $metrix.system !== "function") return null;
  try {
    const locale = await $metrix.system("app.locale");
    return locale ? String(locale) : null;
  } catch {
    return null;
  }
}

export function invalidate() {
  if (typeof $metrix !== "undefined" && $metrix && typeof $metrix.invalidate === "function") $metrix.invalidate();
}

// $metrix.secret 未声明或未设置时会 throw
export function secretValue(name) {
  if (typeof $metrix === "undefined" || !$metrix) return null;
  try {
    const value = $metrix.secret(name);
    return value ? String(value).trim() || null : null;
  } catch {
    return null;
  }
}

// 读不到文件（权限未授予 / 不存在）时返回 null
export async function readFileText(path) {
  if (typeof $metrix === "undefined" || !$metrix || typeof $metrix.readFile !== "function") return null;
  try {
    return await $metrix.readFile(path);
  } catch {
    return null;
  }
}
