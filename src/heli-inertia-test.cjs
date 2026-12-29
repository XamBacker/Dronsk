'use strict';
// Check contact velocity, camera-independent settling and both secondary
// explosions on the actual Vitok replay adapter and the observer camera.
const fs=require('node:fs'),assert=require('node:assert/strict');
eval(fs.readFileSync('DronFleet.js','utf8')
 .replace('/*FLEETSRC*/',()=>fs.readFileSync('FleetSource.js','utf8'))
 .replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')())
 .replace('/*VITOKBRIDGE*/',()=>fs.readFileSync('FlightBridge.txt','utf8')));
require('./DronCinema');
const fleet=DronFleet.create(require('./geo.json')),floor=2;
const world={hit:(_x,y)=>y<=floor,roof:()=>floor,floor:()=>floor,road:()=>floor};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const near=(x,y,e=.001)=>assert(Math.abs(x-y)<e,x+' != '+y);
// Every rotor must turn in its own plane and stay attached to the hub.
for(const [yaw,pitch,roll] of [[.7,0,0],[-.75,.2,-.34],[1.2,-.07,1.56]]){
 const q={kind:8,x:701,z:650,y:12,yaw,pitch,roll};
 const {sin,cos}=Math;
 function body(x,y,z){
  const u=x*cos(roll)-y*sin(roll),v=x*sin(roll)+y*cos(roll),w=z*cos(pitch)+v*sin(pitch);
  return [u*cos(yaw)-w*sin(yaw),v*cos(pitch)-z*sin(pitch),u*sin(yaw)+w*cos(yaw)]
 }
 for(const t of [0,.079,1.127]){
  const items=[];fleet.draw(items,q,0,t);
  const [,main,tail]=items;
  assert.equal(main.mesh,fleet.rotor);
  function check(part,offset,columns){
   const center=body(...offset);
   [part.x-q.x,part.y-q.y,part.z-q.z].forEach((v,i)=>near(v,center[i],1e-8));
   columns.flat().forEach((v,i)=>near(part.matrix[i],v,1e-8))
  }
  const a=t*25,b=t*38;
  check(main,[0,5.25,.36],[body(cos(a),0,sin(a)),body(0,1,0),body(-sin(a),0,cos(a))]);
  check(tail,[.46,5.17,12.24],[body(1,0,0),body(0,cos(b),sin(b)),body(0,-sin(b),cos(b))])
 }
}
function bottom(q){
 const mesh=fleet.remnant({kind:8});
 let y=Infinity;
 for(let i=0;i<mesh.length;i+=6)y=Math.min(y,mesh[i]*Math.sin(q.roll)+mesh[i+1]*Math.cos(q.roll));
 return q.y+y
}
for(const sign of [-1,1]){
 const c={x:100,z:200,yaw:.7,worldY:41,roll:.13*sign,speed:17};
 const d=DronFleet.heliFall(c,world),touch=d.pose(d.time),end=d.pose(d.time+2.2);
 const dt=.00001;
 near(distance(c,d.pose(dt))/dt,c.speed);near(d.pose(0).roll,c.roll);
 assert(distance(c,touch)>43&&distance(touch,end)>6);
 assert(distance(touch,d.pose(d.time-dt))<.001);
 assert(Math.abs(d.pose(d.time-dt).y-touch.y)<.001);
 near(end.roll,sign*Math.PI/2);near(bottom(end),floor,.02);
 assert.deepEqual(end,d.pose(60));
 let prev=touch;
 for(let i=1;i<=180;i++){
  const q=d.pose(d.time+i/90);
  assert(Math.abs(q.roll-prev.roll)<.05&&distance(q,prev)<.2,'discontinuous ground motion');
  if(i%4===0)assert(bottom(q)>floor-.04,'rolled through terrain');
  prev=q
 }
 const still=DronFleet.heliFall({...c,speed:0,worldY:floor+.24},world);
 assert(!still.tip);near(still.pose(4).roll,0);near(distance(still.pose(4),c),0);
 const roof=DronFleet.heliFall(c,{...world,hit:(_x,y)=>y<=12});
 assert(!roof.settled&&roof.contact.y>=12-.01);
}
let reference;
for(const hz of [24,30,60,90]){
 const events=[];
 const shot=DronCinema.escort({},world,fleet,{play:(k,p)=>{if(k==='blast')events.push({...p})}},
  {vr:hz>30,hour:11},{x:430,z:370,yaw:.62},hz>30);
 let start,finish,prev,peak=0;
 while(shot.t<shot.duration){
  shot.step(1/hz);
  const a=shot.heli||shot.items.find(q=>q.main);
  if(prev&&shot.t<shot.landing){
   const speed=distance(prev,a)*hz;
   assert(speed>13.7&&speed<17.6,'speed spike at separation '+speed)
  }
  if(shot.t>=shot.landing){
   start??=a;peak=Math.max(peak,Math.abs(a.roll));finish=a;
   assert(distance(shot.lights[0]||events[1],events[1])<.001,'flash moved with sliding wreck')
  }
  prev=a
 }
 assert.equal(events.length,2);
 assert(distance(events[0],events[1])>65&&distance(events[1],events[0])<69);
 assert(distance(start,finish)>6.4);near(bottom(finish),floor,.02);
 near(Math.abs(finish.roll),Math.PI/2);assert(peak>1.63,'missing damped rebound');
 if(reference)assert.deepEqual(finish,reference);
 reference=finish
}
// Exercise normal free-hunt footage with a moving helicopter, then
// seek and skip the clip. Touchdown should never rewind the wreck.
for(const skip of [false,true]){
 const m=DronFleet.flightBridge(world,{play(){}},fleet);
 const q={kind:8,x:701,z:650,yaw:0,y:12,speed:13};
 const r={cruise:65,home:{x:701,y:2.25,z:690},hits:0,t:0,total:0,
  traffic:{cars:[q]},cam:{x:701,y:2.25,z:690,yaw:0,pitch:0},pack:{load:2},wrecks:[]};
 m.begin(r);r.pilot.show=null;
 function step(move){r.t+=1/60;r.total+=1/60;return m.step(r,1/60,dt=>{if(move){q.z-=q.speed*dt;q.pitch=.003*(q.z-650);q.roll=-.005*(q.z-650)}},false)}
 for(let i=0;i<99;i++)step(false);
 r.pilot.pos={x:q.x,y:11.8,z:q.z+10};r.look.yaw=0;r.pilot.yaw=Math.PI;
 let contact;for(let i=0;i<100&&!contact;i++)contact=step(true);
 assert.equal(contact?.car,q);
 const w=m.crash(r,q),clip=r.clip,at=clip.drop.contact,final=clip.drop.body;
 assert(distance(at,q)>16&&distance(final,at)>5);
 const last=r.total;let blast=0,airFrames=0;
 if(!skip)for(let i=0;i<clip.total;i+=.02){
  if(m.play(r,i,1))blast++;
  const p=r.playback.cars.air;
  if(r.playback.age<0&&p&&p.z<650){
   near(p.pitch,.003*(p.z-650),1e-8);near(p.roll,-.005*(p.z-650),1e-8);airFrames++
  }
  if(r.cam.blast?.touchdown)near(distance(r.cam.blast,at),0)
 }
 if(!skip){assert.equal(blast,1);assert(airFrames>1,'missing moving air poses')}
 m.settle(r);assert.equal(r.total,last);assert(w.impacted&&w.fragments.length===3);
 near(distance(w,final),0);near(Math.abs(w.roll),Math.PI/2);near(bottom(w),floor,.02);
 const pos={...w};m.wreckPose(w,5);assert.deepEqual(w,pos)
}
console.log('Helicopter inertia, supported roll, rooftop, 24–90 Hz, observer and normal replay, repeat/skip OK');
