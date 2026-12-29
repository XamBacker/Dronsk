// Arcade bonus obstacles. Intersections use the decorated panel itself as
// one continuous surface, independently of the visible slat detail level.
(function(G){
'use strict';
const iron='#41423a',dark='#343630',rim='#928975',rust='#715442';
const sides=[-1,1];
const fences=[
  [-1.12,-3.64,1.12,-3.64],[1.12,3.8,-1.12,3.8]
];
for(const s of sides){
  fences.push([s*1.12,-3.64,s*1.76,-3.13],
    [s*1.76,-3.13,s*1.76,-.22],[s*1.76,-.22,s*1.76,2.52],
    [s*1.76,2.52,s*1.24,3.39],[s*1.24,3.39,s*1.12,3.8]);
}
function rail(m,a,b,lo,hi,color){
  m.quad([a[0],lo,a[1]],[a[0],hi,a[1]],[b[0],hi,b[1]],[b[0],lo,b[1]],color);
}
function fence(m,detail,mask){
  for(const [x,z,X,Z] of fences){
    const p=(u,v=0)=>[x+(X-x)*u+v*(Z-z),z+(Z-z)*u-v*(X-x)];
    const a=p(0),b=p(1),lo=.67,hi=1.94;
    if(mask){rail(m,a,b,lo,hi,iron);continue;}
    const wide=Math.hypot(X-x,Z-z)>1.3;
    const N=detail?10:6;
    for(let i=0;i<=N;i++){
      const y=lo+(hi-lo)*i/N,w=!i||i===N?.055:detail?.029:.049;
      rail(m,a,b,y-w*.5,y+w*.5,i%3===0?dark:iron);
      if(detail||i===N){
        const edge=.026/Math.hypot(X-x,Z-z);
        const [u,v]=p(1,edge),[r,s]=p(0,edge);
        m.quad([x,y+w/2,z],[X,y+w/2,Z],[u,y+w/2,v],[r,y+w/2,s],i%4?rim:rust);
      }
    }
    const n=wide?(detail?3:2):1;
    for(let i=0;i<n;i++){
      const [u,v]=p(i/n);
      m.box(u,1.325,v,.052,1.35,.052,i?iron:dark);
    }
  }
  if(mask)return;
  for(const s of sides)for(const z of [-2.64,.18,2.19]){
    m.box(s*1.56,1.28,z,.42,.065,.067,iron);
    if(detail)m.box(s*1.77,1.28,z,.062,.1,.098,rust);
  }
}
// A continuous run around the front corners. Both LODs and the panel
// contact mesh share this outline. These panels stay with the chassis.
const skirt=[[-2.01,-3.04],[-2.01,2.95],[-1.60,3.66],
             [1.60,3.66],[2.01,2.95],[2.01,-3.04]];
function hull(m,detail,mask=false){
  const lo=.43,hi=1.44;
  for(let i=0;i<5;i++){
    const a=skirt[i],b=skirt[i+1];
    if(mask){rail(m,a,b,lo,hi,iron);continue;}
    const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);
    // Use the ordinary local-space grime and paint shader. A narrow
    // return lip catches the light on the upper edge of each slat.
    const at=(u,y,v=0)=>[a[0]+u*dx+dz*v/l,y,a[1]+u*dz-dx*v/l];
    const rows=detail?8:5;
    for(let j=0;j<rows;j++){
      const w=j===0||j===rows-1?.068:detail?.04:.066;
      const y=lo+w*.5+(hi-lo-w)*j/(rows-1);
      const p=at(0,y+w*.5),q=at(1,y+w*.5);
      const col=j===0?rust:(i+j)%3===0?dark:'#545441';
      m.quad(p,q,at(1,y-w*.5),at(0,y-w*.5),col);
      if(detail||j===rows-1)m.quad(p,q,at(1,y+w*.5,.057),at(0,y+w*.5,.057),
        (i+j)%4===1?'#8a6d4c':j===rows-1?rim:'#71705b');
    }
    const spans=i%2?1:i===2?(detail?4:3):(detail?6:4);
    for(let j=0;j<=spans;j++){
      const half=.034/l,k=half+j/spans*(1-half*2);
      const p=at(k-half,lo,-.011),q=at(k-half,hi,-.011);
      m.quad(p,q,at(k+half,hi,-.011),at(k+half,lo,-.011),j%3?iron:dark);
      if(detail)m.quad(p,q,at(k-half,hi,.073),at(k-half,lo,.073),j%2?rust:'#706958');
      if(i%2||j%2===0)continue;
      const reach=i===2?.56:.35;
      m.quad(at(k-half,1.22),at(k+half,1.22),at(k+half,1.22,reach),at(k-half,1.22,reach),rim);
      if(detail){
        m.quad(at(k-half,1.22),at(k-half,1.22,reach),at(k-half,1.13,reach),at(k-half,1.10),dark);
        m.quad(at(k-half,1.23,-.014),at(k+half,1.23,-.014),
          at(k+half,1.12,-.014),at(k-half,1.12,-.014),j===3?rust:rim);
      }
    }
  }
}
function canopy(m,detail,mask,friendly){
  const w=1.52,d=1.57,h=3.12;
  if(mask){
    m.flat(0,h,0,w*2,d*2,iron);
    for(const s of sides){
      rail(m,[s*w,-d],[s*w,d],h-.34,h,iron);
      rail(m,[-w,s*d],[w,s*d],h-.34,h,iron);
    }
    return;
  }
  const colors=['#4f4a39','#867458','#675941','#575b40','#756950','#554d41','#938161'];
  const dye=(i,j)=>colors[Math.floor((1+Math.sin(i*31.94+j*4.867))*.499*colors.length)];
  for(const s of sides){
    for(const r of sides){
      m.beam(s*1.07,1.96,r*.81,s*w,h,r*d,.044,iron);
      if(detail)m.beam(s*w,h-.6,r*d,s*w,h-.03,r*(d-.46),.03,rust);
    }
    m.box(s*w,h,0,.079,.077,2*d+.08,dark);
    m.box(0,h,s*d,w*2,.077,.079,iron);
    m.box(0,h-.34,s*d,w*2,.039,.042,dark);
    m.box(s*w,h-.34,0,.04,.045,d*2,dark);
    m.box(s*w,h-.014,0,.038,.091,2*d,rim);
    for(let i=0;i<=(detail?12:6);i++){
      const q=2*i/(detail?12:6)-1;
      m.box(s*w,h-.17,q*d,.031,.344,.033,iron);
      m.box(q*w,h-.17,s*d,.031,.344,.033,iron);
    }
  }
  // Patchwork cloth, ragged fringe, small holes, white game livery.
  const n=detail?16:8,dx=2*w/n,dz=2*d/n;
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const color=dye(i,j),x=-w+dx*(i+.5),z=-d+dz*(j+.5);
    const y=h+.047;
    if(Math.abs(x)<.57||Math.sin(i*56.1+j*9.7)<.92)m.flat(x,y,z,dx,dz,color);
    if(detail){
      m.tri([x-dx/2,y+.002,z-dz/2],[x,y+.026,z+dz/2],[x+dx/2,y+.012,z],dye(i+2,j+3));
    }
    if(i===0||i===n-1||j===0||j===n-1){
      const b=h-.17-.34*(Math.sin(i*72.3+j*2.7)*.5+.5);
      if(i===0||i===n-1)rail(m,[Math.sign(x)*(w+.042),z-dz/2],[Math.sign(x)*(w+.042),z+dz/2],b,y,color);
      if(j===0||j===n-1)rail(m,[x-dx/2,Math.sign(z)*(d+.042)],[x+dx/2,Math.sign(z)*(d+.042)],b,y,color);
    }
  }
  for(const x of G.vehicleMarks(friendly,.243))m.flat(x,h+.078,0,.206*G.vehicleStripeScale,d*1.93,'#ffffff');
}
function build(type,m,detail,friendly,mask=false){
  if(type===5)fence(m,detail,mask);
  if(type===7)canopy(m,detail,mask,friendly);
}
function mask(type){
  if(type!==5&&type!==7)return;
  const mesh=new Mesh();build(type,mesh,false,false,true);return mesh;
}
function hullMask(){
  const mesh=new Mesh();hull(mesh,false,true);return mesh;
}
G.Guards={build,mask,hull,hullMask};
})(window);
