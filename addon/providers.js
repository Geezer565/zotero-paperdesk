/* OpenAI-compatible chat completions and model discovery. No storage or logging. */
var Providers = (() => {
  const maxReply = 8 * 1024 * 1024;
  const stopped = "已停止。";
  const invalidURL = "请填写完整的 API 地址，不要在地址中加入用户名、密码、查询参数或片段。";
  class ProviderError extends Error {}

  function normalize(baseURL) {
    const raw = typeof baseURL === "string" ? baseURL.trim() : "";
    if (!/^https?:\/\/[^/]/i.test(raw) || /[?#\\\s\x00-\x1f\x7f]/.test(raw)
      || raw.split("/")[2].includes("@")) throw new ProviderError(invalidURL);
    let url;
    try { url = new URL(raw); } catch { throw new ProviderError(invalidURL); }
    if (url.username || url.password || !url.hostname) throw new ProviderError(invalidURL);
    const loopback = url.hostname === "localhost" || url.hostname === "[::1]"
      || /^127(?:\.\d{1,3}){3}$/.test(url.hostname);
    if (url.protocol !== "https:" && !loopback)
      throw new ProviderError("远程接口必须使用 HTTPS。仅本机回环地址可用 HTTP。");
    const path = url.pathname.replace(/\/+$/, "").replace(/\/(?:chat\/completions|models)$/i, "");
    return url.origin + path.replace(/\/+$/, "");
  }

  function imageURI(bytes) {
    if (!ArrayBuffer.isView(bytes) || bytes.BYTES_PER_ELEMENT !== 1 || !bytes.byteLength)
      throw new ProviderError("页图数据不可用，请等待 PDF 加载完成。");
    if (bytes.byteLength > 20 * 1024 * 1024)
      throw new ProviderError("页图过大，请缩小 PDF 后重试。");
    // Multiples of three keep padding confined to the final chunk.
    const chunks = [], step = 3 * 8192;
    for (let i = 0; i < bytes.length; i += step)
      chunks.push(btoa(String.fromCharCode(...bytes.subarray(i, i + step))));
    return "data:image/png;base64," + chunks.join("");
  }

  function httpError(status, listing) {
    let hint = "请确认接口可用，稍后重试。";
    if (status === 401 || status === 403) hint = "请检查 API Key 和模型访问权限。";
    else if (status === 402) hint = "请检查账户余额。";
    else if (status === 429) hint = "请求过于频繁或额度不足，请稍后重试。";
    else if (status === 413) hint = "请求过大，请缩短选文或缩小页图。";
    else if (status === 404 || status === 405) hint = listing
      ? "接口不提供模型列表时，可手动填写模型 ID。" : "请检查接口路径和模型 ID。";
    else if (status === 400 || status === 422) hint = "请检查模型名称、上下文长度和图片支持。";
    return new ProviderError("模型服务返回 HTTP " + status + "。" + hint);
  }

  async function parseReply(res) {
    const tooLarge = "服务响应过大，请缩小提问范围。";
    if (Number(res.headers?.get("content-length")) > maxReply) throw new ProviderError(tooLarge);
    let raw = "";
    if (res.body?.getReader) {
      const stream = res.body.getReader();
      const decoder = new TextDecoder();
      let size = 0;
      for (;;) {
        const { done, value } = await stream.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxReply) throw new ProviderError(tooLarge);
        raw += decoder.decode(value, { stream: true });
      }
      raw += decoder.decode();
    } else {
      raw = await res.text();
      if (raw.length > maxReply) throw new ProviderError(tooLarge);
    }
    let data;
    try { data = JSON.parse(raw); }
    catch { throw new ProviderError("服务未返回有效 JSON，请核对 OpenAI 兼容接口地址。"); }
    if (!data || data.error) throw new ProviderError("服务无法处理请求，请检查 API Key、模型 ID 和请求范围。");
    return data;
  }

  // The caller owns this per-request token and may call token.cancel().
  async function request({ baseURL, apiKey, signal = {} }, body) {
    if (signal.cancelled) throw new ProviderError(stopped);
    const listing = !body;
    const url = normalize(baseURL) + (listing ? "/models" : "/chat/completions");
    const key = typeof apiKey === "string" ? apiKey.trim() : "";
    if (key && /[^\x21-\x7e]/.test(key)) throw new ProviderError("请检查 API Key，移除空格和换行。");
    const headers = { Accept: "application/json" };
    if (key) headers.Authorization = "Bearer " + key;
    if (!listing) headers["Content-Type"] = "application/json";
    // Zotero's privileged extension sandbox exposes fetch but may omit AbortController.
    const Controller = typeof AbortController !== "undefined"
      ? AbortController : Zotero.getMainWindow()?.AbortController;
    if (!Controller) throw new ProviderError("请在 Zotero 主窗口重试。");
    const controller = new Controller();
    let timedOut = false;
    const cancel = () => { signal.cancelled = true; controller.abort(); };
    signal.cancel = cancel;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, listing ? 20000 : 180000);
    try {
      const res = await fetch(url, {
        method: listing ? "GET" : "POST",
        headers,
        ...(listing ? {} : { body: JSON.stringify(body) }),
        signal: controller.signal, redirect: "error", credentials: "omit",
        cache: "no-store", referrerPolicy: "no-referrer"
      });
      if (!res.ok) throw httpError(res.status, listing);
      const data = await parseReply(res);
      if (signal.cancelled || timedOut) throw new ProviderError(stopped);
      return data;
    } catch (e) {
      controller.abort();
      if (signal.cancelled) throw new ProviderError(stopped);
      if (timedOut) throw new ProviderError("请求超时，请缩短材料或稍后重试。");
      if (e instanceof ProviderError) throw e;
      // Network exceptions and response bodies can contain a URL, credentials or paper text.
      throw new ProviderError("无法连接模型服务。请检查网络、证书及 API 地址，使用无需重定向的最终地址。");
    } finally {
      clearTimeout(timer);
      if (signal.cancel === cancel) signal.cancel = null;
    }
  }

  const validID = value => typeof value === "string" && /^[^\s\x00-\x1f\x7f]{1,512}$/.test(value);
  async function models(options) {
    const result = await request(options);
    if (!Array.isArray(result.data)) throw new ProviderError("接口无法列出模型，可手动填写模型 ID。");
    return [...new Set(result.data.map(entry => entry?.id).filter(validID))];
  }
  async function chat(options) {
    const { model, prompt, image } = options;
    if (typeof model !== "string" || !validID(model.trim())) throw new ProviderError("请先填写有效的模型 ID。");
    if (typeof prompt !== "string" || !prompt.trim()) throw new ProviderError("请先填写问题。");
    const content = image == null ? prompt : [
      { type: "text", text: prompt },
      { type: "image_url", image_url: { url: imageURI(image) } }
    ];
    const data = await request(options, {
      model: model.trim(), messages: [{ role: "user", content }], stream: false
    });
    const choice = data.choices?.[0];
    const value = choice?.message?.content;
    const text = Array.isArray(value)
      ? value.filter(p => p?.type === "text" && typeof p.text === "string").map(p => p.text).join("\n")
      : value;
    if (typeof text !== "string" || !text.trim()) throw new ProviderError("模型没有返回回答正文，请检查模型能力或更换模型。");
    return text.trim() + (choice.finish_reason === "length" ? "\n\n（已达到模型输出长度上限，回答可能不完整。）" : "");
  }
  return { normalize, models, chat };
})();
if (typeof module !== "undefined") module.exports = Providers;
