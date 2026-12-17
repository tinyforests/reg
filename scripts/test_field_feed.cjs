const fs=require('node:fs'), assert=require('node:assert/strict'), vm=require('node:vm');
const src=fs.readFileSync(__dirname+'/../js/reg-field-records.js','utf8');
class Element{
  constructor(tag){this.tag=tag;this.children=[];}
  append(...c){this.children.push(...c)}
  remove(){this.removed=true}
}
const note={id:'fixture',body:'<b>plain text</b>',date:'2026-12-17',wildlife:true,photo:true};
async function render(notes){
  let column;
  const anchor={parentNode:{insertBefore:c=>column=c}};
  const context={window:{},encodeURIComponent,document:{createElement:t=>new Element(t),getElementById:()=>null},
    fetch:async url=>{assert.ok(url.endsWith('?garden=test'));return {ok:true,json:async()=>notes}}};
  vm.runInNewContext(src.replace('  root.renderImportedFieldRecords =','  root.load=loadPublished;root.renderImportedFieldRecords ='),context);
  context.window.load('test',anchor);
  await new Promise(resolve=>setImmediate(resolve));
  return column.children[0];
}
(async()=>{
  const box=await render([note]),[card]=box.children;
  assert.equal(box.hidden,false);assert.equal(card.children[1].textContent,note.body);
  assert.equal(card.children[2].children[0].tag,'img');
  assert.match(card.children[2].href,/garden=test&image=fixture$/);
  assert.match(card.children[3].textContent,/unverified/);
  assert.equal((await render([{...note,photo:false,wildlife:false}])).children[0].children.length,2);
  assert.equal((await render([])).hidden,true);
  console.log('Field feed display, text safety, image link, note-only and empty feed passed');
})();
