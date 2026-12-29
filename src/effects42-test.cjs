'use strict';
// Use the shipped HUD, recorder and browser fixture. Compare pixels at the
// JPEG input boundary, before any lossy codec can change colour values.
const fs=require('node:fs');
const setup=fs.readFileSync('cinema-test.cjs','utf8').split('// Submit every frame')[0]
 .replace(' inv,actions,simulate,drawScene',' inv,input,actions,simulate,drawScene,drawHUD,recordFrame');
function verify(){
 const make=document.createElement,images=[],bytes=c=>Buffer.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data);
 document.createElement=function(name){
  const c=make(name);
  if(name==='canvas')c.toBlob=(ok,type,quality)=>{
   assert.equal(type,'image/jpeg');
   images.push({pixels:bytes(c),quality,w:c.width,h:c.height});
   ok(c.toBuffer('image/jpeg',Math.round(quality*100)))
  };
  return c
 };
 const press=()=>raf(performance.now()+16);
 dom.goOps.onclick();t.actions.depart();press();press();press();enterBed();press();
 const r=t.r,live=dom.osd.getContext('2d'),base=dom.flight;
 const scene=base.getContext('2d');
 scene.fillStyle='#394361';scene.fillRect(0,0,W,H);
 const color=bytes(base);
 // Instrument drawing marks the moment at which the frame must already
 // have reached the recorder (screen-space effects are complete by then).
 const oldCompass=RideCompass.draw,oldText=live.fillText;
 let log=[];
 live.fillText=function(s,...args){log.push('text');return oldText.call(this,s,...args)};
 RideCompass.draw=(...args)=>{log.push('compass');return oldCompass(...args)};
 let lastLayer;
 function expose(layer){
  log.push('image');
  const eye=r.cam.vr?2:1,view=createCanvas(W/eye,H),ctx=view.getContext('2d',{alpha:false});
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  ctx.drawImage(base,0,0,W/eye,H,0,0,W/eye,H);
  if(layer)ctx.drawImage(layer,0,0,W/eye,H,0,0,W/eye,H);
  const before=images.length;
  t.recordFrame(layer);
  const frame=images.at(-1);
  assert.equal(images.length,before+1);
  assert.equal(frame.w,W/eye);
  assert.equal(frame.h,H);
  assert(frame.pixels.equals(bytes(view)),'encoder did not sample the exact gameplay layers');
  lastLayer=layer?bytes(layer):null
 }
 function snap(){
  log=[];r.total+=.16;r.cam.time=r.total;
  t.drawHUD(expose);
  assert.equal(log.shift(),'image','recorded after instrumentation');
  if(lastLayer)assert(!lastLayer.equals(bytes(dom.osd)),'no separate live instrument layer');
  return images.at(-1).pixels
 }
 DrinDron.flush();DrinDron.intercept(r);
 r.cam.optic=1;r.cam.grain=.09;
 const green=snap();assert(log.includes('compass'));
 assert(!green.equals(color));
 t.fire();t.simulate(.016);assert(r.shot>0);
 r.cam.optic=1;const pulse=snap();assert(!pulse.equals(green));
 r.cam.vr=true;snap();assert.equal(log.filter(v=>v==='compass').length,2);
 r.cam.vr=false;
 // Start the actual flight HUD and restore a deterministic in-range camera.
 t.finish('Прибыли','arrive',false);
 for(let i=0;i<80&&!r.frozen;i++)t.simulate(1/60);
 t.actions.launch();assert.equal(r.mode,'flight');assert(!r.frozen);
 r.t=2;r.jam=0;r.cam.grain=.1;r.cam.optic=3;
 r.traffic.cars=[{x:r.cam.x,y:r.cam.y,z:r.cam.z}];
 const nv=snap();assert(log.includes('text')&&lastLayer);
 const again=snap();assert(!again.equals(nv),'frozen noise');
 r.jam=.9;const jam=snap();
 assert(!jam.equals(again));
 r.jam=0;r.cam.optic=2;r.cam.grain=0;
 const clean=snap();
 assert(!lastLayer&&clean.equals(color),'unwanted filter on a clean camera');
 DrinDron.hit(r,1,'test');r.result={kind:'success',t:.07,points:10};
 // Signal loss is opaque, as in the actual game, without telemetry.
 log=[];r.total+=.1;t.drawHUD(expose);
 assert.deepEqual(log,['image']);assert(lastLayer[0]===lastLayer[1]&&lastLayer[1]===lastLayer[2]);
 assert(lastLayer.every((v,i)=>i%4!==3||v===255));
 Object.assign(r,{clip:{total:4,contact:1},playback:{age:-.3,rate:.7},elapsed:.4});
 r.cam.optic=3;r.cam.hiResReplay=true;
 const playback=snap();assert(log.includes('text')&&!playback.equals(color));
 // Skipping should save the same sensor overlay on the forced impact frame.
 r.motion={play(){r.playback.age=.15}};
 const count=images.length;
 DrinDron.finishHit(r,(dt,take)=>t.drawHUD(take),base);
 assert.equal(images.length,count+1);assert.equal(images.at(-1).quality,.92);
 assert(images.at(-1).pixels.equals(playback),'skip changed the captured camera');
 r.mode='cinema';r.playback=null;r.result=null;r.cam.optic=2;r.cam.grain=.14;
 r.cinema={duration:9,t:2,result:{hit:true},key:'art',panEnd:4,resultAt:6};
 DrinDron.flush();
 const observation=snap();assert(log.includes('text'));
 const alpha=(x,y)=>lastLayer[4*(y*W+x)+3];
 assert(alpha(1,1)>alpha(1,H>>1)+90,'observer vignette missing');
 r.cinema.t=8.95;
 const closing=snap();assert(!closing.equals(observation));
 assert(alpha(1,H>>1)>185,'observer fade missing');
 DrinDron.flush();FieldDesk.leave();
 console.log('Drin Dron: '+images.length+' live composites matched, including stereo, flash, jam, signal loss, replay skip and support.');
}
eval(setup+';('+verify.toString()+')()');
