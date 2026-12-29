'use strict';
const assert=require('node:assert/strict');
require('./DronBattery.js');
const {times,indices,create}=DronBattery;
const world={floor:(x,z)=>2.8+.022*x-.033*z};
const scene=create({x:280,z:-70},Math.PI-.46,world);
const frame=(t,lost=false)=>{
 const items=[],lights=[];scene.draw(t,lost,items,lights);
 return {items,lights}
};
assert.equal(scene.guns.length,3);
assert.equal(times.length,5);assert.equal(indices.length,times.length);
assert.deepEqual(new Set(indices),new Set([0,1,2]));
for(const g of scene.guns)assert(g.z<0&&g.y===world.floor(g.x,g.z));
for(let i=0;i<times.length;i++){
 const when=times[i],gun=scene.guns[indices[i]];
 const {items,lights}=frame(when+.02);
 assert.equal(lights.length,1);
 const lamp=lights[0];
 assert(lamp.power>0);
 assert(Math.hypot(lamp.x-gun.tip.x,lamp.z-gun.tip.z)<1.15);
 assert(items.some(o=>o.plume==='glow'));
 assert.deepEqual(frame(when+.02,true),frame(when+.02,false));
}
assert.deepEqual(frame(2.8,true),frame(2.8,false));
const lost=frame(4.1,true).items;
assert(lost.some(v=>v.plume==='smoke'));
assert.equal(lost.filter(v=>v.soot<0).length,6);
assert(!frame(4.1,false).items.some(v=>v.soot<0));
const initial=new Set([...frame(0).items,...lost].map(v=>v.mesh).filter(Boolean));
assert.equal(initial.size,9);
const leaves=frame(0).items.find(o=>o.stride===7).mesh;
for(let i=6;i<leaves.length;i+=7)assert([60,90].includes(leaves[i]));
for(const mesh of initial){
 assert(mesh instanceof Float32Array&&mesh.length%(mesh===leaves?21:18)===0&&mesh.every(Number.isFinite));
}
let frames=0,peak=0;
const nets=frame(0).items.filter(o=>o.mesh===frame(0).items.at(-1).mesh);
assert.equal(nets.length,3);
assert(!lost.some(o=>o.mesh===nets[0].mesh));
assert(frame(0).items[0].mesh.length>18*1500);
for(const fps of [20,30,60,90,120])for(const fail of [true,false]){
 let flashes=0,burning=false;
 for(let i=0;i<=fps*6;i++){
  const {items,lights}=frame(i/fps,fail);
  if(lights.length&&!burning)flashes++;
  burning=!!lights.length;
  for(const a of items){
   assert([a.x,a.y,a.z].every(Number.isFinite));
   if(a.mesh)assert(initial.has(a.mesh),'Meshes must not be rebuilt during a film.');
   else assert(a.scale>0&&a.alpha>=0&&a.alpha<=1);
  }
  frames++;peak=Math.max(peak,items.length)
 }
 assert.equal(flashes,fail?5:10)
}
console.log('Observer battery OK:',frames,'frames,',peak,'items at peak,',initial.size,'unique meshes');
