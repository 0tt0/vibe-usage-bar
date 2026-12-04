// Gemini（Google Cloud Code Assist）：~/.gemini/oauth_creds.json 的 access_token / project_id，
// POST v1internal:loadCodeAssist 取 plan（失败只丢 plan），再 POST v1internal:retrieveUserQuota。
// buckets[] 按模型分桶：remainingFraction → used = (1−f)·100，modelId → name，resetTime → resetsAt。
// 没有 span（不是时间窗），所以这一家的窗口不参与速率预测。

import { readJSONFile } from "../creds.js";
import { PROVIDER_HINTS, PROVIDER_NAMES, PROVIDER_URLS } from "../types.js";
import { QuotaError, asNumber, asTime, clampPct, readText, requestJSON } from "../http.js";

const DEFAULT_PATH = "~/.gemini/oauth_creds.json";
const BASE = "https://cloudcode-pa.googleapis.com";

export async function fetchGemini() {
  const file = await readJSONFile(DEFAULT_PATH);
  const access = readText(file.access_token);
  if (!access) throw new QuotaError("quota.error.noCred", [], { missing: true });
  const expiry = asTime(file.expiry_date);
  if (expiry && expiry < Date.now()) throw new QuotaError("quota.error.expired", [], { missing: true });

  const headers = {
    Authorization: `Bearer ${access}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  const init = (body) => ({ method: "POST", headers, body });

  let project = readText(file.project_id);
  let plan = "";
  try {
    const assist = await requestJSON(`${BASE}/v1internal:loadCodeAssist`, init("{}"));
    const projectValue = assist.cloudaicompanionProject;
    if (typeof projectValue === "string") project = projectValue;
    else if (projectValue && typeof projectValue === "object") project = readText(projectValue.id) || project;
    const tier = assist.currentTier;
    plan = readText(tier && tier.name) || readText(tier && tier.id) || "";
  } catch {
    // 额度可能单独可读：拿不到 plan 不影响 bundles
  }

  const quota = await requestJSON(
    `${BASE}/v1internal:retrieveUserQuota`,
    init(JSON.stringify(project ? { project } : {})),
  );
  const buckets = Array.isArray(quota.buckets) ? quota.buckets : [];
  const windows = [];
  for (const bucket of buckets) {
    if (!bucket || typeof bucket !== "object") continue;
    const remaining = asNumber(bucket.remainingFraction);
    const model = readText(bucket.modelId);
    if (remaining === undefined || !model) continue;
    windows.push({
      name: model.replace(/^gemini-/i, ""),
      used: clampPct((1 - remaining) * 100),
      resetsAt: asTime(bucket.resetTime),
    });
  }
  if (!windows.length) throw new QuotaError("quota.error.empty", [PROVIDER_NAMES.gemini]);
  windows.sort((a, b) => b.used - a.used);
  return {
    id: "gemini",
    kind: "builtin",
    name: PROVIDER_NAMES.gemini,
    url: PROVIDER_URLS.gemini,
    status: "ok",
    plan: plan || undefined,
    windows,
    hint: { key: PROVIDER_HINTS.gemini },
  };
}
