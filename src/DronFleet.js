(function(G){
'use strict';
const window={};
/*FLEETSRC*/
const {Mesh,Guards,Cameo,buildVehicle,Quad}=window;
// Separate the original cupola, barrel, fittings and painted roof stripes
// once per LOD. The platform and protective screens stay on the hull.
// Both collision and display consume these exact same local vertices.
const apcPivot=-1.019;
function buildAPC(body,top,friendly,detail){
 buildVehicle(body,5,friendly,detail);
 const g=body.buckets.get(0),v=g.data;
 const dst=new Float32Array(g.size);
 let i=0,k=0;
 for(let j=0;j<g.size;j+=21){
  const upper=v[j+1]>1.86&&v[j+8]>1.86&&v[j+15]>1.86;
  if(upper){
   for(let p=0;p<21;p++)dst[k++]=v[j+p]-(p%7===2?apcPivot:0)
  }else{
   if(i!==j)v.copyWithin(i,j,j+21);
   i+=21
  }
 }
 g.size=i;body.triangles=i/21;
 top.buckets.set(0,{data:dst.slice(0,k),size:k});top.triangles=k/21
}
/*VITOKMOTION*/
// Only explicitly spawned traffic may use the two mobile variants. Keep
// them out of the random roadside wreck pool and the regular spawn table.
for(const [kind,name,chassis,height] of [[9,'Мобильная ПВО',7,2.825],[10,'РСЗО',4,2.99]]){
 const [width,,length]=window.vehicleSize[kind];
 const template=Race.types[chassis];
 Race.types[kind]=[name,0,template[2],Race.types[8][3],template[4]];
 Salvage.sizes[kind]=[width,height,length]
}
/*VITOKBRIDGE*/
function unpack(m,shift=[0,0,0]){
 const {data,size}=m.buckets.get(0);const a=new Float32Array(size/7*6);
 for(let i=0,k=0;i<size;i+=7,k+=6){
  a[k]=-(data[i]+shift[0]);a[k+1]=data[i+1]+shift[1];a[k+2]=-(data[i+2]+shift[2]);
  for(let j=3;j<6;j++)a[k+j]=Math.min(255,data[i+j]);
 }
 return a
}
function join(...ar){const a=new Float32Array(ar.reduce((s,v)=>s+v.length,0));let at=0;for(let v of ar){a.set(v,at);at+=v.length}return a}
function create(pool){
 const memo=new Map();
 function keep(key,fn){if(!memo.has(key))memo.set(key,fn());return memo.get(key)}
 function model(tag,shift=[0,0,0]){
 return keep([tag,...shift].join(','),()=>{
  const bin=Uint8Array.from(atob(pool[tag]),ch=>ch.charCodeAt(0)),v=new DataView(bin.buffer),a=new Float32Array(bin.length/9*6);
  for(let i=0,k=0;i<bin.length;i+=9,k+=6){
   for(let j=0;j<3;j++){a[k+j]=(v.getInt16(i+2*j,true)/(tag==='cruise'?2000:3600)+shift[j])*(j===1?1:-1);a[k+j+3]=bin[i+j+6]}
  }
  return a
 })
 }
 const body=new Mesh(),blades=new Mesh(),fan=new Mesh();
 AirTraffic.build(body,blades,fan);
 const heli=unpack(body),tail=unpack(fan),rotor=unpack(blades);
 // The model's original hub labels are shared with the Vitok quad shader.
 // Project four spinning hubs in local axes, before pitch and bank.
 const hubMesh=new Mesh(),bodyMesh=new Mesh();
 Quad.build(bodyMesh,hubMesh);
 const shell=unpack(bodyMesh);
 // Catalogue meshes use a different visual scale. Bake the selected
 // silhouette into the body once so replay and stereo cost no extra draw.
 // Do not transform the cached workshop model or the collision geometry.
 const variants=[];
 function quadShell(load){
  const n=load===1||load===2?load:0;
  if(variants[n])return variants[n];
  const art=model('item'+n),mesh=join(shell,art);
  let minZ=Infinity,maxZ=-Infinity,top=-Infinity;
  for(let i=0;i<art.length;i+=6){
   top=Math.max(top,art[i+1]);minZ=Math.min(minZ,art[i+2]);maxZ=Math.max(maxZ,art[i+2])
  }
  const mid=(minZ+maxZ)*.5;
  for(let i=shell.length;i<mesh.length;i+=6){
   mesh[i]*=.48;mesh[i+1]=(mesh[i+1]-top)*.48-.047;mesh[i+2]=(mesh[i+2]-mid)*.48-.018
  }
  return variants[n]=mesh
 }
 const hubs=Array.from({length:4},(_,i)=>({x:i%2?-.242:.242,z:i<2?.222:-.222,mesh:[]}));
 for(const b of hubMesh.buckets.values())for(let j=0;j<b.size;j+=7){
  const v=b.data,f=hubs[Math.floor(v[j+6]/51)-1];
  f.mesh.push(-v[j]-f.x,v[j+1],-v[j+2]-f.z,v[j+3],v[j+4],v[j+5])
 }
 for(const hub of hubs)hub.mesh=new Float32Array(hub.mesh);
 function basis(yaw,pitch,roll){
  const a=Math.cos(yaw),b=Math.sin(yaw),h=Math.cos(pitch),k=-Math.sin(pitch),c=Math.cos(roll),s=Math.sin(roll);
  return [a*c+b*k*s,h*s,b*c-a*k*s,b*k*c-a*s,h*c,-b*s-a*k*c,-b*h,k,a*h]
 }
 function spin(B,t){
  const c=Math.cos(t),s=Math.sin(t);
  return [B[0]*c+B[6]*s,B[1]*c+B[7]*s,B[2]*c+B[8]*s,B[3],B[4],B[5],
          B[6]*c-B[0]*s,B[7]*c-B[1]*s,B[8]*c-B[2]*s]
 }
 function drawQuad(items,q,t,scale=1,load=0){
  const yaw=Math.PI-q.yaw,pitch=q.lean??(q.pitch-Quad.lean),roll=q.roll||0;
  const B=basis(yaw,pitch,roll);if(scale!==1)for(let i=0;i<9;i++)B[i]*=scale;
  items.push({mesh:quadShell(load),x:q.x,y:q.y,z:q.z,yaw,pitch,roll,scale,matrix:B,hot:1});
  // A dim status lamp under the front lip, just above the payload. Only
  // powered pursuers carry it. Use the same body matrix as the rotor hubs.
  if(q.beacon){
   const pulse=(.5+.5*Math.cos(t*7.7))**8;
   items.push({x:q.x-B[3]*.036-B[6]*.181,y:q.y-B[4]*.036-B[7]*.181,z:q.z-B[5]*.036-B[8]*.181,
    plume:'led',scale:scale*(.128+.069*pulse),alpha:.1+.79*pulse})
  }
  for(const hub of hubs){
   const {x,z,mesh}=hub,angle=t*196*Math.sign(x*z);
   items.push({mesh,x:q.x+B[0]*x+B[6]*z,y:q.y+B[1]*x+B[7]*z,z:q.z+B[2]*x+B[8]*z,
    yaw:yaw+angle,pitch,roll,scale,matrix:spin(B,angle)})
  }
 }
 const bedModel=new Mesh();buildVehicle(bedModel,0,true,true);
 const bed=unpack(bedModel,[0,0,1.52]);
 const mounts=[[0,1.86,.42],[0,2.06,-.24],[0,2.17,0],[0,3.11,1.49],[0,3.455,-1.36],[0,2.448,-.93-apcPivot]];
 function fixture(c,contact=false){
  if(c.cargo)return model(c.cargo+'-cargo',[0,1.46,-1.98]);
  // The new vehicles use the actual kit for contact in both LODs. On
  // the truck it fits beside the cab stripes, below the clearance limit.
  if(c.jam&&c.kind===9)return model('aerial',[0,2.779,-.665]);
  if(c.jam&&c.kind===10)return keep('aerial:cab',()=>{
   const mesh=model('aerial').slice();
   for(let j=0;j<mesh.length;j+=6){
    mesh[j]=mesh[j]*.64-.682;
    mesh[j+1]=mesh[j+1]*.64+3.157;
    mesh[j+2]=mesh[j+2]*.64-2.616
   }
   return mesh
  });
  // Preserve the original contact surface independently of the cosmetic roof kit.
  if(c.jam&&c.kind<6)return model(contact?'aerial-contact':'aerial',mounts[c.kind]);
 }
 // The bed camera's local origin is 1.52 m behind the vehicle origin.
 // Cache a single equipped body, shared by both eyes at no extra draw cost.
 function equippedBed(){
  return keep('bed:car',()=>join(bed,model('aerial',[0,mounts[0][1],mounts[0][2]+1.52])))
 }
 // Split marked vertices around the axle pivots authored by Mesh.wheel().
 // One immutable body and wheel set per paint scheme and detail level.
 function parts(car,dist){
  const {kind:k,friendly:f}=car,cage=k===5||k===7;
  if(k===8)return {base:heli};
  const stage=k===10?Math.round((car.rackLift||0)*16):0;
  const detail=dist<46,key=['body',k,!!f,!!cage,detail,stage].join('.');
  return keep(key,()=>{
   const base=new Mesh(),turret=cage?new Mesh():null;
   if(k===7){Cameo.build(base,turret,f,detail);Guards.hull(base,detail);Guards.build(k,turret,detail,f)}
   else if(k===5){buildAPC(base,turret,f,detail);Guards.build(k,base,detail,f)}
   else if(k===10)window.mobileModels.truck(base,f,detail,false,stage/16);
   else buildVehicle(base,k,f,detail);
   const main=[],wheels=[],{data:v,size}=base.buckets.get(0);
   for(let j=0;j<size;j+=21){
    const axle=v[j+6]-1,side=v[j]>0?1:0,n=axle*2+side;
    let chunk=main,y=0,z=0;
    if(base.axles&&axle>=0&&axle<base.axles.length){
     const pivot=base.axles[axle];y=pivot.y;z=pivot.z;
     let item=wheels[n]??={y,z,n,vertices:[]};chunk=item.vertices
    }
    for(let i=j;i<j+21;i+=7)chunk.push(-v[i],v[i+1]-y,z-v[i+2],v[i+3],v[i+4],v[i+5])
   }
   const axles=base.axles,tracks=k===7||k===9;
   // The two fixed rear axles of trucks and APCs share a virtual centre.
   // Both forward APC axles steer around it, each with its own radius.
   const fixed=axles?.length>2?2:1;
   const rear=axles?(axles[0].z+axles[fixed-1].z)*.5:0;
   const span=tracks?0:axles?axles.at(-1).z-rear:4.917; // Distant single-mesh truck.
   for(const part of wheels)if(part){
    part.mesh=new Float32Array(part.vertices);delete part.vertices;
    part.hub=axles[part.n>>1].track*(part.n%2?-1:1);
    part.arm=!tracks&&part.n>=fixed*2?part.z-rear:0
   }
   return {base:new Float32Array(main),turret:turret&&unpack(turret),wheels:wheels.filter(Boolean),axles,span}
  })
 }
 function vehicle(car,distance){return parts(car,distance).base}
 // Use exactly the same quantized mesh stage for the decorative effect.
 function rackMouth(car,side){
  return window.mobileModels.truckMouth(Math.round((car.rackLift||0)*16)/16,side)
 }
 const poses=new Float32Array(64);
 // Short world-space streak and gas cloud. Geometry is shared by the
 // whole fleet. Replays use the stored pose instead of the current driver.
 const tracer=shrapnel('#ffcf7e',.058*3,.058*3,1.48);
 function pulse(items,q,d,top,fx){
  const age=q.flare;
  if(!(age>=0&&age<.76)||d>214)return;
  const apc=q.kind===5,k=apc?1:1.75,flash=apc?.07:.105;
  const h=apc?2.231:Cameo.flash[1],l=apc?1.99-apcPivot:Cameo.flash[2]+.025;
  function lamp(base){
   const b=base.matrix;
   const x=base.x+h*b[3]-l*b[6],y=base.y+h*b[4]-l*b[7],z=base.z+h*b[5]-l*b[8];
   return {x,y,z,dx:-b[6],dy:-b[7],dz:-b[8]}
  }
  let light;
  if(age<flash){
   const a=lamp(top),fade=1-age/flash;
   const len=.21*k;
   const p={x:a.x+len*a.dx,y:a.y+len*a.dy,z:a.z+len*a.dz};
   items.push({...p,plume:'glow',scale:(.79+.56*fade)*k,alpha:.79+.21*fade});
   items.push({x:p.x+.57*len*a.dx,y:p.y+.57*len*a.dy,z:p.z+.57*len*a.dz,
    plume:'glow',scale:(.33+.36*fade)*k,alpha:.24+.41*fade});
   light={...p,power:k*(.035+.108*fade),nvAge:age,reach:91*k,gain:apc?.53:.75,duration:flash};
   fx?.push(light)
  }
  function anchor(p){
   if(!p)return lamp(top);
   const b=basis(p.yaw,p.pitch||0,p.roll||0),off=apc?apcPivot:0;
   return lamp({x:p.x-off*b[6],y:p.y-off*b[7],z:p.z-off*b[8],matrix:spin(b,p.pan||0)})
  }
  const cue=q.shotPose,a=anchor(cue);
  // AssaultRoads owns the full crossfire streak, including its impact.
  const local=apc&&!cue?.crossfire&&d<136,flight=.112,speed=93;
  if(local&&age<flight){
   const t=.94+age*speed;
   const streak={mesh:tracer,x:a.x+t*a.dx,y:a.y+t*a.dy,z:a.z+t*a.dz,
    yaw:Math.atan2(a.dx,-a.dz),pitch:Math.asin(a.dy),hot:1,age};
   items.push(streak);
   if(fx){
    if(light)light.tracer=streak;
    else fx.push({x:streak.x,y:streak.y,z:streak.z,power:0,tracer:streak})
   }
  }
  if(local&&G.AssaultRoads?.ricochet){
   const end=.94+flight*speed;
   function impact(p,t){
    if(t<0||t>=.32)return;
    const b={x:p.x+end*p.dx,y:p.y+end*p.dy,z:p.z+end*p.dz};
    G.AssaultRoads.ricochet(items,p,b,t)
   }
   impact(a,age-flight);
   if(cue?.earlier)for(const p of cue.earlier)impact(anchor(p),age+cue.fired-p.fired-flight)
  }
  if(d<149){
   const u=age/.76,drift=k*(.28+1.78*u);
   items.push({x:a.x+drift*a.dx+.38*u,y:a.y+drift*a.dy+u*.88,z:a.z+drift*a.dz,
    plume:'exhaust',scale:k*(.65+1.58*u),alpha:(1-u)*.58})
  }
 }
 function draw(items,q,distance,time,fx,city){
  const b=parts(q,distance);
  const lift=city&&G.DronChassis.suspension(q,city,b.axles);
  // Only the rendered sprung mass moves. Traffic, the collision mesh and
  // recorded firing coordinates stay in world space at the original pose.
  const curve=b.span&&q.steer?Math.tan(q.steer)/b.span:0;
  // Only the sprung body leans farther out, including when reversing.
  // Limit the additional displacement to a few centimetres at the sill.
  const lateral=curve*(q.speed||0)**2;
  const lean=(q.kind===5?.016:q.kind>=3?.022:.03)*lateral/(6+Math.abs(lateral));
  const pitch=(q.pitch||0)+(lift?.pitch||0),roll=(q.roll||0)+(lift?.roll||0)+lean;
  const sy=Math.sin(q.yaw),cy=Math.cos(q.yaw),sp=Math.sin(pitch),cp=Math.cos(pitch);
  const raised=q.y+(lift?.dy||0);
  const local=(mesh,x=0,y=0,z=0,yaw=q.yaw,pit=pitch,bank=roll)=>{
   const u=x*Math.cos(roll)+y*Math.sin(roll),v=y*Math.cos(roll)-x*Math.sin(roll),h=z*cp-v*sp;
   items.push({mesh,x:q.x+sy*h-cy*u,z:q.z-cy*h-sy*u,y:raised+v*cp+z*sp,yaw,pitch:pit,roll:bank,hot:1})
  };
  local(b.base);
  if(q.kind===8){
   // The road controller owns the regular helicopter. Use its mission
   // clock, also on the replay path. Scripted aircraft sample their own paths.
   const plan=q.airPlan??q;
   if(plan.pad&&plan.leg&&!q.falling&&!q.wreck&&!q.landed&&distance<380){
    G.DronRender?.heatFlares?.(items,q.age,t=>{
     if(t>plan.leg*.75&&t<plan.leg*1.25+plan.wait)return;
     return G.DronTraffic?.airPosition?.(plan,t,{})
    },3,Infinity,plan)
   }
   // Spin about the airframe's local up and right axes, including
   // while the helicopter banks or rolls over during a replay.
   const B=basis(q.yaw,pitch,roll),t=time||0;
   // Keep the spin angles available to film consumers of the item list.
   local(rotor,...AirTraffic.main,q.yaw+t*25);
   items[items.length-1].matrix=spin(B,t*25);
   local(tail,...AirTraffic.tail,q.yaw,pitch+t*38);
   const M=B.slice(),c=Math.cos(t*38),s=Math.sin(t*38);
   for(let i=0;i<3;i++){
    M[3+i]=B[3+i]*c+B[6+i]*s;
    M[6+i]=B[6+i]*c-B[3+i]*s
   }
   items[items.length-1].matrix=M;
   return
  }
  const extra=fixture(q);
  if(b.turret){
   local(b.turret,0,0,q.kind===5?apcPivot:0,q.yaw+(q.pan||0));
   const top=items[items.length-1];
   top.matrix=spin(basis(q.yaw,pitch,roll),q.pan||0);
   if(extra)items.push({...top,mesh:extra});
   pulse(items,q,distance,top,fx)
  }else if(extra)local(extra);
  if(b.wheels.length){
   // Vertex conversion flips local X. The even slot now holds the right
   // wheel, so a right turn shortens its path, even on a pivot in place.
   Mesh.wheelPose(b.axles,q.wheelTravel??((q.phase||0)*(q.speed||0)),-(q.wheelTurn||0),poses);
   const grade=q.pitch||0,bank=q.roll||0,B=basis(q.yaw,grade,bank);
   for(const wheel of b.wheels){
    const {mesh,arm,hub,y,z}=wheel,k=wheel.n*4;
    // Ackermann geometry. Steer at the actual hub, then roll about
    // that wheel’s local axle. Keep pitch and bank in the road frame.
    const steer=curve&&arm?Math.atan2(curve*arm,1-curve*hub):0;
    const M=steer?spin(B,steer):B.slice(),C=poses[k+2],S=poses[k+3];
    for(let i=0;i<3;i++){
     const along=M[6+i];
     M[3+i]=B[3+i]*C-along*S;M[6+i]=B[3+i]*S+along*C
    }
    // Wheel meshes retain their authored side offsets for the exterior
    // camera. Undo the orbit that steering would give those offsets.
    items.push({mesh,x:q.x+y*B[3]-z*B[6]+hub*(B[0]-M[0]),
     y:q.y+y*B[4]-z*B[7]+hub*(B[1]-M[1]),
     z:q.z+y*B[5]-z*B[8]+hub*(B[2]-M[2]),
     yaw:q.yaw+steer,pitch:grade-Math.atan2(S,C),roll:bank,matrix:M,hot:1})
   }
  }
 }
 // Extend the scorched mantlet in the turret's own coordinates. A thrown
 // turret and the one still on the chassis share the same profile.
 function burntGun(m,base){
  const ring=(z,r)=>Array.from({length:8},(_,i)=>{
   const a=i*Math.PI/4;
   return [r*Math.cos(a),base+.30-.018*(z-1.84)+r*Math.sin(a),z]
  });
  const iron='#403c37',soot='#252323',rust='#674432';
  let prev=ring(1.72,.133);
  // Breech collar, thermal jacket, sleeve and the dark recessed bore.
  for(const [z,r,color] of [[1.94,.132,iron],[2.83,.121,rust],[2.9,.156,soot],
    [3.65,.137,iron],[3.72,.105,rust],[5.16,.093,iron],[5.2,.121,soot],
    [5.32,.121,rust],[5.37,.091,soot],[5.88,.087,iron],[5.88,.062,'#887a68'],
    [5.69,.062,'#141311']]){
   const next=ring(z,r);
   for(let j=0;j<8;j++){
    const k=(j+1)%8;
    m.quad(prev[j],next[j],next[k],prev[k],color)
   }
   prev=next
  }
  for(let i=2;i<8;i++)m.tri(prev[0],prev[i-1],prev[i],'#10100f')
 }
 function remnant(q){
  if(q.airPart)return keep('airParts',()=>AirTraffic.fragments().map(m=>unpack(m)))[q.airPart-1];
  if(q.kind==null)return tripod;
  return keep('wreck'+q.kind+'-'+!!q.detached+'-'+!!q.fragment,()=>{
    const m=new Mesh();
    if(q.kind===8)AirTraffic.hulk(m);
    else if(q.kind===9)window.mobileModels.tracked(m,false,true,true);
    else if(q.kind===10)window.mobileModels.truck(m,false,true,true);
    else if(q.fragment)Salvage.top(m,7);
    else Salvage.build(m,q.kind,!!q.detached,false);
    if(q.kind===7&&(q.fragment||!q.detached))burntGun(m,q.fragment?0:Salvage.deck);
    const mesh=unpack(m);
    // Fold the damaged rotor tips inward. Long blades must not lift
    // the cabin off the ground when it settles on its side.
    if(q.kind===8)for(let i=0;i<mesh.length;i+=6){
     const x=mesh[i];
     if(Math.abs(x)>1.65)mesh[i]=Math.sign(x)*(1.65+.22*(1-Math.exp(-(Math.abs(x)-1.65)/.22)))
    }
    return mesh
  })
 }
 function shrapnel(hex,w,h,d){
  let m=new Mesh();m.box(0,0,0,w,h,d,hex);return unpack(m)
 }
 const broken=new Mesh();
 window.mobileModels.tripod(broken);
 const tripod=unpack(broken);
 return {vehicle,fixture,remnant,draw,drawQuad,rackMouth,object:model,model,rotor,get drone(){return keep("quad:still",()=>join(quadShell(0),unpack(hubMesh)))},bed,equippedBed,heli,wreck:tripod,debris:shrapnel('#352d2b',.5,.36,.78),spark:shrapnel('#ffc36e',.25,.25,.25),post:model('post'),aircraft:model('aircraft'),cruise:model('cruise'),delta:model('delta'),interceptor:model('interceptor')}
}
G.DronFleet={create,flightBridge,heliFall:HeliFall.plan,aftershock:Aftershock,turnSpeed:Race.turnSpeed,lean:Quad.lean,ui:window.UI,controls:window.Controls,impact:window.Impact}
})(globalThis);
