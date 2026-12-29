'use strict';
// Exercise the print layer, its in-game cache, and the workshop map selector.
// node archive91-test.cjs   (@napi-rs/canvas as in map15-test.cjs)
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {createCanvas}=require(process.env.D?process.env.D+'/@napi-rs/canvas':'@napi-rs/canvas');
const p=require('./world-env.cjs');
require('./DronMap');
const snapshot=()=>JSON.stringify([p.ford,p.sites,p.hills,p.high,p.groups,p.homes,p.industrialGates,p.gates,p.roads,p.exits,p.edges,p.raw,p.blockade]);
const live=snapshot(),s=p.sites.find(v=>v.type==='construction');
const before=Atlas.historicalPlan(p),lots=before.homes.slice(p.homes.length);
assert.equal(before.year,1991);
assert.deepEqual(p.ford,[252,469]);assert.equal(before.ford,null);
const lanePresent=(sheet,a,b)=>sheet.raw.some(e=>Geo.dist(a,e.a)<.01&&Geo.dist(b,e.b)<.01);
for(const [a,b] of [[[286,413],p.ford],[p.ford,[242,505]],[[242,505],[186,540]],[p.ford,[269,496]]]){
 assert(lanePresent(p,a,b)&&!lanePresent(before,a,b),'modern ford approach on paper')
}
for(const [a,b] of [[[186,540],[302,533]],[[269,496],[295,491]],[[269,496],[302,533]],[[286,413],[386,384]]]){
 assert(lanePresent(before,a,b),'an adjoining street disappeared')
}
const heap=p.sites.find(v=>v.type==='spoil');
assert(heap&&p.hills.some(q=>Geo.clipSite(heap,q,q)));
assert(!before.hills.some(q=>Geo.clipSite(heap,q,q)),'spoil contours remained');
assert.equal(before.hills.length,p.hills.length-1);
for(const layer of [before.sites,before.high,before.groups]){
 assert(!layer.some(v=>['construction','barge','spoil'].includes(v.type)));
 assert(layer.some(v=>v.type==='mine')&&layer.some(v=>v.type==='cargo'));
}
assert.deepEqual(before.spurs,p.spurs);
assert(Geo.height(p,heap.x,heap.y)-Geo.height(before,heap.x,heap.y)>4);
const mast=p.sites.find(s=>s.type==='radio');
assert.equal(Geo.height(before,mast.x,mast.y),Geo.height(p,mast.x,mast.y));
assert(!before.industrialGates.some(g=>g.site==='construction'));
assert(p.blockade.length>=7&&before.blockade.length===0);
assert.equal(lots.length,10);assert.equal(lots.filter(h=>h.shop).length,1);
assert.equal(lots.filter(h=>h.shed&&h.garden).length,9);
assert(before.industrialGates.length>=14);
const lane=before.raw.at(-1),center=[s.x,s.y];
assert(Math.abs(Geo.dist(lane.a,lane.b)-86)<.01);
assert(Geo.dist(center,Geo.mix(lane.a,lane.b,.5))<.01);
for(const knot of [lane.a,lane.b]){
 assert(before.raw.some(e=>e!==lane&&[e.a,e.b].some(q=>Geo.dist(knot,q)<.05)),'old lane disconnected');
}
for(const r of p.roads.filter(r=>r.serviceSite==='construction'&&r.serviceBranch)){
 for(const [a,b] of Geo.runs(r.pts))assert(!before.raw.some(e=>e.a===a&&e.b===b),'new road through the breach on the old sheet')
}
for(const h of lots){
 const clearance=Geo.distanceTo(h.q,before.raw.map(e=>[e.a,e.b]));
 assert(clearance>Math.hypot(h.w/2,h.h/2)+2,'house footprint on a road');
 if(h.shed)assert(Geo.distanceTo(h.shed,before.raw.map(e=>[e.a,e.b]))>4,'shed on street')
}
for(const sheet of [p,before]){
 const roads=sheet.raw.map(e=>[e.a,e.b]),sites=sheet.sites.filter(v=>v.breaches?.length);
 assert.equal(sites.length,sheet===p?8:7);
 for(const {x,y,angle,breaches,type} of sites)for(const [u,v] of breaches){
  const c=Math.cos(angle),s=Math.sin(angle),gap=[x+c*u-s*v,y+s*u+c*v];
  assert(Geo.distanceTo(gap,roads)<.1,'missing access at '+type)
 }
}
const cmds=new Map();
function canvas(w,h){
 const result=createCanvas(w,h),c=result.getContext('2d'),rect=c.fillRect.bind(c);
 result.style={};
 const stats={ford:0,booths:0,stripes:0,carriages:0,wagons:0,ends:0,wrecks:0};
 c.fillRect=(x,y,w,h)=>{
  if(w===17&&h===6&&c.fillStyle==='#aad4d5')stats.ford++;
  if(w===6.2&&h===4.8)stats.booths++;
  if(w===1.6&&h===1.7)stats.stripes++;
  if(w===12.4&&h===4)stats.carriages++;
  if(w===10.8&&h===4.6)stats.wagons++;
  if(w===.65&&h===3.85)stats.ends++;
  if((w===2.55&&h===7.85)||(w===2.84&&h===7.42)||(w===1.82&&h===5.1))stats.wrecks++;
  return rect(x,y,w,h)
 };
 cmds.set(result,stats);return result
}
let base;
global.document={createElement:()=>base=canvas(1,1)};
const page=canvas(1800,1800);
let paper;
for(const sat of [false,true,false]){
 DronMap.show(page,p,{sat});
 assert.deepEqual(cmds.get(base),sat?
  {ford:1,booths:12,stripes:30,carriages:7,wagons:15,ends:30,wrecks:p.blockade.length}:{ford:0,booths:0,stripes:0,carriages:0,wagons:0,ends:0,wrecks:0});
 if(!sat){
  const pixels=page.getContext('2d').getImageData(0,0,1800,1690).data;
  if(paper)assert(Buffer.from(pixels).equals(Buffer.from(paper)),'printing the same sheet twice should be deterministic');
  else paper=pixels
 }
 assert(snapshot()===live,'archive mutated the town')
}
// Drive the real workshop handler, retaining the exact base for comparison.
const nodes={},make=()=>({children:[],classList:{
 names:new Set(),toggle(k,on){if(on)this.names.add(k);else this.names.delete(k)},contains(k){return this.names.has(k)}
},setAttribute(k,v){this[k]=v},append(...elems){this.children.push(...elems)},add(el){this.children.push(el)},firstChild:{style:{}}});
const $=id=>nodes[id]??=make();
$('schemes').children=Array.from(fs.readFileSync('panel.txt','utf8').matchAll(/<button data-n="\d+"/g),make);
assert.equal($('schemes').children.length,3);
nodes.atlas=Object.assign(canvas(2,2),{setAttribute(k,v){this[k]=v}});
let raw,scheduled,time=0;
const env={$,innerWidth:800,mode:5,create(w,h){const c=canvas(w,h);raw??=c;return c},
 FieldDesk:{mount(){}},choose(){},Option:class{},Geo,VitokStarts,plans,CityTrips,CityBridges,Overlay,Atlas,
 performance:{now:()=>time},requestAnimationFrame:cb=>scheduled=cb,
 document:{createElement:make,createTextNode:t=>t,addEventListener(){}}
};
vm.runInNewContext(fs.readFileSync('Panel.js','utf8')+'\nopenPlans();',env);
$('schemes').children[2].onclick();
for(const id of ['rTools','legend','old'])assert($(id).classList.contains('hide'));
assert.match($('info').innerHTML,/1991/);
assert.doesNotMatch($('info').innerHTML,/блокпост|стройк|террикон|вагон/i);
assert(Buffer.from(raw.getContext('2d').getImageData(0,0,1800,1690).data).equals(Buffer.from(paper)),'workshop and in-game sheets differ');
$('schemes').children[1].onclick();
assert(!$('rTools').classList.contains('hide'));
for(const label of $('layers').children){const input=label.children[0];nodes[input.id]=input}
const zones=$('opt-zones');
zones.checked=true;zones.onchange();
$('trussTrip').onclick();
assert(!zones.checked&&!$('opt-director').checked&&$('opt-paths').checked);
assert.match($('running').textContent,/По мосту/);
time+=7000;scheduled();
assert.match($('running').textContent,/Под мостом/);
$('schemes').children[2].onclick();scheduled();
assert($('rTools').classList.contains('hide'),'a queued animation leaked onto the archive');
assert(snapshot()===live,'switching workshop sheets changed live data');
console.log('1991 in workshop and game match. Ten buildings, intact tracks, no ford, approach streets, spoil or rolling stock. Modern map retains the heap and all 22 wagons.');
