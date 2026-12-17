/* Persist only allowlisted, non-secret fields. Never store or echo API keys. */
var Profiles = (() => {
  const pref = "extensions.paperdesk.models";
  const keys = new Map();
  const presets = Object.freeze({
    codex: {name:"Codex", url:"", hint:"留空使用 Codex 默认模型"},
    openai: {name:"OpenAI",url:"https://api.openai.com/v1",hint:"填写支持 Chat Completions 的模型 ID"},
    deepseek: {name:"DeepSeek",url:"https://api.deepseek.com",hint:"手填模型 ID 或获取列表"},
    ollama: {name:"Ollama",url:"http://127.0.0.1:11434/v1",hint:"选择已下载的本地模型"},
    custom: {name:"兼容接口",url:"",hint:"按服务商提供的模型 ID 填写"}
  });
  function modelID(value,codex=false) {
    if (value===undefined && codex) return "";
    if (typeof value!=="string") throw Error("模型 ID 必须是字符串。");
    const id=value.trim();
    if (!id && codex) return "";
    if (!id || id.length>256 || /[\s\x00-\x1F\x7F]/.test(id) || /^(-|sk-|ghp_|github_pat_)/i.test(id))
      throw Error("请输入模型 ID。密钥请填在单独的 API Key 栏。");
    if (codex && !/^[a-z0-9][a-z0-9._:/+-]*$/i.test(id)) throw Error("Codex 模型 ID 格式有误。");
    return id;
  }
  function prepare(kind,baseURL,model,forListing=false) {
    if (!Object.hasOwn(presets,kind)) throw Error("未知服务。");
    const preset=presets[kind];
    const base=kind==="codex"?"":Providers.normalize(kind==="custom"?baseURL:preset.url);
    const id=forListing?"":modelID(model,kind==="codex");
    return Object.freeze({
      kind, name:preset.name, baseURL:base, model:id, requiresKey:kind==="openai"||kind==="deepseek",
      endpoint:JSON.stringify([kind,base]), context:JSON.stringify([kind,base,id])
    });
  }
  function read() {
    try {
      const saved=JSON.parse(Services.prefs.getStringPref(pref,"{}"));
      if (Object.hasOwn(presets,saved.active) && saved.routes) return saved;
    } catch {}
    return {active:"codex",routes:{}};
  }
  function get(kind) {
    const saved=read(), k=kind || saved.active;
    const v=saved.routes[k] || {};
    return {kind:k,baseURL:presets[k].url||v.baseURL||"",model:v.model||""};
  }
  function current() {
    const r=get();
    return prepare(r.kind,r.baseURL,r.model);
  }
  function key(route) {return keys.get(route.endpoint)||"";}
  function clearKeys(){keys.clear();}
  function forget(route){keys.delete(route.endpoint);}
  function save(route,secret="") {
    const clean=prepare(route.kind,route.baseURL,route.model);
    const token=secret.trim();
    if (token && /[\s\x00-\x1f\x7f]/.test(token)) throw Error("请检查密钥格式。");
    if (clean.requiresKey && !token && !key(clean)) throw Error("这个服务需要 API Key。");
    const old=read(), routes={};
    for (const kind of Object.keys(presets)) {
      const entry=old.routes[kind];
      if (!entry) continue;
      try {
        const r=prepare(kind,entry.baseURL,entry.model);
        routes[kind]={baseURL:r.baseURL,model:r.model};
      } catch {}
    }
    routes[clean.kind]={baseURL:clean.baseURL,model:clean.model};
    Services.prefs.setStringPref(pref,JSON.stringify({active:clean.kind,routes}));
    if (token && clean.kind!=="codex") keys.set(clean.endpoint,token);
    return clean;
  }
  return {presets,modelID,prepare,get,current,save,key,clearKeys,forget};
})();
if (typeof module!=="undefined") module.exports=Profiles;
