'use strict';
// Visual and collision regression checks for the Dronsk rail corridor and road entries.
const assert=require('node:assert/strict'),p=require('./world-env.cjs');
require('./DronWorld');
let tint={},lamps=[],shelters=[],signs=[],trains=[],fences=0;
function add(c){tint[c]=(tint[c]||0)+1}
const m={
 tri(a,b,c,k){if(k==='#302a29')lamps.push(a);if(k==='#a93428')signs.push(a);add(k)},
 quad(a,b,c,d,k){if(k==='#a34f42')shelters.push(a);if(k==='#978e7a')trains.push(a);add(k)},
 box(x,y,z,w,h,d,c,angle){if(c==='#928c7e'&&Math.abs(w-.135)<1e-6)fences++;add(c)}
};
const w=DronWorld.build(p,m),to2=a=>[a[0],a[2]],counts=new Map();
const near=(a,b,d)=>Geo.dist(a,b)<d;
let points=0;
for(const e of p.edges){
 const n=Math.ceil(e.w/.75);
 for(let i=0;i<=n;i++){
  const q=Geo.mix(e.a,e.b,i/n);
  const local=(Geo.raildist(p,q)<12||p.gates.slice(0,6).some(t=>near(q,t,20))||near(q,[371.59,828.63],17)||near(q,[517.75,793.93],78));
  if(!local)continue;
  for(let d of [-2,-1,0,1,2]){
   let x=q[0]-d*(e.b[1]-e.a[1])/e.w,z=q[1]+d*(e.b[0]-e.a[0])/e.w;
   const y=w.road(x,z,e.id);
   for(const h of [.65,1.9,3.8]){
    points++;
    if(w.hit(x,y+h,z)&&!counts.has(e.id))counts.set(e.id,{x,z,h})
   }
  }
 }
}
assert.deepEqual([...counts],[]);
for(const t of p.gates.slice(0,6)){
 assert(signs.some(a=>near(to2(a),t,16)),'Missing STOP at '+t);
 assert(shelters.some(a=>near(to2(a),t,16)),'Missing concrete entry post at '+t)
}
for(const t of p.gates.slice(6))assert(!signs.some(a=>near(to2(a),t,18)));
for(const id of p.cross){
 const q=p.rails[id];
 assert(w.roof(...q)-w.floor(...q)>5.75,'Low tunnel '+id)
}
assert(fences===6&&lamps.length===32,'Crossbuck poles '+fences+', dark light faces '+lamps.length);
assert(trains.some(a=>near(to2(a),p.span,31)),'Tanker missing on bridge');
assert(trains.some(a=>near(to2(a),[517.75,793.93],70)),'Tanker missing in freight yard');
assert(tint['#262421']>0,'Missing roadside craters');
console.log({points,crossingSignals:fences,darkLights:lamps.length/8,stopSigns:signs.length/6,chevrons:shelters.length,craters:tint['#262421']/14})
