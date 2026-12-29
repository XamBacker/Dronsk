'use strict';
// Run separately. Keep the pre-installation collision volume for each probe.
const assert=require('node:assert/strict'),p=require('./world-env.cjs');
require('./DronWorld');
const impl=VitokGrid.build;
let net,sceneHit,ctx;
VitokGrid.build=(city,m,c)=>{
 const current=impl(city,m,{...c,collider(){},inspect:r=>{net=r.world;ctx=r.ctx;sceneHit=c.hit}});
 return current
};
const world=DronWorld.build(p,{tri(){},quad(){},box(){},original(){}});
const {pipes,easements,landings,portals}=net;
let visible=0,probes=0,maxPitch=0,highest=0;
const issues=new Map(),lengths={gas:[],heat:[]};let posts=0;
for(const q of pipes){
 for(const s of q.sections){
  if(s.type==='bridge')continue;
  const pts=s.points;
  const length=pts.slice(1).reduce((d,v,i)=>d+Math.hypot(v.x-pts[i].x,v.z-pts[i].z),0);
  assert(length>(q.kind==='gas'?390:95),'isolated surface stub');
  if(q.kind==='gas'||q.off<0)lengths[q.kind].push(+length.toFixed(2));
  if(q.kind==='gas'){
   assert(s.supports.length>40);
   for(const post of s.supports){
    assert(!world.roadNear([post.x,post.z],.75));
    assert(post.y-world.floor(post.x,post.z)>2.58);
    posts++
   }
  }
  const through=q.kind==='heat'&&q.branch===1;
  if(through)assert.deepEqual(pts[0],q.pieces.at(-1).at(-1),'gap on the bridge approach');
  for(const a of through?[pts.at(-1)]:[pts[0],pts.at(-1)])assert(a.y<world.floor(a.x,a.z)-q.radius);
  for(let i=1;i<pts.length;i++){
   const a=pts[i-1],b=pts[i];
   const dist=Math.hypot(a.x-b.x,a.z-b.z);
   if(dist>1e-4)maxPitch=Math.max(maxPitch,Math.abs(a.y-b.y)/dist);
   visible+=dist;
   const n=Math.ceil(Math.hypot(a.y-b.y,dist)/.098);
   for(let j=0;j<=n;j++){
    const t=j/n,x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t,z=a.z+(b.z-a.z)*t;
    highest=Math.max(highest,y-world.floor(x,z));
    if(q.kind==='gas'&&y<world.floor(x,z)+5.25)assert(!world.roadNear([x,z],.41),'road under low gas line');
    for(let k=0;k<8;k++){
     const X=x+Math.sin(k*Math.PI/4)*q.radius,Y=y,Z=z+Math.cos(k*Math.PI/4)*q.radius;
     if(Y<world.floor(X,Z)+.08)continue;
     probes++;
     if(sceneHit(X,Y,Z)){
      const key=[q.kind,q.branch,s.type,Math.round(X/2)*2,Math.round(Z/2)*2].join('/');
      issues.set(key,[X,Y,Z].map(a=>a.toFixed(2)))
     }
    }
   }
  }
 }
}
for(const s of easements){
 assert(s.steps[0]>0);for(let i=1;i<s.steps.length;i++)assert(s.steps[i]-s.steps[i-1]<=8.61)
}
console.log({visible,probes,maxPitch,highest,doors:portals.length,spans:easements.length,landings:landings.length,loops:easements.filter(v=>v.loop).length,issues:issues.size,first:[...issues].slice(0,11)});
assert.equal(issues.size,0);
assert(maxPitch<=.0481&&highest<8);
const gas=portals.filter(q=>q.kind==='gas'),heat=portals.filter(q=>q.kind==='heat');
assert(gas.length>=24&&gas.some(q=>q.privateGate));
assert(heat.length>=14&&heat.filter(q=>q.industrial).length===2);
for(const t of portals){
 assert(t.right-t.left>5.5);
 for(const q of [t.start,t.end])assert(t.high-world.floor(...q)>(t.privateGate?4.4:5.72))
}
assert(lengths.gas.length===3&&posts>150&&Math.max(...lengths.heat)>250);
assert(visible>3100&&easements.length>=16);
assert.equal(landings.length,2*(lengths.gas.length+lengths.heat.length));
console.log({lengths,posts,gasPortals:gas.length,heatPortals:heat.length});
