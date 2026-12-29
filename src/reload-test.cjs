'use strict';
// The same animation clock and latch feed touch, automatic and VR fire.
const assert=require('node:assert/strict');
require('./DronVolley');
const v=DronVolley;
let cycles=0;
for(const fps of [30,45,60,90,120])for(const close of [false,true])for(const auto of [true,false])
for(const weapon of [0,1,2])for(const cool of [1,1.42,3,6]){
 const dt=1/fps,target={x:0,y:0,z:close?-12:-33},r={pack:{weapon},cam:{x:0,y:0,z:0,pitch:0,yaw:0,vr:close},incoming:target};
 const events=[],audio={play(tag){
  if(tag==='shot'||tag==='scatter')assert(r.incoming,'discharge while reloading');
  else assert(!r.incoming,'reload sound while attacking');
  events.push(tag)
 }};
 const step=()=>{
  r.lag-=dt;r.shot-=dt;v.tick(r,dt,audio,()=>{});
  if(auto)v.automatic(r,dt,audio);else v.push(r,audio)
 };
 v.reset(r);
 // Ignore hit callbacks for a long encounter, including an unseen interval.
 for(let i=0;i<8*fps;i++){
  target.hidden=i>2*fps&&i<3*fps;
  step();v.between(r);
  assert(!r.loading)
 }
 assert(r.spent>5&&r.spent===events.length);
 r.incoming=null;r.cool=cool;v.between(r);
 assert(r.loading&&!r.salvo);events.length=0;
 const l=r.loading;
 assert(l.duration<cool);
 let maxRoll=0,time=0;
 r.frozen=true;
 v.tick(r,4,audio,()=>{});
 assert.equal(l.age,0);r.frozen=false;
 while(r.loading&&time<=cool){
  v.between(r);assert.equal(r.loading,l);
  const a=v.loadingPose(r);
  assert.deepEqual(v.loadingPose(r),a);
  maxRoll=Math.max(maxRoll,Math.abs(a.angle));
  // Taps during the action do not queue a shot at the next drone.
  v.push(r,audio);v.automatic(r,dt,audio);assert(!r.salvo);
  r.lag-=dt;r.shot-=dt;v.tick(r,dt,audio,()=>{});time+=dt
 }
 assert(!r.loading&&time<cool&&r.spent===0);
 assert(maxRoll>.4&&Math.abs(time-l.duration)<dt+.0001);
 assert.equal(v.loadingPose(r).angle,0);
 assert.deepEqual(events,weapon===1?['load','load','load','load','load','latch']:['unclip','insert','latch']);
 r.incoming={...target};
 for(let i=0;i<Math.ceil(.4*fps);i++)step();
 assert(r.spent>0&&!r.loading);
 v.reset(r);r.incoming=null;v.between(r);assert(!r.loading,'empty encounter');
 cycles++
}
console.log({cycles,weapons:3,timings:[30,45,60,90,120],modes:['manual','auto']});
// Test the actual WebAudio voices, including the 1 s minimum gap and 
// the three cues which share cached short samples.
const tap=require('./audio-test.cjs').install();require('./DronAudio');
const audio=DronAudio.create();audio.start();
let calls=0;
const original=audio.play;audio.play=function(tag){
 const n=tap.sources.size;original(tag);
 assert.equal(tap.sources.size,n+1,'dropped '+tag);calls++
};
for(const weapon of [0,1,2]){
 const r={cam:{},pack:{weapon},cool:1};
 v.reset(r);r.spent=7;v.between(r);
 for(let i=0;i<30;i++){v.tick(r,1/30,audio,()=>{});tap.step(800)}
 assert.equal(tap.sources.size,0,'reload leaked into next encounter')
}
audio.stop();
assert.equal(calls,12);
console.log('Mechanical cues OK',calls)
