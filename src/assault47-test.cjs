'use strict';
// Exercise the shipped application with the same mock display used by cinema-test.
const fs=require('node:fs');
const harness=fs.readFileSync('cinema-test.cjs','utf8');
const env=harness.split('// Submit every frame')[0].replace(' inv,actions,simulate,drawScene',' get world(){return world},inv,actions,simulate,drawScene')+
 harness.slice(harness.indexOf('const menu=()=>'),harness.indexOf('function runCase('));
function run(){
 for(const bank of ['north','south']){
  const radio=AssaultComms.create(bank);
  const shore=bank==='north'?'Северный берег наш.':'Южный берег наш.';
  radio.post('bank');radio.post('bank');radio.post('retreat');
  radio.step(.08);
  assert(shore.startsWith(radio.frame().text)&&radio.frame().text.length<shore.length);
  radio.step(1);assert.equal(radio.frame().text,shore);
  radio.step(2.5);assert(radio.frame().alpha<1&&radio.frame().alpha>0);
  radio.step(.5);assert.equal(radio.frame(),null);
  radio.step(1.7);assert.equal(radio.frame().text,'Противник отходит из города.');
  radio.step(3);assert.equal(radio.frame(),null);
  radio.post('guard');radio.step(.08);
  assert.equal(radio.frame().full,'Противник отводит бронетехнику.')
 }
 for(const vr of [false,true]){
  const inv=t.inv,s=t.s;
  Object.assign(inv,{view:+vr,sound:0,credit:9000,drone:0,load:2,cam:1,car:1,kit:1,weapon:2,trigger:0,video:2});
  s.open.push('cam1','load2','video2','weapon2','car1');
  for(const o of s.objects)if(o.type!=='EW')Campaign.damage(s,o);
  function open(){
   dom.goOps.onclick();assert.match(menu(),/между запусками.*ПКП «Печенег»/i);
   assert.doesNotMatch(menu(),/отмечены на карте/i);
   press('depart');raf(16);raf(32);
   assert.equal(t.r.cinema?.assault,'entry');
   assert.equal(t.r.launches,0);
   const army=t.r.assault;
   const wave=army.cars.filter(v=>v.friendly&&v.kind!==8);
   assert.equal(wave.length,2*army.entries.length);
   assert.deepEqual(new Set(wave.map(c=>c.entry)),new Set(army.entries));
   for(let j=0;j<1800&&t.r.cinema;j++)t.simulate(1/60);
   assert(!t.r.cinema);
   const r=t.r;
   assert.equal(r.mode,'flight');assert.equal(r.pack.weapon,3);assert.equal(r.pack.cam,0);
   assert.equal(inv.cam,1);assert.equal(inv.weapon,2);
   assert(r.gun&&!r.control);
   return r
  }
  t.time(1310);
  let r=open();
  const letters=s.mars.messages.length;
  tick(4.65);assert.equal(r.cam.optic,3);assert.equal(r.comms.frame()?.full,'Колонны вошли в город.');
  t.drawScene(1/60);
  assert.equal(letters,s.mars.messages.length);
  function prep(){
   r.nextRaid=0;
   t.finish('Батарея разряжена','lost',false);tick(1.15);
   assert.equal(r.mode,'ride');assert(!r.result&&!r.pilot);
   assert.equal(r.pack.weapon,3);
   assert(r.readyAt>=8&&r.readyAt<=12);
   assert.equal(r.assault.pickup.x,r.cam.x);
   const c=r.comms.frame()?.text;
   const show=DronMap.show;
   let rendered=false;
   DronMap.show=(canvas,p,opts,objects,cam,click)=>{
    rendered=true;
    assert.equal(opts.mode,'pause');
    assert(!opts.control&&!opts.mark&&!opts.arrow&&!cam&&!click);
    assert.deepEqual(objects,[]);
    return show(canvas,p,opts,objects,cam,click)
   };
   try{pauseCheck()}finally{DronMap.show=show}
   assert(rendered);
   assert.equal(c,r.comms.frame()?.text);
   assert.equal(r.frozen,false);
   // Wait only through actual cover and its two-second grace period.
   while(!r.incoming&&r.mode==='ride'&&!r.frozen&&r.t<r.readyAt-3.5){
    assert(r.cool>0||r.sheltered);
    t.simulate(1/60)
   }
   assert(r.incoming&&!r.incoming.ally);
   t.drawScene(.016);
  }
  function launch(){
   const n=r.launches;
   tick(r.readyAt-r.t+.05);assert.equal(r.mode,'flight');
   assert.equal(r.launches,n+1);
   assert.equal(inv.drone,0);
   assert(!r.incoming&&!r.salvo&&!r.spent&&!r.loading);
   assert(Math.hypot(r.assault.pickup.x-r.cam.x,r.assault.pickup.z-r.cam.z)<.06);
   assert(!dom.shootGame.classList.contains('pressed'));
   tick(1.72);t.drawScene(1/60)
  }
  function holdLaunch(){
   // A pursuer can still be turning back from cover when the timer expires.
   const b=r.incoming,n=r.launches;
   r.readyAt=r.t;
   t.actions.launch();assert.equal(r.mode,'ride');
   t.simulate(1/60);
   assert.equal(r.incoming,b);assert.equal(r.launches,n);assert.equal(r.mode,'ride');
   const hud=dom.osd.getContext('2d'),draw=hud.fillText,labels=[];
   hud.fillText=function(text,...args){labels.push(String(text));return draw.call(this,text,...args)};
   try{t.drawScene(1/60)}finally{hud.fillText=draw}
   assert.equal(labels.filter(s=>s==='СБЕЙТЕ ДРОН').length,vr?2:1);
   assert(!labels.some(s=>s.includes('ВЫЕЗДА ИЗ УКРЫТИЯ')));
   pauseCheck();assert.equal(r.incoming,b)
  }
  prep();
  holdLaunch();
  // Place the existing actor inside the sight for one shot. The volley,
  // tracer, reload, credit and ensuing flight are all the production code.
  const b=r.incoming;b.hidden=false;
  r.cam.yaw=Math.atan2(b.x-r.cam.x,r.cam.z-b.z);
  r.cam.pitch=Math.atan2(b.y-r.cam.y,Math.hypot(b.x-r.cam.x,b.z-r.cam.z));
  t.fire();assert(r.salvo?.kind===3&&r.spent===1);
  for(let i=0;i<18&&r.incoming;i++)t.simulate(1/60);
  assert.equal(r.defended,1);
  assert.equal(r.incoming,null);assert(r.salvo?.finishing&&r.salvo.kind===3);
  assert.equal(s.stats.destroyed['Ударный дрон'],1);
  assert.equal(inv.kit,1);
  const prior=r.launches;
  tick(.05);assert.equal(r.mode,'flight');assert.equal(r.launches,prior+1);
  assert(!r.incoming&&!r.salvo&&!r.loading);
  tick(1.72);t.drawScene(1/60);
  function impact(late){
   prep();
   if(late)holdLaunch();
   const a=r.cam,b=r.incoming;
   Object.assign(b,{x:a.x,y:a.y,z:a.z,limit:b.t+.001,returning:true});
   tick(.03)
  }
  // Test a hit before readiness and a hit after readiness with the last kit.
  const beforeHit=r.launches;
  impact(vr);assert.equal(inv.kit,0);assert.equal(r.consumed.kit,1);
  assert.equal(s.wounds,1);assert(!s.lost&&!r.result);
  assert(!Campaign.hasRadio(s));assert.equal(r.raidWounds,1);
  tick(.2);assert.match(r.comms.frame().full,/Аптечек больше нет/);t.drawScene(.016);
  if(vr){
   assert.equal(r.mode,'flight');assert.equal(r.launches,beforeHit+1);
   assert(!r.incoming&&!r.salvo&&!r.loading);
   tick(1.52)
  }else launch();
  impact(true);assert.equal(r.result.kind,'wound');assert.equal(s.wounds,2);
  t.actions.launch();assert.equal(r.result.kind,'wound');
  tick(1.2);assert(!t.r&&!s.won&&!s.lost&&s.assaultReady);
  assert.equal(s.assaultCause,'wound');assert.match(menu(),/Штурм сорван/);
  const report=s.mars.messages.filter(m=>m.kind==='report').at(-1);
  assert.equal(report.used.kit,1);assert.match(report.body,/Штурм сорван/);
  assert.match(report.body,/Ранения при атаке на пикап · 2/);assert.equal(report.raidWounds,2);
  assert(!button('depart'));
  const ready=s.assaultUntil;
  const stored=JSON.parse(storage.get('dron.city.v1.career')).run;
  assert.equal(stored.assaultUntil,ready);Campaign.migrateCampaign(stored);assert.equal(stored.assaultUntil,ready);
  assert(Math.abs(ready-FieldDesk.getDay()*1440-game.clockValue()-1440)<.001);
  game.back();t.actions.depart();assert(!t.r&&!button('depart'));game.back();
  const day=FieldDesk.getDay();FieldDesk.setDay(day+1);
  const before=game.clockValue();
  t.time(before-.01);dom.goOps.onclick();assert(!button('depart'));game.back();
  t.time(before+.01);inv.weapon=2;r=open();
  // Failure may not claim victory or delete the previously cleared sites.
  const roads=r.assault;
  // The next wave needs a captured line. No reinforcements on a timer.
  const all=roads.cars.filter(v=>v.friendly&&v.kind!==8);
  assert.equal(roads.phase,0);
  assert.equal(roads.entries.length,3);
  // The actual exchange during the opening can cost a vehicle.
  assert.equal(all.length+r.lostVehicles.length,2*roads.entries.length);
  for(const id of roads.entries)assert(roads.friendlySide(...t.p.nodesList[id].a));
  for(const c of all){assert.equal(c.wave,1);assert(roads.kill(c))}
  roads.step(0);assert(roads.failed&&!roads.done);
  tick(.05);
  assert(!t.r&&s.assaultReady&&!s.won&&!s.lost);
  assert.equal(s.assaultCause,'column');assert.match(menu(),/Резерв исчерпан/);
  assert.equal(s.objects.filter(o=>!o.active).length,4);game.back();
  t.actions.reset();game.back()
 }
 console.log('2D + VR, captions on both banks, pause, PKP interception, loadout isolation, one kit per hit, no kit, persisted 24h retry, loss of the column before the next wave OK');
 process.exit(0)
}
eval(env+';('+run.toString()+')()');
