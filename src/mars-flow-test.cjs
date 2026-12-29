/* Run after node bundle.cjs with the same canvas dependency as cinema-test.
 * The UI harness and button dispatcher exercise the game embedded in the APK.
 */
'use strict';
const fs=require('node:fs');
const harness=fs.readFileSync('cinema-test.cjs','utf8');
const setup=harness.split('// Submit every frame')[0]
 +harness.slice(harness.indexOf('const menu=()=>'),harness.indexOf('function debrief('));
const runTest=()=>{
 const inbox=()=>game.mars();
 const snapshot=()=>JSON.stringify(inbox());
 const unread=()=>inbox().filter(m=>!m.read).length;
 const persisted=()=>JSON.parse(storage.get('dron.city.v1.career')).run;
 function checkSaved(){
  assert.deepEqual(persisted().mars.messages,inbox(),'saved messages differ from tablet');
  assert.equal(new Set(inbox().map(m=>m.id)).size,inbox().length,'duplicate message ID')
 }
 function checkStart(){
  assert.deepEqual(inbox().map(m=>m.kind),['brief','order']);
  assert.equal(unread(),2);checkSaved();
  const [brief,order]=inbox();
  game.readMars(brief.id);game.readMars(brief.id);
  assert.equal(unread(),1,'opening an old message must not acknowledge another');
  game.readMars(order.id);assert.equal(unread(),0);checkSaved()
 }
 function depart(){
  dom.goOps.onclick();
  assert(!menu().includes('Уничтожьте обе ПВО'),'briefing leaked onto the departure screen');
  press('depart');raf(16);raf(32);enterBed();
  assert.equal(t.r?.mode,'ride');assert.equal(t.r.leg,0)
 }
 function arrive(){
  t.finish('На месте запуска','arrive',false);tick(1.3);
  if(dom.mission.classList.contains('stereo'))dom.mBody.onclick({});
  assert(t.r.atYard&&t.r.frozen&&button('launch'))
 }
 function checkExit(number,expectedUnread,final=false){
  assert(!game.active()&&!t.r);
  assert(dom.play.classList.contains('hide')&&!dom.fieldDesk.classList.contains('hide'));
  if(!final)assert(!dom.mission.open&&!dom.window.open,'return to the tablet without a second briefing');
  const messages=inbox(),pair=messages.slice(-2);
  assert.deepEqual(pair.map(m=>m.kind),['report','reply']);
  assert(pair.every(m=>m.trip===number),'reply must belong to the same trip as its report');
  assert(pair[0].read&&!pair[1].read,'only the incoming reply is unread');
  assert.equal(messages.filter(m=>m.kind==='reply').length,number);
  assert.equal(unread(),expectedUnread+2);
  const saved=snapshot();
  t.end('repeat');t.hide();t.onReturn();game.save();
  assert.equal(snapshot(),saved,'resume created extra correspondence');checkSaved()
 }
 checkStart();
 const before=snapshot();
 Object.assign(t.inv,{view:0,sound:0,credit:8200});
 const warning='Отказ от противодействия дронам противника может привести к ранению.';
 function cancelRisk(){
  const {kit,credit}=t.inv;
  assert(!menu().includes('%')&&!menu().includes(warning));
  t.actions.confirmSkip();assert(t.r?.frozen);
  press('skip');assert(menu().includes(warning)&&!menu().includes('%'));
  assert(!button('skip')&&button('confirmSkip'));
  press('cancelSkip');assert(button('skip'));press('skip');game.back();
  assert(button('skip'));assert.equal(t.inv.kit,kit);assert.equal(t.inv.credit,credit)
 }
 depart();
 assert.deepEqual(inbox().filter(m=>m.kind==='brief'||m.kind==='order'),JSON.parse(before));
 assert.deepEqual(inbox().slice(2).map(m=>m.kind),['pilot','gunner']);
 const initial=snapshot();t.pause();t.map.zoom(1.6);
 const pausedView=t.map.view();
 press('leave');cancelRisk();game.back();
 assert(button('resume'));assert.deepEqual(t.map.view(),pausedView);
 press('resume');arrive();
 assert.equal(snapshot(),initial,'arrival is not the end of a trip');
 assert(button('support')&&!button('support').includes('disabled'),'issued radio unavailable');
 const credit=t.inv.credit;
 press('support');assert(button('art')&&button('avia'));game.back();
 assert.equal(t.inv.credit,credit);
 press('launch');assert.equal(t.r.mode,'flight');
 t.finish('Батарея разряжена','lost',false);tick(1.3);
 assert.equal(snapshot(),initial,'a single drone flight should not generate a report');
 press('leave');cancelRisk();press('cancelLeave');assert(button('launch'));
 press('leave');press('return');assert.equal(t.r.leg,1);
 t.finish('Возвращение на базу','home',false);tick(1.3);checkExit(1,1);

 // The buy API is the same one used by the marketplace's checkout button.
 assert(!game.buy('radio',1));
 assert.equal(t.inv.credit,credit);
 t.inv.view=1;depart();arrive();press('support');
 assert(button('art')&&button('avia'));game.back();
 const kits=t.inv.kit;
 t.s.pending='Вертолёт';press('launch');tick(8);
 assert.equal(t.inv.kit,kits-1);checkExit(2,3);
 assert(!Campaign.hasRadio(t.s));
 assert.match(inbox().at(-2).body,/Радиостанция Р-5/);
 assert.equal(inbox().at(-2).used.kit,1);
 assert.equal(inbox().at(-2).used.drone,1);
 const balance=t.inv.credit;
 assert(game.buy('radio',1));assert(!game.buy('radio',1));
 assert.equal(t.inv.credit,balance-Campaign.prices.radio[1]);
 game.readMars(inbox().at(-3).id);
 game.readMars(inbox().at(-1).id);assert.equal(unread(),3);checkSaved();

 const beforeHunt=snapshot();
 t.inv.view=0;dom.goHunt.onclick();press('flyFree');raf(16);raf(32);
 assert(t.r.hunt);assert.equal(t.r.pack.radio,0);t.pause();press('leave');assert(!t.r);
 assert.equal(snapshot(),beforeHunt,'free hunt created a report');
 assert.equal(persisted().trips,2);checkSaved();t.actions.close();

 t.inv.kit=0;depart();t.finish('Попадание в пикап','wound');tick(1.3);
 assert(t.s.lost);checkExit(3,2,true);
 if(!dom.mission.open)dom.goOps.onclick();
 press('reset');checkStart();
 assert(Campaign.hasRadio(t.s),'issued radio missing after operation reset');
 for(const wounded of [true,false]){
  t.inv.view=+wounded;depart();arrive();press('leave');press('skip');
  const kits=t.inv.kit,credit=t.inv.credit,random=Math.random;
  assert(button('confirmSkip')&&t.r.frozen&&menu().includes(warning));
  let rolls=0;
  Math.random=()=>{rolls++;return wounded?.349:.35};
  try{press('confirmSkip');t.actions.confirmSkip()}finally{Math.random=random}
  assert.equal(rolls,1);assert(!t.r);
  assert.equal(t.inv.kit,kits-Number(wounded));assert.equal(t.inv.credit,credit-100*Number(wounded));
  checkExit(wounded?1:2,wounded?1:2)
 }
 t.actions.reset();depart();arrive();
 const found=t.s.objects.find(o=>o.type==='Radar-A');
 found.seen=true;
 t.end('Выезд прерван');
 assert.equal(inbox().at(-2).marks.length,1);
 assert(!game.marsBrief().cards.some(c=>c.key==='Radar-A'));
 dom.closeWindow.click=()=>dom.closeWindow.onclick();
 FieldDesk.open('mars');
 Mars.open('map');
 assert.equal(game.tab(),'intel');assert.equal(game.menuMap().view().k,3);
 assert(!dom.window.open);game.back();
 console.log('MARS inbox, read state, radio gate, two returns, hunt isolation, fatal wound and reset OK');
 process.exit(0)
};
eval(setup+';('+runTest.toString()+')()');
