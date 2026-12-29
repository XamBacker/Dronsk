'use strict';
// Run with node assault55-test.cjs. Use the actual map, road sampler, wrecks
// and combat. Only rendering and audio are absent in the simulation.
const assert=require('node:assert/strict');
const p=require('./world-env.cjs');
for(const f of ['Source/Rules','DronWorld','DronTraffic','RideAvoidance','AssaultAtlas','AssaultRoads'])require('./'+f);
const world=DronWorld.build(p,{box(){},quad(){},tri(){}});
function traffic(){
 const tr=DronTraffic.create(p,world,null,true);
 tr.wrecks=(p.blockade||[]).map(w=>({...w,y:world.floor(w.x,w.z)}));
 return tr
}
// Minimum clearance during a whole simulation step. Project the origin onto
// the relative displacement of the two vehicle centres, then subtract both
// radii. Each circumscribed circle contains the chassis even during a turn.
function examine(r,tr){
 const prev=new Map(),radius=tr.vehicleSize.map(s=>s?Math.hypot(s[0],s[2])/2:NaN);
 const stats={min:Infinity,pickup:Infinity,checks:0,backChecks:0};
 // Independent swept chassis check, including the pickup (outside cars).
 // Verify mid-step as well as both vehicles' rendered end poses.
 function reverseGaps(team,t){
  for(const a of team){
   const pa=prev.get(a);
   if(!(a.backing||a.disengaging||pa?.backing||a.action==='park'||a.action==='back'))continue;
   for(const b of team){
    if(a===b||Math.abs(a.x-b.x)>12||Math.abs(a.z-b.z)>12||Math.abs(a.y-b.y)>2)continue;
    const pb=prev.get(b);
    const [w,,l]=tr.vehicleSize[a.kind],[W,,L]=tr.vehicleSize[b.kind];
    const sample=(a,p,k)=>p!=null?a+(p-a)*k:a;
    for(const k of [0,.5]){
     const yaw=(c,q)=>q?c.yaw+k*Math.atan2(Math.sin(q.yaw-c.yaw),Math.cos(q.yaw-c.yaw)):c.yaw;
     const m=yaw(a,pa),n=yaw(b,pb),C=Math.abs(Math.cos(m-n)),S=Math.abs(Math.sin(m-n));
     const x=sample(b.x,pb?.x,k)-sample(a.x,pa?.x,k),z=sample(b.z,pb?.z,k)-sample(a.z,pa?.z,k);
     const along=h=>2*Math.abs(x*Math.sin(h)-z*Math.cos(h));
     const right=h=>2*Math.abs(x*Math.cos(h)+z*Math.sin(h));
     const gap=Math.max(along(m)-l-L*C-W*S,right(m)-w-W*C-L*S,
                        along(n)-L-l*C-w*S,right(n)-W-w*C-l*S)/2;
     if(gap<-.05)assert.fail(r.bank+' at '+t+' reverse '+a.id+' / '+b.id+' overlap '+(-gap));
     stats.backChecks++
    }
   }
  }
 }
 function frame(t){
  const friends=[r.pickup],opponents=[];
  for(const c of r.cars)if(c.kind!==8)(c.friendly?friends:opponents).push(c);
  assert(friends.length>=1&&r.pickup.role==='player');
  for(const a of friends)for(const b of opponents){
   const pa=prev.get(a),pb=prev.get(b);
   const x=a.x-b.x,z=a.z-b.z;
   const dx=pa&&pb?(pa.x-pb.x)-x:0,dz=pa&&pb?(pa.z-pb.z)-z:0;
   const f=Math.max(0,Math.min(1,-(x*dx+z*dz)/(dx*dx+dz*dz||1)));
   const gap=Math.sqrt((x+f*dx)**2+(z+f*dz)**2)-radius[a.kind]-radius[b.kind];
   if(!(gap>=40-1e-7))assert.fail(
    r.bank+' gates '+r.entries+' at '+t+' s, '+a.role+' #'+a.id+' / '+b.role+' #'+b.id+
    ', swept body clearance '+gap+' m (fraction back '+f+')');
   stats.min=Math.min(stats.min,gap);
   if(a===r.pickup)stats.pickup=Math.min(stats.pickup,gap);
   stats.checks++
  }
  reverseGaps(friends,t);reverseGaps(opponents,t);
  for(const c of [...friends,...opponents])prev.set(c,{x:c.x,z:c.z,yaw:c.yaw,backing:c.backing})
 }
 frame(0);
 return {frame,stats}
}
let starts=0,spawnGap=Infinity;
for(const bank of ['north','south']){
 const gates=AssaultAtlas.forBank(bank)[0].anchors.map(a=>a.origin);
 // Check all consecutive triples, including the eastern access via node 442.
 for(let i=0;i<gates.length-2;i++){
  const tr=traffic();
  let first=true;
  const r=AssaultRoads.create(p,world,null,tr,{bank,rng(){
   if(first){first=false;return (i+.5)/(gates.length-2)}
   return .38
  }});
  assert.deepEqual(r.entries,gates.slice(i,i+3));
  assert.equal(r.cars.filter(c=>!c.friendly).length,20);
  assert.equal(r.cars.filter(c=>c.friendly).length,6);
  spawnGap=Math.min(spawnGap,examine(r,tr).stats.min);
  starts++
 }
 let seed=bank==='north'?1751:3502;
 Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
 const tr=traffic(),shots=[0,0],responses=new Set();
 let reverse=false;
 const r=AssaultRoads.create(p,world,null,tr,{bank,
  onMove(type,c,t,info){
   if(type==='standOff'){
    assert(c.id!==info.opponent&&Number.isInteger(info.opponent));
    responses.add(c)
   }
  },
  onFire(a,b){assert(a.friendly!==b.friendly);shots[+a.friendly]++},
  onKill(c){tr.wrecks.push({x:c.x,y:c.y,z:c.z,yaw:c.yaw,kind:c.kind,edgeId:c.edgeId})}
 });
 const {frame,stats}=examine(r,tr),dt=.08;
 let i=1;
 for(;i<=1200/dt&&!r.done;i++){
  r.step(dt);frame(i*dt);
  assert(!r.failed);
  if(!reverse)for(const c of responses)if(c.friendly&&c.backing&&c.speed>0){reverse=true;break}
 }
 assert(r.done&&r.phase===3);
 console.log(bank,{seconds:Math.round((i-1)*dt),gates:r.entries,checks:stats.checks,reverseChecks:stats.backChecks,min:stats.min.toFixed(3),
  pickup:stats.pickup.toFixed(3),shots,standOff:responses.size,reverse});
 assert(stats.backChecks>0);
 assert(stats.min<65&&Number.isFinite(stats.pickup),'no close encounters sampled');
 assert(shots.every(n=>n>0),'expected fire from both teams');
 assert(responses.size>0&&reverse,'expected standOff and an actual friendly withdrawal')
}
assert.equal(starts,9);
console.log({starts,spawnGap:spawnGap.toFixed(3)})
