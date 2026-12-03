// 构建：esbuild 打包 src/main.js（format=esm，第三方库运行时从 esm.sh 引入），注入 .bar 模板写出 vibe-usage.bar。
//   node build.mjs         构建
//   node build.mjs --check 校验仓库内 vibe-usage.bar：XML 良构、CDATA 语法、与 src/ 构建一致
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ICON } from "./src/brand.js";

const OUT = "vibe-usage.bar";
const VERSION = "0.1.0";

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
     description="Your AI token spend and activity, in the menu bar."
     homepage="https://github.com/0tt0/vibe-usage-bar"
     icon="${ICON}">

  <locale lang="zh-Hans" description="菜单栏里的 AI 用量与花费" />

  <permissions>
    <network origin="https://esm.sh" />
    <network origin="https://vibefriends.com" />
    <network origin="https://api.iconify.design" />
    <file path="~/.vibe-usage/config.json" />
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
    <input name="apiKey"
           type="secret"
           label="API key"
           help="Starts with vbu_. Leave empty to read ~/.vibe-usage/config.json.">
      <locale lang="zh-Hans" label="API Key" help="以 vbu_ 开头。留空则读取本机 ~/.vibe-usage/config.json。" />
    </input>
  </inputs>

  <docs><![CDATA[Reads your usage from vibefriends.com with the API key of the vibe-usage CLI: leave the key empty to use ~/.vibe-usage/config.json, or paste one in settings. Costs, tokens, active time and the trend curve follow the selected period (today, 24H, 7D, 30D, 90D). The panel language follows Metrix.Bar's display language.]]><locale lang="zh-Hans"><![CDATA[数据来自 vibefriends.com，用 vibe-usage CLI 的 API Key 读取：留空即读本机 ~/.vibe-usage/config.json，也可在设置里粘贴。费用、Token、活跃时长与趋势曲线跟随所选周期（今天 / 24H / 7D / 30D / 90D）。界面语言跟随 Metrix.Bar 显示语言。]]></locale></docs>

  <script apis="intl clipboard screenshot dialog shell"><![CDATA[
${js}
  ]]></script>
</bar>
`;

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
