'use strict';
// Regression for the repeated reverse / standstill drift and the jump
// when a new wreck forces a route to change while the vehicle is moving.
const assert=require('node:assert/strict');
const p=require('./world-env.cjs');
for(const f of ['Source/Rules','DronWorld','DronTraffic','RideAvoidance','AssaultAtlas','AssaultRoads'])require('./'+f);
const world=DronWorld.build(p,{box(){},quad(){},tri(){}});
for(const bank of ['north','south']){
 let seed=bank==='north'?1751:3502;
 Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
 const traffic=DronTraffic.create(p,world,null,true);
 traffic.wrecks=(p.blockade||[]).map(w=>({...w,y:world.floor(w.x,w.z)}));
 const roads=AssaultRoads.create(p,world,null,traffic,{bank,onKill(a){
  traffic.wrecks.push({x:a.x,y:a.y,z:a.z,yaw:a.yaw,kind:a.kind,edgeId:a.edgeId})
 }});
 const last=new Map(),moving=[0,0],total=[0,0],dt=.08;
 const truck=roads.pickup;
 let t=0,next=80,cover=0,longest=0,frames=0;
 for(;!roads.done&&!roads.failed&&t<1200;t+=dt){
  roads.step(dt,truck);
  for(const c of [...roads.cars,truck]){
   const {x,y,z,yaw,s,speed}=c;
   assert(Number.isFinite(x+y+z+yaw+s+speed));
   const q=last.get(c);
   if(q){
    const ds=s-q.s,d=Math.hypot(x-q.x,z-q.z);
    const angle=Math.atan2(Math.sin(yaw-q.yaw),Math.cos(yaw-q.yaw));
    const heavy=c.kind===5||c.kind===7;
    assert(ds>=0,'odometer went backwards');
    if(c.backing){
     assert(c.disengaging||!c.friendly&&heavy&&['park','back'].includes(c.action),'uncommanded reverse');
     assert((x-q.x)*Math.sin(yaw)-(z-q.z)*Math.cos(yaw)<0,'reverse must move aft')
    }
    assert(d<=1.30*ds+1e-6&&d<dt*17,'stationary slide or jump');
    assert(Math.abs(angle)<=dt*1.75+1e-6,'instant vehicle rotation');
    // Defenders hold position in cover. Measure patrols and allied columns.
    if(c!==truck&&(c.friendly||!heavy)&&t>40&&t<180){
     total[+c.friendly]++;
     if(d>dt) moving[+c.friendly]++
    }
    frames++
   }
   last.set(c,{x,z,s,yaw})
  }
  const {x,y,z}=truck;
  cover=world.roof(x,z)>y+2.55||world.pipeCover(x,y+2.55,z)?cover+dt:0;
  longest=Math.max(longest,cover);
  if(t>=next){
   const distance=c=>Math.hypot(c.x-x,c.z-z);
   const foe=roads.cars.filter(c=>!c.friendly).sort((a,b)=>distance(a)-distance(b))[0];
   if(foe)roads.kill(foe);
   next+=80
  }
 }
 assert(roads.done&&!roads.failed&&longest<7);
 const percent=moving.map((n,i)=>Math.round(n*100/total[i]));
 assert(percent.every(n=>n>50));
 console.log(bank,{seconds:Math.round(t),frames,movingPercent:percent,longestCover:longest.toFixed(2)})
}
