'use strict';
// Exercise the real handlers without changing the public game's API.
const assert=require('node:assert/strict'),fs=require('node:fs');
const p=require('./world-env.cjs');
for(const f of ['Source/Rules','DronWorld','DronTraffic','RideAvoidance',
                'AssaultAtlas','AssaultLogistics','AssaultFlow'])require('./'+f);
eval(fs.readFileSync('AssaultRoads.js','utf8').replace('return {step,cars,draw,kill,bank,',
 'return {signals,shells,resolve,units,acquire,shoot,turret,drive,tick(dt){clock+=dt},step,cars,draw,kill,bank,'));
const bare=DronWorld.build(p,{box(){},quad(){},tri(){}});
const world={...bare,hit:()=>false,road:()=>1,floor:()=>1,roof:()=>0,pipeCover:()=>false};
function setup(){
 const traffic=DronTraffic.create(p,world,null,true),events=[],shots=[];
 const r=AssaultRoads.create(p,world,null,traffic,{bank:'north',rng:()=>.34,
  onMove(type,c,t,info){events.push({type,c,t,...info})},
  onFire(a,b){shots.push([a,b])}});
 return {r,events,shots,traffic}
}
for(const friendly of [false,true])for(const kind of [5,7]){
 const {r,events,shots}=setup();
 const u=r.units.find(v=>v.c.friendly===friendly&&v.c.kind===kind);
 const target=r.units.find(v=>v.c.friendly!==friendly&&v.heavy);
 const a=u.c,b=target.c;
 Object.assign(a,{x:300,y:2,z:310,yaw:0,pan:0});
 Object.assign(b,{x:300,y:2,z:220});
 r.acquire(u,target);
 u.target=target;
 r.tick(.5);
 r.shoot(u,target);
 const first=r.shells[0];
 assert.equal(r.signals.length,1);
 b.x=350;b.z=310;
 a.backing=true;
 let burst=null;
 for(let i=0;i<320;i++){
  const dt=.05;
  r.tick(dt);r.resolve(dt);r.turret(u,dt);
  if(i<=20){
   const items=[];r.draw(items,[],null,null);
   assert.equal(items.some(q=>q.plume==='signalWhite'||q.plume==='signalRed'),i>=19)
  }
  if(i===40)assert(Math.abs(a.yaw+a.pan-Math.PI/2)<.05,'track while reversing');
  if(!burst)burst=r.shells.find(s=>s.visual)
 }
 assert.equal(first.rounds.length,kind===5?4:1);
 assert(burst&&!burst.hit&&!burst.t&&!burst.landed);
 assert.equal(burst.rounds.length,kind===5?4:1);
 const repeats=events.filter(e=>e.type==='repeat');
 assert.equal(repeats.length,1);
 const {t,point,impact}=repeats[0];
 assert(t-point.at>=10&&t-point.at<=15);
 assert.equal(impact.x,300);assert.equal(impact.z,220);
 assert.equal(events.filter(e=>e.type==='signal').length,1);
 assert.equal(shots.length,1);
 assert(target.alive);
 assert(Math.abs(a.yaw+a.pan-Math.PI/2)<.05,'resume tracking')
}
for(const role of ['logistics','player']){
 const {r,events,traffic}=setup();
 const u=r.units.find(v=>v.c.friendly&&v.c.role===role),c=u.c;
 const enemy=r.units.find(v=>!v.c.friendly&&v.heavy);
 const heavy=r.units.find(v=>v.c.friendly&&v.heavy);
 const van=r.units.find(v=>v.c.friendly&&!v.heavy&&v!==u);
 for(const v of r.units)v.alive=[u,enemy,heavy,van].includes(v);
 const straight={points:[[360,900],[360,720]],times:[0,180],ids:[72],seq:[73,72],total:180,seconds:180,roadEnd:1};
 const distance=role==='player'?90:45;
 u.s=distance;Object.assign(c,traffic.ride(straight,distance,1,c.kind),
  {entry:73,route:straight,s:distance,y:world.floor(360,810),phase:distance});
 const start=c.z;
 Object.assign(enemy.c,{x:c.x,y:c.y,z:c.z-66});
 enemy.mode='fire';
 const move=(v,d,x=0)=>Object.assign(v.c,{x:c.x+x,z:c.z-d,y:c.y,yaw:0,speed:5,backing:false});
 move(heavy,25);move(van,-50);
 const step=()=>{r.tick(.05);r.drive(u,.05)};
 for(let i=0;i<140;i++)step();
 assert.equal(c.action,'verge');
 assert(u.s>=33-1e-6,'leave the entry slots free');
 assert(c.z>start+10&&u.offset>2&&c.speed===0);
 const at=c.s;
 enemy.alive=false;r.tick(90);
 move(heavy,7);move(van,7);step();
 assert.equal(c.action,'verge','no release by wait, kill, van or armor already ahead');
 move(heavy,-3);step();
 move(heavy,7,10);step();
 assert.equal(c.action,'verge','parallel road');
 move(heavy,7);heavy.c.backing=true;step();
 assert.equal(c.action,'verge','reversing armor');
 assert.equal(c.s,at);
 move(heavy,-3);step();move(heavy,7);step();
 assert(!u.pull&&c.action===u.mode);
 assert.equal(events.at(-1).type,'resume');
 assert.equal(events.at(-1).by,heavy.c.id)
}
console.log('Tracking and harmless delayed salvos for both teams. Shoulder hold and friendly pass checks OK.');
