'use strict';
// Exercise the shipping HTML. The UI, controller, map and save state run
// unchanged. Supply fixed die rolls only after the confirmation tap.
const fs=require('node:fs');
const harness=fs.readFileSync('cinema-test.cjs','utf8');
const env=harness.split('// Submit every frame')[0]+harness.slice(harness.indexOf('const menu=()=>'),harness.indexOf('function runCase('));
const run=()=>{
 dom.goOps.onclick();start(false,false);
 const s=t.s,r=t.r,pvo=s.objects.filter(v=>v.type==='AA'),[e1,a1,art,e2,a2,radar]=s.objects;
 const original=Campaign.support;
 let calls=0;
 function check(o,key,seen,die,expected){
  o.seen=seen;
  press('support');press(key);
  const pin=seen?Campaign.ring(o):o;
  const map=dom.planMap;
  map.getBoundingClientRect=()=>({left:0,top:0,width:900,height:900});
  const e={pointerId:1,clientX:pin.x,clientY:pin.z,type:'pointerup'};
  map.onpointerdown(e);map.onpointerup(e);
  press('strike');assert(!menu().includes('%'));assert.equal(menu().includes('Без отметки'),!seen);
  Campaign.support=(s,inv,k,x,z,_,time)=>{calls++;let i=0;return original(s,inv,k,x,z,()=>i++ ? die : .99,time)};
  press('confirmStrike');Campaign.support=original;
  const c=r.cinema;
  assert(c);assert.equal(c.result.marked,seen);assert.equal(!!c.result.hit,expected);assert.equal(!o.active,expected);
  if(expected){
   assert.equal(c.result.hit,o);assert.equal(c.point.x,o.x);assert.equal(c.point.z,o.z);
   if(o.type==='Radar-B')assert(c.point.y>15);
  }else{
   assert(c.result.miss&&!c.result.fail);
   assert(Math.hypot(pin.x-c.point.x,pin.z-c.point.z)>45);
   if(!seen)assert.equal(c.result.subject,null)
  }
  tick(16);if(!s.assaultReady)debrief()
 }
 check(e1,'art',false,.94,false);
 check(e1,'art',true,.25,true);
 check(art,'avia',true,.99,true);
 check(e2,'avia',true,.99,true);
 // Both daily budgets are now exhausted. Continue this map test on a new day.
 FieldDesk.setDay(FieldDesk.getDay()+1);
 check(a1,'art',true,.99,true);
 assert(!s.won);
 check(radar,'art',true,.24,false);
 check(radar,'avia',true,.25,true);
 check(a2,'avia',true,.99,true);
 assert(!s.won&&s.assaultReady&&pvo.every(v=>!v.active)&&!art.active&&!radar.active&&!t.r);
 const tomorrow=(s.gameMinute||0)+1440;
 for(const key of ['art','avia']){
  assert(Campaign.supportLeft(s,key,tomorrow)>0);
  assert.equal(Campaign.support(s,t.inv,key,a2.x,a2.z,Math.random,tomorrow),null)
 }
 assert.equal(calls,8);assert.equal(r.hits,6);assert.equal(s.kills,6);
 assert.equal(r.supportLog.hit,6);assert.equal(r.supportLog.miss,2);
 const log=s.mars.messages.at(-2).body;
 assert.match(log,/Авиация · попаданий 4/);
 assert.match(log,/Артиллерия · попаданий 2 · промахов 2/);
 assert.equal(s.mars.messages.at(-2).supportLog.details.length,8);
 assert.equal(s.mars.messages.at(-1).body,'✅');
 assert.match(log,/приказ на штурм/);
 assert(!s.mars.messages.some(m=>m.body.includes('Задача выполнена')));
 console.log('Map selection, marked and unmarked misses, all six objects, assault unlock and MARS report verified.')
};
eval(env+';('+run.toString()+')()');
FieldDesk.leave()
