/* Synthetic installs only. No account, subprocess, shell, or network calls. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const engineSource = fs.readFileSync(path.join(__dirname, "..", "addon", "engine.js"), "utf8");
const pf = "D:\\Program Files";
const packages = pf + "\\WindowsApps";
const local = "D:\\TestData";
const installed = local + "\\Programs\\Codex\\resources\\codex.exe";
const alias = local + "\\Microsoft\\WindowsApps\\codex.exe";
const packagePath = (v,arch="x64") => packages + "\\OpenAI.Codex_" + v + "_" + arch + "__2p2nqsd0c76g0";
const bundled = dir => dir + "\\app\\resources\\codex.exe";

function fixture({ dirs=[], files=[], denied=false, win=true, configured="" }={}) {
  const env = { ProgramW6432:pf, ProgramFiles:pf, LOCALAPPDATA:local };
  const listed = [], probed = [], prefs = [];
  const context = vm.createContext({
    Zotero:{isWin:win},
    Services:{
      prefs:{
        getStringPref:() => configured,
        setStringPref:(key,v) => { prefs.push([key,v]); configured=v; }
      },
      env:{get:name => env[name]}
    },
    IOUtils:{
      async getChildren(folder) {
        listed.push(folder);
        if (denied) throw Error("permission denied");
        return dirs;
      },
      async stat(file) {
        probed.push(file);
        if (files.includes(file)) return {type:"regular"};
        if (dirs.includes(file)) return {type:"directory"};
        throw Error("file missing");
      }
    }
  });
  vm.runInContext(engineSource,context);
  return {cli:context.Engine.cli,configure:context.Engine.configure,listed,probed,prefs};
}

test("Windows chooses newest usable official Store build by numeric version", async () => {
  const a = packagePath("1.9.0.0");
  const b = packagePath("1.10.0.0","arm64");
  const incomplete = packagePath("1.11.0.0");
  const f = fixture({dirs:[a,b,incomplete],files:[alias,installed,bundled(a),bundled(b)]});
  assert.equal(await f.cli(),bundled(b));
  assert.deepEqual(f.probed,[bundled(incomplete),bundled(b)]);
  assert.deepEqual(f.listed,[packages]);
  assert.deepEqual(f.prefs,[]);
});

test("An explicit path has priority, accepts Windows Copy as Path and can reset", async () => {
  const custom = "E:\\Manual Install\\CODEX.EXE";
  const f = fixture({files:[custom,installed]});
  await f.configure(' "' + custom + '" ');
  assert.equal(await f.cli(),custom);
  assert.deepEqual(f.listed,[]);
  await f.configure("");
  assert.equal(await f.cli(),installed);
  assert.deepEqual(f.prefs,[["extensions.paperdesk.codex",custom],["extensions.paperdesk.codex",""]]);
});

test("A stale explicit version falls back without rewriting user preferences", async () => {
  const next = packagePath("2.0.0.0");
  const f = fixture({configured:bundled(packagePath("1.0.0.0")),dirs:[next],files:[bundled(next)]});
  assert.equal(await f.cli(),bundled(next));
  assert.deepEqual(f.prefs,[]);
});

test("Enumeration denied leaves standard desktop, alias and manual options available", async () => {
  const desktop=fixture({denied:true,files:[alias,installed]});
  assert.equal(await desktop.cli(),installed);
  assert.deepEqual(desktop.listed,[packages]);
  assert.equal(await fixture({denied:true,files:[alias]}).cli(),alias);
  const custom = "C:\\Trusted\\codex.exe";
  const f=fixture({denied:true,files:[custom]});
  await assert.rejects(f.cli(),/模型设置/);
  await f.configure(custom);
  assert.equal(await f.cli(),custom);
});

test("Ignore other publishers, lookalikes, unrelated packages and npm shims", async () => {
  const real=packagePath("1.0.0.0");
  const fake=[real.replace("2p2nqsd0c76g0","other"),real.replace("Codex_","CodexPrimaryRuntime_"),
    real.replace("WindowsApps","NotTheStore"),real+"-extra"];
  const f=fixture({dirs:fake,files:fake.map(bundled).concat(["D:\\npm\\codex.cmd"])});
  await assert.rejects(f.cli(),/模型设置/);
  for(const dir of fake) assert.equal(f.probed.includes(bundled(dir)),false);
  for(const file of ["D:\\npm\\codex.cmd","codex.exe","C:\\Tools\\codex.exe --flag","../codex"])
    await assert.rejects(f.configure(file),/绝对路径/);
  assert.deepEqual(f.prefs,[]);
});

test("macOS and Linux detection works without Windows-specific APIs", async () => {
  for (const bin of ["/Applications/Codex.app/Contents/Resources/codex","/usr/bin/codex"]) {
    const f=fixture({win:false,files:[bin]});
    assert.equal(await f.cli(),bin);
    assert.deepEqual(f.listed,[]);
  }
});
