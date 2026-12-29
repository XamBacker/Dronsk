'use strict';
const p=require('./world-env.cjs'),assert=require('node:assert/strict');
require('./DronWorld');
const w=DronWorld.build(p,{tri(){},quad(){},box(){},original(){}});
const courts=p.sites.filter(q=>q.type==='court');
assert.equal(courts.length,4);
const blocked=[];
let paths=0,drives=0,probes=0,max=-Infinity,min=Infinity;
for(const s of courts){
 const c=Math.cos(s.angle),d=Math.sin(s.angle);
 const loc=(u,v)=>[s.x+c*u-d*v,s.y+d*u+c*v];
 const wings=CityCourts.wings(s);
 const clear=(kind,u,v,h)=>{
  const [x,z]=loc(u,v);probes++;
  if(w.hit(x,w.floor(x,z)+h,z))blocked.push({name:s.name,kind,u,v,h,x,z});
 };
 const solid=(u,v,h=3.1)=>{
  const [x,z]=loc(u,v);
  assert(w.hit(x,w.floor(x,z)+h,z),s.name+' missing wall '+[u,v]);
 };
 for(const row of wings){
  assert(row.open);
  if(!row.side){
   for(const k of [-1,1]){
    const side=wings.find(r=>r.side&&r.sign===k),end=Math.abs(side.x)-side.depth/2;
    const gap=end-row.half;
    assert(Math.abs(row.gap-gap)<1e-5);
    min=Math.min(min,gap);max=Math.max(max,gap);
    assert(row.pitch>=3&&row.pitch<=3.45);assert(gap-row.pitch>=3.3&&gap-row.pitch<4.3);
    const mid=k*(end+row.half)/2;
    solid(k*(row.half-.52),row.z);solid(k*(end+.52),row.sign*Math.min(Math.abs(row.z),side.half-.52));
    // Verify the actual clearance, including roof lips, rubble and utilities.
    for(let i=-26;i<=26;i++)for(let j=-4;j<=4;j++)
     for(let h of [.4,1.8,3.8,5.5,8,11,13.07])clear('gap',mid+j*.25,row.z+i*.25,h);
    paths++;
   }
  }
  for(let i=-27;i<=27;i++)for(let j=-4;j<=4;j++)for(let h of [.45,1.8,3.8]){
   const [u,v]=row.side?[row.x+.25*i,.45*j]:[.45*j,row.z+.25*i];
   clear('portal',u,v,h)
  }
  drives++
 }
 const group=p.high.find(a=>a.name===s.name);
 for(const q of group.targets){
  assert(Math.abs(w.roof(...q)-w.floor(...q))<.1,s.name+' obstructed pad '+q);
 }
}
console.log({paths,drives,probes,blocked:blocked.length,min,max});
if(blocked.length){
 for(const s of courts)for(const kind of ['gap','portal']){
  const list=blocked.filter(v=>v.name===s.name&&v.kind===kind);
  for(const key of ['u','v','h'])if(list.length)console.log(s.name,kind,key,list.length,Math.min(...list.map(v=>v[key])),Math.max(...list.map(v=>v[key])));
 }
}
assert.equal(paths,16);assert.equal(drives,16);assert.equal(blocked.length,0);
