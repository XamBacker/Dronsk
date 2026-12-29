'use strict';
// Exercise the shipped HTML, including map confirmation, launch, save,
// debrief, departure and the next sortie. Freeze only the support rolls.
const fs=require('node:fs');
const harness=fs.readFileSync('cinema-test.cjs','utf8');
const env=harness.split('// Submit every frame')[0]+harness.slice(harness.indexOf('const menu=()=>'),harness.indexOf('function runCase('));
const run=()=>{
 const C=Campaign,clone=x=>JSON.parse(JSON.stringify(x));
 const save=()=>JSON.parse(storage.get('dron.city.v1.career')).run;
 function checkBrief(disclosed){
  const cards=game.marsBrief().cards;
  assert.equal(cards.length,disclosed?5:4);
  if(disclosed){
   assert.equal(cards.at(-1).key,'heli');
   assert.match(cards.at(-1).src,/^data:image\/webp/);
   assert.match(cards.at(-1).body,/вертолёты.*смените позицию/i);
   assert(save().mars.heliSeen)
  }else{
   const text=cards.map(c=>[c.title,c.status,c.body].join(' ')).concat(t.s.mars.messages.map(m=>m.body));
   assert.doesNotMatch(text.join(' '),/вертол[её]т|нал[её]т/i)
  }
 }
 function clearYard(){
  t.r.yard=t.p.starts.findIndex(v=>t.s.objects.every(o=>o.type!=='EW'||C.dist(v,o)>130));
  assert(t.r.yard>=0)
 }
 function request(type,key='avia',dice=[.99,.99]){
  const o=t.s.objects.find(v=>v.type===type&&v.active);o.seen=true;
  press('support');press(key);
  const pin=C.ring(o),map=dom.planMap,{scale}=t.map.layout();
  const evt={pointerId:1,clientX:450+(pin.x-450)*scale,clientY:450+(pin.z-450)*scale,type:'pointerup'};
  map.getBoundingClientRect=()=>({left:0,top:0,width:900,height:900});
  map.onpointerdown(evt);map.onpointerup(evt);press('strike');
  const fn=C.support;
  C.support=(s,inv,k,x,z,_,time)=>fn(s,inv,k,x,z,()=>dice.shift(),time);
  try{press('confirmStrike')}finally{C.support=fn}
  assert(t.r.cinema);const order=t.r.cinema.result;
  tick(16);debrief();
  assert.equal(save().pending,key==='avia'||t.s.supportDay?.avia?'Вертолёт':'Арта');
  return order
 }
 dom.goOps.onclick();start(false,false);checkBrief(false);
 for(const type of ['EW','Radar-A','Radar-B','AA']){
  for(const [result,dice] of [['hit',[.99,.99]],['miss',[.99,0]],['fail',[0]]]){
   const s=clone(t.s),o=s.objects.find(q=>q.type===type),inv=clone(t.inv);o.seen=true;
   const hit=C.support(s,inv,'avia',o.x,o.z,()=>dice.shift());
   assert(hit[result]);assert.equal(s.pending,'Вертолёт');
   const allowed=result==='hit'&&type!=='AA';
   assert.equal(C.airCover(s),result==='hit'&&type==='Radar-B');
   assert.equal(C.exitByPickup(clone(s)),allowed);
   const later=clone(s);later.trips++;assert(!C.exitByPickup(later));
   const free=clone(s),pack={credit:0};
   assert(C.support(free,pack,'art',0,0,()=>.9));
   assert.equal(pack.credit,0);assert(!C.exitByPickup(free));
   const noRadio=clone(s);noRadio.open=[];
   assert.equal(C.support(noRadio,pack,'art',0,0),null);
   assert.equal(C.exitByPickup(noRadio),allowed);
   assert.equal(C.exitByPickup(clone(s)),allowed);
   for(const key of ['art','avia']){
    const b=clone(s),q=b.objects.find(x=>x.type==='EW'&&x.active);q.seen=true;
    if(result==='fail'&&key==='avia'){
     assert.equal(C.support(b,clone(inv),key,q.x,q.z,()=>.99),null);
     C.recover(b,C.availableAt(b,key))
    }
    assert(C.support(b,clone(inv),key,q.x,q.z,()=>.99).hit);
    assert(!C.exitByPickup(b)&&b.pending==='Вертолёт');
    C.releaseHeli(b);assert.equal(b.pending,false)
   }
   o.active=true;assert(!C.airCover(s))
  }
 }
 assert(request('EW').hit);checkBrief(false);
 press('leave');press('return');assert.equal(t.r.leg,1);
 const trip=t.r;assert(trip.directReturn&&save().pending==='Вертолёт');
 t.finish('Возвращение на базу','home',false);tick(1.3);
 assert(!t.r&&trip.avoidedHeli&&!t.s.pending&&!save().pending);checkBrief(false);
 // Aborting a pickup ride from the pause panel is still a skip.
 t.actions.reset();start(false,false);assert(request('EW').hit);
 press('leave');press('return');t.pause();press('leave');press('skip');
 const roll=Math.random;
 try{Math.random=()=>.72;press('confirmSkip')}finally{Math.random=roll}
 assert(!t.r&&!save().pending);checkBrief(false);
 // An injury on the road is not a helicopter injury.
 t.actions.reset();start(false,false);assert(request('EW').hit);
 press('leave');press('return');t.finish('Попадание','wound',false);tick(1.3);
 assert(!t.r&&!save().pending);checkBrief(false);
 const b=clone(t.s);assert(!C.hasRadio(b));b.open.push('radio1');const obj=b.objects.find(q=>q.type==='EW'&&q.active);obj.seen=true;
 C.support(b,clone(t.inv),'art',0,0,()=>0);assert.equal(b.pending,'Арта');
 assert(C.support(b,clone(t.inv),'avia',obj.x,obj.z,()=>.99).hit);
 assert(C.exitByPickup(b));assert.equal(b.pending,false);
 t.actions.reset();start(false,false);
 assert(request('Radar-A').hit);checkBrief(false);
 press('leave');press('skip');
 const random=Math.random;
 try{Math.random=()=>.72;press('confirmSkip')}finally{Math.random=random}
 assert(!t.r&&!t.s.quickExit&&!save().pending);checkBrief(false);
 dom.goOps.onclick();press('depart');raf(16);raf(32);enterBed();
 t.finish('Прибыли','arrive',false);tick(1.3);debrief();clearYard();
 assert(!t.s.pending,'response must not follow the player into another trip');
 press('launch');assert(!t.r.reply&&!t.s.airborne);
 t.finish('Конец вылета','lost',false);tick(1.3);debrief();
 assert(request('EW','avia',[.99,0]).miss);
 const kits=t.inv.kit;
 press('launch');assert(t.s.airborne&&save().airborne);
 t.pause();assert(!button('leave'));press('resume');tick(3.9);checkBrief(false);
 tick(3);assert(!t.r&&!t.s.pending&&!save().airborne&&t.inv.kit===kits-1);
 checkBrief(true);assert(game.marsBrief().changed);
 Mars.open('open');assert(Mars.current().incident);
 Mars.open('incident');assert.equal(Mars.current().card.key,'heli');
 assert(!game.marsBrief().changed);
 const old=clone(t.s);delete old.mars.heliSeen;Mars.start(old,'01:00');
 assert(old.mars.heliSeen);
 t.actions.reset();start(true,true);clearYard();checkBrief(false);
 assert(request('Radar-B').hit);checkBrief(false);
 const r=t.r,{credit,drone,kit}=t.inv;
 press('launch');assert(r.cinema?.escort&&r.t===-3);assert(!t.s.quickExit);
 const clock=t.s.clock,cam=r.cinema.prior.cam;
 t.simulate(.3);t.drawScene(.3);t.pause();game.back();
 assert(!r.frozen&&r.cinema?.escort);
 document.hidden=true;t.hide();assert(r.frozen);
 document.hidden=false;t.onReturn();assert(!r.frozen);
 for(let i=0;r.cinema&&i<900;i++)t.simulate(1/60);
 assert(!r.cinema&&r.mode==='flight'&&r.cam===cam&&r.t===-3&&!r.reply&&!t.s.pending&&r.escorted);
 assert.equal(t.s.clock,clock);assert.equal(t.inv.drone,drone-1);assert.equal(t.inv.kit,kit);
 assert.equal(t.inv.credit,credit);assert(!save().pending);checkBrief(false);
 tick(4.7);assert(t.r===r&&!r.reply&&r.result?.kind!=='wound');
 if(!r.result)t.finish('Конец вылета','lost',false);
 tick(2.5);debrief();press('launch');assert(!r.cinema&&!r.reply);
 t.end('Выезд прерван');checkBrief(false);
 t.actions.reset();start(false,true);clearYard();
 assert(request('EW','avia',[.99,0]).miss);assert(request('EW','art').hit);
 press('leave');press('cancelLeave');debrief();press('launch');
 tick(7);checkBrief(true);assert.equal(t.s.pending,false);
 t.actions.reset();start(false,false);
 for(const key of ['art','avia','art','avia'])assert(request('EW',key,[.99,0]).miss);
 assert.deepEqual(save().supportDay,{day:FieldDesk.getDay(),art:2,avia:2});
 press('support');
 assert(button('art').includes('disabled')&&button('avia').includes('disabled'));
 assert(menu().includes('00:00'));
 const paid=t.inv.credit;
 t.actions.art();t.actions.avia();assert(!button('strike'));
 assert.equal(t.inv.credit,paid);
 game.back();t.end('Выезд прерван');
 assert(!save().pending);
 console.log('OK: 12 outcomes, pickup vs skip, reload, no spoilers, first wound, night VR intercept and repeated orders');
 process.exit(0)
};
eval(env+';('+run.toString()+')()');
