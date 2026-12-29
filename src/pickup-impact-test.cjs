/* Run against the bundled HTML, with the same canvas fixture as cinema-test. */
'use strict';
const fs=require('node:fs');
const setup=fs.readFileSync('cinema-test.cjs','utf8').split('// Submit every frame')[0];
function test(){
 const osd=dom.osd,g=osd.getContext('2d'),text=g.fillText,labels=[];
 g.fillText=function(s,...args){labels.push(String(s));return text.call(this,s,...args)};
 const pixel=(x,y)=>Array.from(g.getImageData(x,y,1,1).data);
 for(const vr of [false,true])for(const leg of [0,1]){
  dom.goOps.onclick();
  Object.assign(t.inv,{view:+vr,night:1,sound:0,trigger:0,kit:2,credit:2200});
  t.time(vr?1390:740);
  t.actions.depart();raf(16);raf(32);enterBed();
  const r=t.r;
  if(leg){
   r.manualBreak=true;
   t.finish('На месте запуска','arrive',false);t.simulate(1.2);
   t.actions.return()
  }
  assert.equal(r.leg,leg);
  assert.equal(r.mode,'ride');
  // A drone lost against the scenery should not start a damage transition.
  r.cool=0;t.simulate(.01);assert(r.incoming);
  r.incoming.scraped=true;t.simulate(.01);
  assert(!r.result&&!r.incoming&&!dom.play.classList.contains('cinematic'));
  labels.length=0;t.drawScene(.01);
  assert(!labels.includes(leg?'ВЫЕЗД':'ВЪЕЗД'));
  const {kit,credit}=t.inv;
  r.cool=0;
  // No fire. Let the normal pursuit reach the pickup.
  for(let f=0;f<1800&&!r.result;f++)t.simulate(1/60);
  assert.equal(r.result?.kind,'wound');
  assert.equal(r.cam.vr,vr);assert.equal(r.cam.optic,+vr);
  assert(dom.play.classList.contains('cinematic'));
  labels.length=0;
  let prior=Infinity;
  for(const time of [.1,.32,.54,.72,.84,1.04]){
   while(r.result.t<time-1e-8)t.simulate(Math.min(1/60,time-r.result.t));
   assert(t.r===r&&!r.frozen);
   t.drawScene(1/60);
   const v=pixel(W/4,H/2);
   assert.deepEqual(pixel(W*3/4,H/2),v,'eyes must fade together');
   const [red,green,blue,opacity]=v;
   if(time===.1)assert(red>green+60&&red>blue+60&&opacity>80&&opacity<255,'expected translucent red '+v);
   const onWhite=255-opacity+red*opacity/255;
   assert(onWhite<=prior+2,'screen brightened during blackout');prior=onWhite;
   if(time>=.84){
    const rgba=g.getImageData(0,0,W,H).data;
    for(let i=0;i<rgba.length;i+=4)
     if(rgba[i]||rgba[i+1]||rgba[i+2]||rgba[i+3]!==255)assert.fail('non-black pixel at '+i/4);
   }
  }
  assert.deepEqual(labels,[],'no HUD or result caption during wound');
  assert.equal(t.inv.kit,kit);
  for(let i=0;i<15;i++)t.simulate(1/60);
  assert.equal(t.r,null);assert(!game.active());
  assert(dom.play.classList.contains('hide')&&!dom.fieldDesk.classList.contains('hide'));
  assert.equal(t.inv.kit,kit-1);assert.equal(t.inv.credit,credit-100);
  console.log(vr?'VR night vision':'phone daylight',leg?'exit':'entry','red to black, one wound, tablet OK')
 }
 FieldDesk.leave()
}
eval(setup+';('+test.toString()+')()');
