// An occasional arcade fly-by. One base curve and a short cue list per
// encounter let the live scene and replay sample precisely the same pose.
(function(G){
'use strict';
const {sin,cos,hypot,atan2,abs,min,max,sqrt,PI}=Math;
const {clamp,wrap}=Race,stripeScale=G.vehicleStripeScale;
vehicleSize[8]=[5.52,4.85,10];
const main=[0,5.25,-.36],tail=[-.46,5.17,-12.24];
const mix=(a,b,u)=>a+(b-a)*u,smooth=t=>t*t*(3-2*t);
const speed=Race.types[8][2],chance=.18;
// Camera coordinates in render.js. Local +Z points toward the windows.
function point(c,x,y,z){
  const u=cos(c.yaw),v=sin(c.yaw),r=cos(c.roll||0),s=sin(c.roll||0),a=cos(c.pitch||0),b=sin(c.pitch||0);
  const X=x*r+y*s,Y=y*r-x*s,Z=z*a-Y*b;
  return {x:c.x+X*u+Z*v,y:Terrain.level(c.x,c.z)+c.y+Y*a+z*b,z:c.z+Z*u-X*v};
}
function hit(p,c){return Contact.contains(c,p);}
// Sort each occupied cell once by the absolute tops of the fixed scenery.
// The route samples share nearby cells. A height below the running maximum
// lets us skip the rest without changing the exact footprint tests.
const roofCache=new WeakMap();
function skyline(cell){
  let index=roofCache.get(cell);
  if(!index||index.order.length!==cell.length){
    const y=new Float64Array(cell.length);
    for(let i=0;i<cell.length;i++){
      const o=cell[i],h=Terrain.level(o.x,o.z);
      y[i]=o.inv?o.y+sqrt(o.s2)+max(h,o.b+Terrain.level(o.x+o.a,o.z+o.c)):h+o.y+o.b;
    }
    const order=Array.from(cell.keys()).sort((a,b)=>y[b]-y[a]);
    index={y,order};roofCache.set(cell,index);
  }
  return index;
}
// Exact maximum over all footprints intersecting the disc. A caller
// already flying above low scenery may seed the maximum with a lower bound.
function roof(map,x,z,r,top=-Infinity){
  for(let i=Math.floor((x-r)/20);i<=Math.floor((x+r)/20);i++)
    for(let j=Math.floor((z-r)/20);j<=Math.floor((z+r)/20);j++){
      const cell=map.nearby(20*i,20*j);
      if(!cell.length)continue;
      const {y,order}=skyline(cell);
      for(const k of order){
        if(y[k]<=top)break;
        const o=cell[k],u=x-o.x,v=z-o.z;
        if(o.inv){
          const q=clamp((u*o.a+v*o.c)/(o.a**2+o.c**2||1),0,1);
          if((u-q*o.a)**2+(v-q*o.c)**2>(r+sqrt(o.s2))**2)continue;
        }else if(max(0,abs(u*o.cs-v*o.sn)-o.a)**2+max(0,abs(u*o.sn+v*o.cs)-o.c)**2>r*r)continue;
        top=y[k];break;
      }
    }
  return top;
}
// Open lots selected from the district. Recheck them against the final
// layout and each session's wrecks, including the back garden trips.
const sites=[[24,-150],[48,-262],[-98,216],[-46,162],[166,232],[208,110],[174,230],
  [-16,192],[-24,-196],[152,-56],[-78,228],[-222,78],[64,18],[180,-260],
  [232,-234],[-306,298],[-310,172],[48,316],[-134,-318],[316,56],[318,-192],[184,-312]];
const open=new WeakMap();
function clearings(map){
  if(open.has(map))return open.get(map);
  const lanes=[...Race.streets,...map.plant.routes,...Backlots.lanes()];
  const spots=[];
  for(const [x,z] of sites){
    const y=Terrain.level(x,z),p={x,z};
    if(Race.clearance(x,z)<9||lanes.some(r=>Drivers.nearRoute(r,p,r.loop?25:19)))continue;
    if(roof(map,x,z,7)>y||roof(map,x,z,15.2)>y+2.2||roof(map,x,z,22)>y+13)continue;
    if(Lake.depth(x,z)>0)continue;
    if(map.fires.some(f=>hypot(f.x-x,f.z-z)<18)||G.Rail&&!Rail.clear(x,z,16))continue;
    spots.push(p);
  }
  open.set(map,spots);
  return spots;
}
// Follow the grade at a distance, lifting over tall features. Expand a
// roof's influence along both sides of the curve before softening the crest.
const span=376,step=2,delay=2.35,ramp=2.4,loss=delay+ramp*.5;
function curve(map,spot,base,across,sign,rnd){
  const axis=across?'x':'z',other=across?'z':'x';
  const pivot=spot?spot[axis]:0,offset=spot?spot[other]:base;
  const amount=29+12*rnd(),freq=(1.68+rnd()*.3)*PI/span;
  const phase=abs(offset)>235?(offset>0?PI/2:-PI/2):2*PI*rnd();
  const bias=offset-amount*sin(phase);
  const list=[];
  let distance=0,index=-1;
  for(let i=0;i<=2*span/step;i++){
    const u=sign*(i*step-span),a=phase+(u-pivot)*freq;
    const v=bias+amount*sin(a),d=amount*freq*cos(a);
    const x=across?u:v,z=across?v:u;
    const yaw=atan2(sign*(across?1:d),sign*(across?d:1));
    const turn=(across?1:-1)*sign*amount*freq*freq*sin(a)/((1+d*d)**1.5);
    const level=Terrain.level(x,z);
    const nominal=level+23+3*sin(a*.74),clearance=5.5;
    const floor=max(nominal,roof(map,x,z,18,nominal-clearance-.01)+clearance);
    if(floor>level+44)return null;
    if(i)distance+=hypot(x-list[i-1].x,z-list[i-1].z);
    if(spot&&u===pivot)index=i;
    list.push({x,z,yaw,roll:clamp(turn*42,-.39,.39),level,floor,distance});
  }
  for(let i=1;i<list.length;i++)list[i].floor=max(list[i].floor,list[i-1].floor-.66);
  for(let i=list.length-2;i>=0;i--)list[i].floor=max(list[i].floor,list[i+1].floor-.66);
  for(let i=0;i<list.length;i++){
    const p=list[i];let sum=0;
    for(let j=-10;j<=10;j++)sum+=list[clamp(i+j,0,list.length-1)].floor*(11-abs(j));
    p.alt=sum/121+2.55;
    if(p.alt>p.level+46.8)return null;
  }
  let duration=distance/speed,stop=null;
  if(spot){
    if(index<0)return null;
    const p=list[index],start=p.distance/speed+loss,wait=2.65+rnd()*1.25;
    const u=cos(p.yaw),v=sin(p.yaw);
    const ground=(x,z)=>Terrain.level(p.x+x*u+z*v,p.z-x*v+z*u);
    // Rest the three wheel stations on the surface, even on a gentle slope.
    const left=ground(-1.88,-1.62),right=ground(1.88,-1.62),back=(left+right)*.5;
    const roll=atan2(left-right,3.76),pitch=atan2(ground(0,3.32)-back,4.94);
    if(hypot(roll,pitch)>.155)return null;
    stop={start,end:start+wait,approach:start-delay-ramp,departure:start+wait+delay+ramp,
      at:p.distance,roll,pitch,alt:max(p.level,back+1.62*sin(pitch)+.019)};
    duration+=2*loss+wait;
  }
  return {list,distance,duration,stop};
}
function create(map,seed,attempt,wrecks=[],home={x:0,z:0}){
  let s=(seed^Math.imul(attempt+1,0x498733f))>>>0;
  // Mix neighbouring run IDs before the first roll, independently of
  // the ground traffic stream and the route selection that follows.
  s=Math.imul(s^(s>>>16),0x85ebca6b);
  s=Math.imul(s^(s>>>13),0xc2b2ae35);s^=s>>>16;
  const rnd=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);
  if(rnd()>=chance)return null;
  let plan=null;
  if(rnd()<.48){
    const options=clearings(map).filter(a=>wrecks.every(w=>hypot(w.x-a.x,w.z-a.z)>20))
      .map(a=>({...a,cost:hypot(home.x-a.x,home.z-a.z)+rnd()*290})).sort((a,b)=>a.cost-b.cost);
    for(const a of options){
      // Use the axis with enough room to climb before leaving the map.
      const across=abs(a.x)<abs(a.z);
      plan=curve(map,a,0,across,rnd()<.5?1:-1,rnd);
      if(plan)break;
    }
  }
  for(let i=0;!plan&&i<6;i++){
    const across=i===5?false:rnd()<.5;
    const base=i===5?-124:clamp((across?home.z:home.x)+(rnd()-.5)*140,-225,225);
    const sign=(across?home.x:home.z)>0?-1:1;
    plan=curve(map,null,base,across,rnd()<.75?sign:-sign,rnd);
  }
  return plan?sample(plan,0):null;
}
function sample(plan,clock,c={}){
  const {list,distance,stop}=plan;
  let d=clock*speed,k=1,lift=1,brake=0;
  if(stop){
    const side=clock<stop.start?-1:1;
    const dt=max(0,stop.start-clock,clock-stop.end);
    const t=clamp((dt-delay)/ramp,0,1);
    k=smooth(t);
    const run=t<1?ramp*t*t*t*(1-.5*t):dt-loss;
    d=stop.at+side*run*speed;
    lift=smooth(clamp(dt/4.35,0,1));
    brake=-side*.11*4*k*(1-k);
  }
  d=clamp(d,0,distance);
  let i=0,j=list.length-1;
  while(j>i+1){const h=(i+j)>>1;if(list[h].distance<=d)i=h;else j=h;}
  const a=list[i],b=list[j],t=(d-a.distance)/(b.distance-a.distance);
  c.plan=plan;c.type=8;c.friendly=false;c.clock=clock;c.speed=k*speed;
  c.x=mix(a.x,b.x,t);c.z=mix(a.z,b.z,t);
  c.yaw=a.yaw+wrap(b.yaw-a.yaw)*t;
  c.worldY=mix(a.alt,b.alt,t);
  c.roll=mix(a.roll,b.roll,t)*k*k;
  c.pitch=-.068*k+brake;
  if(stop&&lift<1){
    c.worldY=mix(stop.alt,c.worldY,lift);
    c.pitch+=stop.pitch*(1-lift);c.roll+=stop.roll*(1-lift);
  }
  // Offset only inside the swept clearance of the original path. Keep
  // the normal route clock, landing site and rotor timing in both views.
  if(plan.dodges)for(let j=plan.dodges.length-1;j>=0;j--){
    const q=plan.dodges[j],u=clock-q.at;
    if(u<0)continue;
    if(u<3){
      const e=smooth(min(1,u/.96,(3-u)/1.28));
      const side=q.side*e*lift*k;
      c.x+=side*cos(c.yaw);c.z-=side*sin(c.yaw);
      c.roll+=.05*side;c.worldY+=e*q.rise;
    }
    break;
  }
  c.y=c.worldY-Terrain.level(c.x,c.z);
  return c;
}
function advance(c,dt,player){
  if(player?.pos&&c.clock>=(c.nextDodge||0)){
    const p=player.pos,dx=p.x-c.x,dz=p.z-c.z;
    const range=2*vehicleSize[8][2];
    if(dx*dx+dz*dz<=range*range){
      const dy=p.y+Terrain.level(p.x,p.z)-c.worldY-vehicleSize[8][1]/2;
      if(dx*dx+dz*dz+dy*dy<=range*range){
        const cues=c.plan.dodges||(c.plan.dodges=[]);
        const side=dx*cos(c.yaw)-dz*sin(c.yaw)>0?-2.8:2.8;
        cues.push({at:c.clock,side,rise:dy>0&&c.y>10?1.5:6});
        c.nextDodge=c.clock+3;
      }
    }
  }
  sample(c.plan,c.clock+dt,c);
  return c.clock<c.plan.duration;
}
// The three supplied photographs share a bulbous glazed nose, deep cabin,
// long narrow tail and fixed, splayed wheels. Keep the circular profiles
// and cockpit framing in the geometry so the silhouettes survive in VR.
const olive='#747750',khaki='#a49c70',green='#556041',belly='#74807c',
  steel='#666962',rim='#a3a293',rubber='#242624',dark='#303531',ash='#494741',
  glass='#394c56',white='#ffffff',rust='#77573e',sun='#d7ad56';
const blend=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
function round(axis,x,y,z,n,r,h=r){
  return Array.from({length:n},(_,i)=>{
    const a=2*PI*i/n,u=r*cos(a),v=h*sin(a);
    return axis==='z'?[x+u,y+v,z]:axis==='x'?[x,y+v,z+u]:[x+u,y,z+v];
  });
}
function cap(m,r,col){
  for(let i=2;i<r.length;i++)m.tri(r[0],r[i-1],r[i],col);
}
function join(m,a,b,col){
  for(let i=0;i<a.length;i++){
    const j=(i+1)%a.length;
    m.quad(a[i],a[j],b[j],b[i],col);
  }
}
function column(m,axis,x,y,z,n,rows,back=false){
  let last;
  for(const [d,r,col,h] of rows){
    const row=round(axis,x+(axis==='x'?d:0),y+(axis==='y'?d:0),z+(axis==='z'?d:0),n,r,h);
    if(last)join(m,last,row,col);
    else if(back)cap(m,row,col);
    last=row;
  }
  cap(m,last,rows[rows.length-1][2]);
}
// Split patches at the paint boundary. Neighbouring faces share exactly
// the same edge coordinates, without a second floating decal layer.
function paint(m,q){
  const values=q.map(([x,y,z])=>sin(z*1.65+y*.8)+.93*cos(3.2*y+x+.49*z)+.61*sin(z*2.9-3*x+y));
  const inside=[],outside=[];
  for(let i=0;i<4;i++){
    const j=(i+1)%4,v=values[i],w=values[j];
    (v>=0?inside:outside).push(q[i]);
    if((v>=0)!==(w>=0)){
      const p=blend(q[i],q[j],v/(v-w));inside.push(p);outside.push(p);
    }
  }
  cap(m,inside,values[0]>1.8?green:olive);cap(m,outside,khaki);
}
function pane(m,quad,color,broken){
  const center=blend(blend(quad[0],quad[2],.5),blend(quad[1],quad[3],.5),.5);
  const inner=quad.map(p=>blend(p,center,.107));
  join(m,quad,inner,broken?ash:'#797755');
  if(broken){m.tri(inner[0],inner[1],blend(inner[3],inner[2],.53),dark);return;}
  const [a,b,c,d]=inner,v=blend(b,c,.76),u=blend(a,d,.42);
  m.quad(a,b,v,u,color);m.quad(u,v,c,d,'#61727a');
}
function cabin(m,broken){
  const profile=[[0,1],[.55,.948],[.813,.773],[.956,.529],[1,.11],[1,-.22],
    [.933,-.5],[.745,-.801],[.411,-.95],[0,-1]];
  const rows=[[-4.78,.19,2.77,.35],[-4.4,.74,2.52,.88],[-3.73,1.14,2.33,1.21],
    [-2.66,1.36,2.27,1.39],[-1.85,1.44,2.27,1.43],[-.83,1.46,2.27,1.43],
    [.41,1.46,2.27,1.43],[1.37,1.46,2.27,1.43],[2.55,1.44,2.27,1.43]];
  const nose=[.96,1.58,2,2.41,2.68,2.69,2.54,2.13,1.61,.76];
  for(const s of [-1,1]){
    let prev=null;
    for(const [z,r,y,h] of rows){
      const row=profile.map(([u,v])=>[s*r*u,y+h*v,z]);
      if(prev)for(let i=0;i<profile.length-1;i++){
        const q=[prev[i],prev[i+1],row[i+1],row[i]];
        if(broken&&s<0&&z<=.41&&z> -1.85&&i>=2&&i<=5)continue;
        if(i>=6)m.quad(...q,i===8?steel:belly);
        else paint(m,q);
      }
      if(!prev)cap(m,row,dark);
      prev=row;
    }
    const half=prev;
    for(let k=0;k<4;k++){
      const a=[.47,.815,1.2,PI/2][k];
      const row=half.map(([x,y,z],i)=>[x*cos(a),y,z+nose[i]*sin(a)]);
      for(let j=0;j<profile.length-1;j++){
        if(j===3||j===5)continue;
        const end=(j===2||j===4)?j+2:j+1;
        const q=[prev[end],row[end],row[j],prev[j]];
        if(j===2||j===4&&k>=2)pane(m,q,j===2?(k===2?glass:'#354852'):'#273941',broken);
        else if(j>=6)m.quad(...q,belly);
        else paint(m,q);
      }
      prev=row;
    }
    // Sliding door runners, six round cabin lights and painted trim.
    if(!broken||s>0){
      const flank=(y,z,h,w,color)=>m.quad([s*1.474,y,z],[s*1.474,y,z+w],
        [s*1.474,y+h,z+w],[s*1.474,y+h,z],color);
      flank(2.84,-1.89,.054,4.14,steel);flank(1.81,-1.84,.045,4.11,green);
      for(const z of [.99,2.27])flank(1.81,z,.99,.032,dark);
      flank(2.1,2.08,.063,.17,rim);
      for(const z of [-2.85,-1.99,-1.1,-.22,.69,1.64]){
        const i=rows.findIndex(a=>a[0]>=z),l=rows[i-1],r=rows[i];
        const d=(r[1]-l[1])/(r[0]-l[0]),x=l[1]+(z-l[0])*d+.012;
        const edge=round('x',s*x,2.36,z,10,.218),a=round('x',s*(x+.021),2.36,z,10,.177);
        for(const p of edge.concat(a))p[0]+=s*d*(p[2]-z);
        join(m,edge,a,broken?rust:dark);cap(m,a,broken?rubber:'#314550');
        if(!broken)m.tri(...a.slice(1,4).map(([x,y,z])=>[x+s*.008,y,z]),'#99abb2');
      }
    }
    if(!broken){
      column(m,'z',s*1.32,1.61,0,9,[
        [-2.87,.13,dark],[-2.64,.282,green],[-1.88,.312,olive],
        [-1.01,.31,khaki],[.35,.31,green],[1.63,.32,olive],
        [2.44,.299,khaki],[2.75,.215,olive],[2.86,.13,green]],true);
      for(const z of [-1.97,-.51,1.17,2.12]){
        join(m,round('z',s*1.32,1.61,z,9,.326),round('z',s*1.32,1.61,z+.066,9,.326),steel);
      }
      m.beam(s*.27,2.44,5.18,s*.74,3.01,4.57,.033,dark);
      m.beam(s*.35,2.69,5.012,s*.817,3.064,4.48,.026,dark);
      m.beam(s*.78,1.27,4.14,s*.95,.94,4.62,.038,dark);
      column(m,'z',s*.633,1.498,0,9,[[4.41,.138,green],[4.756,.139,olive],
        [4.778,.102,steel],[4.789,.087,'#dbd8bb']]);
      m.box(s*1.389,2.26,2.91,.067,.071,.085,s<0?'#ab4533':'#86b179');
    }
    // The pair of raised pods is blended into a low swept roof.
    column(m,'z',s*.55,3.81,0,10,[
      [-2.93,.19,green,.12],[-2.15,.59,olive,.49],[-.45,.665,khaki,.68],
      [1.32,.56,olive,.56],[1.88,.465,green,.42],[2.63,.409,olive,.39],
      [2.77,.35,steel,.331],[2.73,.315,rubber,.301]],true);
    if(!broken){
      column(m,'x',s,3.93,-.95,9,[[0,.589,steel,.33],[s*.21,.516,dark,.31],
        [s*.32,.456,rubber,.305]]);
      for(let j=0;j<5;j++)m.beam(s*1.324,3.75,-1.31+.142*j,s*1.324,4.16,-1.24+.142*j,.03,steel);
      for(const z of G.vehicleMarks(false,.195,.665))m.beam(s*1.17,3.15,z,s*.625,3.75,z,.127*stripeScale,white);
    }
  }
  column(m,'y',0,0,-.36,10,[[4.16,.83,olive],[4.51,.61,olive],[4.65,.45,khaki],[4.7,.32,dark]]);
  if(broken)return;
  column(m,'y',0,0,-.36,9,[[4.63,.176,steel],[4.85,.178,dark],[4.9,.26,rim],
    [5.01,.26,steel],[5.06,.153,dark],[5.25,.167,steel]]);
  for(const s of [-1,1]){
    m.beam(s*.425,4.5,-.35,s*.14,5.11,-.18,.063,dark);
    m.beam(s*.267,4.49,-.76,s*.21,5.07,-.56,.052,steel);
  }
}
function gear(m){
  for(const s of [-1,1]){
    // Main wheels and paired front wheels with recessed centres.
    for(const [x,y,z,r,w] of [[1.88,.445,-1.62,.445,.152],[.136,.293,3.32,.293,.109]]){
      column(m,'x',s*x,y,z,12,[
        [-s*w,.7*r,steel],[-s*w*.57,r,rubber],[s*w*.57,r,rubber],[s*w,.76*r,rubber],
        [s*w,.515*r,dark],[s*w*.95,.414*r,green],[s*w*1.1,.19*r,steel]],true);
    }
    m.beam(s*1.07,2.04,-.23,s*1.755,.461,-1.62,.117,steel);
    m.beam(s*.86,1.197,-2.61,s*1.755,.461,-1.62,.082,dark);
    m.beam(s*1.435,2.44,-1.82,s*1.755,.461,-1.62,.087,rim);
    m.beam(s*1.306,3.05,-1.955,s*1.583,1.62,-1.733,.119,steel);
    m.beam(0,.29,3.32,s*.45,1.07,2.88,.076,dark);
  }
  m.beam(0,.29,3.32,0,1.2,3.32,.113,rim);
}
function boom(m){
  let last;
  for(const [z,y,r] of [[-2.4,3.055,.87],[-3.2,3.08,.78],[-4.28,3.116,.665],[-5.65,3.18,.599],
     [-7.02,3.22,.47],[-8.23,3.27,.39],[-9.67,3.31,.326],[-11.26,3.35,.248]]){
    const ring=round('z',0,y,z,10,r);
    if(last)for(let i=0;i<10;i++){
      const j=(i+1)%10;
      paint(m,[last[i],last[j],ring[j],ring[i]]);
    }
    last=ring;
  }
  cap(m,last,green);
  for(const s of [-1,1]){
    const f=(x,y,z)=>[s*x,y,z];
    const fin=(a,b)=>m.quad(f(a[2],a[1],a[0]),f(b[2],b[1],b[0]),f(b[5],b[4],b[3]),f(a[5],a[4],a[3]),a[6]);
    const sections=[[-10.19,3.12,.174,-11.33,3.16,.19,olive],
      [-11.49,4.85,.114,-12.58,4.94,.121,khaki],[-11.94,5.46,.089,-12.66,5.44,.083,steel]];
    for(let i=0;i<2;i++){
      const a=sections[i],b=sections[i+1];fin(a,b);
      const n=s<0?0:3;
      m.quad(f(a[n+2],a[n+1],a[n]),f(-a[n+2],a[n+1],a[n]),
        f(-b[n+2],b[n+1],b[n]),f(b[n+2],b[n+1],b[n]),olive);
    }
    const p=f(.143,3.44,-8.47),q=f(2.36,3.295,-9.41),
      r=f(2.28,3.31,-10.04),t=f(.16,3.44,-9.64);
    m.quad(p,q,r,t,green);
    m.beam(...p,...q,.096,olive);
    m.beam(...f(.18,3.2,-9.69),...f(0,1.58,-10.21),.056,steel);
    m.beam(...f(.11,3.25,-11.05),...f(0,1.58,-10.21),.043,dark);
  }
  for(const z of G.vehicleMarks(false,.185,-5.455)){
    const r=.606+.05*(z+5.64);
    // Narrow both edges symmetrically along the existing tapered skin.
    const edge=t=>round('z',0,3.18,z+.128*t,10,r+.008*t);
    join(m,edge((1-stripeScale)/2),edge((1+stripeScale)/2),white);
  }
  m.quad([-.089,5.46,-11.94],[.089,5.46,-11.94],[.083,5.44,-12.66],[-.083,5.44,-12.66],steel);
  m.beam(...tail,.15,5.17,-12.24,.19,dark);
  m.beam(0,2.67,-6.59,0,2.69,-5.01,.15,green);
  m.beam(0,3.72,-6.29,0,4.04,-6.435,.043,steel);
  m.beam(0,3.37,-12,0,3.37,-11.1,.055,steel);
}
function rotor(m,small){
  const n=small?3:5;
  column(m,small?'x':'y',0,0,0,8,small?
    [[-.184,.046,rim],[-.08,.178,steel],[.067,.135,dark]]:
    [[-.168,.25,dark],[0,.44,steel],[.126,.31,rim],[.22,.204,dark]],true);
  for(let i=0;i<n;i++){
    const a=2*PI*i/n,c=cos(a),s=sin(a);
    const p=(u,v,h=0)=>small?[h,u*c-v*s,u*s+v*c]:[u*c-v*s,h,u*s+v*c];
    let last;
    const sections=small?[[.12,0,.063],[.37,.015,.109],[1.19,.079,.095],[1.36,.091,.09],[1.53,.1,.087]]:
      [[.35,0,.087],[1.33,.047,.18],[8.93,.18,.214],[9.51,.24,.207],[9.91,.335,.16]];
    for(const [k,[u,v,w]] of sections.entries()){
      const tilt=small?.022:.041,up=small?0:.023*u;
      const row=[p(u,v-w,up+tilt),p(u,v+w,up-tilt)];
      if(last)m.quad(last[0],last[1],row[1],row[0],k===1?steel:k===4?sun:k===3?rim:'#343832');
      last=row;
    }
    if(!small){
      m.beam(...p(.32,0),...p(1.42,.054),.127,dark);
      m.beam(...p(.24,-.25,-.11),...p(.94,.046,.09),.061,rim);
    }
  }
}
function build(body,blades,fan){
  cabin(body,false);gear(body);boom(body);
  // Shallow side silhouettes from the reference, with a dark recessed face.
  for(const s of [-1,1]){
    body.box(s*2,2.14,-.27,1.52,.11,.73,olive);
    body.beam(s*1.35,2.91,-.9,s*2.52,2.16,-.51,.068,green);
    body.beam(s*1.38,2.77,.57,s*2.45,2.16,.03,.067,green);
    column(body,'z',s*2.4,1.75,0,10,[[-1.42,.206,dark],[-1.27,.291,green],
      [.56,.291,'#8a8a78'],[.69,.264,steel],[.698,.227,dark]],true);
  }
  rotor(blades,false);rotor(fan,true);
}
// A damaged blade is a strip of twisted metal. Its front and back edges
// follow different curves so even the folded sections catch the light.
function blade(m,points){
  let prev;
  for(let i=0;i<points.length;i++){
    const [x,y,z,w,t]=points[i],a=points[max(0,i-1)],b=points[min(points.length-1,i+1)];
    const yaw=atan2(b[0]-a[0],b[2]-a[2]),u=w*cos(yaw),v=w*sin(yaw);
    const row=[[x-u,y+t,z+v],[x+u,y-t,z-v]];
    if(prev){
      m.quad(prev[1],prev[0],row[0],row[1],i%2?steel:ash);
      m.beam(...prev[1],...row[1],.047,i%2?rust:rim);
    }
    prev=row;
  }
}
function brokenRotor(m){
  const hub=[-.49,3.8,-.81];
  m.beam(-.15,3.06,-.37,...hub,.27,dark);
  m.beam(.47,3.22,-.92,...hub,.105,rim);
  column(m,'y',...hub,9,[[-.17,.23,dark],[.02,.47,steel],[.19,.25,ash]],true);
  const tips=[
    [[.7,3.96,-1.59],[.98,3.77,-2.14],[1.24,3.68,-2.38]],
    [[1.12,3.62,.24],[2.25,2.83,1.99],[2.71,1.26,3.91],[3.17,.18,4.23],[4.32,.08,4.01]],
    [[-.21,3.76,.36],[.81,3.4,2.22],[.72,2.88,3.76],[.81,3.14,4.39]],
    [[-1.79,3.63,.37],[-2.44,2.31,.84],[-3.38,.29,1.76],[-4.7,.1,2.63],[-5.37,.078,2.54]],
    [[-1.36,3.89,-1.65],[-1.52,3.11,-2.23],[-1.81,1.14,-3.69],[-2.41,.2,-4.59]]
  ];
  for(const [j,row] of tips.entries()){
    const p=blend(hub,row[0],.72);
    m.beam(...hub,...p,.16,steel);
    blade(m,[p,...row].map(([x,y,z],i)=>[x,y,z,i===0?.08:.206-.016*i,
      (j%2?1:-1)*min(.04,.28*y)*(i%2?1:-1)]));
  }
}
// Torn seams remain open at both ends. Each segment has its own local
// origin, used both during the bounce and on all later visits to the site.
function tube(m,rows){
  let prev;
  for(let k=0;k<rows.length;k++){
    const [z,y,r]=rows[k],cut=k===0||k===rows.length-1;
    const row=round('z',0,y,z,10,r);
    if(cut)for(let i=0;i<10;i++)row[i][2]+=.205*sin(i*8+k);
    for(let i=0;i<10;i++){
      const j=(i+1)%10;
      if(prev&&!(cut&&i===2))m.quad(prev[i],prev[j],row[j],row[i],(i+k)%4?ash:rust);
      if(cut||k===1)m.beam(...row[i],...row[j],.041,cut?rim:steel);
    }
    prev=row;
  }
}
function fragments(){
  const tubeA=new Mesh(),fin=new Mesh(),sliver=new Mesh();
  tube(tubeA,[[1.54,.65,.59],[.76,.56,.52],[-.65,.47,.46],[-1.54,.409,.37]]);
  tube(fin,[[1.67,.43,.385],[.16,.33,.31],[-.93,.268,.24]]);
  for(const side of [-1,1]){
    const a=side*.09;
    fin.quad([a,.29,.12],[a,.23,-1],[a+.79,1.39,-1.94],[a+.79,1.63,-1.1],side>0?steel:ash);
    fin.tri([a+.79,1.63,-1.1],[a+.79,1.39,-1.94],[a+.67,1.87,-1.7],rust);
    fin.quad([0,.31,.11],[side*(side>0?.83:1.55),.1,.12],
      [side*(side>0?.77:1.47),.1,.52],[0,.36,1.12],side>0?ash:steel);
  }
  fin.beam(.03,.33,.07,.87,1.66,-1.14,.083,rim);
  fin.beam(.1,.43,-1,.87,1.49,-1.94,.09,steel);
  fin.beam(.79,1.47,-1.62,.33,1.47,-1.62,.17,dark);
  const pivot=[.33,1.47,-1.62];
  for(const p of [[-.18,.23,-1.81],[.22,1.95,-.89],[.49,1.71,-2.03]])fin.beam(...pivot,...p,.13,steel);
  blade(sliver,[[0,.087,1.89,.144,.04],[.28,.09,.63,.183,-.037],[.22,.13,-.84,.184,.023],
    [0,.28,-1.45,.14,.116],[-.24,.19,-1.64,.17,.07]]);
  return [tubeA,fin,sliver];
}
function hulk(m){
  // Crushed landing gear and a shortened broken rear, with torn edges.
  const mesh=new Mesh();cabin(mesh,true);
  const remap=([x,y,z])=>[x-.102*(y-2),max(.01,(y-.83)*.875-.035*x),z];
  for(const g of mesh.buckets.values()){
    const data=g.data;
    const p=i=>remap([data[i],data[i+1],data[i+2]]);
    for(let i=0;i<g.size;i+=21)m.tri(p(i),p(i+7),p(i+14),i%4?ash:rust);
  }
  for(const z of [-2.2,-1.67,-.78,.26,1.62]){
    const row=round('z',0,1.35,z,9,1.21,1.13);
    for(let j=0;j<9;j++)m.beam(...row[j],...row[(j+1)%9],.077,dark);
  }
  m.box(0,.42,-.57,2.5,.075,6.45,ash);
  brokenRotor(m);
  tube(m,[[-3.12,1.98,.677],[-4.12,1.84,.594],[-4.94,1.62,.559]]);
  m.beam(-.6,.33,-4.01,-.96,1.91,-5.14,.28,steel);
  m.beam(.47,.67,-4.17,.9,1.29,-4.98,.23,dark);
  for(const s of [-1,1]){
    m.beam(s*1.33,.32,2.48,s*1.74,.14,-1.7,.228,dark);
    m.tri([s*1.18,.33,-2.88],[s*1.84,.12,-2.44],[s*1.34,.97,-1.59],rust);
  }
}
G.AirTraffic={main,tail,chance,create,advance,sample,hit,point,roof,build,hulk,fragments};
})(window);
