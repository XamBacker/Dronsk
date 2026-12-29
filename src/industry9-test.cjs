'use strict';
const p=require('./world-env.cjs'), assert=require('node:assert/strict');
require('./DronWorld');
const slabs=[],towerKeys=p.sites.filter(s=>s.type==='tower');
let faces=0,detail=0;
const mesh={near:false,material:0,
 tri(){faces++;if(this.near)detail++},
 quad(a,b,c,d){faces+=2;if(this.near)detail+=2;if([136,158].includes(this.material)&&a[3]===0&&b[3]===0&&c[3]>2.4)slabs.push([Math.hypot(a[0]-b[0],a[2]-b[2]),c[3]])},
 box(){faces+=12;if(this.near)detail+=12}
};
const w=DronWorld.build(p,mesh);
assert(slabs.length>400);let sections=slabs.filter(([l,h])=>l>3.64&&l<4.64&&h>2.43&&h<2.55);
assert(sections.length>425);assert.equal(sections.length%2,0);
for(const s of towerKeys){
 const {x,y:z}=s,h=w.floor(x,z);
 assert(Math.abs(w.roof(x,z)-h-22.72)<.05);
 for(let a=0;a<6.26;a+=.33){
  const at=(d,k)=>w.hit(x+d*Math.cos(a),h+k,z+d*Math.sin(a));
  assert(at(1.09,12));assert(!at(1.61,12));
  assert(at(2.04,18));assert(!at(2.69,18))
 }
}
let samples=0;const collisions=[];
for(const g of p.industrialGates){
 const C=Math.cos(g.angle),S=Math.sin(g.angle);
 for(let u=-4;u<=4;u+=.25)for(let v=-2;v<=2;v+=.5){
  const x=g.q[0]+u*C-v*S,z=g.q[1]+u*S+v*C;
  let d=99,id;
  for(const e of p.edges){let q=Geo.dist([x,z],Geo.project([x,z],e.a,e.b));if(q<d){d=q;id=e.id}}
  for(const h of [.46,1.8,3.8,4.6]){
   if(w.hit(x,w.road(x,z,id)+h,z))collisions.push([g.site,g.kind,g.sign,u,v,h]);
   samples++
  }
 }
}
console.log({towerCount:towerKeys.length,sections:sections.length/2,targets:p.high.filter(t=>t.targets?.some(([x,z])=>w.roof(x,z)-w.floor(x,z)>.5)).map(q=>q.name),gates:p.industrialGates.length,samples,collisions:collisions.length,examples:collisions.slice(0,6),faces,detail});
assert.equal(collisions.length,0);
