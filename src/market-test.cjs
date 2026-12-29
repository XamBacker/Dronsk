'use strict';
// Local script. Run from the project directory with node market-test.cjs.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
require('./Campaign');
const C=Campaign;
const baseline=()=>({run:{open:[]},unlocked:{},hangar:[]});
const equipment=()=>({credit:2400,drone:5,ration:1,kit:2,bag:0,frame:0,cam:0,night:0,weapon:0,load:0,car:0,cell:0,video:0});
const c=baseline(),inv=equipment();
function rejects(order){
 const before=JSON.stringify({c,inv});
 assert.equal(C.buy(c,inv,order),false);
 assert.equal(JSON.stringify({c,inv}),before);
}
rejects([['bag',1,1]]);
inv.credit=13_380; // Keep invalid-order tests independent of their total price.
rejects([]);rejects([['drone',1,1]]);rejects([['kit',1,2]]);
rejects([['ration',1,2],['bag',1,1]]);
rejects([['frame',1,1],['frame',1,1]]);rejects([['cell',3,1]]);rejects([['night',1,2]]);
rejects([['weapon',0,1]]);rejects([['foo',1,1]]);rejects([['night',1,1.5]]);
rejects([['sat',1,1],['video',2,1],['weapon',2,1],['cell',2,1],['frame',1,1]]);
const first=[['drone',1,2],['kit',1,1],['ration',1,1],['bag',1,1],['sat',1,1]];
assert(C.buy(c,inv,first));assert.equal(inv.credit,9580);
assert.deepEqual([inv.drone,inv.kit,inv.ration,inv.bag],[7,3,2,1]);
assert(c.run.open.includes('sat'));assert(!c.hangar.includes('sat'));rejects(first);
assert(C.buy(c,inv,'weapon',2));assert.equal(inv.weapon,2);rejects([['weapon',2,1]]);
assert(C.buy(c,inv,'cell',2));assert(!c.run.open.includes('cell1'));assert.equal(inv.cell,2);
assert.equal(inv.credit,180);assert(!C.buy(c,inv,'weapon',1));
c.run=baseline().run;Object.assign(inv,equipment(),{weapon:2,cell:1});
C.sanitize(c,inv);assert.equal(c.unlocked.weapon,2);assert.equal(c.unlocked.cell,2);
assert.equal(inv.weapon,0);assert.equal(inv.cell,0);
rejects([['weapon',1,1]]);
inv.credit=8700;
assert(C.buy(c,inv,'weapon',1));assert.equal(c.unlocked.weapon,2);assert.equal(inv.credit,6200);
assert.deepEqual(c.run.open,['weapon1']);assert.equal(inv.weapon,1);
c.run.won=true;rejects([['frame',1,1]]);c.run.won=false;c.run.lost=true;rejects([['frame',1,1]]);
// A small DOM harness exercises the handlers on the live catalogue code
// and catches order/scroll regressions without a browser or external library.
function exercise(GAME){
 const storage=new Map(), profile=baseline();
 let session,field,items;
 function boot(){
  const nodes={};
  const get=id=>nodes[id]??=node();
  function node(){
   const slots={};
   return {dataset:{},style:{},classList:{add(){},remove(){},toggle(){}},
    showModal(){this.open=true},close(){this.open=false},scrollTop:0,
    replaceChildren(){this.innerHTML=''},querySelector:x=>slots[x]??=node(),
    addEventListener(){},setAttribute(){},getContext(){return {drawImage(){}}},
    querySelectorAll(q){
     if(q==='[data-sku]')return items;
     return []
    },
    set innerHTML(html){
     this.html=html;
     if(html.includes('catalogGrid'))items=Array.from(html.matchAll(/data-sku="(\d+)"/g),found=>({...node(),dataset:{sku:found[1]}}))
    },get innerHTML(){return this.html||''}
   }
  }
  const context={window:node(),document:node(),$:get,drawIcon:()=>'',appImage:()=>'',create:()=>node(),GAME,Campaign:C,Horizon:{scenery(){return ''}},
   DronGame:GAME?{owned:()=>profile.run.open,buy:order=>{const ok=C.buy(profile,field.inventory(),order);if(ok)field.save();return ok},persist(){}}:null,
   localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},clearTimeout(){},setTimeout(){},cancelAnimationFrame(){}
  };
  vm.runInNewContext(fs.readFileSync('Desk.js','utf8'),context);
  field=context.FieldDesk;field.mount();
  const ui=get('window');
  session={get,pane:get('pane'),ui,click:id=>ui.onclick({target:{closest:()=>({dataset:{go:id}})}}),input:(k,v)=>ui.oninput({target:{dataset:{input:k},value:v}})}
 }
 boot();let {get,pane,click,input}=session;
 field.open('settings');assert(pane.innerHTML.includes('Открыто 0 из 14 улучшений'));
 click('equipment');assert(pane.innerHTML.includes('закрыто'));
 input('frame',1);click('apply');assert.equal(field.inventory().frame,0);
 field.open('market');assert.equal(items.length,18);
 const radio=field.panel().catalog.findIndex(p=>p.key==='radio');
 assert(radio!==-1&&field.panel().sections.find(s=>s.label==='Снаряжение').items.includes(radio));
 // This bare DOM omits TabletArt. The offline WebP is exercised by album-test.
 assert.match(pane.innerHTML,/class="packshot tone-radio"><svg/);
 const buy=get('winBar').querySelector('[data-go="buy"]');
 assert(buy.disabled);pane.scrollTop=405;
 assert.equal(field.inventory().credit,GAME?2400:50000);
 if(GAME){
  click('inc-3');assert(buy.disabled);
  assert.equal(get('cartNote').textContent,'Не хватает 400');
  click('empty');field.inventory().credit=9620;
 }
 click('inc-3');click('inc-0');click('inc-0');click('inc-4');click('inc-1');
 assert.equal(get('cartTotal').innerHTML,field.money(9320));
 const start=field.inventory().credit,drones=field.inventory().drone;
 assert.equal(buy.disabled,false);click('buy');
 assert.equal(field.inventory().credit,start-9320);assert.equal(pane.scrollTop,405);
 assert.equal(field.inventory().drone,drones+2);
 assert.equal(field.inventory().frame,1);assert.equal(field.inventory().bag,1);
 for(const i of [3,4])assert(items[i].querySelector('.basketAction').innerHTML.includes('Нет в наличии'));
 click('inc-4');click('buy');assert.equal(field.inventory().credit,start-9320);
 for(const value of ['DroneLink','спутниковая карта']){
  session.ui.oninput({target:{id:'searchMarket',dataset:{},value}});
  const found=field.panel().catalog.filter((p,i)=>!items[i].hidden);
  assert.equal(found.length,1);assert.equal(found[0].key,'sat');
 }
 session.ui.oninput({target:{id:'searchMarket',dataset:{},value:'ПНВ'}});
 assert.equal(items.filter(x=>!x.hidden).length,1);
 field.open('master');input('frame',0);click('apply');assert.equal(field.inventory().frame,0);
 boot();field.open('master');session.input('frame',1);session.click('apply');
 assert.equal(field.inventory().frame,1);assert.equal(field.inventory().credit,start-9320);
 field.open('market');assert(items[4].querySelector('.basketAction').innerHTML.includes('Нет в наличии'));
 field.open('master');session.click('tab-1');assert.match(session.pane.innerHTML,/Рация Р-5.*Утрачена/);
 field.open('market');
 for (const [j,group] of field.panel().sections.entries()){
  session.click('group-'+j);
  for(const [index,sku] of group.items.entries()){
   assert.equal(items.filter(x=>!x.hidden).length,1);
   assert.equal(field.panel().shopIndex,index);
   assert(!items[sku].hidden);
   session.click('shopNext');
  }
  assert.equal(field.panel().shopIndex,0);
  session.click('shopPrev');assert.equal(field.panel().shopIndex,group.items.length-1)
 }
 session.click('group-1');
 const slider=session.pane.querySelector('.dmSingle');
 const down={button:0,target:{closest:()=>false},pointerId:6,clientX:240,clientY:100};
 slider.onpointerdown(down);slider.onpointerup({...down,clientX:143});
 assert.equal(field.panel().shopIndex,1);
 slider.onpointerdown(down);slider.onpointerup({...down,clientX:144,clientY:260});
 assert.equal(field.panel().shopIndex,1);
 while(field.panel().shopIndex<field.panel().shopItems.indexOf(radio))session.click('shopNext');
 assert(!items[radio].hidden);
 session.click('inc-'+radio);session.click('buy');
 assert.equal(field.inventory().radio,1);assert.equal(field.inventory().credit,start-9620);
 assert(items[radio].querySelector('.basketAction').innerHTML.includes('Нет в наличии'));
 boot();field.open('master');session.click('tab-1');assert.match(session.pane.innerHTML,/Рация Р-5.*На связи/);
 session.input('radio',0);session.click('apply');assert.equal(field.inventory().radio,1);
 field.open('market');assert(items[radio].querySelector('.basketAction').innerHTML.includes('Нет в наличии'));
 if(!GAME){session.click('demoReset');assert.equal(field.inventory().radio,0);assert.equal(field.inventory().credit,50000);assert.equal(field.inventory().frame,0)}
}
exercise(true);exercise(false);
console.log('18 items, radio ownership, order integrity, caps, locks, sold-out state, scroll, reset, hunt and workshop OK');
