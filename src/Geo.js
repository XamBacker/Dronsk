(function(G){
const add=([x,y],[a,b])=>[x+a,y+b],sub=([x,y],[a,b])=>[x-a,y-b],mul=([x,y],s)=>[x*s,y*s],len=([x,y])=>Math.hypot(x,y),dist=(a,b)=>len(sub(a,b)),mix=(a,b,t)=>add(a,mul(sub(b,a),t)),cross=(a,b)=>a[0]*b[1]-a[1]*b[0],dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
function project(x,a,b){let q=sub(b,a),t=Math.max(0,Math.min(1,dot(sub(x,a),q)/dot(q,q)));return mix(a,b,t)}
function intersect([a,b],[c,d]){let u=sub(b,a),v=sub(d,c),w=sub(c,a),k=cross(u,v);if(Math.abs(k)<1e-6)return;let r=cross(w,v)/k,s=cross(w,u)/k;if(r>=-1e-6&&s>=-1e-6&&r<=1.000001&&s<=1.000001)return mix(a,b,r)}
function bank(p,v){let a=p.flip?v[0]:v[1],b=p.flip?v[1]:v[0];for(let j=1;j<p.river.length;j++){let [z,x,r]=p.river[j-1],[Z,X,R]=p.river[j];if(Z>=a){let t=(a-z)/(Z-z);return Math.abs(b-x-(X-x)*t)-r-(R-r)*t}}return 100}
function axis(p){let e=sub(p.rail[1],p.rail[0]);return mul(e,1/len(e))}
function raildist(p,v){return Math.abs(cross(axis(p),sub(v,p.rail[0])))}
// A common base for the printed contours and for terrain contact samples.
// Local ridges cross the residential streets, fading back into the river
// plain and the railway strip. Widths are half axes, elevations in metres.
const ridges=[
 [150,94,105,78,2.4],[96,202,92,81,3.55],[202,258,84,86,2.4],
 [229,360,87,94,2.95],[116,396,98,57,1.9],[245,420,81,62,1.3],
 [586,114,106,96,3.45],[618,241,81,87,1.65],
 [510,349,86,112,3.2],[600,395,102,79,3.2],[827,347,109,96,2.7],
 [735,425,71,57,1.4],[111,562,79,72,2.25],[101,623,78,75,3.1],
 [584,625,72,87,2.45],[829,611,76,82,2.7],[818,786,93,80,2.65],
 [628,843,72,78,2.25],[274,749,84,43,1.4]
];
const regionalRise=[7.6,6.1,8.2,5.5,6.1,7.4];
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
function height(p,x,z,texture=false){
 const {abs,sin,cos,hypot}=Math,q=[x,z];
 let y=texture?2.1+.26*sin(z*.047+x*.013)+.3*cos(x*.021-z*.01):2.1;
 for(let i=0;i<p.hills.length;i++){
  const [u,v,w,h]=p.hills[i],a=(x-u)/w,b=(z-v)/h;
  y+=Math.max(0,1-(a*a+b*b)*.73)**2*regionalRise[i%6]
 }
 let delta=0;
 for(const [u,v,w,h,lift] of ridges){
  if(abs(x-u)>w||abs(z-v)>h)continue;
  const d=((x-u)/w)**2+((z-v)/h)**2;
  if(d<1)delta+=lift*(1-d)**2
 }
 if(delta){
  delta*=smooth((raildist(p,q)-66)/48)*smooth((bank(p,q)-22)/51);
  // Preserve the slopes where the through roads meet the checkpoints.
  for(let i=0;i<6;i++)delta*=smooth((dist(p.gates[i],q)-36)/48);
  for(const t of p.trusses||[])delta*=smooth((dist(t.q,q)-36)/48)
 }
 // The aerial stands on a broad crown above a north-facing factory
 // terrace. The longer flank leads down towards the riverside main road.
 const dx=x-712,dz=z-293;
 const r=hypot(dx/(dx<0?92:98),dz/(dz<0?40:151));
 const summit=13.45-.005*dz;
 return y+delta+smooth((1-r)/.91)*(summit-y-delta)
}
function runs(pts){return pts.slice(1).map((b,i)=>[pts[i],b])}
function distanceTo(a,pairs){let min=Infinity;for(let [s,t]of pairs)min=Math.min(min,dist(a,project(a,s,t)));return min}
// Separate links at the same XY location. The upper street stays continuous;
// at the lower elevation we keep a node for the shaded part of the drive.
function prepareSpans(p){
 // Move the bend beyond the south abutment of the river crossing.
 const anchor=p.bridges[0];
 for(const r of p.roads){
   let i=r.pts.findIndex(q=>dist(q,anchor)<.1);
   if(r.i===0&&i>0&&i<r.pts.length-1){
     let north=r.pts[i+1];
     r.pts[i]=mix(north,anchor,1+27/dist(north,anchor));
   }
 }
 return [
   {name:'Западный мост',q:[147,316],spans:1},
   {name:'Речной мост',q:[665.25,461.89],spans:2},
   {name:'Восточный мост',q:[750,713],spans:1}
 ];
}
// Clip an entire street to an oriented compound. A midpoint test would miss
// the approach to a side breach, or a long street crossing a narrow courtyard.
function clipSite(s,a,b){
 const c=Math.cos(s.angle),d=Math.sin(s.angle);
 const x=a[0]-s.x,z=a[1]-s.y,dx=b[0]-a[0],dz=b[1]-a[1];
 let lo=0,hi=1;
 for(const [p,v,w] of [[x*c+z*d,dx*c+dz*d,s.w/2],[z*c-x*d,dz*c-dx*d,s.h/2]]){
  if(Math.abs(v)<1e-8){if(Math.abs(p)>w+1e-6)return null;continue}
  const i=(-w-p)/v,j=(w-p)/v;
  lo=Math.max(lo,Math.min(i,j));hi=Math.min(hi,Math.max(i,j));
  if(hi<lo)return null
 }
 return [lo,hi]
}
function markSites(p,edges){
 const kinds=new Set((p.industrialGates||[]).map(g=>g.site));
 const blocks=p.compounds=(p.sites||[]).filter(s=>s.type==='court'||kinds.has(s.type));
 for(const e of edges)for(const [i,s] of blocks.entries()){
  const range=clipSite(s,e.a,e.b);if(!range)continue;
  const inside=e.w*(range[1]-range[0]);if(inside<.01)continue;
  e.sites=(e.sites||0)|(1<<i);
  if(!e.inside||inside>e.inside){e.site=s.name;e.inside=inside}
 }
}
function prepare(p){
 if(p.nodesList)return p;
 const trusses=prepareSpans(p);
 let raw=p.roads.flatMap(({i,pts})=>runs(pts).map(([a,b])=>({a,b,i,split:[a,b]})));
 const near=q=>raw.map(e=>{let v=project(q,e.a,e.b);return {v,e,d:dist(v,q)}}).sort((a,b)=>a.d-b.d);
 // Snap only lane ends, never add a blind spur or a railway crossing.
 for(let q of p.roads.flatMap(r=>[r.pts[0],r.pts.at(-1)])){
  if(q.some(n=>n===0||n===900))continue;
  const [k]=near(q).filter(k=>k.e.a!==q&&k.e.b!==q);
  if(k&&k.d>1e-6&&k.d<=9&&!intersect([q,k.v],p.rail)){
    q[0]=k.v[0];q[1]=k.v[1];
  }
 }
 for(const field of ['gates','yards'])p[field]=p[field].map(q=>{let k=near(q)[0];k.e.split.push(k.v);return k.v});
 let rails=[],wet=[];
 for(let [j,e]of raw.entries()){
 let l=[e.a,e.b],r=intersect(l,p.rail);if(r&&rails.every(a=>dist(a,r)>6))rails.push(r);
 for(let k=0;k<j;k++){let f=raw[k],u=intersect(l,[f.a,f.b]);if(u){
   const b=(e.i===0)!==(f.i===0)&&trusses.find(t=>dist(u,t.q)<1);
   if(!b){f.split.push(u);e.split.push(u);continue}
   const [upper,lower]=e.i===0?[e,f]:[f,e];
   lower.split.push(u);
   let direction=sub(upper.b,upper.a);
   direction=mul(direction,1/len(direction));
   // At the river the southern span continues above the water.
   if(b.spans===2&&direction[1]<0)direction=mul(direction,-1);
   b.underpass=u;
   b.angle=Math.atan2(direction[1],direction[0]);
   b.v=add(u,mul(direction,15*(b.spans-1)));
   b.start=add(u,mul(direction,-15));
   b.end=add(u,mul(direction,30*b.spans-15));
   b.lowerAngle=Math.atan2(lower.b[1]-lower.a[1],lower.b[0]-lower.a[0]);
 }}
 if(e.i<3)for(let k=0;k<=20;k++){let x=mix(e.a,e.b,k/20);if(bank(p,x)<-2&&[p.dam,p.ford,...p.bridges].every(b=>dist(x,b)>24)){wet.push(x);break}}
 }
 let nodes=[],edges=[];function id(a){let i=nodes.findIndex(v=>dist(v.a,a)<.35);if(i<0){i=nodes.length;nodes.push({a,i,e:[]})}return i}
 // Retain full passing width and routing classes on the ford approaches.
 // The southern lane carries on past a farm track to the next paved street.
 const unpaved=new Set();
 if(p.ford){
  const at=q=>raw.filter(r=>dist(r.a,q)<.01||dist(r.b,q)<.01);
  for(let lane of at(p.ford)){
   let point=p.ford;
   while(lane&&!unpaved.has(lane)){
    unpaved.add(lane);
    point=dist(point,lane.a)<.01?lane.b:lane.a;
    const through=at(point).filter(e=>e.i<=1);
    lane=through.length===2?through.find(e=>e!==lane):null
   }
  }
 }
 for(let r of raw){
  if(unpaved.has(r))r.dirt=true;
  let s=r.split.sort((x,y)=>dist(x,r.a)-dist(y,r.a));
  for(let [a,b]of runs(s)){let u=id(a),v=id(b);if(u===v||nodes[u].e.some(e=>e.to===v))continue;
  let e={u,v,a,b,i:r.i,w:dist(a,b),id:edges.length};if(r.dirt)e.dirt=true;nodes[u].e.push({...e,to:v});nodes[v].e.push({...e,to:u});edges.push(e)}
 }
 markSites(p,edges);
 for(const n of nodes)for(const link of n.e){
  const e=edges[link.id];
  if(e.site){link.site=e.site;link.inside=e.inside;link.sites=e.sites}
 }
 p.trusses=trusses.filter(t=>t.underpass);
 for(const b of p.trusses){
   b.upper=edges.filter(e=>e.i===0&&dist(project(b.underpass,e.a,e.b),b.underpass)<.35).map(e=>e.id);
   b.lower=edges.filter(e=>e.i!==0&&dist(project(b.underpass,e.a,e.b),b.underpass)<10).map(e=>e.id);
 }
 p.nodesList=nodes;p.edges=edges;p.raw=raw;p.rails=rails.sort((a,b)=>dot(axis(p),sub(a,b)));p.wet=wet;
 p.gids=p.gates.map(id);p.yids=p.yards.map(id);
 let stack=[p.gids[0]],seen=new Set();while(stack.length){let k=stack.pop();if(seen.has(k))continue;seen.add(k);stack.push(...nodes[k].e.map(e=>e.to))}
 p.disconnected=nodes.filter(n=>!seen.has(n.i));p.cycles=edges.length-nodes.length+1;
 if(G.Atlas)G.Atlas.populate(p);
 return p;
}
G.Geo={height,add,sub,mul,len,dist,mix,project,intersect,bank,axis,raildist,runs,distanceTo,clipSite,prepare}
})(globalThis);
