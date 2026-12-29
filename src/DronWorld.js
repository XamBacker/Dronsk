/* Дронск. Procedural geometry uses the same road graph and building footprints as DroneMaps.
 * Terrain and collision use metres, +Y up, +X east, +Z south. Standalone, no textures. */
(function(G){
'use strict';
const {hypot,cos,sin,PI,min,max,abs,sqrt,floor:down,ceil}=Math, HALF=PI/2;
const {add,sub,mul,dist,mix,runs,axis,project,intersect}=Geo;
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1],clamp=t=>max(0,min(1,t)), lerp=(a,b,t)=>a+(b-a)*t, ease=t=>t*t*(3-2*t);
const shift=([x,z],u,a,b)=>[x+cos(u)*a-sin(u)*b,z+sin(u)*a+cos(u)*b];
const point=([x,z],y)=>[x,y,z], bearing=(a,b)=>Math.atan2(b[1]-a[1],b[0]-a[0]);
const leftRight=[-1,1], tar='#59564d', slab='#908c80', rust='#764d3c', metal='#4a514f', dark='#343430', glass='#313c40';
function build(p,m){
 if(!p.edges)Geo.prepare(p);
 if(!p.homes&&G.Atlas?.populate)Atlas.populate(p);
 let seed=24847;
 const rand=()=>((seed=seed*16807%2147483647)/2147483647);
 const pick=arr=>arr[down(rand()*arr.length)];
 const box=(...a)=>m.box(...a),tri=(...a)=>m.tri(...a),quad=(...a)=>m.quad(...a);
 // Spatial hash for thin walls, covered passages, low branches, and upper bridge decks.
 // Window FX share the actual baked pane centres and outward normals.
 // This read-only catalogue never creates colliders or consumes the city RNG.
 const windows=[];
 function windowAt([x,y,z],[X,,Z],w,h,kind,broken=false){
  const n=hypot(X-x,Z-z);
  if(n>0)windows.push({x,y,z,nx:(X-x)/n,nz:(Z-z)/n,w,h,kind,broken})
 }
 let pipeCover,spanHeight;
 const hash=new Map(),cell=16;
 function collider(x,y,z,w,h,d,a=0){
  const co=cos(a),si=sin(a),rx=(abs(co)*w+abs(si)*d)*.5,rz=(abs(co)*d+abs(si)*w)*.5;
  const item={x,z,l:y-h*.5,h:y+h*.5,u:w*.5,v:d*.5,co,si};
  for(let i=down((x-rx)/cell);i<=down((x+rx)/cell);i++)for(let j=down((z-rz)/cell);j<=down((z+rz)/cell);j++){
   let k=i+256*j;if(!hash.has(k))hash.set(k,[]);hash.get(k).push(item)
  }
 }
 function solid(x,y,z,w,h,d,color,angle=0){box(x,y,z,w,h,d,color,angle);collider(x,y,z,w,h,d,angle)}
 function contains(c,x,z){let a=x-c.x,b=z-c.z;return abs(a*c.co+b*c.si)<=c.u&&abs(b*c.co-a*c.si)<=c.v}
 function roof(x,z){let y=floor(x,z);const bin=hash.get(down(x/cell)+256*down(z/cell));
  if(bin)for(const c of bin)if(c.h>y&&contains(c,x,z))y=c.h;
  return y
 }
 function hit(x,y,z){
  if(y<=floor(x,z)+.04)return true;
  const bin=hash.get(down(x/cell)+256*down(z/cell));
  if(bin)for(const c of bin)if(y>=c.l&&y<=c.h&&contains(c,x,z))return true;
  return false
 }
 // Beams have an open triangular cross section. Cylinder is vertical, bottom centre at y-h/2.
 function beam(a,b,w,c){
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],d=hypot(dx,dz),l=hypot(d,dy);
  if(l<.001)return;
  if(d<.001){box(a[0],(a[1]+b[1])/2,a[2],w,l,w,c);return}
  const rx=-dz/d*w/2,rz=dx/d*w/2,mx=-dx/d*dy/l*w*.54,my=d/l*w*.54,mz=-dz/d*dy/l*w*.54;
  const side=(o,u,v)=>[o[0]+u*rx+v*mx,o[1]+v*my,o[2]+u*rz+v*mz];
  const a1=side(a,-1,-.5),a2=side(a,1,-.5),a3=side(a,0,1.15),b1=side(b,-1,-.5),b2=side(b,1,-.5),b3=side(b,0,1.15);
  quad(a1,b1,b2,a2,c);quad(a2,b2,b3,a3,c);quad(a3,b3,b1,a1,c)
 }
 function cyl(x,y,z,r,h,c,n=8,rTop=r){
  const t=y+h*.5,b=y-h*.5;
  for(let i=0;i<n;i++){
   let u=i*PI*2/n,v=(i+1)*PI*2/n,U=[x+cos(u)*rTop,t,z+sin(u)*rTop],V=[x+cos(v)*rTop,t,z+sin(v)*rTop];
   quad([x+cos(u)*r,b,z+sin(u)*r],[x+cos(v)*r,b,z+sin(v)*r],V,U,c);
   tri([x,t,z],U,V,c)
  }
 }
 // The river is a continuous strip mesh, with the terrain grid bent around the exact waterline.
 function river(x){
  const A=p.river;
  if(x<=A[0][0])return A[0].slice(1);
  for(let i=1;i<A.length;i++){
   if(A[i][0]>=x){let [u,y,w]=A[i-1],[v,b,r]=A[i],t=(x-u)/(v-u);return [lerp(y,b,t),lerp(w,r,t)]}
  }
  return A[A.length-1].slice(1)
 }
 const raw=(x,z)=>Geo.height(p,x,z,true);
 function inside(x,y,poly){
  let yes=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
   let [a,b]=poly[i],[c,d]=poly[j];
   if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)yes=!yes
  }
  return yes
 }
 const fields=['#9d8c5a','#807c4b','#b0a069','#8b8252','#9c885b','#817752','#aa9967','#82704c'];
 const lattice=[];
 const Xmin=-75,meshStep=10;
 // Set the stilling basin slightly below the waterline immediately under
 // the discharge. Its outer lip rejoins the existing river before the ford.
 const outlet=-.94;
 const water=x=>x<=p.dam[0]||x>=p.dam[0]+40?0:outlet*min(1,(x-p.dam[0])/5,(p.dam[0]+40-x)/20);
 // Columns include actual river breakpoints so narrow crossings retain their intended width.
 const XS=[...new Set([...Array.from({length:106},(_,i)=>Xmin+i*meshStep),...p.river.map(a=>a[0]),p.dam[0]+5])].sort((a,b)=>a-b);
 const Nz=35;
 for(const x of XS){
  let [z,r]=river(x),sides=[];
  for(const sign of leftRight){
   const E=z+sign*r,limit=sign>0?982:-82,rows=[];
   for(let j=0;j<=Nz;j++){
    const q=j===0?E:j===1?E+sign*3:lerp(E+sign*12,limit,(j-2)/(Nz-2));
    rows.push([x,j===0&&abs(x-p.dam[0])<=40?water(x):raw(x,q)*(j===0?.025:j===1?.44:1),q])
   }
   sides.push(rows)
  }
  lattice.push(sides)
 }
 const lookup=Array.from({length:1051},(_,i)=>{let x=i+Xmin,j=0;while(j<XS.length-2&&XS[j+1]<=x)j++;return j});
 // Coordinate interpolation follows the same diagonal used to triangulate each cell.
 function land(x,z){
  if(x<Xmin||x>975||z< -82||z>982)return raw(x,z);
  const a=lookup[down(x-Xmin)],b=a+1,fx=(x-XS[a])/(XS[b]-XS[a]);
  const sign=z<lerp(lattice[a][0][0][2],lattice[b][0][0][2],fx)?0:1,s=sign?1:-1;
  const L=lattice[a][sign],R=lattice[b][sign],edge=lerp(L[0][2],R[0][2],fx),k=s*(z-edge);
  if(k<=0)return water(x);
  let j=k<3?0:k<12?1:min(Nz-1,2+down((Nz-2)*(k-12)/(s*(L[Nz][2]-edge)-12)));
  const A=L[j],B=R[j],C=R[j+1],D=L[j+1];
  const delta=z-lerp(A[2],B[2],fx);
  if(s*delta<(C[2]-B[2])*s*fx)return lerp(A[1],B[1],fx)+delta/(C[2]-B[2])*(C[1]-B[1]);
  return lerp(D[1],C[1],fx)+(z-lerp(D[2],C[2],fx))/(D[2]-A[2])*(D[1]-A[1])
 }
 const ford=G.Ford?.create(p,land,river);
 // A dry cutting under the two main lines north of the station. Work in the
 // street basis, including turns into the parallel service roads. Preserve
 // the old terrain heights outside the approach and the adjacent lots.
 const north=p.rails[p.cross[0]];
 const mainStreet=p.raw.find(e=>e.i===0&&dist(north,project(north,e.a,e.b))<.2);
 const cutAngle=bearing(mainStreet.a,mainStreet.b),cs=cos(cutAngle),sn=sin(cutAngle);
 const cutX=(x,z)=>(x-north[0])*cs+(z-north[1])*sn;
 const cutZ=(x,z)=>(z-north[1])*cs-(x-north[0])*sn;
 const nearCut=(x,z)=>x>north[0]-77&&x<north[0]+111&&abs(z-north[1])<70;
 const dryInvert=-1.935;
 // Sample the intact crest once per side. The slight easements share a
 // common tangent on the flat deck, the side roads and both bank toes.
 const westTop=land(north[0]-66*cs,north[1]-66*sn);
 const eastTop=land(north[0]+82*cs,north[1]+82*sn);
 // Rounded crests and sags lead into a short, level section below both
 // the utility crossing and the railway bridge. Easing is linear mid-ramp.
 function ramp(u,k=.23){
  if(u<=0)return 0;
  if(u>=1)return 1;
  const d=min(u,1-u),t=(d<k?d*d/(2*k):d-k*.5)/(1-k);
  return u<.5?t:1-t
 }
 // Each grade separation is measured along the actual road, including
 // the turn on the east approach. A wide, level invert leaves the lanes
 // clear. Shoulder falloff is confined to the two neighbouring verges.
 const south=p.rails[p.cross[1]];
 const spurRoad=p.raw.find(e=>e.i===0&&dist(e.a,[364,785])<.1&&dist(e.b,[384,900])<.1);
 const spurUnder={q:intersect([spurRoad.a,spurRoad.b],p.spurs[1].slice(4,6)),roadAxis:bearing(spurRoad.a,spurRoad.b),half:4.5};
 // The same longitudinal profile drives railheads, exposed pipes and
 // their steelwork right up to the north end of the broken bridge.
 const bridgeOrigin=project(p.span,...p.rail),mainDir=axis(p);
 const climbStart=dot(sub(south,bridgeOrigin),mainDir)-30,deckStart=-53;
 const railLevel=t=>lerp(2.66,8.24,ramp((t-climbStart)/(deckStart-climbStart)));
 const cuts=[];
 function cutting(q,angle,left,right,flat,half,depth,kind){
  const c=cos(angle),s=sin(angle),extent=max(left,right),side=half+5.25;
  const rx=extent*abs(c)+side*abs(s),rz=extent*abs(s)+side*abs(c);
  const x=q[0],z=q[1];
  cuts.push({x,z,rx,rz,c,s,left,right,flat,half,depth,kind})
 }
 const southStreet=p.raw.find(e=>e.i===1&&dist(south,project(south,e.a,e.b))<.2);
 const southAngle=bearing(southStreet.a,southStreet.b);
 cutting(south,southAngle,51,46,10,5.25,-1.16,'station');
 // The west branch also slopes down to the underpass at the station.
 cuts.at(-1).rz+=31;
 cutting(spurUnder.q,spurUnder.roadAxis,55,61,7.5,6.12,-1.12,'spur');
 for(const b of p.trusses)if(b.spans===1){
  const q=b.underpass;
  const approach=b.lower.map(i=>p.edges[i]).map(e=>dist(e.a,q)>dist(e.b,q)?e.a:e.b);
  const arms=approach.map(end=>bearing(q,end));
  const distTo=approach.map(end=>dist(q,end));
  const depth=land(...q)-2.57;
  // Interpolate the plan bend inside the flat part of the trench.
  const a=arms[0],v=arms[1];
  const half=b.lower.some(i=>p.edges[i].i===1)?5:3.85;
  const c=cos(a),sn=sin(a),C=cos(v),S=sin(v);
  cutting(q,Math.atan2(sn-S,c-C),distTo[1]-.3,distTo[0]-.3,7,half,depth,'road');
  const rec=cuts.at(-1);
  rec.arms=[{c:C,s:S},{c,s:sn}];rec.rx+=19;rec.rz+=19
 }
 function localCut(k,x,z){
  const dx=x-k.x,dz=z-k.z;
  let u=dx*k.c+dz*k.s,v=dz*k.c-dx*k.s;
  if(k.arms){
   const side=u<0?0:1,arm=k.arms[side];
   u=(side?1:-1)*(dx*arm.c+dz*arm.s);v=(side?1:-1)*(dz*arm.c-dx*arm.s)
  }else if(k.kind==='station'&&u>15.65){
   // Right arm changes direction beyond the eastern abutment.
   v-=(u-15.65)*.19048
  }
  return [u,v]
 }
 function cutHeight(k,x,z,base){
  const [u,v]=localCut(k,x,z),d=abs(v);
  if(u<=-k.left||u>=k.right)return base;
  const run=u<0?k.left:k.right;
  const lane=lerp(k.depth,base,ramp((abs(u)-k.flat)/(run-k.flat)));
  let bank=1-ease(clamp((d-k.half)/5.25));
  if(k.kind==='station'&&v<0){
   // Continue the drop out of the junction along the station service
   // street without tilting the nearby platform.
   const side=abs(u+14.43+.0413*v);
   bank=max(bank,(1-ease(clamp((side-3.92)/2.05)))*(1-ramp((d-5.25)/30)))
  }
  return lerp(base,lane,bank)
 }
 function byCut(k,x,z){return abs(x-k.x)<k.rx&&abs(z-k.z)<k.rz}
 function floor(x,z){
  if(ford?.near(x,z))return ford.floor(x,z);
  const base=land(x,z);
  if(!nearCut(x,z)){
   for(const k of cuts)if(byCut(k,x,z)){const h=cutHeight(k,x,z,base);if(h!==base)return h}
   return base
  }
  const u=cutX(x,z),v=cutZ(x,z),d=abs(v);
  if(u<=-66||u>=82||d>=61)return base;
  const extent=u<0?66:82;
  const crest=ramp((abs(u)-5)/(extent-5),.09);
  const top=lerp(u<0?westTop:eastTop,base,ease(clamp((abs(u)-extent+7)/7)));
  const lane=lerp(dryInvert,top,crest);
  if(d<=6.45)return lane;
  // Extend the lowered junction along the service lanes. Give the
  // southwest fork its own slope continuing *around* the bend, rather
  // than returning abruptly to natural grade at the tip of the corner.
  const blend=ease(clamp((d-6.45)/5.3));
  let height=base;
  const approach=(offset,w,l,width=4.3)=> (1-ease(clamp((abs(offset)-w)/width)))*(1-ramp((d-6.45)/l,.035));
  if(u<0){
   const bank=approach(u+13.43-v*(v<0?-.0316:.045),3.76,v<0?53:46.6,3.55);
   height=lerp(base,lane,bank);
   if(v>0){
    const towardBend=u+16.58+.522*v;
    const edge=max(abs(towardBend)-3.4,v-31);
    const onward=max(abs(v-28.2)-3.05,u+28.6);
    const spur=1-ease(clamp(min(edge,onward)/2.75));
    const distance=.52*v-.855*(u+16.58);
    const y=lerp(lane,lerp(-1.32,base,ramp((distance-6.45)/44,.08)),ease(clamp((v-6.45)/12)));
    height=lerp(height,y,spur)
   }
  }else if(v<0)height=lerp(base,lane,max(approach(u-27.5+.039*v,3,49),approach(u-57.16-.0018*v,4,36),approach(u-57.08+.56*v,4.2,33)));
  else height=lerp(base,lane,max(approach(u-38.8-.105*v,3.4,23.4,2.4),approach(u-57.16+.03*v,4,24),approach(u-57.4-.671*v,4.2,28)));
  return min(height,lerp(lane,base,blend))
 }
 // Negative elevation inside a dry cutting is not a water surface.
 const lakeDepth=(x,z)=>ford?.near(x,z)?ford.depth(x,z):max(0,-land(x,z));
 const at=(a,dy=0)=>point(a,floor(...a)+dy);
 function terrain(){
  const fields=['#7b745c','#877b5e','#6a6655','#756b56','#928363','#69664f','#81765c'];
  const plots=(p.fields||[]).map((poly,i)=>{
   const x=poly.map(q=>q[0]),z=poly.map(q=>q[1]);
   const sign=Math.sign(poly.reduce((n,a,i)=>n+a[0]*poly[(i+1)%poly.length][1]-a[1]*poly[(i+1)%poly.length][0],0));
   return {poly,sign,col:fields[(3*i)%fields.length],x0:min(...x),x1:max(...x),z0:min(...z),z1:max(...z)}
  });
  // Triangulate real field margins on each face of the contact grid. Vertices
  // are interpolated in 3D so adjacent strips share exactly the same grade.
  function fill(a,color){for(let j=2;j<a.length;j++)tri(a[0],a[j-1],a[j],color)}
  function field(face,candidates,soil,index=0){
   if(face.length<3)return;
   const plot=candidates[index];
   if(!plot){fill(face,soil);return}
   let part=face;
   const {poly,sign}=plot;
   for(let j=0;j<poly.length&&part.length>=3;j++){
    const [x,z]=poly[j],[u,v]=poly[(j+1)%poly.length];
    const side=a=>sign*((u-x)*(a[2]-z)-(v-z)*(a[0]-x));
    const lhs=[],rhs=[];
    let a=part[part.length-1],c=side(a);
    for(const b of part){
     const d=side(b);
     if((c<0)!==(d<0)){
      const q=a.map((x,i)=>lerp(x,b[i],c/(c-d)));
      lhs.push(q);rhs.push(q)
     }
     (d<0?rhs:lhs).push(b);a=b;c=d
    }
    field(rhs,candidates,soil,index+1);part=lhs
   }
   fill(part,plot.col)
  }
  // Subdivide only the cells touched by the cutting. The old ten-metre
  // grid would otherwise cover the road with triangles at kerb corners.
  function cover(a,b,c,col,feature,plot){
   if(feature){
    const P=[a,b,c].map(q=>localCut(feature,q[0],q[2]));
    const x=P.map(q=>q[0]),z=P.map(q=>q[1]);
    const lo=min(...x),hi=max(...x),L=min(...z),R=max(...z);
    const st=feature.kind==='station'&&lo<-7&&hi>-21&&R>-40&&L<0;
    const active=lo<feature.right&&hi>-feature.left&&
     (st||L<feature.half+5.3&&R>-feature.half-5.3);
    const verge=st||L< -feature.half&&R>-feature.half-3||R>feature.half&&L<feature.half+3;
    if(!active||max(abs(a[0]-b[0]),abs(b[0]-c[0]),abs(c[0]-a[0]),abs(a[2]-b[2]),abs(b[2]-c[2]),abs(c[2]-a[2]))<=(verge?1.5:3.2)){if(plot?.length)field([a,b,c],plot,col);else tri(a,b,c,col);return}
    const half=(a,b)=>{const x=(a[0]+b[0])*.5,z=(a[2]+b[2])*.5;return [x,floor(x,z),z]};
    const A=half(a,b),B=half(b,c),C=half(a,c);
    cover(a,A,C,col,feature,plot);cover(A,b,B,col,feature,plot);
    cover(C,B,c,col,feature,plot);cover(A,B,C,col,feature,plot);return
   }
   const u=[a,b,c].map(q=>cutX(q[0],q[2])),v=[a,b,c].map(q=>cutZ(q[0],q[2]));
   const l=min(...u),r=max(...u),f=min(...v),t=max(...v);
   const patch=l<82&&r>-66&&f<61&&t>-61&&(
    f<12&&t>-12||l<-3&&r>-40||l<35&&r>20&&t>-56&&f<2||
    r>31&&t>-45&&f<35||l<-29&&t>21&&f<35);
   // Subdivide tightly only where the service roads meet the embankment.
   const westVerge=t>-60&&f<50&&(t>5||f< -5)&&((r> -18&&l< -14)||(r> -11&&l< -7));
   const eastVerge=l<37&&r>19&&t>-40&&f<0;
   const step=westVerge||eastVerge?2.65:3.72;
   if(patch&&(r-l>step||t-f>step)){
    const half=(a,b)=>{const x=(a[0]+b[0])*.5,z=(a[2]+b[2])*.5;return [x,floor(x,z),z]};
    const A=half(a,b),B=half(b,c),C=half(a,c);
    cover(a,A,C,col);cover(A,b,B,col);cover(C,B,c,col);cover(A,B,C,col)
   }else tri(a,b,c,col)
  }
  const dressed=q=>[q[0],floor(q[0],q[2]),q[2]];
  let seed=373931;
  const noise=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);

  for(let i=1;i<XS.length;i++){
   const A=lattice[i-1],B=lattice[i];
   const surface=(k,t)=>[XS[k],water(XS[k]),lerp(lattice[k][0][0][2],lattice[k][1][0][2],t),min(t,1-t)*12+.048];
   m.material=206;
   for(const [a,b] of [[0,.138],[.138,.862],[.862,1]])
    quad(surface(i-1,a),surface(i,a),surface(i,b),surface(i-1,b),'#455354');
   m.material=m.bake?237:232;
   for(let k=0;k<2;k++){
    const L=A[k],R=B[k];
    for(let j=0;j<Nz;j++){
     const a=L[j],b=R[j],c=R[j+1],d=L[j+1];
     const col=j===0?'#796c55':j===1?'#69664f':'#81765c';
     const plot=j<2?null:plots.filter(p=>a[0]<p.x1&&b[0]>p.x0&&min(a[2],b[2],c[2],d[2])<p.z1&&max(a[2],b[2],c[2],d[2])>p.z0);
     if(ford?.cell(a,b,c,d)){ford.ground(a,b,c,d,col,tri);continue}
     const feature=cuts.find(k=>a[0]<=k.x+k.rx&&b[0]>=k.x-k.rx&&min(a[2],b[2],c[2],d[2])<k.z+k.rz&&max(a[2],b[2],c[2],d[2])>k.z-k.rz&&
      (k.kind!=='station'||max(a[2],b[2],c[2],d[2])>north[1]+70));
     if(feature){
      const A=dressed(a),B=dressed(b),C=dressed(c),D=dressed(d);
      cover(A,B,C,col,feature,plot);cover(A,C,D,col,feature,plot)
     }else if(!plot?.length&&a[0]<=north[0]+111&&b[0]>=north[0]-77&&min(a[2],b[2],c[2],d[2])<north[1]+70&&max(a[2],b[2],c[2],d[2])>north[1]-70){
      const A=dressed(a),B=dressed(b),C=dressed(c),D=dressed(d);
      cover(A,B,C,col);cover(A,C,D,col)
     }else if(!plot?.length)quad(a,b,c,d,col);
     else{field([a,b,c],plot,col);field([a,c,d],plot,col)}
    }
   }
  }
  m.material=0;m.near=true;
  // Stones and reed clumps at the waterline, leaving crossings clear.
  for(let i=0;i<740;i++){
   const x=noise()*900,[v,r]=river(x),z=v+(noise()<.5?-1:1)*(r+(noise()-.28)*1.95);
   const y=floor(x,z);
   if(y-water(x)>.66||roadNear([x,z],1.45)||dist([x,z],p.dam)<20||Geo.raildist(p,[x,z])<3)continue;
   if(i%3===0){
    const size=.21+noise()*.65;
    for(let k=0;k<5;k++){
     const a=i+k*PI*.4,b=a+PI*.4;
     tri([x+size*cos(a),y-.11,z+size*sin(a)],[x+size*cos(b),y-.11,z+size*sin(b)],[x+.08,y+size*.51,z],i%2?'#59574f':'#696355')
    }
   }else if(y-water(x)<.35)for(let k=0;k<5;k++){
    const X=x+noise()-.5,Z=z+noise()-.5;
    tri([X-.04,water(X)-.25,Z-.04],[X+.04,water(X)-.25,Z+.04],[X+.07+noise()*.19,water(X)+.23+noise()*.77,Z+.18*sin(i)],k%2?'#8a7952':'#685f3d')
   }
  }
  m.near=false;m.material=232;
  // Patchwork of distant fields ending at the horizon, not a cut-off square border.
  for(let k=0;k<4;k++){
   let ori=PI*.5*k;
   const pos=(u,y,v)=>point(shift([450,450],ori,u,-v),y);
   for(let i=-9;i<9;i++){
    const a=115*i,b=a+115,H=14+rand()*36,U=pos(a,-1,505),V=pos(b,-1,505),T=pos(a,2,780),W=pos(b,2,780);
    quad(U,V,W,T,pick(fields));quad(T,W,pos(b,6,1040),pos(a,6,1040),'#69664f');
    tri(pos(a-70,2,770),pos(b+70,2,770),pos(.5*(a+b),H,890),'#57593b')
   }
  }
  m.material=0
 }
 const asphalt=['#575857','#696862','#827d70','#90836e'], widths=[9,6.6,4.6,3.8];
 const roadH=.21, grade=.29;
 const lift=new Float32Array(p.nodesList.length),links=new Map(),queue=[];
 // Project grades along the graph so joining streets meet at one continuous elevation.
 for(const b of p.trusses){
  b.deck=max(land(...b.underpass),land(...b.start),land(...b.end))+(b.spans===1?3.35:5.8);
  if(b.spans===1){
   // Locate both toes on the original hillside. Blend to the unmodified
   // street at the foot and meet the horizontal deck tangentially.
   b.approach=leftRight.map(side=>{
    let lo=0,hi=44;
    for(let i=0;i<18;i++){
     const d=(lo+hi)*.5,q=shift(b.v,b.angle,side*(15+d),0);
     if(b.deck-.145*d>floor(...q)+roadH)lo=d;else hi=d
    }
    return hi
   })
  }
  for(const id of b.upper){
   const e=p.edges[id];links.set(id,b);
   for(const i of [e.u,e.v]){
    const q=p.nodesList[i].a;
    const h=b.deck-grade*dist(q,project(q,b.start,b.end));
    if(h>floor(...q)+roadH&&h>lift[i]){lift[i]=h;queue.push(i)}
   }
  }
 }
 for(let i=0;i<queue.length;i++){
  const n=queue[i];
  for(const e of p.nodesList[n].e){
   const h=lift[n]-e.w*grade;
   if(h>floor(...p.nodesList[e.to].a)+roadH&&h>lift[e.to]){lift[e.to]=h;queue.push(e.to)}
  }
 }
 function road(x,z,id){
  const e=p.edges[id],base=floor(x,z)+roadH;
  if(!e||nearCut(x,z)||ford?.edge(e))return base;
  const over=links.get(id);
  if(over?.approach){
   const u=(x-over.v[0])*cos(over.angle)+(z-over.v[1])*sin(over.angle);
   const length=over.approach[u<0?0:1];
   const k=clamp((abs(u)-15)/length);
   // Short parabolic transitions prevent kinks where asphalt meets steel.
   const c=.12,d=min(k,1-k),s=(d<c?d*d/(2*c):d-c*.5)/(1-c);
   return lerp(over.deck,base,k<=.5?s:1-s)
  }
  if(!over&&!lift[e.u]&&!lift[e.v]&&dist([x,z],p.dam)>=37)return base;
  let dx=(e.b[0]-e.a[0])/e.w,dz=(e.b[1]-e.a[1])/e.w;
  const t=max(0,min(e.w,(x-e.a[0])*dx+(z-e.a[1])*dz));
  let y=max(base,lift[e.u]-t*grade,lift[e.v]-(e.w-t)*grade);
  const b=links.get(id);
  if(b){
   const u=(x-b.v[0])*cos(b.angle)+(z-b.v[1])*sin(b.angle);
   y=max(y,b.deck-max(0,abs(u)-15*b.spans)*grade)
  }
  // A steep highway fills the full width of its junction before the side street falls away.
  if(!b&&e.i&&min(t,e.w-t)<22&&(lift[e.u]||lift[e.v])){
   const n=t<e.w-t?e.u:e.v,r=min(t,e.w-t),node=p.nodesList[n].a;
   for(const bridge of p.trusses){
    if(!bridge.upper.some(id=>p.edges[id].u===n||p.edges[id].v===n))continue;
    const c=cos(bridge.angle),s=sin(bridge.angle);
    const baseU=(node[0]-bridge.v[0])*c+(node[1]-bridge.v[1])*s;
    const dx=x-node[0],dz=z-node[1],across=abs(dx*s-dz*c);
    const fraction=across>4.65?4.65/across:1;
    const u=baseU+fraction*(dx*c+dz*s);
    const gradeDistance=max(0,abs(u)-15*bridge.spans)+r*(1-fraction);
    y=max(base,bridge.deck-gradeDistance*grade);
    break
   }
  }
  const dam=dist([x,z],p.dam);
  if(dam<37)y=max(y,3.45-max(0,dam-18)*.15);
  return y
 }
 function roadNear(q,r=5){
  const x=q[0],z=q[1];
  for(const e of p.raw){
   const R=widths[e.i]/2+r;
   if(x<min(e.a[0],e.b[0])-R||x>max(e.a[0],e.b[0])+R||z<min(e.a[1],e.b[1])-R||z>max(e.a[1],e.b[1])+R)continue;
   if(dist(project(q,e.a,e.b),q)<R)return e
  }
 }
 // Match the visible part of each boundary arm without extending the
 // navigation graph. All cameras share the same static roadside geometry.
 const verges=[];
 function filmRoadNear(q,r=5){
  const onMap=roadNear(q,r);
  if(onMap)return onMap;
  const [x,z]=q;
  for(const s of verges){
   const R=s.h+r;
   if(x<s.x0-R||x>s.x1+R||z<s.z0-R||z>s.z1+R)continue;
   if(dist(project(q,s.a,s.b),q)<R)return s.edge
  }
 }
 function continueRoad(e,from,h,paint,dirt,dy){
  const sign=from===e.a?-1:1,angle=bearing(e.a,e.b);
  const vx=sign*cos(angle),vz=sign*sin(angle);
  const side=from[0]===0||from[0]===p.size;
  const dx=side?Math.sign(vx):0,dz=side?0:Math.sign(vz);
  // Straighten the exit gradually. In particular, the west arm next
  // to the river must follow its bank instead of running into the water.
  const skew=vz*dx-vx*dz,fwd=vx*dx+vz*dz;
  const bend=side&&abs(from[1]-river(from[0])[0])<45?0:((e.id%5)-2)*8;
  const bound=side?75:82;
  const at=(s,t)=>[from[0]+dx*s-dz*t,from[1]+dz*s+dx*t];
  function section(d){
   const u=clamp((d-.65)/28),k=1-ease(u),w=max(0,d-45)/116;
   const shift=d<=.65?d:.65+28*(u-u*u*u+.5*u*u*u*u);
   const along=d+(fwd-1)*shift,across=skew*shift+bend*(1-cos(w));
   const a=1+(fwd-1)*k,b=skew*k+bend/116*sin(w),norm=hypot(a,b);
   const centre=at(along,across);
   function point(r,y=0){
    // Use the very same two cross-section endpoints as the last in-map quad.
    const ds=-r*b/norm,dt=r*a/norm;
    const [x,z]=at(along+ds,across+dt);
    const depth=along+ds;
    let base;
    if(depth<=bound)base=road(x,z,e.id);
    else{
     // Terrain outside the fine grid is two inclined strips of farmland.
     // Taper the embankment into the first strip over 55 metres.
     const field=depth<=330?-1+(depth-55)*3/275:2+(depth-330)*4/260;
     const rim=at(bound-.001,across+dt);
     base=lerp(floor(...rim),field,ease(clamp((depth-bound)/55)))+roadH
    }
    return [x,base+y,z]
   }
   return {centre,point}
  }
  const draw=m.cinemaRoads,material=m.material,near=m.near;
  if(draw){m.filmOnly=true;m.near=false}
  const L=-h-(sign>0?1.42:1.12),R=h+(sign>0?1.12:1.42);
  let prev=section(.65);
  for(let d=0;d<590;){
   const end=min(590,d+(d<132?6:18)),next=section(end);
   const a=prev.centre,b=next.centre;
   verges.push({a,b,edge:e,h,x0:min(a[0],b[0]),x1:max(a[0],b[0]),z0:min(a[1],b[1]),z1:max(a[1],b[1])});
   if(draw){
    const A=prev.point,B=next.point;
    // Sloped shoulders sink into the terrain. Do not layer two
    // coplanar strips at long range, especially on mobile depth buffers.
    m.material=232;
    // At the fine-grid rim, drop the outer shoulder to the field
    // surface under the embankment instead of leaving a floating edge.
    const slope=(P,r)=>{
     const q=P(r,-.08);
     const depth=Math.max(-q[0],-q[2],q[0]-p.size,q[2]-p.size);
     const field=-1+(depth-55)*3/275;
     if(depth>bound-7&&depth<bound+65)q[1]=Math.min(q[1],lerp(q[1],field-.03,ease(clamp((depth-bound+7)/6))));
     return q
    };
    quad(slope(A,L),slope(B,L),B(-h,dy),A(-h,dy),'#71634f');
    quad(A(h,dy),B(h,dy),slope(B,R),slope(A,R),'#71634f');
    m.material=dirt?234:233;
    quad(A(-h,dy),B(-h,dy),B(h,dy),A(h,dy),paint);
    if(d<132){
     if(dirt){
      const start=d?A:section(0).point;
      for(const r of [-.87,.87])quad(start(r-.22,dy+.036),B(r-.22,dy+.036),B(r+.22,dy+.036),start(r+.22,dy+.036),'#594b3d')
     }else if(!e.i&&d%12===6){
      const C=section(d+2.6).point;
      quad(A(-.115,dy+.046),C(-.115,dy+.046),C(.115,dy+.046),A(.115,dy+.046),'#a49d88')
     }
    }
   }
   d=end;prev=next
  }
  if(draw){m.filmOnly=false;m.material=material;m.near=near}
 }
 function roads(){
  const pavement=['#505459','#55575a','#484e53','#505357'];
  let seed=82213;
  const noise=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);

  for(const e of p.edges){
   const {i,w,a,b,id}=e,h=widths[i]*.5,angle=bearing(a,b),W=links.get(id);
   const dirt=e.dirt||h<2.5,y=.006*(3-i),paint=W?'#505458':dirt?'#776955':h<3.1?'#5e5c54':pavement[(id*3+down(angle*2)+12)%4];
   for(const node of [e.u,e.v]){
    if(p.nodesList[node].e.length!==1)continue;
    const end=node===e.u?a:b;
    if(end.some(v=>v===0||v===p.size))continueRoad(e,end,h,paint,dirt,y)
   }
   const raised=W||lift[e.u]||lift[e.v]||dist(project(p.dam,a,b),p.dam)<36;
   const trench=nearCut(...a)||nearCut(...b)||cuts.some(k=>byCut(k,...a)||byCut(k,...b));
   const n=max(1,ceil(w/(ford?.edge(e)?1.35:trench?2.36:raised?3.5:i===0?7:10)));
   const dir=cos(angle),side=sin(angle);
   const shoulder=n=>{
    if(!i||W)return 0;
    for(const bridge of p.trusses){
     if(!bridge.upper.some(id=>p.edges[id].u===n||p.edges[id].v===n))continue;
     const sinA=abs(sin(bridge.angle-angle)),cosA=abs(cos(bridge.angle-angle));
     return max(0,(4.32-h*cosA)/max(.4,sinA))
    }
    return 0
   };
   const skipA=shoulder(e.u),skipB=shoulder(e.v);
   function P(t,r,dy=0){
    const x=a[0]+t*dir-r*side,z=a[1]+t*side+r*dir;
    const y=road(x,z,id);
    return [x,y+dy,z]
   }
   function strip(t,u,l,r,y,col){quad(P(t,l,y),P(u,l,y),P(u,r,y),P(t,r,y),col)}
   for(let j=0;j<n;j++){
    const t=max(skipA,j*w/n),u=min(w-skipB,(j+1)*w/n);
    if(u<=t)continue;
    const t0=t-(j===0&&!skipA?.65:0),t1=u+(j===n-1&&!skipB?.65:0),mid=P((t+u)*.5,0);
    const baked=m.bake&&!raised;
    m.material=baked?237:232;
    if(!raised)strip(t0,t1,-h-1.42,h+1.12,-.08,'#71634f');
    m.material=baked?237:dirt?234:233;
    strip(t0,t1,-h,h,y,paint);
    if(G.PickupExterior?.record)G.PickupExterior.record(p,id,P(t0,-h,y),P(t1,-h,y),P(t1,h,y),P(t0,h,y));
    m.near=true;m.material=dirt?234:233;
    if(dirt&&!baked){
     for(const k of leftRight){
      const offset=k*.87;
      strip(t,u,offset-.31,offset+.31,y+.021,'#594b3d');
      strip(t,u,offset-.14,offset+.18,y+.044,'#493d32')
     }
     const v=sin(t*.7+a[0])*.12;
     strip(t,lerp(t,u,.72),v-.38,v+.38,y+.028,'#806c52')
    }else if(i===0&&trench){
     if(j%3===1&&u-t>1.3)strip(t+.1,u-.1,-.114,.114,y+.036,'#9b9481')
    }else if(i===0&&t1-t0>3.1){
     if(W||noise()>.51)strip(t+.18,lerp(t,u,.25+.18*noise()),-.127,.127,y+.047,W?'#a8a18e':'#a49d88');
     if(W)for(let k of leftRight)strip(t,u,h*k-.24*k,h*k-.1*k,y+.04,'#878579')
    }
    if(!baked&&!raised&&u-t>4.5){
     const side=noise()<.5?-1:1,mid=lerp(t,u,.25+noise()*.5),edge=side*(h-.17+noise()*.99);
     const r=.4+noise()*1.5;
     m.material=232;
     quad(P(mid-r,edge,-.026),P(mid-.28*r,edge+.37,-.026),P(mid+r,edge+.22,-.026),P(mid+r*.24,edge-.5,-.026),noise()<.5?'#76664d':'#5f5a4f')
    }
    m.near=false;m.material=0;
    const gain=mid[1]-floor(mid[0],mid[2]);
    if(raised&&gain>.37){
     const isDeck=W&&dist(project([mid[0],mid[2]],W.start,W.end),[mid[0],mid[2]])<.8;
     const H=isDeck?.67:gain+1;
     for(let k of leftRight){
      if(!W&&i&&min(t,w-u)<4.4&&(lift[e.u]||lift[e.v]))continue;
      const A=P(t,h*k),B=P(u,h*k);
      quad(A,B,[B[0],B[1]-H,B[2]],[A[0],A[1]-H,A[2]],isDeck?metal:'#88826e')
     }
     if(isDeck)strip(t,u,-h,h,-H,slab);
     if(isDeck||!i||min(u,w-t)>5.5)collider(mid[0],mid[1]-H/2-(isDeck?0:.18),mid[2],u-t+.05,H,2*h,angle)
    }
   }
   if(i<2&&w>26&&!raised&&rand()<.44){
    m.near=true;
    const t=w*(.28+rand()*.55),v=(rand()-.5)*h,r=.58+rand()*1.34;
    if(!m.bake)for(let k=0;k<7;k++){
     const a=PI*k/3.5,b=a+PI/3.5;
     tri(P(t,v,.15),P(t+r*cos(a),v+r*sin(a),.14),P(t+r*cos(b),v+r*sin(b),.14),k%3?'#41464b':'#4a4b4d')
    }
    m.near=false
   }
  }
 }
 // The road kinks at the dam. Measure stations along the bisector of its
 // two tangents. The weir stays straight, both kerbs follow the actual lane.
 function dam(){
  const approach=p.edges.find(e=>e.i===0&&dist(e.b,p.dam)<.1);
  const exit=p.edges.find(e=>e.i===0&&dist(e.a,p.dam)<.1);
  if(!approach||!exit)return;
  const north=bearing(approach.a,approach.b),south=bearing(exit.a,exit.b);
  const angle=(north+south)/2,k=Math.tan((north-south)/2),half=widths[approach.i]*.5*sqrt(1+k*k);
  const X=(s,v)=>shift(p.dam,angle,s,-v);
  const P=(s,v,y)=>point(X(s,v),y);
  const block=(s,v,y,w,d,h,c,touch=false)=>(touch?solid:box)(...P(s,v,y),w,h,d,c,angle);
  const zone=(s,v,y,w,d,h)=>collider(...P(s,v,y),w,h,d,angle);
  const edge=(u,v,w,q,low,high,d)=>{
   const A=X(u,v),B=X(w,q);collider(...point(mix(A,B,.5),(low+high)*.5),dist(A,B)+.025,high-low,d,bearing(A,B))
  };
  const strip=(a,b,u,y,v,h,c)=>quad(P(a,u,y),P(b,u,y),P(b,v,h),P(a,v,h),c);
  const crown=3.45,walk=crown+.145,cap='#a59f8b',iron='#44504d',wet='#53594f',steel='#566767',oxide='#82513c';
  const face=['#827c71','#777468','#888174','#8a8477','#777264'];
  const deckLow=-1.78;
  const saveNear=m.near,saveMat=m.material;
  const pitch=5.1,first=-2.9,last=first+3*pitch;
  const up=-7.55,down=9.35;
  let seed=942;
  const rand=()=>((seed=Math.imul(seed,48271)>>>0)/4294967296);
  m.near=false;m.material=0;
  // A continuous core closes the wedge on the outside of the bend.
  block(0,(up+down)/2,(crown+deckLow)/2-.012,32,down-up,crown-deckLow-.024,'#57554b',true);
  strip(-16,16,-7.59,crown-.016,9.44,crown-.016,'#545659');
  for(const sign of leftRight){
   const v=sign>0?down:up,level=sign>0?outlet:0;
   const at=(s,d,y)=>P(s,v+d*sign,y);
   const panel=(a,b,d,y,e,h,c)=>strip(a,b,v+d*sign,y,v+e*sign,h,c);
   // Concrete abutments return into the earth fill on either side.
   for(const [a,b] of [[-16,first],[last,16]]){
    panel(a,b,.01,walk-.68,1.26,level+.36,face[a===last?0:3]);
    panel(a,b,1.26,level+.36,1.53,level-.46,wet);
    zone((a+b)*.5,v+.5*sign,(walk+level)/2-.2,b-a,1.12,walk-level+.4);
   }
   for(let j=0;j<3;j++){
    const a=first+j*pitch,b=a+pitch,u=(a+b)*.5;
    // The intake shutters use stoplogs. Deep reveals behind the outlet
    // leave the opening visible below the steel gate and the bridge slab.
    panel(a,b,.025,walk-.6,.025,level-.09,'#252b2a');
    const lip=sign>0?.36:0;
    zone(u,v+sign*.09,(lip+walk)*.5,pitch-.83,.2,walk-lip);
    for(let i=0;i<4;i++){
     let y=walk-.75-.62*i;
     panel(a+.4,b-.4,.073,y,.073,max(lip,y-.58),(i+j)%3?'#744631':'#81543b')
    }
    for(const d of [-1.76,0,1.76])beam(at(u+d,.12,walk-.66),at(u+d,.12,lip),.142,iron);
    // Flow crosses the stepped apron and breaks into three separate fans
    // before mixing into the tailwater. Local water relief > 3 marks foam.
    if(sign>0){
     const rows=[[.05,.09,2.1,3.04],[.98,.055,2.08,3.15],[1.84,-.16,2.06,3.33],[2.65,-.54,2.08,3.54],[3.25,level+.11,2.13,3.96],[4.62,level+.04,2.46,3.71],[6.28+.47*j,level+.008,2.38,3.01]];
     m.material=206;
     const cascade=([d,y,width,f],h)=>[...at(u+width*h+.73*max(0,d-3.42),d,y),f];
     for(let i=1;i<rows.length;i++){
      const A=rows[i-1],B=rows[i];
      if(i<rows.length-1)
       quad(cascade(A,-1),cascade(A,1),cascade(B,1),cascade(B,-1),['','#465858','#516564','#5f7573','#96a59a','#8e9c92'][i]);
      else{
       // Uneven scallops at the toe of the hydraulic jump, fading into the pool.
       let end=cascade(B,-1);
       for(let n=0;n<11;n++){
        const f=n/5.5-1,t=f+1/5.5;
        const tip=cascade([B[0]-.59+rand()*1.03,level+.003,B[2],3.02],t);
        quad(cascade(A,f),cascade(A,t),tip,end,n%3?'#506360':'#536461');
        end=tip
       }
      }
      m.near=true;
      for(let n=0;n<10;n++){
       const t=(n+.13+rand()*.58)/5-1;
       const sample=(h,j)=>{const a=cascade(A,h),b=cascade(B,h);return [lerp(a[0],b[0],j),lerp(a[1],b[1],j)+.017,lerp(a[2],b[2],j),3.72+rand()*.22]};
       const phase=rand()*.57;
       tri(sample(t,phase),sample(t+.021+rand()*.061,phase+.13),sample(t+.056,phase+.18+rand()*.24),i>2?'#aab7ac':'#82948e')
      }
      m.near=false
     }
     m.material=0;
     for(let i=1;i<=4;i++){
      const [d,y]=rows[i-1], [D,Y]=rows[i];
      zone(u,down+(d+D)/2,(level+(Y+y)/2)*.5,4.2,D-d+.02,(Y+y)/2-level+.06)
     }
    }
    m.near=true;
    for(let i=0;i<5;i++){
     const x=a+.66+i*.8;
     tri(at(x,.19,walk-.15),at(x+.11+rand()*.08,.19,walk-.15),at(x+.03,.19,walk-.37-rand()*.19),'#655042')
    }
    m.near=false
   }
   // Rusty service ladder on the long abutment, set just off the rake.
   m.near=true;
   const rung=(s,t)=>at(-6.48+s,.26+t*1.3,lerp(walk+.1,level+.18,t));
   for(const side of leftRight)beam(rung(.33*side,0),rung(.33*side,1),.072,iron);
   for(let i=0;i<13;i++)beam(rung(-.33,i/12),rung(.33,i/12),.065,i%4?steel:oxide);
   m.near=false;
   // Pier noses narrow towards their caps. The lower band is wet concrete.
   for(let j=0;j<4;j++){
    const x=first+j*pitch,top=walk-.14;
    const foot=sign>0?3.47:1.75;
    for(const side of leftRight){
     const s=x+side*.51;
     quad(at(s,0,top),at(s,.35,top),at(s,foot,level+.08),at(s,0,level-.42),face[j]);
     tri(at(s,foot,level+.08),at(s,foot,level-.42),at(s,0,level-.42),wet)
    }
    panel(x-.51,x+.51,.35,top,foot,level+.08,cap);
    panel(x-.51,x+.51,foot,level+.08,foot,level-.42,wet);
    for(let n=0;n<4;n++){
     const h=lerp(top,level+.08,n/4+.125),d=lerp(.35,foot,n/4+.125);
     zone(x,v+sign*(d-.35),.5*(level+h),1.02,(foot-.35)/4+.75,h-level)
    }
    block(x,v-.05*sign,walk-.1,1.17,.9,.36,cap)
   }
   // Recessed expansion joints, chipped coping and a narrow outer rail.
   const ends=[-16,first-pitch,first,first+pitch,first+2*pitch,last,16];
   for(let j=1;j<ends.length;j++){
    const a=ends[j-1],b=ends[j];
    panel(a,b,.17,walk-.12,.17,walk-.62,face[j%5]);
    panel(a,b,.17,walk-.62,.045,walk-.75,'#454640');
    panel(a,b,.195,walk,.195,walk-.12,cap);
    panel(a,b,-.46,walk,.195,walk,cap);
    const r=v-sign*.37;
    edge(a,r,b,r,walk,walk+1.01,.108);
    for(let h of [.48,1])beam(P(a,r,walk+h),P(b,r,walk+h),.073,j===1?rust:iron);
    for(const s of [a,(a+b)*.5])block(s,r,walk+.5,.09,.09,1,iron);
    if(j===ends.length-1)block(b,r,walk+.5,.09,.09,1,iron)
   }
  }
  // Both walkways follow the kerb mitre, separate from the straight gate slab.
  for(const side of leftRight){
   const v=side===1?down:up;
   const kerb=s=>abs(s)*k+side*(half+.12);
   for(const [a,b] of [[-16,0],[0,16]]){
    quad(P(a,kerb(a),walk),P(b,kerb(b),walk),P(b,v-.42*side,walk),P(a,v-.42*side,walk),face[3]);
    edge(a,(v+kerb(a))*.5,b,(v+kerb(b))*.5,crown-.12,walk,abs(v-kerb(a*.5+b*.5)));
   }
   // A narrow bench, sloped rock armour, and concrete toes bury the ends
   // of the deck. Wing walls flare outwards and continue into both banks.
   for(const direction of leftRight){
    const limit=direction>0?34:26.85,outer=direction>0?25:21;
    const crest=t=>max(road(...X(t*direction,kerb(t)),direction>0?exit.id:approach.id)-.05,
      walk-.13*max(0,t-16));
    const rim=t=>lerp(v,kerb(t)+side*.45,clamp((t-16)/(limit-16)));
    const toe=t=>rim(t)+side*(3.25+1.25*sin(.32*t));
    const profile=t=>{
     const h=crest(t),s=t*direction,r=rim(t),q=toe(t);
     return [P(s,kerb(t)-.46*side,h-.15),P(s,kerb(t)+.05*side,h+.025),P(s,r,h),P(s,q,min(h-.48,floor(...X(s,q))-.2))]
    };
    for(let a=16;a<limit;a+=1.8){
     const b=min(a+1.8,limit),A=profile(a),B=profile(b),s=(a+b)*.5*direction;
     const c=crest(abs(s));
     for(let j=0;j<3;j++)quad(A[j],B[j],B[j+1],A[j+1],j===2?'#706d58':j===1?'#887c66':'#8c877a');
     const d=(rim(a)+rim(b))*.5,q=(toe(a)+toe(b))*.5;
     const ground=floor(...X(s,q));
     if(c>ground+.08){
      edge(direction*a,(kerb(a)+rim(a))*.5,direction*b,(kerb(b)+rim(b))*.5,ground-.1,c,abs(kerb(s)-d)+.42);
      for(let i=0;i<4;i++){
       const f=(i+.5)*.25,h=lerp(c,ground-.2,f);
       if(h>ground)zone(s,lerp(d,q,f),.5*(ground+h),b-a,abs(q-d)*.27,h-ground)
      }
     }
     if(a<outer&&c>ground+.56){
      // Low-poly riprap follows the batter, never the driving surface.
      m.near=true;
      for(let j=0;j<5;j++){
       const t=rand(),f=.11+rand()*.68;
       const stone=(i,l=0)=>{
        const u=t+.19*cos(i),v=f+.115*sin(i);
        const row=K=>K[2].map((x,k)=>lerp(x,K[3][k],v));
        const M=row(A),N=row(B);
        return [lerp(M[0],N[0],u),lerp(M[1],N[1],u)+l,lerp(M[2],N[2],u)]
       };
       const peak=A[2].map((x,k)=>lerp(lerp(x,A[3][k],f),lerp(B[2][k],B[3][k],f),t)+(k===1?.22+rand()*.16:0));
       for(let k=0;k<4;k++)tri(peak,stone(k*HALF,-.04),stone((k+1)*HALF,-.04),j%2?'#787563':'#696758')
      }
      m.near=false
     }
     if(a<outer){
      const a0=rim(a),b0=rim(b);
      quad(P(direction*a,a0,crest(a)),P(direction*b,b0,crest(b)),P(direction*b,b0,deckLow),P(direction*a,a0,deckLow),face[1]);
      beam(P(direction*a,a0,crest(a)+.045),P(direction*b,b0,crest(b)+.045),.28,cap)
     }
    }
    // Guard rails follow the actual elevation, keeping both turn-outs clear.
    for(let i=0;i<10;i++){
     const a=direction*outer*i/10,b=direction*outer*(i+1)/10;
     const h=t=>abs(t)<=16?walk:crest(abs(t));
     const A=(q,y)=>P(q,kerb(q),h(q)+y);
     quad(A(a,-.2),A(b,-.2),A(b,.06),A(a,.06),cap);
     quad(A(a,.38),A(b,.38),A(b,.68),A(a,.68),i%4?steel:oxide);
     beam(A(a,.68),A(b,.68),.065,cap);
     if(i===9||i===0){
      const reflect=(s,y)=>P(s,kerb(s)-.016*side,h(s)+y);
      for(let r=0;r<3;r++){
       const t=lerp(a,b,.14+.31*r),d=direction*.155;
       quad(reflect(t,.39),reflect(t+d,.39),reflect(t+2*d,.67),reflect(t+d,.67),'#c9b991')
      }
     }
     block(b,kerb(b),h(b)+.36,.129,.15,.73,iron);
     edge(a,kerb(a),b,kerb(b),min(h(a),h(b))-.12,(h(a)+h(b))*.5+.71,.16)
    }
   }
  }
  // The three hoists are set outside the vehicle envelope on the upstream
  // service walk. Leave open space between them and the maintenance cabin.
  for(let i=0;i<3;i++){
   const s=first+(i+.5)*pitch,v=up+1.26;
   for(const sign of leftRight){
    block(s+sign*1.35,v,walk+1.23,.2,.29,2.46,steel,true);
    block(s+sign*1.35,v,walk+.16,.5,.75,.32,cap);
    block(s+sign*.94,v,walk+1.52,.045,.045,2.97,dark)
   }
   block(s,v,walk+2.56,3.16,.62,.34,steel,true);
   block(s,v,walk+2.96,2.3,.57,.53,iron,true);
   block(s,v,walk+3.26,2.56,.84,.13,oxide);
   block(s,v+.45,walk+2.58,2.2,.22,.11,cap);
   beam(P(s-1.52,v,walk+1.76),P(s-.83,v,walk+2.52),.145,steel);
   beam(P(s+1.52,v,walk+1.76),P(s+.83,v,walk+2.52),.145,steel)
  }
  const station=-11.43,offset=-5.75;
  block(station,offset,walk+1.59,4.6,3.12,3.18,'#988975',true);
  block(station,offset,walk+3.19,4.97,3.45,.21,iron,true);
  block(station,offset,walk+.26,4.72,3.2,.52,wet);
  for(const sign of leftRight){
   block(station,offset+1.57*sign,walk+1.92,3.7,.04,1.22,glass);
   for(let i=-1;i<=1;i++)block(station+i*1.1,offset+1.6*sign,walk+1.92,.075,.065,1.23,cap);
   block(station+2.32*sign,offset,walk+1.12,.06,1.11,2.24,steel)
  }
  m.material=saveMat;m.near=saveNear
 }
 function trusses(){
  if(!G.VitokBuildings)for(const b of p.trusses){
   const deck=b.deck,len=30*b.spans,span=(u,h,v)=>point(shift(b.v,b.angle,u,v),deck+h);
   function block(u,y,v,w,h,d,c,collide=true){let [x,z]=shift(b.v,b.angle,u,v);(collide?solid:box)(x,deck+y,z,w,h,d,c,b.angle)}
   for(let j=0;j<b.spans;j++){
    const x=-len/2+j*30;
    for(const side of leftRight){
     const f=(t,h)=>span(x+t,h,side*4.92);
     const blue=side===1?'#465757':'#50605b';
     block(x+15,.22,side*4.85,30,.6,.77,slab);
     block(x+15,.8,side*4.85,30,.22,.33,metal);
     block(x+15,6.1,side*4.92,20,.38,.42,blue);
     for(const end of [0,30])beam(f(end,.3),f(end?25:5,6.1),.68,blue);
     for(let k=1;k<=5;k++){
      const tx=5*k;
      beam(f(tx,.45),f(tx,6.1),.4,blue);
      if(k<5)beam(f(tx,k%2?.6:6.1),f(tx+5,k%2?6.1:.6),.33,k===2?rust:metal)
     }
     collider(...span(x+15,3.2,side*4.9),25,6,.48,b.angle)
    }
    for(let k=1;k<=5;k++){
     const tx=x+k*5;
     block(tx,6.1,0,.27,.39,10.4,metal);
     if(k<5)beam(span(tx,6.33,-4.75),span(tx+5,6.33,4.75),.19,metal)
    }
    for(let k of [-1,1])block(x+15+k*13.2,-3.3,k*3.3,1.8,6.2,1.8,'#898578')
   }
   for(let k of leftRight)block(k*(len/2+.24),-3.1,0,1.8,6.1,10.9,'#888473')
  }
  const boat=p.sites.find(s=>s.type==='barge');
  if(boat){
   // The water cuts the open hull diagonally. Use one frame for the canted
   // gunwales, bowed stern plates, torn cabin ribs and collision strips.
   const u=boat.angle,pt=(x,y,z)=>point(shift([boat.x,boat.y],u,x,z),y+x*.042-z*.081);
   const hull=[[-22.7,1.2],[-21.45,3.5],[-18.67,4.87],[-13,5.19],[8,5.08],[15,4.93],[19.71,4.54],[22,3.14],[22.6,.71]];
   const oxide=['#734128','#805039','#764330','#8d583a','#673c2c'],keel='#392e29';
   const rod=(a,b,w,c)=>beam(pt(...a),pt(...b),w,c);
   for(const s of leftRight){
    for(let j=1;j<hull.length;j++){
     const [a,b]=hull[j-1],[x,z]=hull[j],h=.86+(abs(a)>18?.27:0),H=.86+(abs(x)>18?.27:0);
     quad(pt(a,-1.7,b*s*.83),pt(x,-1.7,z*s*.83),pt(x,H,z*s),pt(a,h,b*s),oxide[j%5]);
     quad(pt(a,h,b*s),pt(x,H,z*s),pt(x,H,0),pt(a,h,0),j%3?'#685344':'#755540');
     quad(pt(a,h-.21,b*s*1.004),pt(x,H-.21,z*s*1.004),pt(x,H,z*s*1.004),pt(a,h,b*s*1.004),j%3?'#977258':'#b09a78');
     rod([a,h+.06,b*s],[x,H+.06,z*s],.19,keel);
     collider(...pt((x+a)/2,0,(b+z)*s*.25),x-a,1.95,(b+z)*.5,u)
    }
    // Fractured bulwark with alternating gaps and bent frames.
    for(let i=0;i<13;i++){
      const x=-17+i*2.83,z=4.94*s,h=1.46+.33*sin(i*3+s);
      if(i===2||i===8||i===9)continue;
      rod([x,.69,z],[x+.25,h,z+.19*s],.086,rust);
      rod([x+.25,h,z+.19*s],[x+2.94,i===7||i===12?.93:1.55,z+.11*s],.096,keel);
      if(i%3===0)tri(pt(x,.93,z),pt(x+2.76,.93,z),pt(x+.34,h,z+.18*s),oxide[i%5])
    }
    // Open side lights on the partly submerged cabin, with its roof folded in.
    const rib=[[-8.3,.96],[-5.7,3.22],[-2.8,4.26],[1.3,4.48],[6.76,3.93],[9.28,1.65],[10.42,.84]];
    const Z=2.87*s;
    for(let j=1;j<rib.length;j++){
     const [a,h]=rib[j-1],[x,H]=rib[j];
     quad(pt(a,.62,Z),pt(x,.62,Z),pt(x,min(H,1.73),Z),pt(a,min(h,1.73),Z),oxide[(j+1)%5]);
     rod([a,h,Z],[x,H,Z],.29,oxide[j%5]);
     rod([x,H,Z],[x+.13,.91,Z],.23,rust);
     if(j===3||j===4){
      quad(pt(a,h,Z),pt(x,H,Z),pt(x,H-.65,Z),pt(a,h-.42,Z),oxide[j%5]);
      if(s>0)rod([x,H,Z],[x-.34,H-.64,-Z],.145,keel)
     }
     if(j!==4&&j!==2){
      const top=k=>pt(rib[k][0],rib[k][1]-.59+.21*sin(k),.5*s);
      quad(pt(a,h,Z),pt(x,H,Z),top(j),top(j-1),oxide[(j+2)%5])
     }
    }
    for(let j=0;j<4;j++)rod([-4+j*2.74,2.45,Z*.91],[-4.7+j*2.81,.94,-Z*.31],.24,metal);
    rod([9,.9,.81*s],[20.7,1.29,2.15*s],.19,'#664737')
   }
   for(const [x,w,h]of [[-6.1,3.4,2.72],[-2.4,4.2,3.9],[2.5,5.6,4.1],[6.6,2.6,3.47],[8.8,1.8,2.12]])
    collider(...pt(x,(h+.71)*.5,0),w,h-.71,5.72,u);
   for(let j=0;j<6;j++){
    const x=-17.4+j*1.31,z=1.82*sin(j*4);
    rod([x,.97,z-1.24],[x+1.23,1.86-j*.11,z+1.36],.33,oxide[j%5])
   }
  }
 }
 function railways(){
  // Translate Vitok rail geometry to the two shorelines of Dronsk.
  // Distances are measured along the track, heights are absolute.
  const sides=leftRight,ang=bearing(...p.rail),dir=axis(p),origin=project(p.span,...p.rail);
  const at=(d,h,u=0)=>point(shift(origin,ang,d,u),h),along=q=>dot(sub(q,origin),dir);
  const tracks=[-1.85,1.85],lip=3.45,deckEdge=4.09;
  const black='#29262a',steel='#514e49',iron='#744f40',cement='#868177',rust='#6c5243',stripe='#aaa391',red='#884e40';
  const railHeads=['#948f86','#918e85','#8d8981','#97938b'];
  const sleepers=['#493f37','#423832','#50473c','#443b35','#57493e'];
  const oldNear=m.near,oldMat=m.material;
  const prism=(a,b,c)=>{for(let i=0;i<4;i++){const j=(i+1)%4;quad(a[i],a[j],b[j],b[i],c)}quad(...a,c);quad(...b,c)};
  const stone=(x,y,z,rx,ry,rz,c,n=5,t=0)=>{
   const cap=[x+.14*rx,y+ry,z-.08*rz],base=[x-.09*rx,y-ry,z],q=i=>[x+cos(t+2*PI*i/n)*rx,y+(.14-.29*(i%2))*ry,z+sin(t+2*PI*i/n)*rz];
   for(let i=0;i<n;i++){let a=q(i),b=q((i+1)%n);tri(cap,a,b,c);tri(base,b,a,c)}
  };
  function girder(a,b,w,c){
   beam(a,b,w,c);
   const length=hypot(b[0]-a[0],b[2]-a[2]),n=max(1,ceil(abs(b[1]-a[1])/max(.54,w)));
   const angle=Math.atan2(b[2]-a[2],b[0]-a[0]);
   for(let i=0;i<n;i++){
    const t=(i+.5)/n;
    collider(...a.map((v,j)=>lerp(v,b[j],t)),length/n+w*.7,w+abs(b[1]-a[1])/n,w,angle)
   }
  }
  // Body panels, bogies, ribs, cab, wheel rims and broken roofs from Original/rail.js.
  // A single rigid basis is shared by every piece, including the derailed cars.
  function unit(centre,yaw,base,grade,cant,kind,direction=1,burnt=false,skew=false){
   const length=kind==='diesel'?14:12,half=length/2,L=half-2.03;
   const C=cos(yaw)*direction,S=sin(yaw)*direction,T=1/hypot(1,grade),U=cos(cant),V=sin(cant);
   const q=(t,h,u=0)=>{
    const y=h*U+u*V,w=u*U-h*V,d=t*T-grade*direction*y*T;
    return [centre[0]+C*d-S*w,base+T*(y+t*grade*direction),centre[1]+S*d+C*w]
   };
   const detailed=m.near;
    const part=(t,h,u,l,b,w,color)=>{
      const face=dy=>[q(t-l*.5,h+dy,u-w*.5),q(t-l*.5,h+dy,u+w*.5),q(t+l*.5,h+dy,u+w*.5),q(t+l*.5,h+dy,u-w*.5)];
      prism(face(-b*.5),face(b*.5),color);
    };
    const side=(u,t,y,l,h,c)=>quad(q(t-l/2,y-h/2,u),q(t+l/2,y-h/2,u),q(t+l/2,y+h/2,u),q(t-l/2,y+h/2,u),c);
    const end=(t,u,y,w,h,c)=>quad(q(t,y-h/2,u-w/2),q(t,y-h/2,u+w/2),q(t,y+h/2,u+w/2),q(t,y+h/2,u-w/2),c);
    const rod=(a,b,w,c)=>beam(q(...a),q(...b),w,c);
    const soot='#3c3431',olive='#555e50',ochre='#a38c60',window='#27333a';
    const color=burnt?soot:kind==='diesel'?(direction>0?olive:'#4e5e62'):kind==='van'?'#754f40':'#56625c';

    part(0,1.07,0,length,.35,2.91,steel);
    part(0,.71,0,length+.87,.28,.46,'#312b2a');
    for(const t of [-L,L]){
      part(t,.628,0,3.19,.467,1.56,black);
      for(const s of sides){
        side(s*.98,t,.58,2.48,.21,'#544e42');
        m.near=true;
        for(const v of [-.97,.97]){
          // The suspension follows the local cant independently of the
          // rigid body, including beneath a tilted and damaged wagon.
          const rim=(angle,r)=>q(t+v+r*cos(angle),.469+r*sin(angle),s*(r>.35?.809:1.04));
          for(let j=0;j<8;j++){
            const l=j*PI/4,r=l+PI/4;
            tri(rim(l,.469),rim(r,.469),q(t+v,.469,s*.809),'#242121');
            if(j%2===0)tri(rim(l,.215),rim(r+PI/4,.215),q(t+v,.469,s*1.04),'#776758');
          }
        }
      }
    }
    m.near=detailed;
    let roof=4;
    if(kind==='diesel'){
      // Long hood with vent banks, a raised cab and a front platform.
      const trim=burnt?'#655847':ochre;
      part(-1.36,2.32,0,10.18,2.13,2.35,color);
      part(4.09,2.67,0,3.14,2.83,2.86,color);
      part(4.09,4.12,0,3.47,.21,3.08,burnt?black:'#817d71');
      part(-3.64,3.5,0,4.98,.23,2.03,steel);
      part(.23,3.64,0,.58,.7,.72,black);
      part(0,.6,0,3.57,.79,1.71,'#383637');
      if(skew){
        // Worn fan shrouds on the slumped locomotive catch the light
        // from above, even when the lower steps are below the water.
        for(const t of [-5.01,-3.48,-1.96]){
          const rim=(j,r,y)=>q(t+cos(j*PI/6)*r,y,sin(j*PI/6)*r);
          for(let j=0;j<12;j++){
            quad(rim(j,.699,3.625),rim(j+1,.699,3.625),rim(j+1,.642,3.711),rim(j,.642,3.711),steel);
            tri(rim(j,.642,3.71),rim(j+1,.642,3.71),q(t,3.696,0),j%2?'#383938':black);
            if(j%2)tri(rim(j,.599,3.722),rim(j+1,.596,3.722),q(t,3.72,0),'#585550');
          }
          for(let j=0;j<6;j++)rod([t+.64*cos(j*PI/6),3.756,.64*sin(j*PI/6)],
            [t-.64*cos(j*PI/6),3.756,-.64*sin(j*PI/6)],.035,steel);
        }
        for(const u of [-1.12,-.66,-.2,.26,.72,1.18])
          rod([2.57,4.237,u],[5.53,4.237,u],.044,'#665f53');
      }
      const lamp=(t,h,u,r)=>{
        const disk=(a,b)=>q(t+b*.036,h+r*cos(a)*(1-b*.34),u+r*sin(a)*(1-b*.34));
        for(let i=0;i<8;i++)for(const b of [0,1])
          tri(disk(i*PI/4,b),disk((i+1)*PI/4,b),q(t+b*.036,h,u),b&&!burnt?'#b7aa8a':black);
      };
      part(5.42,4.22,0,.58,.38,.51,steel);
      lamp(5.74,4.24,0,.181);
      for(const s of sides){
        side(s*1.187,-2.0,1.87,8.94,.257,trim);
        side(s*1.452,4.09,1.87,3.11,.257,trim);
        side(s*1.45,3.26,3.32,1.06,.87,window);
        side(s*1.45,4.77,3.32,1.44,.87,burnt?'#1e1b19':'#3b4b50');
        side(s*1.192,-4.23,2.77,3.88,.89,'#292d2b');
        for(let i=0;i<4;i++)side(s*1.202,-4.23,2.43+i*.211,3.84,.062,'#7c8073');
        for(let i=0;i<8;i++)side(s*1.192,-1.85+i*.49,2.74,.092,1.11,'#49493e');
        rod([-6.87,2.03,s*1.42],[2.46,2.03,s*1.42],.058,'#8c8475');
        for(let i=0;i<5;i++)rod([-6.86+i*2.22,1.23,s*1.42],[-6.86+i*2.22,2.05,s*1.42],.057,steel);
        end(5.685,s*.68,3.32,1.19,.9,window);
        end(5.706,s*.68,3.68,1.19,.102,'#6c7370');
        end(5.718,s*.68,2.84,1.245,.057,burnt?soot:'#8a8377');
        rod([5.74,2.91,s*.36],[5.74,3.42,s*.8],.038,steel);
        rod([6.76,1.24,s*1.3],[6.76,2.21,s*1.3],.086,steel);
        rod([6.76,2.18,s*1.3],[6.76,2.18,s*.47],.081,burnt?soot:stripe);
        rod([6.76,2.18,s*.47],[6.76,1.24,s*.47],.067,steel);
        part(6.76,1.6,s*.91,.22,.38,.42,color);
        lamp(6.89,1.6,s*.91,.174);
        end(s*7.008,0,1.064,2.91,.29,burnt?soot:red);
        for(let j=0;j<3;j++){
          const v=s*(.22+.42*j);
          quad(q(7.03,.928,v),q(7.03,1.204,v+.18*s),q(7.03,1.204,v+.35*s),q(7.03,.928,v+.17*s),burnt?black:stripe);
        }
        part(6.78,.81,s*1.28,.44,.69,.077,steel);
        for(const y of [.57,.91])part(6.63,y,s*1.341,.64,.072,.258,'#81807a');
      }
      end(5.692,0,2.29,2.83,.22,trim);
      end(-6.465,0,2.62,1.88,.91,black);
      part(5.98,1.51,0,.7,.49,2.1,color);
      roof=4.23;
    }else if(kind==='tank'){
      const paint=burnt?['#403a37','#413635','#593f33']:['#978e7a','#8e897e','#847d6b'];
      const ring=(t,r,j)=>q(t,2.58+cos(j*PI/6)*r,sin(j*PI/6)*r);
      for(let j=0;j<12;j++){
        quad(ring(-5.1,1.37,j),ring(5.1,1.37,j),ring(5.1,1.37,j+1),ring(-5.1,1.37,j+1),paint[j%3]);
        for(const s of sides){
          tri(ring(s*5.1,1.37,j),ring(s*5.1,1.37,j+1),q(s*5.53,2.58),paint[0]);
          const t=s*3.35;
          quad(ring(t-.132,1.404,j),ring(t+.132,1.404,j),ring(t+.132,1.404,j+1),ring(t-.132,1.404,j+1),steel);
        }
      }
      part(0,4,0,.94,.33,.94,steel);
      for(const t of [-.41,.41])rod([t,1.2,1.46],[t,4.24,1.46],.076,iron);
      for(let j=0;j<8;j++)rod([-.41,1.34+.384*j,1.46],[.41,1.34+.384*j,1.46],.06,black);
      roof=4.17;
    }else{
      const closed=kind==='van';
      roof=closed?4.05:3.37;
      for(const s of sides){
        end(5.87*s,0,(1.23+roof)/2,2.89,roof-1.23,color);
        for(let i=0;i<12;i++){
          const t=-5.87+i*.98;
          const h=burnt?roof-.12-max(0,1-abs(t)*.24)*(1.08+.91*sin(i*7.59)):roof;
          const g=burnt?roof-.12-max(0,1-abs(t+.98)*.24)*(1.08+.91*sin((i+1)*7.59)):roof;
          const u=1.437*s;
          quad(q(t,1.21,u),q(t+.988,1.21,u),q(t+.988,g,u+(roof-g)*.22*s),q(t,h,u+(roof-h)*.22*s),burnt?(i%3?soot:rust):color);
          quad(q(t,1.19,u+s*.076),q(t+.089,1.19,u+s*.076),q(t+.089,h,u+s*(.076+(roof-h)*.22)),q(t,h,u+s*(.076+(roof-h)*.22)),burnt?black:'#777262');
        }
        if(!burnt){
          side(s*1.472,-3.95,2.44,1.24,.15,'#928a79');
          side(s*1.472,-3.92,2.21,1.25,.067,'#928a79');
          side(s*1.463,0,roof-.097,11.8,.165,'#635d50');
        }
        if(closed){
          side(s*1.55,0,2.56,2.91,2.54,'#613c31');
          for(let j=-3;j<=3;j++)side(s*1.561,j*.43,2.56,.092,2.39,'#815f4c');
        }
      }
      if(closed){
        for(const s of sides){
          quad(q(-5.97,roof,s*1.52),q(5.97,roof,s*1.52),q(5.97,roof+.24),q(-5.97,roof+.24),skew?'#825a48':'#77736e');
          if(skew)for(let k=-8;k<=8;k++){
            const t=k*.708;
            quad(q(t,roof+.018,1.52*s),q(t+.062,roof+.018,1.52*s),q(t+.062,roof+.258),q(t,roof+.258),k%3?'#583f34':'#97694c');
          }
        }
        roof+=.24;
      }else for(let j=0;j<8;j++){
        const v=-4.89+1.4*j;
        stone(...q(v,burnt?1.62:2.45,.22*sin(j*6.79)),1.31,burnt?.83:1.14,1.23,j%3?black:steel,5,j);
      }
    }

   // Narrow slices follow the roof and the open platform on each vehicle.
   const sections=skew?9:4;
   for(let i=0;i<sections;i++){
    const t=length*((i+.5)/sections-.5),h=burnt&&kind==='open'&&abs(t)<3?2.45:kind==='diesel'&&t<2.58?3.56:roof;
    const d=length/sections;
    collider(...q(t,(h+.15)*.5),d+.09,(h-.15)*T+abs(grade)*T*d,2.88+abs(V)*.45,yaw)
   }
   m.near=detailed;
  }
  // Shares the same wheel gauge and coupler spacing with cargo station sidings.
  railways.stock=(base,angle,y)=>{
   for(const [row,start,kinds] of [[1,-49,'vtoov'],[1,26,'td'],[2,-25,'ootov'],[3,-28,'ovt']]){
    let x=start;
    for(const ch of kinds){
     const kind={v:'van',t:'tank',o:'open',d:'diesel'}[ch];
     unit(shift(base,angle,x+(ch==='d'?1:0),-24+row*8.3),angle,y,0,0,kind,row===2?-1:1,false,false);
     x+=12.68
    }
   }
  };
  const crossings=p.rails.map((q,id)=>{
   const edge=p.raw.filter(e=>dist(q,project(q,e.a,e.b))<1).sort((a,b)=>a.i-b.i)[0];
   const roadAxis=bearing(edge.a,edge.b),half=widths[edge.i]*.5;
   return {id,q,t:along(q),roadAxis,half,under:p.cross.includes(id),base:floor(...q),light:edge.i===0}
  });
  const tunnels=crossings.filter(x=>x.under),level=crossings.filter(x=>!x.under);

  const approaches=(q,branch)=>{
   const t=along(q),base=floor(...q)+.39;
   if(branch)return lerp(5.32,base,ramp((dist(q,spurUnder.q)-8.6)/49));
   const north=tunnels[0].t;
   // A through pair of matching rail heads by the station. South of it,
   // one continuous raised bed joins the southern overpass to the river.
   if(t>deckStart)return max(base,8.24-max(0,abs(t)-53)*.165);
   const datum=2.66;
   // Share the height change with the railway. Return to platform level before the station.
   if(t>=north-43&&t<north+26)return datum+1.65*(1-ramp((abs(t-north)-8)/(t<north?35:18),.06));
   if(t<north-43)return lerp(base,datum,ease(clamp((t-north+74)/31)));
   return railLevel(t)
  };
  const zero=87.08;
  // Original overhanging rail ends and canted, partly submerged centre slab.
  function bed(x,u=0){
   if(x<64||x>118)return 8.24;
   if(x<=80.6){const t=(x-64)/16.6;return 8.24-1.09*t+.062*t*u}
   if(x>=94){const t=(118-x)/24;return 8.24-1.28*t-.109*t*u}
   const t=(x-81.4)/11.5;
   return -2.28+3.46*t+u*(-.38-.12*t)
  }
  function line(a,b,main=true){
   const yaw=bearing(a,b),L=dist(a,b),mid=shift(a,yaw,L/2,0),e0=along(a);
   const xs=new Set([0,L]),add=d=>{if(d>.001&&d<L-.001)xs.add(d)};
   for(let t=0;t<L;t+=4.2)add(t);
   const cuts=main?tunnels.map(c=>({...c,d:c.t-e0})): [{...spurUnder,d:dot(sub(spurUnder.q,a),[cos(yaw),sin(yaw)])}].filter(c=>dist(project(c.q,a,b),c.q)<.05);
   const crossings=main?level.map(c=>({...c,d:c.t-e0})):[];
   for(const c of crossings){
    for(let i=-9;i<=9;i++)add(c.d+i);
   }
   for(const c of cuts){c.width=max(7.6,c.half+2.7);add(c.d-c.width);add(c.d+c.width)}
   if(main)for(const d of [tunnels[0].t-43,tunnels[0].t-8,tunnels[0].t+8,tunnels[0].t+26,climbStart,deckStart,64-zero,80.6-zero,81.4-zero,92.9-zero,94-zero,118-zero,53])add(d-e0);
   const pts=Array.from(xs).sort((a,b)=>a-b);
   const banks=main?lip:1.67,edge=main?deckEdge:2.43,lanes=main?tracks:[0];
   const position=(d,u=0)=>shift(a,yaw,d,u);
   const next=t=>min(1000,...crossings.map(c=>abs(c.d-t)-c.half-abs(Math.cos(c.roadAxis-yaw))*3.5));
   const surface=(t,u,bridge)=>{
    const q=position(t,u),r=position(t),grade=approaches(r,!main),terrain=floor(...r);
    if(bridge)return bed(e0+t+zero,u);
    if(main&&e0+t>=tunnels[0].t-43&&e0+t<=-53)return grade;
    const slope=clamp(1.4-(grade-terrain));
    return grade+slope*.88*(floor(...q)-terrain)
   };
   // Single ballast shoulder, separate ties on both tracks and raised rail webs.
   for(let j=1;j<pts.length;j++){
    const x=pts[j-1],z=pts[j],len=z-x,t=(x+z)*.5,s=t+e0,X=s+zero;
    const bridge=main&&abs(s)<53;
    if(bridge&&(X>80.6&&X<81.4||X>92.9&&X<94))continue;
    const tunnel=cuts.find(c=>abs(c.d-t)<c.width),deck=bridge||!!tunnel,flat=next(t)<.76;
    const f=(t,u,h)=>point(position(t,u),surface(t,u,bridge)+h),F=(u,h)=>f(x,u,h),H=(u,h)=>f(z,u,h);
    const strip=(u,h,v,g,c)=>quad(F(u,h),F(v,g),H(v,g),H(u,h),c);
    const high=surface(t,0,bridge),q=position(t),gap=high-floor(...q);
    m.material=flat?0:232;
    if(flat){
     for(const [u,v] of [[-lip,-2.724],[-2.51,-1.19],[-.97,.97],[1.19,2.51],[2.724,lip]])
      strip(u,-.014,v,-.014,j%2?'#6c675e':'#79756c')
    }else{
     for(const side of sides){
      const u=banks*side,v=(banks+.57)*side;
      strip(0,-.155,u,-.155,j%3===0?'#68615c':'#6d665e');
      if(deck)strip(u,-.155,edge*side,-.16,'#7a7469');
      else{
       const slope=d=>point(position(d,v),floor(...position(d,v))-.075);
       quad(F(u,-.155),H(u,-.155),slope(z),slope(x),gap>1.3?(j%3?'#746f66':'#6c685f'):'#61564b');
       if(gap>1.3){
        const face=(d,r,e=0)=>{
         const off=side*(banks+.57*r+.05);
         return point(position(d+e,off),lerp(surface(d,u,false)-.155,floor(...position(d,off)),r))
        };
        m.material=0;
        quad(face(x,0),face(x,1),face(x,1,.088),face(x,0,.088),'#3d3a34');
        quad(face(x,0),face(z,0),face(z,.074),face(x,.074),'#878070');
        m.material=232
       }
      }
     }
    }
    m.material=0;
    for(const lane of lanes)for(const k of sides){
     const u=lane+k*.775;
     strip(u-.064,0,u+.064,0,main?railHeads[j%4]:'#816e5d');
     if(!flat)strip(u,-.153,u,0,k>0?iron:steel)
    }
    m.near=true;
    for(let i=ceil((x-.4)/.8);i*.8+.4<z;i++){
     const d=i*.8+.4;if(next(d)<1.02)continue;
     const r=1.38+.07*sin(i*4.5),tie=(u,v)=>f(d+u,v,-.112);
     for(const lane of lanes)quad(tie(-.145,lane-r),tie(-.145,lane+r),tie(.145,lane+r),tie(.145,lane-r),sleepers[(i+(lane>0?2:0))%5])
    }
    m.near=false;
    if(deck){
     for(const k of sides){
      strip(edge*k,-.16,edge*k,-.67,'#7c776d');
      strip((edge-.89)*k,-.67,(edge-.89)*k,-1.03,steel)
     }
     strip(-edge,-.67,edge,-.67,'#706e64');
     if(bridge&&X>64&&X<118){
      const n=ceil(len/1.53);
      for(let j=0;j<n;j++)for(let k=-4;k<=4;k++){
       const u=k*.896,d=x+len*(j+.5)/n;
       collider(...f(d,u,-.43),len/n+.024,.73,.92,yaw)
      }
     }else{
      // Follow the underside of the inclined slab instead of a single
      // horizontal collision box projecting above the lower rail.
      const n=max(1,ceil(abs(surface(z,0,bridge)-surface(x,0,bridge))/.125));
      for(let j=0;j<n;j++)collider(...f(x+len*(j+.5)/n,0,-.59),len/n+.018,.89,2*edge,yaw)
     }
    }else if(gap>.59&&!roadNear(q,2.5))collider(...f(t,0,-gap*.5-.09),len+.01,gap-.16,2*banks,yaw)
   }
   for(const c of cuts){
    const W=c.width,d=c.d;
    for(const s of sides){
     const x=d+s*(W+.46),base=position(x);
     // A skew abutment straddles both the kerb and the bank.
     const bottom=min(...[-edge,0,edge].flatMap(k=>[-.48,.48].map(j=>floor(...position(x+j,k)))));
     const height=surface(x,0,false)-bottom-.63;
     solid(...point(base,bottom+height*.5-.19),.95,height+.38,2*edge+.08,'#726e63',yaw);
     for(const k of sides){
      const face=(l,h,n)=>point(position(x+s*l,k*(edge+n)),bottom+h);
      const A=face(-.48,-.17,0),B=face(1.2,-.17,1.52),C=face(1.2,2.52,1.52),D=face(-.48,height,0);
      quad(A,B,C,D,'#69645b');girder(C,D,.126,cement);
      collider(...face(.36,1.18,.72),2.24,2.68,.2,yaw+s*k*.74);
      const P=(u,y,v)=>face(-.51,y,u+v);
      quad(P(-.26,.08,0),P(-.02,.08,0),P(-.02,3.2,0),P(-.26,3.2,0),'#978f7e');
      for(const h of [.5,1.31,2.12])quad(face(-.54,h,-.26),face(-.54,h+.09,-.02),face(-.54,h+.44,-.02),face(-.54,h+.35,-.26),black)
     }
     const rim=(u,h,n=0)=>point(position(d+u,s*(edge+n)),surface(d+u,0,false)-h);
     quad(rim(-W,.16),rim(W,.16),rim(W,1.02),rim(-W,1.02),'#79756d');
     beam(rim(-W,.13),rim(W,.13),.128,'#9b9686');
     for(let i=1;i<=6;i++){
      const X=-W+2*W*i/7;
      quad(rim(X,.13,.026),rim(X,.92,.026),rim(X+.055,.92,.026),rim(X+.055,.13,.026),'#4d4a47')
     }
    }
   }
  }
  line(...p.rail);
  for(const path of p.spurs)for(const [a,b] of runs(path))line(a,b,false);
  // Ribbed piers with tapered necks, staggered joints and bearing plates.
  for(const [i,d] of [-53,64-zero,118-zero,53].entries()){
   const ring=(w,r,h)=>[[-r,-w],[-r,w],[r,w],[r,-w]].map(([x,u])=>at(d+x,h,u));
   const base=8.24-.66;
   solid(...at(d,base-.29,0),2.09,.58,8.92,cement,ang);
   solid(...at(d,base-.68,0),1.87,.22,8.49,'#595651',ang);
   const neck=ring(2.92,.88,base-1.7);
   prism(ring(3.06,1.16,-.6),neck,'#898476');prism(neck,ring(3.91,.76,base-.71),'#857f71');
   collider(...at(d,(base-1.7)*.5,0),2.25,base-1.7,6.12,ang);
   collider(...at(d,base-.85,0),2.09,1.7,8.92,ang);
   for(let s of sides)for(let k=0;k*1.13<base-1.1;k++){
    const h=k*1.13-.6,H=min(h+1.13,base-1.7),v=(k%3-1)*.52;
    const f=(x,y,n=0)=>at(d+x,y,s*(3.073-.14*(y+.6)/(base-1.1)+n));
    for(const [a,b] of [[-1.16,v],[v,1.16]])quad(f(a,h),f(b,h),f(b-.022,H),f(a+.014,H),['#736d63','#8e877d','#817969','#777469','#898477'][(k*7+i+(a===v?2:0))%5]);
    quad(f(-1.16,H-.049,.014),f(1.16,H-.049,.014),f(1.16,H,.014),f(-1.16,H,.014),'#544f49')
   }
  }
  for(const [start,end] of [[-53,64-zero],[118-zero,53]]){
   const count=6,step=(end-start)/count;
   for(const side of sides){
    const upper=i=>at(start+step*i,8.24+(i===0||i===count?.23:5.86),4*side);
    const lower=i=>at(start+step*i,8.01,4*side);
    for(let i=0;i<count;i++){
     const c=i%4?'#585f5a':rust;
     girder(lower(i),lower(i+1),.43,c);girder(upper(i),upper(i+1),.31,c);
     if(i>0)girder(lower(i),upper(i),.193,'#4e5652');
     if(i>0&&i<count-1)girder(i%2?lower(i):upper(i),i%2?upper(i+1):lower(i+1),.22,'#666e67');
     if(i>0&&side===1){
      girder(upper(i),at(start+step*i,14.1,-4),.19,c);
      if(i<count-1)beam(upper(i),at(start+step*(i+1),14.1,-4),.115,'#494c4a')
     }
     const flange=(n,h)=>at(start+n*step,8.24+h,side*4.225);
     quad(flange(i,-.41),flange(i+1,-.41),flange(i+1,-.32),flange(i,-.32),'#83735f')
    }
   }
  }
  function brokenTruss(){
   const p=(x,h,u)=>atWorld(x-zero,bed(x,u)+h,u);
   const atWorld=direct;
   // Match the source cantilever tips to the lower Dronsk deck above the waterline.
   const at=(x,h,u)=>atWorld(x-zero,h-lerp(1.91,4.62,clamp((x-80.6)/13.4)),u);
   const tip=(x,h,u)=>atWorld(x-zero,h,u);
    const bend=(v,w,c,hit=true)=>{
      for(let j=1;j<v.length;j++)(hit?girder:beam)(v[j-1],v[j],w,j===v.length-1?c:steel);
    };
    for(const s of sides){
      const u=4*s;
      const panel=(x,h,d=0)=>p(x,h,u+s*d);
      const west=[64,69.5,75,80.6],east=[94,100,106,112,118];
      const foot=x=>panel(x,-.29);
      for(const row of [west,east]){
        const left=row===west,last=row.length-1;
        const top=j=>panel(row[j],j===(left?0:last)?.21:6.16);
        const bottom=j=>foot(row[j]);
        for(let j=0;j<last;j++){
          const a=row[j],b=row[j+1];
          girder(bottom(j),bottom(j+1),.47,j===1?'#4c5150':'#585752');
          quad(panel(a,-.415,.247),panel(b,-.415,.247),panel(b,-.324,.247),panel(a,-.324,.247),'#827760');
          girder(top(j),top(j+1),.385,j%2?'#60665c':steel);
          if(left?j===0:j===last-1)continue;
          const i=j+(left?0:1);
          girder(top(i),bottom(i),.215,steel);
          girder(j%2?top(j):bottom(j),j%2?bottom(j+1):top(j+1),.265,j===1?iron:'#676b64');
          if(s===1){
            girder(top(i),p(row[i],6.16,-u),.23,steel);
            beam(top(j),p(b,6.16,-u),.135,'#474e4c');
          }
        }
        const start=left?0:1,end=left?last:last-1;
        const k=left?last:0;
        if(left?s===1:s<0)girder(top(k),bottom(k),.245,steel);
        else bend([top(k),panel(row[k],3.7,.34),panel(row[k],2.42,1.26)],.2,rust);
        if(s===1)girder(top(k),p(row[k],6.16,-u),.227,steel);
        // Jagged gussets and flanges remain attached at each panel point.
        for(let i=0;i<row.length;i++){
          const x=row[i];
          for(const h of (i===start&&left||i===end&&!left?[-.16]:[-.16,6.14])){
            const e=h<0?1:-1;
            quad(panel(x-.43,h-.19*e,.25),panel(x+.42,h-.19*e,.25),
                   panel(x+.24,h+.42*e,.25),panel(x-.29,h+.42*e,.25),i%2?steel:rust);
          }
        }
      }
      bend([panel(80.6,6.16),at(s>0?84.2:83,15.46+.28*s,u+.14),at(s>0?85.9:84.55,15.83+.31*s,u+.29)],.334,'#5d655b');
      bend([panel(94,6.16),at(91.4,17.41-.56*s,u+.18),at(s>0?89.39:87.97,16.98-.5*s,u-.32)],.352,'#676b60');
      bend([foot(80.6),at(83.1,8.48+.26*s,u-.21),at(s>0?85.5:84.34,6.84+.24*s,u-.65)],.33,rust);
      bend([foot(94),at(92.28,10.24-.48*s,u+.27),at(s>0?90.6:89.54,8.88-.64*s,u+.51)],.32,steel);
      bend([panel(80.6,5.64),at(82.54,13.43+.4*s,u+.45),at(83.9,12.82+.31*s,u+.85)],.199,iron);
      if(s>0)girder(panel(94,4.62,.28),at(92.86,11.06,5.2),.198,rust);
      // One panel of the lost span has rolled onto its side in the water.
      const crumple=tip(90.8,s<0?4.71:1.75,u+s*2.35);
      girder(foot(81.4),foot(92.9),.43,steel);
      girder(foot(92.9),crumple,.25,iron);
      bend([crumple,tip(87,s<0?3.9:.94,u+s*1.95),tip(82.3,-.48,u+s*1.47)],.32,steel);
      girder(foot(86.7),crumple,.21,rust);
      // Torn handrails with the cantilevered ends hanging down.
      for(const [a,b] of [[64,80.6],[94,118]]){
        let last;
        for(let j=0,n=Math.round((b-a)/2.1);j<=n;j++){
          const x=a+(b-a)*j/n;
          const h=panel(x,.86,.27);
          beam(panel(x,-.27,.23),h,.069,steel);
          if(j)beam(last,h,.063,iron);
          last=h;
        }
      }
      let last=panel(80.6,.86,.27);
      for(let j=1;j<=9;j++){
        const t=j/9,v=at(80.6+2.25*t,9.92+s*.26-4.81*t*t,u+s*(.27+.54*t));
        beam(last,v,.052,iron);last=v;
      }
    }
    // Railheads no longer meet. Webs and a few tilted ties are visible
    // through the gap from below, with no old flat hitbox across it.
    for(const u of [-2.625,-1.075,1.075,2.625]){
      bend([p(80.6,0,u),at(82.83,8.97+.1*u,u+.17),at(85.88+.48*u,8.27+.32*u,u+.48)],.122,iron);
      bend([p(94,0,u),at(91.31,10.24-.17*u,u+.1),at(88.31+.37*u,8.31-.33*u,u-.15)],.122,steel);
      beam(p(92.9,0,u),tip(93.7+.3*u,2.09-.44*u,u+.25),.112,rust);
    }
    for(const u of tracks){
      girder(at(81.27,8.73+.07*u,u-1.43),at(81.44,8.84+.07*u,u+1.41),.215,sleepers[1]);
      girder(at(92.81,10.55-.14*u,u-1.43),at(92.81,10.13-.14*u,u+1.41),.24,sleepers[3]);
    }
    // A few detached sleepers from the submerged section.
    for(let i=0;i<9;i++){
      const x=79+1.6*i+.48*sin(6.7*i),u=6.7+2.99*sin(7.5*i);
      const point=(t,w)=>tip(x+t*cos(i*4.8)-w*sin(i*4.8),.027+.013*sin(t*i),u+t*sin(i*4.8)+w*cos(i*4.8));
      const d=i%3?.92:.52;
      quad(point(-d,-.115),point(-d,.115),point(d,.115),point(d,-.115),sleepers[i%5]);
    }

  }
  const direct=at;
  brokenTruss();
  // Original canted boxcar, torn coal wagon and slumped diesel in the broken span.
  for(const [d,kind,side,offset,drift,roll,dip] of [[87.08,'van',1,-.61,-.098,-.223,0],[97.24,'open',1,.22,-.047,-.077,.238],[111.14,'diesel',-1,.02,-.004,-.012,0],[68.64,'tank',1,0,0,0,0]]){
   const u=1.85+offset,g=(bed(d+1,u)-bed(d-1,u))*.5+dip;
   const c=shift(origin,ang,d-zero,u);
   unit(c,ang+drift,bed(d,u)+abs(sin(roll))*.81-3.94*dip,g,side*roll,kind,side,false,true)
  }
  for(const [d,kind,lane,burnt] of [[-409,'van',1,false],[-396.3,'tank',1,false],[-383.6,'open',1,false],[-369.9,'diesel',1,false],[-135,'van',1,false],[-122.3,'tank',1,false],[347,'open',1,true],[359.7,'van',1,false],[-31.5,'van',1,false],[-44.2,'open',1,false],[39.44,'tank',1,false]]){
   const centre=shift(origin,ang,d,lane*1.85);
   const deck=t=>abs(t)<53?8.24:approaches(shift(origin,ang,t,lane*1.85),false);
   const g=(deck(d+4)-deck(d-4))*.125;
   unit(centre,ang,(deck(d-4)+deck(d+4))*.5,g,burnt?.052:0,kind,1,burnt)
  }
  // Crossing lights stay unlit. Leave the passing lane open on either approach.
  for(const {q:t,half,roadAxis:r,light} of level)for(const side of sides){
   let post;
   for(const offset of [2.35,1.7,2.95])for(const lead of [6.9,8.55,10.25,12.5]){
    const v=shift(t,r,lead*side,(half+offset)*side);
    if(!post&&!roadNear(v,1.1)&&Geo.raildist(p,v)>4.34)post=v
   }
   if(!post)continue;
   const q=(u,h,v=0)=>point(shift(post,r,v,u),floor(...post)+h);
   const high=light?3.62:2.86;
   solid(...q(0,high*.5),.135,high,.135,'#928c7e',r);
   box(...q(0,.46),.215,.92,.215,black,r);
   for(const d of sides){
    beam(q(-.79,high-d*.41,d*.083),q(.79,high+d*.41,d*.083),.146,stripe);
    for(const k of sides)beam(q(k*.53,high+k*d*.277,d*.083),q(k*.82,high+k*d*.43,d*.083),.156,red)
   }
   if(light){
    solid(...q(0,2.53),.14,.17,1.25,steel,r);
    for(const d of sides){
     const lamp=(s,a)=>q(.435*d+cos(a)*s,2.53+sin(a)*s,side*(s>.2?.105:.144));
     for(let k=0;k<8;k++)for(const R of [.313,.159])tri(lamp(R,k*PI*.25),lamp(R,(k+1)*PI*.25),q(.435*d,2.53,side*(R>.2?.105:.144)),R>.2?black:'#302a29')
    }
   }
  }
  m.material=oldMat;m.near=oldNear;
 }
 function local(q,u,y=floor(...q)){
  const P=(x,h,z)=>point(shift(q,u,x,z),y+h);
  return {
   P, B:(x,h,z,w,t,d,c)=>box(...P(x,h,z),w,t,d,c,u),
   S:(x,h,z,w,t,d,c)=>solid(...P(x,h,z),w,t,d,c,u),
   C:(x,h,z,w,t,d)=>collider(...P(x,h,z),w,t,d,u),
   F:(x,h,z,w,t,c)=>quad(P(x-w/2,h,z),P(x+w/2,h,z),P(x+w/2,h+t,z),P(x-w/2,h+t,z),c)
  }
 }
 function homes(){
  const walls=['#ae9b7a','#b09274','#a09783','#878981','#bcad91','#97876b','#ae846a','#b1a185'];
  const roofs=['#685c52','#6f5247','#81543c','#706e65','#6e6055','#6b7369','#61564d','#7a665a','#594b46'];
  for(const{q,w,h,s,ang,shop,shed,roof:roofColor}of p.homes||[]){
   const H=shop?4.5:3.05+rand()*1.04,R=shop?.14:1.75+rand()*.78,wall=pick(walls),roofTone=pick(roofs),burn=rand(),top=burn>.58&&roofColor?roofColor:roofTone,e=w*.5,d=h*.5;
   const {P,S,B,C,F}=local(q,ang),sign=-s;
   const damaged=burn<.23;
   if(burn<.11){
    // Visible rooms, collapsed roof sections and a ragged silhouette.
    S(0,-.55,0,w,1.67,h,'#6a6051');
    S(-e+.26,H*.38,0,.54,H*.79,h,wall);S(e-.26,H*.29,d*.32,.5,H*.59,d*1.35,'#736454');
    S(-.9,H*.43,-d+.3,w-1.8,H*.86,.62,wall);
    S(-e*.45,H*.35,d-.23,w*.51,H*.71,.51,'#8c7967');
    quad(P(-e,H*.82,-d),P(-e,H*.74,d),P(-e*.25,.3,.76*d),P(-e*.18,.3,-d),top);
    for(let i=0;i<5;i++){
     let x=(rand()-.5)*w*.79,z=(rand()-.5)*h*.79,v=rand()*1.1;
     tri(P(x-1,.17,z-.75),P(x,.45+v,z+.55),P(x+1.6,.24,z-.65),i%2?wall:top)
    }
    beam(P(-2,H+.55,-d),P(1,.2,d),.25,dark);
   }else{
    S(0,(H-1)/2,0,w,H+1,h,wall);
    if(shop){
     S(0,H+.14,0,w+.39,.34,h+.39,top);
     F(0,H-.88,(d+.025)*sign,w,.69,pick(['#8d5741','#516967','#73755a']));
     for(let i of [-1,0,1])F(i*w*.295,.58,(d+.035)*sign,w*.27,2.4,i?glass:dark);
    }else{
     const e1=damaged?e*.18:e+.25;
     for(let j of leftRight){
      const x=j*e;
      tri(P(x,H,-d),P(x,H,d),P(x,H+R*(damaged&&j>0?.25:1),0),wall);
      quad(P(-e-.25,H-.08,j*(d+.31)),P(e1,H-.08,j*(d+.31)),P(e1,H+R,0),P(-e-.25,H+R,0),top);
      if(damaged){
       tri(P(e1,H+R,0),P(e1,H,j*(d+.31)),P(e*.78,H+.18,j*d*.21),top);
       beam(P(e*.62,H+.33,j*d*.11),P(e*.65,H,j*d),.145,'#50413a')
      }
     }
     C((e1-e)*.5,H+.33*R,0,e+e1,R*.7,d*1.67);
     C((e1-e)*.5,H+.69*R,0,e+e1,R*.6,d*.6);
     if(rand()<.6)B(-e*.53,H+R*.84,s*.83,.64,1.89,.63,'#795a49');
     for(let j of [-1,0,1]){
      const x=j*w*.32;
      F(x,j?1.09:0,(d+.035)*sign,j?1.38:1.35,j?1.43:2.56,j?glass:'#50493d');
      F(x,.99,-sign*(d+.035),1.31,1.29,glass);
      if(j){m.near=true;F(x,1.06,sign*(d+.055),.073,1.52,'#d4c7a9');m.near=false}
     }
     for(let k of leftRight){
      const x=(e+.026)*k;
      quad(P(x,1,-1.02),P(x,1,1.02),P(x,2.52,1.02),P(x,2.52,-1.02),glass)
     }
    }
   }
   m.near=true;
   const foot=(x,z)=>at(shift(q,ang,x,sign*z),.079);
   quad(foot(-.67,d-.31),foot(.67,d-.31),foot(e-.14,d+4.25),foot(e-1.6,d+4.25),'#918064');
   if(burn>.11){
    F(0,-.58,(d+.044)*sign,w,.93,'#786c5e');
    F(0,H-.22,(d+.067)*sign,w+.15,.23,'#6a5a4b')
   }
   // Short timber boundaries with gaps facing the road.
   if(rand()<.61){
    let u=sign*(d+2.36);
    F(-1.6,-.38,u,w-2.2,1.65,pick(['#7f786b','#626554','#655240','#73634c','#626a5b']));
    C(-1.6,.42,u,w-2.2,1.65,.25);
    for(let k of [-1,1])B(-1.6+k*(e-1.12),.55,u,.22,1.76,.22,metal)
   }
   if(shed){
    let y=floor(...shed);
    const [x,z]=shed;
    solid(x,y+.91,z,4.1,2.47,2.9,'#806d55',ang);
    box(x,y+2.21,z,4.28,.19,3.21,top,ang)
   }
   m.near=false
  }
 }
 function panels(){
  const palette=['#afa593','#9e9a90','#bbb39d','#a89882','#afa894'],trim=['#935d48','#6e7368','#797a72','#827558'];
  function row(q,u,w,stories,base,gap=0,depth=8){
   if(w<1)return;
   const {P,B,S,F}=local(q,u,base);
   const roof=stories*2.83,wall=pick(palette), stripe=pick(trim),d=depth/2;
   let a=w/2,damaged=rand()<.4;
   if(gap){
    for(let k of leftRight)S(k*(gap+a)/2,2.1,0,a-gap,7.15,depth,wall);
    S(0,(roof+5.66)/2,0,w,roof-5.66,depth,wall);
    for(let k of leftRight){
     F(0,5.63,k*(d+.05),2*gap+.3,.31,slab);
     for(let j of leftRight)F(j*(gap+.1),0,k*(d+.05),.27,5.7,slab)
    }
   }else if(damaged){
    const W=w*.71;
    S((W-w)*.5,(roof-1.4)*.5,0,W,roof+1.4,depth,wall);
    S(.5*W,(roof-4.23)*.5,0,w-W,roof-1.43,depth,'#84796d');
    for(let x=0;x<3;x++)B(a*.49+x*.82,roof-2.36,-d+.32,.53,1.42+rand(),.55,wall)
   }else S(0,(roof-1.4)*.5,0,w,roof+1.4,depth,wall);
   const wTop=!gap&&damaged?.71*w:w;
   B((wTop-w)*.5,roof+.1,0,wTop+.38,.34,depth+.46,'#605e56');
   B(-a+2.1,roof+.78,-1.1,2.68,1.18,2.12,'#817568');
   const cols=max(3,down(w/3.15)),cell=w/cols;
   for(const k of leftRight){
    const face=k*(d+.058);
    for(let i=0;i<cols;i++){
     const x=-a+cell*(i+.5);
     if(i>0&&i%3===0)F(x-.5*cell,0,face,.24,roof-.09,stripe);
     for(let j=0;j<stories;j++){
      if(j<2&&abs(x)<gap+.8||!gap&&damaged&&j===stories-1&&x>a*.39)continue;
      let y=j*2.83+.8;
      if(j===0&&i%4===0){
       F(x,0,k*(d+.075),2.1,2.45,dark);
       if(i!==0)B(x,2.51,k*(d+.32),2.41,.2,1.02,'#827664')
      }else if(damaged&&rand()<.073){
       F(x,y-.11,face,2.37,1.92,'#504943');
       F(x+.06,y-.52,k*(d+.09),1.84,2.29,'#312f2d')
      }else{
       F(x,y,face,1.78,1.47,pick([glass,'#424744','#4c5556','#343a3b']));
       if(j&&i%4===2){
        B(x,y-.38,k*(d+.39),2.49,.78,.85,stripe);
        F(x,y+.12,k*(d+.84),2.48,.21,'#c7c0ab')
       }
      }
     }
    }
    m.near=true;
    for(let i=1;i<stories;i++){
     const W=damaged&&!gap&&i===stories-1?wTop:w;
     F((W-w)*.5,2.83*i-.14,k*(d+.099),W,.058,'#8a806f')
    }
    for(let i=0;i<cols;i++){
     if(i%3===0)continue;
     const x=-a+cell*(i+.5);
     for(let j=1;j<stories;j++){
      if(j<2&&abs(x)<gap+.8||!gap&&damaged&&j===stories-1&&x>a*.39)continue;
      F(x+.17,j*2.83+.8,k*(d+.086),.062,1.47,'#9b9686')
     }
    }
    m.near=false;
    F(-a+.22,-1.15,face,.47,roof-.5,'#8b7f69')
   }
  }
  for(const s of p.sites){
   const {type,x,y:z,angle:u,w,h}=s,q=[x,z],Y=floor(x,z),Q=(a,b)=>shift(q,u,a,b);
   if(type==='court'){
    for(let k of leftRight){
     row(Q(0,k*(h/2-6.3)),u,w-22.4,5,Y,s.through?4.72:0);
     row(Q(k*(w/2-6.3),0),u+HALF,h-5.2,k===-1?7:5,Y,4.86)
    }
   }else if(type==='slab')row(Q(0,-6),u,w-2,5,Y);
   else if(type==='school'){
    row(Q(0,-4),u,36,3,Y,0,9);
    for(let k of leftRight)row(Q(14.5*k,3.65),u+HALF,12,3,Y,0,7);
    const {S,F}=local(q,u,Y);
    S(0,1.51,2.2,7,3.53,4,slab);F(0,.1,4.26,4.5,2.66,dark)
   }else if(type==='nursery'){
    row(Q(0,-5),u,22,2,Y,0,7);
    const {S,B}=local(q,u,Y);
    for(let k of [-9,9])S(k,2.21,-.5,6,6.2,3.2,'#b49a7e');
    for(let k of [-1,1])B(k*1.63,1.18,6,.16,2.5,.16,rust);
    B(0,2.45,6,3.4,.15,.15,metal)
   }
  }
 }
 function forests(){
  G.VitokNature?.gardens(p,m,floor,roof,collider,beam,widths,roadNear,road,filmRoadNear)
 }
function factories(p,m,floor,solid,beam,cyl,collider){
 'use strict';
 // The offsets, deck axes and landmark centres use the same local frames as the tablet.
 const {sin,cos,hypot,PI}=Math,tau=PI*2,signs=[-1,1];
 let seed=13573;
 const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
 // Faded paint, iron oxide and chalked concrete use the Plant / Factory palette.
 const soot='#393733',iron='#423c35',slate='#68675e',concrete='#a69f8e',dust='#bcb39e',brick='#8d6550',rust='#8f5239',red='#985339',cream='#c5b999',coal='#292b2b',teal='#546d6b',ochre='#bf823c';
 const glass=['#334143','#394345','#455151','#26302f','#242824','#595e56'];
 const panes=()=>glass[Math.floor(rnd()*glass.length)];
 for(const s of p.sites){
  if(!['tower','plant','works','elevator','hangars','construction','cargo','station','radio','mine','spoil'].includes(s.type))continue;
  const ang=s.angle||0,C=cos(ang),S=sin(ang);
  const xz=(x,z)=>[s.x+C*x-S*z,s.y+S*x+C*z],land=(x,z)=>floor(...xz(x,z));
  const P=([x,y,z])=>[s.x+C*x-S*z,y,s.y+S*x+C*z];
  const box=(x,y,z,w,h,d,c,a=0)=>m.box(...P([x,y,z]),w,h,d,c,ang+a);
  const block=(x,y,z,w,h,d,c,a=0)=>solid(...P([x,y,z]),w,h,d,c,ang+a);
  const hit=(x,y,z,w,h,d,a=0)=>collider(...P([x,y,z]),w,h,d,ang+a);
  const rod=(a,b,w,c)=>beam(P(a),P(b),w,c);
  const ring=(x,y,z,r,h,c,n=10,t=r)=>cyl(...P([x,y,z]),r,h,c,n,t);
  const paneAt=(a,b,w,h,kind=s.type,broken=false)=>windowAt(P(a),P(b),w,h,kind,broken);
  const quad=(a,b,c,d,k)=>m.quad(P(a),P(b),P(c),P(d),k);
  const tri=(a,b,c,k)=>m.tri(P(a),P(b),P(c),k);
  function detail(fn){
   const prev=m.near;m.near=true;fn();m.near=prev
  }
  // Slim braces are crossed ribbons as on the original factory walkways.
  function tie(a,b,w,col){
   const u=b[0]-a[0],v=b[1]-a[1],t=b[2]-a[2],d=hypot(u,t),l=hypot(d,v);
   if(l<1e-4)return;
   const C=d?u/d:1,S=d?t/d:0;
   for(const [x,y,z]of [[S,0,-C],[-C*v/l,d/l,-S*v/l]]){
    const shift=(q,r)=>[q[0]+x*r*w/2,q[1]+y*r*w/2,q[2]+z*r*w/2];
    quad(shift(a,-1),shift(a,1),shift(b,1),shift(b,-1),col)
   }
  }
  function guardRail(a,b){
   const step=(t,h)=>[a[0]+(b[0]-a[0])*t,a[1]+h,a[2]+(b[2]-a[2])*t];
   const n=Math.ceil(hypot(a[0]-b[0],a[2]-b[2])/2.55);
   for(const h of [.46,.97])tie(step(0,h),step(1,h),.066,iron);
   for(let j=0;j<=n;j++)tie(step(j/n,0),step(j/n,1),.072,rust)
  }
  function hook(x,y,z){
   box(x,y,z,.54,.48,.37,iron);
   for(const side of signs)panel(x+side*.115,y,z+.2,.087,.33,ochre);
   tie([x,y-.21,z],[x-.06,y-.45,z],.085,coal);
   tie([x-.06,y-.45,z],[x+.12,y-.6,z],.105,iron);
   tie([x+.12,y-.6,z],[x+.24,y-.39,z],.105,iron)
  }
  // Panels lie on the facade to keep door, glass, scorch marks and masonry independent.
  function panel(x,y,z,w,h,c,side=false){
   const i=side?0:w*.5,j=side?w*.5:0;
   quad([x-i,y-h/2,z-j],[x+i,y-h/2,z+j],[x+i,y+h/2,z+j],[x-i,y+h/2,z-j],c)
  }
  function foot(x,z,w,d,height,c){
   const base=land(x,z),low=Math.min(base,...signs.flatMap(i=>signs.map(j=>land(x+i*w*.5,z+j*d*.5))))-.55;
   block(x,(base+height+low)*.5,z,w,base+height-low,d,c);
   return base
  }
  function rubble(x,z,n,l){
   for(let j=0;j<n;j++){
    const a=tau*rnd(),r=rnd()*l,u=x+cos(a)*r,v=z+sin(a)*r,t=(1.1-.72*r/l)*(.46+rnd()),y=land(u,v),k=[soot,iron,concrete,brick][j%4];
    const top=[u+t*.3,y+t*.65,v];
    const A=[u-t,y-.36,v-t*.42],B=[u+t*.55,y-.28,v-t*.69],D=[u+t,y-.25,v+t*.75],E=[u-t*.4,y-.5,v+t*.7];
    tri(A,B,top,k);tri(B,D,top,k);tri(D,E,top,k);tri(E,A,top,k)
   }
  }
  function scars(x,z,w,y,height){
   for(const t of signs){
    const u=x+t*.17*w;
    tri([u,y+height,z],[u-.12*w,y+height,z],[u+t*.1*w,y+height*.48,z],iron);
    tri([u-.09*w,y+height-.4,z-.02],[u+.04*w,y+height,z-.02],[u+.16*w,y+height*.71,z-.02],soot);
   }
  }
  function office(x,z){
   // Five 3.12 m bays. Separate slab seams, damaged glazing and the entrance
   // use the same thin inset planes as the old street-facing shop blocks.
   const y=foot(x,z,23,11,16.2,concrete),smudge='#655f56';
   box(x,y+.22,z,23.18,1.35,11.16,slate);
   block(x,y+16.31,z,23.42,.34,11.4,iron);
   box(x,y+16.49,z,23.1,.09,11.12,'#494943');
   box(x+5,y+17.52,z,4.7,1.94,3.8,slate);
   box(x+5,y+18.54,z,5.04,.21,4.1,iron);
   box(x-6,y+16.78,z-4.9,9,.64,.32,dust);
   for(const t of signs){
    const front=z+t*5.56,side=x+t*11.54;
    for(let i=0;i<5;i++){
     const v=y+1.86+3.12*i;
     for(let j=-4;j<=4;j++){
      if(i===0&&j===0&&t<0)continue;
      const X=x+j*2.39,burn=i>=3&&j*t>=2&&j*t<=3;
      if(burn)panel(X,v,front,2.37,3.06,smudge);
      const Z=front+t*.046;
      panel(X,v,Z,1.83,1.88,burn?coal:panes());
      paneAt([X,v,Z],[X,v,Z+t],1.83,1.88,'office',burn);
      detail(()=>{
       panel(X,v-.976,Z+t*.038,1.96,.135,cream);
       if((i*3+j+6)%7!==0&&!burn){
        panel(X+(j%2?.13:-.13),v,Z+t*.039,.083,1.83,slate);
        panel(X,v+.44,Z+t*.04,1.75,.074,dust)
       }else{
        tri([X-.91,v+.92,Z+t*.045],[X+.61,v+.92,Z+t*.045],[X-.22,v+.51,Z+t*.045],slate);
        tri([X-.88,v-.92,Z+t*.05],[X-.54,v-.92,Z+t*.05],[X-.91,v-.1,Z+t*.05],smudge)
       }
       if(j<4)panel(X+1.196,v,Z, .041,3.06,'#797468')
      })
     }
     for(let j=-1;j<=1;j++){
      const Z=z+j*2.72;
      panel(side,v,Z,1.52,1.76,panes(),true);
      paneAt([side,v,Z],[side+t,v,Z],1.52,1.76,'office');
      detail(()=>{
       panel(side+t*.05,v,Z+.09,.08,1.71,dust,true);
       panel(side+t*.047,v-.95,Z,1.74,.116,cream,true)
      })
     }
     panel(x,v+1.46,front+t*.05,22.94,.118,i===0?brick:slate);
     panel(side+t*.03,v+1.46,z,10.96,.118,i===0?brick:slate,true)
    }
    const a=x+t*6.8,b=front+t*.15;
    for(let j=0;j<3;j++){
     const u=a+t*(j*1.03-1.11);
     tri([u,y+16.1,b],[u+.71,y+16.1,b],[u-.28,y+15.2-j*.19,b],soot);
     tri([u,y+10.43,b],[u+.59,y+10.43,b],[u+.24,y+9.42-j*.45,b],smudge)
    }
    detail(()=>{
     tie([x+t*10.48,y+.46,b],[x+t*10.48,y+15.97,b],.16,slate);
     guardRail([x+1.1,y+16.52,z+5.33*t],[x+10.6,y+16.52,z+5.33*t])
    })
   }
   box(x,y+1.72,z-5.8,4,3.54,1,slate);
   panel(x,y+1.52,z-6.38,2.4,2.7,coal);box(x,y+3.7,z-6.14,5.4,.31,2.65,dust);
   for(const side of signs){
    box(x+side*2.28,y+1.7,z-7.12,.17,3.63,.19,iron);
    panel(x+side*.55,y+1.89,z-6.42,.84,1.17,teal)
   }
   for(let k=0;k<3;k++)box(x,y+.26-k*.15,z-6.55-k*.39,4.42,.34,.42,concrete);
   rubble(x-7,z-7.5,9,2.3)
  }
  function shed(x,z,w,d,h,c=concrete,roof=slate,gap=false){
   const y=land(x,z),half=w*.5,edge=d*.5,top=y+h,arch=Math.min(w*.44,10),corner=x-half;
   if(gap){
    const side=(w-arch)*.5;
    for(const t of signs)block(x+(side+arch)*t*.5,y+h/2-.65,z,side,h+1.3,d,c);
    block(x,top-.69,z,arch,1.38,d,c)
   }else foot(x,z,w,d,h,c);
   for(const t of signs){
    const f=z+t*(edge+.06);
    for(let j=2.15;j<w-1.5;j+=4){
     if(gap&&Math.abs(j-half)<arch*.5+1)continue;
     panel(corner+j,top-1.74,f,3.25,1.78,panes());
     paneAt([corner+j,top-1.74,f],[corner+j,top-1.74,f+t],3.25,1.78,'shed');
     panel(corner+j-1.89,y+h*.51,f,.3,h*.95,dust)
    }
    if(!gap){
      const size=Math.min(6,w*.34),H=Math.min(h*.69,5.1);
      panel(x,y+H/2,f+.04*t,size+.6,H+.6,iron);
      for(const u of signs)panel(x+u*size*.245,y+H/2,f+.08*t,size*.46,H,u>0?teal:slate)
    }else{
      for(const u of signs)panel(x+u*(arch/2+.24),y+(h-1.3)*.5,f+.055*t,.45,h-1.3,iron)
    }
    panel(x,top-.44,f+.02*t,w,.4,brick);
    for(let j=1.8;j<d-1;j+=3.8){
     const u=x+t*(half+.07),v=z-edge+j;
     panel(u,top-1.9,v,2.9,1.78,panes(),true);
     paneAt([u,top-1.9,v],[u+t,top-1.9,v],2.9,1.78,'shed')
    }
   }
   const crest=top+(gap?3:1.75);
   for(const t of signs){
    tri([x+t*half,top,z-edge],[x+t*half,crest,z],[x+t*half,top,z+edge],iron);
    const n=Math.max(2,Math.round(w/4.2));
    for(let j=0;j<n;j++){
     let a=corner-.28+(w+.56)*j/n,b=corner-.28+(w+.56)*(j+1)/n;
     let v=z+t*(edge+.35);
     quad([a,top,v],[a,crest,z],[b,crest,z],[b,top,v],j===2&&t<0?iron:rnd()<.22?slate:roof);
     if(j===2&&t<0){
      tri([a,top+.035,v],[b,top+.035,v],[b-.6,top+.035+(crest-top)*.69,v*.31+z*.69],soot);
      rod([a,top+.07,v],[a+.15,crest+.1,z],.17,rust)
     }
    }
   }
   hit(x,top+.42,z,w,.84,d*.6);
   if(w>=26){scars(x,z-edge-.106,w*.67,y,h);rubble(corner+4,z+edge+1,8,2.1)}
  }
  function stack(x,z,h){
   const y=land(x,z),n=10;
   let r=3.33;ring(x,y+.67,z,r,2.7,iron,n,2.62);
   const rises=[.03,.4,.52,.62,.71,.79,.87,.94,1],skins=[brick,rust,cream,red,cream,red,cream,rust];
   for(let j=0;j<rises.length-1;j++){
    const a=rises[j],b=rises[j+1],A=2.62-1.13*a,B=2.62-1.13*b;
    ring(x,y+h*(a+b)/2,z,A,h*(b-a),skins[j],n,B)
   }
   ring(x,y+h+.09,z,1.61,.3,soot,n);
   hit(x,y+h/2,z,3.32,h,3.32)
  }
  function cooling(x,z,broken){
   const y=land(x,z),n=20;
   const layers=[[12.5,.1],[11.3,5.2],[8.6,13],[7.3,20.8],[7.5,25],[8.1,29],[8.45,29.7]];
   const hole=(j,i)=>broken&&(j===2||j===3||j===1)&&(i===3||i===4||i===5||i===12||i===13||i===14||i===15);
   function vertex(j,i,delta=0){
    const [r,h]=layers[j],a=i/n*tau;
    return [x+cos(a)*(r+delta),y+h+((broken&&j>4&&i>6&&i<12)?-Math.abs(sin(i*13.8))*3:0),z+sin(a)*(r+delta)]
   }
   for(let i=0;i<n;i++){
    for(let j=0;j<layers.length-1;j++){
     if(hole(j,i))continue;
     const a=vertex(j,i),b=vertex(j,i+1),c=vertex(j+1,i+1),d=vertex(j+1,i);
     let shade=j===0||j===5?slate:hole(j,i+1)||hole(j,i-1)?iron:i%4===0?'#aaa18c':i%4===1?'#aca48e':'#999483';
     quad(a,b,c,d,shade);
     if(j===5||broken&&(i===6||i===2||i===11||i===16)){
      quad(vertex(j,i,-.28),vertex(j,i+1,-.28),vertex(j+1,i+1,-.28),vertex(j+1,i,-.28),iron)
     }
     let angT=(i+.5)*tau/n;
     const count=j===1?3:j===2?2:1;
     for(let k=0;k<count;k++){
      const u=(k+.5)/count;
      const r=(layers[j][0]*(1-u)+layers[j+1][0]*u)*.985;
      hit(x+cos(angT)*r,(a[1]+b[1])*.5*(1-u)+(c[1]+d[1])*.5*u,z+sin(angT)*r,.78,(d[1]-a[1])/count+.14,tau*r/n+.3,angT);
     }
    }
    const a=vertex(6,i),b=vertex(6,i+1);quad(a,b,vertex(6,i+1,-.45),vertex(6,i,-.45),dust)
   }
   if(!broken){
    block(x,y+29.85,z,16.4,.38,3.25,iron);
    box(x,y+30.11,z,3.84,.22,3.94,concrete)
   }else rubble(x-3,z+10,20,3.3)
  }
  function waterTower(){
   // Slender welded reservoir from «водонапорная.jpeg». The tank is 21%
   // of the height in diameter, the stem a little over half the tank width.
   const y=land(0,0),n=14,a=tau/n;
   const pt=(i,r,h)=>[r*cos(i*a),y+h,r*sin(i*a)];
   const paint=['#764731','#865139','#794934','#7e4831','#955a3b','#834833'];
   ring(0,y+.04,0,1.82,1.19,'#777268',12,1.66);
   ring(0,y+.7,0,1.49,.18,iron,14);
   const levels=[[.68,1.3],[6.3,1.3],[11.35,1.3],[15.01,1.3],[16.12,2.34],[18.31,2.34],[20.33,2.34],[22.46,2.34]];
   for(let j=0;j+1<levels.length;j++){
    const [h,r]=levels[j],[H,R]=levels[j+1];
    for(let i=0;i<n;i++){
     quad(pt(i,r,h),pt(i+1,r,h),pt(i+1,R,H),pt(i,R,H),j===3?'#5c4234':paint[(i*13+j*3)%6]);
     if((i*3+j)%5===0||j===6&&i%2){
      const f=pt(i,r,h),g=pt(i+1,r,h),k=pt(i,R,H),l=pt(i+1,R,H);
      function spot(u,t){
       const mix=(v,w,b)=>v.map((q,j)=>q+(w[j]-q)*b);
       const p=mix(mix(f,g,u),mix(k,l,u),t);p[0]*=1.02;p[2]*=1.02;return p
      }
      tri(spot(.08,.99),spot(.78,.97),spot(.28,.11+(i+j)%3*.23),(i+j)%2?'#aa7049':'#593b30')
     }
    }
   }
   for(const [h,r] of levels.slice(1))ring(0,y+h,0,r+.04,.07,'#53382d',14);
   ring(0,y+22.52,0,2.4,.15,iron,14,2.32);
   ring(0,y+22.67,0,2.32,.19,'#675445',14,.41);
   ring(-.64,y+22.89,.43,.38,.35,soot,7);
   // Service landing at the change in ladder slope.
   block(-3.41,y+16.07,0,3.54,.21,2.52,iron);
   for(const z of [-1,1])rod([-1.13,y+12.9,z],[-4.68,y+16.01,z],.13,soot);
   detail(()=>{
    for(const z of [-1.22,1.22]){
     for(const x of [-2.27,-3.69,-5.11])tie([x,y+16.16,z],[x,y+17.09,z],.055,iron);
     for(const h of [16.59,17.09])tie([-2.27,y+h,z],[-5.11,y+h,z],.049,iron)
    }
    for(const h of [16.59,17.09])tie([-5.11,y+h,-1.22],[-5.11,y+h,1.22],.049,iron)
   });
   // Three crossed strips closely match round walls without a box on each facet.
   for(const [a,b,r] of [[-.35,.72,1.61],[.72,15.2,1.28],[15.2,15.69,1.74],[15.69,16.12,2.09],[16.12,22.72,2.31]])
    for(let i=0;i<3;i++)hit(0,y+(a+b)*.5,0,1.87*r,b-a,1.01*r,i*PI/3);
   detail(()=>{
    // Two-part ladder, offset outward as the reservoir flares.
    for(const d of signs){
     const u=d*.26;
     tie([-1.54,y+.54,u],[-1.54,y+15,u],.064,iron);
     tie([-1.54,y+15,u],[-2.59,y+16.14,u],.064,iron);
     tie([-2.59,y+16.14,u],[-2.59,y+23.06,u],.064,iron);
     tie([-2.59,y+23.06,u],[-2.13,y+23.06,u],.055,iron);
     for(const j of [1.35,4.76,8.17,11.58,14.99,17.4,19.82,22.24]){
      const r=j<15?1.54:2.59;
      tie([-r,y+j,u],[-r+.36,y+j,u],.055,soot)
     }
    }
    for(let h=.78;h<22.9;h+=.375){
     const r=1.54+1.05*Math.min(1,Math.max(0,(h-15)/1.14));
     tie([-r,y+h,-.26],[-r,y+h,.26],.044,'#362f29')
    }
    for(let i=0;i<8;i++){
     const a0=i*PI/4;
     box(1.38*cos(a0),y+.86,1.38*sin(a0),.14,.28,.14,coal,a0)
    }
   });
   box(.13,y+1.57,1.31,.89,1.34,.12,iron);
   box(.13,y+1.57,1.39,.68,1.15,.095,'#553e33')
  }
  function gantry(x){
   const y=land(x,21),h=y+12.9;
   // The two portals sit on the same pair of yard rails. Legs taper from
   // separate wheel trucks, with braces along the span and a narrow catwalk.
   for(const z of [12,31]){
    const b=land(x,z);
    block(x,b+.81,z,6.85,.86,1.05,rust);
    for(const t of signs){
     box(x+t*2.7,b+.34,z,1.54,.56,.82,coal);
     rod([x+t*2.74,b+1.14,z],[x+t*1.04,h,z],.55,ochre);
     rod([x+t*2.66,b+1.28,z+.21],[x+t*1.08,h,z+.19],.19,rust);
     for(let j=0;j<4;j++)hit(x+t*(2.58-.447*j),b+(h-b)*(j+.5)/4,z,.82,(h-b)/4,.61)
    }
    rod([x-2.14,b+5.25,z],[x+2.14,b+5.25,z],.24,red);
    for(const t of signs)tie([x+1.97*t,b+5.25,z],[x-.94*t,h,z],.158,ochre);
    const dir=z===12?1:-1;
    tie([x,b+5.23,z],[x,h,z+dir*4.12],.27,rust);
    if(z===12)detail(()=>{
     for(let j=0;j<26;j++){
      const u=(j+1)/27,Y=b+(h-b)*u;
      tie([x-2.84+u*1.54,Y,z-.31],[x-2.32+u*1.54,Y,z-.31],.094,iron)
     }
    })
   }
   block(x,h,21.5,2.52,.47,26,red);
   for(const side of signs){
    const a=x+side*1.16;
    box(a,h+1.83,21.5,.27,.25,26,ochre);
    for(let i=0;i<10;i++){
     rod([a,h+(i%2?1.82:.21),8.5+i*2.6],[a,h+(i%2?.21:1.82),8.5+(i+1)*2.6],.174,ochre)
    }
    detail(()=>guardRail([a,h+1.98,8.52],[a,h+1.98,34.48]))
   }
   const trolley=x<-10?18:26;
   box(x,h+1.4,trolley,2.85,1.86,2.85,ochre);
   box(x,h+2.39,trolley,3.04,.19,3.22,rust);
   box(x+1.33,h-1.11,14.4,1.85,2.1,2.03,ochre);
   box(x+1.33,h-.9,14.4,1.92,1.21,2.13,coal);
   for(const t of signs){
    tie([x+t*.61,h,trolley],[x,h-6.3,trolley],.064,iron);
    panel(x+2.31,h-.9,14.4+t*.38,.075,1.21,cream,true)
   }
   hook(x,h-6.31,trolley)
  }
  function container(x,z,w,d,h,shade){
   const y=land(x,z);
   block(x,y+h/2-.2,z,w,h+.39,d,shade);
   detail(()=>{
    for(const a of signs){
     const u=x+a*(w*.5+.031),v=z+a*(d*.5+.031);
     const n=Math.floor(w/.68),l=Math.floor(d/.68);
     for(let j=1;j<n;j++)panel(x-w/2+w*j/n,y+h/2,v,.093,h-.26,iron);
     for(let j=1;j<l;j++)panel(u,y+h/2,z-d/2+d*j/l,.093,h-.26,iron,true);
     for(let i of signs){
      panel(x,y+h*.5+i*(h*.5-.07),v+.03*a,w,.139,soot);
      panel(u+.03*a,y+h*.5+i*(h*.5-.07),z,d,.139,soot,true)
     }
    }
   })
  }
  function grain(){
   const y=foot(-26,-15,11,15,31.8,concrete);
   box(-26,y+32,-15,11.5,.56,15.5,slate);
   for(let j=1;j<=8;j++)for(const t of signs){
    panel(-26,y+3.5*j,-15+t*7.6,8.4,1.65,panes());
    panel(-26+5.57*t,y+3.5*j,-15,6.6,1.3,panes(),true)
   }
   for(let i=0;i<6;i++)for(let v=0;v<2;v++){
    const x=-14+i*8.2,z=v?-11.9:-20,b=land(x,z);
    const h=y+((i===4&&v===0)?15.4:20.8);
    ring(x,(b-1+h)*.5,z,3.98,h-b+1,i%3===0?dust:concrete,10);
    ring(x,h+.44,z,4.02,1,i===4&&v===0?soot:slate,10,1.1);
    hit(x,(h+b)*.5,z,6.8,h-b+.8,6.8);
    if(v)panel(x,h-10,z+3.98,.37,17.74,iron)
   }
   box(2,y+21.6,-16,48,1.5,2.22,iron);box(2,y+22.52,-16,48.2,.45,2.56,slate);
   shed(-23,16,25,12,8.2,brick,slate,true);shed(18,16,24,12,7,concrete,rust)
  }
  function radio(){
   shed(-10,-13,17,7,5.6,dust,slate);shed(12,-10,11,10,5.9,brick,iron);
   foot(-13,0,7,8,2.1,iron);
   const y=land(0,0),legs=[[0,-7],[6.4,4.3],[-6.4,4.3]];
   const R=(i,j)=>{const [x,z]=legs[i%3],t=.13+.87*(1-j/9)**2;return [x*t,y+6.6*j,z*t]};
   for(let j=0;j<9;j++){
    const c=j%2===0?red:cream;
    for(let i=0;i<3;i++){
     const a=R(i,j),b=R(i,j+1),d=R(i+1,j+1);
     rod(a,b,j<=2?.58:.34,c);rod(a,d,.23,c);rod(b,d,.23,c);
     if(!j)block(a[0],y+.65,a[2],2.2,2.7,2.2,slate);
     hit((a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5,1.3,6.6,1.3)
    }
    if(j===3||j===6||j===8)block(0,y+6.6*(j+1),0,j===3?6:4,.64,j===3?6:4,iron)
   }
   for(let j=0;j<6;j++){
    const a=PI*j/3,x=cos(a),z=sin(a);
    if(j%2===0)box(x*1.72,y+56.6,z*1.72,.45,4.5,.9,cream,a);
    box(x*2.7,y+44.05,z*2.7,.58,3.8,1.12,concrete,a)
   }
   ring(0,y+62.7,0,.36,7,cream,6,.22);
  }
  function crane(){
   const x=-9,z=10.5,y=land(x,z),g=y+35.5,theta=-.49;
   block(x,y+.9,z,6.9,2.4,6.9,slate);
   for(const d of signs)for(const e of signs)box(x+2.22*d,y+2.45,z+2.24*e,1.86,.78,1.78,concrete);
   for(const a of signs)for(const b of signs){
    block(x+1.6*a,y+18,z+1.6*b,.225,35,.225,ochre);
    for(let j=0;j<8;j++){
     let u=j%2===0?1:-1;
     const A=[x+1.6*a,y+1.5+4.25*j,z+1.6*b];
     if(a===u)rod(A,[x-1.6*a,A[1]+4.25,A[2]],.24,ochre);
     if(b===u)rod(A,[A[0],A[1]+4.25,z-1.6*b],.24,ochre);
    }
   }
   for(let i=1;i<=8;i++){
    const h=y+1.5+4.25*i;
    if(i%2===0)box(x,h,z,3.5,.174,3.5,red);
    for(const a of signs){
     tie([x-1.6,h,z+1.6*a],[x+1.6,h,z+1.6*a],.169,ochre);
     tie([x+1.6*a,h,z-1.6],[x+1.6*a,h,z+1.6],.169,ochre)
    }
    detail(()=>tie([x-1.54,h,z+.9],[x+1.54,h-4.25,z-.91],.32,iron))
   }
   const at=(u,h,v=0)=>[x+cos(theta)*u-sin(theta)*v,g+h,z+sin(theta)*u+cos(theta)*v];
   for(const a of signs){
    rod(at(-12,0,a*1.22),at(53,0,a*1.22),.23,ochre);
    for(let j=0;j<16;j++){
     const u=-12+65*j/16;
     rod(at(u,0,a*1.22),at(u+2,2),.23,ochre);
     rod(at(u+2,2),at(u+65/16,0,a*1.22),.23,ochre)
    }
   }
   rod(at(-12,2),at(53,2),.196,ochre);
   rod(at(-11,2),at(0,10),.18,iron);
   for(const i of [25,49])rod(at(0,10),at(i,2),.15,soot);
   for(const i of signs)rod(at(i*1.7,1),at(0,10),.55,ochre);
   block(...at(0,-.45),5.2,.95,5.1,red,theta);
   hit(...at(20.5,1),65,2.2,2.4,theta);
   block(...at(-10,-1.7),4.5,3.3,3.5,concrete,theta);
   box(...at(3,-1.4),3.2,3.1,2.4,ochre,theta);
   box(...at(3.2,-1),3.15,1.61,2.49,coal,theta);
   for(const a of signs)rod(at(40+a,0),at(40,-13),.082,soot);
   box(...at(40,-.12),1.44,.45,2.61,rust,theta);
   for(const a of signs){
    tie(at(3.83,-.02,1.28*a),at(3.83,-2.16,1.28*a),.114,ochre);
    tie(at(2.46,-.02,1.28*a),at(2.46,-2.16,1.28*a),.114,ochre)
   }
   for(let n=0;n<5;n++)box(...at(-11.82+n*.911,-1.7),.118,3.36,3.59,slate,theta);
   detail(()=>{
    for(let i=0;i<16;i++){
     const x=-12+65*i/16;
     tie(at(x,.065,-1.22),at(x,.065,1.22),.118,red)
    }
    for(const a of signs)tie(at(-12,.92,a*1.18),at(-1,.92,a*1.18),.067,iron)
   });
   hook(...at(40,-13.1))
  }
  // Freight bridges span the lane between buildings. Put the bearings on
  // the buildings so a long vehicle can turn underneath either end.
  function transferBridge(x,a,b,grain){
   const z=(a+b)*.5,len=b-a,w=grain?1.06:1.55,h=grain?1.34:1.92;
   const y=Math.max(land(x,z),land(x,b),land(x,a))+8.85;
   const edge=grain?teal:rust,n=Math.ceil(len/3.3);
   block(x,y,z,w*2,.31,len,slate);
   block(x,y+h,z,w*2+.24,.24,len,edge);
   for(const v of [a,b]){
    block(x,y-1.11,v,2*w,2.4,2.36,concrete);
    box(x,y+h/2,v,w*2,h,1.56,edge)
   }
   for(const k of signs){
    const u=x+w*k;
    for(let i=0;i<n;i++){
     const v=a+i*len/n,t=v+len/n;
     tie([u,y,v],[u,y+h,v],.19,iron);
     tie([u,y+(i%2)*h,v],[u,y+(1-i%2)*h,t],.22,edge)
    }
    if(!grain)detail(()=>guardRail([u,y+.13,a],[u,y+.13,b]))
   }
   if(grain){
    box(x,y+.74,z,.93,.92,len,concrete);
    for(let i=1;i<n;i++)box(x,y+.74,a+i*len/n,1.16,1.08,.22,iron)
   }else{
    block(x,y+.51,z,1.94,.37,len,coal);
    detail(()=>{for(let i=1;i<2*n;i++)box(x,y+.36,a+i*len/(2*n),2.33,.16,.17,iron)})
   }
  }
  // An open, pitched loading roof beside the sidings. The construction
  // variant uses a shorter span with two temporary steel frames.
  function freightRoof(x,z,halfSpan,building){
   const d=building?5.25:5.86,t=building?2:3;
   const y=Math.max(land(x,z),land(x-halfSpan,z),land(x+halfSpan,z))+6.57;
   const paint=building?ochre:teal;
   for(const k of signs){
    const a=halfSpan+1.26,v=z+k*(d+.76);
    quad([x-a,y+.82,z],[x+a,y+.82,z],[x+a,y-.06,v],[x-a,y-.06,v],building?slate:teal);
    box(x,y-.05,v,2*a,.32,.12,rust);
    detail(()=>{
     for(let i=-Math.floor(a);i<=a;i++)tie([x+i,y+.83,z],[x+i,y-.05,v],.07,iron)
    })
   }
   hit(x,y+.32,z,2*halfSpan+2.52,.98,2*d+1.5);
   for(let i=0;i<t;i++){
    const u=x-halfSpan+i*2*halfSpan/(t-1);
    block(u,y-.27,z,.27,.39,d*2,iron);
    for(const k of signs){
     const v=z+k*d,ground=land(u,v);
     block(u,(y+ground)*.5-.3,v,.31,y-ground+.4,.31,paint);
     block(u,ground+.23,v,.71,.64,.71,concrete);
     tie([u,y-.27,v],[u,y+.76,z],.21,iron);
     tie([u,y-1.45,v],[u,y-.28,v-1.16*k],.23,iron);
     detail(()=>{for(let j=0;j<3;j++)box(u,ground+.72+j*.42,v,.335,.19,.335,coal)})
    }
   }
  }
  function radioFeeder(){
   const x=-12,y=land(x,10)+6.65;
   block(x,y,8.5,1.92,.22,17,slate);
   for(const v of [0,17]){
    const b=land(x,v);
    block(x,(y+b)*.5,v,.32,y-b,.32,iron);
    block(x,y-.2,v,2.14,.28,.27,rust);
    block(x,y+.23,v,1.93,.36,.25,iron)
   }
   for(const k of signs){
    const u=x+.88*k;
    box(u,y+.91,8.5,.15,.13,17,iron);
    for(let i=0;i<8;i++)tie([u,y+.9*(i%2),i*2.125],[u,y+.9*(1-i%2),(i+1)*2.125],.12,slate)
   }
   for(const u of [x-.53,x,x+.53]){
    box(u,y+.28,8.5,.22,.21,17,coal);
    const b=land(u,17);
    box(u,(y+b)*.5,17,.22,y-b,.21,coal);
    const v=land(u+2,17);
    block(u+2,v+1.15,17,1.58,2.5,2.51,teal);
    panel(u+2,v+1.1,15.72,1.38,1.93,iron)
   }
  }
  function skeleton(x,z,floors){
   const b=land(x,z);
   for(let j=0;j<=floors;j++){
    const count=j<floors-1?6:j===floors-1?5:3;
    const h=b+j*3.35;
    // Leave one double-height bay open to the north fence.
    const drive=z<0&&j<2;
    if(drive){
     block(x-22.5,h,z,9,j===0?1.9:.42,14,concrete);
     block(x+9,h,z,36,j===0?1.9:.42,14,concrete)
    }else block(x+(count-6)*4.5,h,z,9*count,j===0?1.9:.42,14,concrete);
    if(j===floors)break;
    for(let i=0;i<=count;i++){
     const u=x-26.7+i*8.9;
     for(const a of signs)block(u,h+1.65,z+a*6.28,.6,3.32,.56,slate);
     if(i<count&&rnd()>.4&&!(drive&&i===1))block(u+.23,h+1.65,z,.39,3.28,12.65,dust);
     // Exposed rods at incomplete joints, joints and smoke stains below slabs.
     if(i<count&&!(drive&&i===1))detail(()=>{
      const k=z<0?1:-1;
      const v=z+k*6.86;
      panel(u+4.47,h+.18,v+.18*k,8.75,.082,slate);
      for(const q of [-1,1]){
       const X=u+q*.17;
       tie([X,h+3.1,v-.6*k],[X+.12*q,h+4.04,v-.59*k],.061,rust)
      }
      if((j+2*i)%4===0){
       tri([u,h+3.16,v],[u+.97,h+3.16,v],[u+.17,h+.91,v],soot);
       tie([u+.16,h+.31,v],[u+2.04,h+3.11,v],.17,'#847051')
      }
     })
     if(i<count&&rnd()<.3&&!(drive&&i===1)){
      const zz=z+(z<0?6.6:-6.6);
      block(u+4.5,h+1.62,zz,8.5,3.25,.36,concrete);
      for(const a of signs){
       const X=u+4.5+2*a,t=z<0?1:-1,Z=zz+.21*t;
       panel(X,h+1.76,Z,2.6,1.74,panes());
       paneAt([X,h+1.76,Z],[X,h+1.76,Z+t],2.6,1.74)
      }
     }
    }
    if(count!==6){
     const u=x-27+count*9;
     for(const a of signs)quad([u,h,z+a*6.8],[u+8,h-3.1,z+a*6.7],[u+7,h-3.1,z+a*3.7],[u,h,.18+z+a*3.8],iron)
    }
   }
   rubble(x+26,z,21,6.8)
  }
  function cargo(){
   const b=land(0,-7),r=-24;
   for(let i=0;i<4;i++){
    const z=r+i*8.3,reach=i===0?72:68-(i-1)*11;
    const a=i===0?reach:reach-11;
    box(0,b+.03,z,2*a,.15,4.2,slate);
    for(const t of signs){
     box(0,b+.18,z+t*.85,2*a,.18,.15,soot);
     if(i>0)for(const q of signs)rod([a*q,b+.17,z+t*.85],[reach*q,b+.17,z+t*.85-8.3],.19,iron)
    }
   }
   if(railways.stock)railways.stock([s.x,s.y],s.angle,b+.27);
   else for(const [row,start,count]of [[1,-50,5],[1,24,2],[2,-25,5],[3,-29,3]]){
    const z=r+8.3*row;
    for(let i=0;i<count;i++){
     const x=start+i*12,c=[rust,slate,'#876451','#707663'][(row+i)%4];
     block(x,b+2.7,z,11,3.3,3.7,c);
     box(x,b+1.1,z,11.67,.56,3.8,iron);
     box(x,b+4.38,z,10.48,.24,3.36,(row+i)%2?soot:iron);
     for(const t of signs){
      box(x+t*3.7,b+.74,z,2.7,1.1,2.71,coal);
      for(let j=-4.5;j<=4.5;j+=1.8)panel(x+j,b+2.81,z+t*1.9,.18,2.98,iron);
      panel(x+2.9,b+3.64,z+t*1.96,1.61,.38,dust);
     }
    }
   }
   shed(-42,21.7,42,10,8.2,brick,slate,true);
   freightRoof(-22,9.1,9.4,false);
   container(13,8.4,10.2,3.38,2.81,teal);
   office(44,21.6)
  }
  function station(){
   const y=land(0,0);
   block(0,y+.34,-8,71,.91,7.98,concrete);
   box(0,y+.83,-11.4,71,.12,.43,cream);
   for(let i=-34;i<35;i+=3.21)panel(i,y+.49,-12.05,1.8,.4,iron);
   shed(0,2,40,10,6.7,dust,rust);
   block(0,y+5.25,2,14,11,14,concrete);
   for(const a of signs){
    const z=2+a*7.13;
    for(const i of [-4,0,4])panel(i,y+3.2,z,2.65,4.9,panes());
    panel(0,y+8,z,10.64,1.65,panes());
    tri([-7,y+10.71,z],[0,y+13.29,z],[7,y+10.71,z],dust);
    quad([a*7.55,y+10.7,-5.7],[0,y+13.35,-5.7],[0,y+13.35,9.7],[a*7.55,y+10.7,9.7],rust);
    block(a*26,y+4.5,-7,8,.35,3.4,slate);
    for(const t of signs)box(a*26+3*t,y+2.57,-7,.21,3.7,.21,iron)
   }
  }
  function mine(){
   shed(23,-19,27,17,10,brick,slate,true);shed(-20,19,32,14,7.5,concrete,rust);shed(10,18,17,12,8,brick,teal);
   transferBridge(-20,-18,16,false);
   container(5,0,9.12,2.64,2.63,rust);
   const x=-22,z=-19,y=land(x,z);
   for(const v of [14,23]){
    const level=land(30,v);
    ring(30,level+3.42,v,4.19,7.8,slate,10);
    hit(30,level+3.42,v,6.5,7.8,6.5);
    ring(30,level+7.82,v,4.23,1,dust,10,1.2)
   }
   block(x,y+1.6,z,15.2,4.32,15.2,iron);
   for(const a of signs){
    for(const b of signs)block(x+4*a,y+17.5,z+4*b,1.29,35,1.29,iron);
    for(const b of signs)for(let i=1;i<5;i++){
     const h=y+4+i*6,u=4*(i%2?1:-1);
     rod([x+4*a,h,z+u],[x+4*a,h-6,z-u],.54,slate);
     rod([x+u,h,z+4*a],[x-u,h-6,z+4*a],.54,slate)
    }
    rod([x,y+33,z+a*4.5],[-2,y,z+a*8],1.52,slate);
    rod([x,y+37,z+3.35*a],[10,y+8.7,z+3.35*a],.21,soot);
    const wheel=t=>[x+4*cos(t),y+36.83+4*sin(t),z+3.35*a];
    for(let j=0;j<14;j++){
     rod(wheel(j*tau/14),wheel((j+1)*tau/14),.68,rust);
     if(j%2===0)rod(wheel(j*tau/14),[x,y+36.83,z+3.35*a],.24,iron)
    }
    box(x,y+36.83,z+3.35*a,1.53,1.53,1.63,iron)
   }
   // The sheaves sit above the headframe. Twin stays, a hoist drum
   // and the braced gallery join it to the brick winding house.
   for(const i of [14,26,32]){
    block(x,y+i,z,10.8,.61,10.8,slate);
    detail(()=>{
     for(const side of signs){
      guardRail([x-5.24,y+i+.36,z+5.24*side],[x+5.24,y+i+.36,z+5.24*side]);
      guardRail([x+5.24*side,y+i+.36,z-5.24],[x+5.24*side,y+i+.36,z+5.24])
     }
    })
   }
   for(const side of signs){
    tie([x,y+41.58,z+side*3.35],[13,y+10.42,z+side*3.35],.114,iron);
    tie([x,y+36.83,z+side*3.35],[x,y+31.86,z+side*3.35],.52,iron);
    for(let j=0;j<5;j++){
     let u=j/5,t=(j+1)/5;
     const P=(f,k)=>[x+20*f,y+33*(1-f),z+k*(4.5+3.5*f)];
     tie(P(u,side),P(t,-side),.25,slate);
     tie(P(u,side),P(u,-side),.27,rust)
    }
   }
   tie([x,y+36.83,z-4.72],[x,y+36.83,z+4.72],.72,coal);
   for(let j=0;j<4;j++){
    const u=x+2.55*(j%2?1:-1),h=y+4.6+j*6.64;
    tie([u,h,z],[2*x-u,h+6.64,z],.71,iron)
   }
   block(x,y+42,z,11.4,.85,11.8,iron);
   box(x,y+42.68,z,9.2,.58,10,slate)
  }
  function spoil(){
   const rim=[[-43,-7],[-41,-16],[-36,-22],[-34,-28],[-21,-36],[-11,-38],[-3,-36],[8,-35],[17,-27],[23,-25],[30,-17],[29,-12],[39,-4],[43,6],[39,13],[37,20],[26,29],[17,31],[10,37],[-2,39],[-11,33],[-20,32],[-28,23],[-36,20],[-37,9],[-42,2]];
   const h=land(-10,-7)+31.35;
   const layers=[1,.87,.7,.52,.33,.2].map((t,j)=>rim.map(([x,z],i)=>{
    const u=t*(1+.1*(1-t)*sin(i*3.1+t*10));
    const a=-10+u*(x+10),b=-7+u*(z+7),y=land(a,b);
    return [a,j===0?y-1:j===5?h:y+(h-y)*(1-t)*1.21+2*(rnd()-.5),b]
   }));
   const shades=['#61594f','#6c6154','#786a59','#534e45','#5d564b','#766f61'];
   for(let j=0;j<layers.length;j++)for(let i=0;i<rim.length;i++){
    const k=(i+1)%rim.length,A=layers[j][i],B=layers[j][k];
    const c=shades[(i*j+i)%shades.length];
    if(j===5){tri(A,B,[-10,h,-7],soot);continue}
    const D=layers[j+1][i],E=layers[j+1][k];
    tri(A,B,D,c);tri(D,B,E,shades[(j+i)%6]);
    if(j%2===0&&i%3===0){
     const x=A[0]*.37+D[0]*.63,z=A[2]*.37+D[2]*.63;
     tri(A,D,[x+1,A[1]*.37+D[1]*.63+1.4,z+1],iron)
    }
   }
   for(let j=0;j<5;j++){
    const y=land(-10,-7);
    for(let k=0;k<2;k++)hit(-10+j*1.32,(y+h-j*6)*.5,-7+j*.8,11+j*9,h-y-j*6,10+j*9,k*PI*.25)
   }
  }
  // Original Vitok models are inserted into the same local parcels. Standalone
  // previews that do not bundle the detailed layer retain their low-poly proxies.
  const industry=globalThis.VitokIndustry;
  if(industry)industry(s.type,{mesh:m,box,rod,quad,tri,hit,land,site:s,paneAt});
  switch(s.type){
   case 'tower':waterTower();break;
   case 'plant':
    if(industry)break;
    cooling(-25,-22,false);cooling(4,-22,true);shed(31,-26,20,16,8.5,brick);
    shed(-15,27,51,17,10.65,brick,rust);shed(27.5,27,24,17,11.35,concrete);
    [-36,-21,-6,9,24].forEach((x,i)=>stack(x,12,[34,43,33,28,40][i]));
    for(const x of [25,31,37])block(x,land(x,-12)+2,-12,4,4.6,5,iron);
    break;
   case 'works':
    if(!industry){shed(-28,-22,44,21,10.3,brick);shed(24,-22,46,21,8.9,concrete,rust)}
    office(37,23);gantry(-33);gantry(-4);
    for(const z of [12,31]){
     for(let i=0;i<17;i++){
      const x=-39+i*3;
      const left=land(x-1.5,z),right=land(x+1.5,z),base=Math.min(left,right)-.16;
      box(x,(left+right)*.25+base*.5+.11,z,3.01,(left+right)*.5-base+.22,.59,slate);
      rod([x-1.5,left+.26,z],[x+1.5,right+.26,z],.17,iron);
      detail(()=>{for(const t of signs)box(x,land(x,z)+.234,z+t*.15,.23,.079,.12,rust)})
     }
    }
    for(const x of [-23,-14,5])for(const z of [15.7,27.3])container(x,z,7.6,2.65,2.65,z<20?rust:x<0?slate:iron);
    break;
   case 'elevator':
    if(industry){shed(-23,16,25,12,8.2,brick,slate,true);shed(18,16,24,12,7,concrete,rust)}
    else grain();
    transferBridge(19,-12,14,true);
    container(21,1.54,6.35,2.26,2.4,slate);
    break;
   case 'hangars':
    if(!industry){
    for(const x of [-32,0,32])shed(x,-21,25,18,7.9,x?concrete:teal,slate,true);
    shed(-27,21,35,16,7.5,brick,slate,true);
    }
    for(const x of [-7,0,7])container(x,-22,3.18,12.35,2.91,x===0?teal:rust);
    office(34,22);break;
   case 'construction':
    skeleton(-8,-19,5);skeleton(-8,23.5,2);crane();
    freightRoof(10,8.5,3.78,true);
    for(let i=0;i<6;i++)block(10,land(10,0)+.16+i*.4,0,7.8,.33,3.1,i%2?dust:concrete);
    for(let i=0;i<3;i++)for(let j=0;j<3;j++){
     const x=23+5*i,z=15+6*j,h=1.3+(i+j)%3*.8;
     const y=land(x,z);block(x,y+h*.5,z,4,h,5.4,(i+j)%2?slate:concrete);
     detail(()=>{
      for(let t=.41;t<h;t+=.42)for(const side of signs){
       panel(x,y+t,z+2.72*side,4,.075,soot);panel(x+2.03*side,y+t,z,5.4,.075,soot,true)
      }
      for(const side of signs)box(x+side*1.5,y+h+.08,z,.15,.13,5.02,'#7c5c44')
     })
    }
    break;
   case 'cargo':cargo();break;
   case 'station':if(!industry)station();break;
   case 'mine':mine();break;
   case 'spoil':spoil();break;
   case 'radio':
    if(industry){
      shed(-10,-13,17,7,5.6,dust,slate);shed(12,-10,11,10,5.9,brick,iron);
      foot(-13,0,7,8,2.1,iron);
    }else radio();
    radioFeeder();
    break;
  }
  // Small, intentionally different storage yards. Distances are local to the parcel.
  // Leave the freight lane, all archways and both sides of the gantry rails clear.
  function yardDetails(){
   const lots={
    station:[['bench',-23,5],['bench',22,4],['lamp',27,5],['lamp',-29,3]],
    works:[['skip',-7,-7],['skip',-27,-7],['pipe',-43,33],['pipe',-22,34],['pallet',5,35],['reel',13,17],['drum',-42,-8],['drum',34,-8],['rail',-20,-8],['fence',36,34],['lamp',-32,-8],['lamp',22,14],['lamp',42.5,11]],
    plant:[['skip',17,12],['pipe',-19,-37],['pipe',-3,38],['drum',36,12],['rail',-20,7],['reel',-10,-9],['pallet',11,25],['fence',32,-37],['lamp',-42,-12],['lamp',-26,7],['lamp',31,11]],
    hangars:[['skip',13,-31],['pipe',-25,-32],['reel',-2,29],['reel',-6,30],['drum',-18,-9],['pallet',-30,31],['pallet',41,-8],['rail',-33,9],['fence',9,32],['lamp',-16,-11],['lamp',44,10],['lamp',-16,30]],
    cargo:[['skip',-54,15],['pipe',-44,5],['pallet',-26,15],['pallet',-20,23],['drum',31,22],['reel',27,18],['rail',43,15],['lamp',-43,14],['lamp',24,15]],
    construction:[['skip',-11,-9],['pipe',-28,10],['drum',-20,-9],['pallet',7,9],['pallet',26,-24],['reel',28,-27],['fence',28,11],['lamp',-36,10],['lamp',20,-9]],
    mine:[['skip',15,9],['pipe',-22,29],['drum',-33,-10],['pallet',-4,9],['reel',5,-24],['reel',6,-20],['fence',-21,10],['lamp',39,10],['lamp',-36,-12]],
    elevator:[['skip',20,-9],['drum',-24,8],['pallet',-4,24],['rail',-13,8],['lamp',-32,12],['lamp',32,-9]],
    radio:[['reel',-7,-3],['rail',-12,6],['drum',13,-3],['lamp',-18,3]]
   }[s.type];
   if(!lots)return;
   const lane=s.lane||0,tracks=p.spurs.flatMap(line=>runs(line)),timber='#927451';
   let state=(s.x*7289+s.y*38917)|0;
   const rand=()=>((state=state*16807%2147483647)/2147483647);
   const clear=(x,z,r)=>{
    if(Math.abs(z-lane)<r+4.25||Math.abs(x)>s.w/2-r-2||Math.abs(z)>s.h/2-r-2)return false;
    const a=xz(x,z);
    return !roadNear(a,r+1.12)&&(!G.VitokStarts||VitokStarts.clear(p,...a,r+.85))&&Geo.distanceTo(a,tracks)>r+2.55&&
     !p.groups.some(g=>g.targets.some(t=>dist(a,t)<r+3.1))&&roof(...a)-floor(...a)<.29
   };
   // Keep opaque silhouettes in the ordinary pass. Individual boards,
   // cable winding, bands and rust are only visible close to the camera.
   function drum(x,z){
    for(const [i,j] of [[-.35,-.32],[.35,-.32],[.35,.32]]){
     const u=x+i,v=z+j,y=land(u,v),paint=j>0?teal:i<0?'#87442f':'#796145';
     ring(u,y+.44,v,.316,.94,paint,8);
     hit(u,y+.44,v,.57,.94,.57);
     detail(()=>{
      for(const h of [.26,.64,.90])ring(u,y+h,v,.329,.037,iron,8);
      ring(u+.17,y+.925,v,.045,.02,coal,5);
      panel(u,y+.45,v+.319,.19,.19,'#b09a72')
     })
    }
   }
   function pallet(x,z){
    for(const [i,j,n] of [[-.89,-.61,3],[.89,-.61,2],[-.89,.61,1]]){
     const u=x+i,v=z+j,y=land(u,v),h=n*.49;
     box(u,y+.07,v,1.66,.25,1.1,'#614a36');
     block(u,y+.14+h*.5,v,1.61,h,1.05,j>0?slate:'#a39375');
     detail(()=>{
      for(const side of signs){
       for(let k=1;k<n;k++)panel(u,y+.14+k*.49,v+.54*side,1.61,.045,iron);
       for(const t of signs){
        panel(u+t*.53,y+.14+h*.5,v+.55*side,.052,h,coal);
        if(side===1)box(u+t*.53,y+.16+h,v,.052,.025,1.1,coal)
       }
       for(let k=-2;k<=2;k++)panel(u+.331*k,y+.07,v+.565*side,.297,.13,timber)
      }
     })
    }
   }
   // Octagonal cross sections, flanged cable drums, hollow steel pipe ends.
   function spool(x,y,z,len,r,col,axisZ,bore){
    function pt(i,k,L,t=1){
     let a=tau*i/10,h=y+r*t*cos(a),v=r*t*sin(a);
     return axisZ?[x+v,h,z+k*L*.5]:[x+k*L*.5,h,z+v]
    }
    for(let i=0;i<10;i++){
     quad(pt(i,1,len),pt(i,-1,len),pt(i+1,-1,len),pt(i+1,1,len),col);
     for(const k of signs){
      tri(pt(i,k,len),pt(i+1,k,len),pt(i,k,len,0),bore?coal:col);
      if(bore)detail(()=>quad(pt(i,k,len+.012),pt(i+1,k,len+.012),pt(i+1,k,len+.012,.82),pt(i,k,len+.012,.82),col))
     }
    }
   }
   function reel(x,z){
    const y=land(x,z)+1.01;
    spool(x,y,z,1.54,.72,coal,true,false);
    for(const k of signs){
     spool(x,y,z+k*.78,.12,.95,timber,true,false);
     detail(()=>{
      const v=z+k*.85;
      for(let j=-2;j<=2;j++)panel(x+j*.33,y,v,.027,2*Math.sqrt(.86-j*j*.109),'#584632');
      spool(x,y,z+k*.90,.12,.21,slate,true,true)
     })
    }
    hit(x,y,z,1.72,1.83,1.68)
   }
   function stock(x,z){
    const y=Math.max(...signs.flatMap(k=>signs.map(j=>land(x+k*2.35,z+j*.82))));
    for(const t of signs){
     let u=x+t*2.35,base=Math.min(land(u,z-.91),land(u,z+.91))-.15;
     box(u,(base+y+.17)/2,z,.24,y+.17-base,2.1,'#66533f')
    }
    for(const [i,j] of [[0,-.55],[0,0],[0,.55],[1,-.275],[1,.275]]){
     spool(x,y+.44+.475*i,z+j,6.1+rand()*.15,.27,j===0?slate:'#784736',false,true)
    }
    hit(x,y+.49,z,6.12,1.32,1.62)
   }
   function skip(x,z){
    // Worn open refuse skip. The tarp lip, side braces and bent boards
    // are culled with the other small detail instead of adding draw calls.
    const y=land(x,z),paint=rand()<.5?'#596354':'#784436';
    hit(x,y+.66,z,3.55,1.42,1.8);
    box(x,y+.12,z,3.14,.28,1.54,soot);
    for(const k of signs){
     const u=k*1.83;
     quad([u+x,y+1.39,z-.93],[u+x,y+1.39,z+.93],[x+u*.82,y+.13,z+.75],[x+u*.82,y+.13,z-.75],paint);
     quad([x-1.83,y+1.39,z+.93*k],[x+1.83,y+1.39,z+.93*k],[x+1.5,y+.13,z+.75*k],[x-1.5,y+.13,z+.75*k],paint);
     box(x,y+1.4,z+.93*k,3.78,.11,.13,iron);
     box(x+u,y+1.4,z,.12,.11,1.93,iron);
     detail(()=>{for(let j=-2;j<=2;j++)tie([x+j*.58,y+.14,z+.77*k],[x+j*.66,y+1.39,z+.97*k],.096,iron)})
    }
    detail(()=>{
     for(let i=0;i<8;i++){
      const v=z+(rand()-.5)*1.12,h=y+.89+rand()*.28;
      tri([x-1.56,y+.21,v],[x+1.5,h+.13,v+.14],[x+.48,h-.21,v-.23],i%2?soot:slate);
      tie([x-1.45,h-.32,v-.19],[x+.72+rand(),h+.34,v+.19],.22,i%2?timber:rust)
     }
    })
   }
   function bench(x,z){
    const y=land(x,z);
    for(const t of signs)box(x+t*.89,y+.19,z,.13,.69,.65,iron);
    for(let i=-1;i<=1;i++)box(x,y+.52,z+i*.21,2.44,.084,.187,timber);
    for(let j=0;j<3;j++)box(x,y+.7+j*.19,z-.31,2.44,.161,.064,timber);
    hit(x,y+.51,z,2.45,1.12,.68)
   }
   function rail(x,z,fence){
    const h=fence?1.83:.89;
    for(let i=-2;i<=2;i++){
     const a=x+1.91*i,base=land(a,z);
     block(a,base+h*.5-.09,z,.11,h+.29,.11,iron);
     if(i===2)break;
     const b=a+1.91,top=land(b,z),p=(u,y,v)=>[a+u*1.91,base+(top-base)*u+y,z+v];
     for(const j of [.21,h-.04])tie(p(0,j,0),p(1,j,0),.088,fence?soot:ochre);
     if(fence){
      quad(p(0,.15,0),p(1,.15,0),p(1,h,0),p(0,h,0),i===-2?'#675049':'#586763');
      detail(()=>{for(let j=0;j<7;j++)for(const k of signs)quad(p(j/7,.15,k*.014),p(j/7+.032,.15,k*.044),p(j/7+.032,h,k*.044),p(j/7,h,k*.014),'#737268')})
     }else detail(()=>{for(const t of [.33,.67])tie(p(t,.22,0),p(t,h,0),.06,iron)});
     hit((a+b)*.5,(base+top+h)*.5,z,1.91,h,.08)
    }
   }
   function lamp(x,z){
    const y=land(x,z),d=z<lane?1:-1;
    block(x,y+3.54,z,.18,7.77,.18,'#706d61');
    box(x,y+.39,z,.36,1.21,.36,'#868272');
    rod([x,y+7.26,z],[x,y+7.58,z+d*1.47],.135,iron);
    box(x,y+7.55,z+d*1.61,.38,.21,.76,slate);
    detail(()=>{
     panel(x,y+1.43,z+d*.107,.17,.22,cream);
     box(x,y+7.431,z+d*1.61,.33,.06,.69,'#b4b29e');
     tie([x,y+6.46,z],[x,y+7.5,z+d],.054,rust)
    })
   }
   function weeds(x,z,r,h,leaf){
    const base=land(x,z),u=rand()*PI;
    const tint=leaf?['#737046','#576139','#5b5636','#70653c']:['#837649','#84734b','#7b7440','#8c865a'];
    const color=tint[(rand()*4)|0],old=m.material;
    detail(()=>{
     for(let k=0;k<2;k++){
      const a=u+PI*.5*k,dx=r*cos(a),dz=r*sin(a);
      m.material=leaf?(k?60:90):30;
      const at=(s,v)=>[x+dx*s+v*.11,base-.12+h*v,z+dz*s+v*.08];
      quad(at(-1,0),at(1,0),at(.91,1),at(-.96,1),color)
     }
    });
    m.material=old
   }
   // Six-metre precast slab courses over the off-road loading aprons.
   // Their anchors sample the terrain so the apron follows a hillside.
   const pads={
    works:[[-48,-6,16,2],[-46,9,10,8],[21,12,4,2]],
    plant:[[-39,6,13,4],[22,-15,3,3]],
    elevator:[[-33,6,10,2],[-30,-12,10,2]],
    hangars:[[-45,-12,15,2],[-45,6,10,3],[-6,15,4,5],[21,12,4,2]],
    mine:[[-36,-12,12,2],[-36,6,9,2]],
    cargo:[[-60,13,7,2],[25,13,5,2]],
    construction:[[20,10,3,6]],
    radio:[[-18,2,4,2]],
    station:[[-30,4,10,2]]
   }[s.type];
   let stone=731*(Math.round(s.x)+1);
   const roll=()=>((stone=stone*16807%2147483647)/2147483647);
   const shades=['#817e75','#89847a','#77756d','#7d796e','#736f68','#838177'];
   const previous=m.material;
   m.material=233;
   for(const [x,z,n,d] of pads)for(let j=0;j<d;j++)for(let i=0;i<n;i++){
    const u=x+i*6,v=z+j*3;
    if(roll()<.066&&(i===0||i===n-1||j===0||j===d-1))continue;
    const corner=(a,b,h=.101)=>[u+a,land(u+a,v+b)+h,v+b];
    quad(corner(.035,.032),corner(5.96,.032),corner(5.96,2.96),corner(.035,2.96),shades[Math.floor(roll()*6)]);
    if(roll()>.39)continue;
    detail(()=>{
     const t=.42+roll()*3;
     tri(corner(t,.09,.116),corner(t+.087,.09,.116),corner(t+.61,1.58,.116),'#463f36');
     tri(corner(t+.55,1.49,.117),corner(t+.62,1.59,.117),corner(t+.17,2.44,.117),'#4a473e');
     if(j===0)quad(corner(1,.16,.12),corner(4,.16,.12),corner(4,.27,.12),corner(1,.27,.12),'#b6a36e')
    })
   }
   m.material=previous;
   for(const [kind,x,z] of lots){
    const [w,d]=({skip:[3.8,2],bench:[2.6,.76],pipe:[6.5,2.1],drum:[1.37,1.41],lamp:[.41,.4],reel:[2,1.9],pallet:[3.54,2.48],rail:[7.8,.33],fence:[7.8,.34]})[kind];
    if(![-.5,0,.5].every(i=>[-.5,0,.5].every(j=>clear(x+w*i,z+d*j,.18))))continue;
    ({skip,bench,pipe:stock,drum,reel,lamp,pallet,fence:()=>rail(x,z,true),rail:()=>rail(x,z,false)})[kind](x,z);
    for(let i=0;i<6;i++)weeds(x+(rand()-.5)*w,z+.57*d+.2*rand(),.41+rand()*.38,.48+rand()*.46,i===2)
   }
   if(s.type==='station')return;
   // Small unmanaged stands along the inside of the compound walls.
   for(const k of signs)for(let i=0;i<8;i++){
    const x=(s.w-14)*(rand()-.5),z=k*(s.h/2-3.5-rand());
    if(!clear(x,z,1.2)||s.type==='cargo'&&z<0)continue;
    const r=1.2+rand()*.7;
    weeds(x,z,r,1.37+rand()*1.23,true);
    if(i%3===0){
     const h=3.7+rand()*1.54,y=land(x,z);
     tie([x,y-.25,z],[x+.11,y+h*.81,z],.14,'#5d4e3e');
     hit(x,y+h*.33,z,.14,h*.77,.14);
     weeds(x,z,r*.84,h,true)
    }
    for(let j=0;j<7;j++){
     const u=x+(rand()-.5)*r*3,v=z+(rand()-.5)*r;
     weeds(u,v,.31+rand()*.57,.34+rand()*.54,false)
    }
   }
  }
  yardDetails()
 }
}
 function services(){
  // Leave the central roadway and yard portals open, including all secondary streets.
  const reserved=p.yards.concat(p.high.flatMap(h=>h.targets||[]));
  const free=(q,r=.4)=>!roadNear(q,r)&&!reserved.some(t=>dist(q,t)<r+1.5);
  const gates=p.industrialGates||[];
  // ПО-2. Use the actual two-tile Precast atlas and Vitok's local panel
  // heights for UVs. The relief never needs per-diamond geometry.
  const shades=['#f1f3eb','#eae9e2','#f7f6f1','#e0e1dc','#dfd8c9'];
  const clearStart=(q,r)=>!G.VitokStarts||G.VitokStarts.clear(p,...q,r);
  const tracks=[p.rail,...p.spurs.flatMap(t=>runs(t))];
  // Dress the inner ends of the remaining PO-2 panels. The last 3.65 m
  // on either side of the centre line are clear, including the rebar.
  function brokenEnd(q,ang,dir,room,h,base){
   const len=min(room,1.63);
   if(len<.38)return;
   const at=(u,v=0)=>shift(q,ang,u*dir,v),P=(u,y,v)=>point(at(u,v),base+y);
   const bone='#a7a08e',cut='#777267',steel='#5c4639',w=.105;
   const outline=[[0,h],[.18*len,h-.06],[.32*len,1.66],[.6*len,1.38],[.53*len,.92],[len,.43],[len*.88,.06]];
   for(let j=1;j<outline.length;j++){
    const [a,y]=outline[j-1],[b,z]=outline[j];
    for(const k of leftRight)tri(P(0,0,k*w),P(a,y,k*w),P(b,z,k*w),k===dir?'#929184':'#888578');
    quad(P(a,y,-w),P(a,y,w),P(b,z,w),P(b,z,-w),j%2?bone:cut)
   }
   for(const [b,y] of [[.83,.5],[.38,1.24],[.12,1.98]]){
    const t=at(b*.5*len);
    collider(t[0],base+y*.5,t[1],b*len,y,.2,ang)
   }
   const old=m.near;m.near=true;
   beam(P(.13*len,1.89,0),P(len*.84,1.78,.09),.041,steel);
   beam(P(len*.84,1.78,.09),P(.96*len,1.42,.19),.04,steel);
   beam(P(.33*len,1.14,0),P(len,1.12,-.17),.043,steel);
   for(const k of leftRight)for(let i=0;i<4;i++){
    const a=at((.2+.67*cos(i*4.4))*len,k*(.5+.26*i)),r=.33-.058*i;
    if(!free(a,r+.15)||!clearStart(a,r+.15)||Geo.distanceTo(a,tracks)<2.9)continue;
    const g=floor(...a),tip=point(a,g+.48*r);
    const rubble=[[r,-r],[-r,-.56*r],[-r*.67,r],[.74*r,.28*r]].map(([x,z])=>point(shift(a,ang+i,x,z),g-.02));
    for(let n=0;n<4;n++)tri(rubble[n],rubble[(n+1)%4],tip,n%2?cut:bone)
   }
   m.near=old
  }
  for(const s of p.sites){
   if(!gates.some(g=>g.site===s.type))continue;
   for(const side of leftRight)for(const ends of [true,false]){
    const len=(ends?s.h:s.w)-2.2,n=Math.round(len/4.15),w=len/n,r=w*.5-.018,ang=s.angle+(ends?HALF:0);
    const gaps=(s.breaches||[]).filter(([u,v])=>abs((ends?u:v)-side*(ends?s.w:s.h)*.5)<.2)
     .map(([u,v])=>ends?v:u);
    const standing=[];
    let joined=false;
    for(let i=0;i<n;i++){
     const v=-len/2+w*(i+.5);
     const a=ends?side*(s.w/2-1.1):v,b=ends?v:side*(s.h/2-1.1);
     const q=shift([s.x,s.y],s.angle,a,b),key=abs(Math.round(31*q[0]+q[1]*173));
     const span=u=>shift(q,ang,u,0);
     // Two low service entries through the heat plant and hangar fences.
     if(ends&&((s.type==='plant'&&side===1&&abs(q[1]-543.2)<r+1.6)||
       (s.type==='hangars'&&side===-1&&abs(q[1]-573.28)<r+1.6))) {joined=false;continue}
     if(ends&&abs(v-(s.lane||0))<6.45+r||key%53<2||gaps.some(g=>abs(g-v)<4.4+r)||
       [-r,0,r].some(t=>{const f=span(t);return !free(f,.8)||!clearStart(f,.48)||Geo.distanceTo(f,tracks)<2.7})){
       joined=false;continue
     }
     const h=2.49+.04*cos(key),d=.109,base=min(floor(...span(-r)),floor(...span(r)),floor(...q))-.082;
     const P=(u,y,v)=>{const a=point(shift(q,ang,u,v),base+y);a[3]=y;return a};
     const old=m.material;
     for(const j of leftRight){
      m.material=(key%5<2)?158:136;
      quad(P(-r,0,j*d),P(r,0,j*d),P(r,h,j*d),P(-r,h,j*d),shades[key%5]);
      m.material=old;
      quad(P(j*r,0,-d),P(j*r,0,d),P(j*r,h,d),P(j*r,h,-d),'#88877e')
     }
     quad(P(-r,h,-d),P(r,h,-d),P(r,h,d),P(-r,h,d),'#9d9a8f');
     collider(...P(0,h/2,0).slice(0,3),w,h,.25,ang);
     const prev=m.near;m.near=true;
     for(const sign of joined?[1]:leftRight){
      const shoe=(r,y,b)=>[[-r,-b],[r,-b],[r,b],[-r,b]].map(([u,v])=>P(sign*w*.5+u,y,v));
      const lower=shoe(.32,-.15,.49),upper=shoe(.235,.34,.215);
      for(let j=0;j<4;j++)quad(lower[j],lower[(j+1)%4],upper[(j+1)%4],upper[j],'#8e8a7b');
      quad(...upper,'#757269')
     }
     if(gaps.length)standing.push({v,span,h,base});
     m.near=prev;joined=true
    }
    for(const g of gaps)for(const d of leftRight){
     const end=standing.filter(f=>(f.v-g)*d>0).sort((a,b)=>d*(a.v-b.v))[0];
     if(!end)continue;
     const room=abs(end.v-g)-r-3.65;
     if(room<9.5)brokenEnd(end.span(-d*r),ang,-d,room,end.h,end.base)
    }
   }
  }
  // The utility network owns the portals made from pipework. The other
  // gates have a narrow metal canopy, enamel fascia and glazed watch hut.
  for(const g of gates){
   if(g.kind!=='gate')continue;
   const {P,S,B}=local(g.q,g.angle);
   const teal='#36777a',chalk='#c3c0ac',blue='#48535a',ink='#303435';
   const colors={mine:'#745848',cargo:'#7c5645',construction:'#87714b',plant:'#656b60'};
   const paint=colors[g.site]||teal;
   const panel=(x,z,y,w,h,c)=>quad(P(x,y,z),P(x,y,z+w),P(x,y+h,z+w),P(x,y+h,z),c);
   for(const k of leftRight){
    const z=k*6.2;
    S(0,2.52,z,.51,6.43,.57,blue);
    B(0,.27,z,.76,1.14,.86,slab);
    B(0,5.63,z,.75,.49,.85,metal)
   }
   S(0,5.99,0,1.45,.49,14.91,'#57595a');
   B(0,6.28,0,1.6,.13,15.23,metal);
   B(0,6.65,0,.24,.68,11.86,paint);
   const prev=m.near;m.near=true;
   for(const sign of leftRight){
    const x=sign*.14;
    panel(x,-5.7,6.8,11.4,.046,chalk);
    panel(x,-5.7,6.38,11.4,.046,chalk);
    // Faded segmented chevrons, no real-world name or insignia.
    for(let j=0;j<4;j++){
      const z=4.96-.47*j;
      quad(P(x,6.47,z),P(x,6.47,z+.23),P(x,6.74,z+.47),P(x,6.74,z+.24),chalk)
    }
    for(const z of [-5,0,5])B(sign*.21,5.72,z,.27,.12,1.08,chalk)
   }
   m.near=prev;
   const x=-g.sign*1.94,z=-8.69;
   if(free(shift(g.q,g.angle,x,z),1.69)&&clearStart(shift(g.q,g.angle,x,z),2)){
    const {S:hut,B:fit}=local(shift(g.q,g.angle,x,z),g.angle);
    hut(0,1,0,3.26,3.29,2.58,teal);
    fit(0,.09,0,3.46,.31,2.8,slab);
    fit(0,2.7,0,3.69,.2,3.05,blue);
    fit(0,2.83,0,3.53,.08,2.96,metal);
    for(const k of leftRight){
     fit(1.63*k,1.57,0,.08,1.38,1.51,chalk);
     fit(1.68*k,1.58,0,.08,1.17,1.33,glass);
     fit(1.73*k,1.59,0,.04,1.15,.06,slab)
    }
    fit(.43,1.68,1.31,1.71,1.2,.09,chalk);
    fit(.43,1.68,1.37,1.54,1.04,.06,glass);
    fit(.43,1.68,1.41,.06,1.04,.04,chalk);
    fit(-.96,1.25,1.32,.82,2.04,.11,blue);
    fit(-.96,1.75,1.4,.59,.65,.062,ink);
    fit(0,2.52,1.71,3.36,.1,1.09,metal);
    for(const i of leftRight)fit(1.53*i,1.29,2.16,.093,2.48,.093,blue);
   }
  }
  // Concrete shelters, striped precast blocks, individual burlap sacks, scrap and
  // a weathered enamel sign. The same geometry as Vitok/Original/outskirts.js
  // is aligned to the outside of each entry. Secondary roads remain unguarded.
  for(const q of p.gates.slice(0,6)){
   const edge=p.raw.find(e=>e.i===0&&dist(q,project(q,e.a,e.b))<2)||roadNear(q,1);
   if(!edge)continue;
   const index=p.gates.indexOf(q),a=bearing(edge.a,edge.b);
   const outward=a+(dist(edge.a,[450,450])>dist(edge.b,[450,450])?PI:0);
   // Gate E sits beside a shallow Y junction. Keep its roadside stack clear of the second inlet.
   const anchor=index===5?shift(q,outward,9,0):index===0?shift(q,outward,1.8,0):q;
   const yaw=HALF-outward,entry={x:anchor[0],z:anchor[1],road:[1,6,5,1,6,5][index],yaw};
   const point=(x,z,t)=>(u,y,v)=>{
    const X=x+cos(t)*u+sin(t)*v,Z=z+cos(t)*v-sin(t)*u;
    return [X,floor(X,Z)+y,Z]
   };
   const prism=(x,y,z,rx,ry,rz,col,n=6,a=0)=>{
    const top=[x+.14*rx,y+ry,z-.08*rz],base=[x-.09*rx,y-ry,z],ring=i=>{
     const t=a+2*PI*i/n;
     return [x+rx*cos(t),y+(.14-.29*(i%2))*ry,z+rz*sin(t)]
    };
    for(let i=0;i<n;i++){
     const l=ring(i),r=ring((i+1)%n);tri(top,l,r,col);tri(base,r,l,col)
    }
   };
   const flat=(x,y,z,w,d,c,t)=>{
    const P=point(x,z,t),H=y-floor(x,z);
    m.material=232;quad(P(-w/2,H,-d/2),P(w/2,H,-d/2),P(w/2,H,d/2),P(-w/2,H,d/2),c);m.material=0
   };
   function outpost(a){
    const p=point(a.x,a.z,a.yaw),side=a.road===6?-1:1;
    const masonry=['#b4aea2','#a49c91','#9f998e','#89857f'];
    const sand=['#c5ba9f','#cbc7b5','#8f795c','#afa18a'];
    function block(u,y,v,w,h,d,id,turn=0){
      const c=p(u,y,v);
      box(...c,w,h-.014,d,masonry[id%4],-a.yaw-turn);
      collider(...c,w,h,d,-a.yaw-turn);
      if(w<2.5||h>.9||turn!==0)return;
      for(const s of [-1,1]){
        const z=v+s*(d*.5+.013),edge=y-h*.5;
        quad(p(u-w*.5,edge,z),p(u+w*.5,edge,z),p(u+w*.5,edge+.036,z),p(u-w*.5,edge+.026,z),'#545049');
        const x=u+sin(id*1.52)*.94;
        tri(p(x,edge+.02,z),p(x+.59,edge+.031,z),p(x+.39,edge+.09,z),'#6b6154');
        for(const b of [-1,1]){
          const x=u+b*w*.485;
          tri(p(x,edge,z),p(x-.16*b,edge+h,z),p(x-.04*b,edge+h,z),'#746f68');
          tri(p(x-.07*b,edge+h*.4,z),p(x-.41*b,edge+h*.87,z),p(x-.1*b,edge+h*.48,z),'#625744');
        }
      }
    }
    function sack(u,y,v,id){
      const prev=m.near;m.near=true;
      const c=sand[id%4],a=id*1.7;
      const upper=[],lower=[];
      for(let i=0;i<8;i++){
        const s=PI*i/4,dx=.427*cos(s),dz=.28*sin(s);
        lower.push(p(u+dx,y-.096+dx*.06,v+dz+dx*.16*cos(a)));
        upper.push(p(u+.93*dx,y+.097+.034*sin(3.5*s+a),v+.89*dz+dx*.16*cos(a)));
      }
      const up=p(u-.05,.138+y,v);
      for(let i=0;i<8;i++){
        const j=(i+1)%8;
        quad(lower[i],lower[j],upper[j],upper[i],c);
        tri(up,upper[i],upper[j],c);
      }
      m.near=prev;
    }
    function scrap(u,v,turn){
      const [x,,z]=p(u,0,v),q=point(x,z,a.yaw+turn);
      const steel=['#875137','#553a2a','#664330'];
      for(const [i,[start,end]] of [
        [[-.87,-.08,-.26],[.86,1.67,.24]],[[.71,-.07,-.39],[-.69,1.56,.36]],
        [[.08,.24,-1.08],[-.09,1.24,1.02]]
      ].entries()){
        const from=q(...start),to=q(...end);
        if(start[1]<0)from[1]=floor(from[0],from[2])-.235;
        beam(from,to,.17,steel[i]);
        const n=4;
        for(let j=0;j<n;j++){
         const t=(j+.5)/n;
         collider(...from.map((x,i)=>lerp(x,to[i],t)),.56,.51,.56,0)
        }
        const shift=w=>[w[0],w[1]+.077,w[2]];
        beam(shift(from),shift(to),.066,'#ad7550');
      }
      flat(x,floor(x,z)+.019,z,2.1,1.23,'#4e4236',a.yaw+turn);
    }
    // Faded chevrons, chipped edges and a skewed enamel STOP sign.
    const k=-side*5.83;
    block(k,.46,.12,3,.98,.84,a.road+1);
    for(const s of [-1,1]){
      const v=.12+s*.43;
      for(let j=0;j<7;j++){
        const u=k-1.42+.4*j;
        quad(p(u,.034,v),p(u+.19,.034,v),p(u+.44,.92,v),p(u+.25,.92,v),'#a34f42');
        tri(p(u+.17,.46,v+s*.009),p(u+.39,.51,v+s*.009),p(u+.14,.58,v+s*.009),'#968e80');
      }
    }
    for(let i=0;i<5;i++)sack(k+(i-2)*.55,1.02,.09+cos(i)*.07,i);
    for(let i=0;i<3;i++)sack(k+(i-1)*.52,1.205,.09,i+1);
    collider(...p(k,1.096,.11),2.68,.37,.62,-a.yaw);
    const sx=k+side*.84,sign=(x,y,v)=>p(sx+x+.06*y,1.5+y-.06*x,.81+v);
    beam(p(sx,0,.78),sign(0,-.32,-.03),.07,'#54493f');
    for(const [r,v,c] of [[.545,-.02,'#ded9ca'],[.496,0,'#a93428']]){
      const oct=i=>sign(cos((i+.5)*PI/4)*r,sin((i+.5)*PI/4)*r,v);
      for(let i=1;i<7;i++)tri(oct(0),oct(i),oct(i+1),c);
    }
    m.near=true;
    for(const [j,glyph] of [
        ['111','100','111','001','111'],['111','010','010','010','010'],
        ['111','101','101','101','111'],['111','101','111','100','100']
      ].entries()){
      for(const [i,row] of glyph.entries())for(const item of row.matchAll(/1+/g)){
        const x=(j*4+item.index-7.5)*.045,y=.117-i*.047,b=x+.045*item[0].length;
        quad(sign(x,y,.012),sign(b,y,.012),sign(b,y-.048,.012),sign(x,y-.048,.012),'#fff9ec');
      }
    }
    m.near=false;
    const u=side*6.28;
    // A damaged stack of precast blocks. Leave genuine daylight in gaps.
    for(let i=0;i<2;i++){
      block(u+.03*i,.34+i*.74,1.21,3.45,.75,.73,i+a.road);
      block(u,.34+i*.74,-1.21,3.34,.74,.72,i+1);
      block(u+side*1.33,.34+i*.74,0,.72,.74,1.76,3-i);
    }
    block(u+side*1.28,1.79,-.08,.68,.73,3.1,1);
    block(u-side*1.29,1.79,1.15,.85,.73,.77,2);
    if(a.road!==5){
      block(u-.09,2.49,.07,3.6,.67,3.35,1,.031);
      block(u+side*.42,1.78,-1.23,.85,.73,.79,3);
    }else{
      block(u+side*.22,1.79,-1.27,2.91,.73,.65,2,-.057);
      beam(p(u-1.5,1.43,1.33),p(u+.7,2.35,-1.56),.117,'#40352c');
    }
    for(let i=0;i<6;i++)sack(u+(i%3-1)*.64,.13+.18*(i/3|0),1.81,i);
    for(let i=0;i<2;i++)sack(u+side*(i-.54)*.6,1.5,1.21,i+1);
    for(let i=0;i<9;i++){
      const q=p(u+1.65*sin(i*1.1),.077,2.45+.52*cos(2*i));
      prism(...q,.29,.16,.15,masonry[i%4],4,i);
    }
    scrap(k-side*.29,2.61,-.3);
    scrap(k+side*.06,-2.16,.5);
    scrap(u-side*1.14,-3.15,-.68);
    flat(...p(u,.018,0),4.3,4.9,'#544e42',a.yaw);
    flat(...p(k,.018,.1),3.7,1.34,'#5d584a',a.yaw);
   }
   const old=m.near;m.near=false;outpost(entry);m.near=old
  }
  // Fragment piles and shell holes occupy the shoulders outside the road,
  // rail and launch envelopes. Relative heights follow the deformed soil.
  {
   const old=m.near,oldMat=m.material;
   const lift=([x,h,z])=>[x,floor(x,z)+h,z];
   const rock=(x,y,z,rx,ry,rz,k,n=5,a=0)=>{
    const ring=i=>[x+rx*cos(a+i*2*PI/n),y+(.14-.29*(i%2))*ry,z+rz*sin(a+i*2*PI/n)];
    for(let i=0;i<n;i++){const u=ring(i),v=ring((i+1)%n);tri([x,y+ry,z],u,v,k);tri([x,y-ry,z],v,u,k)}
   };
   const bits={
    quad:(a,b,c,d,k)=>quad(lift(a),lift(b),lift(c),lift(d),k),
    tri:(a,b,c,k)=>tri(lift(a),lift(b),lift(c),k),
    box:(x,y,z,w,h,d,k,u)=>box(x,y+floor(x,z),z,w,h,d,k,-u),
    rock:(x,y,z,...tail)=>rock(x,y+floor(x,z),z,...tail),
    beam:(x,y,z,X,Y,Z,w,k)=>beam(lift([x,y,z]),lift([X,Y,Z]),w,k)
   };
   const walls={solid:(x,y,z,w,h,d,k,u)=>collider(x,y+floor(x,z),z,w,h,d,-u)};
   const tau=2*Math.PI;
   const pick=(rnd,palette)=>palette[Math.floor(rnd()*palette.length)];
   const ash=['#33312f','#49443e','#403c38','#2e2e2b'];
   const masonry=['#857970','#99938b','#9c9488','#77736b','#b0a698','#6c6862'];
   const timber=['#715847','#504237','#826751','#5c4b40'];
   const brick=['#985f4d','#835441','#694738','#a5765d'];
   const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
   const around=(x,y,z,phi,r)=>[x+Math.cos(phi)*r,y,z+Math.sin(phi)*r];
   const ring=(o,r,n,a)=>Array.from({length:n},(_,i)=>around(...o,a+i*tau/n,r));
   function wrap(m,lower,upper,col){
     for(let i=0;i<lower.length;i++){
       const j=(i+1)%lower.length;
       m.quad(lower[i],lower[j],upper[j],upper[i],typeof col==='string'?col:col[i%col.length]);
     }
   }
   // Crossed, tapering ribbons have a useful silhouette from both ground level and above.
   function twig(m,a,b,r,t,color){
     const u=b[0]-a[0],v=b[1]-a[1],w=b[2]-a[2];
     const d=Math.hypot(u,v,w)||1, l=Math.hypot(u,w);
     const c=l?u/l:1,s=l?w/l:0;
     for(const [x,y,z] of [[-s,0,c],[c*v/d,-l/d,s*v/d]]){
       const shift=(p,k)=>[p[0]+x*k,p[1]+y*k,p[2]+z*k];
       if(!t)m.tri(shift(a,r),shift(a,-r),b,color);
       else m.quad(shift(a,r),shift(a,-r),shift(b,-t),shift(b,t),color);
     }
   }
   function crater(m,world,rnd,x,z,r){
     const n=14,phase=rnd()*tau,lip=Math.min(.38,r*.115);
     const scorch=[],outside=[],ridge=[],inside=[],bed=[];
     // The pit is an optical recess built up from the existing ground, with a raised torn lip.
     for(let i=0;i<n;i++){
       const a=phase+tau*(i+rnd()*.47)/n;
       const p=(dist,y)=>around(x,y,z,a,r*dist);
       scorch.push(p(.85+rnd()*.15,.039));
       outside.push(p(.64+rnd()*.18,.046));
       ridge.push(p(.49+rnd()*.13,.05+lip*(rnd()*.74+.26)));
       inside.push(p(.31+rnd()*.1,.046+lip*.125));
       bed.push(p(.18+rnd()*.1,.044));
     }
     wrap(m,scorch,outside,['#595046','#544c44','#504b42']);
     wrap(m,outside,ridge,['#62574a','#706253','#4b4036','#6e6052']);
     wrap(m,ridge,inside,['#392f29','#2e2a26','#423831','#4a4138']);
     wrap(m,inside,bed,['#272623','#312b27']);
     for(let i=0;i<n;i++){
       m.tri(bed[i],bed[(i+1)%n],[x,.043,z],'#262421');
       if(i%2===0){
         const p=lerp(ridge[i],outside[i],.53);p[1]+=.024;
         m.tri(p,ridge[i],ridge[(i+1)%n],pick(rnd,ash));
       }
     }
   }
   function rubble(m,world,rnd,x,z,r){
     const a=rnd()*tau,h=Math.min(1.48,r*(.31+.17*rnd()));
     const foot=ring([x,.049,z],r,9,a),shoulder=ring([x,h*.58,z],r*.54,9,a+.1);
     shoulder.forEach(p=>{p[1]*=.56+rnd()*.75;});
     wrap(m,foot,shoulder,['#645d55','#71685f','#594f47','#5e554d']);
     for(let i=0;i<9;i++)m.tri(shoulder[i],shoulder[(i+1)%9],[x,h*.81,z],pick(rnd,masonry));
     if(h>.25)world.solid(x,h*.36,z,r*.91,h*.72,r*.91,'Обломки',a);
     // Pieces sit at the slope of the pile instead of a common horizontal plane.
     for(let i=0;i<7;i++){
       const phi=a+i*2.4;
       const radius=.12+.62*rnd(),w=r*(.14+.145*rnd());
       const p=around(x,(1-radius)*h*.78+.04,z,phi,r*radius);
       if(i%3===0)m.box(...p,w,w*.57,w*1.43,pick(rnd,brick),phi+.6);
       else m.rock(...p,w,w*.74,w*.92,pick(rnd,masonry),4,phi);
     }
     const slab=around(x,h*.83,z,a,.23*r);
     const edge=around(x,.115,z,a+Math.PI,r*.82);
     m.beam(...edge,...slab,r*.093,pick(rnd,timber));
     for(let i=0;i<2;i++){
       const dir=a+1.5+i*.42;
       const foot=around(x,.16*h,z,dir,.18*r);
       const kink=around(x,h*(1.17+i*.24),z,dir,.45*r);
       const tip=around(x,kink[1]+(rnd()-.44)*.3,z,dir-.74,.72*r);
       twig(m,foot,kink,.027,.023,'#4e3b2e');twig(m,kink,tip,.023,.016,'#574033');
     }
   }
   let roll=91421;
   const rnd=()=>((roll=Math.imul(48271,roll)>>>0)/4294967296);
   const trackLines=[p.rail,...p.spurs.flatMap(runs)],chosen=[];
   const flank=(t,r)=>{
    if(!free(t,r+.7)||Geo.bank(p,t)<r+1.55||Geo.distanceTo(t,trackLines)<5+r||min(t[0],t[1],900-t[0],900-t[1])<8)return false;
    if(G.VitokStarts&&!G.VitokStarts.clear(p,...t,r+1))return false;
    if(chosen.some(v=>dist(t,v)<r+5.25)||p.groups.some(g=>g.targets.some(v=>dist(t,v)<r+4)))return false;
    const h=floor(...t);
    for(let i=0;i<=6;i++){
     const [x,z]=i===6?t:shift(t,PI*i/3,r,0);
     if(abs(floor(x,z)-h)>.24||roof(x,z)>floor(x,z)+.3)return false
    }
    return true
   };
   const spot=(t,r,k)=>{
    if(!flank(t,r))return;
    chosen.push(t);m.near=true;
    if(k)crater(bits,walls,rnd,...t,r);else rubble(bits,walls,rnd,...t,r)
   };
   for(const e of p.raw){
    if(dist(e.a,e.b)<25||rnd()>.27)continue;
    const x=mix(e.a,e.b,.13+.74*rnd()),u=bearing(e.a,e.b),r=.95+1.54*rnd();
    spot(shift(x,u,0,(widths[e.i]*.5+r+1.27+rnd()*3)*(rnd()>.5?-1:1)),r,rnd()<.48)
   }
   for(const t of p.gates.slice(0,6)){
    const e=roadNear(t,.4);
    if(!e)continue;
    for(const s of [-1,1])spot(shift(t,bearing(e.a,e.b),s*7.5,s*7.2),1.41,s<0)
   }
   m.near=old;m.material=oldMat
  }
  // Narrow spans of the distribution lines and seven-wire high-voltage system.
  if(G.VitokGrid){
   const sceneHit=hit;
   // Exact horizontal clearance against the pre-existing oriented walls,
   // fences and tree trunks, including objects thinner than the survey step.
   function utilityRoom([x,z],radius,y){
    for(let i=down((x-radius)/cell);i<=down((x+radius)/cell);i++)
    for(let j=down((z-radius)/cell);j<=down((z+radius)/cell);j++){
     const bin=hash.get(i+j*256);if(!bin)continue;
     for(const c of bin){
      if(c.h<y+.16||c.l>y+3.45)continue;
      const a=x-c.x,b=z-c.z;
      const u=max(0,abs(a*c.co+b*c.si)-c.u),v=max(0,abs(b*c.co-a*c.si)-c.v);
      if(u*u+v*v<radius*radius)return false
     }
    }
    return true
   }
   const gridHit=G.VitokGrid.build(p,m,{floor,collider,roadNear,free,hit,roof,road,widths,utilityRoom,railLevel});
   pipeCover=gridHit.cover;spanHeight=gridHit.spanHeight;
   hit=(x,y,z)=>sceneHit(x,y,z)||gridHit(x,y,z)
  }
 }
 terrain();ford?.surface(m);roads();trusses();railways();
 if(G.VitokBuildings)G.VitokBuildings.build(p,m,{floor,collider,roadNear,hit,shift,roof,windowAt});
 else{homes();panels()}
 forests();
 // Keep this after seeded vegetation placement. Changing an early roof test
 // would reseed trees across the entire town and obstruct the heat main.
 dam();
 factories(p,m,floor,solid,beam,cyl,collider);
 if(typeof services==='function')services();
 const apron=G.StationSquare?.build(p,m,{floor,road});
 if(apron){const baseHit=hit;hit=(x,y,z)=>baseHit(x,y,z)||apron(x,y,z)}
 for(const w of p.blockade||[]){
  const [width,height,length]=w.kind===3?[2.55,2.4,7.85]:w.kind===5?[2.84,2.06,7.42]:[1.82,1.4,5.1];
  collider(w.x,floor(w.x,w.z)+height*.5,w.z,width,height,length,w.yaw)
 }
 m.near=false;
 // Query the swept horizontal footprint of the rotor and tail against
 // both contact indices. No new geometry or per-frame scene traversal.
 function obstacleHeight(x,z,r,ceiling=Infinity){
  let top=spanHeight?spanHeight(x,z,r):-Infinity;
  for(let i=down((x-r)/cell);i<=down((x+r)/cell);i++)
  for(let j=down((z-r)/cell);j<=down((z+r)/cell);j++){
   const group=hash.get(i+j*256);if(!group)continue;
   for(const q of group){
    if(q.h<=top||q.l>ceiling)continue;
    const a=x-q.x,b=z-q.z;
    const u=max(0,abs(a*q.co+b*q.si)-q.u),v=max(0,abs(b*q.co-a*q.si)-q.v);
    if(u*u+v*v<=r*r)top=q.h
   }
  }
  return top
 }
 return {floor,ground:floor,hit,roof,road,roadNear,filmRoadNear,lakeDepth,pipeCover,obstacleHeight,windows};
}
G.DronWorld={build}
})(globalThis);
