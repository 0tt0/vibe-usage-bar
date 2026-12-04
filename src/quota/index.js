// 配额数据层入口：并发读取五个产品，单个失败不影响其他；失败合并保留上一轮的窗口。
// 产品清单固定（claude / codex / gemini / grok + cursor 占位），不做中转站。

import { errorState } from "./http.js";
import { PROVIDER_HINTS, PROVIDER_IDS, PROVIDER_NAMES, PROVIDER_URLS } from "./types.js";
import { fetchClaude } from "./providers/claude.js";
import { fetchCodex } from "./providers/codex.js";
import { fetchGemini } from "./providers/gemini.js";
import { fetchGrok } from "./providers/grok.js";

const FETCHERS = {
  claude: fetchClaude,
  codex: fetchCodex,
  gemini: fetchGemini,
  grok: fetchGrok,
};

// Cursor 3.27 起把本机登录态加密，没有可读的凭据来源：固定显示「未登录」而不是假装在读。
function cursorPlaceholder() {
  return {
    id: "cursor",
    kind: "builtin",
    name: PROVIDER_NAMES.cursor,
    url: PROVIDER_URLS.cursor,
    status: "missing",
    windows: [],
    error: { key: "quota.error.cursorLocked" },
    hint: { key: PROVIDER_HINTS.cursor },
  };
}

function providerError(id, error) {
  const state = errorState(error);
  return {
    id,
    kind: "builtin",
    name: PROVIDER_NAMES[id],
    url: PROVIDER_URLS[id],
    status: state.missing ? "missing" : "error",
    windows: [],
    error: { key: state.key, args: state.args },
    hint: { key: PROVIDER_HINTS[id] },
  };
}

/** 单个产品：异常一律折成 error/missing 卡片，不向上抛。 */
async function loadProvider(id, options = {}) {
  if (id === "cursor") return cursorPlaceholder();
  try {
    return await FETCHERS[id](options);
  } catch (error) {
    return providerError(id, error);
  }
}

/**
 * 并发跑全部内置产品。返回顺序固定 = PROVIDER_IDS，UI 行序稳定。
 * @param {{claudeCredentials?: string, codexAuth?: string}} [options]
 */
export async function loadAll(options = {}) {
  return Promise.all(PROVIDER_IDS.map((id) => loadProvider(id, options)));
}

/**
 * 失败合并（state.ts:379-393）：成功就刷新 updatedAt；失败但有旧窗口时保留旧数据只换文案，
 * 这样一次网络抖动不会让卡片突然空掉。
 * @param {import("./types.js").ProviderUsage|undefined} previous
 * @param {import("./types.js").ProviderUsage} next
 */
export function mergeUsage(previous, next) {
  if (next.status === "ok") return { ...next, updatedAt: Date.now() };
  const hadData = Boolean(previous && (previous.windows.length || (previous.extras && previous.extras.length)));
  if (next.status === "error" && previous && hadData) {
    return {
      ...next,
      windows: previous.windows,
      extras: previous.extras,
      plan: previous.plan,
      updatedAt: previous.updatedAt,
    };
  }
  return next;
}
