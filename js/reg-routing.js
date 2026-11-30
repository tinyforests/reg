/* Upgrade enquiries require server-verified stewardship and consent per request. */
(function(root){
  'use strict';
  var ENDPOINT='https://script.google.com/macros/s/AKfycbwGIau58khBRKYgq5SYwu0QjCWPa5h2dKyz4nPoeU9YMKlPN5BRXUz0LmzF7jZrqrRC/exec';
  function routeable(id){return /^(water_feature|rocks|logs|nest_boxes|moisture_basin|rainwater|swale|indigenous_dominant|soil_health_up|water_function_up|species_to_(6|12|20|30)|layers_to_(2|3|4|5)|canopy_to_(5|15|30|50)|nodes_to_(1|3|5))$/.test(id);}

  /* Ecological Garden Health Check: what it is, what it costs, how to book.
     Prices live here only. Opens on the page; nothing navigates away. */
  var VISIT={price:240,area:'Melbourne metropolitan area',email:'hello@ecologicalregistry.org'};
  function visitEsc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function openVisitModal(record){
    if(document.getElementById('visitModal'))return;
    var name=record.garden_name||'my garden',gid=record.garden_id||'';
    var subject='Ecological Garden Health Check: '+name+(gid?' ('+gid+')':'');
    var body='Hi Tyson and Natasha,\n\nWe would like to book an Ecological Garden Health Check for '+name+(gid?' ('+gid+')':'')+'.\n\nSuburb: '+(record.suburb||'')+'\nTimes that suit us:\n\nThank you,\n';
    var wrap=document.createElement('div');wrap.id='visitModal';wrap.setAttribute('role','dialog');wrap.setAttribute('aria-modal','true');wrap.setAttribute('aria-labelledby','visitModalTitle');
    wrap.style.cssText='position:fixed;inset:0;z-index:70;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:4vmin';
    wrap.innerHTML='<div class="bg-white dark:bg-rdp border border-rl dark:border-rdl" style="max-width:560px;width:100%;max-height:90vh;overflow:auto;padding:28px">'+
      '<div class="section-label mb-2">Professional visit</div>'+
      '<h2 id="visitModalTitle" class="font-serif text-3xl mb-1">Ecological Garden Health Check</h2>'+
      '<div class="text-sm mb-5"><strong>$'+VISIT.price+'</strong> · '+visitEsc(VISIT.area)+' · one site visit</div>'+
      '<div class="section-label mb-2">What happens</div>'+
      '<ul class="text-sm mb-5" style="list-style:disc;padding-left:1.2em;line-height:1.6">'+
        '<li>A Gardener &amp; Son steward visits the garden with you.</li>'+
        '<li>We check the evidence behind the record: the species growing, the layers, habitat features such as logs, rocks, water and nest boxes, and simple soil and water checks.</li>'+
        '<li>We photograph and note what we find, and the record is marked Site Visit Verified.</li>'+
        '<li>You get our notes on the clearest next steps for the garden.</li>'+
      '</ul>'+
      '<div class="section-label mb-2">Good to know</div>'+
      '<ul class="text-sm mb-6" style="list-style:disc;padding-left:1.2em;line-height:1.6">'+
        '<li>Verification records what can be confirmed; it does not guarantee a higher score.</li>'+
        '<li>Further afield, ask us first. We can also review a garden from photographs.</li>'+
        '<li>We confirm a time with you by email and invoice after the visit.</li>'+
      '</ul>'+
      '<div class="flex flex-wrap gap-3">'+
        '<a class="text-xs border border-rl dark:border-rdl px-3 py-1.5" href="mailto:'+VISIT.email+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body)+'">Request a visit by email</a>'+
        '<button type="button" data-visit-close="1" class="text-xs px-3 py-1.5" style="opacity:.7">Close</button>'+
      '</div></div>';
    function close(){if(wrap.parentNode)wrap.parentNode.removeChild(wrap);document.removeEventListener('keydown',onKey);}
    function onKey(e){if(e.key==='Escape')close();}
    wrap.addEventListener('click',function(e){if(e.target===wrap||e.target.closest('[data-visit-close]'))close();});
    document.addEventListener('keydown',onKey);
    document.body.appendChild(wrap);
    var c=wrap.querySelector('[data-visit-close]');if(c)c.focus();
  }
  root.openVisitModal=openVisitModal;
  root.attachUpgradeRouting=function(record){
    var host=document.getElementById('opportunityList');if(!host)return;
    if(!(typeof isSteward==='function'&&isSteward(record.garden_id)))return; // claimed profiles only (or admin preview)
    var assess=host.querySelector('[data-opp-id="assessment"]');
    if(assess&&!assess.querySelector('[data-visit-info]')){var vb=document.createElement('button');vb.type='button';vb.className='text-xs underline mt-3 block';vb.setAttribute('data-visit-info','1');vb.textContent='What a visit involves and costs';vb.onclick=function(){openVisitModal(record);};assess.append(vb);}
    host.querySelectorAll('[data-opp-id]').forEach(function(card){
      var id=card.dataset.oppId;if(!routeable(id))return;
      var button=document.createElement('button');button.type='button';button.className='text-xs underline mt-3 block';button.textContent='Get help with this upgrade';card.append(button);
      button.onclick=function(){
        var session=typeof getStewardSession==='function'?getStewardSession(record.garden_id):null;
        if(!session){var notice=document.createElement('p');notice.className='text-xs mt-2';notice.textContent='Admin preview: this works once the steward is signed in.';card.append(notice);return;}
        button.disabled=true;
        var form=document.createElement('form');form.className='border-t border-current mt-3 pt-3 text-xs';
        var label=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.required=true;
        label.append(check,document.createTextNode(' I agree to this request going first to the garden’s original designer, with 14 days to respond, then to Gardener & Son if declined or unanswered. My email will be shared with the practice that accepts, or with Gardener & Son when released. This consent applies to this request only.'));
        var submit=document.createElement('button');submit.type='submit';submit.textContent='Send upgrade enquiry';submit.className='underline block mt-3';
        var cancel=document.createElement('button');cancel.type='button';cancel.textContent='Cancel';cancel.className='underline block mt-2';
        var status=document.createElement('p');status.setAttribute('role','status');form.append(label,submit,cancel,status);card.append(form);
        cancel.onclick=function(){form.remove();button.disabled=false;};
        form.onsubmit=function(e){e.preventDefault();if(!check.checked)return;submit.disabled=true;status.textContent='Recording your request…';
          fetch(ENDPOINT,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({submission_type:'upgrade_routing',action:'create_request',garden_id:record.garden_id,opportunity_id:id,session_token:session,steward_consent:true})}).then(function(r){if(!r.ok)throw Error('Service unavailable');return r.json();}).then(function(r){if(!r.ok)throw Error(r.error);status.textContent=(r.duplicate?'Existing request: ':'Request recorded: ')+r.request.request_id+' · '+r.request.status+'. No score or payment has changed.';submit.hidden=true;cancel.textContent='Close';}).catch(function(e){submit.disabled=false;status.textContent=e.message || 'Unable to send. Please try again.';});
        };
      };
    });
  };
})(typeof self!=='undefined'?self:this);
