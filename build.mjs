// 构建：esbuild 打包 src/main.js（format=esm，第三方库运行时从 esm.sh 引入），注入 .bar 模板写出 vibe-usage.bar。
//   node build.mjs         构建
//   node build.mjs --check 校验仓库内 vibe-usage.bar：XML 良构、CDATA 语法、与 src/ 构建一致
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ICON } from "./src/brand.js";

const OUT = "vibe-usage.bar";
const VERSION = "0.4.0";

// 声明的宿主能力（<script apis>）。build 时注入模板，check 时拿它和 src/ 的调用点比对。
// match-media 给 host.appearance() 用（面板跟随系统深浅色）。
const APIS = ["deadline", "intl", "clipboard", "screenshot", "dialog", "shell", "notification", "html", "localStorage", "match-media"];

async function bundle() {
  const result = await build({
    entryPoints: ["src/main.js"],
    bundle: true,
    format: "esm",
    target: "es2022",
    write: false,
    logLevel: "silent",
    // 第三方库运行时从 esm.sh 引入，构建期保持为 import 语句
    external: ["https://*"],
  });
  const js = result.outputFiles[0].text.trimEnd();
  if (js.includes("]]>")) throw new Error("esbuild 产物包含 CDATA 结束符 ]]>，无法嵌入 .bar");
  if (/\brequire\s*\(/.test(js)) throw new Error("esbuild 产物包含 require()，应为纯 ESM");
  return js;
}

// .bar 模板：根元素全部属性 + permissions + inputs + docs + script CDATA。
const template = js => `<bar protocol-version="0"
     id="vibe-usage"
     title="Vibe Usage"
     version="${VERSION}"
     license="MIT"
     category="ai"
     refresh="2m"
     placements="menubar"
     open-mode="flyout"
     material="solid"
     widget="true"
     notch="true"
     description="Your AI token spend and activity, in the menu bar."
     homepage="https://github.com/0tt0/vibe-usage-bar"
     icon="${ICON}">

  <locale lang="zh-Hans" description="菜单栏里的 AI 用量与花费" />

  <permissions>
    <network origin="https://esm.sh" />
    <network origin="https://vibefriends.com" />
    <network origin="https://api.iconify.design" />
    <network origin="https://api.anthropic.com" />
    <network origin="https://chatgpt.com" />
    <network origin="https://cloudcode-pa.googleapis.com" />
    <network origin="https://cli-chat-proxy.grok.com" />
    <file path="~/.vibe-usage/config.json" />
    <file path="~/.codex/auth.json" />
    <file path="~/.gemini/oauth_creds.json" />
    <file path="~/.grok/auth.json" />
    <file path="~/.claude/.credentials.json" />
    <file path="{{ inputs.claudeCredentials }}" />
    <credential service="Claude Code-credentials" account="{{ user.name }}" />
  </permissions>

  <inputs>
    <input name="trayFormat"
           type="select"
           default="both"
           label="Menu bar">
      <locale lang="zh-Hans" label="菜单栏" />
      <option value="both" label="Cost + Tokens"><locale lang="zh-Hans" label="费用 + Token" /></option>
      <option value="cost" label="Cost only"><locale lang="zh-Hans" label="仅费用" /></option>
      <option value="tokens" label="Tokens only"><locale lang="zh-Hans" label="仅 Token" /></option>
      <option value="icon" label="Icon only"><locale lang="zh-Hans" label="仅图标" /></option>
    </input>
    <input name="costAlert"
           type="number"
           label="Cost alert (today)"
           help="Notify once when today's cost reaches this amount. Leave empty to turn alerts off.">
      <locale lang="zh-Hans" label="今日花费提醒" help="今日花费达到这个金额时提醒一次；留空则不提醒。" />
    </input>
    <input name="tokenAlert"
           type="number"
           label="Token alert (today)"
           help="Notify once when today's tokens reach this count. Leave empty to turn alerts off.">
      <locale lang="zh-Hans" label="今日 Token 提醒" help="今日 Token 达到这个数量时提醒一次；留空则不提醒。" />
    </input>
    <input name="apiKey"
           type="secret"
           label="API key"
           help="Starts with vbu_. Leave empty to read ~/.vibe-usage/config.json.">
      <locale lang="zh-Hans" label="API Key" help="以 vbu_ 开头。留空则读取本机 ~/.vibe-usage/config.json。" />
    </input>
    <input name="claudeCredentials"
           type="file"
           default="~/.claude/.credentials.json"
           label="Claude credentials"
           help="Only used for the quota card. Leave empty to try the default path, then the macOS keychain.">
      <locale lang="zh-Hans" label="Claude 凭据" help="只给订阅配额卡用。留空则先读默认路径，再读 macOS 钥匙串。" />
    </input>
    <input name="quotaClaude" type="bool" default="true" label="Quota: Claude"
           help="Show the Claude subscription on the quota card.">
      <locale lang="zh-Hans" label="配额：Claude" help="在订阅配额卡里显示 Claude。" />
    </input>
    <input name="quotaCodex" type="bool" default="true" label="Quota: Codex"
           help="Show the Codex subscription on the quota card.">
      <locale lang="zh-Hans" label="配额：Codex" help="在订阅配额卡里显示 Codex。" />
    </input>
    <input name="quotaGemini" type="bool" default="true" label="Quota: Gemini"
           help="Show the Gemini subscription on the quota card.">
      <locale lang="zh-Hans" label="配额：Gemini" help="在订阅配额卡里显示 Gemini。" />
    </input>
    <input name="quotaGrok" type="bool" default="true" label="Quota: Grok"
           help="Show the Grok subscription on the quota card.">
      <locale lang="zh-Hans" label="配额：Grok" help="在订阅配额卡里显示 Grok。" />
    </input>
    <input name="quotaRemaining"
           type="bool"
           default="false"
           label="Quota: show remaining"
           help="Show the remaining share instead of the used share on the quota card.">
      <locale lang="zh-Hans" label="配额：显示剩余" help="订阅配额卡里的百分比改显示剩余份额（默认显示已用）。" />
    </input>
  </inputs>

  <docs><![CDATA[Reads your usage from vibefriends.com with the API key of the vibe-usage CLI: leave the key empty to use ~/.vibe-usage/config.json, or paste one in settings. Costs, tokens, active time and the trend curve follow the selected period (today, 24H, 7D, 30D, 90D). The panel language follows Metrix.Bar's display language.]]><locale lang="zh-Hans"><![CDATA[数据来自 vibefriends.com，用 vibe-usage CLI 的 API Key 读取：留空即读本机 ~/.vibe-usage/config.json，也可在设置里粘贴。费用、Token、活跃时长与趋势曲线跟随所选周期（今天 / 24H / 7D / 30D / 90D）。界面语言跟随 Metrix.Bar 显示语言。]]></locale></docs>

  <script apis="${APIS.join(" ")}"><![CDATA[
${js}
  ]]></script>
</bar>
`;

// ---- apis 与调用点审计 ----
// 每条规则 = 一个 <script apis> 能力名 + 会用到它的调用点。
// 缺声明 → 构建失败（宿主对未声明的能力是静默降级，只能在这里拦）；
// 声明未用 → 只提示（可能是有意的兼容备份）。
// 调用点有两种写法：$metrix.xxx(...) 与别名 metrix.xxx(...)（host() 返回的宿主对象），
// 所以模式统一成「$metrix.路径 或 .路径(」。
const call = (path) => new RegExp(`\\$metrix\\.${path}\\b|\\.${path}\\s*\\(`);

const API_RULES = [
  { api: "deadline", patterns: [/\bdeadline\.(set|cancel)\b/] },
  { api: "shell", patterns: [call("openURL"), call("openPath"), call("showItemInFolder"), call("beep")] },
  { api: "dialog", patterns: [call("showSaveDialog"), call("showOpenDialog"), call("writeFile"), call("showMessageBox")] },
  { api: "app", patterns: [call("quit")] },
  { api: "screenshot", patterns: [call("panel\\.screenshot")] },
  { api: "html", patterns: [call("html\\.render")] },
  { api: "image", patterns: [call("image\\.load")] },
  { api: "notification", patterns: [/\bnew Notification\s*\(/, call("notify")] },
  { api: "clipboard", patterns: [/\bnavigator\.clipboard\b/, /\bClipboardItem\b/] },
  { api: "intl", patterns: [/\bIntl\./] },
  { api: "localStorage", patterns: [/\blocalStorage\b/] },
  { api: "match-media", patterns: [/\bmatchMedia\b/] },
  { api: "caches", patterns: [/\bglobalThis\.caches\b/, /\bcaches\.(default|open)\b/] },
  { api: "sqlite", patterns: [call("sqlite")] },
  { api: "websocket", patterns: [/\bnew WebSocket\b/] },
];

function sourceFiles(dir = "src") {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(path));
    else if (entry.name.endsWith(".js")) out.push(path);
  }
  return out.sort();
}

// 返回 { missing: [{api, at[]}], unused: [api] }；调用方决定打印与失败
function auditApis(apis = APIS) {
  const used = new Map();
  for (const file of sourceFiles()) {
    readFileSync(file, "utf8")
      .split("\n")
      .forEach((line, index) => {
        for (const rule of API_RULES) {
          if (!rule.patterns.some((pattern) => pattern.test(line))) continue;
          const at = used.get(rule.api) || [];
          at.push(`${file}:${index + 1}`);
          used.set(rule.api, at);
        }
      });
  }
  const declared = new Set(apis);
  const missing = [...used.entries()]
    .filter(([api]) => !declared.has(api))
    .map(([api, at]) => ({ api, at }));
  const unused = [...declared].filter((api) => !used.has(api));
  return { missing, unused, used };
}

// <permissions> 侧的核对：调度里用到的本机文件必须真的在模板里授过权，
// 否则 --check 通过、真机却静默读不到（readFileText 返回 null）。
function auditPermissions(barSource) {
  const js = readFileSync("src/host.js", "utf8");
  const needsFile = /metrix\.readFile\s*\(/.test(js) || /\$metrix\.readFile\s*\(/.test(js);
  if (needsFile && !/<file\s+path=/.test(barSource)) {
    throw new Error("apis 审计未通过：src 用了 $metrix.readFile，但 .bar 模板里没有 <file path=\"…\" /> 授权");
  }
  console.log(`permissions 审计：<file> ${/<file\s+path=/.test(barSource) ? "已声明" : "未声明"}（readFile ${needsFile ? "在用" : "未用"}）`);
}

// 配额数据层的外部依赖：src/quota 里引用的站点与本机文件必须在模板里真的授过权。
// 两边都核对：声明了但代码里不用（清单过期）也只提示，代码用了却没声明直接失败。
const QUOTA_ORIGINS = [
  "https://api.anthropic.com",
  "https://chatgpt.com",
  "https://cloudcode-pa.googleapis.com",
  "https://cli-chat-proxy.grok.com",
];
const QUOTA_FILES = ["~/.codex/auth.json", "~/.gemini/oauth_creds.json", "~/.grok/auth.json", "~/.claude/.credentials.json"];

function auditQuotaPermissions(barSource) {
  const used = sourceFiles("src/quota").map((file) => readFileSync(file, "utf8")).join("\n");
  const problems = [];
  for (const origin of QUOTA_ORIGINS) {
    if (!used.includes(origin)) problems.push(`  - ${origin}：清单里有，但 src/quota 已不引用`);
    if (!barSource.includes(`<network origin="${origin}"`)) problems.push(`  - ${origin}：src/quota 在用，但模板缺 <network>`);
  }
  for (const path of QUOTA_FILES) {
    if (!used.includes(path)) problems.push(`  - ${path}：清单里有，但 src/quota 已不引用`);
    if (!barSource.includes(`<file path="${path}"`)) problems.push(`  - ${path}：src/quota 在读，但模板缺 <file>`);
  }
  if (!/<credential\s+service="Claude Code-credentials"\s+account="\{\{ user.name \}\}"\s*\/>/.test(barSource)) {
    problems.push(`  - <credential service="Claude Code-credentials"> 未声明（钥匙串回退会一直失败）`);
  }
  if (problems.length) throw new Error(`配额权限审计未通过：\n${problems.join("\n")}`);
  console.log(`配额权限审计：${QUOTA_ORIGINS.length} 个站点 + ${QUOTA_FILES.length} 个文件 + 1 条钥匙串凭据均已声明`);
}

function reportApis() {
  const { missing, unused, used } = auditApis();
  if (missing.length) {
    const detail = missing.map(({ api, at }) => `  - ${api}：${at.join("、")}`).join("\n");
    throw new Error(`apis 缺少声明（调用点在 src/）:\n${detail}\n请在 build.mjs 的 APIS 里补上。`);
  }
  const lines = [`apis 审计：${APIS.length} 项声明，${used.size} 项在用`];
  if (unused.length) lines.push(`  提示：声明未用 ${unused.join("、")}`);
  for (const [api, at] of [...used.entries()].sort()) lines.push(`  ✓ ${api} ← ${at.length} 处`);
  console.log(lines.join("\n"));
}

// 从 .bar 提取 CDATA 脚本（校验用）
function extractScript(src) {
  const m = src.match(/<script[^>]*><!\[CDATA\[([\s\S]*?)\]\]><\/script>/);
  if (!m) throw new Error("script CDATA not found");
  return m[1];
}

function validate(path) {
  const src = readFileSync(path, "utf8");
  if (!/^\s*<bar\b/.test(src)) throw new Error("bar 根元素开头异常");
  if (!src.trimEnd().endsWith("</bar>")) throw new Error("bar 根元素未闭合");
  const opens = (src.match(/<bar\b/g) || []).length, closes = (src.match(/<\/bar>/g) || []).length;
  if (opens !== 1 || closes !== 1) throw new Error("bar 根元素数量异常");
  const cdataOpens = (src.match(/<!\[CDATA\[/g) || []).length;
  const cdataCloses = (src.match(/\]\]>/g) || []).length;
  if (cdataOpens !== cdataCloses) throw new Error("CDATA 定界符数量不配对");
  const js = extractScript(src);
  const dir = mkdtempSync(join(tmpdir(), "bar-check-"));
  const file = join(dir, "script.mjs");
  writeFileSync(file, js);
  execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
  reportApis();
  auditPermissions(src);
  auditQuotaPermissions(src);
  return js;
}

if (process.argv.includes("--check")) {
  const current = readFileSync(OUT, "utf8");
  validate(OUT);
  const fresh = await bundle();
  if (current !== template(fresh)) {
    throw new Error("vibe-usage.bar 与 src/ 构建结果不一致，请重跑 node build.mjs");
  }
  console.log(`check 通过：XML 良构、CDATA 语法有效、与 src/ 构建一致（${VERSION}）`);
} else {
  const js = await bundle();
  writeFileSync(OUT, template(js));
  validate(OUT);
  console.log(`构建完成：${OUT}（脚本 ${js.split("\n").length} 行）`);
}
