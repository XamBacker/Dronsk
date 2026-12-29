'use strict';
const assert=require('node:assert/strict');
const p=require('./world-env.cjs');
require('./Source/Rules');require('./Campaign');require('./Mars');
let seed=4531;Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
const dom={},time='Сутки 4 · 10:18',noop=()=>{};
let s=Campaign.fresh(p),target=null,closed=0,taps=0;
global.$=id=>dom[id]??={};
global.GAME=true;
$('closeWindow').click=()=>closed++;
global.DronGame={
 mars:()=>s.mars.messages,marsCount:()=>Mars.count(s.mars.messages),
 readMars:id=>{s.mars.messages.find(v=>v.id===id).read=true},
 marsBrief:()=>Mars.briefing(s),ackBrief:()=>{s.mars.ack=s.mars.revision},
 district:id=>p.groups[id].name,
 intel:(pin,id)=>{target={pin,id}}
};
const html=()=>$('pane').innerHTML;
const order=()=>s.mars.messages.find(v=>v.kind==='order');
const coord=([x,z])=>'X '+x+' · Z '+z;
const pin=o=>{
 if(!o.active)return o.destroyedAt.map(Math.round);
 const {x,z}=Campaign.ring(o);
 return [Math.round(x),Math.round(z)]
};
function inspect(expected){
 const msg=Mars.current(),links=[],dispatch=key=>()=>Mars.open(key.slice(5));
 assert.deepEqual(msg.marks,expected);
 for(let i=0;i<msg.parts.length;i++){
  const w=Mars.current();assert.equal(w.part,i);assert.equal(w.id,msg.id);
  const buttons=[],printed=[];
  const g={beginPath:noop,moveTo:noop,lineTo:noop,stroke:noop};
  Mars.draw({buttons,g,go:dispatch,text:value=>printed.push(value),box:noop,
   paragraph:noop,exitDesk:noop,images:new Map(),art:noop});
  const domPins=[...html().matchAll(/<button data-go="(mars-pin(\d+))"[^>]*>(.*?)<\/button>/g)];
  const gazePins=buttons.filter(b=>/^marsPin/.test(b.id));
  assert.equal(gazePins.length,domPins.length);
  assert.doesNotMatch(html(),/data-go="mars-(mark|map)"/);
  for(const [,key,index,contents] of domPins){
   const marker=expected[+index],label=coord(marker)+' ↗';links.push(+index);
   assert(contents.includes(label));assert(printed.includes(label));
   const b=gazePins.find(btn=>btn.id==='marsPin'+index);assert(b);
   for(const action of [dispatch(key),b.act]){
    target=null;action();assert.equal(closed,++taps);
    assert.deepEqual(target,{id:w.id,pin:marker});
    Mars.open('open',target.id);
    assert.equal(Mars.current().part,i);
    assert.equal(Mars.current().id,w.id);
    assert.equal(Mars.current().group,w.group)
   }
  }
  Mars.open('part')
 }
 assert.deepEqual(links,expected.map((_,i)=>i));
 target=null;Mars.open('pin999');assert.equal(target,null)
}
Mars.start(s,time);
const id=order().id;
Mars.open('1');inspect([]);
for(const o of s.objects)assert(!order().body.includes(p.groups[o.group].name));
for(const event of ['ew','art','avia','truck'])Mars.event(s,event,time);
Mars.open('1');inspect([]);
assert.equal((order().body.match(/Район /g)||[]).length,4);
for(const o of s.objects)assert(!order().body.includes(p.groups[o.group].name));
for(const o of s.objects)o.seen=true;
const lost=s.objects.find(o=>o.type==='Radar-A');
Campaign.damage(s,lost);s.trips++;
Mars.submit(s,{launches:5,consumed:{drone:5}}, {},'Возврат',false,time);
const arranged=s.objects.slice().sort((a,b)=>a.sector-b.sector||Number(a.type==='EW')-Number(b.type==='EW'));
Mars.open('1');assert.equal(Mars.current().parts.length,2);
assert.equal(order().id,id);inspect(arranged.map(pin));
for(const o of s.objects)assert(order().body.includes(p.groups[o.group].name));
const addresses=s.objects.map(pin);
Mars.open('2');const receipt=Mars.current().id;inspect(addresses);
// The delivery point is unknown; the former site and original report
// stay clickable until repair. Only the live order changes afterwards.
lost.x=813;lost.z=814;lost.delivery={age:10};lost.seen=false;
Mars.updateBrief(s,time);assert(!order().body.includes('X 813 · Z 814'));
Mars.open('1');inspect(arranged.map(pin));
lost.active=true;lost.delivery=null;lost.destroyedAt=null;
Mars.updateBrief(s,time);Mars.open('1');
inspect(arranged.filter(o=>o!==lost).map(pin));
assert(!order().body.includes(coord(pin(lost))));
lost.seen=true;Mars.updateBrief(s,time);Mars.open('1');inspect(arranged.map(pin));
s=JSON.parse(JSON.stringify(s));Mars.start(s,time);
Mars.open('open',receipt);inspect(addresses);
assert.equal(s.mars.messages.filter(v=>v.kind==='order').length,1);
console.log('Four districts, inline touch/VR links, return page, hidden sites and archived pins OK',taps);
