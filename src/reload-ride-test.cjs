'use strict';
// Exercise the real encounter lifecycle, with a fixed screen position in
// place of the pursuit curve. The timer, input, weapon and hits are live.
const fs=require('node:fs');
const setup=fs.readFileSync('cinema-test.cjs','utf8').split('// Submit every frame')[0];
function test(){
 dom.goOps.onclick();t.inv.trigger=0;
 t.actions.depart();raf(16);raf(32);enterBed();
 const r=t.r,dt=1/60;
 DronPursuit.cover=()=>{r.sheltered=false};
 DronPursuit.advance=(r,b)=>{
  const a=r.cam;
  Object.assign(b,{x:a.x+Math.sin(a.yaw)*24,z:a.z-Math.cos(a.yaw)*24,y:a.y+Math.tan(a.pitch)*24,hidden:false});
  return .4
 };
 for(const weapon of [0,1,2])for(const trigger of [0,1]){
  t.inv.trigger=trigger;r.pack.weapon=weapon;
  r.cool=0;t.simulate(dt);assert(r.incoming&&!r.loading);
  const last=r.incoming;
  if(!trigger)t.fire();
  for(let i=0;i<60&&r.incoming;i++)t.simulate(dt);
  assert(r.loading&&!r.incoming&&!r.salvo);
  const started=r.loading;assert.equal(started.age,0);
  assert.equal(started.beats.length,weapon===1?1:2);
  t.pause();t.simulate(3);assert.equal(started.age,0);t.actions.resume();
  r.cool=0;
  while(r.loading){
   t.fire();t.simulate(dt);
   assert(!r.incoming&&!r.salvo&&r.t<40)
  }
  t.simulate(dt);assert(r.incoming&&!r.loading&&r.incoming!==last);
  // A collision without any shots must leave the loaded weapon alone.
  r.incoming.scraped=true;t.simulate(dt);assert(!r.incoming&&!r.loading)
 }
 assert.equal(r.defended,6);
 console.log('Six intercepts, pauses, short intervals and unspent magazines OK');
 t.end('Выезд прерван');FieldDesk.leave()
}
eval(setup+';('+test.toString()+')()')
