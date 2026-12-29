// Television mast on the ridge across the diagonal power line. Local +U
// points to the entrance on the adjacent lane. All elevations are absolute
// until baking, so the four legs stay level above the sloping yard.
(function(G){
'use strict';
const {cos,sin,PI,atan2,hypot}=Math;
function build(m,world,surface){
  const x=-161.8,z=175.6,yaw=-.254125,c=cos(yaw),s=sin(yaw);
  const base=Terrain.level(x,z),name='Телевышка',height=76.8;
  const red='#ab453b',ox='#7e4137',rust='#774932',cream='#ddd9ca',grey='#a5a293';
  const dark='#323738',steel='#5b6464',stain='#52504b',concrete='#a19988';
  const at=(u,h,v)=>[x+u*c+v*s,h,z-u*s+v*c];
  const ground=(u,v)=>Terrain.level(x+u*c+v*s,z-u*s+v*c)-base;
  const p=([u,h,v])=>at(u,h-ground(u,v),v);
  const solid=(a,w,h,d)=>world.solid(...p(a),w,h,d,name,yaw);
  const line=(a,b,r)=>world.line(...p(a),...p(b),r,name);
  const face=(a,b,c,d,col)=>m.quad(p(a),p(b),p(c),p(d),col);
  const tri=(a,b,c,col)=>m.tri(p(a),p(b),p(c),col);
  const box=(u,h,v,w,H,d,col)=>{
    const row=y=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>p([u+i*w/2,y,v+j*d/2]));
    m.prism(row(h-H/2),row(h+H/2),col);
  };
  // Two intersecting steel flanges keep a brace visible end-on for four
  // triangles. Only structural members need individual collision volumes.
  function brace(a,b,w,col,hit=true){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],d=hypot(dx,dz);
    const k=w*.5/hypot(d,dy),u=d?dx/d:1,v=d?dz/d:0;
    function strip(x,y,z,color){
      const offset=([i,j,l],q)=>[i+q*x,j+q*y,l+q*z];
      face(offset(a,-1),offset(a,1),offset(b,1),offset(b,-1),color);
    }
    strip(-v*w*.5,0,u*w*.5,col);
    strip(u*dy*k,-d*k,v*dy*k,col===red?ox:col===cream?grey:col);
    if(hit)line(a,b,w*.49);
  }
  // Flat ring platforms have no observation cabin. The open centre carries
  // the mast and a service ladder.
  const circle=(h,r,i,n=8)=>[r*cos(i*2*PI/n),h,r*sin(i*2*PI/n)];
  function tube(lo,hi,r,R,color,n=8){
    for(let i=0;i<n;i++)
      face(circle(lo,r,i,n),circle(lo,r,i+1,n),circle(hi,R,i+1,n),circle(hi,R,i,n),typeof color==='string'?color:color[i%color.length]);
  }
  const corner=(y,r,i)=>[(i===0||i===3?-1:1)*r,y,i<2?-r:r];
  // Taper and asymmetric paint intervals follow the supplied tower photo.
  // The wide lower bays have two steel ties for each pair of long diagonals.
  const tiers=[[1.66,3.8],[5.41,3.49],[8.93,3.22],[12.33,2.96],[15.48,2.72],
    [18.42,2.52],[21.21,2.32],[23.97,2.14],[27.06,2.01],[30.21,1.87],
    [33.37,1.74],[36.51,1.61],[39.86,1.49],[43.14,1.36],[46.26,1.25],
    [49.24,1.14],[51.96,1.04],[54.51,.94],[57.38,.83],[60.31,.73],
    [62.4,.62],[64.38,.55],[66.4,.48],[68.24,.42],[70.18,.36]];
  const painted=y=>y>=23.97&&y<30.21||y>=36.51&&y<43.14||y>=60.31&&y<62.4;
  for(let j=1;j<tiers.length;j++){
    const [y0,r0]=tiers[j-1],[y,r]=tiers[j],paint=painted(y0)?red:cream;
    for(let i=0;i<4;i++){
      const k=(i+1)%4,a=corner(y0,r0,i),b=corner(y0,r0,k),c=corner(y,r,i),d=corner(y,r,k);
      brace(a,c,.133+.058*r0,paint);
      brace(c,d,.114+.024*r,paint);
      if(j===1)brace(a,b,.18,grey);
      // Cross braces meet opposite legs every second bay at the foot.
      if(j<8&&(j&1)===0)continue;
      const [H,R]=tiers[j<7?j+1:j],w=.109+.021*r0;
      brace(a,corner(H,R,k),w,paint);
      brace(b,corner(H,R,i),w,paint);
    }
  }
  // Slim feeder column. The rails flank the darker bundle and continue
  // through both decks to the equipment shelf at the base of the spire.
  tube(.1,70.22,.246,.15,[dark,steel],4);
  line([0,.14,0],[0,70.21,0],.26);
  for(const u of [-.22,.22])brace([u,.12,.27],[u,70.17,.23],.078,grey,false);
  for(let i=0;i<60;i++){
    const y=.53+i*.39;
    face([-.22,y,.272],[.22,y,.272],[.22,y+.052,.272],[-.22,y+.052,.272],steel);
  }
  function platform(index,r){
    const [h]=tiers[index],[foot,f]=tiers[index-1],upper=h>50;
    const top=h+(h>60?.53:.84);
    tube(h-.21,h,r,r,ox);
    tube(h,h,r,.23,steel);
    tube(h-.21,h-.21,r,.23,stain);
    tube(top-.07,top,r,r,red);
    for(let i=0;i<8;i++){
      const a=circle(h-.14,r,i),b=circle(top,r,i);
      brace(a,b,.074,red,false);
      line(a,circle(h-.14,r,i+1),.115);
      line(b,circle(top,r,i+1),.067);
      line([0,h-.12,0],a,.23);
      if(i%2&&upper)brace(circle(foot,f*1.41,i),a,.091,red);
      if(h>60&&i%2===0){
        const tip=circle(top+.29,r+.12,i);
        brace(a,tip,.097,grey,false);
        const [u,y,v]=tip;
        face([u-.09,y,v],[u+.09,y,v],[u+.09,y+.19,v],[u-.09,y+.19,v],'#ef6040');
        face([u,y,v-.09],[u,y,v+.09],[u,y+.19,v+.09],[u,y+.19,v-.09],'#ef6040');
      }
    }
  }
  platform(7,3.05);
  platform(17,2.05);
  platform(24,1.09);
  // A small cantilever platform and two weathered relay dishes break
  // up the symmetry without obscuring the open truss seen from below.
  const [rack,leg]=tiers[3];
  box(-leg-.43,rack,0,1.22,.13,2.23,grey);
  solid([-leg-.43,rack,0],1.22,.13,2.23);
  for(const v of [-1,1]){
    brace([-leg-.98,rack,v],[-leg-.98,rack+.86,v],.067,grey,false);
    brace([-leg-.98,rack,v],[-leg,rack-1.08,v],.09,steel,false);
    brace([-leg-.98,rack+.86,v],[-leg+.08,rack+.86,v],.067,grey,false);
  }
  brace([-leg-.98,rack+.86,-1],[-leg-.98,rack+.86,1],.067,grey);
  function dish(index,side,r){
    const [h,d]=tiers[index],y=h+r+.14;
    const q=(u,v,l)=>[side*(d+.31+l),y+v,u-d];
    const lip=i=>q(r*cos(i*PI*.25),r*sin(i*PI*.25),.42*r);
    brace(q(0,-r,-.32),q(0,0,0),.108,steel);
    for(let i=0;i<8;i++){
      tri(q(0,0,0),lip(i),lip(i+1),i===3?steel:grey);
      if(i%2===0)brace(lip(i),q(0,0,r),.039,steel,false);
    }
    line(q(0,0,.26*r),q(0,0,.47*r),r*.85);
    brace(q(0,0,.84*r),q(0,0,1.23*r),.117,dark,false);
  }
  dish(10,-1,.52);
  dish(9,1,.39);
  // White lattice below a thin red aerial, with a white break near the tip.
  const spire=[[70.18,.25],[71.67,.18],[74.94,.127],[75.56,.116],[height,.09]];
  for(let i=1;i<spire.length;i++){
    const [h,r]=spire[i-1],[H,R]=spire[i];
    tube(h,H,r,R,i===3?cream:red,6);
    tube(h-.07,h+.07,r+.045,r+.045,steel,6);
    line([0,h,0],[0,H,0],(r+R)*.5);
  }
  for(const s of [-1,1])brace([s*.33,70.18,0],[s*.14,74.53,0],.067,red,false);
  tube(height-.16,height,.14,.12,'#ff5534',6);
  for(let i=0;i<6;i++)tri(circle(height,.12,i,6),circle(height,.12,i+1,6),[0,height+.02,0],'#ec663d');
  // Reserve the distant batch for the silhouette. The yard and steps
  // disappear at the same range as neighbouring sheds.
  const far=m.distant;
  m.distant=false;
  const flat=(u,v,w,d,col,h)=>surface.flat(...at(u,h,v),w,d,col,yaw);
  flat(0,1.28,11.44,14.01,'#766e5b',.025);
  flat(9.63,-2.16,8.42,3.19,'#6c6151',.026);
  for(const s of [-1,1])flat(8.76,-2.16+.86*s,10.36,.27,'#49463e',.027);
  box(0,.01,0,1.02,.37,1.02,concrete);
  for(let j=0;j<4;j++){
    const [u,h,v]=corner(1.66,3.8,j),y=ground(u,v)-.33;
    box(u,(y+h)/2,v,1.51,h-y,1.51,concrete);
    box(u,h-.05,v,1.63,.18,1.63,stain);
    box(u,h+.072,v,.85,.089,.85,rust);
    solid([u,(h+y)/2,v],1.53,h-y,1.53);
    flat(u,v,2.18,2.28,'#4e473f',.026);
  }
  // Utility cabin backed up to the fence. The uphill side steps into
  // the slope; the down-slope side exposes a concrete plinth.
  const cabinGround=ground(0,6.42),roof=cabinGround+3.64;
  box(0,cabinGround,6.42,5.64,1.28,2.79,stain);
  box(0,roof-1.6,6.42,5.54,3.2,2.7,'#ad9e84');
  box(0,roof,6.42,5.88,.21,2.94,dark);
  solid([0,cabinGround+1.54,6.42],5.65,4.13,2.81);
  const panel=(u,h,w,H,col)=>face([u,h,5.04],[u+w,h,5.04],[u+w,h+H,5.04],[u,h+H,5.04],col);
  panel(.98,roof-3.18,1.17,2.43,'#505956');
  panel(-2.16,roof-2.14,2.18,1.2,dark);
  for(let k=0;k<4;k++){
    const u=-2.08+k*.515;
    face([u,roof-2.07,5.02],[u+.44,roof-2.07,5.02],[u+.44,roof-1.04,5.02],[u,roof-1.04,5.02],k===1?'#232325':'#485256');
  }
  for(let j=0;j<6;j++){
    const h=roof-1.76+j*.155;
    face([2.788,h,5.72],[2.788,h,7.13],[2.788,h+.1,7.13],[2.788,h+.1,5.72],stain);
  }
  box(-1.39,roof+.23,6.62,1.36,.37,1.15,grey);
  for(const v of [6.24,6.46,6.68,6.9])box(-1.39,roof+.51,v,1.44,.115,.096,dark);
  // Broken, staggered concrete perimeter. The entrance aligns with the
  // dirt track and sits clear of the tree and the roadside gas main.
  function fence(u,v,U,V,n){
    const d=hypot(U-u,V-v),a=atan2(U-u,V-v)+yaw;
    const point=(i,h)=>at(u+(U-u)*i/n,h,v+(V-v)*i/n);
    for(let i=0;i<n;i++){
      const h=i===1&&u===-5.56&&U===u?.85:1.72;
      const t=point(i+.5,h*.5);
      world.solid(...t,.17,h,d/n,name,a);
      m.quad(point(i,-.16),point(i+1,-.16),point(i+1,h-.099),point(i,h-.099),i%3?concrete:grey);
      m.quad(point(i,h-.099),point(i+1,h-.099),point(i+1,h),point(i,h),stain);
      m.beam(...point(i,-.12),...point(i,1.87),.13,stain);
    }
  }
  fence(-5.56,-5.56,5.56,-5.56,5);
  fence(5.56,-5.56,5.56,-3.91,1);
  fence(5.56,-.44,5.56,8.16,4);
  fence(5.56,8.16,-5.56,8.16,5);
  fence(-5.56,8.16,-5.56,-5.56,6);
  m.distant=far;
  const eye=[x-60,base+37,z+44];
  world.tv={x,z,height,yaw,base,decks:[tiers[7][0],tiers[17][0]],view:{pos:{x:eye[0],y:eye[1]-Terrain.level(eye[0],eye[2]),z:eye[2]},
    yaw:atan2(x-eye[0],z-eye[2]),pitch:atan2(base+height*.48-eye[1],hypot(x-eye[0],z-eye[2]))}};
}
G.TvTower={build};
})(window);
