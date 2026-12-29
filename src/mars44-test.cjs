'use strict';
// Exercise a real two-sector campaign, two independently timed requests,
// recovery, report snapshots and migration of a multi-order legacy inbox.
const assert=require('node:assert/strict');
require('./Source/Rules');require('./Campaign');require('./Mars');
const dom={};
global.$=id=>dom[id]??={};
global.avatar44=key=>'data:image/webp;base64,'+key;
global.GAME=true;
const objects=['EW','AA','Radar-A','AA','EW','Radar-B'].map((type,i)=>({
 type,id:String(i),sector:i<3?0:1,group:i<3?0:2,active:true,seen:false,x:135.71+72*i,z:605.04-25*i
}));
let s={objects,trips:0,open:['radio1'],reports:[],clock:0};
const letters=()=>s.mars.messages;
const orders=()=>letters().filter(m=>m.kind==='order');
const get=()=>orders()[0],personal=()=>letters().filter(m=>m.kind==='pilot'||m.kind==='gunner');
let clicked;
global.DronGame={marsBrief:()=>Mars.briefing(s),mars:letters,marsCount:()=>Mars.count(letters()),
 readMars:id=>{letters().find(v=>v.id===id).read=true},ackBrief:()=>{s.mars.ack=s.mars.revision},
 intel:pin=>clicked=pin,district:()=> 'Двор № 1'};
const stamp='Сутки 4 · 10:18',returned='Сутки 4 · 12:56',tomorrow='Сутки 5 · 12:12';
const text=()=>$('pane').innerHTML;
Mars.start(s,stamp);
const id=get().id;
assert.equal(get().body,'Район 1\n❗ Установка ПВО\nРайон 2\n❗ Установка ПВО');
assert(letters()[0].body.startsWith('Банан,'));
Mars.open('1');assert(get().read);assert.equal(Mars.current().marks.length,0);
s.trips++;Mars.requests(s,stamp);Mars.requests(s,stamp);
assert.deepEqual(personal().map(m=>m.from),['Maverick86','NakedGun']);
assert.match(personal()[0].body,/Банан.*Мобильная ПВО/);
assert.match(personal()[1].body,/Банан.*РСЗО/);
for(const [i,key] of ['maverick','nakedgun'].entries()){
 Mars.open(String(i+3));assert.equal(Mars.current().m,personal()[i]);assert(text().includes('base64,'+key));
}
const [ew,aa,site,a2,e2,air]=s.objects;
site.seen=air.seen=ew.seen=true;
Mars.updateBrief(s,stamp);assert(get().read);assert.deepEqual(get().marks,[]);
aa.seen=true;Mars.updateBrief(s,stamp);
assert.equal(get().id,id);assert(!get().read);assert.equal(get().marks.length,1);
const centre=Campaign.ring(aa);
assert.deepEqual(get().marks[0],[Math.round(centre.x),Math.round(centre.z)]);
assert.doesNotMatch(get().body,/РЭБ|РЛС|Радар/);
Mars.open('1');assert(!get().body.includes('135.71'));assert.match(text(),/msDistrict/);
Mars.open('map');assert.deepEqual(clicked,get().marks[0]);
Mars.event(s,'ew',stamp);assert.match(get().body,/❗ РЭБ ПВО · X/);
assert.doesNotMatch(get().body,/РЛС|Радар/);
Mars.event(s,'art',stamp,tomorrow);assert.match(get().body,/Контрбатарейная РЛС/);assert.doesNotMatch(get().body,/Радар ПВО/);
Mars.event(s,'avia',stamp,tomorrow);assert.match(get().body,/Радар ПВО/);
Campaign.damage(s,ew);Mars.updateBrief(s,returned);
assert.equal(get().id,id);assert.match(get().body,/✅ РЭБ ПВО · X 136 · Z 605/);
ew.x=774;ew.z=667;ew.delivery={};ew.seen=false;
Mars.updateBrief(s,returned);assert(!get().body.includes('774'));
ew.active=true;ew.delivery=null;ew.destroyedAt=null;
Mars.updateBrief(s,returned);assert.match(get().body,/❗ РЭБ ПВО\n/);assert(!get().body.includes('774'));
assert(!get().body.includes('136 · Z 605'));
for(const k of ['mobileAA','himars']){
 Mars.event(s,k,returned,tomorrow);
 Mars.event(s,k,returned,tomorrow);
}
assert.equal(personal().length,4);
for(const p of personal().slice(-2))assert.match(p.body,/12:12.*5/);
assert.doesNotMatch(JSON.stringify(Mars.briefing(s).cards),/РСЗО|Мобильная ПВО/i);
assert.doesNotMatch(get().body,/РСЗО|Мобильная ПВО/i);
s=JSON.parse(JSON.stringify(s));Mars.start(s,tomorrow);Mars.requests(s,tomorrow);assert.equal(personal().length,4);
for(const k of ['mobileAAReady','himarsReady']){Mars.event(s,k,tomorrow);Mars.event(s,k,tomorrow)}
assert.equal(personal().length,6);
Mars.submit(s,{departStamp:stamp,launches:5,hits:8,flightHits:3,lostVehicles:[0,0,1],destroyedVehicles:[9,10],
 lostGear:'Радиостанция Р-5',destroyedSites:[ew],foundSites:[{...ew,seen:true}],consumed:{drone:5,ration:1,kit:1},
 supportLog:{details:[{key:'avia',hit:true},{key:'art',fail:true}]}},{},'Ранение',false,returned);
assert.equal(orders().length,1);assert.equal(get().id,id);
const [out,ack]=letters().slice(-2);assert.equal(ack.body,'✅');assert.equal(ack.ref,out.id);
assert.match(out.from,/^Банан/);assert.match(out.body,/Выезд · Сутки 4 · 10:18/);
assert.match(out.body,/Вылетов \/ попаданий · 5 \/ 3/);
assert.match(out.body,/Потери · Радиостанция Р-5, Пикап ×2, Внедорожник/);
assert.match(out.body,/Вскрыто · РЭБ ПВО/);assert.match(out.body,/Уничтожено · РЭБ ПВО, Мобильная ПВО, РСЗО/);
Mars.open('2');assert.match(text(),/base64,banana/);assert.match(text(),/msAck.*✅/);assert.doesNotMatch(text(),/msMsg in/);
for(const part of Mars.current().parts)assert(part.split('\n').length<=9);
const old=s.mars;
delete old.version44;old.messages[0].body='Борт, задача.';out.from='Вы · Рапорт';ack.body='Принято.';
old.messages.push({...get(),id:++old.seq,order:99,stamp:tomorrow,read:false});
Mars.start(s,tomorrow);Mars.start(s,tomorrow);
assert.equal(orders().length,1);assert.equal(get().id,id);assert(!get().read);
assert.equal(ack.body,'✅');assert.equal(out.from,'Банан · Рапорт №01');
assert.equal(personal().length,6);assert(letters()[0].body.startsWith('Банан,'));
console.log('Single grouped objective, disclosed coordinates, restoration, private requests, report, emoji and save migration OK');
