const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=p=>fs.readFileSync(__dirname+'/'+p,'utf8');
const code=read('appsscript/Code.gs');
const rows=[],cache=new Map(),mail=[],keys=new Map();
let locked=false,uploads=0,fail=false;
const sheet={getLastRow:()=>rows.length+1,getLastColumn:()=>12,getRange:()=>({getValues:()=>rows}),appendRow:r=>rows.push(r)};
const app={SpreadsheetApp:{getActiveSpreadsheet:()=>({getSheetByName:()=>sheet}),flush(){}},
 LockService:{getScriptLock:()=>({tryLock(){locked=true;return true},releaseLock(){locked=false}})},
 hourBucket:()=>1,CLAIM_EMAIL_MAX:10,CLAIM_RATE_MAX:40,RATE_CACHE_TTL:3600,NOTIFY_EMAIL:'example@example.invalid',
 MailApp:{sendEmail:m=>mail.push(m)},jsonResp:v=>v,_routingSteward:(g,t)=>g==='sample'&&t==='valid'?'demo@example.invalid':null,
 saveClaimPhoto:()=>{uploads++;return fail?'':'test-photo'}};
cache.put=cache.set.bind(cache);
vm.runInNewContext(code.slice(code.indexOf('function safeStr('),code.indexOf('\n}',code.indexOf('function safeStr('))+2)+
 code.slice(code.indexOf('var CLAIM_HEADERS ='),code.indexOf('/* ---- Voucher email log handler')),app);
const base={garden_id:'sample',opportunity_id:'field_notes',session_token:'valid',steward_email:'demo@example.invalid',note:'Fixture',claimed_at:'2026-12-18T00:00:00.000Z'};
function send(delta){const res=app.handleClaim({...base,...delta},cache);assert(!locked);return res}
assert.equal(send({session_token:null}).ok,false);
assert.equal(send({steward_email:'other@example.invalid'}).ok,false);
assert.equal(send({note:''}).ok,false);
assert.equal(send({}).ok,true);
const next={claimed_at:'2026-12-18T00:00:01.000Z',note:'Second fixture',photo_base64:'data:image/jpeg;base64,AA=='};
assert(send(next).ok);assert(send(next).repeated);
assert.equal(rows.length,2);assert.equal(rows[1][11],'test-photo');assert.equal(uploads,1);assert.equal(mail.length,2);
fail=true;assert(!send({...next,claimed_at:'2026-12-18T00:00:02.000Z'}).ok);assert.equal(rows.length,2);
assert(send({opportunity_id:'logs'}).ok);assert(!send({opportunity_id:'logs'}).ok);
cache.set('claim_email_1_demo@example.invalid','10');assert(!send({claimed_at:'2026-12-18T00:01:00.000Z'}).ok);
const sent=[],opener={style:{}},cancel={},card={querySelector:s=>s.includes('cancel')?cancel:s.includes('open')?opener:null,appendChild(){},getAttribute:()=>''};
const form={parentNode:{removeChild(){}}},btn={closest:s=>s==='div'?{parentNode:form}:card};
const env={sessionStorage:{getItem:()=> '1',setItem:()=>assert.fail('blocked repeat')},getStewardSession:()=> 'valid',
 markSteward:()=>assert.fail('session overwritten'),document:{getElementById:id=>({value:'fixture',style:{}}),createElement:()=>({setAttribute(){}})},
 fetch:async(u,opt)=>{sent.push(JSON.parse(opt.body));return {json:async()=>({ok:sent.length>1})}}};
vm.runInNewContext(read('../js/reg-claims.js').replace('  var api =','  root.send=sendClaim;root.form=formHtml;var api ='),env);
(async()=>{
 assert.match(env.form('field_notes',''),/Send field note/);
 for(let i=0;i<2;i++){env.send({},'sample','field_notes',btn);await new Promise(resolve=>setImmediate(resolve))}
 assert.equal(sent[0].session_token,'valid');assert.equal(sent[0].claimed_at,sent[1].claimed_at);
 assert.equal(opener.textContent,'Add another field note');
 console.log('Repeat notes, retries, photo failures, session preservation, rate limits and single claims passed');
})();
