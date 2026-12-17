/* No user profile, network, or process access. Load the same globals as Zotero. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const pref = "extensions.paperdesk.models";
const fakeA = "demo-value-A";
const fakeB = "demo-value-B";

function load(store = new Map()) {
  const requests = [];
  const context = vm.createContext({
    URL,
    Services: { prefs: {
      getStringPref: (name, fallback) => store.get(name) ?? fallback,
      setStringPref: (name, value) => store.set(name, value)
    } }
  });
  for (const name of ["providers", "profiles", "engine"]) {
    const file = path.join(__dirname, "..", "addon", name + ".js");
    vm.runInContext(fs.readFileSync(file, "utf8"), context, { filename: name + ".js" });
  }
  context.Providers.chat = async options => {
    requests.push(options);
    return "mock answer";
  };
  return { profiles: context.Profiles, engine: context.Engine, requests, store };
}

test("Changing services preserves model IDs but never persists API keys", () => {
  const { profiles: p, store } = load();
  assert.equal(p.current().kind, "codex");
  const first = p.save(p.prepare("openai", "", "model-A"), fakeA);
  const second = p.save(p.prepare("deepseek", "", "model-B"), fakeB);
  assert.equal(p.key(first), fakeA);
  assert.equal(p.key(second), fakeB);
  assert.equal(p.get("openai").model, "model-A");
  assert.equal(p.current().model, "model-B");
  assert.equal(store.size, 1);
  assert.deepEqual(JSON.parse(store.get(pref)), {
    active: "deepseek",
    routes: {
      openai: { baseURL: first.baseURL, model: "model-A" },
      deepseek: { baseURL: second.baseURL, model: "model-B" }
    }
  });
  const restarted = load(store).profiles;
  assert.equal(restarted.current().model, "model-B");
  assert.equal(restarted.key(first), "");
  assert.equal(restarted.key(second), "");
  assert.throws(() => restarted.save(first), /API Key/);
});

test("Endpoint scopes isolate credentials and model switches reset context", () => {
  const { profiles: p } = load();
  const a = p.save(p.prepare("custom", "https://example.invalid/a/", "one"), fakeA);
  const b = p.save(p.prepare("custom", "https://example.invalid/b", "one"), fakeB);
  const next = p.prepare("custom", "https://example.invalid/a/chat/completions", "two");
  assert.notEqual(a.context, next.context);
  assert.notEqual(a.context, b.context);
  assert.equal(p.key(next), fakeA);
  assert.equal(p.key(b), fakeB);
  assert.equal(p.key(p.prepare("custom", "https://other.invalid/a", "one")), "");
  assert.equal(p.key(p.prepare("custom", "https://example.invalid/a", "", true)), fakeA);
  p.forget(a);
  assert.equal(p.key(next), "");
  assert.equal(p.key(b), fakeB);
  p.clearKeys();
  assert.equal(p.key(b), "");
});

test("Built-in presets ignore URL overrides and never share keys with custom routes", () => {
  const { profiles: p } = load();
  const builtin = p.save(p.prepare("openai", "https://wrong.invalid", "example"), fakeA);
  assert.equal(builtin.baseURL, "https://api.openai.com/v1");
  assert.equal(p.key(p.prepare("custom", builtin.baseURL, "example")), "");
  const codex = p.save(p.prepare("codex", builtin.baseURL, ""), fakeB);
  assert.equal(p.key(codex), "");
  assert.equal(codex.baseURL, "");
});

test("Engine dispatch uses the selected model, service key and original signal", async () => {
  const { profiles: p, engine, requests } = load();
  const signal = {};
  const image = new Uint8Array([1, 2, 3]);
  const cloud = p.save(p.prepare("deepseek", "", "api-id"), fakeA);
  assert.equal(await engine.ask("question", image, signal, cloud), "mock answer");
  const local = p.save(p.prepare("ollama", "", "model:7b"));
  await engine.ask("second", null, signal, local);
  assert.equal(requests[0].baseURL, cloud.baseURL);
  assert.equal(requests[0].model, "api-id");
  assert.equal(requests[0].apiKey, fakeA);
  assert.equal(requests[0].signal, signal);
  assert.equal(requests[0].image, image);
  assert.equal(requests[1].model, "model:7b");
  assert.equal(requests[1].apiKey, "");
  await engine.ask("spoof", null, signal, { ...local, endpoint: cloud.endpoint });
  assert.equal(requests[2].apiKey, "");
  assert.equal(requests[2].baseURL, local.baseURL);
  p.forget(cloud);
  await assert.rejects(engine.ask("ignored", null, signal, cloud), /API Key/);
  assert.equal(requests.length, 3);
});

test("Codex passes model and image as separate argv entries, with stdin last", () => {
  const { engine } = load();
  assert.equal(engine.cliArgs(null).includes("--model"), false);
  const args = Array.from(engine.cliArgs("page 1.png", "reader-1.2"));
  assert.deepEqual(args.slice(-5), ["--model", "reader-1.2", "--image", "page 1.png", "-"]);
  assert.equal(args[args.indexOf("--sandbox") + 1], "read-only");
  for (const bad of ["--unknown", "a b", "a;echo", "a\nb", "sk-example", "x".repeat(257)])
    assert.throws(() => engine.cliArgs(null, bad));
});

test("Malformed preferences and invalid routes cannot silently redirect requests", () => {
  for (const raw of ["not-json", "null", '{"active":"__proto__","routes":{}}']) {
    const { profiles: p } = load(new Map([[pref, raw]]));
    assert.equal(p.current().kind, "codex");
  }
  const polluted = {active:"codex", routes:{
    unknown:{secret:fakeA}, custom:{baseURL:"http://external.invalid",model:"abc"},
    deepseek:{baseURL:"https://wrong.invalid", model:"valid", apiKey:fakeB}
  }};
  const { profiles: p, store } = load(new Map([[pref, JSON.stringify(polluted)]]));
  const cloud = p.prepare("deepseek", "", "valid");
  assert.throws(() => p.prepare("constructor", "", "abc"));
  assert.throws(() => p.prepare("custom", "http://external.invalid", "abc"));
  assert.throws(() => p.prepare("openai", "", "sk-example"));
  for (const id of [42, true, {}, ["reader"], "two ids", "two\tids"])
    assert.throws(() => p.prepare("openai", "", id));
  assert.throws(() => p.save(cloud, "bad\nvalue"));
  assert.equal(p.key(cloud), "");
  p.save(p.prepare("codex", "", ""));
  assert.doesNotMatch(store.get(pref), /demo-value|wrong\.invalid|external\.invalid|unknown|apiKey/);
});
