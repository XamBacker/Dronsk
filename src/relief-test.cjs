'use strict';
// Sample the game renderer's terrain and road contact functions, including
// the sloping entry to the radio compound and both through streets.
const assert=require('node:assert/strict'),p=require('./world-env.cjs');
require('./DronWorld');
const streets=[];
const w=DronWorld.build(p,{
 tri(){},box(){},original(){},
 quad(a,b,c,d){if(this.material===233||this.material===234)streets.push([a,b,c,d])}
});
const {abs,hypot,sin,cos,max,min,ceil}=Math;
const radio=p.sites.find(s=>s.type==='radio');
const base=(x,z)=>{
 let y=2.1+.26*sin(z*.047+x*.013)+.3*cos(x*.021-z*.01);
 for(const [i,[u,v,a,b]] of p.hills.entries())
  y+=max(0,1-(((x-u)/a)**2+((z-v)/b)**2)*.73)**2*[7.6,6.1,8.2,5.5,6.1,7.4][i%6];
 return y
};
const rise=q=>Geo.height(p,...q,true)-base(...q);
const roadArea=p.edges.filter(e=>e.site===radio.name);
assert(roadArea.length>=8);
const top=w.floor(radio.x,radio.y);
assert(top>13&&top<14&&top-base(radio.x,radio.y)>4.4);
assert(w.roof(radio.x,radio.y)>top+65);
for(const [x,z] of [[-45,12],[45,12],[0,-45],[0,69]])
 assert(top-w.floor(radio.x+x,radio.y+z)>1.3,'missing radio hill shoulder');
for(const q of p.gates.slice(0,6))assert(abs(rise(q))<1e-8,'checkpoint moved');
for(let i=0;i<101;i++){
 const q=Geo.mix(...p.rail,i/100);
 for(const s of [-40,0,40])assert(abs(rise([q[0]+s,q[1]]))<1e-8,'railway grade changed')
}
const homes=p.homes.filter(h=>rise(h.q)>.15).length;
assert(homes>=190,'not enough new residential terrain');
let metres=0,grade=0,maxSlope=0,radioGrade=0,clearance=Infinity;
for(const e of p.edges){
 const u=(e.b[1]-e.a[1])/e.w,v=(e.a[0]-e.b[0])/e.w;
 const loc=(t,r)=>[e.a[0]-v*t*e.w+u*r,e.a[1]+u*t*e.w+v*r];
 const n=ceil(e.w/(e.i?10:7));
 for(let i=1;i<=n;i++){
  const t0=(i-1)/n,t1=i/n;
  if(rise(loc((t0+t1)*.5,0))<.15)continue;
  const seg=e.w/n,h0=w.road(...loc(t0,0),e.id),h1=w.road(...loc(t1,0),e.id);
  metres+=seg;grade+=abs(h1-h0);maxSlope=max(maxSlope,abs(h1-h0)/seg);
 }
 if(Geo.dist(Geo.project([radio.x,radio.y],e.a,e.b),[radio.x,radio.y])>49)continue;
 const steps=ceil(e.w/.4);
 let prev=w.road(...e.a,e.id);
 for(let i=1;i<=steps;i++){
  const y=w.road(...loc(i/steps,0),e.id);
  radioGrade=max(radioGrade,abs(y-prev)*steps/e.w);prev=y
 }
}
assert(metres>7000&&grade/metres>.03);
assert(maxSlope<.14&&radioGrade<.11);
// Sample the rendered quads including their junction overlaps. The renderer
// triangulates each strip along AC, with no interpolation across that seam.
let surfaces=0;
for(const [a,b,c,d] of streets){
 const width=hypot(a[0]-d[0],a[2]-d[2]);
 if(![9,6.6,4.6,3.8].some(w=>abs(w-width)<.01))continue;
 if(rise([(a[0]+c[0])/2,(a[2]+c[2])/2])<.15)continue;
 surfaces++;
 for(let i=0;i<=24;i++)for(let j=0;j<=16;j++){
  const t=i/24,f=j/16;
  const S=l=>t>f?a[l]*(1-t)+b[l]*(t-f)+c[l]*f:a[l]*(1-f)+d[l]*(f-t)+c[l]*t;
  clearance=min(clearance,S(1)-w.floor(S(0),S(2)))
 }
}
assert(surfaces>900);
assert(clearance>.01,'terrain covers road');
console.log({homes,metres,meanSlope:grade/metres,maxSlope,radioGrade,top,surfaces,clearance});
