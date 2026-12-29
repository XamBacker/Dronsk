// The observer and both replay cameras sample this one trajectory in
// seconds. Coordinates are absolute, with Vitok yaw zero along +Z.
const HeliFall=(()=>{
 const {sin,cos,hypot,min,max,abs,PI,exp,expm1}=Math;
 const sat=x=>min(1,max(0,x)),ease=x=>(x=sat(x),x*x*(3-2*x));
 // The bent blades on the hulk fold against the sides. The lower rails
 // support the wreck throughout the roll, including the last rebound.
 function support(bank){
  const c=cos(bank),s=abs(sin(bank));
  return max(0,1.87*s-(c>0?.03:2.86)*c)
 }
 function plan(c,world,climb=0){
  const speed=max(0,c.speed||0),fx=sin(c.yaw),fz=cos(c.yaw);
  const height=max(0,c.worldY-world.floor(c.x,c.z));
  const amount=sat(height/13),sign=Math.sign(c.roll||sin(c.yaw*3+.4))||1;
  const bank=sign*amount*(.24+.19*sat(speed/18));
  const turn=sign*amount*.82;
  const ground=(x,z)=>world.floor(x,z)+(world.lakeDepth?.(x,z)||0);
  const distance=t=>-speed*expm1(-.046*t)/.046;
  const vertical=t=>c.worldY+t*(climb-4.9*t);
  // Locate the first surface along the actual incoming course. Don't
  // displace the wreck sideways in mid-air to find a clear patch of land.
  function intersects(t){
   const d=distance(t),x=c.x+fx*d,z=c.z+fz*d,y=vertical(t)-support(bank);
   return y<=ground(x,z)||world.hit?.(x,y,z)
  }
  let time=0;
  while(time<9&&!intersects(time))time+=1/60;
  let lo=max(0,time-1/60);
  for(let i=0;i<10;i++){
   const t=(lo+time)*.5;
   if(intersects(t))time=t;else lo=t
  }
  time=max(.001,time);
  const reach=distance(time),x=c.x+fx*reach,z=c.z+fz*reach;
  const floor=world.floor(x,z),y=max(ground(x,z),vertical(time)-support(bank));
  const contact={x,y,z,yaw:c.yaw+turn};
  const v=speed*exp(-.046*time),descending=max(0,9.8*time-climb);
  const hard=sat((v+descending*.25-3)/16);
  const tip=v+descending*.25>11&&height>1.3;
  const finalBank=tip?sign*PI/2:0;
  // A hard contact dissipates most of the forward velocity; the rest
  // slides under friction. A slow or stationary helicopter stays upright.
  const length=v*(.28+hard*.22),span=.88+.35*hard;
  const finalTurn=sign*hard*.23;
  const onGround=y-floor<.15;
  function location(k){
   const d=k*length;
   return {x:x+fx*d,z:z+fz*d}
  }
  let clear=0;
  if(onGround&&length>.01){
   const steps=Math.ceil(length/.33);
   let last=y;
   for(let i=1;i<=steps;i++){
    const p=location(i/steps),level=ground(p.x,p.z);
    if(abs(level-last)>.18||world.hit?.(p.x,level+.44,p.z)||
      world.hit?.(p.x+fz*1.3,level+.84,p.z-fx*1.3)||
      world.hit?.(p.x-fz*1.3,level+.84,p.z+fx*1.3))break;
    clear=i/steps;last=level
   }
  }
  const end=location(clear),slideTime=span*max(.001,clear);
  const body={...end,y:0,yaw:contact.yaw+finalTurn,type:8,lower:false,wreck:true,scored:true,smoke:.8};
  function pose(age){
   if(age<time){
    const t=max(0,age),u=t/time,k=ease(u),d=distance(t);
    return {x:c.x+fx*d,y:vertical(t),z:c.z+fz*d,yaw:c.yaw+turn*k,
     pitch:(c.pitch||0)*(1-k)-.22*amount*sin(PI*u),
     roll:(c.roll||0)*(1-k)+bank*k,speed:speed*exp(-.046*t)}
   }
   const t=age-time,u=sat(t/slideTime),k=u*(2-u);
   const p=location(k*clear),s=sat(t/.68),spring=max(0,t-.68);
   const settle=exp(-5*spring)*sin(13*spring)*(1-ease((spring-.45)/.42));
   const roll=bank+(finalBank-bank)*ease(s)+sign*hard*(tip?.16:.06)*settle;
   const bounce=hard*(.32*sin(PI*sat(t/.35))+.075*sin(PI*sat((t-.35)/.2)));
   const base=clear?ground(p.x,p.z)+(y-ground(x,z))*(1-k):y;
   return {...p,y:base+support(roll)+bounce,yaw:contact.yaw+finalTurn*ease(t/span),
    pitch:0,roll,speed:clear?2*length/span*(1-u):0}
  }
  return {time,contact,body,pose,sign,amount,tip,ground:y,height:y-floor,settled:onGround}
 }
 return {plan,support}
})();
