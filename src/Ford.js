/* Three smooth lanes share one submerged crossing. Distances and levels
   are in city metres. Both banks are cut back, keeping the river at y=0. */
(function(G){
'use strict';
function create(p,land){
 if(!p.ford)return;
 const [cx,cz]=p.ford,{abs,max,min,hypot}=Math;
 const arms=[],ids=new Set();
 for(const e of p.edges){
  const at=v=>v[0]===cx&&v[1]===cz;
  const q=at(e.a)?e.b:at(e.b)?e.a:null;
  if(!q)continue;
  const len=hypot(q[0]-cx,q[1]-cz);
  arms.push([(q[0]-cx)/len,(q[1]-cz)/len]);ids.add(e.id)
 }
 if(!arms.length)return;
 const radius=31.5,toe=4.2,bed=-1.57;
 const near=(x,z)=>abs(x-cx)<radius&&abs(z-cz)<radius;
 const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
 // Long linear centre and short quadratic easements at both ends.
 // The three profiles coincide at the junction, including across lanes.
 function floor(x,z){
  const u=x-cx,v=z-cz,r2=u*u+v*v;
  if(r2<=toe*toe)return bed;
  const raw=land(x,z);
  if(r2>=radius*radius)return raw;
  let best=0;
  for(const a of arms)best=max(best,a[0]*u+a[1]*v);
  const side=Math.sqrt(max(0,r2-best*best));
  if(side>=8.6)return raw;
  const r=Math.sqrt(r2),t=(r-toe)/(radius-toe),k=.16;
  const d=min(t,1-t),q=(d<k?d*d/(2*k):d-.5*k)/(1-k);
  const grade=t<.5?q:1-q;
  // Sample the intact bank only towards the crest. This keeps both
  // wheel tracks on the same grade even where one crosses the old bank.
  const crest=land(cx+u*radius/r,cz+v*radius/r);
  const crown=2.4+(crest-2.4)*smooth((r-9)/15);
  return raw+min(0,bed+(crown-bed)*grade-raw)*(1-smooth((side-5.3)/3.3))
 }
 const wet=[];
 function cell(a,b,c,d){
  return a[0]<cx+radius&&b[0]>cx-radius&&min(a[2],b[2],c[2],d[2])<cz+radius&&max(a[2],b[2],c[2],d[2])>cz-radius
 }
 // Clip the extension of the water plane to the zero contour of the new
 // terrain. None of its faces overlap the original river, or any dry cut.
 function flood(a,b,c){
  if(min(a[1],b[1],c[1])>=0)return;
  let prev=c;
  const ring=[];
  for(const q of [a,b,c]){
   if((prev[1]<0)!==(q[1]<0)){
    const f=prev[1]/(prev[1]-q[1]);
    ring.push([prev[0]+(q[0]-prev[0])*f,0,prev[2]+(q[2]-prev[2])*f,.048])
   }
   if(q[1]<0)ring.push([q[0],0,q[2],max(.048,-q[1]-.21)]);
   prev=q
  }
  for(let i=2;i<ring.length;i++)wet.push([ring[0],ring[i-1],ring[i]])
 }
 function ground(a,b,c,d,col,tri){
  const sample=(x,z)=>[x,floor(x,z),z],at=q=>sample(q[0],q[2]);
  const mid=(v,w)=>sample(.5*(v[0]+w[0]),.5*(v[2]+w[2]));
  // Split only long edges, including the thin cells at river bends.
  // Shared edges have the same midpoint on both faces.
  function score(a,b){
   const x=(a[0]+b[0])*.5-cx,z=(a[2]+b[2])*.5-cz;
   const d2=(a[0]-b[0])**2+(a[2]-b[2])**2,r2=x*x+z*z;
   return d2/(r2<19*19?3.7:r2<29*29?7.2:17)
  }
  function split(A,B,C){
   const u=score(A,B),v=score(B,C),w=score(C,A);
   if(max(u,v,w)<=1){tri(A,B,C,col);flood(A,B,C);return}
   if(v>u&&v>=w)[A,B,C]=[B,C,A];
   else if(w>u&&w>v)[A,B,C]=[C,A,B];
   const q=mid(A,B);
   split(A,q,C);split(q,B,C)
  }
  const A=at(a),B=at(b),C=at(c),D=at(d);
  split(A,B,C);split(A,C,D)
 }
 function surface(m){
  const prev=m.material;m.material=206;
  for(const [a,b,c] of wet)m.tri(a,b,c,'#455354');
  m.material=prev;wet.length=0
 }
 return {near,floor,cell,ground,surface,edge:e=>ids.has(e.id),depth:(x,z)=>max(0,-floor(x,z))}
}
G.Ford={create};
})(globalThis);
