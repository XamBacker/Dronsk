'use strict';
// The lanes at the two outer trusses join the highway on level ground.
// Sample both direction changes and both modes of traffic at every junction.
const assert=require('node:assert/strict'),p=require('./world-env.cjs');
for(const f of ['Source/Rules','DronWorld','DronTraffic','RideAvoidance'])require('./'+f);
const foundations=[],build=VitokBuildings.build;
VitokBuildings.build=(city,m,ctx)=>build(city,m,{...ctx,collider(...args){
 const [x,y,z,w,h,d]=args;
 if((Math.abs(w-11.99)<.001&&d===2.45||w===1.63&&d===1.86)&&
    p.trusses.some(t=>Geo.dist([x,z],t.v)<t.spans*15))foundations.push(args);
 ctx.collider(...args)
}});
const world=DronWorld.build(p,{tri(){},box(){},quad(){},original(){}});
VitokBuildings.build=build;
// Check the lowest point of each bearing, not just its centre. At a
// skew crossing a single corner of a wide footing may overhang the cut.
assert.equal(foundations.length,6*p.trusses.reduce((n,t)=>n+t.spans,0));
for(const [x,y,z,w,h,d,a] of foundations){
 const c=Math.cos(a),s=Math.sin(a);
 for(let i=0;i<=48;i++)for(let j=0;j<=12;j++){
  const u=w*(i/48-.5),v=d*(j/12-.5),X=x+c*u-s*v,Z=z+s*u+c*v;
  assert(y-h/2<world.floor(X,Z)-.1,'Suspended bridge bearing at '+[X,Z])
 }
}
const traffic=DronTraffic.create(p,world,null,true);
const place=i=>p.nodesList[i].a;
let count=0,samples=0,turns=0,worst=0;
for(const bridge of p.trusses.filter(t=>t.spans===1)){
 for(const id of bridge.upper){
  const upper=p.edges[id];
  for(const n of [upper.u,upper.v]){
   const junction=p.nodesList[n],q=junction.a;
   const dirt=junction.e.find(e=>e.i>=2);
   if(!dirt)continue;
   count++;
   const asphalt=junction.e.filter(e=>e.i===0);
   assert.equal(asphalt.length,2,'Disconnected ramp');
   for(const e of [dirt,...asphalt]){
    assert(Math.abs(world.road(...q,e.id)-world.floor(...q)-.21)<.001,'Junction above ground');
   }
   const ramp=asphalt.find(e=>e.id===id);
   // The entire mouth fits at street grade. A truck length farther
   // along the asphalt the surface must already be on the incline.
   const rise=d=>{
    const pt=Geo.mix(q,place(ramp.to),d/ramp.w);
    return world.road(...pt,id)-world.floor(...pt)-.21
   };
   assert(rise(dirt.i===2?2.3:1.9)<.09&&rise(9)>.15,'Junction must sit at ramp foot');
   for(const main of asphalt)for(const [a,b] of [[main,dirt],[dirt,main]]){
    const points=[place(a.to),q,place(b.to)],times=[0,a.w/7,(a.w+b.w)/7];
    const route={points,ids:[a.id,b.id],times,seconds:times[2]};
    for(const lane of [0,1,-1]){
     let last;
     for(let k=-75;k<=75;k++){
      const h=traffic.ride(route,times[1]+k/70,lane);
      if(last){
       const grade=Math.abs(h.y-last.y)/.1;
       assert(grade<.18,'Abrupt step near '+dirt.id);
       worst=Math.max(worst,grade)
      }
      last=h;
      // Sweep a 2.02 x 5.32 pickup. The camera sits 1.52 m
      // behind its centre. Check both bumpers near the checkpoint.
      const C=Math.cos(h.yaw),S=Math.sin(h.yaw);
      for(const row of [-1.01,-.65,0,.65,1.01])for(const offset of [-1.14,0,1.52,2.85,4.18]){
       const x=h.x+row*C+offset*S,z=h.z+row*S-offset*C;
       const ground=Math.max(world.road(x,z,id),world.road(x,z,dirt.id));
       for(const y of [.64,1.55,2.52]){
        if(world.hit(x,ground+y,z))assert.fail('Obstacle on '+dirt.id+' at '+[x,z]);
        samples++
       }
      }
     }
     turns++
    }
   }
  }
 }
}
assert.equal(count,3);
console.log({junctions:count,turns,samples,worst});
// The local bridge and the two roads use distinct elevations at the
// crossing. Follow the actual centre lines including their small bends.
let lowerSamples=0,underpasses=0,steepest=0,leastGap=Infinity;
for(const b of p.trusses){
 const recessed=b.spans===1;
 const mid=b.underpass,upper=world.road(...mid,b.upper[0]),low=world.road(...mid,b.lower[0]);
 assert(Math.abs(upper-b.deck)<.01,'Deck height does not match the asphalt');
 assert(upper-low>5.35,'Insufficient structural clearance');
 if(recessed){
  assert(b.deck<7.1,'Outer bridge was not lowered');
  assert.equal(b.lower.length,2)
 }
 for(const id of b.lower){
  const e=p.edges[id],near=Geo.dist(e.a,mid)<Geo.dist(e.b,mid),a=near?e.a:e.b,c=near?e.b:e.a;
  const dx=(c[0]-a[0])/e.w,dz=(c[1]-a[1])/e.w;
  if(recessed){
   assert(Geo.dist(a,mid)<.05);
   assert(world.road(...c,id)-low>1.75,'Cut must rise back to street level')
  }
  const steps=Math.ceil(e.w/.24);
  let prev=world.road(...a,id);
  if(recessed)assert(Math.abs(low-prev)<.01);
  for(let j=0;j<=steps;j++){
   const d=e.w*j/steps,x=a[0]+d*dx,z=a[1]+d*dz,y=world.road(x,z,id);
   const grade=Math.abs(y-prev)*steps/e.w;
   assert(grade<.21,'Abrupt ramp on lower road '+id+' at '+d);
   steepest=Math.max(steepest,grade);prev=y;
   if(d>11)continue;
   // Include the edges of the asphalt and dirt to catch low or skewed
   // footings outside the wheel track as well as overhanging girders.
   const half=[4.5,3.3,2.3,1.9][e.i];
   for(let side=-16;side<=16;side++){
    const v=side*half/16;
    const X=x-dz*v,Z=z+dx*v,base=world.road(X,Z,id);
    assert.equal(world.lakeDepth(X,Z),0);
    for(let k=0;k<=60;k++){
     const h=.35+k*.08;
     if(world.hit(X,base+h,Z)){
      assert(h>4.1,'Low obstruction under '+b.name+' at '+[X,Z,h]);
      leastGap=Math.min(leastGap,h-.08);
      break
     }
     lowerSamples++
    }
   }
  }
 }
 underpasses++
}
assert.equal(underpasses,3);
assert(Number.isFinite(leastGap),'Missing collision deck');
console.log({underpasses,foundations:foundations.length,lowerSamples,steepest,leastGap});
