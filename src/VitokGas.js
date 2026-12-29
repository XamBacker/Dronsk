/* Dronsk. Above-ground distribution mains. Stations are metres along the
 * property line, independent of the historical alignment on the paper map. */
(function(G){
'use strict';
const {min,max,cos,sin,ceil,abs,PI}=Math;
const routes=[
 // Works entrance, east bank and the market street.
 [[722.42,171],[722.42,241.4],[678,229.9],[670.3,304],[671.6,340],[664,397.9],[615,382.4],[576,381.8],[513,374.8]],
 // Upper village and the terraces along the north approach.
 [[0,205],[62,214.5],[120,215.5],[170,222.6],[194,192],[194,151],[165,147],[174,111],[158,25]],
 // The riverside gardens and southern neighbourhood.
 [[71,491],[102,510],[135,547],[164,563],[180.5,563],[181,659],[80,695],[55.2,622.6],[90,597.7],[118.5,546],[104.2,527]]
];
// Each pair is a riser and a downcomer, never two separate cut-off runs.
// Street crossings are high enough for trucks, private gates are lower.
const crossings=[
 [[23.34,38.66,'works'],[78,89],[114,128.8],[155.4,162,'gate'],[216.5,233.5],[254,260.5,'gate'],[294,300,'gate'],[331,341.5],[356.8,367.4]],
 [[75,81.4,'gate'],[116,127],[145.3,151.8,'gate'],[194,203.5],[236,250],[266.3,273,'gate'],[290,306.2],[342,348.5,'gate'],[368,374.5,'gate']],
 [[44,50.4,'gate'],[76.6,87],[118.4,130.3],[174,180.8,'gate'],[201.8,215.4],[229.6,241],[264.5,275.6],[322.4,333.4],[400.2,406.5,'gate'],[441.7,448,'gate'],[489,495.3,'gate']]
];
function build(p,m,world,ctx,T){
 const {axis,xy,vector,block,well,lines,reservations,append}=T;
 const {floor,utilityRoom,roadNear}=ctx;
 const mainGate=reservations.find(g=>g.kind==='gas'&&g.site==='works');
 // Yellow pipe posts with a tapered footing and a welded crosshead.
 function post(q,u,y,large){
  const [x,z]=q,h=floor(x,z),r=large?.107:.081,R=large?.34:.27;
  const corners=(height,w)=>[[-w,-w],[w,-w],[w,w],[-w,w]].map(([a,b])=>{
   const v=xy(q,u,a,b);return [v[0],height,v[1]]
  });
  const a=corners(h-.09,R),b=corners(h+(large?.57:.42),.134);
  const old=m.near;m.near=false;
  for(let i=0;i<4;i++){const j=(i+1)%4;m.quad(a[i],a[j],b[j],b[i],i%2?'#a29b88':'#888578')}
  m.quad(...b,'#b4ad97');
  const ring=Array.from({length:6},(_,i)=>[x+r*cos(i*PI/3),z+r*sin(i*PI/3)]);
  const shade=['#ba8b33','#d6a839','#e6ba4d','#e3b94f','#d5a840','#ad8132'];
  for(let i=0;i<6;i++){
   const [X,Z]=ring[i],[A,B]=ring[(i+1)%6];
   m.quad([X,h+.32,Z],[A,h+.32,B],[A,y-.105,B],[X,y-.105,Z],shade[i])
  }
  world.solid(x,(h+y)*.5,z,r*2,y-h,r*2,'Газовая опора',u);
  world.solid(x,h+.16,z,R*1.6,.37,R*1.6,'Фундамент',u);
  m.near=true;
  block(q,u,y-.15,.19,.084,.395,'#795539');
  if(large)block(q,u,h+.59,.22,.115,.22,'#81593a');
  m.near=old
 }
 for(const [k,path] of routes.entries()){
  const line=lines[k][0],D=[0],socks=[],points=[];
  for(let i=1;i<path.length;i++)D.push(D[i-1]+Geo.dist(path[i-1],path[i]));
  const end=D.at(-1),at=t=>{
   const i=D.findIndex((d,i)=>i&&d>=t-1e-6);
   return Geo.mix(path[i-1],path[i],(t-D[i-1])/(D[i]-D[i-1]))
  };
  const corners=(a,b)=>D.filter(t=>t>a+.001&&t<b-.001);
  const vec=(d,y)=>vector(at(d),y);
  function mount(t,y,large){
   const q=at(t),u=axis(at(t-.1),at(t+.1));
   post(q,u,y,large);
   socks.push(vector(q,y))
  }
  // Grade each span independently to keep it above fences. The low portions
  // before and after a hill need not be at the same elevation.
  function run(a,b){
   const knots=[a,...corners(a,b),b],steps=[a];
   for(let i=1;i<knots.length;i++){
    const l=knots[i-1],r=knots[i],n=ceil((r-l)/10);
    for(let j=1;j<=n;j++)steps.push(l+(r-l)*j/n)
   }
   const Y=steps.map(t=>floor(...at(t))+2.69);
   for(let i=1;i<steps.length;i++)Y[i]=max(Y[i],Y[i-1]-.046*(steps[i]-steps[i-1]));
   for(let i=steps.length-2;i>=0;i--)Y[i]=max(Y[i],Y[i+1]-.046*(steps[i+1]-steps[i]));
   for(let i=0;i<steps.length;i++)points.push(vec(steps[i],Y[i]));
   const n=max(1,ceil((b-a-2.8)/7.4));
   let last=a-3;
   for(let i=0;i<=n;i++){
    let t=a+1.4+(b-a-2.8)*i/n;
    for(const delta of [0,.5,-.5,1,-1,1.5,-1.5,2,-2,2.5,-2.5,3,-3]){
     const d=t+delta;
     if(d<a+.72||d>b-.72||d-last<3||knots.some(v=>abs(v-d)<.64))continue;
     const q=at(d);
     if(roadNear(q,.79)||!utilityRoom(q,.36,floor(...q)))continue;
     const j=steps.findIndex(s=>s>=d);
     mount(d,Y[j-1]+(Y[j]-Y[j-1])*(d-steps[j-1])/(steps[j]-steps[j-1]),false);
     last=d;break
    }
   }
  }
  well(path[0],axis(path[0],path[1]),true);
  points.push(vec(0,floor(...path[0])-1.35));
  let prev=0;
  for(const [a,b,kind] of crossings[k]){
   run(prev,a);
   const privateGate=kind==='gate',industrial=kind==='works'?mainGate:null;
   let ground=-Infinity;
   for(let t=a;t<b+.99;t++)ground=max(ground,floor(...at(min(t,b))));
   const high=ground+(industrial?6.49:privateGate?4.71:6.19);
   const half=(b-a)*.5;
   world.portals.push({kind:'gas',industrial,lineID:k,start:at(a),end:at(b),high,left:-half,right:half,privateGate});
   for(const t of [a,...corners(a,b),b])points.push(vec(t,high));
   if(!privateGate&&b-a>11.5)for(const d of [a+.98,b-.98]){
    const q=at(d);
    if(!roadNear(q,.79)&&utilityRoom(q,.36,floor(...q)))mount(d,high,true)
   }
   prev=b
  }
  run(prev,end);
  points.push(vec(end,floor(...path.at(-1))-1.35));
  well(path.at(-1),axis(path.at(-2),path.at(-1)),true);
  append(line,points,'distribution');
  line.sections.at(-1).supports=socks;
  // Road-front sheets behind the posts. Deliberate gaps preserve the
  // pedestrian entrances and each driveway below a raised portal.
  function frontage(a,b,side,shade){
   const u=axis(at(a),at(b)),n=ceil((b-a)/2.69),step=(b-a)/n,
    pos=t=>xy(at(t),u,0,.53*side);
   const colors=['#756555','#647572','#737470','#69644f','#65584d'];
   const h=1.48+shade*.073;
   let joined=false;
   for(let i=0;i<n;i++){
    const t=a+step*i,A=pos(t),B=pos(t+step),mid=pos(t+.5*step);
    const lo=floor(...A),hi=floor(...B);
    if(abs(lo-hi)>.37||roadNear(mid,.83+step*.5)||
     G.VitokStarts?.clear(p,...mid,1+step*.5)===false||
     ![0,.25,.5,.75,1].every(f=>{
      const q=pos(t+f*step);
      return utilityRoom(q,.36,floor(...q))
     })){joined=false;continue}
    const pnt=(t,y)=>[A[0]+t*(B[0]-A[0]),lo+t*(hi-lo)+y,A[1]+t*(B[1]-A[1])];
    const y=h+(i%3)*.035;
    m.near=false;
    m.quad(pnt(0,-.08),pnt(1,-.08),pnt(1,y),pnt(0,y),colors[shade]);
    const L=min(lo,hi)-.08,H=max(lo,hi)+y;
    world.solid(mid[0],(H+L)*.5,mid[1],step,H-L,.094,'Ограда',u);
    m.near=true;
    for(let j=joined?1:0;j<=1;j++){
     const [x,z]=j?B:A,Y=j?hi:lo;
     m.box(x,Y+h*.5,z,.106,h+.28,.127,'#5b5149',u)
    }
    const count=shade%2?7:4;
    for(let j=1;j<count;j++){
     const f=j/count,pt=pnt(f,.01),s=xy([pt[0],pt[2]],u,.024,-.027*side);
     m.quad(pt,[s[0],pt[1],s[1]],[s[0],pt[1]+y-.015,s[1]],pnt(f,y),'#423f38')
    }
    m.near=false;
    joined=true
   }
  }
  const lots=[
   [[96,106,1,1],[108,113,1,2],[134,145,1,0],[147,154,1,2],[163,171,1,1],[173,186,1,1],[246,253,1,2],[262,276,1,3],[301,312,1,3],[321,327,1,1]],
   [[63,73,-1,3],[83,95,-1,1],[97,109,-1,2],[128,142,-1,0],[153,164,-1,1],[174,185,-1,4],[218,231,-1,0],[254,265,1,2],[322,339,-1,4],[350,365,-1,1],[376,382,-1,2]],
   [[37,42,-1,1],[51,61,-1,0],[89,97,-1,3],[99,109,-1,3],[155,167,1,2],[183,191,1,1],[247,260,1,4],[289,301,1,0],[386,397,-1,1],[427,440,-1,2],[449,456,-1,4],[472,485,-1,2],[496,507,-1,1]]
  ];
  for(const lot of lots[k])frontage(...lot)
 }
}
G.VitokGas={build,routes}
})(globalThis);
