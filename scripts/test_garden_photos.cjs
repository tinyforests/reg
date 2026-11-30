// minimal DOM stub test for renderGardenPhotos via erRender path
const fs=require('fs');const path=require('path');const src=fs.readFileSync(path.join(__dirname,'..','js','reg-establishment.js'),'utf8');
const nodes={};function mk(id){return {id,children:[],className:'',innerHTML:'',parentNode:null,nextSibling:null,
 appendChild(c){this.children.push(c)},insertBefore(n,ref){this.children.push(n);if(n.id)nodes[n.id]=n},closest(){return grid}}}
const parent=mk('p');const grid=mk('g');grid.parentNode=parent;const heroId=mk('heroId');nodes.heroId=heroId;
global.document={body:{appendChild(){}},addEventListener(){},getElementById:id=>nodes[id]||null,createElement:()=>mk(''),createTextNode:t=>({t}),querySelectorAll:()=>[]};

const fn=src.match(/function renderGardenPhotos[\s\S]*?\n  }\n/)[0];
const el=id=>nodes[id]||null;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const HANDLE=/^[A-Za-z0-9._]{1,30}$/;
const _P=/^https:\/\/www\.instagram\.com\/(p|reel)\/[A-Za-z0-9_-]{5,40}\/?$/;
const SRC=/^\/?(gardens|images)\/[A-Za-z0-9._\/-]+\.(jpe?g|png|webp)$/i;
function run(R){delete nodes.gardenPhotos;parent.children=[];eval('('+fn.replace('function renderGardenPhotos','function f')+')')(R);return nodes.gardenPhotos}
const base={links:{instagram:'galada_hill_habitat_gardens'},public_photos:[{src:'gardens/g-x/photos/a.jpg',alt:'Water meadow',post:'https://www.instagram.com/p/ABCdef123/'},{src:'https://scontent.cdninstagram.com/x.jpg'},{src:'/gardens/g-x/photos/b.jpg',post:'javascript:alert(1)'}]};
console.assert(!run({...base,evidence:{public_photo_consent:false}}),'no consent -> nothing');
const b=run({...base,evidence:{public_photo_consent:true}});
console.assert(b&&(b.innerHTML.match(/<img/g)||[]).length===2,'2 valid imgs');
console.assert(!/cdninstagram|javascript:/.test(b.innerHTML),'no hotlink/js');
console.assert(!/<a |href=/.test(b.innerHTML),'no outbound links');
console.assert(/@galada_hill_habitat_gardens/.test(b.innerHTML),'credit');
console.log('ok');
