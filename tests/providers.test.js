/* node --test tests/providers.test.js — no packages, upstream calls, or real credentials. */
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const vm = require("node:vm");
const fs = require("node:fs");
const Providers = require("../addon/providers.js");

async function fixture(t, handle) {
  const server = http.createServer(async (req, res) => {
    const parts = [];
    for await (const chunk of req) parts.push(chunk);
    const raw = Buffer.concat(parts).toString("utf8");
    handle({ url: req.url, method: req.method, headers: req.headers,
      body: raw ? JSON.parse(raw) : null }, res);
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  t.after(() => new Promise(resolve => {
    server.close(resolve);
    server.closeAllConnections();
  }));
  return "http://127.0.0.1:" + server.address().port;
}

const options = { model: "reader:7b", prompt: "How does the example work?" };
const mockKey = "sample-token-do-not-use";
function reply(res, content, finish_reason = "stop") {
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ choices: [{ message: { content }, finish_reason }] }));
}

test("Canonicalize a base or pasted endpoint without guessing custom API prefixes", () => {
  const cases = [
    [" https://EXAMPLE.COM/v1/// ", "https://example.com/v1"],
    ["https://example.com/api/v3/chat/completions/", "https://example.com/api/v3"],
    ["https://example.com/chat/completions", "https://example.com"],
    ["https://example.com/openai/models", "https://example.com/openai"],
    ["http://localhost:11434/v1", "http://localhost:11434/v1"],
    ["http://127.0.0.1:8080/", "http://127.0.0.1:8080"],
    ["http://[::1]:8080/v1/", "http://[::1]:8080/v1"]
  ];
  for (const [input, expected] of cases) assert.equal(Providers.normalize(input), expected);
});

test("Reject remote HTTP, credentials, unsafe schemes, fragments and query strings", () => {
  for (const bad of [undefined, "", "example.com", "//localhost", "file:///tmp",
    "http://example.com", "http://192.168.0.1/v1", "http://localhost.example.com",
    "http://127.0.0.1.evil.example", "http://[::2]:8080", "https://@example.com",
    "https://u:p@example.com", "https://example.com?", "https://example.com/#",
    "https://example.com/v1?access_token=" + mockKey, "https://example.com\r/v1",
    "https:\\\\example.com", "https://host:99999", "https:///path", "https://"]) {
    assert.throws(() => Providers.normalize(bad), e => !String(e).includes(mockKey));
  }
});

test("Model discovery deduplicates IDs and never includes a paper or an empty Authorization", async t => {
  let sent;
  const baseURL = await fixture(t, (req, res) => {
    sent = req;
    res.end(JSON.stringify({ data: [null, { id: "a" }, { id: "a" }, { id: 123 },
      { id: "group/model:3b" }, { id: "b\nc" }] }));
  });
  assert.deepEqual(await Providers.models({ ...options, baseURL: baseURL + "/v1/chat/completions" }),
    ["a", "group/model:3b"]);
  assert.equal(sent.method, "GET");
  assert.equal(sent.url, "/v1/models");
  assert.equal(sent.headers.authorization, undefined);
  assert.equal(sent.body, null);
});

test("Chat uses a single non-streamed POST, a bearer header and a trimmed text answer", async t => {
  let sent;
  const root = await fixture(t, (req, res) => {
    sent = req;
    reply(res, "  模型回答 [p.4]  ");
  });
  const signal = {};
  const answer = await Providers.chat({ ...options, baseURL: root + "/v1/", apiKey: mockKey, signal });
  assert.equal(answer, "模型回答 [p.4]");
  assert.equal(sent.url, "/v1/chat/completions");
  assert.equal(sent.method, "POST");
  assert.equal(sent.headers.authorization, "Bearer " + mockKey);
  assert.equal(sent.headers.cookie, undefined);
  assert.deepEqual(sent.body, { model: options.model,
    messages: [{ role: "user", content: options.prompt }], stream: false });
  assert.equal(signal.cancel, null);
});

test("PNG data survives base64 chunk boundaries and array answers keep only text", async t => {
  const image = Uint8Array.from({length: 85001}, (_, i) => i % 251);
  let sent;
  const baseURL = await fixture(t, (req, res) => {
    sent = req;
    reply(res, [{type:"text",text:"one"}, {type:"reasoning",text:"hidden"}, {type:"text",text:"two"}]);
  });
  assert.equal(await Providers.chat({ ...options, baseURL, image }), "one\ntwo");
  assert.deepEqual(sent.body.messages[0].content, [
    {type:"text",text:options.prompt},
    {type:"image_url",image_url:{url:"data:image/png;base64," + Buffer.from(image).toString("base64")}}
  ]);
});

test("Never follow a redirect carrying a paper or credentials to another origin", async t => {
  let attempts = 0;
  const destination = await fixture(t, (req, res) => { attempts++; reply(res, "unexpected"); });
  const baseURL = await fixture(t, (req, res) => {
    res.writeHead(307, {Location: destination + "/v1/chat/completions"});
    res.end();
  });
  await assert.rejects(Providers.chat({...options, baseURL, apiKey:mockKey}), /重定向/);
  assert.equal(attempts, 0);
});

test("HTTP, JSON and OpenAI error payloads cannot echo secrets to the UI", async t => {
  const leaks = options.prompt + mockKey;
  const root = await fixture(t, (req, res) => {
    if (req.url.startsWith("/unauthorized/")) res.writeHead(401);
    if (req.url.startsWith("/malformed/")) res.end("Bad gateway " + leaks);
    else res.end(JSON.stringify({error: { message: leaks }}));
  });
  for (const kind of ["unauthorized","malformed","rejected"]) {
    await assert.rejects(Providers.chat({...options, baseURL:root + "/" + kind, apiKey:mockKey}), err => {
      assert.doesNotMatch(String(err), /example work|sample-token|127\.0\.0\.1/);
      if (kind === "unauthorized") assert.match(err.message, /401/);
      return true;
    });
  }
});

test("Reject inputs before making a network request", async t => {
  let seen = 0;
  const baseURL = await fixture(t, (req, res) => { seen++; reply(res, "unexpected"); });
  for (const invalid of [{prompt:"\n"}, {model:""}, {model:42}, {model:"model\u0000"}, {image:new Uint8Array(0)},
    {apiKey:"line1\nline2"}, {signal:{cancelled:true}}]) {
    await assert.rejects(Providers.chat({...options, baseURL, ...invalid}));
  }
  assert.equal(seen, 0);
});

test("Cancellation also interrupts reading an incomplete response", async t => {
  let started;
  const ready = new Promise(r => { started = r; });
  const baseURL = await fixture(t, (_req, res) => {
    res.writeHead(200);
    res.write('{"choices":[');
    started();
  });
  const signal = {};
  const pending = Providers.chat({...options, baseURL, signal});
  await ready;
  signal.cancel();
  await assert.rejects(pending, /已停止/);
  assert.equal(signal.cancelled, true);
  assert.equal(signal.cancel, null);
});

test("Zotero-style global environment can borrow AbortController and enforce timeout", async () => {
  const context = {
    URL, TextDecoder, btoa, clearTimeout,
    Zotero: {getMainWindow: () => ({AbortController})},
    fetch: (_url, options) => new Promise((_resolve, reject) => {
      assert.equal(options.redirect, "error");
      assert.equal(options.credentials, "omit");
      assert.equal(options.referrerPolicy, "no-referrer");
      options.signal.addEventListener("abort", () => reject(Error("network failure " + mockKey)));
    }),
    setTimeout: (fn,ms) => {
      assert.equal(ms, 20000);
      return setTimeout(fn, 5);
    }
  };
  vm.runInNewContext(fs.readFileSync(require.resolve("../addon/providers.js"),"utf8"),context);
  const signal = {};
  await assert.rejects(context.Providers.models({baseURL:"https://example.invalid/v1",signal}), /超时/);
  assert.equal(signal.cancel,null);
});
