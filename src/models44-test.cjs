'use strict';
// Exercise the same bundled meshes that feed Contact, the two eyes and replays.
const fs=require('node:fs'),assert=require('node:assert/strict'),read=f=>fs.readFileSync(f,'utf8');
require('./Campaign');
eval(read('DronFleet.js')
 .replace('/*FLEETSRC*/',()=>read('FleetSource.js'))
 .replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')())
 .replace('/*VITOKBRIDGE*/',()=>read('FlightBridge.txt'))
 .replace('G.DronFleet={create,','G.DronFleet={window,Salvage,Race,create,'));
const fleet=DronFleet.create(require('./geo.json'));
const world={floor:()=>2,roof:()=>7,hit:()=>false,road:()=>2},audio={play(){},update(){}};
const motion=DronFleet.flightBridge(world,audio,fleet);
function extent(items){
 let n=0,w=0,h=0,l=0,base=Infinity,paint=0;
 for(const {mesh:m,x=0,y=0,z=0} of items){
  assert(m.length&&m.length%18===0&&m.every(Number.isFinite));
  n+=m.length/18;
  for(let j=0;j<m.length;j+=6){
   w=Math.max(w,Math.abs(m[j]+x));h=Math.max(h,m[j+1]+y);l=Math.max(l,Math.abs(m[j+2]+z));
   base=Math.min(base,m[j+1]+y);
   if(m[j+3]===255&&m[j+4]===255&&m[j+5]===255)paint++;
  }
 }
 assert(base>=-.02&&base<.03);
 return {n,w:w*2,h,l:l*2,paint}
}
const fits=(a,b)=>Math.abs(a-b)<.13;
for(const kind of [9,10]){
 const [w,h,l]=DronFleet.window.vehicleSize[kind];
 const q={x:0,y:0,z:0,kind,yaw:0,speed:13,wheelTurn:0,wheelTravel:0};
 assert(!DronFleet.Race.regular.includes(kind));
 assert(!DronFleet.Salvage.groundTypes.includes(kind));
 const draw=dist=>{const out=[];fleet.draw(out,q,dist,0);return out};
 const close=draw(8),far=draw(60),a=extent(close),b=extent(far);
 for(const box of [a,b])assert(fits(box.w,w)&&fits(box.h,h)&&fits(box.l,l)&&box.paint>0);
 assert(a.n<4000&&b.n<a.n*.6);
 assert.equal(close.length,kind===9?17:7);assert.equal(far.length,1);
 q.wheelTravel=1.1;
 const moved=draw(10);
 assert(moved.every((part,i)=>part.mesh===close[i].mesh));
 assert(moved.slice(1).every((part,i)=>part.pitch!==close[i+1].pitch));
 const burnt=fleet.remnant(q),remains=extent([{mesh:burnt}]);
 assert(remains.h<a.h&&remains.paint===0&&burnt!==close[0].mesh);
 assert(fits(remains.h,DronFleet.Salvage.sizes[kind][1]));
 // Make actual contact, render both playback angles, settle and reuse.
 Object.assign(q,{x:701,y:2,z:650,boosted:true});
 const r={cruise:65,home:{x:701,y:2.25,z:690},hits:0,t:0,total:0,
  traffic:{cars:[q]},cam:{x:701,y:2.25,z:690,yaw:0,pitch:0},pack:{load:0},wrecks:[]};
 motion.begin(r);r.pilot.show=null;
 function step(){r.t+=1/60;r.total+=1/60;return motion.step(r,1/60,()=>{},false)}
 for(let i=0;i<99;i++)step();
 r.pilot.pos={x:q.x,y:1.55,z:q.z+16};r.look.yaw=0;r.pilot.yaw=Math.PI;
 let c;for(let i=0;i<95&&!c;i++)c=step();
 assert.equal(c?.car,q);assert(!c.guard);
 const wreck=motion.crash(r,q);
 for(const angle of [0,1])for(const offset of [-.25,.84]){
  motion.play(r,r.clip.contact+offset,angle);
  const items=[];motion.drawPlayback(items,r);
  assert.equal(items.some(i=>i.mesh===close[0].mesh),offset<0);
  assert(items.every(i=>[i.x,i.y,i.z,i.yaw].every(Number.isFinite)))
 }
 motion.settle(r);
 assert([wreck.x,wreck.y,wreck.z,wreck.yaw].every(Number.isFinite));
 assert.equal(fleet.remnant(wreck),burnt)
}
assert.notEqual(fleet.remnant({kind:9}),fleet.remnant({kind:10}));
assert.equal(fleet.wreck,fleet.remnant({kind:null}));
assert(extent([{mesh:fleet.wreck}]).h<1.4);
// Check the real draw pass at each stage of the same campaign site.
const game=read('DronGame.js'),start=game.indexOf('function drawScene('),stop=game.indexOf('function rideInstruments(',start);
assert(start>0&&stop>start);
const C=Campaign,run={cam:{x:10,y:14,z:10},motion,air:{step(){}},traffic:{cars:[]},blasts:[],total:99,mode:'flight',wrecks:[]};
const p={},s={objects:[]},renderItems=[],renderLights=[],renderer={draw(){}},drawHUD=()=>{},DronShock={select(){}};
const drawScene=eval('('+game.slice(start,stop).trim()+'\n)');
for(const type of ['AA','EW','Radar-A','Radar-B']){
 const site={type,x:11,z:12,active:false,destroyedAt:[10,13]};
 const shot={items:[],lights:[],result:{hit:site},point:{x:10,y:2,z:13},impact:1,t:.5};
 s.objects=[site];run.cinema=shot;
 drawScene(.01);assert.equal(renderItems.length,1);assert.equal(renderItems[0].mesh,fleet.object(type));
 shot.t=1;drawScene(.01);
 assert.equal(renderItems.length,1);assert.equal(renderItems[0].mesh,fleet.wreck);
 assert.equal(renderItems[0].y,type==='EW'||type==='Radar-B'?7:2);
 delete run.cinema;
 run.wrecks=[{x:10,y:2,z:13,kind:null,birth:0}];drawScene(.01);
 assert.equal(renderItems.length,1);assert.equal(renderItems[0].z,13);
 site.active=true;site.destroyedAt=null;
 drawScene(.01);assert.equal(renderItems.length,1);assert.equal(renderItems[0].mesh,fleet.object(type));
 assert.equal(renderItems[0].z,12)
}
console.log('Two mobile vehicle models, axles, LODs, hits and replays, distinct wrecks, four tripod sites and restoration OK');
