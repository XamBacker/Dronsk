'use strict';
// Run with node victory47-test.cjs. Use the renderer's actual camera axes
// to check coverage of the map on a phone and in each headset viewport.
const assert=require('node:assert/strict');
require('./Layouts.js');
require('./DronRender.js');
require('./Victory.js');
const city=plans[0];
const landmarks=[
 ...city.labels,
 ...city.sites.filter(q=>['plant','works','station','mine','spoil','cargo','elevator','hangars','radio','construction'].includes(q.type))
              .map(q=>[q.x,q.y,q.name]),
 [...city.dam,'плотина']
];
const basic={destroyed:{},allied:{},purchased:{},lost:{}};
const long={...basic,destroyed:Object.fromEntries(Array.from({length:75},(_,i)=>['Тип '+i,i+1]))};
for(const stats of [basic,long])for(const vr of [false,true]){
 const hour=vr?23:9,s={trips:4,stats},save=JSON.stringify(s);
 const film=DronVictory.create(s,[],vr,hour),dt=1/30;
 const c=film.cam,bearing=c.yaw;
 const seen=new Set(),sweep=[];
 assert(film.duration>=60);
 for(let i=0;i<Math.floor(film.duration/dt);i++){
  const prev={...c};
  assert(!film.step(dt));
  assert.equal(c.cinema,true);assert.equal(c.vr,vr);assert.equal(c.hour,hour);
  assert.equal(c.roll,0);assert.equal(c.optic,vr?2:0);
  assert(c.y>225&&c.y<290&&c.pitch<-.65&&c.pitch>-1.1);
  assert(Math.abs(c.yaw-prev.yaw)<dt*.1);
  assert(Math.hypot(c.x-prev.x,c.y-prev.y,c.z-prev.z)<dt*36);
  // Reconstruct the centre of rotation under the sightline.
  const length=(c.y-11)/Math.tan(-c.pitch);
  const x=c.x+length*Math.sin(c.yaw),z=c.z-length*Math.cos(c.yaw);
  const before=sweep.at(-1);
  if(before)assert(Math.hypot(x-before.x,z-before.z)<dt*32);
  sweep.push({x,z});
  if(film.t<1||film.t>film.duration-1.2)continue;
  for(const [lx,lz,name] of landmarks){
   const q=DronRender.project(c,vr?8/9:16/9,lx,10,lz);
   if(q&&q.d<430&&Math.max(Math.abs(q.u-.5),Math.abs(q.v-.5))<.43)seen.add(name)
  }
 }
 for(const [,,name] of landmarks)assert(seen.has(name),'Missed '+name);
 for(const key of ['x','z']){
  const values=sweep.map(p=>p[key]);
  assert(Math.max(...values)-Math.min(...values)>480);
 }
 assert(Math.abs(bearing-c.yaw-2*Math.PI)<.004);
 assert(Math.hypot(sweep.at(-1).x-city.dam[0],sweep.at(-1).z-city.dam[1])<20);
 assert(film.step(dt*2));
 assert.equal(save,JSON.stringify(s));
}
// Capture the draw calls in local eye coordinates. Check HUD placement and
// the minute rollover without requiring a browser or a canvas dependency.
for(const [W,H,vr] of [[844,390,false],[390,844,false],[1440,760,true]]){
 const film=DronVictory.create({trips:1,stats:basic},[],vr,vr?21.5:9.25);
 const eyes=vr?2:1,scale=Math.min(W/eyes,H)/640;
 const labels=[],noop=()=>{};
 let centre;
 const g={setTransform:noop,clearRect:noop,save:noop,restore:noop,scale:noop,
  createRadialGradient:()=>({addColorStop:noop}),fillRect:noop,beginPath:noop,
  moveTo:noop,lineTo:noop,stroke:noop,arc:noop,fill:noop,
  translate(x,y){centre=x;assert.equal(y,H/2)},
  fillText(text,x,y,width){labels.push({text,x,y,width,centre})}
 };
 for(const [dt,time] of [[10.25,'00:10.2'],[51,'01:01.2']]){
  assert(!film.step(dt));labels.length=0;film.paint(g,W,H);
  for(let eye=0;eye<eyes;eye++){
   const at=labels.filter(l=>l.centre===(eye+.5)*W/eyes);
   const find=text=>at.find(l=>l.text===text);
   const board=find('БОРТ 07 / '+(vr?'ТЕПЛО':'ДЕНЬ'));
   const clock=find((vr?'21:30':'09:15')+'  '+Math.round(film.cam.y)+' М');
   const mode=find('НАБЛЮДЕНИЕ'),timer=find(time);
   assert(board&&clock&&mode&&timer);
   assert(board.x+board.width<clock.x-clock.width);
   assert(mode.x+mode.width<timer.x-timer.width);
   assert.equal(find('Дронск взят').x,0);
   for(const l of [board,clock,mode,timer]){
    assert(Math.abs(l.x)*scale<W/eyes/2&&Math.abs(l.y)*scale<H/2);
    if(vr)assert(Math.hypot(l.x,l.y)<251)
   }
  }
 }
}
console.log('Credits observer HUD, day, night, VR, short and long campaigns, smooth orbit and '+landmarks.length+' locations OK');
