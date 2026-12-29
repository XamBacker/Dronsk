'use strict';
// Both renderers and existing saves use the same dispatches and coordinates.
const assert=require('node:assert/strict');
require('./Source/Rules');require('./Campaign');require('./Mars');
const dom={};
global.$=id=>dom[id]??={};
global.GAME=true;
const objects=['AA','AA','Radar-B','Radar-A','EW'].map((type,id)=>({
 type,id:String(id),sector:Math.min(id,3),group:0,active:true,seen:false,x:90+id*110,z:340
}));
let s={objects,trips:0,open:['radio1'],reports:[],clock:0};
const letters=()=>s.mars.messages,order=()=>letters().find(o=>o.kind==='order');
const brief=()=>Mars.briefing(s),report=()=>letters().filter(m=>m.kind==='report').at(-1);
let clicked;
global.DronGame={marsBrief:brief,mars:letters,marsCount:()=>Mars.count(letters()),
 readMars:id=>{letters().find(v=>v.id===id).read=true},ackBrief:()=>{s.mars.ack=s.mars.revision},
 intel:pin=>clicked=pin};
const stamp='Сутки 4 · 10:18';
function submit(run={}){
 s.trips++;
 Mars.submit(s,run,{},'',false,stamp);
 assert.equal(letters().at(-1).ref,report().id);
 assert.equal(letters().at(-1).body,'✅')
}
function destroy(...targets){
 for(const i of targets){const o=s.objects[i];o.active=false;o.destroyedAt=[o.x,o.z]}
}
Mars.start(s,stamp);Mars.open();
assert.equal($('windowTitle').textContent,'Банан');
const noop=()=>{},text=[];
Mars.draw({g:{stroke:noop,beginPath:noop,moveTo:noop,lineTo:noop},box:noop,
 text:v=>text.push(v),paragraph:noop,go:noop,buttons:[],exitDesk:noop,images:new Map(),art:noop});
assert(text.includes('Банан'));assert(!text.includes('МАРС'));
const id=order().id;
s.objects[2].seen=true;
destroy(0,1);submit();
assert.match(brief().cards[0].body,/Неопознанный объект ×2/);
assert.match(order().body,/❗ Неопознанный объект · X/);
assert.doesNotMatch(order().body,/РЛС|Радар|Прикрыть штурм/);
assert.equal(order().marks.length,3); // two destroyed launchers, one visible radar
Mars.open('1');Mars.open('pin2');assert.deepEqual(clicked,order().marks[2]);
Mars.event(s,'avia',stamp);Mars.event(s,'art',stamp);
assert.match(order().body,/Радар ПВО/);assert.match(order().body,/Контрбатарейная РЛС/);
submit({lostVehicles:[0],supportLog:{details:[
 {key:'avia',fail:true},{key:'art',hit:true},{key:'art',fail:false,hit:false},{key:'art',fail:true}
]}});
const out=report();
assert.deepEqual(out.supportLosses,{avia:1,art:1});
assert.match(out.body,/Потери · Пикап, Самолёт, Артиллерийская батарея/);
assert.match(out.body,/Артиллерия · попаданий 1 · промахов 1 · потерь 1/);
const original=out.body;
delete s.mars.stage;delete out.supportLosses;
out.body=out.body.replace('Пикап, Самолёт, Артиллерийская батарея','Пикап');
Mars.start(s,stamp);Mars.start(s,stamp);
assert.equal(out.body,original);assert.deepEqual(out.supportLosses,{avia:1,art:1});
submit({supportLog:{details:[{key:'art',hit:false,fail:false}]}});
assert.match(report().body,/Потери · нет/);assert.deepEqual(report().supportLosses,{avia:0,art:0});
destroy(2,3);s.assaultReady=true;submit();
assert.match(order().body,/^❗ Прикрыть штурм Дронска/);
assert.equal(order().id,id);assert.equal(order().body.match(/❗/g).length,1);
assert.match(report().body,/приказ на штурм/);assert.doesNotMatch(report().body,/выполнена/);
assert.match(brief().cards[0].body,/с крыши пикапа/);assert.equal(brief().focus,'town');
Mars.open('2');Mars.open('summary');assert.match(Mars.current().card.status,/Штурм/);
const revision=s.mars.revision;
s=JSON.parse(JSON.stringify(s));Mars.start(s,stamp);Mars.updateBrief(s,stamp);
assert.equal(s.mars.revision,revision);assert.equal(order().id,id);
s.won=true;
submit({assault:true,launches:17,hits:15,destroyedVehicles:[1,1],lostVehicles:[0,0]});
assert.equal(report().used.drone,0);assert(report().assault);
assert.match(report().body,/Штурм · Сутки 4/);
assert.match(report().body,/Задача выполнена. Дронск взят/);
assert.match(report().body,/17 \/ 15/);assert.match(report().body,/Внедорожник ×2/);
assert.match(report().body,/Потери · Пикап ×2/);assert.doesNotMatch(report().body,/Расход · дронов/);
assert.match(order().body,/✅ Дронск взят/);assert.doesNotMatch(order().body,/❗/);
assert.equal(letters().filter(m=>m.kind==='order').length,1);
console.log('MARS profile, undisclosed radar objectives, typed support losses, assault readiness, victory and saved orders OK');
