const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("../addon/logic.js");
const meta = {title:"../演示 / 多模态: <研究> | 数学?",key:"TESTKEYA",pdf:"TESTPDFA",
  libraryID:1,lib:"library",year:2026};

test("Presentation includes only chosen fields, validates links and preserves the cited page",()=>{
  const deck=L.asDeck(meta,[{question:"哪一页？",answer:"第 3 页",apiKey:"not-shared",pages:[3,6]},
    {quote:"待确认",pages:[]}]);
  assert.equal(deck.format,"paperdesk/1");
  assert.equal(deck.slides[0].url,"zotero://open-pdf/library/items/TESTPDFA?page=3");
  assert.ok(deck.slides[0].source.includes("3, 6"));
  assert.equal(deck.slides[1].url,"zotero://select/library/items/TESTKEYA");
  assert.ok(!JSON.stringify(deck).includes("not-shared"));
  assert.throws(()=>L.asDeck(meta,[]));
  assert.throws(()=>L.asDeck(meta,[{answer:"x",pages:[-1]}]));
});

test("Respect blank pages and PDF page numbers",()=>{
  const pg=L.pages("一\f\f三\f");
  assert.deepEqual(pg,["一","","三"]);
  assert.deepEqual(L.source("page",pg,3),[{n:3,text:"三"}]);
  assert.throws(()=>L.source("page",pg,2));
  assert.throws(()=>L.source("page",pg,4));
});

test("Selected text excludes unrelated pages; only three recent turns",()=>{
  const refs=L.source("pick",["not selected"],1,{text:"selected",n:4});
  const chat=[{question:"OLD",answer:"earlier"},...Array(3).fill({question:"q",answer:"a"})];
  const q=L.prompt("文献",refs,chat,"问题");
  assert.ok(q.includes("selected"));
  assert.ok(!q.includes("not selected"));
  assert.ok(!q.includes("OLD"));
  assert.throws(()=>L.source("pick",[],1,null));
  assert.throws(()=>L.source("all",["x".repeat(140001)],1));
});

test("Filter unsupported citations and preserve item/attachment distinction",()=>{
  assert.deepEqual(L.citations("[p.4] [p.4] [p.999]",[{n:4}]),[4]);
  const text=L.noteStart(meta);
  assert.ok(L.matches(text,meta.key));
  assert.ok(!L.matches("plain text\n"+text,meta.key));
  assert.ok(!L.matches(text,"OTHERKEY"));
  assert.ok(text.includes("select/library/items/TESTKEYA"));
  assert.ok(text.includes("open-pdf/library/items/TESTPDFA?page=1"));
  assert.ok(!/[\\/:?*|<>]/.test(L.chapter(meta)));
  assert.ok(!L.chapter(meta).startsWith("."));
  assert.throws(()=>L.pdfLink(meta,0));
  assert.throws(()=>L.chapter({...meta,key:"../etc"}));
});

test("Quotes do not introduce HTML, automatic embeds, fenced plugins or model settings",()=>{
  const secret="private-test-value";
  const rec=L.block(meta,{answer:"![[Local]]\n<img src=x> ![](https://invalid)\n~~~dataviewjs",
    question:"Bearer "+secret, pages:[], apiKey:secret});
  assert.ok(!rec.includes("!["));
  assert.ok(!rec.includes("<img"));
  assert.ok(!rec.includes("~~~"));
  assert.ok(!rec.includes(secret));
  assert.ok(rec.includes("未标明具体页码"));
  assert.throws(()=>L.block(meta,{memo:"   ",pages:[]}));
});

test("Use the group identity from Zotero links and recognize older front matter",()=>{
  const group={...meta,lib:"groups/999",libraryID:12};
  const old="\uFEFF---\r\nzotero_key: 'TESTKEYA'\r\nzotero_library: 1\r\n---\r\n";
  assert.equal(L.pdfLink(group,3),"zotero://open-pdf/groups/999/items/TESTPDFA?page=3");
  assert.ok(L.matches(L.noteStart(group),meta.key,{...group,libraryID:80}));
  assert.ok(!L.matches(L.noteStart(group),meta.key,meta));
  assert.ok(L.matches(old,meta.key,meta));
  assert.ok(!L.matches(old,meta.key,group));
});
