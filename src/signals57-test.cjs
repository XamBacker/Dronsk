'use strict';
// Seek the same airborne signals as the final sortie, with no simulation ticks
// between renders. Check geometry, both particle paths and actual pixels.
const fs=require('node:fs'),assert=require('node:assert/strict');
const p=require('./world-env.cjs');
for(const f of ['Source/Rules','Source/Sky','DronWorld','DronTraffic','RideAvoidance',
                'AssaultAtlas','AssaultLogistics','AssaultFlow'])require('./'+f);
eval(fs.readFileSync('AssaultRoads.js','utf8').replace('return {step,cars,draw,kill,bank,',
 'return {signal,signals,resolve,step,cars,draw,kill,bank,'));
eval(fs.readFileSync('DronRender.js','utf8').replace('G.DronRender={create','G.DronRender={billboards,view,create'));
const w=DronWorld.build(p,{box(){},quad(){},tri(){}});
let seed=1751;
Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
const r=AssaultRoads.create(p,w,null,DronTraffic.create(p,w,null,true),{bank:'north'});
const c={x:225,y:4,z:312};
r.signal({c},'red');
c.x+=50;
const frame=(age,cam=null)=>{
 for(const q of r.signals)q.age=age;
 const out=[];AssaultRoads.drawSignals(out,cam,r.signals);
 return out
};
const head=t=>frame(t).find(q=>q.plume==='signalRed');
const start=seed;
assert.equal(head(0).x,225);
assert.equal(head(0).y,6.9);
assert.equal(head(1.45).y,79);
assert(head(.8).y>60);
const pulses=[];
for(let i=0;i<190;i++){
 const t=i*.05,q=head(t);
 assert(q.alpha>0&&q.alpha<=1&&q.scale>0);
 if(i){
  const dy=q.y-head(t-.05).y;
  assert(i<=29?dy>0:dy<0&&dy>-.18,'ascent or descent discontinuity')
 }
 if(t>=2&&t<=7)pulses.push(q.alpha)
}
assert(Math.max(...pulses)-Math.min(...pulses)>.3);
assert(head(9.4).alpha<.01&&head(9.4).y>48);
assert.deepEqual(frame(9.5),[]);
assert.deepEqual(frame(.8,{x:1800,z:1000}),[]);
const early=frame(1.12);
assert.equal(early.filter(q=>q.plume==='signalRed').length,1);
assert(early.every(q=>!q.tail));
const trail=early.filter(q=>q.plume==='signalSmoke');
assert(trail.length>20&&trail.length<=42);
for(let i=0;i<trail.length;i++){
 const a=trail[i],b=trail[i+1]||head(1.12);
 for(const k of ['x','y','z'])assert(Math.abs(a[k]+a['d'+k]-b[k])<1e-6);
 assert(a.alpha>=0&&a.alpha<=1&&a.scale>0&&a.scale<2);
 if(i+1<trail.length)assert.equal(a.flowEnd,b.flow)
}
assert(trail[0].scale>trail.at(-1).scale&&trail[0].alpha<trail.at(-1).alpha);
assert(frame(2.5).some(q=>q.plume==='signalSmoke'));
assert.equal(frame(4.2).length,1);
assert.deepEqual(early,frame(1.12),'seeking must not move the trail');
assert.equal(seed,start,'rendering changed gameplay random sequence');
for(const dist of [60,220,420]){
 const v=DronRender.view({x:225,y:39,z:312+dist,fov:1.32},1.6);
 const gpu=DronRender.billboards(early,v),cpu=DronRender.billboards(early,v,true);
 for(const list of [gpu,cpu]){
  assert.equal(list.filter(e=>e.t===1.6).length,1);
  assert(list.every(e=>Object.values(e).every(Number.isFinite)))
 }
 const strips=gpu.filter(e=>e.t===5);
 assert.equal(strips.length,trail.length);
 assert.equal(strips.filter(e=>e.endAlpha!=null).length,trail.length-1);
 assert(cpu.some(e=>e.t===1.4));
 assert(cpu.length<=24*trail.length+1)
}
r.signal({c},'green');r.signal({c:{...c,x:185}},'white');
const stars=frame(3.2).filter(q=>q.plume!=='signalSmoke');
assert.equal(new Set(stars.map(e=>e.power)).size,3);
r.resolve(6.31);assert.equal(r.signals.length,0);
// Render the actual software lens with a centred signal and no sky geometry.
global.DronWorld={build(){return {floor:()=>0}}};
let data;
const width=497,height=321;
const ctx={
 createImageData(w,h){return {width:w,height:h,data:new Uint8ClampedArray(w*h*4)}},
 putImageData(img){data=img.data}
};
const scene=DronRender.create({width,height,getContext(){return ctx}}, {}, {software:true,adaptive:false});
const cam={x:0,y:75,z:70,fov:.92,hour:1,time:31,optic:0};
function draw(items){
 scene.draw(cam,items,[]);
 return Buffer.from(data)
}
const base=draw([]);
for(const q of stars){
 const lit=draw([{...q,x:0,y:75,z:0}]);
 function energy(x,y){
  const i=((160+y)*width+248+x)*4;
  return Math.max(...[0,1,2].map(k=>lit[i+k]-base[i+k]))
 }
 assert(energy(0,0)>105);
 assert(energy(11,-1)>energy(10,5)+18,'missing long ray');
 assert(energy(7,6)>energy(9,3)+6,'missing diagonal ray');
 assert.equal(energy(30,0),0)
}
console.log('Signals: 75 m apex at 1.45 s, 9.5 s lifetime, independent pulses, stable ribbons and star pixels OK.');
