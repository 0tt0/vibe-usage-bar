// 本机凭据读取：文件（<file> 授权 + $metrix.readFile）与系统钥匙串（<credential> 授权）。
// 每家 CLI 的凭据格式不同，解析在各 provider 里，这里只负责「拿到原始文本」。

import { readCredentialText, readFileText, userName } from "../host.js";
import { QuotaError } from "./http.js";

/** 读文件原文；读不到（未授权 / 不存在 / 空文件）时返回 null。 */
export async function readTextFile(path) {
  const text = await readFileText(String(path || "").trim());
  if (!text || !text.trim()) return null;
  return text;
}

/** 读 JSON 文件；读不到抛 QuotaError(missing)，格式错抛 quota.error.badCred。 */
export async function readJSONFile(path) {
  const text = await readTextFile(path);
  if (!text) throw new QuotaError("quota.error.noCred", [], { missing: true });
  try {
    return JSON.parse(text);
  } catch {
    throw new QuotaError("quota.error.badCred");
  }
}

/**
 * 按账号候选依次读钥匙串；全部失败返回 null。
 * 宿主用户名优先（Claude Code 在 macOS 上用登录账号存），再退回固定的 claude-code-user。
 */
export async function readCredentialWithFallback(service, account) {
  const candidates = [];
  const user = userName();
  if (user && /^[a-zA-Z0-9._-]+$/.test(user)) candidates.push(user);
  if (account) candidates.push(account);
  for (const candidate of [...new Set(candidates)]) {
    const value = await readCredentialText(service, candidate);
    if (value && value.trim()) return value;
  }
  return null;
}
