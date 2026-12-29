(function(G){
'use strict';
const {cos,sin,PI,hypot}=Math,{add,sub,mul,dist,mix,bank,axis,raildist,project,runs,distanceTo}=Geo
const at=(q,ang,x,y)=>[q[0]+x*cos(ang)-y*sin(ang),q[1]+x*sin(ang)+y*cos(ang)];
const angle=([x,y],[a,b])=>Math.atan2(b-y,a-x);
const seg=(q,a,b)=>{let x=b[0]-a[0],y=b[1]-a[1],u=q[0]-a[0],v=q[1]-a[1],h=Math.max(0,Math.min(1,(x*u+y*v)/(x*x+y*y||1)));return (u-h*x)**2+(v-h*y)**2};
const fields=[
 [[0,0],[79,0],[68,129],[0,123]],[[79,0],[160,0],[172,117],[70,129]],[[175,0],[264,0],[278,94],[182,110]],[[266,0],[421,0],[424,88],[277,97]],
 [[421,0],[522,0],[523,78],[424,87]],[[532,0],[658,0],[608,95],[532,89]],[[660,0],[767,0],[746,121],[638,130],[623,106]],
 [[769,0],[900,0],[900,119],[750,122]],[[900,123],[853,130],[875,258],[900,262]],
 [[0,138],[119,128],[110,203],[0,193]],[[0,230],[107,230],[106,298],[0,316]],[[0,333],[89,322],[68,436],[0,402]],
 [[0,485],[109,525],[62,570],[0,577]],[[0,582],[49,581],[47,702],[0,722]],
 [[0,900],[0,867],[89,862],[157,900]],[[94,865],[114,823],[255,832],[243,900],[160,900]],
 [[245,900],[256,836],[360,847],[370,900]],[[386,900],[377,841],[471,832],[491,900]],
 [[552,900],[579,829],[597,900]],[[610,900],[601,822],[674,802],[722,900]],[[724,900],[680,808],[763,794],[810,900]],
 [[811,900],[771,793],[900,810],[900,900]],[[778,770],[823,749],[900,787],[900,808]],
 [[830,644],[900,637],[900,766],[821,723]],[[845,610],[851,542],[900,535],[900,608]],
 [[817,357],[900,358],[900,472],[833,480]],[[839,264],[900,269],[900,332],[829,337]]
];

const meadow=(q,[x,y,w,h,ang])=>{let dx=q[0]-x,dy=q[1]-y;return ((dx*cos(ang)+dy*sin(ang))/w)**2+((dy*cos(ang)-dx*sin(ang))/h)**2};
// One deterministic scene for the plan, route page and 3D world. No Canvas needed.
function populate(p){
 if(p.beltTrees)return p;
 G.StationSquare?.place(p);
 p.fields=fields;
 let seed=1400734281;const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
 const sidings=p.spurs.flatMap(runs),extensions=p.exits.flatMap(e=>runs(e.path));
const near=(a,b,r)=>(a[0]-b[0])**2+(a[1]-b[1])**2<r*r;
// Each cell holds nearby road segments. The largest requested margin is 37.4 m.
const cols=23,cell=([x,z])=>Math.floor(x/40)+cols*Math.floor(z/40);
const nearby=Array.from({length:cols*cols},()=>[]);
const streets=p.frontages?p.frontages.flatMap(({i,pts})=>runs(pts).map(([a,b])=>({a,b,i}))):p.raw;
function register(edge){
 const {a,b}=edge;
 const x0=Math.max(0,Math.floor(Math.min(a[0],b[0])/40)-1),x1=Math.min(cols-1,Math.floor(Math.max(a[0],b[0])/40)+1);
 const y0=Math.max(0,Math.floor(Math.min(a[1],b[1])/40)-1),y1=Math.min(cols-1,Math.floor(Math.max(a[1],b[1])/40)+1);
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)nearby[x+cols*y].push(edge)
}
streets.forEach(register);
const widths=[5.4,4,3.1,2.4];
function clear(q,extra=0){for(let {a,b,i}of nearby[cell(q)]||p.raw)if(seg(q,a,b)<(widths[i]+extra)**2)return false;return true}
const footprints=p.sites.map(s=>({x:s.x,y:s.y,w:s.w/2,h:s.h/2,c:cos(s.angle),s:sin(s.angle)}));
const siteFree=(q,m)=>!footprints.some(t=>{let x=q[0]-t.x,y=q[1]-t.y;return Math.abs(x*t.c+y*t.s)<t.w+m&&Math.abs(y*t.c-x*t.s)<t.h+m});
const awayRail=(q,r)=>raildist(p,q)>r+5&&sidings.every(e=>seg(q,...e)>(r+3)**2);
const safe=(q,r)=>bank(p,q)>r+2&&awayRail(q,r)&&clear(q,r)&&siteFree(q,r+1);
// House fronts follow local road bearings, lots back onto each other.
if(!p.homes){
const edgeClearings=p.gates.map((q,i)=>[q,p.exits[i].path.at(-1)]);
let homes=[],occupied=p.yards.map(q=>[q,8]).concat(p.gates.map(q=>[q,14]));
for(let {a,b,i}of streets){
 let u=angle(a,b),L=dist(a,b);if(L<10)continue;
 for(let s of [-1,1])for(let t=6+rnd()*5;t<L-1;t+=13.6+rnd()*4.6){
 let q=at(a,u,t,s*([16,13,12,10][i]+rnd()*2.6));
 if(q.some(v=>v<31||v>873)||p.glades.some(g=>meadow(q,g)<1)||!safe(q,i===3?5.8:6.8)||edgeClearings.some(([a,b])=>seg(q,a,b)<33**2)||occupied.some(([x,r])=>dist(x,q)<r+7)||homes.some(h=>near(h.q,q,13.7)))continue;
 let shop=i===0&&rnd()<.15,ang=u+.047*(rnd()-.5),w=shop?12.4:(i===3?7.4:8.9)+rnd()*2.25,h=shop?7.5:i===3?6.3:7.7;
 let shed=at(q,ang,-3,s*6.4);homes.push({q,s,shop,ang,w,h,roof:['#867c70','#948477','#9e8d75','#8b8276','#847d73'][Math.floor(rnd()*5)],shed:safe(shed,2.6)?shed:null})}}
// Small isolated farmsteads remain visible from the open shoulders.
for(const [x,z,ang] of [[214,64,-.08],[471,58,-.06],[849,398,.03],[63,544,.24]]){
 const q=[x,z],shed=at(q,ang,-6,9);
 if(safe(q,8)&&safe(shed,3)&&!homes.some(h=>near(h.q,q,20)))homes.push({q,s:1,shop:false,ang,w:11,h:8,roof:'#966e52',shed})
}
// A service breach can consume a few lots on the outer side of a fence.
 // Cull only those clearances after allocating every block, without rerolling neighbours.
 const branches=p.roads.filter(r=>r.serviceBranch).flatMap(r=>runs(r.pts));
 const clearLot=(q,r)=>branches.every(([a,b])=>seg(q,a,b)>=r*r);
 p.homes=homes.filter(h=>clearLot(h.q,Math.hypot(h.w,h.h)*.5+2.85));
 for(const h of p.homes)if(h.shed&&!clearLot(h.shed,6.6))h.shed=null
}
// Keep the corner lots clear of the western gas bend and the return heat
// gallery. Shift the house and shed together, leaving the gate on its own street.
for(const [x,z,u,v] of [[127,532,1.4,-2.62],[566,555,.14,3.98]]){
 const h=p.homes.find(h=>near(h.q,[x,z],.8));
 if(h){h.q=add(h.q,[u,v]);if(h.shed)h.shed=add(h.shed,[u,v])}
}
if(streets!==p.raw){
 nearby.forEach(list=>list.length=0);
 p.raw.forEach(register)
}
 const grove=[],patch=[],belts=[];
 p.beltTrees=belts;p.woodPatches=patch;
 const blocked=(q,r)=>q[0]<0||q[0]>900||q[1]<0||q[1]>900||
   p.homes.some(h=>near(q,h.q,r+6)||(h.shed&&near(q,h.shed,r+2)))||
   p.yards.some(w=>near(q,w,r+7))||p.gates.some(w=>near(q,w,r+6));
 // A clearing stays open on both the tactical map and the drive.
 const view=(q,r)=>extensions.some(([a,b])=>seg(q,a,b)<(r+29)**2);
 const wild=(q,r)=>{
   if(q[0]>=0&&q[0]<=900&&q[1]>=0&&q[1]<=900&&!view(q,r)&&safe(q,Math.min(r,3.8))&&!blocked(q,r))grove.push([...q,r])
 };
 seed=917605;
 const wood=[];
 for(let i=0;i<175;i++){
   let v=[rnd()*900,rnd()*900];if(!clear(v,32)&&bank(p,v)>29||v[0]<40||v[0]>870||v[1]<40||v[1]>863)continue;wood.push(v)
   for(let j=0;j<20;j++){let q=[v[0]+(rnd()-.5)*68,v[1]+(rnd()-.5)*56],r=5+rnd()*13;if(!view(q,r))patch.push([...q,r])}
 }
 for(let i=0;i<10000;i++){
   let q=[rnd()*900,rnd()*900],k=bank(p,q);
   if(k>0&&(k<16||wood.some(x=>near(x,q,34))||rnd()<.17))wild(q,.8+rnd()*2.9)
 }
 for(let glade of p.glades){
   let [x,y,w,h,u]=glade;
   for(let j=0;j<w*h/19;j++){let q=at([x,y],u,(rnd()-.5)*2*w,(rnd()-.5)*2*h);if(meadow(q,glade)<.95)wild(q,3+rnd()*3)}
 }
 // Keep crowns apart, prioritizing the more visible trees.
 const bins=new Map(),wildTrees=[];
 for(const a of grove.sort((u,v)=>v[2]-u[2])){
   const key=Math.floor(a[0]/10)+Math.floor(a[1]/10)*100;
   if([0,-1,1,-101,-100,-99,99,100,101].some(d=>bins.get(key+d)?.some(b=>dist(a,b)<(a[2]+b[2])*.81)))continue;
   if(!bins.has(key))bins.set(key,[]);
   bins.get(key).push(a);wildTrees.push(a)
 }
 
 function belt(a,b,s=0,n=2,border=false){
   let u=angle(a,b);for(let t=0;t<dist(a,b);t+=4+rnd()*2)for(let i=0;i<n;i++){
     let q=at(a,u,t+rnd()*3,s+(i-(n-1)/2)*5+rnd()*2.4-1.2),r=2.7+rnd()*1.9;
     if((!border||!view(q,r))&&safe(q,3)&&!blocked(q,r)&&!belts.some(b=>near(q,b,2.9)))belts.push([...q,r])
   }
 }
 for(const [i,e]of p.exits.entries()){
   const from=belts.length;
   for(let side of e.sides)for(const [a,b] of runs(e.path))belt(a,b,side*(i<6?13:8.5),i<6?2:1);
   e.trees=belts.slice(from);
 }
 for(let i of [1,3,6,8,11,15,19,20,24,25])belt(fields[i][0],fields[i][1],0,1,true);
 p.wildTrees=wildTrees.slice(0,1200-belts.length);
 return p
}
// The printed sheet and the present-day town share one coordinate system.
// Build a shallow projection here. Simulation, saves and paths keep the live plan.
function historicalPlan(p){
 const town=populate(p),s=town.sites.find(v=>v.type==='construction');
 const existed=v=>v.type!=='construction'&&v.type!=='barge'&&v.type!=='spoil';
 const heap=town.sites.find(v=>v.type==='spoil');
 const sheet={...town,year:1991,blockade:[],ford:null,
  sites:town.sites.filter(existed),
  high:town.high.filter(existed),groups:town.groups.filter(existed),
  // The mining waste also has a separately drawn set of contour lines.
  hills:town.hills.filter(q=>!heap||!Geo.clipSite(heap,q,q)),
  industrialGates:(town.industrialGates||[]).filter(g=>g.site!=='construction')
 };
 // Remove each approach up to its first junction. Continue through bends
 // on the south bank, but preserve the connecting street along the tracks.
 const removed=new Set();
 if(town.ford){
  const incident=q=>town.raw.filter(e=>dist(q,e.a)<.01||dist(q,e.b)<.01);
  for(let edge of incident(town.ford)){
   let point=town.ford;
   while(edge&&!removed.has(edge)){
    removed.add(edge);
    point=dist(point,edge.a)<.01?edge.b:edge.a;
    const branch=incident(point);
    if(branch.length!==2)break;
    edge=branch.find(e=>e!==edge)
   }
  }
 }
 sheet.raw=town.raw.filter(e=>!removed.has(e));
 if(!s)return sheet;
 const center=[s.x,s.y],local=(x,z)=>at(center,s.angle,x,z);
 // The former lane is straight. Omit the later detour through the building site.
 const inside=q=>{
  const [x,z]=sub(q,center),u=x*cos(s.angle)+z*sin(s.angle),v=z*cos(s.angle)-x*sin(s.angle);
  return Math.abs(u)<=s.w/2+.01&&Math.abs(v)<=s.h/2+.01
 };
 // Only drop the new breaches belonging to the former construction lot.
 // Each raw edge shares its endpoints with Geo.prepare's original polyline.
 const branches=town.roads.filter(r=>r.serviceSite==='construction'&&r.serviceBranch).flatMap(r=>runs(r.pts));
 sheet.raw=sheet.raw.filter(e=>!(e.i===3&&inside(e.a)&&inside(e.b))&&
   !branches.some(([a,b])=>a===e.a&&b===e.b));
 sheet.raw.push({a:local(-43,0),b:local(43,0),i:3});
 // Two irregular ranks of detached houses, small garden sheds and a corner shop.
 const roofs=['#8b8276','#967d66','#827967','#948477'];
 const lots=[[-33,-12,9,7],[-16,-13,10,7],[1,-11,8,7],[17,-13,9,8],[33,-12,10,7],
             [-31,12,10,8],[-14,13,9,7],[2,11,8,7],[18,12,9,8],[34,12,12,8]];
 sheet.homes=town.homes.concat(lots.map(([x,z,w,h],i)=>{
  const side=Math.sign(z),shop=i===lots.length-1;
  return {q:local(x,z),ang:s.angle+(i%3-1)*.025,w,h,s:side,roof:roofs[i%roofs.length],shop,
          shed:shop?null:local(x-3,z+side*(8+i%3)),
          garden:shop?null:local(x,z+side*13.8)}
 }));
 return sheet
}
function paper(c,p){
 render(c,historicalPlan(p),{build:true,relief:true,heat:true,gas:true,power:true});
 c.save();
 for(let i=225;i<900;i+=225){
  c.fillStyle='#6a4c2114';c.fillRect(i-1,0,1.2,900);c.fillRect(0,i-1,900,1.2);
  c.fillStyle='#ffffe959';c.fillRect(i,0,.8,900);c.fillRect(0,i,900,.8)
 }
 const shade=c.createRadialGradient(450,435,270,450,460,650);
 shade.addColorStop(0,'#ffd97805');shade.addColorStop(1,'#77441743');
 c.fillStyle=shade;c.fillRect(0,0,900,900);
 c.restore()
}
// Compute metre contours once per edition. Sample the same smooth heights as
// the town before adding fine surface noise, then stroke behind roads and lots.
const contours=new WeakMap();
function relief(c,p){
 const key=p.nodesList||p,year=p.year||0;
 let editions=contours.get(key);
 if(!editions)contours.set(key,editions=new Map());
 if(!editions.has(year)){
  const step=10,side=900/step+1,samples=new Float32Array(side*side);
  for(let j=0;j<side;j++)for(let i=0;i<side;i++)samples[j*side+i]=Geo.height(p,i*step,j*step);
  const lines=[[],[]],u=[],v=[];
  for(let j=0;j<side-1;j++)for(let i=0;i<side-1;i++){
   const k=j*side+i,A=samples[k],B=samples[k+1],C=samples[k+side+1],D=samples[k+side];
   const lo=Math.floor(Math.min(A,B,C,D))+1,hi=Math.max(A,B,C,D);
   for(let z=lo;z<=hi;z++){
    const L=lines[z%5===0?1:0];
    let n=0;
    if((A<z)!==(B<z)){u[n]=(z-A)/(B-A);v[n++]=0}
    if((B<z)!==(C<z)){u[n]=1;v[n++]=(z-B)/(C-B)}
    if((C<z)!==(D<z)){u[n]=(z-D)/(C-D);v[n++]=1}
    if((D<z)!==(A<z)){u[n]=0;v[n++]=(z-A)/(D-A)}
    // Resolve a saddle by checking which pair of opposite corners is connected.
    const flip=n===4&&(A-z)*(C-z)<(B-z)*(D-z);
    for(let q=0;q<n;q++){
     const t=flip?(q+1)%4:q;
     L.push((i+u[t])*step,(j+v[t])*step)
    }
   }
  }
  editions.set(year,lines.map(a=>new Float32Array(a)))
 }
 for(const [major,line] of editions.get(year).entries()){
  c.beginPath();
  for(let k=0;k<line.length;k+=4){c.moveTo(line[k],line[k+1]);c.lineTo(line[k+2],line[k+3])}
  c.strokeStyle=major?'#a16a3daa':'#a8734275';c.lineWidth=major ? .87 : .54;c.stroke()
 }
}
function render(c,p,opts){
populate(p);let seed=917605;const rnd=()=>((seed=seed*16807%2147483647)/2147483647)
const ink='#4c473d',tan='#eee6cc',green='#9db88e',blue='#78b3c2',clay='#9a7258',line=(pts,col,w=1,dash=[],closed=false)=>{
 c.beginPath();for(let [x,y] of pts)c.lineTo(x,y);if(closed)c.closePath();c.strokeStyle=col;c.lineWidth=w;c.setLineDash(dash);c.stroke();c.setLineDash([])}
function fill(pts,col){c.beginPath();for(let v of pts)c.lineTo(...v);c.closePath();c.fillStyle=col;c.fill()}
function dot([x,y],r,col,ol=null,w=1){c.beginPath();c.arc(x,y,r,0,PI*2);c.fillStyle=col;c.fill();if(ol){c.strokeStyle=ol;c.lineWidth=w;c.stroke()}}
function block([x,y],w,h,a,col,outline=null,border=.68){c.save();c.translate(x,y);c.rotate(a);c.fillStyle=col;c.fillRect(-w/2,-h/2,w,h);if(outline){c.strokeStyle=outline;c.lineWidth=border;c.strokeRect(-w/2,-h/2,w,h)}c.restore()}
const edges=p.raw.map(r=>[r.a,r.b]);
c.save();c.lineJoin='round';c.lineCap='round';c.fillStyle=tan;c.fillRect(0,0,900,900);

function field(pts,k){
 const colors=['#dcdcad','#ded2a6','#ede1bd','#d2d6a4','#e7dcb0','#dfdda8','#e3d3a7'];
 fill(pts,colors[k%colors.length]);line(pts,'#c7bd9144',1,[],true);
 c.save();c.beginPath();for(let v of pts)c.lineTo(...v);c.closePath();c.clip();const [a,b]=pts,ang=angle(a,b);
 for(let i=-85;i<85;i++)line([at(a,ang,-520,i*5),at(a,ang,520,i*5)],'#82744214',.75);c.restore();
}
fields.forEach(field);
if(opts.relief)relief(c,p);
for(const [x,y,r] of p.woodPatches)dot([x,y],r,'#afc99f62');
function tree(q,r){
 dot(q,r,'#92ae7fcb','#7189658a',.48);
 if(r>2.6)dot(add(q,[-.6,-.6]),r*.6,'#bad29fb0')
}
for(const arr of [p.wildTrees,p.beltTrees])for(const q of arr)tree(q,q[2]);
let shore=[[],[]];for(let i=0;i<=900;i+=2){let j=Math.max(1,p.river.findIndex(v=>v[0]>=i));let [z,x,r]=p.river[j-1],[Z,X,R]=p.river[j],t=(i-z)/(Z-z);
 for(let a=0;a<2;a++){let v=x+(X-x)*t+(2*a-1)*(r+(R-r)*t+.6*sin(i/3)+1.2*cos(i/8+a*8));shore[a].push([i,v])}}
for(let q of shore){line(q,'#a8c395',12);line(q,'#598f9f',2.7)}
fill(shore[0].concat(shore[1].slice().reverse()),blue);
for(let i=0;i<2100;i++){let q=[rnd()*900,rnd()*900];if(bank(p,q)<-4)line([q,add(q,[4,0])],'#d2ecea8c',.68)}
if(opts.build){
for(let {q,ang,s} of p.homes)block(at(q,ang,0,s*.7),13.3,15.2,ang,'#e0d1b3ac','#ac9d806e',.56);
for(let {q,s,shop,ang,w,h,shed,roof,garden} of p.homes){
 if(garden){
  block(garden,12,6,ang,'#c7c69f','#afab82',.42);
  for(let n=-2;n<=2;n++)block(at(garden,ang,n*2.15,0),1.08,4.6,ang,'#b4b781');
  tree(at(garden,ang,4.7,-s*3.1),2.1)
 }
 if(shed){block(shed,4.1,2.9,ang,'#a39682');dot(at(q,ang,4.3,s*6),1.85,green)}
 block(at(q,ang,.9,1),w,h,ang,'#62574344');block(q,w,h,ang,shop?'#b36139':roof,'#5d554b',.64);
 line([at(q,ang,-w*.44,0),at(q,ang,w*.44,0)],'#fff7dd61',.57)
}
for(let s of p.sites)if(!CitySites.draw(c,s,false,p.year===1991))CityResidential.draw(c,s);
}
for(let border of [true,false])for(let i=3;i>=0;i--)for(let e of p.raw)if(e.i===i){
 const dirt=e.dirt&&p.year!==1991;
 const stroke=dirt?(border?'#a38b67':'#c8af85'):border?['#a77244','#938671','#a89d83','#afa388'][i]:['#f5ba67','#fffaf0','#fff9ec','#f2e7d0'][i];
 line([e.a,e.b],stroke,[9,6.6,4.6,3.6][i]+(border?1.55:0))
}
if(opts.build)G.StationSquare?.draw(c,p);
if(opts.build&&G.CityResidential?.archways)CityResidential.archways(c,p);
if(p.year!==1991)for(let {path:[a,b]} of p.exits.slice(0,6)){let u=angle(a,b);for(let s of [-1,1])block(at(a,u,0,s*7.5),6.2,4.8,u,'#746858',ink,.8);for(let i=-2;i<=2;i++)block(at(a,u,0,i*1.7),1.6,1.7,u,i%2?'#fff7e2':'#bc4930')}
const aa=angle(...p.rail);
for(let path of p.spurs){line(path,'#aeaa99',5.2);line(path,ink,2.8);line(path,'#fff6e3',1.45,[4,3.3])}
// Keep the rail break and wagon positions identical to the sunken span in the flight scene.
const ctr=project(p.span,...p.rail),along=(d,r=0)=>at(ctr,aa,d,r);
const unbroken=p.year===1991;
for(const [a,b]of unbroken?[p.rail]:[[p.rail[0],along(-15)],[along(15),p.rail[1]]]){
 c.lineCap='butt';line([a,b],'#c1bba7',10);
 for(let s of [-1,1]){
  const rail=[a,b].map(v=>at(v,aa,0,s*2.15));line(rail,ink,3.1);line(rail,'#fff9e8',1.62,[4,3.6])
 }
}
c.lineCap='round';
function roadAngle(q){let best=1e5,a=0;for(let e of p.raw){let t=seg(q,e.a,e.b);if(t<best){best=t;a=angle(e.a,e.b)}}return a}
function tunnel(v,u){
 block(v,13,13,u,'#f8f2db',ink,1);line([at(v,u,-7,0),at(v,u,7,0)],ink,3);for(let s of [-1,1])line([at(v,u,6*s,-8),at(v,u,6*s,8)],ink,2)}
for(let [j,v]of p.rails.entries()){if(p.cross.includes(j))tunnel(v,aa);
 else{dot(v,5.1,'#f9f3de',ink,.9);for(let s of [-1,1])line([add(v,[-2.8,-2.8*s]),add(v,[2.8,2.8*s])],ink,1.25)}}
if(unbroken){
 for(const side of [-1,1])line([along(-51,side*5.2),along(51,side*5.2)],ink,1.9)
}else{
 for(const dir of [-1,1]){
  for(const side of [-1,1])line([along(dir*15,side*5.2),along(dir*51,side*5.2)],ink,1.9);
  line([along(dir*15,-6),along(dir*15,6)],ink,2.1);
  line([along(dir*15,-5),along(dir*4,-3+dir*2),along(dir*8,6),along(dir*16,5)],'#466567bb',1.3);
  line([along(dir*15,5),along(dir*4,-3+dir*2)],'#466567bb',.86);
 }
 for(const d of [-49,-35,-21,-7,7,21,35]){
  const sunk=Math.abs(d)<15,rotation=d===7?.26:0;
  const q=along(d,-2.15),a=aa+rotation;
  block(at(q,a,.6,.8),12.8,4.2,a,'#4c373653');
  block(q,12.4,4,a,sunk?'#966755':'#a36346',ink,.69);
  line([at(q,a,-5.65,-1),at(q,a,5.65,-1)],'#df9c6a',.56);
  for(const u of [-4.3,-1.7,1.7,4.3])line([at(q,a,u,-1.6),at(q,a,u,1.6)],'#694d3d',.5);
  if(sunk){
    block(q,13,4.5,a,'#6695a47f');
    for(const z of [-3.1,1.5,4.6])line([add(q,[-2,z]),add(q,[3,z])],'#ddeee3ad',.72)
  }
 }
}
for(let segm of runs(p.spurs[1]))for(let e of edges){let q=Geo.intersect(segm,e);if(q)tunnel(q,angle(...segm))}
for(let v of [p.dam]){
 let a=roadAngle(v);for(let s of [-1,1])line([at(v,a,-23,8*s),at(v,a,-19,5.8*s),at(v,a,19,5.8*s),at(v,a,23,8*s)],ink,1.6)
 if(v===p.dam)for(let k=-2;k<=2;k++)block(at(v,a,k*7,7),3,5,a,ink)}
if(p.ford){
 const a=roadAngle(p.ford);block(p.ford,17,6,a,'#aad4d5');
 line([at(p.ford,a,-9,0),at(p.ford,a,9,0)],'#fffde4',2.7,[1.5,3])
}
if(G.CityBridges)CityBridges.draw(c,p);
if(opts.relief)for(let i=100;i<900;i+=100){line([[i,0],[i,900]],'#3946262a',.6);line([[0,i],[900,i]],'#3946262a',.6)}
if(opts.power){
 line(p.power,'#f5efd0',2.65);line(p.power,'#465636',1.45,[5,1.6]);
 for(let [a,b]of runs(p.power)){let n=Math.ceil(dist(a,b)/73),u=angle(a,b);for(let k=0;k<n;k++){let q=mix(a,b,k/n);
 for(let s of [-1,1])line([at(q,u,s*1.25,-4),at(q,u,s*1.25,4)],'#3c4d2d',1.16);dot(q,1.2,'#364729')}}
}
function pipes(series,gas){
 const trim=gas?'#146d68':'#9e4e27',stripe=gas?'#aaf4d3':'#ffce87';
 for(let path of series){line(path,trim,gas?2.45:3.05);line(path,stripe,gas?1:1.28,gas?[4,3]:[]);
 for(let pair of runs(path))for(let e of p.raw){let q=Geo.intersect(pair,[e.a,e.b]);if(q)block(q,7.7,3.3,angle(e.a,e.b)+PI/2,stripe,trim,.84)}
 }}
if(opts.heat)pipes(p.heat,false);if(opts.gas)pipes(p.gas,true);
if(opts.build&&G.CityIndustry)CityIndustry.draw(c,p);
// The burnt-out vehicles share the position, orientation and footprint of the 3D
// wrecks at the machine works and the station. The archival sheet has no wrecks.
if(opts.build)for(const {x,z,kind,yaw} of p.blockade||[]){
 const [w,h]=kind===3?[2.55,7.85]:kind===5?[2.84,7.42]:[1.82,5.1];
 block([x,z],w,h,yaw,'#824930','#392f29',.7);
 block(at([x,z],yaw,0,-h*.17),w*.88,h*.47,yaw,'#393734');
 line([at([x,z],yaw,-w*.35,h*.19),at([x,z],yaw,w*.35,h*.19)],'#c68c5e',.56)
}
c.restore();return p.homes.length
}
G.Atlas={render,populate,paper,historicalPlan};
})(globalThis);
