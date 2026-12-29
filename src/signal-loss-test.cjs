/* Bundle-level tests. The flight recorder and collision engine run on an empty
   test strip; the camera overlay uses the real phone and stereo render paths. */
'use strict';
const fs=require('node:fs');
const setup=fs.readFileSync('cinema-test.cjs','utf8').split('// Submit every frame')[0];
function test(){
 const ctx=dom.osd.getContext('2d'),text=ctx.fillText,labels=[];
 ctx.fillText=function(s,...args){labels.push(s);return text.call(this,s,...args)};
 const factory=DronFleet.flightBridge;
 let wall=false;
 DronFleet.flightBridge=(_, ...args)=>factory({hit:()=>wall,roof:()=>0,floor:()=>0,road:()=>0,roadNear:()=>true},...args);
 const create=DronRender.create;
 let draws=0;
 DronRender.create=(...args)=>{
  const renderer=create(...args);renderer.draw=()=>{draws++};return renderer
 };
 function noise(vr){
  const n=draws;labels.length=0;t.drawScene(1/60);
  assert.equal(draws,n,'a hidden scene should not cost a render');
  assert.equal(labels.length,0,'HUD during signal loss');
  assert(dom.play.classList.contains('cinematic'),'visible touch controls');
  const data=ctx.getImageData(0,0,W,H).data;
  let lo=255,hi=0;
  for(let i=0;i<data.length;i+=4){
   const v=data[i];if(data[i+3]!==255||v!==data[i+1]||v!==data[i+2])assert.fail('non-opaque or tinted noise');
   lo=Math.min(lo,v);hi=Math.max(hi,v)
  }
  assert(hi-lo>170,'insufficient noise');
  if(vr)assert.deepEqual(ctx.getImageData(0,0,W/2,H).data,ctx.getImageData(W/2,0,W/2,H).data,'asynchronous eyes');
  return data
 }
 function loss(r){
  const first=noise(r.cam.vr);t.pause();t.fire();
  assert(!r.frozen&&!r.playback,'interrupted transition');
  t.simulate(.08);
  const next=noise(r.cam.vr);
  let changes=0;
  for(let i=0;i<next.length;i+=4)if(next[i]!==first[i])changes++;
  assert(changes>W*H*.85,'frozen noise')
 }
 for(const vr of [false,true]){
  dom.goHunt.onclick();Object.assign(t.inv,{view:+vr,sound:0});t.time(vr?1390:740);
  t.actions.flyFree();raf(16);raf(32);
  const r=t.r,credit=t.inv.credit;
  assert(r.hunt&&r.mode==='flight'&&!r.frozen);r.traffic.update=()=>{};
  for(const kind of ['battery','world','ground','car','friendly']){
   if(kind!=='battery')t.actions.launch();
   assert(!dom.play.classList.contains('cinematic')&&!r.result);
   r.manualBreak=true;
   r.traffic.cars.length=0;r.wrecks.length=0;
   r.cam.x=701;r.cam.z=690;r.cam.y=.25;r.cam.yaw=0;
   r.home={x:701,y:.25,z:690};r.motion.begin(r);r.pilot.show=null;
   if(kind==='battery'){
    r.t=r.duration+1.65-.015;
    t.simulate(.01);assert(!r.result,'premature battery cutoff');
    t.simulate(.01);assert.equal(r.result.text,'Батарея разряжена')
   }else{
    r.t=1.65;
    r.pilot.pos={x:701,y:1.55,z:666};
    if(kind==='ground')r.look.pitch=-1;
    if(kind==='world')wall=true;
    if(kind==='car'||kind==='friendly')r.traffic.cars.push({kind:1,x:701,z:650,y:0,yaw:0,speed:0,friendly:kind==='friendly'});
    for(let i=0;i<80&&!r.result;i++)t.simulate(1/60);
    wall=false;
    assert.equal(r.result?.kind,kind==='car'?'success':kind==='friendly'?'friendly':'lost',kind);
    if(kind==='world'||kind==='ground')assert.equal(r.result.text,kind==='world'?'Столкновение':'Земля');
   }
   loss(r);
   if(kind==='car'||kind==='friendly'){
    assert(r.clip&&!r.playback);const score=r.score;
    assert(score>0&&r.hits===1);
    t.simulate(.27);noise(vr);
    t.simulate(.02);assert(r.playback&&!dom.play.classList.contains('cinematic'));
    labels.length=0;t.drawScene(1/60);assert(labels.includes('ПОВТОР'));
    t.pause();assert.equal(r.score,score)
   }else{
    t.simulate(.98);noise(vr);
    t.simulate(.03)
   }
   if(kind!=='friendly')assert(r.frozen&&dom.mission.open);
   assert.equal(t.inv.credit,credit)
  }
  assert(!t.r);t.actions.close();
  console.log(vr?'VR':'Phone','battery, world, ground, vehicle, friendly, full-frame noise and replay OK')
 }
 FieldDesk.leave()
}
eval(setup+';('+test.toString()+')()')
