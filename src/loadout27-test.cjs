/* Exercise the tablet, mission and flight state in the actual Android page. */
'use strict';
const fs=require('node:fs'),h=fs.readFileSync('cinema-test.cjs','utf8');
const setup=h.split('// Submit every frame')[0].replace(' inv,actions,simulate,drawScene',' inv,actions,score,simulate,drawScene')
 +h.slice(h.indexOf('const menu=()=>'),h.indexOf('function debrief('));
const runTest=()=>{
 const select=go=>dom.window.onclick({target:{closest:()=>({dataset:{go}})}});
 const d=FieldDesk;
 const profile=()=>JSON.parse(storage.get('dron.city.v1.career'));
 function playFree(load){
  press('flyFree');raf(16);raf(32);
  assert(t.r.hunt);assert.equal(t.r.pack.load,load);assert.equal(t.r.duration,90);
  assert.equal(t.r.cruise,65);assert.equal(t.r.pack.video,2);assert.equal(t.r.pack.cam,1);
  t.pause();press('leave');assert(!t.r);press('close')
 }
 function go(){
  dom.goOps.onclick();press('depart');raf(16);raf(32);enterBed();
  t.finish('На месте запуска','arrive',false);tick(1.3);press('launch')
 }
 function defeat(reason){
  assert(t.s.lost&&profile().run.lost);assert(dom.mission.open&&dom.dismiss.classList.contains('hide'));
  assert.match(menu(),/Операция проиграна/);assert.match(menu(),reason);assert.match(menu(),/Начать сначала/);
  assert.deepEqual([...menu().matchAll(/data-cmd="([^"]+)"/g)].map(m=>m[1]),['reset']);
  assert.equal(game.mars().at(-1).body,'✅');
  assert.equal(game.mars().at(-2).kind,'report');
  assert.match(game.mars().at(-2).body,/Ранен/);
  game.back();assert(dom.mission.open);press('reset');
  assert(!t.s.lost&&t.inv.drone===5&&t.inv.credit===2400&&t.s.open.length===1&&Campaign.hasRadio(t.s));
  game.back();assert(!dom.mission.open)
 }
 const order=[['load',1,1],['load',2,1],['frame',1,1],['cell',2,1],['video',2,1],['cam',1,1]];
 Object.assign(t.inv,{credit:25_599,view:0,sound:0});
 assert(!game.buy(order));assert.equal(t.inv.credit,25_599);assert.deepEqual(t.s.open,['radio1']);
 t.inv.credit++;
 assert(game.buy(order));assert.equal(t.inv.credit,0);
 d.open('master');select('set-load-1');select('set-frame-0');select('apply');
 assert.equal(t.inv.load,1);assert.equal(profile().huntGear.frame,0);
 dom.goHunt.onclick();playFree(1);
 t.inv.drone=1;t.inv.credit=0;go();
 assert.equal(t.inv.drone,0);assert(!t.s.lost);game.persist();assert(!t.s.lost);
 t.score(100);t.end('Вернулся');assert(!t.s.lost);assert(game.buy('drone',1));
 assert.equal(t.inv.credit,0);assert(!t.s.lost);
 t.inv.credit=199;go();t.inv.kit=1;
 t.finish('Ранение','wound',false);tick(3);
 assert.equal(t.inv.credit,99);defeat(/Дроны закончились/);
 d.open('master');assert(!d.panel().available('load',2));select('cancel');
 dom.goHunt.onclick();press('huntGear');assert(d.panel().huntOnly);
 select('set-load-2');select('apply');assert.equal(t.inv.load,0);
 playFree(2);assert.equal(t.inv.load,0);assert.equal(profile().huntGear.load,2);
 go();t.inv.kit=0;assert(t.inv.drone>0);t.finish('Ранение','wound',false);tick(3);
 defeat(/не было аптечки/);
 console.log('Tablet loadouts, hunt unlocks, last-flight income, costs and both mandatory restarts OK');
 process.exit(0)
};
eval(setup+';('+runTest.toString()+')()')
