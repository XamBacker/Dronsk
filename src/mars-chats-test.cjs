'use strict';
const assert=require('node:assert/strict');
const dom={};
global.$=id=>dom[id]??={};
global.GAME=true;
require('./Mars');
const stamp='Сутки 4 · 10:18';
const s={trips:0,objects:[{id:1,type:'AA',active:true},{id:2,type:'AA',active:true},{id:3,type:'Radar-A',active:true}]};
Mars.start(s,stamp);
const mail=s.mars,letters=mail.messages,unread=()=>Mars.count(letters);
global.DronGame={
 mars:()=>letters,marsCount:unread,readMars:id=>{letters.find(v=>v.id===id).read=true},
 marsBrief:()=>Mars.briefing(s),ackBrief:()=>{mail.ack=mail.revision}
};
const html=()=>$('pane').innerHTML;
function layout(){
 // Native fallback uses exactly the same controls as the tablet. Test the
 // full footprint, including the longest outgoing report with every link.
 const buttons=[],g={beginPath(){},moveTo(){},lineTo(){},stroke(){}};
 const noop=()=>{};
 Mars.draw({g,box:noop,text:noop,paragraph:noop,go:noop,buttons,exitDesk:noop,images:new Map(),art:noop});
 assert.doesNotMatch(html(),/<aside\b/,'the scene positions all asides above other content');
 assert.equal(buttons.length,1+[...html().matchAll(/<button[^>]*>/g)].filter(m=>!m[0].includes('disabled')).length+
  Number($('winBar').innerHTML.includes('mars-unread')));
 for(const a of buttons){
  assert(Math.hypot(Math.abs(a.x)+a.w/2,Math.abs(a.y)+a.h/2)<400,a.id+' clipped by lens');
  if(/^marsPin/.test(a.id))assert(Math.abs(a.y)<170&&Math.abs(a.x)<25);
  else assert(a.y===0&&Math.abs(a.x)>300||Math.abs(a.y)>190&&Math.abs(a.x)<230,'inside chat '+a.id);
  for(const b of buttons)if(a!==b)assert(Math.abs(a.x-b.x)>(a.w+b.w)/2||Math.abs(a.y-b.y)>(a.h+b.h)/2,a.id+' overlaps '+b.id)
 }
}
Mars.open();layout();
for(const name of ['Командир','Сводка','Штаб','Maverick86','NakedGun'])assert(html().includes(name));
assert.equal(html().match(/class="msSeal"/g).length,3);
assert.equal(html().match(/class="msRow/g).length,5);
assert(html().includes('10:18'));
assert.equal(unread(),1);
for(const i of [2,3,4]){
 Mars.open(String(i));layout();assert.equal(Mars.current().group,i);assert.match(html(),/Пока нет сообщений/);
 Mars.open('refresh');assert.equal(Mars.current().group,i);
 assert.equal(letters.length,2);assert.equal(unread(),1)
}
Mars.open('unread');assert.equal(Mars.current().group,1);assert.equal(unread(),0);
const run={
 consumed:{drone:4,kit:1,ration:2},launches:4,hits:3,score:900,
 result:{kind:'wound'},woundCause:'Удар дрона по пикапу',lostGear:'Радиостанция Р-5',
 supportLog:{details:[
  {key:'avia',fail:false,hit:true,target:'ПВО'},
  {key:'art',fail:false,hit:false,target:'Объект'},
  {key:'avia',fail:true,hit:false,target:'Объект'},
  {key:'art',fail:true,hit:false,target:'Объект'}
 ]}
};
s.trips++;s.objects[1].seen=s.objects[2].seen=true;
s.objects[1].x=0;s.objects[1].z=-12;s.objects[2].x=12;s.objects[2].z=-31;
Mars.submit(s,run,{},'Ранение',false,stamp);
Mars.open();
const {out,m,parts}=Mars.current();
assert.equal(m.from,'Командир');assert.equal(m.body,'✅');assert.equal(m.ref,out.id);
assert.deepEqual(out.used,run.consumed);assert.equal(out.marks.length,2);
assert.doesNotMatch(out.body,/радар|РЛС|РЭБ/i);
for(const phrase of ['аптечек 1','Ранен · удар дрона по пикапу',run.lostGear,'Авиация · попаданий 1 · потерь 1','Артиллерия · промахов 1 · потерь 1','Вскрыто · Установка ПВО, Неопознанный объект'])
 assert(out.body.includes(phrase),phrase);
assert(parts.length>1);assert.equal(parts.flatMap(t=>t.split('\n')).filter(v=>!v.includes(' · X ')).join(' ').replace(/\s+/g,' '),out.body.replace(/\s+/g,' '));
for(const part of parts){
 layout();
 for(const line of part.split('\n'))for(const text of line.split(' · '))assert(html().includes(text),text);assert.match(html(),/class="msMsg out"/);
 assert.doesNotMatch(html(),/class="msMsg in"/);assert.match(html(),/msAck.*✅/);assert.doesNotMatch(html(),/data-go="mars-(map|mark)"/);
 assert.equal((html().match(/data-go="mars-pin\d+"/g)||[]).length,part.split(' · X ').length-1);
 Mars.open('part')
}
assert.equal(Mars.current().part,0);
Mars.open('part');assert.match(html(),/data-go="mars-pin1"/);Mars.open('summary');assert(Mars.current().card);
s.trips++;Mars.submit(s,{launches:1,consumed:{drone:1}}, {},'Возврат',false,stamp);Mars.open('2');
assert.equal(Mars.current().m.body,'✅');
assert.match(Mars.current().out.body,/Вскрыто · нет/);assert.doesNotMatch(Mars.current().out.body,/Артиллерия|Авиация/);
console.log('MARS contacts, verification, empty chats, statements, reports, support results, disabled disclosure, linked pages OK');
