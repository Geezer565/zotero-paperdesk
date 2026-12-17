/* No network listener, shell strings, user token access, or automatic requests. */
var Engine = (() => {
  const pref = "extensions.paperdesk.codex";
  const live = new Set();
  const executable = path => {
    if (/^[a-z]:\\/i.test(path)) return /^[a-z]:\\[^"\r\n]*\\codex\.exe$/i.test(path);
    return /^\/[^"\r\n]*\/codex$/.test(path);
  };
  async function cli() {
    const configured = Services.prefs.getStringPref(pref, "");
    if (configured && executable(configured) && await IOUtils.exists(configured)) return configured;
    // Use trusted install locations. Never pass a shell string or search the paper directory.
    const local=Services.env.get("LOCALAPPDATA");
    const candidates=Zotero.isWin ?
      [local+"\\Microsoft\\WindowsApps\\codex.exe",local+"\\Programs\\Codex\\resources\\codex.exe"] :
      ["/Applications/Codex.app/Contents/Resources/codex","/opt/homebrew/bin/codex","/usr/local/bin/codex","/usr/bin/codex"];
    for (const file of candidates) {
      if (executable(file) && await IOUtils.exists(file).catch(()=>false)) return file;
    }
    throw Error("请在「模型设置」里指定 Codex 可执行文件，或选择 API 模式。");
  }
  async function configure(path) {
    if (!executable(path) || !await IOUtils.exists(path) || (await IOUtils.stat(path)).type!=="regular")
      throw Error("请指定本机已安装的 codex.exe 或 codex 的绝对路径。");
    Services.prefs.setStringPref(pref,path);
  }
  function viewer(reader) {
    const r = reader?._internalReader;
    const v = r?._lastView || r?._primaryView;
    return v?._iframeWindow?.PDFViewerApplication || r?._primaryView?._iframeWindow?.PDFViewerApplication;
  }
  function page(reader) {
    const n = viewer(reader)?.pdfViewer?.currentPageNumber;
    if (!Number.isInteger(n) || n<1) throw Error("请先打开 PDF，等待当前页显示。");
    return n;
  }
  async function getPages(attachment) {
    const file = Zotero.Fulltext.getItemCacheFile(attachment);
    if (file.exists()) {
      const cached = Logic.pages(await IOUtils.readUTF8(file.path));
      const status = await Zotero.Fulltext.getPages(attachment.id);
      if (cached.length && cached[0] && status?.total && status.total===cached.length) return cached;
    }
    const pdf = await Zotero.PDFWorker.getFullText(attachment.id, null);
    const data = Logic.pages(pdf.text);
    if (pdf.totalPages && pdf.totalPages!==data.length) throw Error("全文分页不完整，请改用选文或页图。");
    return data;
  }
  function screenshot(reader,n) {
    const target = viewer(reader)?.pdfViewer?.getPageView(n-1);
    const canvas = target?.canvas || target?.div?.querySelector(".canvasWrapper canvas");
    if (!canvas?.width || !canvas.height || target.renderingState!==3) throw Error("本页还未渲染完，请稍等或缩小到适合页面后再试。");
    if (canvas.width*canvas.height>16000000) throw Error("页图分辨率过高，请先缩小 PDF。");
    const png = canvas.toDataURL("image/png").split(",")[1];
    if (!png) throw Error("无法读取此页图像。");
    return Uint8Array.from(atob(png), c=>c.charCodeAt(0));
  }
  function cliArgs(image,model="") {
    const args = ["exec","--ignore-user-config","--ephemeral","--skip-git-repo-check",
      "--sandbox","read-only","--json","-c",'web_search="disabled"',"-c",'model_reasoning_effort="low"'];
    for (const name of ["shell_tool","unified_exec","apps","plugins","code_mode_host","memories","multi_agent"])
      args.push("--disable",name);
    if (model) args.push("--model",Profiles.modelID(model,true));
    if (image) args.push("--image",image);
    return args.concat(["-"]);
  }
  async function drain(stream, maxSize) {
    let result = "";
    while (true) {
      const data = await stream.readString();
      if (!data) break;
      result = (result+data).slice(-maxSize);
    }
    return result;
  }
  function response(raw,diagnostic) {
    let answer = "";
    for (const line of raw.split("\n")) {
      let event;
      try { event = JSON.parse(line); } catch { continue; }
      if (event.type==="item.completed" && event.item?.type==="agent_message") answer=event.item.text;
    }
    if (Logic.clean(answer)) return Logic.clean(answer);
    const log = diagnostic+"\n"+raw;
    if (/Login required|not logged in|401|authentication|sign in/i.test(log)) throw Error("Codex 登录已失效，请先在桌面端登录。");
    if (/quota|usage limit|rate.limit|429/i.test(log)) throw Error("账号额度或频率受限，请稍后再试。");
    if (/unknown variant|unknown feature|unexpected argument|unrecognized/i.test(log)) throw Error("当前 Codex 版本不兼容，请在设置里指定桌面版内置程序。");
    if (/network|connection|error sending|socket|stream disconnected/i.test(log)) throw Error("Codex 连接失败，请检查网络。");
    throw Error("Codex 没有返回正文，请检查登录和程序版本。");
  }
  async function ask(prompt, image, signal, route) {
    route=Profiles.prepare(route.kind,route.baseURL,route.model);
    if (route.kind!=="codex") {
      const apiKey=Profiles.key(route);
      if (route.requiresKey && !apiKey) throw Error("请在模型设置中填写当前服务的 API Key。");
      return Providers.chat({baseURL:route.baseURL,model:route.model,apiKey,prompt,image,signal});
    }
    const command = await cli();
    const {Subprocess} = ChromeUtils.importESModule("resource://gre/modules/Subprocess.sys.mjs");
    const dir = await IOUtils.createUniqueDirectory(PathUtils.tempDir, "paperdesk");
    let png, proc, timer;
    try {
      if (image) {
        png = PathUtils.join(dir,"page.png");
        await IOUtils.write(png,image,{mode:"create"});
      }
      if (signal.cancelled) throw Error("已停止。");
      proc = await Subprocess.call({command,arguments:cliArgs(png,route.model),workdir:dir,stderr:"pipe"});
      live.add(proc);
      signal.cancel = ()=>{signal.cancelled=true;proc.kill();};
      timer = setTimeout(()=>{signal.timedOut=true; signal.cancel();}, 180000);
      const result = Promise.all([drain(proc.stdout,3000000),drain(proc.stderr,20000),proc.wait()]);
      if (signal.cancelled) proc.kill();
      else {
        await proc.stdin.write(prompt+"\n");
        await proc.stdin.close();
      }
      const [stdout,stderr,exit] = await result;
      if (signal.timedOut) throw Error("问答超时，请缩短材料再试。");
      if (signal.cancelled) throw Error("已停止。");
      return response(stdout,stderr+" "+exit.exitCode);
    } finally {
      if (timer) clearTimeout(timer);
      if (proc) live.delete(proc);
      signal.cancel = null;
      if (png) await IOUtils.remove(png,{ignoreAbsent:true}).catch(()=>{});
      await IOUtils.remove(dir,{ignoreAbsent:true}).catch(()=>{});
    }
  }
  function stop() { for (const p of live) p.kill(); }
  return {cli,configure,viewer,page,getPages,screenshot,ask,stop,cliArgs,response};
})();
