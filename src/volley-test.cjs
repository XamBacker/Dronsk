const assert=require('node:assert/strict');
require('./DronVolley');
for(let k=0;k<3;k++)for(let d of [15,18,40])for(let sign of [0,1]){
 let shots=0,hits=0;let r={pack:{weapon:k},cam:{x:0,y:0,z:0,pitch:0,yaw:0},incoming:{x:0,y:0,z:sign?d:-d}},s={play:()=>shots++};
 DronVolley.reset(r);assert.equal(DronVolley.held(r),!sign);
 DronVolley.push(r,s);assert.equal(r.traces.length,[1,17,14][k]);if(k>0){const spread=Math.max(...r.traces.map(b=>b.yaw))-Math.min(...r.traces.map(b=>b.yaw));assert(spread>.07&&spread<.147)}
 assert.equal(hits,0);
 for(let i=0;i<130;i++){DronVolley.tick(r,.01,s,()=>{hits++;r.incoming=null})}
 assert.equal(hits,sign?0:1);assert.equal(shots,(d<18?[8,2,4]:[3,1,2])[k]);assert.equal(r.traces.length,0);
}
console.log('18 volley checks OK')
// Test continuous acquisition, warning rounds and a mid-burst correction.
// The new target is 50 game metres away. Yaw 0.035 puts it near the
// centre but outside the silhouette of the drone, even with assistance.
{
 const v=DronVolley;
 let cases=0;
 for(const kind of [0,1,2])for(const assist of [0,1])for(const fps of [30,60,72,90,120]){
  const r={pack:{weapon:kind,car:assist},cam:{x:0,y:0,z:0,pitch:0,yaw:.035},incoming:{x:0,y:0,z:-50}};
  const dt=1/fps;let shots=0,hits=0;
  const sound={play:()=>shots++},hit=()=>{hits++;r.incoming=null};
  function advance(n){for(let j=0;j<n;j++){
   r.lag-=dt;r.shot-=dt;v.tick(r,dt,sound,hit);v.automatic(r,dt,sound)
  }}
  v.reset(r);
  assert(v.held(r));assert(!v.aligned(r));
  advance(Math.floor(.31*fps));assert.equal(shots,0);
  r.cam.yaw=.35;advance(1);assert.equal(r.dwell,0);
  r.cam.yaw=.035;advance(Math.ceil(.4*fps)-1);assert.equal(shots,0);
  advance(1);assert.equal(shots,1);
  assert(r.traces.length>0&&r.traces.every(t=>!t.towards&&t.hitAt===Infinity));
  r.cam.yaw=0;assert(v.aligned(r));
  advance(Math.ceil(.15*fps));assert.equal(hits,0,'The initial warning trace was counted later');
  advance(Math.ceil(1.2*fps));assert.equal(hits,1);
  cases++;
 }
 for(const kind of [0,1,2]){
  let count=0,hits=0;
  const r={pack:{weapon:kind},cam:{x:0,y:0,z:0,pitch:0,yaw:0},incoming:{x:0,y:0,z:-50}};
  const audio={play:()=>count++};
  v.reset(r);
  for(let n=0;n<150;n++){
   r.lag-=.01;
   v.tick(r,.01,audio,()=>{hits++;r.incoming=null});
   v.automatic(r,.01,audio);
   if(n<39)assert.equal(count,0);
   if(n===39)assert.equal(count,1)
  }
  assert.equal(hits,1);
  cases++
 }
 let r={pack:{weapon:0},cam:{x:0,y:0,z:0,pitch:0,yaw:0},incoming:null},audio={play(){}};
 v.reset(r);v.push(r,audio);v.tick(r,.03,audio,()=>{});
 assert(r.recoil>.9);v.tick(r,.056,audio,()=>{});assert.equal(r.recoil,0);
 console.log(cases,'auto-fire checks and recoil OK')
}
// Trigger expansion is independent of hit qualification. At the old edge
// the smallest overshoot used to clear dwell immediately.
{
 const v=DronVolley;
 let cases=0;
 for(const kind of [0,1,2])for(const assist of [0,1])for(const axis of ['pitch','yaw']){
  const r={pack:{weapon:kind,car:assist},cam:{x:0,y:0,z:0,pitch:0,yaw:0,vr:true},incoming:{x:0,y:0,z:-50}};
  const audio={play(){}};
  v.reset(r);
  r.cam[axis]=assist?.105:.087;
  assert(v.held(r));assert(!v.aligned(r));
  for(let i=0;i<40;i++){r.shot-=.01;r.lag-=.01;v.tick(r,.01,audio,()=>assert.fail('warning hit'));v.automatic(r,.01,audio)}
  assert(r.traces.length&&r.traces.every(t=>t.towards===null));
  r.cam[axis]=assist?.124:.104;
  assert(!v.held(r));
  r.cam[axis]=0;r.incoming.hidden=true;assert(!v.held(r));
  cases++
 }
 console.log(cases,'wider acquisition checks, hit test unchanged');
}
{
 const v=DronVolley,audio={play(){}};
 let cases=0;
 for(const kind of [0,1,2])for(const fps of [30,45,50,60,72,90,120,144])for(const vr of [true,false]){
  const r={pack:{weapon:kind},cam:{x:0,y:0,z:0,pitch:0,yaw:0,vr},incoming:null};
  const dt=1/fps;
  const step=()=>{r.shot-=dt;r.lag-=dt;v.tick(r,dt,audio,()=>{})};
  v.reset(r);assert.equal(r.ready,+!vr);
  if(vr){
   r.incoming={x:0,y:0,z:-50};
   let seconds=0;
   while(r.ready<1){
    const was=r.ready;step();seconds+=dt;
    assert(r.ready>was&&seconds<=.10000001);
   }
   r.incoming=null;
   step();assert(r.ready<1&&r.ready>0);
   r.incoming={x:0,y:0,z:-50};step();assert.equal(r.ready,1);
   r.incoming=null;
   for(let i=0;i<Math.ceil(.36*fps);i++)step();
   assert.equal(r.ready,0);
  }
  v.push(r,audio);assert.equal(r.ready,1);assert(r.shot>0&&r.traces.length);
  for(let i=0;i<Math.floor(.26*fps);i++){step();assert.equal(r.ready,1)}
  let partial=false;
  for(let i=0;i<2*fps;i++){
   const prev=r.ready;step();
   if(r.salvo||r.shot>0||r.recoil>0)assert.equal(r.ready,1);
   if(r.ready>0&&r.ready<1)partial=true;
   assert(r.ready<=prev)
  }
  assert.equal(partial,vr);assert.equal(r.ready,+!vr);cases++
 }
 console.log(cases,'VR ready, idle, immediate manual shot and recovery checks OK')
}
