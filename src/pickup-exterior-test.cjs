'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
eval(fs.readFileSync('DronFleet.js','utf8')
 .replace('/*FLEETSRC*/',()=>fs.readFileSync('FleetSource.js','utf8'))
 .replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')())
 .replace('/*VITOKBRIDGE*/',()=>fs.readFileSync('FlightBridge.txt','utf8')));
require('./PickupExterior');
const fleet=DronFleet.create(require('./geo.json'));
const before=fleet.vehicle({kind:0,friendly:true},1).slice();
const exterior=PickupExterior.create(fleet);
assert.equal(PickupExterior.create(fleet),exterior);
function sample(travel,pose={}){
 const items=[];exterior.append(items,{x:0,y:0,z:0,travel,...pose});
 assert.equal(items.length,7);
 return items
}
const at=sample(0),roll=sample(.442*Math.PI*.5),pause=sample(.442*Math.PI*.5);
assert.deepEqual(before,fleet.vehicle({kind:0,friendly:true},1));
assert.deepEqual(roll,pause);
const near=(x,y)=>assert(Math.abs(x-y)<1e-5,[x,y]);
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const hill=sample(5.43,{x:3.47,y:1.55,z:9.11,yaw:1.7,pitch:-.117,roll:.044});
let triangles=0,clearance=Infinity,low=Infinity,high=-Infinity;
for(const [id,m] of at.entries()){
 assert(m.mesh instanceof Float32Array);
 assert.equal(m.mesh.length%18,0);triangles+=m.mesh.length/18;
 assert.equal(m.mesh,roll[id].mesh);
 assert.equal(m.mesh,hill[id].mesh);
 assert(m.mesh.every(Number.isFinite));
 const M=hill[id].matrix;
 for(let i=0;i<3;i++)for(let j=0;j<3;j++)
  near(dot(M.slice(i*3,i*3+3),M.slice(j*3,j*3+3)),i===j?1:0);
 near(dist(m,at[1]),dist(hill[id],hill[1]));
 if(!id)continue; // Contact decal lies on the ground.
 for(let i=0;i<m.mesh.length;i+=6){
  const u=m.mesh[i],v=m.mesh[i+1]+m.y,w=m.mesh[i+2]+m.z;
  if(Math.abs(u)<.36)clearance=Math.min(clearance,v);
  assert(v>0);assert(Math.abs(u)<1.02);
  high=Math.max(high,w);low=Math.min(low,w)
 }
}
for(const i of [2,3,4,5]){
 const wheel=at[i],M=roll[i].matrix;
 near(wheel.z,i<4?1.67:-1.628);near(wheel.y,.445);
 // At a quarter turn the tread at the bottom moves towards positive
 // local Z relative to the nose, cancelling the forward motion.
 near(M[5],-1);
 const side=Math.sign(wheel.mesh[0]);let lugs=0,maxRadius=0;
 for(let j=0;j<wheel.mesh.length;j+=6){
  const v=wheel.mesh;assert.equal(Math.sign(v[j]),side);
  const r=Math.hypot(v[j+1],v[j+2]);maxRadius=Math.max(maxRadius,r);
  if(r>.432)lugs++
 }
 near(maxRadius,.442);assert(lugs>400)
}
assert(clearance>=.275&&clearance<=.32);
assert(low<=-2.65&&high>=2.65);
assert(triangles<13000);
console.log({triangles,draws:at.length,clearance,length:high-low})
// The two approach strips of every staffed checkpoint. Test actual rendered
// triangles, including the raised stripe in the centre of the asphalt.
const p=require('./world-env.cjs');require('./DronWorld');
const asphalt=[];
const world=DronWorld.build(p,{
 tri(){},box(){},original(){},quad(a,b,c,d){
  if(this.material!==233||!p.gates.slice(0,6).some(([x,z])=>Math.hypot(x-a[0],z-a[2])<40))return;
  asphalt.push([a,b,c],[a,c,d])
 }
});
let checks=0,edges=0,minGap=Infinity,maxGap=0;
for(let i=0;i<6;i++)for(const e of p.edges.filter(e=>e.u===p.gids[i]||e.v===p.gids[i])){
 const gate=p.gates[i],b=e.u===p.gids[i]?e.b:e.a;
 const dx=(b[0]-gate[0])/e.w,dz=(b[1]-gate[1])/e.w;
 edges++;
 for(let s=0;s<=13;s+=.125){
  const x=gate[0]+s*dx,z=gate[1]+s*dz;
  const cam=PickupExterior.surface(p,world,e.id,x,z)+.135;
  let pavement=-Infinity;
  for(const [a,b,c] of asphalt){
   const u=b[0]-a[0],v=b[2]-a[2],m=c[0]-a[0],n=c[2]-a[2],det=u*n-v*m;
   if(Math.abs(det)<1e-8)continue;
   const f=((x-a[0])*n-(z-a[2])*m)/det,t=((z-a[2])*u-(x-a[0])*v)/det;
   if(f<-.00001||t<-.00001||f+t>1.00001)continue;
   pavement=Math.max(pavement,a[1]+(b[1]-a[1])*f+(c[1]-a[1])*t)
  }
  const gap=cam-pavement;
  assert(gap>.06&&gap<.15,'Checkpoint '+i+' clearance '+gap);
  minGap=Math.min(minGap,gap);maxGap=Math.max(maxGap,gap);checks++
 }
}
assert.equal(edges,12);
console.log({edges,checks,minGap,maxGap});
