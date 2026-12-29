'use strict';
// Observe exported positions, including last-stage drift and roll. The
// separation oracle must not use the game's own right-of-way prediction.
const assert=require('node:assert/strict'),p=require('./world-env.cjs');
for(const n of ['Source/Rules','DronTraffic','DronWorld','Campaign'])require('./'+n);
const {abs,min,sin,cos,hypot}=Math;
const sizes=[[2.02,5.32],[2.10,4.84],[2.06,4.48],[2.78,8.44],[2.70,7.84],[3.04,7.04]];
const edge=p.edges.find(a=>!a.i&&!a.site).id;
const flat={road:()=>0,floor:()=>0,hit:()=>false,lakeDepth:()=>0};
let seed=991;Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
function separate(a,b){
 const x=b.x-a.x,z=b.z-a.z;
 if(abs(a.y-b.y)>3.9||x*x+z*z>121)return;
 const [w,l]=sizes[a.kind],[W,L]=sizes[b.kind],A=a.yaw,B=b.yaw;
 const c=abs(cos(A-B)),s=abs(sin(A-B));
 const clear=(yaw,d,e)=>abs(x*cos(yaw)+z*sin(yaw))>=d/2||abs(x*sin(yaw)-z*cos(yaw))>=e/2;
 assert(clear(A,w+W*c+L*s,l+L*c+W*s)||clear(B,W+w*c+l*s,L+l*c+w*s),'overlap at '+[a.x,a.z,b.x,b.z])
}
function make(kind,friendly,a,b){
 const route={points:[a,b],ids:[edge],times:[0,17.5],seconds:17.5,total:245};
 return {id:friendly?2:1,kind,friendly,age:0,speed:14,yaw:Math.atan2(b[0]-a[0],a[1]-b[1]),
  x:a[0],y:0,z:a[1],route,phase:0,wheelTravel:0,wheelTurn:0,roll:0,pitch:0,jam:false,cage:kind===5}
}
let encounters=0;
for(const type of ['cross','parallel','head'])for(const kind of sizes.keys())for(const hz of [24,60,90])
 for(const side of type==='head'?[1]:[-1,1])for(const allyFirst of [true,false]){
 seed=991;
 const net=DronTraffic.create(p,flat,null,true),enemy=make(kind,false,[320,400],[565,400]);
 const ally=type==='cross'?make(kind,true,[400,400-side*80],[400,400+side*165]):
  type==='head'?make(kind,true,[480,400],[235,400]):make(kind,true,[320,400+side*12],[565,400+side*12]);
 net.cars.push(...(allyFirst?[ally,enemy]:[enemy,ally]));
 let a=0,b=0;
 for(let i=1;i<=16*hz;i++){
  net.update(1/hz,null);
  assert(net.cars.includes(enemy)&&net.cars.includes(ally));
  separate(ally,enemy);
  if(!a&&enemy.s>=80)a=i;
  if(!b&&ally.s>=80)b=i;
  if(type==='parallel')assert(min(ally.speed,enemy.speed)>.5,'false stop');
  if(a&&b&&min(ally.s,enemy.s)>100)break
 }
 assert(a&&b&&min(ally.s,enemy.s)>100,'blocked '+[type,kind,hz,side,allyFirst]);
 if(type!=='parallel')assert(a<b,'enemy must clear the junction first');
 encounters++
}
const world=DronWorld.build(p,{tri(){},quad(){},box(){},original(){}});
let pairs=0;
for(let gate=0;gate<p.gids.length;gate++){
 seed=91319+gate*317;
 const net=DronTraffic.create(p,world,null,true),state=Campaign.fresh(p);
 for(const o of state.objects.slice(0,2)){
  const c=net.cargo(o,o.type,o.id,gate);
  if(!c)continue; // deferral is allowed if no second route is available
  o.active=false;o.delivery={age:0,route:c.route,gate:c.gate}
 }
 assert(net.cars.length>0&&net.cars[0].gate===gate);
 if(net.cars.length<2)continue;
 const [a,b]=net.cars;
 assert.notEqual(a.gate,b.gate);separate(a,b);pairs++;
 let arrived=0;
 for(let n=0;n<320*30&&net.cars.length;n++){
  if(net.cars.length===2)separate(...net.cars);
  if(n===51*30){
   const old=net.cars.slice();Campaign.snapshot(state,net);
   net.cars.length=0;Campaign.resume(state,net);
   for(const c of old){
    const q=net.cars.find(o=>o.objectId===c.objectId);
    assert(q&&hypot(q.x-c.x,q.z-c.z)<.02,'saved truck moved')
   }
  }
  for(const c of net.update(1/30,null)){assert(c.age>=200);arrived++}
 }
 assert.equal(arrived,2,'stalled freight '+gate)
}
assert(pairs>=6);console.log({encounters,pairs});
