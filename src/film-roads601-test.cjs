'use strict';
// Exercise the city builder and the actual camera culling on both render paths.
const assert=require('node:assert/strict'),fs=require('node:fs');
const p=require('./world-env.cjs');
require('./Source/Sky');require('./DronWorld');
eval(fs.readFileSync('DronRender.js','utf8').replace('G.DronRender={create','G.DronRender={geometry,solids,view,create'));
const R=DronRender,ports=p.nodesList.filter(n=>n.e.length===1);
assert.equal(ports.length,13);
const count=p.edges.length;
for(const bake of [false,true]){
 const {world,cells}=R.geometry(p,bake);
 assert.equal(p.edges.length,count);
 const outer=cells.filter(c=>c.filmOnly);
 assert(outer.length>0);
 const vertices=new Set(),key=(x,y,z)=>[x,y,z].map(v=>Math.round(v*1000)).join('/');
 for(const o of outer){
  for(let i=0;i<o.n;i+=5){
   const [x,y,z]=o.pos.subarray(i,i+3);
   assert(Number.isFinite(x+y+z));
   vertices.add(key(x,y,z))
  }
 }
 for(const n of ports){
  const [x,z]=n.a,e=p.edges[n.e[0].id],h=[9,6.6,4.6,3.8][e.i]*.5;
  const [X,Z]=p.nodesList[n.e[0].to].a;
  const dx=(x-X)/e.w,dz=(z-Z)/e.w;
  for(const r of [-h,h]){
   const u=x+.65*dx-r*dz,v=z+.65*dz+r*dx;
   const y=world.road(u,v,e.id)+.006*(3-e.i);
   assert(vertices.has(key(u,y,v)),'gap at '+n.a+' edge '+r)
  }
  const ax=x===0?-1:x===p.size?1:0,az=z===0?-1:z===p.size?1:0;
  const q=[x+dx*6,z+dz*6];
  assert.equal(world.filmRoadNear(q,0)?.id,e.id);
  const far=[x+ax*560,z+az*560];
  assert(!world.roadNear(far,42));
  assert.equal(world.filmRoadNear(far,50)?.id,e.id);
  const cam={x:x-ax*35,z:z-az*35,y:84,yaw:Math.atan2(ax,-az),pitch:-.82,fov:1.04};
  const shots=extra=>R.solids(cells,R.view({...cam,...extra},1.6),[],null,bake).filter(j=>j.o.filmOnly);
  assert(!shots({}).length);
  for(const opt of [{cinema:true},{showRoads:true}]){
   assert(shots(opt).some(({o})=>o.ax<=q[0]&&o.bx>=q[0]&&o.az<=q[1]&&o.bz>=q[1]),'no road in camera at '+n.a)
  }
 }
 console.log(bake?'WebGL':'software',ports.length,'road joins, camera visibility and off-map verges OK')
}
