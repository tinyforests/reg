const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const code = fs.readFileSync('scripts/appsscript/Code.gs','utf8');
const row = {activity_log:[{notes:'fixture'}],connectivity:{lat:1,lng:2,display_lat:3,display_lng:4,park_distance_m:70,park_name:'Test Reserve',park_lat:-37.8,park_lng:145.1,
  adjacent_registered_gardens:[{id:'other',lat:5,lng:6,display_lat:7,display_lng:8,distance_m:70,direction:'west'}]},
  canopy:{existing:{garden_extent_geojson:{type:'Polygon'}}}};
const sheet = {getDataRange:()=>({getValues:()=>[[],['own','date',JSON.stringify(row)]]})};
const ctx = {jsonResp:x=>x,safeStr:x=>x,SpreadsheetApp:{getActiveSpreadsheet:()=>({getSheetByName:()=>sheet})},
  PropertiesService:{getScriptProperties:()=>({getProperty:()=>''})}, _recordBlob:()=>row,
  _validStewardSession:(id,token)=>id==='own' && token==='valid'};
for (const fn of ['handleGetGardenRecord','handleGetPreciseMap']) {
  const start = code.indexOf('function '+fn+'(');
  assert(start>=0);
  vm.runInNewContext(code.slice(start,code.indexOf('\n}',start)+2),ctx);
}
const pub=ctx.handleGetGardenRecord({garden_id:'own'});
assert.equal(pub.ok,true);
assert.equal('activity_log' in pub.data,false);
assert.equal(pub.data.connectivity.park_distance_m,70);
assert.doesNotMatch(JSON.stringify(pub), /"(lat|lng|display_lat|display_lng|garden_extent_geojson|direction|distance_m|park_lat|park_lng)":/);
assert.equal(pub.data.connectivity.park_name,'Test Reserve');
assert.equal(ctx.handleGetPreciseMap({garden_id:'own'}).ok,false);
const own=ctx.handleGetPreciseMap({garden_id:'own',session_token:'valid'});
assert.equal(own.precise.lat,1);
assert.equal(own.precise.park_lat,-37.8);
assert.equal(own.precise.neighbours.length,0);
console.log('Public response, unauthorised denial and garden-scoped steward view passed');
