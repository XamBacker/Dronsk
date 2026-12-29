/* Burning ruins, housing estates, industrial sites and roadside wrecks.
   Every sample is a function of the replay clock, including the point light. */
(function(G){
'use strict';
const {sin,cos,min,max,abs,floor}=Math;
const sat=x=>x<0?0:x>1?1:x,wrap=x=>x-floor(x);
const key=q=>wrap(117.281*sin(q.x*61.3+q.z*7.89));
// A small, stable subset of genuine panes. Keep the existing wreck/ruin
// scatter independent so a new group of parked cars cannot move a room.
function windowEffects(world){
 const windows=world?.windows||[],rooms=[],sectors=new Map(),origins=[];
 const quota={cottage:12,court:7,slab:5,office:4,shop:2,works:2,plant:2,shed:2};
 const hash=n=>wrap(43758.5453*sin(n)),offset=(a,n)=>({x:a.x+a.nx*n,y:a.y,z:a.z+a.nz*n});
 const occupied=(a,n)=>world.hit(a.x+a.nx*n,a.y,a.z+a.nz*n);
 const available=a=>occupied(a,-.18)&&!occupied(a,.17)&&!occupied(a,.7)&&!occupied(a,1.42);
 const distance2=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2;
 // Stratify the choices by architecture. Prefer cracked glass and spread
 // fires apart even when many panes belong to the same tower or block.
 const groups=new Map();
 for(const a of windows){
  if(!groups.has(a.kind))groups.set(a.kind,[]);
  groups.get(a.kind).push({a,rank:hash(a.x*.113+a.z*3.1+a.y*1.7)*(a.broken?.34:1)})
 }
 for(const [kind,list] of groups){
  let count=quota[kind]||1;
  for(const {a,rank} of list.sort((a,b)=>a.rank-b.rank)){
   if(rooms.some(b=>distance2(a,b)<(kind==='cottage'?61:17)**2)||!available(a))continue;
   rooms.push({...a,seed:wrap(rank*183.327),size:min(.85,a.w*.45,a.h*.49)});
   if(!--count)break
  }
 }
 // The ambient battle exists only in the renderer. It cannot change a
 // hit, trigger a player reaction, delay a launch or consume simulation RNG.
 function districts(){
  for(const q of windows){
   if(rooms.some(a=>distance2(a,q)<2.7**2&&abs(q.y-a.y)<2.7))continue;
   const cell=floor(q.x/150)+16*floor(q.z/150);
   let sector=sectors.get(cell);
   if(!sector){
    sector={cell,sources:[],period:3.1+hash(cell+537)*1.46,offset:hash(cell+821)*3,slot:-1};
    sectors.set(cell,sector)
   }
   sector.sources.push(q)
  }
  for(const sector of sectors.values()){
   const choices=sector.sources,step=max(1,floor(choices.length/18));
   for(let j=0;j<choices.length;j+=step){
    const q=choices[j];if(available(q))origins.push(q)
   }
  }
 }
 function course(sector,slot){
  const r=n=>hash(sector.cell*431.37+slot*127.13+n*9.137);
  const choices=sector.sources;
  const first=floor(choices.length*r(0));
  let source;
  for(let i=0;i<min(12,choices.length);i++){
   const q=choices[(first+i)%choices.length];
   if(available(q)){source=q;break}
  }
  if(!source)return;
  const a=offset(source,.18),{nx,nz}=source;
  const sky=r(1)<.38;
  let dest;
  if(!sky){
   const start=floor(origins.length*r(2));
   for(let j=0;j<origins.length;j++){
    const q=origins[(start+j)%origins.length];
    const x=q.x-a.x,z=q.z-a.z,d=x*x+z*z;
    if(d<26**2||d>152**2)continue;
    const length=Math.sqrt(d);
    if(x*nx+z*nz>length*.38&&x*q.nx+z*q.nz< -length*.4){
     dest=offset(q,.14);break
    }
   }
  }
  const wall=!!dest;
  if(!dest){
   const angle=(r(3)-.5)*1.87,C=cos(angle),S=sin(angle);
   dest={x:a.x+185*(C*nx-S*nz),z:a.z+185*(S*nx+C*nz),y:a.y+44+r(4)*57}
  }
  // Clip against the first intervening facade. Do this once per burst,
  // never per frame, round, camera or eye. Leave sky streaks unreflected.
  const dx=dest.x-a.x,dy=dest.y-a.y,dz=dest.z-a.z;
  const length=Math.hypot(dx,dy,dz),steps=Math.ceil(length/.82);
  const solid=t=>world.hit(a.x+dx*t,a.y+dy*t,a.z+dz*t);
  let stop=wall,limit=1;
  for(let i=1;i<=steps;i++)if(solid(i/steps)){
   let low=(i-1)/steps,high=i/steps;
   for(let j=0;j<6;j++){
    const mid=(low+high)*.5;
    if(solid(mid))high=mid;else low=mid
   }
   limit=low-.10/length;
   stop=true;break
  }
  const span=length*limit;
  if(span<6)return;
  const b={x:a.x+dx*limit,y:a.y+dy*limit,z:a.z+dz*limit};
  return {a,b,source,span,hit:stop,dx:dx/length,dy:dy/length,dz:dz/length,
   speed:157+r(5)*48,rounds:4+floor(3*r(6)),seed:r(7)*6.28}
 }
 function tracers(view,now){
  if(!windows.length)return;
  if(!sectors.size)districts();
  const items=[];
  for(const sector of sectors.values()){
   const time=now+sector.offset,slot=floor(time/sector.period),elapsed=time-slot*sector.period;
   if(elapsed>2.25)continue;
   if(slot!==sector.slot){
    sector.slot=slot;
    sector.burst=course(sector,slot)
   }
   const q=sector.burst;
   if(!q||distance2(view,q.a)>(395+q.span)**2)continue;
   const {a,b,speed,span,dx,dy,dz}=q;
   const point=(p,scale,alpha)=>items.push({...p,scale,alpha,plume:'glow',windowShot:true});
   const streak=(p,x,y,z,scale,alpha,ricochet=false)=>items.push({...p,dx:x,dy:y,dz:z,
     scale,alpha,plume:'motor',windowShot:true,ricochet});
   for(let j=0;j<q.rounds;j++){
    const age=elapsed-.087*j;
    if(age<0)break;
    const t=age-span/speed;
    if(t>=.21)continue;
    if(age<.065)point(a,1.31,1-age/.065);
    if(t<0){
     const u=speed*age,L=min(5.3,u);
     const flicker=sin(q.seed+j*4.74);
     const side=.006*min(u,span-u)*flicker;
     const tip={x:a.x+dx*u-dz*side,y:a.y+dy*u+side*.54,z:a.z+dz*u+dx*side};
     const fade=q.hit?1:sat((span-u)/14);
     if(L>.02)streak(tip,-L*dx,-L*dy,-L*dz,.21,.97*fade);
     point(tip,.40,.86*fade)
    }else if(q.hit){
     const k=1-t/.21;
     point(b,.94*k,k);
     for(const side of [-1,1]){
      const angle=q.seed+1.61*j,spread=side*(11+6*sin(angle));
      const vx=-dx*13-dz*spread,vz=-dz*13+dx*spread,vy=7+4*cos(angle+side);
      const lag=min(t,.043);
      if(lag>0)streak({x:b.x+vx*t,y:b.y+vy*t-14*t*t,z:b.z+vz*t},
       -vx*lag,lag*(28*t-vy-14*lag),-vz*lag,.132,.92*k,true)
     }
    }
   }
  }
  return items
 }
 return {rooms,tracers}
}
function create(plan,world){
 let panes;
 const windows=()=>panes??=windowEffects(world);
 const air=[];
 let last,expanded=false;
 function gather(out,source,limit,gap,k,kind){
  const n=out.length;
  for(const q of source){
   if(out.length>=n+limit)break;
   if(out.some(s=>(q.x-s.x)**2+(q.z-s.z)**2<gap*gap))continue;
   const g=key(q);
   out.push({x:q.x,y:q.y,z:q.z,seed:wrap(g*1.371+.07),size:k*(.85+.43*wrap(g*41)),kind})
  }
 }
 const ruins=[];
 for(const b of plan.homes||[]){
  let a=b.fireAnchor;
  if(!a)continue;
  // Cottage geometry is mirrored by the seeded builder. Choose the open
  // half, and ignore covered debris below a different structure.
  if(world&&world.roof(a.x,a.z)>a.y+2){
   a={x:2*b.q[0]-a.x,y:a.y,z:2*b.q[1]-a.z};
   if(world.roof(a.x,a.z)>a.y+2)continue
  }
  ruins.push(a)
 }
 const order=(a,b)=>key(a)-key(b);
 const base=[],districts=[];
 gather(base,ruins.sort(order),8,169,1.19,'ruin');
 // Local coordinates on the stockpiles, workshop roofs and damaged bays.
 // Resolve elevation once against the built geometry, including rotated lots.
 const industrial={works:[-16,16],plant:[8,24],cargo:[-24,-8],hangars:[0,-16],
   mine:[8,16],construction:[16,-16],elevator:[16,16]};
 if(world)for(const site of plan.sites||[]){
  const {type,angle=0}=site,C=cos(angle),S=sin(angle);
  const locate=(u,v)=>{
   const x=site.x+u*C-v*S,z=site.y+u*S+v*C;
   const floor=world.floor(x,z),y=world.roof(x,z);
   return {x,y,z,h:y-floor}
  };
  let q,size;
  if(type==='court'){
   // Parking aprons on either side of the through lanes, clear of starts.
   const options=[[11,9],[-11,-9],[9,11],[-9,-11]].map(a=>locate(...a));
   q=options.find(({x,z,h})=>h<.4&&!world.roadNear([x,z],1)&&
     (!G.VitokStarts||VitokStarts.clear(plan,x,z,1.7)));
   size=.72
  }else if(type==='slab'){
   // The panel builder steps damaged rooms down several storeys. Select
   // the lowest exposed roof section, clear of the stairway superstructure.
   for(let u=2.7-site.w/2;u<=site.w/2-2.7;u+=1.6){
    const bay=locate(u,-6);
    if(bay.h>9&&(!q||bay.y<q.y))q=bay
   }
   size=1.14
  }else if(industrial[type]){
   q=locate(...industrial[type]);
   if(q.h<1.6||q.h>18)continue;
   size=1.63
  }
  if(q)gather(districts,[q],1,15,size,type)
 }
 function populate(wrecks){
  air.length=0;air.push(...base);
  // The original scatter has eight ruins and up to five static wrecks.
  // Live impact effects are drawn independently of this layout.
  if(!expanded){
   gather(air,wrecks.sort(order),5,111,.87,'wreck');
   return
  }
  // Select another wreck rather than obscuring a nearby workshop fire.
  const clear=wrecks.filter(q=>!districts.some(s=>(s.x-q.x)**2+(s.z-q.z)**2<12**2));
  gather(air,clear.sort(order),5,111,.87,'wreck');
  // Triple the old count for the current scatter, even on a replay
  // without static cars. Never manufacture extra wrecks or damage.
  const target=3*air.length;
  for(const q of districts)if(air.length<target&&!air.some(s=>(s.x-q.x)**2+(s.z-q.z)**2<12**2))air.push(q);
  gather(air,ruins,target-air.length,68,.79,'ruin')
 }
 populate([]);
 function layout(wrecks,assault){
  if(last===wrecks&&expanded===assault)return;
  last=wrecks;expanded=assault;
  const sites=[];
  for(const w of wrecks||[])if(w.static){
   const h=[1.05,1.32,1.51,1.57,1.59,1.31,1,1.37][w.kind]||1;
   const k=w.kind===3||w.kind===4?1.37:w.kind===7?-.41:.45;
   sites.push({x:w.x+k*sin(w.yaw||0),y:w.y+h,z:w.z-k*cos(w.yaw||0)})
  }
  populate(sites)
 }
 function append(v,a,wrecks,lite,assault=false){
  layout(wrecks,assault);
  const F=v.F,R=v.R,U=v.U,now=a.time;
  const lights=[],out=a.clouds,begin=out.length;
  const lean=sat(1-abs(F[1])*.94);
  // Fire and soot share the existing particle draw and depth test. Keys
  // are packed into the same seven floats per vertex as the dust on roads.
  function particle(x,y,z,w,h,tag,alpha){
   if(alpha<.006)return;
   const X=x*R[0]+y*R[1]+z*R[2],Y=x*U[0]+y*U[1]+z*U[2],d=x*F[0]+y*F[1]+z*F[2];
   if(d<.13||abs(X)>d*v.hx+w+.09||abs(Y)>d*v.hy+h+.09)return;
   const k=sat((d-.18)/max(.6,w*.91));
   if(k<.02)return;
   out.push({x:X,y:Y,d,r:w,h,t:tag,alpha:sat(alpha*k)})
  }
  for(const e of air){
   const x=e.x-v.x,y=e.y-v.y,z=e.z-v.z,d2=x*x+y*y+z*z;
   const front=x*F[0]+y*F[1]+z*F[2];
   if(d2>461*461)continue;
   const d=Math.sqrt(d2),fade=sat((461-d)/138),s=e.size,g=e.seed;
   const t=now+g*43;
   const flicker=.90+.076*sin(t*9.6)+.051*cos(17.65*t)+.042*sin(26.76*t);
   if(d<110&&a.points.length<4){
    const glow=s*flicker*(.438-.326*a.day)*sat((110-d)/49);
    lights.push([e.x,e.y+s*1.2,e.z,glow,d])
   }
   if(front< -28*s||abs(x*R[0]+y*R[1]+z*R[2])>v.hx*front+53*s*v.xr||
      abs(x*U[0]+y*U[1]+z*U[2])>v.hy*front+47*s*v.yr)continue;
   const near=sat((104-d)/60),middle=sat((230-d)/105);
   // A continuous column that rolls over into the same west wind in
   // every district. Detail layers fade independently with distance.
   // Fade alternate smoke layers at distance. Keep the same samples as
   // the camera approaches, so a change of detail cannot move a plume.
   const N=lite?12:20,detail=sat(((lite?154:234)-d)/60);
   for(let j=0;j<N;j++){
    const u=wrap(t*.118+j/N);
    const k=j%2?middle*detail:j%4?detail:1;
    if(k<.01)continue;
    const drift=u*u*14+u*1.32;
    const a1=j*1.768+u*7.5+g*6;
    const w=s*(1.03+u*5.92+u*.44*sin(a1));
    const dx=s*(drift+(.35+u)*sin(a1)+.46*u*sin(now*1.9+u*4.82));
    const dz=s*(-drift*.29+(.41+u*.8)*cos(j*32+u*6));
    const rise=s*(1.44+16.07*u+u*1.1*cos(a1));
    const heat=wrap(g+j*.723);
    const haze=sat(u*11.3)*sat((1-u)*2.1)*(.765-.21*u)*(lite?1.25:1);
    particle(x+dx,y+rise,z+dz,w,w*(.9+.11*sin(a1)),.064+heat*.149,
     fade*haze*k*(1-.28*middle))
   }
   if(d>=325)continue;
   const visible=sat((325-d)/100);
   const tongues=lite?3:6;
   for(let j=0;j<tongues;j++){
    const a1=j*2.39+g*5.87;
    const k=j===0?1:j<3?middle:near;
    if(k<.01)continue;
    const spread=j===0?0:s*(.58+.46*wrap(j*4.53+g));
    const glow=.84+.183*sin(t*5.01+a1)+.083*cos(t*10.91+j*.7);
    const x0=x+spread*sin(a1)+s*.086*sin(t*6+j);
    const z0=z+spread*cos(a1)+s*.063*sin(t*4.682+j);
    const rad=s*(j===0?1.29:.81)*(1+j*.018);
    const h=rad*(1+lean*(glow*.91-.17));
    particle(x0,y+h*.63*lean,z0,rad,h,.86+.13*wrap(g+j*.452),visible*k);
   }
   // The amber soft halo lies at the source. It shares the scene depth
   // test, so a wall between the observer and the fire remains opaque.
   particle(x,y+s*lean,z,2.52*s,2.33*s,.65,visible*(.19+.23*a.dark)*flicker);
   if(!lite&&d<52)for(let j=0;j<9;j++){
    const u=wrap(t*(.41+.34*wrap(j*3.621+g))+j*.67);
    const off=j*16.36+u*3.23;
    const q=s*(.018+.016*wrap(j*4.624+g));
    particle(x+s*(u*1.24+.84*cos(off)),y+s*(.89+u*(3.25+1.4*wrap(j*1.552))),z+s*.93*sin(off),
     q,q*2.4,.797,sat((52-d)/23)*sat((1-u)*3.2)*sat(4*u))
   }
  }
  // Light from the window flickers across the frame. Smoke comes out
  // of the lintel before curling upward into the same wind as the ruins.
  if(expanded)for(const e of windows().rooms){
   const x=e.x-v.x,y=e.y-v.y,z=e.z-v.z,d2=x*x+y*y+z*z;
   if(d2>330**2)continue;
   const front=x*F[0]+y*F[1]+z*F[2],facing=-(x*e.nx+z*e.nz);
   if(front< -10||facing< -4||abs(x*R[0]+y*R[1]+z*R[2])>v.hx*front+10*v.xr||
      abs(x*U[0]+y*U[1]+z*U[2])>v.hy*front+12*v.yr)continue;
   const d=Math.sqrt(d2),fade=sat((330-d)/104),s=e.size,t=now+e.seed*37;
   const flame=.84+.13*sin(t*8.14)+.087*sin(t*17.53)+.061*cos(t*24.74);
   const cx=x+.21*e.nx,cz=z+.21*e.nz;
   if(facing>.1){
    const alpha=fade*sat(facing/max(.25,d*.23));
    particle(cx,y,cz,s*1.82,s*1.56,.65,alpha*flame*(.56+.31*a.dark));
    particle(cx,y+.13*s,cz,s*1.02,s*(1.12+.36*flame),.86+.13*e.seed,alpha);
    if(!lite&&d<125){
     const shift=s*(.38+.14*sin(t*3));
     particle(cx+e.nz*shift,y+.46*s,cz-e.nx*shift,s*.54,s*1.4,.986,alpha*sat((125-d)/48));
    }
    if(d<60&&a.points.length<4)lights.push([v.x+cx+.51*e.nx,e.y,v.z+cz+.51*e.nz,
     s*flame*(.38-.26*a.day)*sat((60-d)/32),d])
   }
   const steps=lite?4:7;
   for(let j=0;j<steps;j++){
    const u=wrap(t*.214+j/steps),drift=.34+u*1.9;
    const w=s*(.72+u*2.15);
    const alpha=fade*sat(u*9)*sat((1-u)*2.65)*.63*(j%2?sat((215-d)/78):1);
    particle(cx+e.nx*drift+u*u*2.1+.19*sin(7*u+t),y+s*(.73+8*u),
     cz+e.nz*drift-.55*u*u+.18*cos(j+4*u),w,w*1.17,.09+.114*wrap(e.seed+j*.662),alpha)
   }
  }
  lights.sort((a,b)=>a[4]-b[4]);
  for(let i=0;i<min(2,lights.length)&&a.points.length<4;i++)a.points.push(lights[i]);
  if(out.length!==begin)out.sort((a,b)=>b.d-a.d)
 }
 return {append,sites:air,get rooms(){return windows().rooms},tracers:(v,t)=>windows().tracers(v,t)}
}
G.DronFires={create}
})(globalThis);
