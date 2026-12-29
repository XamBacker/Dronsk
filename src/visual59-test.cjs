'use strict';
// Use the actual first-person sprites and the same drawing call as both eyes.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {createCanvas:create}=require(process.env.D?process.env.D+'/@napi-rs/canvas':'@napi-rs/canvas');
for(const module of ['Source/Sky','Source/Stage','DronVolley','DronAir'])require('./'+module);
const game=fs.readFileSync('DronGame.js','utf8');
const paint=new Function('create','weaponData',game.slice(game.indexOf('function paintGun('),
 game.indexOf('function smoke('))+';return paintGun')(create,
 key=>require('./'+{ak:'AK',shotgun:'MP153',saiga:'Saiga'}[key]+'.cjs')());
global.document={createElement:()=>create(1,1)};
const w=640,h=560,frame=create(w,h),g=frame.getContext('2d');
const preview=process.argv[2]&&create(5*296,3*256);
const times=[undefined,13,19.5,23,23];
for(let weapon=0;weapon<3;weapon++){
 const gun=paint(weapon),cam={fov:1.04,vr:true},r={cam,pack:{weapon},gun};
 DronVolley.reset(r);r.ready=1;
 const pixels=eye=>{
  g.clearRect(0,0,w,h);DronVolley.draw(g,r,w,h,1,eye);
  return g.getImageData(0,0,w,h).data
 };
 let original;
 const mean=times.map((hour,n)=>{
  cam.hour=hour;cam.optic=+(n===4);
  const a=pixels(-.5),buffer=gun.shaded;
  assert.deepEqual(pixels(.5),a);assert.equal(gun.shaded,buffer);
  assert.equal(g.globalCompositeOperation,'source-over');
  original??=a;
  if(n===1)assert.deepEqual(a,original,'Daylight must use the original weapon');
  let sum=0,count=0;
  for(let i=0;i<a.length;i+=4){
   assert(Math.abs(a[i+3]-original[i+3])<=1,'Weapon coverage changed');
   if(a[i+3]!==255)continue;
   sum+=.3*a[i]+.6*a[i+1]+.1*a[i+2];count++
  }
  assert(count>1000);
  if(preview){
   const ctx=preview.getContext('2d'),x=n*296,y=weapon*256;
   ctx.fillStyle=['#9caaa8','#9caaa8','#885446','#1c273f','#288741'][n];
   ctx.fillRect(x,y,296,256);
   ctx.drawImage(frame,344,304,296,256,x,y,296,256)
  }
  return sum/count
 });
 const [base,day,sunset,dark,nv]=mean;
 assert.equal(day,base);
 assert(sunset<day*.65&&sunset>day*.4&&dark<sunset*.5&&dark>3);
 assert(nv<base*.9&&nv>dark*2);
 cam.hour=13;cam.optic=0;cam.vr=false;
 const buffer=gun.shaded,p=pixels(0);assert.equal(buffer,gun.shaded);
 cam.vr=true;assert.deepEqual(pixels(.5),p);
 console.log('Weapon',weapon,'original/day/dusk/night/NV',mean.map(n=>n.toFixed(1)))
}
if(preview)fs.writeFileSync(process.argv[2],preview.toBuffer('image/png'));
// Time consecutive world positions, including the mobile target overflight.
const fleet={cruise:{},delta:{}},cam={x:415,y:3,z:600,yaw:0};
for(const hz of [30,60,90])for(const mobile of [false,true]){
 const air=DronAir.create({size:900},{floor:()=>0},fleet);
 const car={kind:9,speed:0,salvoCycle:2,salvoTime:0,x:415,y:0,z:601,yaw:0};
 const last={},samples={cruise:0,delta:0};
 for(let i=0;i<hz*(mobile?1.2:80);i++){
  const scene=[];car.salvoTime=i/hz;
  air.step(1/hz,[],scene,[],cam,mobile?[car]:[]);
  for(const item of scene){
   const tag=item.mesh===fleet.cruise?'cruise':item.mesh===fleet.delta?'delta':null;
   if(!tag)continue;
   const prev=last[tag];
   if(prev&&prev.frame===i-1){
    const speed=Math.hypot(item.x-prev.x,item.z-prev.z)*hz;
    assert(Math.abs(speed-(tag==='cruise'?43*1.5:32))<1e-7);
    samples[tag]++
   }
   last[tag]={frame:i,x:item.x,z:item.z}
  }
 }
 assert(samples.cruise>=hz-1);if(!mobile)assert(samples.delta>hz*10)
}
console.log('Cruise 64.5 m/s, delta 32 m/s. 30/60/90 Hz.');
