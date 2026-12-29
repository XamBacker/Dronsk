/* Integration test for built Dronsk.html. Reuse the simulated phone in cinema-test. */
'use strict';
const fs=require('node:fs');
const setup=fs.readFileSync('cinema-test.cjs','utf8').split('// Submit every frame')[0]
 .replace('W=448,H=252','W=820,H=380')
 .replace(' inv,actions,simulate,drawScene',' inv,input,actions,simulate,drawScene,drawHUD');
const test=()=>{
 const frame=()=>raf(performance.now()+20);
 dom.goOps.onclick();t.actions.depart();frame();frame();frame();enterBed();frame();
 const hud=dom.osd.getContext('2d'),names=[],bars=[],calls=[];
 const orig=hud.fillText,rect=hud.fillRect,prev=RideCompass.draw;
 hud.fillText=function(s,...args){names.push(s);return orig.call(this,s,...args)};
 hud.fillRect=function(...args){bars.push(args);return rect.apply(this,args)};
 RideCompass.draw=function(g,r,...args){calls.push(r.incoming);return prev(g,r,...args)};
 for(const leg of [0,1]){
  if(leg)t.actions.return();
  const r=t.r;
  assert.equal(r.mode,'ride');assert.equal(r.leg,leg);
  assert.equal(r.traffic.wrecks,r.wrecks);
  // A new route can begin under a roof. Wait for the first eligible frame.
  for(let i=0;i<720&&!r.incoming;i++){
   t.simulate(1/60);
   if(r.cool<=0&&!r.loading&&!r.sheltered)assert(r.incoming,'contact after cover')
  }
  assert(r.incoming,'first contact');
  for(const [w,h,vr] of [[820,380,false],[360,780,false],[640,320,true],[1080,472,true]]){
   dom.osd.clientWidth=w;dom.osd.clientHeight=h;
   if(vr)dom.play.classList.add('vr');else dom.play.classList.remove('vr');
   r.cam.vr=vr;r.cam.fov=2*Math.atan(vr?.8:.62);
   const b=r.incoming,alpha=Math.atan2(b.x-r.cam.x,r.cam.z-b.z);
   for(const angle of [0,-65,135,180]){
    r.cam.yaw=alpha-angle*Math.PI/180;
    calls.length=0;names.length=0;bars.length=0;
    t.drawHUD();
    const eyes=vr?2:1;
    assert.equal(calls.length,eyes);assert(calls.every(v=>v===b));
    assert(!names.some(v=>/ВЫЕЗД|ВЪЕЗД|ПЕРЕХВАТЫ|ПНВ|ТЕПЛО|Огонь|джойстик/.test(v)));
    assert.equal(names.filter(v=>/^\d\d:\d\d$/.test(v)).length,eyes);
    assert.equal(names.filter(v=>v==='СЗАДИ').length,angle===180?eyes:0);
    assert(!names.some(v=>/^\d+\s*с$/.test(v)),'ride timer still shown');
    assert(!bars.some(([x,y,d,h])=>x>w/eyes*.55&&y<90&&d>40&&h>1&&h<6),'progress bar still shown');
    assert(!names.some(v=>/км\/ч/.test(v)));
   }
  }
  r.cam.vr=false;dom.play.classList.remove('vr');
  r.incoming=null;r.cool=999;calls.length=0;t.drawHUD();assert.deepEqual(calls,[null]);
  while(!r.result && r.t<r.route.seconds+.25)t.simulate(1/30);
  assert.equal(r.result?.kind,leg?'home':'arrive');
  assert(Math.abs(r.t-r.route.seconds)<.034);
 }
 console.log('Pickup HUD: both journeys, 32 views incl. stereo, no countdown or bar, arrival on schedule.');
};
eval(setup+';('+test.toString()+')()');
FieldDesk.leave();
