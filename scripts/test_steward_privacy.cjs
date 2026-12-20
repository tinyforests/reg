'use strict';
const fs=require('node:fs'), assert=require('node:assert/strict'), vm=require('node:vm');
const src=fs.readFileSync('scripts/appsscript/Code.gs','utf8');
const writes=[];
const valid=(id,token)=>id==='fixture' && token==='live';
const sheet={getLastRow:()=>2,getRange:()=>({getValues:()=>[['fixture','Sample']]}),appendRow:r=>writes.push(r)};
const ctx={jsonResp:x=>x, safeStr:x=>x, STEWARD_SPECIES_SHEET:'species',
  CacheService:{getScriptCache:()=>({})}, _validStewardSession:valid,
  _routingSteward:(g,t)=>valid(g,t)?'owner@example.invalid':null,
  SpreadsheetApp:{getActiveSpreadsheet:()=>({getSheetByName:k=>{assert.equal(k,'species');return sheet;}})}};
for(const name of ['doGet','doPost','handleAddFieldNote','handleSetLogVisibility','handleGetStewardData','handleAddSpecies']){
  const i=src.indexOf('function '+name+'(');assert(i>=0);
  vm.runInNewContext(src.slice(i,src.indexOf('\n}',i)+2),ctx);
}
const payload={garden_id:'fixture',email:'ignored@example.invalid',species:'Sample 2'};
for(const action of ['set_log_visibility','get_steward_data','add_field_note','add_species']){
  for(const session_token of ['', 'expired', 'live']){
    assert.equal(ctx.doGet({parameter:{...payload,action,session_token}}).ok,false);
  }
}
const post=(submission_type,token,id='fixture')=>ctx.doPost({postData:{contents:JSON.stringify({...payload,submission_type,session_token:token,garden_id:id})}});
for(const kind of ['steward_species_read','steward_species_add']){
  for(const token of [undefined,'expired'])assert.equal(post(kind,token).ok,false);
  assert.equal(post(kind,'live','other').ok,false);
}
assert.equal(writes.length,0);
const r=post('steward_species_read','live');
assert.equal(r.species[0],'Sample');assert(!('notes' in r));
assert.equal(post('steward_species_add','live').ok,true);
assert.equal(writes.length,1);assert.equal(writes[0][2],'owner@example.invalid');
console.log('Retired GET routes and scoped species read/write passed');
