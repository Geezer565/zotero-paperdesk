const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Logic = require("../addon/logic.js");
const storage = fs.readFileSync(path.join(__dirname,"../addon/storage.js"),"utf8");
const meta = {key:"TESTKEYA",pdf:"TESTPDFA",title:"示例论文",libraryID:1,lib:"library"};
const memo = {memo:"第一条",pages:[1]};
const index = "文献索引.md";

// Test all supported path dialects without accessing real local vaults or credentials.
function fixture(OS="Linux") {
  const win = OS==="WINNT";
  const p = win ? path.win32 : path.posix;
  const env = {HOME:"/home/test",APPDATA:"C:\\Example\\AppData"};
  const registry = win ? p.join(env.APPDATA,"obsidian","obsidian.json") :
    OS==="Darwin" ? "/home/test/Library/Application Support/obsidian/obsidian.json" :
      "/home/test/.config/obsidian/obsidian.json";
  const vault = win ? "D:\\Notes 测试" : "/Volumes/Notes 测试";
  const prefs = new Map();
  const files = new Map();
  const urls = [];
  const directory = value => files.set(value,{type:"directory"});
  const put = (name,body) => files.set(name,{type:"regular",body});
  function addVault(root) {
    directory(root);
    directory(p.join(root,".obsidian"));
  }
  const roots = [{path:vault}];
  addVault(vault);
  const api = {
    exists:async name=>files.has(name),
    stat:async name=>({type:files.get(name).type}),
    readJSON:async name=>{
      if(name!==registry) throw Error("absent");
      return {vaults:roots};
    },
    makeDirectory:async name=>{
      if(files.has(name)||!files.has(p.dirname(name))) throw Error("unexpected mkdir");
      directory(name);
    },
    getChildren:async name=>[...files.keys()].filter(k=>p.dirname(k)===name),
    read:async(name,{maxBytes}={})=>Buffer.from(files.get(name).body).subarray(0,maxBytes),
    createUniqueFile:async(base,name)=>{const file=p.join(base,name);put(file,"");return file;},
    writeUTF8:async(name,body,opts)=>{
      if(opts.mode==="create" && files.has(name)) throw Error("exists");
      put(name,body);
    },
    move:async(src,tgt)=>{files.set(tgt,files.get(src));files.delete(src);},
    remove:async name=>{files.delete(name);}
  };
  const scope = {
    Logic,TextDecoder,
    PathUtils:{join:p.join,filename:p.basename,normalize:p.normalize},
    Services:{appinfo:{OS},env:{get:name=>env[name] || ""},prefs:{
      getStringPref:(key,def)=>prefs.get(key)??def,setStringPref:(key,value)=>prefs.set(key,value)}},
    Zotero:{File:{pathToFile:name=>({isSymlink:()=>files.get(name)?.link})},launchURL:url=>urls.push(url)},
    IOUtils:api
  };
  vm.runInNewContext(storage,scope);
  return {notes:scope.Notes,p,files,put,vault,roots,addVault,directory,urls,api,prefs};
}

for (const os of ["WINNT","Darwin","Linux"]) {
  test(os+" auto detection, on-demand creation and appended content",async()=>{
    const {notes,p,files,vault,urls}=fixture(os);
    assert.equal(await notes.defaultVault(),vault);
    assert.equal(notes.subfolder(),"PaperDesk");
    assert.match(await notes.read(meta),/首次保存/);
    await assert.rejects(notes.open(meta));
    assert.equal(files.size,2);
    const pair=await Promise.all([notes.save(meta,memo),notes.save(meta,memo)]);
    assert.equal(pair[0].same,false);
    assert.equal(pair[1].same,true);
    assert.equal(pair[1].warning,"");
    const {path:note}=await notes.save(meta,{memo:"下一条",pages:[2]});
    assert.equal(note,p.join(vault,"PaperDesk",Logic.chapter(meta)+".md"));
    assert.equal((files.get(note).body.match(/第一条/g)||[]).length,1);
    assert.match(await notes.read(meta),/下一条/);
    const listing=files.get(p.join(vault,"PaperDesk",index)).body;
    assert.equal(listing.split("[[PaperDesk/").length,2);
    await notes.open(meta);
    assert.equal(urls[0],"obsidian://open?path="+encodeURIComponent(note));
  });
}

test("Multiple vaults require a choice; read-only checks create no folders",async()=>{
  const {notes,files,vault,roots,addVault}=fixture();
  roots.push({path:"/other"});
  addVault("/other");
  await assert.rejects(notes.defaultVault(),/唯一/);
  await notes.configure(vault,"Papers\\Research");
  assert.equal(notes.subfolder(),"Papers/Research");
  assert.equal(files.size,4);
  const entry=await notes.save(meta,memo);
  assert.ok(entry.path.startsWith(vault+"/Papers/Research/"));
  assert.ok(!files.has("/other/Papers"));
});

test("Reject traversal, UNC and unsupported paths without changing preferences",async()=>{
  const {notes,vault,prefs}=fixture("WINNT");
  for(const dir of ["../private","..\\private","folder/../bad","/vault", "D:\\evil",
    "C:evil","a:stream","docs//name","CON.txt",".obsidian",".. ","x/./y","Report."]) {
    await assert.rejects(notes.configure(vault,dir));
  }
  await assert.rejects(notes.configure("\\\\host\\share","Notes"));
  assert.equal(prefs.size,0);
});

test("Reject linked directories and note files",async()=>{
  const {notes,files,vault,p}=fixture();
  const dir=p.join(vault,"PaperDesk");
  files.set(dir,{type:"directory",link:true});
  await assert.rejects(notes.save(meta,memo),/链接/);
  files.set(dir,{type:"directory"});
  const name=p.join(dir,"candidate.md");
  files.set(name,{type:"regular",body:"outside",link:true});
  await assert.rejects(notes.save(meta,memo),/链接/);
  assert.equal(files.get(name).body,"outside");
});

test("A linked index cannot redirect writes; note content remains saved",async()=>{
  const {notes,files,vault,directory,p}=fixture();
  const dir=p.join(vault,"PaperDesk");
  directory(dir);
  const file=p.join(dir,index);
  files.set(file,{type:"regular",body:"outside",link:true});
  const entry=await notes.save(meta,memo);
  assert.match(entry.warning,/索引/);
  assert.equal(files.get(file).body,"outside");
  assert.ok(files.has(entry.path));
});

test("Preserve renamed note, BOM, CRLF and a pre-existing index",async()=>{
  const {notes,vault,p,files,put,directory}=fixture();
  const dir=p.join(vault,"PaperDesk");
  directory(dir);
  const name=p.join(dir,"Renamed.md");
  const original="\uFEFF---\r\nzotero_key: TESTKEYA\r\n---\r\n原文\r\n";
  const listing="## 其他分类\r\n- [[Renamed|original alias]]\r\n";
  put(name,original);
  put(p.join(dir,index),listing);
  const entry=await notes.save(meta,memo);
  assert.equal(name,entry.path);
  assert.ok(files.get(name).body.startsWith(original));
  assert.ok(!files.get(name).body.match(/(?<!\r)\n/));
  assert.ok((await notes.save(meta,memo)).same);
  assert.equal(files.get(p.join(dir,index)).body,listing);
  put(p.join(dir,"duplicate.md"),original);
  await assert.rejects(notes.save(meta,memo),/多份/);
});

test("Manual edits during append survive and do not leave temporary files",async()=>{
  const {notes,api,files,put}=fixture();
  const one=await notes.save(meta,memo);
  const original=api.writeUTF8;
  api.writeUTF8=async(...args)=>{
    await original(...args);
    put(one.path,files.get(one.path).body+"\n另一个编辑器改动\n");
  };
  await assert.rejects(notes.save(meta,{memo:"不应写入",pages:[2]}),/刷新/);
  assert.match(files.get(one.path).body,/另一个编辑器/);
  assert.ok(!files.get(one.path).body.includes("不应写入"));
  assert.equal([...files.keys()].filter(file=>file.endsWith(".tmp")).length,0);
});
