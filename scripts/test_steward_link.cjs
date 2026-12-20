const assert = require('node:assert/strict');
const vm = require('node:vm');
const code = require('node:fs').readFileSync('scripts/appsscript/Code.gs','utf8');
const own='hello@gardenerandson.com', other='steward@example.invalid';
function run(to, {aliases=[own,'hello@ecologicalregistry.org'], known=true, attempts=0, size=1, fail=false}={}) {
  const events=[];
  const ctx={console:{warn:()=>{}}, Utilities:{getUuid:()=> 'independent-reference'},
    GmailApp:{getAliases:()=>aliases, createDraft:(recipient,subject,body,opts)=>{
      assert.equal(recipient,own);
      assert.equal(opts.from,'hello@ecologicalregistry.org');
      assert.ok(subject.endsWith('[independent-]'));
      assert.ok(body.includes('?claim=fixture'));
      return {send:()=>{
        events.push('send');
        if(fail) throw Error('fixture');
        return {getSubject:()=>subject,markUnread:()=>events.push('unread'),
          getThread:()=>({getMessageCount:()=>size,moveToInbox:()=>events.push('inbox')})};
      }};
    }},
    MailApp:{sendEmail:m=>{assert.equal(m.to,to); events.push('ordinary')}},
    isKnownSteward:()=>known, safeStr:s=>s, jsonResp:r=>r, hourBucket:()=>1,
    CacheService:{getScriptCache:()=>({get:()=>attempts,put(){}})},
    SpreadsheetApp:{getActiveSpreadsheet:()=>({getSheetByName:name=>({getLastRow:()=>1,
      appendRow:()=>events.push(name)})})},
    RATE_CACHE_TTL:100,TOKEN_EXPIRY_MS:1800000,generateToken:()=> 'fixture',
    BASE_URL:'https://example.invalid/',_neutralGardenSlug:()=> 'fixture'};
  for(const fn of ['registrySignupSender_', 'sendStewardLink_', 'handleRequestClaim']){
    const start=code.indexOf('function '+fn+'(');
    assert.ok(start>=0);
    vm.runInNewContext(code.slice(start,code.indexOf('\n}',start)+2),ctx);
  }
  const result=ctx.handleRequestClaim({email:to,garden_id:'sample'});
  assert.equal(result.ok,true);
  assert.ok(!JSON.stringify(result).includes('fixture'));
  return [events,result.message];
}
const [events,safe]=run(own);
assert.deepEqual(events,['Claim Tokens','send','inbox','unread']);
for(const [to,options,expected] of [
  [other,{},['Claim Tokens','ordinary']], [own,{aliases:[]},['Claim Tokens','ordinary']],
  [own,{attempts:3},[]],[own,{known:false},[]],
  [own,{size:2},['Claim Tokens','send']], [own,{fail:true},['Claim Tokens','send','Debug log']]
]) assert.deepEqual(run(to,options),[expected,safe]);
console.log('7 steward link scenarios passed');
