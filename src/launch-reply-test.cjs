/* Integration test for the first FPV launch after air support.
 * Run after node bundle.cjs with the same canvas dependency as cinema-test.cjs.
 */
'use strict';
const fs=require('node:fs');
const harness=fs.readFileSync('cinema-test.cjs','utf8');
const setup=harness.split('// Submit every frame')[0]
 .replace('W=448,H=252','W=820,H=380')
 +harness.slice(harness.indexOf('const menu=()=>'),harness.indexOf('function runCase('));
const runTest=()=>{
 const create=DronRender.create;
 let scan=null;
 DronRender.create=(...args)=>{
  const renderer=create(...args),draw=renderer.draw;
  renderer.draw=(a,items,lights)=>{
   if(!scan)return;
   assert.equal(a,t.r.cam);
   assert.equal(t.r.mode,'flight');
   assert(!a.cinema,'the approach must appear in the FPV camera');
   // An ambient kind-8 traffic actor may already exist in the city.
   // Exclude its mesh to avoid a false positive when the response is absent.
   const heli=items.filter(v=>v.mesh===t.fleet.heli&&!t.r.traffic.cars.some(c=>
    c.kind===8&&c.x===v.x&&c.z===v.z&&c.y===v.y));
   if(t.r.t<0||t.r.result)return;
   if(heli.some(v=>{
    const loc=DronRender.project(a,W/H/(a.vr?2:1),v.x,v.y,v.z);
    return loc&&loc.u>.01&&loc.u<.99&&loc.v>.01&&loc.v<.99
   })){
    if(!scan.visible)draw(a,items,lights);
    ++scan.visible;
   }
  };
  return renderer
 };
 const wound=Campaign.wound;
 let wounds=0;
 Campaign.wound=(...args)=>{wounds++;return wound(...args)};
 dom.goOps.onclick();
 for(const [vr,night,kits,hz] of [
  [false,false,2,60],[true,true,1,72],[true,false,0,60],[false,true,0,30]
 ]){
  start(vr,night);
  const r=t.r;
  r.yard=t.p.starts.findIndex(v=>t.s.objects.every(o=>o.type!=='EW'||Campaign.dist(v,o)>130));
  assert(r.yard>=0,'no clear yard in fixture');
  // Arm the same one-shot trigger that Campaign.support sets. The support
  // charge and observer cinematic are exercised separately in cinema-test.
  t.s.pending='Вертолёт';t.inv.kit=kits;
  const {credit,drone}=t.inv;
  wounds=0;scan={visible:0};
  press('launch');
  assert.equal(r.mode,'flight');assert.equal(r.cam.vr,vr);assert(!r.hunt);
  assert(!t.s.pending,'consumed response must not carry over to another launch');
  const show=dom.mission.showModal;
  let panels=0;
  dom.mission.showModal=function(){panels++;return show.call(this)};
  for(let i=0;i<7*hz&&t.r&&!r.result&&!r.frozen;i++){
   t.simulate(1/hz);if(t.r)t.drawScene(1/hz);
  }
  assert(scan.visible>hz*.15,'no sustained view of the helicopter before impact');
  assert.equal(r.result?.kind,'wound','the trigger must injure the player');
  assert(r.t>=1-1/hz&&r.t<=2+1/hz,'unexpected impact time '+r.t);
  tick(2.5);
  dom.mission.showModal=show;
  assert(!t.r&&!game.active(),'ride or follow-up flight still active');
  assert.equal(wounds,1,'wound charged more or less than once');
  assert(dom.play.classList.contains('hide')&&!dom.fieldDesk.classList.contains('hide'));
  assert.equal(t.inv.drone,drone-1);
  assert.equal(t.inv.kit,Math.max(0,kits-1));
  assert.equal(t.inv.credit,credit-(kits?100:0));
  const saved=JSON.parse(storage.get('dron.city.v1.career'));
  const pack=JSON.parse(storage.get('dron.city.v1.pack'));
  assert(!saved.run.pending);assert.equal(saved.run.lost,!kits);
  assert.equal(pack.kit,t.inv.kit);assert.equal(pack.credit,t.inv.credit);
  if(kits){
   assert(!t.s.lost);assert.equal(panels,0,'unexpected intermediate modal');
   assert(!dom.mission.open&&!dom.window.open,'tablet should be visible immediately');
  }else{
   assert(t.s.lost&&!t.s.won,'no medkit should end the operation');
   assert.match(t.s.reason,/аптеч/i);
  }
  console.log(vr?'VR':'phone',night?'night':'day',hz+' Hz',scan.visible+' frames in view',
    r.t.toFixed(2)+' s',kits?'tablet':'operation lost');
  scan=null;t.actions.close();t.actions.reset()
 }
 process.exit(0);
};
eval(setup+';('+runTest.toString()+')()');
