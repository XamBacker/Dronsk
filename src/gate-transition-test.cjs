/* Exercise both pickup camera cuts in the actual embedded HTML. */
'use strict';
const fs=require('node:fs');
const setup=fs.readFileSync('cinema-test.cjs','utf8').split('// Submit every frame')[0];
function test(){
 const ctx=dom.osd.getContext('2d'),text=ctx.fillText;
 const strings=[];
 ctx.fillText=function(s,...a){strings.push(s);return text.call(this,s,...a)};
 for(const vr of [false,true]){
  dom.goOps.onclick();
  Object.assign(t.inv,{view:+vr,sound:0,night:1});
  t.time(vr?1390:740);
  t.actions.depart();raf(16);raf(32);
  const r=t.r;
  assert(r&&r.passage);
  for(const leg of [0,1]){
   if(leg){
    t.actions.return();assert(!r.passage&&r.exitFilm);
    r.cool=500;r.t=r.exitFilm.cutTime-.05;
    t.simulate(.01);assert(!r.passage);
    for(let i=0;i<5;i++)t.simulate(.01)
   }
   const shot=r.passage;
   assert(shot&&shot.leg===leg);assert.equal(r.cam,shot.cam);
   assert.equal(r.cam.vr,vr);assert.equal(r.cam.optic,+vr);
   assert(dom.play.classList.contains('cinematic')&&dom.shootGame.classList.contains('hide'));
   t.pause();game.back();assert(!r.frozen);
   const elapsed=r.t,total=r.total;
   strings.length=0;
   for(let i=0;i<3;i++){
    t.simulate(shot.duration*.3);t.drawScene(1/60);
    assert(!r.incoming&&!r.result);assert.equal(r.t,elapsed);assert.equal(r.total,total)
   }
   assert.deepEqual(strings,[],'unexpected text or countdown during shot');
   const time=shot.t;document.hidden=true;t.hide();t.simulate(.09);
   assert(r.frozen&&r.passage===shot&&shot.t===time);
   document.hidden=false;t.onReturn();assert(!r.frozen&&shot.t===time);
   for(let i=0;i<120&&r.passage;i++)t.simulate(1/60);
   assert(!r.passage&&!dom.play.classList.contains('cinematic'));
   if(!leg){
    assert(t.r===r&&r.mode==='ride'&&!r.frozen);
    assert(Math.abs(r.t-shot.cutTime)<.001);
    assert(!r.incoming&&r.cool===3);assert.equal(r.cam,shot.prior);
    r.t=r.route.seconds-.005;t.simulate(.01);
    assert.equal(r.result.kind,'arrive');t.simulate(1.2);assert(r.frozen&&r.atYard)
   }else{
    assert.equal(t.r,null);assert.equal(r.result.kind,'home');assert.equal(r.route.seconds,r.t)
   }
  }
 }
 FieldDesk.leave();
 console.log('Both pickup transitions, hidden HUD, paused clock and visibility resume verified on phone and VR.')
}
eval(setup+';('+test.toString()+')()');
