/* The station forecourt shares its back straight with the service lane.
   All distances are measured from the front door in the station basis. */
(function(G){
'use strict';
const {sin,cos,hypot,PI,abs,max}=Math;
const half=8.45,rim=2.82,outer=8.72,v0=19.78,skew=-.053;
const sides=[-1,1];
const throat=k=>k<0?-11.6:13.05;
function frame(p){
 const station=p.sites.find(s=>s.type==='station');if(!station)return;
 const {x,y,angle}=station,c=cos(angle),s=sin(angle);
 const at=(u,v)=>[x+c*u-s*(v+v0+skew*u),y+s*u+c*(v+v0+skew*u)];
 // A pair of short flared mouths ties the loop to the through street.
 // Their outer ends touch the edge of the asphalt on its actual alignment.
 const street=p.raw.find(e=>e.i===1&&Geo.dist(at(0,17),Geo.project(at(0,17),e.a,e.b))<2.5);
 const front=u=>{
  if(!street)return 14+.13*u;
  const a=at(u,0),b=at(u,35),cross=Geo.intersect([a,b],[street.a,street.b]);
  return cross?Geo.dist(a,cross)-3.28:14+.13*u
 };
 const contains=(X,Z,r=0)=>{
  const u=c*(X-x)+s*(Z-y),v=c*(Z-y)-s*(X-x)-v0-skew*u;
  if(abs(u)>27+r||v< -9.6-r||v>19+r)return false;
  return hypot(max(0,abs(u)-half),v)<outer+r||
    abs(u-throat(Math.sign(u)))<4.8+r&&v>3-r||u>13-r&&u<26+r&&v<2+r
 };
 return {at,front,contains,angle}
}
function place(p){
 if(p.year===1991||!p.blockade||p.blockade.some(v=>v.station))return;
 const f=frame(p);if(!f)return;
 // Two shells on the former planting bed and a truck in the side lay-by.
 for(const [u,v,kind,turn] of [[-4.65,.04,5,1.43],[4.05,-.03,2,-1.26],[21.5,-4.45,3,.44]]){
  const [x,z]=f.at(u,v);
  p.blockade.push({x,z,kind,yaw:f.angle+turn,station:true,birth:-60,static:true,blockade:true})
 }
}
// Shared geometry for the pavement, the map and the vehicle-clearance test.
function loop(radius){
 const ring=[],n=16;
 for(const k of sides){
  for(let i=0;i<n;i++)ring.push([k*(half+radius*sin(i*PI/n)),-k*radius*cos(i*PI/n)]);
  for(let i=0;i<8;i++)ring.push([k*half*(1-i/4),k*radius])
 }
 return ring
}
function entry(f,k,t,left){
 const u=throat(k)+left*(3.05+1.13*t**4);
 return [u,5.1+(f.front(u)-5.1)*t]
}
// Triangulate each top surface along the same diagonal used by DronRender.
// Bin tests hit 2-8 faces locally. The rest of the city only pays the bounds check.
function contact(mesh){
 const cells=new Map();
 let L=Infinity,R=-Infinity,T=Infinity,B=-Infinity;
 function add([x,y,z],[X,Y,Z],[u,v,w]){
  const a=X-x,b=Z-z,c=u-x,d=w-z,D=a*d-b*c;
  if(abs(D)<1e-8)return;
  const left=Math.min(x,X,u),right=max(x,X,u),top=Math.min(z,Z,w),bottom=max(z,Z,w);
  L=Math.min(L,left);R=max(R,right);T=Math.min(T,top);B=max(B,bottom);
  const surface={x,y,z,a:a/D,b:b/D,c:c/D,d:d/D,h:Y-y,k:v-y};
  for(let i=left>>1;i<=right>>1;i++)for(let j=top>>1;j<=bottom>>1;j++){
   const id=i+512*j;
   if(!cells.has(id))cells.set(id,[]);
   cells.get(id).push(surface)
  }
 }
 function hit(x,y,z){
  if(x<L||x>R||z<T||z>B)return false;
  const nearby=cells.get((x>>1)+512*(z>>1));if(!nearby)return false;
  for(const s of nearby){
   const u=x-s.x,v=z-s.z,p=s.d*u-s.c*v,q=s.a*v-s.b*u;
   if(p>=-1e-7&&q>=-1e-7&&p+q<=1.0000001&&y<=s.y+p*s.h+q*s.k+.012)return true
  }
  return false
 }
 function top(a,b,c,d,k){add(a,b,c);add(a,c,d);mesh.quad(a,b,c,d,k)}
 return {hit,top}
}
function build(p,m,{road,floor}){
 const f=frame(p);if(!f)return;
 const {at}=f,old=m.material,near=m.near,{hit,top}=contact(m);
 const pt=([u,v],rise=0)=>{const [x,z]=at(u,v);return [x,road(x,z)+.086+rise,z]};
 const strip=(a,b,c,d,k,h=0)=>top(pt(a,h),pt(b,h),pt(c,h),pt(d,h),k);
 const patch=['#928e80','#898879','#8d8a80','#929084','#898577','#8a887c','#838177'];
 const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
 const arc=loop(outer),mid=loop((outer+rim)/2),inner=loop(rim);
 m.near=false;m.material=233;
 // The slab joints follow each bend. The lower surface shows through the
 // seams, including where the former dirt lane runs under the new concrete.
 for(let i=0;i<arc.length;i++){
  const j=(i+1)%arc.length,a=arc[i],b=arc[j],c=inner[j],d=inner[i];
  strip(a,b,c,d,'#534f46',-.026);
  for(const [part,R,L] of [[0,inner,mid],[1,mid,arc]]){
   const A=mix(R[i],L[i],.01),B=mix(R[j],L[j],.01),C=mix(L[j],R[j],.01),D=mix(L[i],R[i],.01);
   strip(mix(A,B,.017),mix(B,A,.017),mix(C,D,.017),mix(D,C,.017),patch[(i*3+part+(i%5===1?2:0))%patch.length])
  }
 }
 for(const k of sides)for(let i=0;i<6;i++)for(const side of sides){
  const a=entry(f,k,i/6,side),b=entry(f,k,(i+1)/6,side),c=entry(f,k,(i+1)/6,0),d=entry(f,k,i/6,0);
  const h=t=>-.067*t-.006;
  top(pt(a,h(i/6)),pt(b,h((i+1)/6)),pt(c,h((i+1)/6)),pt(d,h(i/6)),patch[(i+side+3)%7])
 }
 // Side lay-by alongside the train hall. Each bay follows the terrain.
 const bay=(i,j)=>[12.6+i*3.14,-9.6+j*2.7];
 for(let i=0;i<4;i++)for(let j=0;j<4;j++){
  const a=bay(i,j),b=bay(i+1,j),c=bay(i+1,j+1),d=bay(i,j+1);
  strip(a,b,c,d,patch[(i+j*3)%patch.length],-.058);
  strip(a,b,mix(b,c,.023),mix(a,d,.023),'#59554a',-.049);
  strip(a,d,mix(d,c,.019),mix(a,b,.019),'#59554a',-.049)
 }
 // Chipped lower surface and a foundation lip at the edge of the hardstand.
 const lip=(a,b,h)=>m.quad(pt(a,h),pt(b,h),pt(b,-.39),pt(a,-.39),'#777267');
 for(let i=0;i<arc.length;i++)lip(arc[i],arc[(i+1)%arc.length],-.026);
 for(let i=0;i<4;i++){
  lip(bay(i,0),bay(i+1,0),-.058);lip(bay(i,4),bay(i+1,4),-.058);lip(bay(4,i),bay(4,i+1),-.058)
 }
 for(const k of sides)for(const edge of sides){
  for(let i=0;i<6;i++)lip(entry(f,k,i/6,edge),entry(f,k,(i+1)/6,edge),-.006-.067*(i+1)/6)
 }
 m.material=0;
 // Curb stones are broken at the door, both service-lane crossings and
 // both accesses from the main road. Keep them out of wheel paths.
 function kerb(a,b,inside){
  const l=hypot(a[0]-b[0],a[1]-b[1]),n=Math.ceil(l/1.53);
  for(let i=0;i<n;i++){
   const A=mix(a,b,(i+.02)/n),B=mix(a,b,(i+.98)/n),s=pt(A,.13),t=pt(B,.13);
   const dx=(t[0]-s[0])/l*n*.11,dz=(t[2]-s[2])/l*n*.11;
   const corner=(a,k,h=0)=>[a[0]+k*dz,a[1]-h,a[2]-k*dx];
   const shade=(i+Math.round(A[0]))%4?'#b4ad99':'#8c877c';
   top(corner(s,1),corner(t,1),corner(t,-1),corner(s,-1),shade);
   for(const k of sides)m.quad(corner(s,k),corner(t,k),corner(t,k,inside?.45:.49),corner(s,k,inside?.45:.49),'#756f64')
  }
 }
 for(let i=0;i<arc.length;i++){
  const j=(i+1)%arc.length,a=arc[i],b=arc[j],u=(a[0]+b[0])/2,v=(a[1]+b[1])/2;
  kerb(inner[i],inner[j],true);
  if(v<2&&(v>0||abs(u)>4.4)&&!(u>12&&v>-7)||v>8.5&&abs(u)<7.8)kerb(a,b,false)
 }
 // Burnt oil, cracked concrete and fragments along the grass island.
 const smear=([x,z],h)=>[x,floor(x,z)+h,z];
 for(const wreck of p.blockade.filter(v=>v.station)){
  const C=cos(wreck.yaw),S=sin(wreck.yaw),R=wreck.kind===2?2.77:4.15;
  const ash=i=>{
   const t=i*PI/8,u=1.88*cos(t)*(1+.12*sin(5*t)),v=R*1.12*sin(t);
   return smear([wreck.x+C*u-S*v,wreck.z+S*u+C*v],wreck.kind===3?.28:.055)
  };
  const centre=smear([wreck.x,wreck.z],wreck.kind===3?.28:.055);
  for(let i=0;i<16;i++)m.tri(centre,ash(i),ash(i+1),i%4?'#403a32':'#484138')
  m.near=true;
  for(let j=0;j<14;j++){
   const h=j*2.4,s=j%2?1:-1;
   const u=1.44+.48*sin(h),v=(.78*R)*cos(h*.51);
   const x=wreck.x+C*u*s-S*v,z=wreck.z+S*u*s+C*v;
   const y=floor(x,z)+(wreck.kind===3?.255:.08);
   const d=.083+.069*sin(h);
   m.tri([x-d,y,z-.13],[x+.09,y+d,z],[x+.27,y,z+.13],j%4?'#443e39':'#784631')
  }
  m.near=false
 }
 m.material=old;m.near=near;return hit
}
function draw(c,p){
 const f=frame(p);if(!f)return;
 const poly=(pts,fill,line)=>{
  c.beginPath();for(const a of pts)c.lineTo(...f.at(...a));c.closePath();
  c.fillStyle=fill;c.fill();
  if(line){c.lineWidth=.52;c.strokeStyle=line;c.stroke()}
 };
 c.save();
 poly([[12.6,-9.6],[25.16,-9.6],[25.16,1.2],[12.6,1.2]],'#c5bca6');
 poly(loop(outer),'#d0c8b3','#968b75');
 for(const k of sides)poly([entry(f,k,0,-1),entry(f,k,0,1),entry(f,k,1,1),entry(f,k,1,-1)],'#d0c8b3');
 poly(loop(rim),p.year===1991?'#abb985':'#8b816d','#726655');
 c.restore()
}
G.StationSquare={frame,place,build,draw,loop,entry};
})(globalThis);
