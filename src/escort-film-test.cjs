'use strict';
// Exercise the independent escort film at all ten launch yards.
const fs=require('node:fs'),assert=require('node:assert/strict');
const p=require('./world-env.cjs');
for(const n of ['DronRender','DronWorld','DronPursuit','DronCinema'])require('./'+n);
eval(fs.readFileSync('DronFleet.js','utf8').replace('/*FLEETSRC*/',()=>fs.readFileSync('FleetSource.js','utf8')).replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')()).replace('/*VITOKBRIDGE*/',()=>fs.readFileSync('FlightBridge.txt','utf8')));
const fleet=DronFleet.create(require('./geo.json')),world=DronWorld.build(p,{box(){},quad(){},tri(){}});
// Source and target bursts occupy disjoint windows. Each burst contains
// five pairs, with one glow and at most six ribbon segments per flare.
const maxDecoys=5*2*(1+6);
let frames=0,films=0,peak=0,decoyPeak=0,totalPeak=0,worst=0;
for(const origin of p.starts){
 let landing;
 for(const vr of [true,false])for(const hz of [30,72]){
  const night=hz===30,dt=1/hz,events=[];
  const shot=DronCinema.escort(p,world,fleet,{play:k=>events.push(k)},
    {vr,hour:night?23:11},origin,night);
  const a=shot.cam;
  assert.equal(shot.escort,true);
  assert.equal(a.vr,vr);assert.equal(a.optic,night?2:0);
  assert.equal(shot.result.hit,null);assert.equal(shot.result.fail,false);
  assert(shot.landing>shot.impact+2&&shot.landing<shot.resultAt&&shot.resultAt<shot.duration);
  if(landing)assert.equal(shot.landing,landing);landing=shot.landing;
  let previous,seen=false,thermal=false,smoke=false,rotated=false,hit=false;
  const location=q=>{
   const loc=DronRender.project(a,vr?.87:1.9,q.x,q.y,q.z);
   assert(loc&&loc.d>0&&loc.d<440);
   const v=Math.max(Math.abs(loc.u-.5),Math.abs(loc.v-.5));
   worst=Math.max(worst,v);
   assert(v<.34,'off screen '+JSON.stringify([q.tag,shot.t,loc,vr,origin.x]))
  };
  while(shot.t<shot.duration){
   const oldYaw=a.yaw,oldPitch=a.pitch;
   shot.step(dt);frames++;
   assert(Math.abs(a.yaw-oldYaw)<dt*1.1&&Math.abs(a.pitch-oldPitch)<dt*1.1);
   const list=shot.items;
   const body=shot.heli||list.find(q=>q.main);
   if(shot.t>=shot.impact-.15)
    assert(!DronPursuit.obscured(a,{x:body.x,y:body.y+2,z:body.z},world),'hidden by scenery '+[origin.x,shot.t]);
   let decoys=0;
   for(const q of list){
    assert(Number.isFinite(q.x+q.y+q.z));
    if(q.plume==='decoy'||q.plume==='decoySmoke')decoys++
   }
   peak=Math.max(peak,list.length-decoys);
   decoyPeak=Math.max(decoyPeak,decoys);
   totalPeak=Math.max(totalPeak,list.length);
   if(shot.t<shot.panStart)location(shot.plane);
   if(shot.t<shot.impact){
    const rotor=list.find(q=>q.mesh===fleet.rotor);
    assert(rotor&&shot.plane&&shot.heli&&list.some(q=>q.mesh===fleet.heli));
    if(previous!=null&&rotor.yaw!==previous)rotated=true;
    previous=rotor.yaw;
    if(shot.t>shot.impact-.15)location(shot.heli);
    const flash=list.find(q=>q.mesh===fleet.interceptor);
    if(shot.stage==='pan')assert(flash,'interceptor missing during handover');
    if(flash){location(flash);seen=true}
   }else{
    assert(!shot.heli&&!list.some(q=>q.mesh===fleet.rotor));
    const q=list.find(v=>v.main);
    assert.equal(q.mesh,fleet.remnant({kind:8}));location(q);
    assert(list.some(v=>v.mesh===fleet.remnant({airPart:2})));
    if(shot.lights.length&&list.some(v=>v.plume==='fire'))thermal=true;
    if(list.some(v=>v.plume==='smoke'))smoke=true;
    if(shot.t>=shot.landing&&shot.lights.length)hit=true
   }
  }
  assert(seen&&thermal&&smoke&&rotated&&hit);
  assert.deepEqual(events,['rocket','heli','blast','blast']);
  films++
 }
}
assert(peak<100);
assert(decoyPeak>=50&&decoyPeak<=maxDecoys,'smoke and heads share a single burst budget');
console.log({films,frames,peak,decoyPeak,totalPeak,worst})
