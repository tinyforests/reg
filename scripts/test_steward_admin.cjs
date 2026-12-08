/* Behavioural contract tests for private review, evidence and follow-up handling. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const source = fs.readFileSync(path.join(__dirname, 'appsscript/StewardAdmin.gs'), 'utf8');
const sheets = {}, files = {}, folders = {}, properties = {ADMIN_TOKEN: 'test-admin-secret'};
const metrics = {sheetReads:0,driveReads:0,fetches:0,writes:0,shares:[]};
let seq=0, failSource='', failRegistry=false;
function sheet(name, rows=[]) {
  return {name, rows, appendRow(r){metrics.writes++;rows.push(r.slice());}, setFrozenRows(){},
    getLastRow(){if(name===failSource)throw Error('Mock unavailable');metrics.sheetReads++;return rows.length;},
    getLastColumn(){return Math.max(0,...rows.map(r=>r.length));},
    getRange(r,c,n=1,w=1){return {
      getValues(){return Array.from({length:n},(_,i)=>Array.from({length:w},(_,j)=>rows[r+i-1]?.[c+j-1]??''));},
      setValues(values){metrics.writes++;values.forEach((row,i)=>{rows[r+i-1]??=[];row.forEach((v,j)=>rows[r+i-1][c+j-1]=v);});}
    };}
  };
}
function addSheet(name, headers, rows=[]){return sheets[name]=sheet(name,[headers,...rows]);}
function iterator(values){let at=0;return {hasNext:()=>at<values.length,next:()=>values[at++]};}
function file(id,name,bytes=Buffer.from([255,216,255,224]),mime='image/jpeg') {
  const f={id,name,bytes:Array.from(bytes),mime, getId:()=>id,getName:()=>name,getMimeType:()=>mime,getSize:()=>bytes.length,
    getUrl:()=>`https://drive.google.com/file/d/${id}/view`,getBlob:()=>({getBytes:()=>Array.from(bytes)}),
    setSharing(a,p){metrics.shares.push([a,p]);}};
  files[id]=f;return f;
}
function folder(id,name){
  const out={id,name,files:[],folders:[],getId:()=>id,
    getFiles(){metrics.driveReads++;return iterator(out.files);},getFilesByName:n=>iterator(out.files.filter(f=>f.name===n)),
    getFoldersByName:n=>iterator(out.folders.filter(f=>f.name===n)),
    createFolder(n){const f=folder('folder_private_'+(++seq),n);out.folders.push(f);return f;},
    createFile(blob){const f=file('photo_private_'+(++seq),blob.name,blob.bytes,blob.mime);out.files.push(f);return f;},
    setSharing(a,p){metrics.shares.push([a,p]);}
  };folders[id]=out;return out;
}
const G='ER-AU-VIC-TST-GAR-001', H='ER-AU-VIC-TST-GAR-002', DEMO='ER-AU-VIC-TST-DEMO-001', SUB='SUB-123456-TEST';
const ledger={gardens:[{garden_id:G,garden_name:'Test Garden',suburb:'Test suburb',profile_url:'/gardens/g-123456789abc/index.html',data_file:'data/test.json',verification_label:'Photo Verified'},
  {garden_id:H,garden_name:'Other Garden',profile_url:'/gardens/g-987654321abc/index.html',data_file:'data/other.json'},
  {garden_id:DEMO,garden_name:'Demo',demo:true}]};
const canonical={garden_id:G,evidence:{public_photo_consent:false},evidence_log:[{filename:'saved.jpg',received:'2026-11-30',held:'private'}],public_photos:[]};
const ss={getSheetByName:n=>sheets[n]||null,insertSheet:n=>sheets[n]=sheet(n)};
const context={Date,Number,Object,JSON,Array,String,RegExp,Math,
  PropertiesService:{getScriptProperties:()=>({getProperty:k=>properties[k]||'',setProperty(k,v){properties[k]=v;}})},
  SpreadsheetApp:{getActiveSpreadsheet:()=>{metrics.sheetReads++;return ss;}},
  CacheService:{getScriptCache:()=>({get:()=>null,put(){}})},
  LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
  UrlFetchApp:{fetch(url){metrics.fetches++;if(failRegistry&&url.endsWith('registry.json'))throw Error('secret upstream URL');return {getResponseCode:()=>200,getContentText:()=>JSON.stringify(url.endsWith('registry.json')?ledger:url.endsWith('test.json')?canonical:{garden_id:H})};}},
  Utilities:{DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},
    computeDigest:(algorithm,value)=>Array.from(crypto.createHash('sha256').update(value).digest()),
    base64Decode:s=>Array.from(Buffer.from(s,'base64')),base64Encode:b=>Buffer.from(b).toString('base64'),
    newBlob:(bytes,mime,name)=>({bytes:Buffer.from(bytes),mime,name})},
  DriveApp:{Access:{PRIVATE:'PRIVATE'},Permission:{NONE:'NONE'},createFolder:n=>folder('folder_private_'+(++seq),n),
    getFolderById(id){metrics.driveReads++;if(!folders[id])throw Error('missing private folder id');return folders[id];},
    getFileById(id){metrics.driveReads++;if(!files[id])throw Error('missing private file id');return files[id];}},
  jsonResp:r=>JSON.parse(JSON.stringify(r))
};
vm.createContext(context);vm.runInContext(source,context);
const call=p=>context.handleStewardAdmin(p), admin=(action,extra={})=>call({action,admin_token:properties.ADMIN_TOKEN,...extra});
const counts=()=>[metrics.sheetReads,metrics.driveReads,metrics.fetches,metrics.writes];
for(const action of ['overview','garden','save_workflow','review_item','photo','upload_evidence','log_contact']){
  const before=counts();assert.equal(call({action,garden_id:G}).code,'unauthorised');assert.deepEqual(counts(),before);
  assert.equal(call({action,admin_token:'wrong',garden_id:G}).code,'unauthorised');assert.deepEqual(counts(),before);
}
assert.equal(admin('arbitrary').code,'invalid');
const subHeaders=Array.from({length:46},()=> '');
const sub=Array.from({length:46},()=> '');
Object.assign(sub,{0:'2026-11-29T01:00:00Z',1:SUB,2:'Steward Example',3:'steward@example.test',4:'private full address',23:'pending',24:'Please review planting',30:'New provisional garden',31:'Test suburb',44:1,45:'https://drive.google.com/drive/folders/enrol_folder_123456'});
addSheet('Submissions',subHeaders,[sub]);
const privateFolder=folder('enrol_folder_123456','Existing enrolment');privateFolder.files.push(file('enrol_photo_123456','enrol.jpg'));
addSheet('Steward Emails',['garden_id','steward_email','notes'],[[G,'existing@example.test','private notes']]);
addSheet('Steward Notes',['garden_id','title','date','type','notes','email','added_at'],[[G,'Spring note','2026-11-29','Observation','A supplied observation','existing@example.test','2026-12-08T23:00:00Z'],[DEMO,'Demo note','','','ignore','','']]);
addSheet('Steward Species',['garden_id','species','email','added_at'],[[G,'Species example','existing@example.test','2026-12-09T00:00:00Z']]);
addSheet('Steward Links',['garden_id','kind','value','email','status','submitted_at'],[[G,'instagram','example_garden','existing@example.test','pending','2026-12-08T00:00:00Z']]);
addSheet('Claims',['timestamp','garden_id','garden_name','opportunity_id','opportunity_action','opportunity_points','steward_name','steward_email','note','claimed_at','review_status','photo_url'],[['2026-11-20T01:00:00Z',G,'Test','log','Added logs',2,'Steward','existing@example.test','Existing evidence','2026-11-19','approved','https://drive.google.com/file/d/claim_photo_123456/view']]);
file('claim_photo_123456','claim.jpg');
addSheet('Private Field Records',['source_id','record_json'],[['a'.repeat(32),JSON.stringify({garden_id:G,source_type:'studio',title:'Historical evidence',body:'Old studio review',created_at:'2026-11-30',imported_at:'2026-12-01T00:00:00Z',visibility:'private',assets:[{archive_path:'/private/old.jpg'}]})]]);
addSheet('Claim Tokens',['token','garden_id','email','created_at','expires_at','used'],[['RAW_ACCESS_SECRET',G,'existing@example.test','2026-12-08T00:00:00Z','2026-12-08T00:30:00Z',false]]);
let overview=admin('overview');assert.equal(overview.ok,true);assert.equal(overview.gardens.length,3);assert(!overview.gardens.some(g=>g.garden_id===DEMO));
assert.equal(overview.gardens.find(g=>g.garden_id===G).claim.status,'link_requested');
assert(!JSON.stringify(overview).includes('RAW_ACCESS_SECRET'));assert(!JSON.stringify(overview).includes('private full address'));
addSheet('Steward Sessions',['garden_id','email','session_token','issued_at'],[[G,'existing@example.test','RAW_SESSION_SECRET','2026-12-08T00:01:00Z'],[G,'existing@example.test','RAW_LATER_SESSION','2026-12-09T01:00:00Z']]);
let detail=admin('garden',{garden_id:G});assert.equal(detail.ok,true);
assert.equal(detail.garden.claim.status,'claimed');assert.equal(detail.garden.claim.first_session_at,'2026-12-08T00:01:00Z');
assert.equal(detail.items.filter(i=>i.type==='profile_access').length,1);
assert(detail.items.find(i=>i.type==='profile_access').body.includes('earliest retained'));
assert(!JSON.stringify(detail).includes('RAW_SESSION_SECRET'));
sheets['Steward Notes'].rows.push(['__proto__','Unmatched injected key','','','Must not create a garden','','']);
assert.equal(admin('overview').ok,true);
sheets['Steward Notes'].rows.pop();
assert.equal(detail.items.find(i=>i.type==='import').needs_review,false);
assert.equal(detail.items.find(i=>i.type==='opportunity').needs_review,false);
assert(detail.photos.some(p=>p.name==='saved.jpg'&&!p.available));
assert(detail.photos.some(p=>p.name==='old.jpg'&&!p.available));
assert(detail.photos.some(p=>p.source==='Opportunity evidence photograph'&&p.available));
assert(!JSON.stringify(detail.photos).includes('_file_id'));
const sourceBefore=JSON.stringify(Object.fromEntries(Object.entries(sheets).filter(([n])=>!n.startsWith('Steward Admin')).map(([n,s])=>[n,s.rows])));
let workflow=admin('save_workflow',{garden_id:G,expected_revision:0,workflow:{owner:'Tyson',waiting_on:'studio',next_action:'Reply to the observation',follow_up_on:'2026-12-11',notes:'=not a formula'}});
assert.equal(workflow.ok,true);assert.equal(workflow.workflow.revision,1);
assert.equal(admin('save_workflow',{garden_id:G,expected_revision:0,workflow:{owner:'Natasha'}}).code,'conflict');
assert.equal(admin('save_workflow',{garden_id:G,expected_revision:1,workflow:{score:100}}).ok,false);
assert.equal(admin('save_workflow',{garden_id:G,expected_revision:1,workflow:{follow_up_on:'2026-02-30'}}).ok,false);
assert.equal(admin('save_workflow',{garden_id:G,expected_revision:1,workflow:{seasonal_preference:'opted_out'}}).ok,false);
workflow=admin('save_workflow',{garden_id:G,expected_revision:1,workflow:{seasonal_preference:'opted_out',preference_source:'Reply received 9 Dec'}});
assert.equal(workflow.ok,true);assert.equal(admin('overview').gardens.find(g=>g.garden_id===G).workflow.seasonal_preference,'opted_out');
let item=detail.items.find(i=>i.type==='note');
let review=admin('review_item',{garden_id:G,item_id:item.item_id,expected_revision:0,review:{reviewed:true,note:'Reviewed; waiting for context'}});
assert.equal(review.ok,true);assert(review.review.seen_at);assert(review.review.reviewed_at);
assert.equal(admin('review_item',{garden_id:G,item_id:item.item_id,expected_revision:0,review:{seen:true}}).code,'conflict');
assert.equal(admin('review_item',{garden_id:H,item_id:item.item_id,expected_revision:1,review:{informed:true}}).code,'not_found');
assert.equal(admin('garden',{garden_id:G}).items.find(i=>i.item_id===item.item_id).needs_review,false);
sheets['Steward Notes'].rows[1][4]='Changed evidence';
let changed=admin('garden',{garden_id:G}).items.find(i=>i.type==='note');assert.notEqual(changed.item_id,item.item_id);assert.equal(changed.review.revision,0);assert(changed.needs_review);
const contact={occurred_at:'2026-12-09',channel:'email',direction:'outbound',summary:'Acknowledged the supplied photos',source_url:'https://mail.google.com/mail/u/0/#all/example'};
let logged=admin('log_contact',{garden_id:G,request_id:'contact-test-123',contact});assert(logged.ok);assert.equal(logged.duplicate,false);
assert.equal(admin('log_contact',{garden_id:G,request_id:'contact-test-123',contact}).duplicate,true);
assert.equal(admin('garden',{garden_id:G}).contacts.length,1);
assert.equal(admin('overview').gardens.find(g=>g.garden_id===G).workflow.last_contact_at,'2026-12-09');
assert.equal(admin('log_contact',{garden_id:G,request_id:'contact-test-456',contact:{...contact,source_url:'javascript:alert(1)'}}).ok,false);
assert.equal(sourceBefore,JSON.stringify(Object.fromEntries(Object.entries(sheets).filter(([n])=>!n.startsWith('Steward Admin')).map(([n,s])=>[n,n==='Steward Notes'?[s.rows[0],[...s.rows[1].slice(0,4),'A supplied observation',...s.rows[1].slice(5)],s.rows[2]]:s.rows]))));
// Private upload and preview: caller cannot request arbitrary Drive IDs.
const photo={garden_id:G,request_id:'evidence-test-123',filename:'saved.jpg',source:'email',received_at:'2026-11-30',caption:'Original email evidence',data_url:'data:image/jpeg;base64,'+Buffer.from([255,216,255,224,1,2,3]).toString('base64')};
let uploaded=admin('upload_evidence',photo);assert.equal(uploaded.ok,true);assert.equal(uploaded.duplicate,false);
assert.equal(admin('upload_evidence',photo).duplicate,true);assert.equal(sheets['Steward Admin Photos'].rows.length,2);
assert(metrics.shares.every(([a,p])=>a==='PRIVATE'&&p==='NONE'));
detail=admin('garden',{garden_id:G});assert.equal(detail.photos.filter(p=>p.name==='saved.jpg').length,1);assert(detail.photos.find(p=>p.name==='saved.jpg').available);
let preview=admin('photo',{garden_id:G,photo_id:uploaded.photo_id});assert.equal(preview.ok,true);assert.equal(preview.data_url,photo.data_url);
const reads=metrics.driveReads;assert.equal(admin('photo',{garden_id:H,photo_id:uploaded.photo_id}).code,'not_found');assert.equal(metrics.driveReads,reads);
assert.equal(admin('photo',{garden_id:G,photo_id:'arbitrary-file-id'}).code,'not_found');
assert.equal(admin('upload_evidence',{...photo,request_id:'bad-image-123',data_url:'data:image/jpeg;base64,'+Buffer.from('not an image').toString('base64')}).ok,false);
assert.equal(admin('upload_evidence',{...photo,request_id:'bad-image-456',data_url:'data:image/svg+xml;base64,'+Buffer.from('<svg/>').toString('base64')}).ok,false);
assert.equal(admin('upload_evidence',{...photo,request_id:'bad-image-789',data_url:'data:image/jpeg;base64,'+'A'.repeat(Math.ceil(context.SA_PHOTO_MAX_BYTES*4/3)+200)}).ok,false);
// Provisional evidence and workflow survive promotion to a canonical garden ID.
let provisional=admin('garden',{garden_id:SUB});assert(provisional.photos.some(p=>p.name==='enrol.jpg'));
assert(admin('save_workflow',{garden_id:SUB,expected_revision:0,workflow:{owner:'Natasha',next_action:'Review after planting'}}).ok);
const subUpload=admin('upload_evidence',{...photo,garden_id:SUB,request_id:'provisional-photo-123',filename:'provisional.jpg'});assert(subUpload.ok);
assert(admin('log_contact',{garden_id:SUB,request_id:'provisional-contact-123',contact}).ok);
const subItem=provisional.items.find(i=>i.type==='submission');assert(admin('review_item',{garden_id:SUB,item_id:subItem.item_id,expected_revision:0,review:{seen:true}}).ok);
sub[25]=H; // Mock row owns a copy after addSheet; update the stored sheet row.
sheets.Submissions.rows[1][25]=H;
const promoted=admin('garden',{garden_id:H});assert.equal(promoted.garden.workflow.owner,'Natasha');assert.equal(promoted.contacts.length,1);
assert(promoted.photos.some(p=>p.photo_id===subUpload.photo_id));assert(promoted.items.find(i=>i.item_id===subItem.item_id).review.seen_at);
assert.equal(admin('upload_evidence',{...photo,garden_id:H,request_id:'provisional-photo-123',filename:'provisional.jpg'}).duplicate,true);
assert.equal(admin('overview').gardens.length,2);
// Public media only with explicit consent and a constrained same-origin path.
canonical.evidence.public_photo_consent=true;canonical.public_photos=[{src:'/gardens/g-123/photos/approved.jpg',alt:'Approved image'},{src:'https://third-party.invalid/photo.jpg'},{src:'/gardens/../private/escape.jpg'}];
canonical.evidence_log.push({filename:'approved.jpg',received:'2026-11-30',held:'private'});
detail=admin('garden',{garden_id:G});assert.equal(detail.photos.filter(p=>p.public_url).length,1);
assert(detail.photos.find(p=>p.public_url).public_url.startsWith('https://ecologicalregistry.org/gardens/'));
assert.equal(detail.photos.filter(p=>p.name==='approved.jpg').length,1);assert(detail.photos.find(p=>p.name==='approved.jpg').available);
assert.equal(detail.photos.find(p=>p.name==='approved.jpg').received_at,'2026-11-30');
// Source errors stay visible; workflow-state failures cannot silently reset revisions.
failSource='Steward Species';detail=admin('garden',{garden_id:G});assert(detail.ok);assert(detail.warnings.some(w=>w.includes('Steward Species')));
failSource='Submissions';const beforeFailedAliasWrite=metrics.writes;
assert.equal(admin('save_workflow',{garden_id:H,expected_revision:0,workflow:{owner:'Would lose provisional notes'}}).code,'unavailable');
assert.equal(metrics.writes,beforeFailedAliasWrite);
failSource='Steward Admin Workflow';assert.equal(admin('save_workflow',{garden_id:G,expected_revision:0,workflow:{owner:'No'}}).ok,false);
failSource='';failRegistry=true;assert.equal(admin('overview').code,'unavailable');failRegistry=false;
assert(!/MailApp|GmailApp|setPublished|handleSaveGardenRecord/.test(source));
console.log('Steward admin: access, source aggregation, review revisions, consent visibility, private media, idempotency, promotion and failure handling passed.');
