// The reservoir, ford and train share an absolute water level.
// The bed is part of the continuous terrain grid. Nothing is placed over
// the road to simulate a puddle, so tyres follow the actual dipped grade.
(function(G){
'use strict';
const {min,max,sin,cos,abs,hypot}=Math;
const level=.74,clamp=x=>max(0,min(1,x)),smooth=x=>clamp(x)**2*(3-2*clamp(x));
// Measured sections of the inlet, reservoir, ford and southern brook.
// Along the approach to the dam the road crest separates the two water
// sheets. The outlet is lower and its banks meet the distant fields.
const outlet=-1.24;
const river=[
 [-368,108,124],[-364,109,125],[-360,108,124],[-356,105,121],
 [-352,102,117],[-348,98,113],[-344,95,111],[-340,91,107],
 [-336,89,105],[-332,88,103],[-328,87,102],[-324,89,103],
 [-320,91,104],[-316,92,106],[-312,92,105],[-308,91,104],
 [-304,90,103],[-300,89,102],[-296,88,103],[-292,86,103],
 [-288,84,102],[-284,85,101],[-280,87,95]
];
const bank=[
 [-284,42,90],[-280,36,98],[-276,33,106],
 [-272,32,109],[-268,34,111],[-264,38,111],[-260,43,113],
 [-256,45,114],[-252,46,113],[-248,47,110],[-244,49,108],
 [-240,52,106],[-236,57,107],[-232,63,105],
 [-228,70,108],[-224,69,111],[-220,70,113],[-216,70,112],
 [-212,72,109],[-208,76,108],[-204,80,105],[-200,84,108],
 [-196,87,108],[-192,91,107],[-188,93,108],[-184,94,109],
 [-180,96,109],[-176,98,111],[-172,97,111],[-168,96,111],
 [-164,95,111],[-160,94,112],[-156,96,110],[-152,98,109],
 [-148,100,107],[-144,99,105],[-140,98,104],[-136,99,105],
 [-132,100,105],[-128,98,105],[-124,97,103],[-120,95,101],
 [-116,93,99],[-112,92,99],[-108,93,98],[-104,95,95]
];
const pool=z=>level-3.16*clamp((z+148)/40);
// Each sheet emits only the cells whose corners clear the terrain.
// Retain that same sparse footprint for collision and altitude queries.
const wet=new Map();
function depth(x,z){
  if(x<24||x>132||z< -368||z>=-104)return 0;
  const water=wet.get((Math.floor(z/4)<<8)+Math.floor(x/4));
  return water?max(0,(water===river?outlet:pool(z))-Terrain.level(x,z)):0;
}
const crown=3.98,route=Race.streets[1];
let foundations=[];
function prepare(lots,reserve){
  function move(id,x,z,yaw,front){
    const a=lots[id];
    Object.assign(a,{x,z,yaw,front});
    reserve(x,z,hypot(a.w,a.d)*.5+.55);
    reserve(x-sin(yaw)*(a.d/2+5),z-cos(yaw)*(a.d/2+5),4.5);
  }
  move(66,32.5,-322.5,3.073,23.7);
  move(111,55.8,-309.8,3.073,17.67);
  // The old gatehouse sat directly in the new channel. Its yard now
  // fronts the same road, a little farther west of the spillway.
  move(12,72.6,-310,3.015,18.3);
  // Level the homes beside both watercourses. The road and the shore
  // otherwise pull opposite ends of each foundation to different grades.
  foundations=lots.filter(a=>a.x>26&&a.x<151&&a.z<-270)
    .map(a=>({a,height:a.x>48&&a.x<80?3.16:a.x>110&&a.x<125?2.36:null}));
  for(const [id,height] of [[36,4.62],[119,1.72],[120,2.38]])foundations.push({a:lots[id],height});
  for(let z=-284;z<=-235;z+=4)reserve(57,z,5.4);
}
// Arc length and signed offset from the same road the traffic follows.
const spine=route.segments.filter(q=>q.start+q.length>=112&&q.start<238);
function closest(x,z){
  let nearest=Infinity,s=0,u=0;
  for(const a of spine){
    const dx=x-a.x,dz=z-a.z,t=max(0,min(a.length,dx*a.dx+dz*a.dz));
    const d=(dx-t*a.dx)**2+(dz-t*a.dz)**2;
    if(d>=nearest)continue;
    nearest=d;s=a.start+t;u=dz*a.dx-dx*a.dz;
  }
  return {s,u};
}
// Use the very same chainage and cross-section as the concrete faces.
// A plant's radius includes any overhang of the crossed foliage cards.
const center=171,half=8.7,abutment=half+5.8,approach=138,exit=202;
function onDam(x,z,pad=0){
  if(x<40-pad||x>138+pad||z< -315-pad||z> -249+pad)return false;
  const {s,u}=closest(x,z);
  return abs(s-center)<=abutment+.48+pad&&abs(u)<=10.5+pad ||
         s>=approach-pad&&s<=exit+pad&&abs(u)<=5.6+pad;
}
function sculpt(grid,n,edge,step){
  wet.clear();
  const bed=new Uint8Array(grid.length);
  for(const rows of [river,bank]){
    const north=rows===river;
    for(const [z,l,r] of rows){
      const water=north?outlet:pool(z),brook=!north&&z>=-148;
      for(let x=Math.floor((l-20)/step)*step;x<=r+20;x+=step){
        const k=(z+edge)/step*n+(x+edge)/step;
        const rim=min(x-l,r-x,-104-z);
        const d=abs(z+188-(x-22)/6),shoal=1-smooth((d-6.7)/9);
        if(north ? z>-292&&closest(x,z).u>0 : z<-272&&closest(x,z).u<0)continue;
        if(rim>0){
          bed[k]=north?2:1;
          const depth=min(north?1.52:brook?.74:3.96,rim*(brook?.28:.49+.087*sin(x*.32-z*.18)));
          grid[k]=water-(depth*(1-shoal)+min(.21,rim*.073)*shoal);
        }else{
          // Roll gradually up into the existing hill beyond each shore.
          const slope=brook?.155:north?.235:(x<63&&z< -230?.16:.245)-.14*shoal;
          const dry=water+.055-rim*slope;
          const t=smooth((-rim-1.6)/(z>=-160?6:north?11:11.4));
          const natural=grid[k]+max(0,water+.14-grid[k])*(1-smooth((-rim-5)/13));
          grid[k]=dry*(1-t)+natural*t;
        }
      }
    }
  }
  // Fade the last section of the brook into a shallow marsh.
  for(let x=88;x<=104;x+=step){
    const k=(edge-100)/step*n+(x+edge)/step;
    grid[k]=max(grid[k],pool(-100)+.12);
  }
  // A continuous embankment, only faced with concrete at the sluices.
  // Grade samples between the two headwalls support the full lane width.
  for(let z=-344;z<=-228;z+=step)for(let x=28;x<=148;x+=step){
    const k=(z+edge)/step*n+(x+edge)/step;
    const {s,u}=closest(x,z);
    const f=smooth((s-102)/10)*smooth((231-s)/29);
    const gate=smooth((s-154)/7)*smooth((189-s)/7);
    const shoulder=u<0?1-smooth((-u-7.9)/(25-24*gate)):1-smooth((u-7.9)/(11.5-10.5*gate));
    const target=max(crown,crown+(s-203)*.084);
    grid[k]+=(target-grid[k])*f*shoulder;
  }
  // Protect existing foundations on the far shoulder of the approach.
  // Read a common datum under each house after fitting the road.
  for(const {a,height} of foundations){
    const c=cos(a.yaw),s=sin(a.yaw);
    const x0=step*Math.round(a.x/step),z0=step*Math.round(a.z/step);
    const datum=height??grid[(z0+edge)/step*n+(x0+edge)/step];
    const r=step*Math.ceil((hypot(a.w,a.d)*.5+10)/step);
    for(let z=z0-r;z<=z0+r;z+=step)for(let x=x0-r;x<=x0+r;x+=step){
      const dx=x-a.x,dz=z-a.z;
      const d=hypot(max(0,abs(dx*c-dz*s)-a.w*.5),max(0,abs(dx*s+dz*c)-a.d*.5));
      if(d>=7.4)continue;
      const k=(z+edge)/step*n+(x+edge)/step;
      if(!bed[k])grid[k]+=(datum-grid[k])*(1-smooth((d-4.1)/3.3));
    }
  }

  // A pair of narrow lanes curves around the end of the stream. Carry
  // the grade of the dry bank through that bend without a steep step.
  for(let z=-152;z<=-100;z+=step)for(let x=100;x<=132;x+=step){
    const k=(z+edge)/step*n+(x+edge)/step;
    if(bed[k])continue;
    const target=pool(z)+.43-.12*(x-110);
    const blend=smooth((z+152)/12)*smooth((-100-z)/12)*smooth((132-x)/12)*smooth((x-100)/12);
    grid[k]+=(target-grid[k])*blend;
  }

  // Encode each wet four-metre grid cell as a row plus an 8-bit column.
  // Every cell has an underwater vertex on at least one of its corners.
  for(const rows of [bank,river]){
    for(let i=0;i<rows.length-1;i++){
      const [z,l,r]=rows[i],[,L,R]=rows[i+1];
      for(let x=step*Math.floor((min(l,L)-2)/step);x<max(r,R)+2;x+=step){
        const front=rows===bank;
        if(front ? z<=-284&&closest(x+2,z+2).u<0 : z>=-292&&closest(x+2,z+2).u>0)continue;
        const k=(z+edge)/step*n+(x+edge)/step;
        const id=front?1:2;
        if(![k,k+1,k+n,k+n+1].some(v=>bed[v]===id&&grid[v]<(front?pool(v<k+n?z:z+step):outlet)))continue;
        wet.set((z/step<<8)+x/step,rows);
      }
    }
  }
  // Close the sheet against dry land even where an external valley dips
  // a few centimetres below the water plane along a diagonal edge.
  for(const [key,rows] of wet){
    const x=(key&255)*step,z=(key>>8)*step;
    const k=(z+edge)/step*n+(x+edge)/step;
    for(const i of [k,k+1,k+n,k+n+1]){
      if(!bed[i])grid[i]=max(grid[i],(rows===river?outlet:pool(i<k+n?z:z+step))+.012);
    }
  }
}
// Concrete spillway across the low bank. Work in absolute elevations so
// the cap, stoplogs and steel rail remain straight over the sloping toe.
function dam(m,world){
  const at=(x,y,z)=>[x,y-Terrain.level(x,z),z];
  const label='Плотина',rim=crown+.09;
  const metal='#50524e',rust='#7a5141',cap='#9d998b',dark='#383a36';
  const face=['#736d60','#888373','#7b776d','#858274','#756f65'];
  const line=(a,b,w,c,hit=false)=>{
    m.beam(...a,...b,w,c);
    if(hit)world.line(...a,...b,w*.5,label);
  };
  // Transverse webs and coping along the road bend. Road markings,
  // vehicles and the drone all use the same graded road.
  const path=(s,u,y)=>{
    const a={};route.sample(a,s);
    return at(a.x-u*cos(a.yaw),y,a.z+u*sin(a.yaw));
  };
  function span(a,b,base,height,w){
    const dx=b[0]-a[0],dz=b[2]-a[2],x=(a[0]+b[0])/2,z=(a[2]+b[2])/2;
    world.solid(...at(x,base+height*.5,z),w,height,hypot(dx,dz)+.035,label,Math.atan2(dx,dz));
  }
  // Three weathered steel gates, separated by piers supporting the road.
  // Both faces follow the curve, with the downstream apron set lower.
  for(const side of [1,-1]){
    const p=(s,u,y)=>path(s,side*u,y);
    const water=side>0?level:outlet;
    const toe=water-1.8;
    for(let i=0;i<5;i++){
      const s=center-half+(i-1)*5.8,t=s+5.8;
      const A=(u,y)=>p(s,u,y),B=(u,y)=>p(t,u,y);
      const strip=(u,y,v,h,c)=>m.quad(A(u,y),B(u,y),B(v,h),A(v,h),c);
      strip(4.34,rim,10.05,rim,face[(i+2)%5]);
      strip(4.4,rim,4.4,rim-.32,dark);
      strip(9.92,rim+.04,10.21,rim-.14,cap);
      strip(10.21,rim-.14,10.23,rim-.79,face[i]);
      strip(10.23,rim-.79,10.11,rim-.89,dark);
      strip(10.08,rim-.71,10.08,toe,dark);
      strip(5.05,rim+.43,5.05,rim+.69,metal);
      strip(5.05,rim+.69,5.22,rim+.69,cap);
      for(const h of [.48,1.08])line(A(9.5,rim+h),B(9.5,rim+h),.081,i%4?metal:rust);
      for(const u of [5.15,9.5]){
        for(const a of [s,s+2.9,t])line(p(a,u,rim),p(a,u,rim+(u<6?.69:1.11)),.154,cap);
        span(A(u,0),B(u,0),rim-.14,u<6?.83:1.24,.15);
      }
      for(const u of [5.6,7.7,9.55])span(A(u,0),B(u,0),toe,rim-toe,u===9.55?1.28:2.1);
      const panel=(a,b,u,y,v,h,c)=>m.quad(p(a,u,y),p(b,u,y),p(b,v,h),p(a,v,h),c);
      if(!i||i===4){
        strip(10.1,rim-.76,11.44,toe,face[i]);
        const end=i===0?s:t;
        const box=(u,h)=>p(end,u,h);
        m.quad(box(4.33,rim),box(10.18,rim),box(11.44,toe),box(4.33,toe),face[(i+1)%5]);
      }else{
        for(let j=0;j<7;j++){
          const h=rim-.91-j*.81;
          panel(s+.49,t-.49,10.18,h,10.18,h-.73,j%2?'#714634':'#6a402e');
        }
        for(const a of [s+.81,s+2.9,t-.81])
          line(p(a,10.26,rim-.95),p(a,10.26,toe),.137,metal);
        for(let k=0;k<4;k++){
          const a=s+.88+k*1.25,b=a+.16+.062*sin(a);
          m.tri(p(a,10.25,rim-.2),p(b,10.25,rim-.2),p(a,10.25,rim-.68),'#594134');
        }
      }
      // Tapered concrete pier and its reflection-darkened waterline.
      if(i>0){
        const a=s-.49,b=s+.49;
        panel(a,b,10.17,rim-.06,12.3,toe,cap);
        for(const q of [a,b])m.quad(p(q,10,rim-.06),p(q,10.17,rim-.06),p(q,12.3,toe),p(q,10,toe),'#6b675b');
        line(p(s,10.15,rim-.55),p(s,11.96,toe),.72,cap,true);
      }
    }
  }
  const view=(x,y,z,X,Y,Z)=>({pos:{x,y:y-Terrain.level(x,z),z},yaw:Math.atan2(X-x,Z-z),pitch:Math.atan2(Y-y,hypot(X-x,Z-z))});
  world.lake.dam={road:1,from:approach,to:exit,center,abutments:[center-abutment,center+abutment],crown,view:view(81,8,-245,88,1,-278),overview:view(114,36,-224,83,0,-295)};
  world.lake.river={level:outlet,view:view(114,25,-336,94,0,-285)};
  world.lake.brook={view:view(114,22,-104,99,-1,-149)};
}
// Section of the road that passes through the short hangar and the ford.
const road=8;
function build(m,world,surface){
  const reach=Race.streets[road],ford={x:104,z:-188+(104-22)/6};
  let best=Infinity;
  for(let i=0;i<reach.length;i+=.1){
    const p={};reach.sample(p,i);
    const r=hypot(p.x-104,p.z+188-(104-22)/6);
    if(r<best){best=r;Object.assign(ford,p,{s:i});}
  }
  world.lake={level,road,ford,depth};
  // Lay a flat sheet over the bed. Elevation relative to the terrain
  // interpolates at each pixel as depth for murky margins and the ford.
  const save=m.material;
  m.material=206;
  for(const [key,rows] of wet){
    const x=(key&255)*4,z=(key>>8)*4;
    const at=(x,z)=>[x,(rows===river?outlet:pool(z))-Terrain.level(x,z),z];
    m.quad(at(x,z),at(x+4,z),at(x+4,z+4),at(x,z+4),'#ffffff');
  }
  m.material=save;
  // Stones, rushes and silty tidal margins on the banks, away from traffic.
  let seed=373931;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<740;i++){
    const rows=i<205?river:bank;
    const j=1+Math.floor(rand()*(rows.length-3)),side=rand()<.5?1:2;
    const t=rand(),z=rows[j][0]+t*4,x=(1-t)*rows[j][side]+t*rows[j+1][side]+(rand()-.5)*4.4;
    const y=(rows===river?outlet:pool(z))-Terrain.level(x,z);
    if(abs(closest(x,z).u)<12&&z< -250||y<-.78||y>.66||Race.clearance(x,z)<1.45||!Rail.clear(x,z,1.3))continue;
    if(i%3===0){
      const size=.21+rand()*.65;
      m.rock(x,.06,z,size,size*.56,size*.8,i%2?'#59574f':'#696355',5,i);
    }else if(y>-.35){
      const a=rand()*6.28,dx=cos(a),dz=sin(a);
      for(let j=0;j<5;j++){
        const X=x+dx*(rand()-.5),Z=z+dz*(rand()-.5);
        const base=(rows===river?outlet:pool(Z))-Terrain.level(X,Z);
        const h=.23+rand()*.77;
        m.tri([X-.04,base-.25,Z-.04],[X+.04,base-.25,Z+.04],
          [X+.07+rand()*.19,base+h,Z+.18*dz],j%2?'#8a7952':'#685f3d');
      }
    }
  }
  dam(m,world);
  // Old stone markers flank the two ends of the crossing.
  for(const s of [-1,1])for(const offset of [-9,-5,5,9]){
    const p={};reach.sample(p,ford.s+offset);
    const x=p.x+s*cos(p.yaw)*3.54,z=p.z-s*sin(p.yaw)*3.54;
    const h=.82+.08*cos(x*z);
    m.box(x,h*.5-.07,z,.195,h+.14,.195,'#787269',p.yaw);
    m.box(x,h-.16,z,.203,.15,.203,'#443933',p.yaw);
    m.box(x,h-.038,z,.204,.088,.204,'#b3a68c',p.yaw);
    world.solid(x,h*.5,z,.195,h,.195,'Столбик у брода',p.yaw);
  }
}
G.Lake={level,prepare,sculpt,depth,onDam,build};
})(window);
