'use strict';
// Exercise the ordinary bay, turret, damage queue and flare clocks in isolation.
const assert=require('node:assert/strict'),fs=require('node:fs');
const p=require('./world-env.cjs');
for(const f of ['Source/Rules','DronWorld','DronTraffic','RideAvoidance',
                'AssaultAtlas','AssaultLogistics','AssaultFlow'])require('./'+f);
eval(fs.readFileSync('AssaultRoads.js','utf8').replace('return {step,cars,draw,kill,bank,',
 'return {signals,shells,resolve,units,ambush,turret,depart,yieldRoad,tick(h){clock+=h},step,cars,draw,kill,bank,'));
const bare=DronWorld.build(p,{box(){},quad(){},tri(){}});
function setup(kind){
 let wall=false,draws=0,t=0;
 const world={...bare,hit:(x,y,z)=>wall&&x>=380,road:()=>1,floor:()=>1,roof:()=>0,pipeCover:()=>false};
 const tr=DronTraffic.create(p,world,null,true),events=[],shots=[];
 const r=AssaultRoads.create(p,world,null,tr,{bank:'north',rng:()=>{draws++;return .34},
  onMove(type,c,t,info){events.push({type,c,t,x:c?.x,z:c?.z,...info})},
  onKill(){assert.fail('covering fire inflicted damage')},onFire(a,b){shots.push([a,b])}});
 const u=r.units.find(v=>!v.c.friendly&&v.c.kind===kind);
 const target=r.units.find(v=>v.c.friendly&&v.heavy);
 const van=r.units.find(v=>v.c.friendly&&!v.heavy);
 const obstacle=r.units.find(v=>!v.c.friendly&&!v.heavy);
 for(const v of r.units)v.alive=[u,target,van].includes(v);
 Object.assign(u,{line:2,post:{...u.post,a:[300,700],b:[300,688],line:2},scan:0,checkAt:Infinity});
 const at=(v,x,z)=>Object.assign(v.c,{x,y:1,z,yaw:0,pan:0});
 at(u,300,700);at(target,300,498);at(van,405,688);at(obstacle,300,688);
 const rngUses=draws,rounds=new Set();
 const tick=(n,h=.05)=>{
  for(let i=0;i<n;i++){
   const yaw=u.c.yaw;t+=h;r.tick(h);u.c.age=t;r.resolve(h);
   r.ambush(u,h);u.c.pan+=yaw-u.c.yaw;r.turret(u,h);
   for(const q of r.shells)rounds.add(q)
  }
 };
 return {r,u,target,van,obstacle,shots,rounds,at,tick,
  events:key=>events.filter(e=>e.type===key),wall:()=>wall=true,draws:()=>draws-rngUses}
}
for(const kind of [5,7]){
 const q=setup(kind),{u,van,events,rounds,tick}=q;
 q.wall();tick(2400);
 const roll=events('coverOut'),fire=events('coverFire'),signals=events('signal');
 assert(roll.length>=3&&fire.length>=3);
 for(let i=0;i<roll.length;i++){
  const interval=roll[i].t-(roll[i-1]?.t||0);
  assert(interval>=25&&interval<=35,'independent sortie interval '+interval);
  assert(Math.hypot(roll[i].x-300,roll[i].z-700)<.01)
 }
 for(const [i,e] of fire.entries()){
  assert.equal(e.target,van.c.id,'nearest opponent can be a light vehicle');
  assert(e.impact.x>=380&&e.impact.x<381,'tracer did not stop at wall');
  assert.equal(e.x,300);assert(Math.abs(e.z-688)<.01);
  assert(e.t>roll[i].t+1&&e.t<roll[i].t+6);
  if(e.t<118.9){
   assert.equal(signals[i].color,'red');
   assert(Math.abs(signals[i].t-signals[i].delay-e.t-1)<1e-6);
   assert(events('coverReverse')[i].t>=e.t+.3)
  }
 }
 assert.equal(events('signalQueued').length,fire.length);
 assert.equal(rounds.size,fire.length);
 for(const shot of [...rounds].slice(0,-1)){
  assert(shot.visual&&!shot.hit&&!shot.t&&!shot.landed);
  assert.equal(shot.rounds.length,kind===5?4:1)
 }
 assert.equal(q.shots.length,0);assert.equal(events('repeat').length,0);
 assert.equal(q.draws(),0,'cosmetic salvo changed the combat random stream');
 assert(u.alive&&van.alive);
 console.log(kind,fire.map(e=>e.t.toFixed(2)),signals.length,'delayed red signals')
}
{
 const q=setup(7);
 q.u.line=1;q.tick(1000);
 assert(!q.events('coverOut').length,'early line');
 q.u.line=2;q.obstacle.alive=true;q.tick(830);
 assert(!q.events('coverOut').length,'bay occupied by a departing truck');
 q.obstacle.alive=false;q.tick(10);
 assert.equal(q.events('coverOut').length,1);
 q.r.depart(q.u,null);q.tick(1);
 assert(q.u.leave&&q.u.march&&!q.u.covering,'exit order must take priority');
 assert.equal(q.events('coverFire').length,0)
}
{
 const q=setup(5);
 q.target.joined=true;q.at(q.target,300,591);q.tick(96);
 assert(q.shots.length>0&&q.events('rollOut').length>0,'normal ambush disabled on final line');
 q.at(q.target,300,498);q.tick(825);
 assert(q.events('repeat').length===1&&q.events('coverFire').length===1)
}
{
 // A pickup far behind its leader cannot wait for the already absent
 // leader when the two departing vehicles block each other.
 const {r,u}=setup(7),trailer=r.units.find(v=>v.c===r.pickup),head=trailer.squad.head;
 head.alive=trailer.alive=true;trailer.s=55;head.s=165;
 Object.assign(u,{post:{},march:true,leave:false});
 r.yieldRoad(trailer,u,true);
 assert(!trailer.retreat&&!head.retreat,'detached pickup should normally catch up');
 u.leave=true;
 r.yieldRoad(trailer,u,true);
 assert(trailer.retreat&&trailer.retreat.end<trailer.s&&!head.retreat,'only the detached pickup must back out')
}
