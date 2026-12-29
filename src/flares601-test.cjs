'use strict';
// The same paired countermeasure is visible to an observer, FPV and the
// pickup. Its initial pose must not move with the airframe during the burn.
const fs=require('node:fs'),assert=require('node:assert/strict');
for(const n of ['Source/Rules','DronTraffic','DronPursuit','DronCinema','DronAir','DronResponse','DronBattery','DronShock'])require('./'+n);
eval(fs.readFileSync('DronRender.js','utf8').replace('G.DronRender={create','G.DronRender={view,billboards,create'));
eval(fs.readFileSync('DronFleet.js','utf8')
 .replace('/*FLEETSRC*/',()=>fs.readFileSync('FleetSource.js','utf8'))
 .replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')())
 .replace('/*VITOKBRIDGE*/',()=>fs.readFileSync('FlightBridge.txt','utf8')));
const R=DronRender,fleet=DronFleet.create(require('./geo.json')),world={floor:()=>2,roof:()=>2,hit:()=>false};
const p={size:900},audio={play(){}},origin={x:90,z:390,yaw:1.2};
const decoys=items=>items.filter(p=>p.plume==='decoy');
const heads=items=>decoys(items).filter(q=>q.aspect);
const sample=t=>{
 const out=[];
 R.heatFlares(out,t,s=>({x:10*s,y:60,z:0,yaw:0}));
 return out
};
// The ten ignition times are reconstructible on a seek even while one
// side is burning and the other is still waiting for its launch.
const trail=q=>q.plume==='decoySmoke';
const flight=t=>({x:t*10,y:60,z:0,yaw:0});
function times(start){
 const times=[];
 const out=[];
 R.heatFlares(out,start+.65,s=>{times.push(s);return flight(s)});
 assert.equal(heads(out).length,10);
 assert.equal(times.length,10);
 for(let i=0;i<5;i++){
  const t=times[i*2],lag=times[i*2+1]-t;
  assert(lag>.009&&lag<.034);
  assert(Math.abs(t-start-i*.12)<.02);
  assert.equal(heads(sample(t-.001)).length,2*i);
  assert.equal(heads(sample(t)).length,2*i+1);
  assert.equal(heads(sample(t+lag)).length,2*i+2);
  const a=heads(sample(t))[i*2],b=heads(sample(t+lag))[i*2+1];
  assert(Math.abs(a.x+b.x-10*(2*t+lag))<1e-7);
  assert.equal(a.y,b.y);assert.equal(a.z,b.z)
 }
 return times.map(v=>v-start)
}
for(const start of [3,6,9,30])assert.deepEqual(times(start),times(start));
assert.notDeepEqual(times(3),times(6));
let requests=0;
const cached=s=>{requests++;return flight(s)};
for(const t of [3.96,3.98,3.27,3.96,3.13]){
 const list=[];R.heatFlares(list,t,cached);assert.deepEqual(list,sample(t))
}
assert.equal(requests,10,'draws and seeks should reuse one burst');
for(const t of [0,2.95,5.97,5.999])assert.equal(sample(t).length,0);
for(const hz of [20,30,60,90,120]){
 const seen=[0,0];
 for(let frame=0;frame<6*hz;frame++){
  const t=3+frame/hz,all=sample(t),p=heads(all),idx=Math.floor(frame/(3*hz));
  assert(p.length<=10&&all.length<=70);
  assert(all.every(q=>Number.isFinite(q.x+q.y+q.z+q.alpha+q.scale)));
  seen[idx]=Math.max(seen[idx],p.length);
  if(frame%hz===0)assert.deepEqual(all,sample(t))
 }
 assert.deepEqual(seen,[10,10])
}
const activeBurn=sample(3.82),smoke=activeBurn.filter(trail);
assert(smoke.length>20&&smoke.length<=60);
assert.equal(smoke.filter(q=>q.tip).length,10);
for(const p of heads(activeBurn)){
 assert(smoke.some(q=>Math.hypot(q.x+q.dx-p.x,q.y+q.dy-p.y,q.z+q.dz-p.z)<1e-6));
}
const v=R.view({x:35,y:60,z:43,fov:1.16},1.6);
const gfx=R.billboards(activeBurn,v,false),cpu=R.billboards(activeBurn,v,true);
assert.equal(gfx.filter(q=>q.t===5).length,smoke.length);
assert.equal(gfx.filter(q=>q.t===5&&q.startAlpha===0).length,10);
assert(cpu.some(q=>q.t===1.4));
assert(gfx.length<=70);
assert.deepEqual(sample(3.41),sample(3.41));
const pulse=Array.from({length:42},(_,i)=>heads(sample(3.18+i/60))[0].alpha);
assert(Math.max(...pulse)-Math.min(...pulse)>.19);
assert(heads(sample(4.31))[0].alpha<heads(sample(3.1))[0].alpha);
assert.equal(heads(sample(4.79)).length,2);
assert.equal(heads(sample(4.92)).length,0);
assert(sample(4.92).some(trail),'smoke outlasts the flare');
for(const invalid of ['landing','cut','wreck','falling']){
 const out=[];
 R.heatFlares(out,3.3,s=>({x:0,y:52,z:0,[invalid==='landing'?'landed':invalid]:s>=3.45}),3,invalid==='cut'?3.47:Infinity);
 assert(!out.length,'no partial burst during '+invalid)
}
const plan={kind:8,leg:24,wait:4,pad:[250,300],padY:2,yaw:.21};
function draw(t,extra={}){
 const q=DronTraffic.airPosition({...plan,age:t,...extra});
 const items=[];fleet.draw(items,q,70,t,[]);
 assert.equal(q.age,t);return items
}
for(const t of [3.5,9.5,15.5,36.5])assert.equal(heads(draw(t)).length,10);
for(const t of [21.3,24.3,27.3,30.3,33.3])assert.equal(decoys(draw(t)).length,0);
assert(!decoys(draw(3.4,{falling:true})).length);
const active=(items,expected,cam)=>{
 const pair=heads(items);
 assert.equal(pair.length,expected);
 if(cam)for(const software of [true,false]){
  const list=R.billboards(pair,R.view(cam,1.9),software);
  assert.equal(list.length,expected);
  assert(list.every(q=>q.r>q.h&&q.alpha>0&&q.alpha<=1))
 }
};
for(const vr of [false,true]){
 const source={hour:vr?23:12,vr};
 for(const fail of [false,true]){
  const shot=DronCinema.create(p,world,fleet,audio,source,'avia',{fail},[90,390],vr);
  shot.step(1.02);active(shot.items,8,shot.cam);
  shot.step(.13);active(shot.items,10,shot.cam);
  const old=decoys(shot.items);shot.step(0);assert.deepEqual(decoys(shot.items),old);
  shot.step(2.78);assert(!decoys(shot.items).length)
 }
 const shot=DronCinema.escort(p,world,fleet,audio,source,origin,vr);
 shot.step(.84);active(shot.items,8,shot.cam);
 shot.step(.12);active(shot.items,10,shot.cam);
 shot.step(shot.impact-shot.t-.08);active(shot.items,8,shot.cam);
 shot.step(.06);active(shot.items,10,shot.cam);
 shot.step(.18);active(shot.items,10);
 shot.step(1.4);assert(!decoys(shot.items).length)
}
const cam={...origin,y:3},air=DronAir.create(p,world,fleet,audio),items=[];
air.retaliate('Вертолёт',cam);air.approach(cam,.84);
air.step(.84,[],items,[],cam);active(items,10,cam);
const ride=(_,t)=>({x:0,z:-t*10,y:2,yaw:0});
const shot=DronResponse.departure({cam,car:ride(null,3),t:3,traffic:{ride}},{x:0,z:0},world,fleet,audio,'Вертолёт');
shot.step(.82);active(shot.items,6);shot.step(.28);active(shot.items,10);
shot.step(3);active(shot.items,10);
console.log('Five staggered pairs, smoke ribbons, flicker, replay clock, landing exclusion, jet, escort and helicopter passes OK')
