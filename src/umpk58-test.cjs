'use strict';
// Exercise the simulation and count actual Web Audio starts. The flight
// mixer can open a source even when play() hasn't been called twice.
const assert=require('node:assert/strict'),fs=require('node:fs');
const tap=require('./audio-test.cjs').install(),events=[],starts=[],rate=24000;
const Base=global.AudioContext;
global.AudioContext=class extends Base{
 createBufferSource(){
  const source=super.createBufferSource(),start=source.start.bind(source);
  source.start=(at,offset)=>{
   if(!source.loop)starts.push([source.buffer.data.length/rate,offset]);
   return start(at,offset)
  };
  return source
 }
};
require('./DronAudio');require('./DronAir');require('./DronResponse');require('./DronShock');
require('./AssaultRoads');
eval(fs.readFileSync('DronFleet.js','utf8')
 .replace('/*FLEETSRC*/',()=>fs.readFileSync('FleetSource.js','utf8'))
 .replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')())
 .replace('/*VITOKBRIDGE*/',()=>fs.readFileSync('FlightBridge.txt','utf8')));
const mix=DronAudio.create(),audio={play(tag,q,cam){events.push({tag,q});mix.play(tag,q,cam)}};
const w={floor:()=>0,roof:()=>0,lakeDepth:()=>0,obstacleHeight:()=>100};
const home={x:180,y:12,z:181,yaw:0},p={size:390,edges:[]};
const base={cars:[],pickup:home,bank:'north'};
DronFleet.flightBridge(w,audio,{});
const shock=DronFleet.aftershock,random=Math.random;
const count=seconds=>starts.filter(([length])=>length===seconds).length;
function begin(){
 mix.stop();if(tap.instances.length)tap.step(2400);
 assert.equal(tap.sources.size,0);
 starts.length=events.length=0;tap.reset();mix.start()
}
function run(r,dt){
 for(let i=0;i<2;i++)mix.update(r.mode,65,0,0,null,r);
 tap.step(Math.round(dt*rate))
}
function smoke(expected){
 assert.equal(events.filter(e=>e.tag==='smokePop').length,expected);
 assert.equal(new Set(events.map(e=>e.q)).size,expected);
 assert.equal(count(.185),expected);
 assert.equal(count(2.2)+count(4.4),0);
 assert(tap.info().peak>.01&&tap.info().peak<.475);
 assert(tap.info().maxVoices<=6)
}
try{
 // Smoke over the city and a moving pickup (both single and paired).
 for(const hz of [20,60]){
  const dt=1/hz;
  begin();Math.random=()=>.68;
  const r={cam:home,t:0,mode:'ride'};
  const air=AssaultAir.create(p,w,{},audio,{},base,r);
  for(let i=0;i<hz*14;i++){
   air.step(dt);air.draw([],[],home);air.draw([],[],home);run(r,dt)
  }
  smoke(7);
  for(const lead of [false,true]){
   begin();
   const traffic={cars:lead?[{lead:1,age:.1,friendly:true}]:[],
    ride:(_,t)=>({...home,x:home.x+8*t})};
   const truck={cam:home,t:0,mode:'ride',traffic};
   const scene=DronResponse.screen(truck,home,w,audio);
   for(let i=0;i<hz*4;i++){
    scene.step(dt);scene.step(0);run(r,dt);
    if(i===hz){mix.stop();tap.step(2400);mix.start()}
   }
   smoke(lead?11:9)
  }
 }
 // The scripted cue enters the live mixer during FPV flight or pickup.
 // Both paths must play exactly one whistle and one later boom.
 for(const mode of ['flight','ride']){
  begin();Math.random=()=>.1;
  const pilot={pos:home,yaw:0,show:null},r={cam:home,t:4,mode,pilot:mode==='flight'?pilot:null};
  const air=AssaultAir.create(p,w,{},audio,{},base,r);
  air.step(6.7);
  for(let i=0;i<120;i++){
   DronShock.step(r,1/60,audio);air.step(1/60);
   if(r.pilot)shock.advance(pilot,r.t,1/60);
   DronShock.select(r,[]);run(r,1/60)
  }
  assert.equal(count(2.2),1);assert.equal(count(4.4),1);
  assert(Math.abs(starts[0][1]-(2.2-shock.lead))<1e-6);
  assert.deepEqual(events.map(e=>e.tag),['rush','umpk'])
 }
 // A slow frame should never replay the latter half of a whistle. The
 // source remains the same when the incoming object becomes visible.
 begin();
 const flight={mode:'flight',cam:home,pilot:{show:{when:6}},t:5.5};
 for(let i=0;i<22;i++){
  const age=-2.15+.1*i;
  flight.t=6+1.65+age;
  if(age>=-shock.lead)flight.pilot.cloud={...home,age,incoming:{x:1,z:0}};
  run(flight,.23)
 }
 assert.equal(count(2.2),1);
 mix.stop();tap.step(2400);mix.start();
 flight.pilot.cloud.age=-.45;
 run(flight,.05);assert.equal(count(2.2),2);
 assert(Math.abs(starts.at(-1)[1]-1.75)<1e-5);
 for(let i=0;i<12;i++){
  mix.update('replay',0,0,0,{age:-1},flight);
  tap.step(2400)
 }
 assert.equal(count(2.2),2);
 console.log('Smoke: 7/9/11 pops at 20 & 60 FPS. UMPK: one whistle and boom, no retrigger during frame stalls or replays.')
}finally{mix.stop();Math.random=random}
