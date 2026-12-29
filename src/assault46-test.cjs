'use strict';
// Exercise the bundled application and its actual map, input and rendering code.
const fs=require('node:fs');
const harness=fs.readFileSync('cinema-test.cjs','utf8');
const env=harness.split('// Submit every frame')[0].replace(' inv,actions,simulate,drawScene',' destroy,inv,actions,simulate,drawScene')+
 harness.slice(harness.indexOf('const menu=()=>'),harness.indexOf('function runCase('));
function run(){
 const C=Campaign;
 const old=C.fresh(t.p);
 for(const o of old.objects.filter(v=>v.type==='AA'))o.active=false;
 delete old.stats;old.won=true;old.trips=2;old.mars={messages:[{kind:'report',launches:2,destroyedVehicles:[1],supportLog:{details:[{key:'avia',fail:true}]}}]};
 C.migrateCampaign(old);C.migrateCampaign(old);
 assert(!old.won&&!old.assaultReady);assert.equal(old.stats.destroyed['ПВО'],2);
 assert.equal(old.stats.lost['Самолёт'],1);assert.equal(old.stats.launches,2);
 for(const vr of [false,true]){
  dom.goOps.onclick();start(vr,false);
  const s=t.s,inv=t.inv,roads=()=>t.r.assault;
  // Escape / Android Back at the launch prompt, inside its branch and on the map.
  dom.mission.close();t.onReturn();debrief();
  game.back();assert(button('cancelLeave'));game.back();debrief();
  press('support');game.back();debrief();
  const pass=CityTrips.passable;
  CityTrips.passable=()=>null;
  game.back();press('return');assert(button('skip'));game.back();debrief();
  CityTrips.passable=pass;
  game.back();press('skip');game.back();press('cancelLeave');debrief();
  press('launch');assert(!t.r.frozen&&!dom.mission.open);tick(.6);
  t.pause();dom.mission.close();document.hidden=true;t.onReturn();assert(!dom.mission.open);
  document.hidden=false;t.onReturn();assert(button('resume'));game.back();assert(!t.r.frozen);tick(.35);
  t.finish('Батарея разряжена','lost',false);tick(1.2);debrief();
  game.back();press('return');assert.equal(t.r.leg,1);assert(!t.r.frozen);
  t.end('На базе');assert(!t.r);
  inv.drone=1;inv.credit=9000;
  assert(game.buy([['drone',1,2],['load',2,1]]));
  assert.equal(s.stats.purchased.drone1,2);assert.equal(s.stats.purchased.load2,1);
  assert(!game.buy([['load',2,1]]));assert.equal(s.stats.purchased.load2,1);
  for(const key of ['art','avia'])assert(C.support(s,inv,key,77,82,()=>0,888).fail);
  assert.equal(s.stats.lost['Самолёт'],1);assert.equal(s.stats.lost['Артиллерийская батарея'],1);
  const [a,b]=s.objects.filter(o=>o.type==='AA'),[x,y]=s.objects.filter(o=>o.type.startsWith('Radar'));
  for(const q of [a,b,y]){C.damage(s,q);assert(!s.assaultReady&&!s.won)}
  C.damage(s,x);assert(s.assaultReady&&!s.won);assert(!s.pending);
  s.left=1;C.offline(s,999999,()=>0);assert.equal(s.objects.filter(o=>!o.active).length,4);
  inv.credit=inv.drone=0;game.persist();assert(!s.lost);
  dom.goOps.onclick();assert.match(menu(),/Начать штурм/);
  function armyStart(){
   const army=roads(),gates=army.entries;
   assert.equal(gates.length,3);assert.equal(new Set(gates).size,3);
   for(const id of gates){
    const n=t.p.nodesList[id];
    assert(n.e.length===1&&army.friendlySide(...n.a));
    assert.equal(army.cars.filter(c=>c.friendly&&c.kind!==8&&c.entry===id).length,2)
   }
   assert(gates.includes(army.pickup.entry));
   return gates.length*2
  }
  function assault(){
   press('depart');raf(16);raf(32);
   assert.equal(t.r.cinema?.assault,'entry');
   assert.equal(t.r.launches,0);
   {const roster=roads().cars;
    assert.equal(roster.filter(v=>!v.friendly).length,20);assert.equal(roster.filter(v=>v.friendly&&v.kind!==8).length,armyStart());
   }
   for(let j=0;j<1800&&t.r.cinema;j++)t.simulate(1/60);
   assert(!t.r.cinema);
   assert(t.r?.assault&&!t.r.frozen,menu().slice(0,200));
   const r=t.r,roster=roads().cars;
   assert.equal(r.mode,'flight');assert.equal(r.launches,1);assert(!r.incoming&&!r.passage);

   assert.equal(inv.drone,0);assert(Math.abs(r.cam.y-roads().pickup.y-2.12)<1e-6);
   const from={...roads().pickup};
   tick(1.6);assert(C.dist(from,r.cam)>.1);assert(C.dist(r.cam,roads().pickup)<1e-5);
   t.drawScene(1/60);
   tick(3.12);assert(r.t>1.65);assert(r.cam.y>roads().pickup.y+2);
   assert.equal(roads().phase,0);
   const hud=dom.osd.getContext('2d'),draw=hud.fillText,labels=[];
   hud.fillText=function(text,...args){labels.push(String(text));return draw.call(this,text,...args)};
   try{t.drawScene(1/60)}finally{hud.fillText=draw}
   assert.equal(labels.filter(s=>s.startsWith('Бой за переправы')).length,vr?2:1);
   assert(!labels.some(s=>s.includes('Вход в город')));
  }
  assault();t.pause();press('leave');game.back();press('resume');
  t.pause();press('leave');press('abortAssault');
  assert(!t.r&&s.assaultReady&&!s.lost&&!s.won);
  dom.goOps.onclick();assault();
  const r=t.r,army=roads(),bank=army.bank,entries=army.entries.slice(),roster=new Set(army.cars);
  for(let n=0;n<6;n++){
   r.nextRaid=Infinity; // PKP and injuries have their own integration test.
   t.finish('Сигнал потерян','static',false);tick(1.2);
   assert.equal(r.mode,'ride');assert(r.readyAt>=8&&r.readyAt<=12);
   assert.equal(r.launches,n+1);assert.equal(r.pack.weapon,3);assert(r.gun);
   if(!n){t.drawScene(.016);pauseCheck()}
   // The previous drone may have crashed before the scripted loss. The
   // 1.2 s above then includes more time in the pickup. Count from the
   // actual ride clock and check every frame on both sides of readiness.
   const ready=r.readyAt,dt=1/60;
   const frames=Math.ceil((ready-r.t+.73)/dt);
   for(let j=0;r.mode==='ride'&&j<frames;j++){
    const next=r.t+dt;
    t.simulate(dt);
    assert.equal(r.mode,next<ready||r.underRoof?'ride':'flight');
   }
   assert.equal(r.mode,'flight');assert.equal(r.launches,n+2);assert.equal(roads(),army);assert.equal(army.bank,bank);assert.deepEqual(army.entries,entries);
   assert.equal(inv.drone,0);assert(!s.lost);
   tick(1.82);assert(army.cars.every(c=>c.kind===8||roster.has(c)||c.friendly&&c.wave>1));assert(!r.incoming&&!r.cinema);
  }
  assert(!r.result);t.drawScene(1/60);
  // Clear each line, then let the convoy physically reach its next ring.
  // Walking the road clock here avoids starting another flight between lines.
  for(let phase=0;phase<2;phase++){
   assert.equal(army.phase,phase);
   const defenders=army.cars.filter(v=>!v.friendly);
   assert(defenders.length>0);
   for(const car of defenders)assert(army.kill(car));
   army.step(0);assert(!army.done&&!army.failed&&!s.won);
   for(let second=0;army.phase===phase&&second<600&&!army.failed;second++)army.step(1);
   assert.equal(army.phase,phase+1);
   assert.deepEqual(army.cars.filter(v=>!v.friendly).map(v=>v.kind).sort(),[5,7]);
  }
  // Wait for the leading pair to reach the last district before the finishing hit.
  for(let second=0;second<400&&!army.secured&&!army.done&&!army.failed;second++)army.step(1);
  assert(army.secured&&!army.done&&!army.failed);assert.equal(army.phase,2);
  tick(1/60); // Record poses for the new defenders in the live hit replay.
  const last=army.cars.find(v=>!v.friendly);assert(last);
  for(const car of [...army.cars])if(car!==last&&!car.friendly)army.kill(car);
  t.destroy(last,true);assert(r.clip&&r.result);tick(.5);t.drawScene(1/60);
  tick(25);assert(s.won&&s.cityTaken&&!s.assaultReady&&r.victory);
  assert.equal(s.stats.destroyed[C.names[last.kind]],1);
  const stamp=JSON.stringify(s.stats),film=r.victory;
  assert(film.rows.some(v=>v.name==='Дрон FPV'&&v.n===2));
  assert(film.rows.some(v=>v.name==='Самолёт'&&v.n===1));
  assert(!JSON.stringify(film.rows).includes('drone1'));
  const pose={...r.cam};t.hide();assert(r.frozen);t.onReturn();assert(!r.frozen);
  tick(.3);assert(C.dist(pose,r.cam)>1);assert(r.cam.y>225&&r.cam.cinema);
  t.drawScene(1/60);
  tick(film.duration);assert(!t.r&&button('credits')&&menu().includes('Дронск взят'));
  const reports=s.mars.messages.filter(m=>m.kind==='report').length;
  press('credits');tick(5);t.drawScene(.016);game.back();assert(!t.r);
  assert.equal(JSON.stringify(s.stats),stamp);assert.equal(s.mars.messages.filter(m=>m.kind==='report').length,reports);
  const saved=JSON.parse(storage.get('dron.city.v1.career')).run;
  C.migrateCampaign(saved);assert(saved.won&&saved.cityTaken&&!saved.assaultReady);
  assert.deepEqual(saved.stats,s.stats);
  press('reset');assert(!t.s.won&&!t.s.assaultReady&&!t.s.stats.launches);
  assert.deepEqual(t.s.stats.purchased,{});game.back()
 }
 console.log('2D + VR, yard exit, old saves, four objectives, rooftop launches, unlimited drones, withdrawal, replays, orbit and career ledger OK');
 process.exit(0)
}
eval(env+';('+run.toString()+')()');
