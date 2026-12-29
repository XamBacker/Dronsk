'use strict';
// Pixel statistics over actual generated geometry, with no external canvas dependency.
const assert=require('node:assert/strict'),fs=require('node:fs');
const p=require('./world-env.cjs');
require('./Source/Sky');require('./DronWorld');require('./DronShock');require('./DronRender');
eval(fs.readFileSync('DronFleet.js','utf8')
 .replace('/*FLEETSRC*/',()=>fs.readFileSync('FleetSource.js','utf8'))
 .replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')())
 .replace('/*VITOKBRIDGE*/',()=>fs.readFileSync('FlightBridge.txt','utf8')));
const width=304,height=170;
let frame;
const canvas={width,height,getContext(){
 return {
  createImageData(w,h){return {width:w,height:h,data:new Uint8ClampedArray(w*h*4)}},
  putImageData(u){frame=u}
 }
}};
const scene=DronRender.create(canvas,p,{software:true,adaptive:false});
const fleet=DronFleet.create(require('./geo.json'));
DronFleet.flightBridge(scene.world,{play(){}},fleet);
const sample=(cam,optic,hour=1,items=[])=>{
 scene.draw({...cam,hour,optic,grain:.05,time:1},items);
 const {data}=frame;
 let n=0,s=0,s2=0,l=255,h=0,clipped=0;
 for(let i=0;i<data.length;i+=4){
  const g=data[i+(optic===3?2:1)];
  if(optic===2)assert(data[i]===g&&g===data[i+2],'colour leak in thermal image');
  s+=g;s2+=g*g;n++;l=Math.min(l,g);h=Math.max(h,g);
  if(g===255)clipped++
 }
 const value={mean:Math.round(s/n),dev:Math.round(Math.sqrt(s2/n-(s/n)**2)),l,h,clipped};
 return value
};
const cam={x:95,z:219,y:scene.world.floor(95,219)+3,yaw:1.3,pitch:.04,fov:1.04};
const day=sample(cam,0,13),dark=sample(cam,0),tube=sample(cam,1),rose=sample(cam,3),grey=sample(cam,2);
assert(dark.mean>5&&dark.mean<29&&dark.mean<day.mean*.26);
assert(tube.mean>dark.mean*4&&rose.mean>dark.mean*4&&Math.abs(rose.mean/tube.mean-1)<.18);
assert(grey.mean>65&&grey.mean<143&&grey.dev>9);
const e=p.edges.filter(e=>e.i<=1&&e.w>78&&Math.min(...e.a,...e.b)>40&&Math.max(...e.a,...e.b)<850)[2];
const [x,z]=Geo.mix(e.a,e.b,.5),y=scene.world.road(x,z,e.id),yaw=Math.atan2(e.b[0]-e.a[0],e.a[1]-e.b[1]),u=yaw+2.48,d=8;
const cars=[];
fleet.draw(cars,{x,y,z,kind:5,yaw,friendly:false,jam:false,pan:-1.23},d,12,[]);
const truck={x:x-Math.sin(u)*d,z:z+Math.cos(u)*d,y:y+2.4,yaw:u,pitch:Math.atan2(1.37-2.4,d),fov:.725};
const mobile=sample(truck,2,1,cars);
let warm=0,tones=new Set();
for(let i=0;i<frame.data.length;i+=4)if(frame.data[i]>162){warm++;tones.add(frame.data[i])}
assert(warm>width*height*.06&&tones.size>28,'mobile objects need highlight detail');
assert(mobile.clipped<.003*warm,'clipping on bright metal');
const above={x:387,z:452,y:295,yaw:1.5,pitch:-1.282,fov:.6,cinema:true};
const air=sample(above,2);
assert(air.dev>8&&air.h-air.l>88,'lost detail at altitude');
const cloud={x:474,z:446,y:scene.world.floor(474,446),span:158,seed:42};
const blast=sample({...above,shock:{cloud,t:.34}},2);
const smoke=sample({...above,shock:{cloud,t:1.97},vr:true},2);
assert(blast.h>air.h&&blast.dev>air.dev,'no flash over city');
assert(smoke.dev>7,'VR smoke lost contrast');
const effects=sample({...above,fov:.17},2,1,['dust','exhaust','fire','glow','smoke'].map((plume,i)=>({...cloud,z:cloud.z+11*(i-2),plume,scale:7,alpha:1})));
assert(effects.h>180);
console.log({day,dark,tube,rose,grey,mobile,tones:tones.size,air,blast,smoke,effects});
scene.dispose();
