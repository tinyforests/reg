// Exercise the actual snapshot dashboard and loader with controlled responses.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '../live.html'), 'utf8');
const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
const helper = fs.readFileSync(path.join(__dirname, '../js/evc-demand.js'), 'utf8');
const nodes = new Map();
function element() {
  return {textContent:'',innerHTML:'',hidden:false,style:{setProperty(){}},content:{cloneNode:element},
    appendChild(){},addEventListener(){},setAttribute(){},querySelector:element};
}
const node = id => {if(!nodes.has(id)) nodes.set(id,element());return nodes.get(id);};
const events = {}, timers = new Map();
let tick=0, time=Date.UTC(2026,11,6), calls=0, fail=false, pending, httpOK=true;
let snapshot={generated:'2026-09-23',lookups:[{date:'2026-09-23',evc_code:55,evc_name:'Plains Grassy Woodland'}]};
class Clock extends Date {constructor(...args){super(...(args.length?args:[time]));}}
const context = vm.createContext({
  Date:Clock, AbortController,
  document:{hidden:false,getElementById:node,querySelector:node,createElement:element,
    addEventListener:(event,fn)=>events[event]=fn},
  addEventListener:(event,fn)=>events[event]=fn,
  setTimeout:(fn,ms)=>{timers.set(++tick,{fn,ms});return tick;},clearTimeout:id=>timers.delete(id),
  requestAnimationFrame:fn=>fn(),
  fetch:async (url,opts)=>{
    assert.equal(url,'/data/evc-demand.json','only the public snapshot may be fetched');
    assert.equal(opts.cache,'no-store');calls++;if(pending)await pending;
    if(fail)throw new Error('offline');
    return {ok:httpOK,status:503,json:async()=>snapshot};
  }
});
context.window=context;
const settle=()=>new Promise(resolve=>setImmediate(resolve));
(async()=>{
  vm.runInContext(helper,context);vm.runInContext(script,context);await settle();
  assert.equal(node('[data-t="total"]').textContent,'1');
  assert.equal(node('[data-t="evcs"]').textContent,'1');
  assert.equal(node('[data-t="months"]').textContent,'1');
  assert.equal(node('[data-t="days"]').textContent,'1');
  assert.equal(node('m-refreshed').textContent,'23 Sept 2026');
  const stamp=node('m-refreshed').textContent;
  assert.ok([...timers.values()].some(t=>t.ms===60000));
  time+=60000;vm.runInContext('render()',context);
  assert.equal(node('m-refreshed').textContent,stamp,'rendering does not advance snapshot publication date');
  await [...timers.values()].find(t=>t.ms===60000).fn();
  assert.equal(node('m-refreshed').textContent,stamp,'successful polling does not advance snapshot publication date');
  snapshot={generated:'2026-10-01',lookups:[...snapshot.lookups,{date:'2026-10-01',evc_code:175,evc_name:'Grassy Woodland'}]};
  await vm.runInContext('load()',context);
  assert.equal(node('[data-t="total"]').textContent,'2','next poll picks up newly published records');
  assert.equal(node('[data-t="months"]').textContent,'2');
  assert.match(node('[data-c="foot"]').textContent,/2 lookup records/);
  assert.equal(node('refresh-now').disabled,false);
  assert.notEqual(node('m-refreshed').textContent,stamp);
  const fresh=node('m-refreshed').textContent;
  fail=true;await vm.runInContext('load()',context);
  assert.match(node('m-status').textContent,/failed/);
  assert.equal(node('[data-t="total"]').textContent,'2');
  assert.equal(node('m-refreshed').textContent,fresh,'failed refresh retains provenance of displayed data');
  fail=false;await events.online();assert.match(node('m-status').textContent,/Published snapshot/);
  context.document.hidden=true;const before=calls;await vm.runInContext('load()',context);assert.equal(calls,before);
  context.document.hidden=false;events.visibilitychange();await settle();assert.equal(calls,before+1);
  let release;pending=new Promise(r=>release=r);const first=vm.runInContext('load()',context);
  const inFlight=calls;await vm.runInContext('load()',context);assert.equal(calls,inFlight,'no overlapping requests');
  release();await first;pending=null;
  httpOK=false;await vm.runInContext('load()',context);
  assert.match(node('m-status').textContent,/failed/);
  assert.equal(node('[data-t="total"]').textContent,'2');
  httpOK=true;
  vm.runInContext('lastSuccess=null',context);fail=true;await vm.runInContext('load()',context);
  assert.equal(node('m-status').textContent,'Snapshot unavailable');
  assert.match(node('app').innerHTML,/No current figures are shown/);
  fail=false;await vm.runInContext('load()',context);assert.match(node('m-status').textContent,/Published snapshot/);
  snapshot={generated:'2026-12-06',lookups:[]};await vm.runInContext('load()',context);
  assert.equal(node('[data-t="total"]').textContent,'0');
  assert.equal(node('[data-t="months"]').textContent,'0');
  assert.equal(node('[data-c="empty"]').hidden,false);
  assert.equal(node('m-last').textContent,'—');
  assert.ok(!html.includes('sheets.googleapis.com'));
  assert.ok(!html.includes('leaflet'));
  assert.match(html,/Studio and test activity cannot be distinguished/);
  console.log('PASS: snapshot counts, provenance, scheduled refresh, retained data on failure, recovery, empty state, visibility and overlap prevention');
})().catch(err=>{console.error(err);process.exitCode=1;});
