/* Uses the local filesystem only. Preferences contain paths, never AI settings. */
var Notes = (() => {
  const pref = "extensions.paperdesk.";
  const indexName = "文献索引.md";
  const join = (...parts) => PathUtils.join(...parts);
  const windows = () => Services.appinfo.OS === "WINNT";
  const get = name => Services.prefs.getStringPref(pref + name, "");

  function validSegment(s) {
    // Reject reserved DOS names, alternate data streams, dot paths and wiki delimiters.
    return !!s && !/[\\/:\x00-\x1f*?"<>|#^[\]]/.test(s) && !/^[. ]|[. ]$/.test(s)
      && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s);
  }
  function relative(value) {
    const pieces = (String(value ?? "").trim() || "PaperDesk").split(/[\\/]/);
    if (!pieces.every(validSegment)) throw Error("笔记子目录需为库内相对路径，例如 Papers/Reading。");
    return pieces.join("/");
  }
  function subfolder() { return relative(get("subfolder")); }
  function configFiles() {
    const env = name => Services.env.get(name);
    const home = env("HOME");
    if (windows()) return env("APPDATA") ? [join(env("APPDATA"),"obsidian","obsidian.json")] : [];
    if (!home) return [];
    if (Services.appinfo.OS === "Darwin") return [join(home,"Library","Application Support","obsidian","obsidian.json")];
    return [join(env("XDG_CONFIG_HOME") || join(home,".config"),"obsidian","obsidian.json"),
      join(home,".var","app","md.obsidian.Obsidian","config","obsidian","obsidian.json")];
  }

  // Validate every component below the chosen vault, including existing notes.
  async function existsAs(path,kind) {
    const exists = await IOUtils.exists(path);
    let linked;
    try { linked = Zotero.File.pathToFile(path).isSymlink(); }
    catch { if (exists) throw Error("无法验证目录或文件，请指定普通本地路径。"); }
    if (linked) throw Error("笔记路径中存在链接，已停止操作。");
    if (!exists) return false;
    const info = await IOUtils.stat(path);
    if (info.type !== kind || info.isSymlink || info.isReparsePoint)
      throw Error("请使用普通的本地目录和 Markdown 文件。");
    return true;
  }
  async function vaultRoot(value) {
    let path = String(value || "").trim();
    if (windows()) path = path.replace(/\//g,"\\");
    path = path.replace(/[\\/]+$/,"");
    const absolute = windows() ? /^[A-Za-z]:\\/.test(path) : /^\/[^/]/.test(path);
    const tail = windows() ? path.slice(3) : path.slice(1);
    if (!absolute || /[\x00-\x1f]/.test(path) || (windows() && /[:*?"<>|]/.test(tail)) ||
        tail.split(/[\\/]/).some(s=>!s || /^\.+$/.test(s) || (windows() && /[. ]$/.test(s))))
      throw Error("请填写本机 Obsidian 库的绝对路径。");
    if (!await existsAs(path,"directory") || !await existsAs(join(path,".obsidian"),"directory"))
      throw Error("未找到 .obsidian 目录，请选择已有库的根目录。");
    return PathUtils.normalize(path);
  }
  async function defaultVault() {
    const override = get("vault");
    if (override) return vaultRoot(override);
    const roots = new Set();
    for (const file of configFiles()) {
      let registry;
      try { registry = await IOUtils.readJSON(file); } catch { continue; }
      for (const item of Object.values(registry?.vaults || {})) {
        if (!item?.path) continue;
        try { roots.add(await vaultRoot(item.path)); } catch { /* detached or missing */ }
      }
    }
    if (roots.size !== 1) throw Error("没有找到唯一可用的 Obsidian 库，请在「笔记目录」里指定库根目录。");
    return [...roots][0];
  }
  async function folder(root,rel,create) {
    let base = root;
    for (const segment of rel.split("/")) {
      base = join(base,segment);
      if (!await existsAs(base,"directory")) {
        if (!create) return null;
        await IOUtils.makeDirectory(base,{createAncestors:false,ignoreExisting:false,permissions:0o700});
        if (!await existsAs(base,"directory")) throw Error("未能创建笔记子目录。");
      }
    }
    return base;
  }
  async function configure(value,sub) {
    const root = await vaultRoot(value);
    const rel = relative(sub);
    await folder(root,rel,false);
    Services.prefs.setStringPref(pref+"vault",root);
    Services.prefs.setStringPref(pref+"subfolder",rel);
  }
  async function identify(m,create=false) {
    const fallback = Logic.chapter(m)+".md";
    const rel = subfolder();
    const root = await defaultVault();
    const base = await folder(root,rel,create);
    if (!base) return {exists:false};
    let path;
    for (const child of await IOUtils.getChildren(base)) {
      const name = PathUtils.filename(child);
      if (name.startsWith(".") || !/\.md$/i.test(name) || name === indexName) continue;
      const file = join(base,name);
      if (!await existsAs(file,"regular")) continue;
      const head = new TextDecoder().decode(await IOUtils.read(file,{maxBytes:8192}));
      if (!Logic.matches(head,m.key,m)) continue;
      if (!validSegment(name)) throw Error("此笔记文件名不支持安全回链，请先重命名。");
      if (path) throw Error("存在多份同条目笔记，已停止追加，请检查 zotero_key。");
      path = file;
    }
    const exists = Boolean(path);
    if (!exists) {
      path = join(base,fallback);
      if (await existsAs(path,"regular")) throw Error("同名文件的条目键不符，已停止写入。");
    }
    return {root,rel,base,path,exists};
  }
  async function readText(path) {
    const bytes = await IOUtils.read(path);
    // Preserve a UTF-8 BOM and fail on invalid encoding rather than rewriting it.
    return new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes);
  }
  async function append(note,path,prior,body) {
    const changed = () => Error("笔记或保存目录已被其他程序修改，请刷新后再保存。");
    if (note.root !== await vaultRoot(note.root) || note.base !== await folder(note.root,note.rel,false))
      throw changed();
    if (prior === null) {
      if (await existsAs(path,"regular")) throw changed();
      await IOUtils.writeUTF8(path,body,{mode:"create",flush:true});
      return;
    }
    // Replace just the directory entry with the prior bytes plus the new block.
    // This avoids writing through hard links or leaving a partially saved file.
    const temp = await IOUtils.createUniqueFile(note.base,".paperdesk.tmp",0o600);
    try {
      await IOUtils.writeUTF8(temp,prior+body,{flush:true});
      if (!await existsAs(path,"regular") || await readText(path) !== prior) throw changed();
      await IOUtils.move(temp,path,{noOverwrite:false});
    } finally {
      await IOUtils.remove(temp,{ignoreAbsent:true}).catch(()=>{});
    }
  }
  function eol(md) { return md?.includes("\r\n") ? "\r\n" : "\n"; }
  async function index(note) {
    const path = join(note.base,indexName);
    const prior = await existsAs(path,"regular") ? await readText(path) : null;
    const filename = PathUtils.filename(note.path).slice(0,-3);
    const target = note.rel+"/"+filename;
    const links = (prior || "").matchAll(/\[\[([^\]#|]+)(?:[#|][^\]]*)?\]\]/g);
    for (const match of links) {
      const name = match[1].trim().replace(/\.md$/i,"");
      if (name === target || name === filename) return;
    }
    const heading = "## 研读记录";
    const last = (prior || "").split(/\r?\n/).filter(l=>/^#{1,2} /.test(l)).at(-1);
    const start = prior === null ? "# 文献索引\n\n" : "\n";
    const section = last === heading ? "" : heading+"\n\n";
    const content = start+section+"- [["+target+"]]\n";
    await append(note,path,prior,content.replace(/\n/g,eol(prior)));
  }
  async function store(m,record) {
    const block = Logic.block(m,record);
    const note = await identify(m,true);
    const prior = note.exists ? await readText(note.path) : null;
    if (prior !== null && !Logic.matches(prior,m.key,m)) throw Error("条目键已变更，请重新检查笔记。");
    const plain = (prior || "").replace(/\r\n?/g,"\n");
    const same = ("\n"+plain+"\n").includes("\n"+block+"\n");
    if (!same) {
      const stamp = new Date().toLocaleString("zh-CN",{hour12:false});
      const text = (note.exists ? "" : Logic.noteStart(m))+"\n### "+stamp+"\n\n"+block+"\n";
      await append(note,note.path,prior,text.replace(/\n/g,eol(prior)));
    }
    let warning = "";
    try { await index(note); }
    catch { warning = "文献索引未更新，请检查文件类型和权限后再次保存。"; }
    return {same,warning,path:note.path};
  }
  let tail = Promise.resolve();
  function save(m,record) {
    const job = tail.then(()=>store(m,record));
    tail = job.catch(()=>{});
    return job;
  }
  async function read(m) {
    const note = await identify(m);
    if (!note.exists) return "这篇论文还没有精读笔记。首次保存时会创建 Markdown 文件和文献索引。";
    const md = await readText(note.path);
    return md.replace(/^\uFEFF?---[\s\S]*?\n---\r?\n/,"").trim().slice(-12000);
  }
  async function open(m) {
    const note = await identify(m);
    if (!note.exists) throw Error("先保存一条笔记，才能打开对应文件。");
    Zotero.launchURL("obsidian://open?path="+encodeURIComponent(note.path));
  }
  return {defaultVault,subfolder,configure,save,read,open};
})();
