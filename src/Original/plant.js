// Distinctive skyline and enclosed industrial yards on either side of the
// eastern service lane. Pads are blended into the terrain before streets bake.
(function(G){
'use strict';
const {sin,cos,hypot,PI,abs,sqrt}=Math;
// Local industrial plan. Scale its buildings, openings, footprints and
// collision volumes together. Terrain paint uses height for layer ordering.
const scale=1.2,ox=236,oz=-113;
const X=x=>ox+scale*(x-ox), Z=z=>oz+scale*(z-oz);
const unX=x=>ox+(x-ox)/scale;
const placement=a=>{
  const b={...a,x:X(a.x),z:Z(a.z)};
  for(const k of ['r','w','d','h'])if(a[k]!==undefined)b[k]=a[k]*scale;
  return b;
};
function scaled(mesh,map){
  function layer(base,ground){
    const out=Object.create(base);
    const pt=v=>[X(v[0]),ground?v[1]:v[1]*scale,Z(v[2])];
    out.face=(a,b,c,d,col)=>base.face(pt(a),pt(b),pt(c),d?pt(d):null,col);
    return out;
  }
  const m=layer(mesh,false);m.surface=layer(mesh.surface,true);
  const world={
    solid:(x,y,z,w,h,d,...rest)=>map.solid(X(x),scale*y,Z(z),w*scale,h*scale,d*scale,...rest),
    line:(x,y,z,u,v,t,r,tag)=>map.line(X(x),scale*y,Z(z),X(u),scale*v,Z(t),scale*r,tag),
    fire:(x,y,z,size=1)=>map.fire(X(x),y*scale,Z(z),size*scale)
  };
  return [m,world];
}
const ids=[35,109,143,178,175];
const towers=[
  {x:237,z:-132,r:13.6,h:36,breach:0},
  {x:269,z:-132,r:11.5,h:29,breach:0}
];
const stacks=[
  {x:232,z:-159,r:3.1,h:56},
  {x:243,z:-154,r:2.05,h:40},
  {x:264,z:-150,r:1.47,h:21},
  {x:263,z:-56,r:2.62,h:44},
  {x:276,z:-56,r:1.35,h:26}
];
const halls=[{x:226,z:-80,w:36,d:15,h:12},{x:266,z:-80,w:24,d:13,h:9}];
const tanks=[{x:282,z:-100,r:4.2,h:11},{x:282,z:-89,r:4.25,h:11},{x:282,z:-69,r:3.85,h:8}];
// A shortcut through the broken basins is only a trajectory for traffic.
// It meets the paved service lane between the shells without any signs.
const paths=[
  [[219,-155],[237,-132],[269,-132],[281,-121],[unX(305),-129]],
  [[unX(195),-80],[unX(347),-80]],
  [[254,-172],[254,-126],[249,-102],[249,-60],[250,-47],[266,-47],[281,-52],[unX(347),-52]]
];
const routes=paths.map(nodes=>Race.path(nodes.map(([x,z])=>[X(x),Z(z)]),false,5.6*scale));
const shortcut=routes[0];
// These two secondary streets cross the interior of the city. Share their
// existing curves with traffic so both approaches stay on the same axis.
const hangars=[[8,390,16,20],[13,177,15,18]].map(([street,s,w,d])=>{
  const route=Race.streets[street],p={};
  route.sample(p,s);
  return {...p,street,s,w:w*scale,d:d*scale,route};
});
const transit=routes.concat(hangars.map(a=>a.route));
// Keep the outdoor loading pads at the eastern fence open for turning.
const loading=[{x:326,z:Z(-80),w:16*scale,d:20*scale,yaw:PI/2},
               {x:327,z:Z(-52),w:15*scale,d:18*scale,yaw:PI/2}];
const pads=[
  {x:251,z:-132,w:63,d:32},{x:268,z:-61,w:28,d:19},
  {x:255,z:-80,w:92,d:19},{x:247,z:-105,w:78,d:3},
  {x:262,z:-51,w:31,d:11}
].map(a=>({...a,yaw:0}));
const reserves=[...[...towers,...stacks,...tanks,...halls].map(({x,z,r,w,d})=>({x,z,r:r?r+2:hypot(w,d)/2+1})),
  {x:220,z:-123,r:9},{x:227,z:-151,r:9},{x:253,z:-120,r:8},{x:271,z:-115,r:7},
  {x:253,z:-91,r:7},{x:230,z:-63,r:9},{x:260,z:-63,r:8},{x:282,z:-114,r:7}];
const allocation=reserves.map(placement);
for(const road of routes)for(let s=0;s<road.length+4;s+=4){
  const pt={};road.sample(pt,s);allocation.push({x:pt.x,z:pt.z,r:road===shortcut?4.7:5.2});
}
function build(mesh,map){
  const [m,world]=scaled(mesh,map);
  let seed=73601;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const twoPi=2*PI,surface=m.surface,steel='#524b43',rust='#7d5039',dark='#343331',concrete='#948c7b';
  const pipe=['#a1957b','#816445','#80766c','#8d6652'];
  const wall=['#999184','#a39e8f','#98978d','#9d998e','#9a9488','#a19e92'];
  const rubble=['#674d41','#686055','#86796c','#665d54','#75665c','#a8997b'];
  const pick=a=>a[Math.floor(rnd()*a.length)];
  const beam=(a,b,w,c)=>m.beam(...a,...b,w,c);
  const strut=(a,b,w,c,label)=>{beam(a,b,w,c);world.line(...a,...b,w*.5,label);};
  function block(x,y,z,w,h,d,c,tag){
    m.box(x,y,z,w,h,d,c);
    if(tag)world.solid(x,y,z,w,h,d,tag);
  }
  function apron(x,z,w,d){
    surface.flat(x,.024,z,w,d,'#65625a');
    for(let i=0;i<32;i++){
      const u=x+(rnd()-.5)*(w-2),v=z+(rnd()-.5)*(d-1);
      surface.flat(u,.0244+i*.00001,v,rnd()*2+.28,rnd()*.77+.25,pick(['#534e45','#58564b','#777064']),rnd()*PI);
    }
    for(let u=-w*.5+4;u<w*.5;u+=4.5)surface.flat(x+u,.025,z,.115,d,'#4d4b44');
  }
  function heap(x,z,scale,n){
    surface.flat(x,.026,z,scale*2,scale*1.6,'#4f473d',rnd());
    for(let i=0;i<n;i++){
      const a=i*2.39,d=sqrt(i/n),r=scale*(.32-.21*d)*(.7+.6*rnd());
      const u=x+cos(a)*scale*d,v=z+sin(a)*scale*d;
      m.rock(u,Math.max(.055,.54*(1-d)*scale-r*.3),v,r*1.3,r,r*.81,pick(rubble),4,a);
    }
    world.line(x,0,z,x,.23*scale,z,.4*scale,'Обломки');
  }
  function band(x,z,y,h,r,top,c,n=12,cap=false){
    const p=(j,y,r)=>[x+sin(twoPi*j/n)*r,y,z+cos(twoPi*j/n)*r];
    for(let i=0;i<n;i++){
      const a=p(i,y+h,top),b=p(i+1,y+h,top);
      m.quad(p(i,y,r),p(i+1,y,r),b,a,c);
      if(cap)m.tri(a,b,[x,y+h,z],cap);
    }
  }
  // The concrete bearings, safety paint and glowing strips correspond
  // to actual openings. No hidden collision plane crosses the road.
  function portal(x,z,sign,clear,half,label){
    const edge=half+.275;
    for(const s of [-1,1]){
      const Z=z+s*edge;
      block(x,clear*.5,Z,.63,clear,.55,concrete,label);
      block(x,.93,Z,.72,1.86,.64,'#3b3a31',label);
      for(const face of [-1,1]){
        const X=x+face*.366;
        for(let j=0;j<4;j++){
          const y=.12+j*.42;
          m.quad([X,y,Z-.31],[X,y+.22,Z-.31],[X,y+.42,Z+.31],[X,y+.2,Z+.31],'#dfae4b');
        }
        m.box(X,clear-.74,Z,.065,.51,.22,'#efe0ab');
      }
    }
    block(x,clear+.25,z,.77,.5,2*half+1.24,steel,label);
    for(let j=-1;j<2;j++){
      block(x+sign*.44,clear+.23,z+j*1.94,.18,.23,1.26,'#343234');
      block(x+sign*.555,clear+.23,z+j*1.94,.07,.111,1.04,'#ffe9b0');
    }
  }
  function tower({x,z,r,h,breach},index){
    const n=28,levels=12,step=twoPi/n;
    const ring=(i,y,rad)=>[x+sin(i*step+breach)*rad,y,z+cos(i*step+breach)*rad];
    // Profile of the shell. The throat sits above its mid-height.
    const radius=t=>r*.558*sqrt(1+4.78*(t-.684)**2);
    const vertex=(i,k,thickness=0)=>{
      const t=k/levels,s=Math.sin(i*step*9+k*14.23);
      return ring(i+.12*s,4.2+t*(h-4.2)+.32*sin(i*step*7-k*13.44)*sin(t*PI),radius(t)-thickness);
    };
    const f=(i,k)=>vertex(i,k),g=(i,k)=>vertex(i,k,.35);
    // Tiny torn bars use two crossed strips rather than capped beams.
    function bar(a,b,col){
      const offset=(p,d)=>[p[0]+d,p[1],p[2]+d];
      const other=(p,d)=>[p[0]-d,p[1]+d,p[2]+d];
      const w=.026;
      m.quad(offset(a,-w),offset(a,w),offset(b,w),offset(b,-w),col);
      m.quad(other(a,-w),other(a,w),other(b,w),other(b,-w),col);
    }
    // Panel numbers around the two surviving rims. The outer breaches are
    // offset by several bays, so a car has to turn inside each basin.
    const breaks=index?[3.7,21]:[7,17];
    const dist=i=>{
      const mid=(i+n+.5)%n;
      return Math.min(abs(mid-breaks[0]),abs(mid-breaks[1]));
    };
    const aisle=i=>dist(i)<2.1;
    const gap=(i,k)=>{
      const j=((i+42)%n)-14;
      if(k>=levels||k<0||k===0&&aisle(i))return true;
      if(k===1&&dist(i)<.95&&sin((i+n)%n*5+index)<.65)return true;
      if(index===0){
        // Keep the high pair separate from the collapsed walls below.
        const v=Math.abs(((i+35)%14)-6.5);
        return (v<2&&k>=3&&k<=6)||(v<3&&k>=4&&k<=5)||
          (j>1&&j<7&&k>=[11,10,9,10,11][j-2]);
      }
      return (j>=-3&&j<=3&&k>=[11,9,10,8,7,9,11][j+3])||
        ((j-3.5)**2+1.5*(k-4)**2<4.2)||((j+9)**2+(k-6)**2<2.6);
    };
    // Torn edges of the sediment bed. Ground stains are irregular fans,
    // baked with the coarse soil material. No concrete apron crosses a gap.
    const dirt=i=>ring(i,.021,r+sin(i*step*9)*.95);
    for(let i=0;i<n;i++){
      surface.tri([x,.021,z],dirt(i),dirt(i+1),'#64594c');
      const a=ring(i,.022,r*(.27+.54*rnd()));
      surface.flat(...a,.42+2.6*rnd(),.5+3.1*rnd(),pick(rubble),PI*rnd());
    }
    // Uneven pools of standing water and collapsed concrete interrupt the
    // original circular floor. The two remaining shelves follow the rim.
    const banks=index?[[24,[8,6.8,5.3,4.2,4.2]],[7,[10,7,5.7,4.8,5.2,4.1,4.3,4.6,4.5,5.6,6.8,8.5]]]:
      [[20,[11,8.6,6.6,5.2,4.9,4.5,4,4.5,4.2,4.6,5.8,7.8,11]],[10,[10.4,8.4,7.8,8.12,10.65]]];
    for(const [start,depth] of banks)for(let k=1;k<depth.length;k++){
      const i=start+k,u=depth[k-1],v=depth[k];
      const a=ring(i-1,.37,u),b=ring(i,.37,v),c=ring(i,.37,r),d=ring(i-1,.37,r);
      m.quad(a,b,c,d,k%4?'#383c38':'#42443f');
      m.quad(a,b,ring(i,-.18,v),ring(i-1,-.18,u),'#686459');
      const middle=.5*(u+v),h=.51+.29*rnd();
      const p=ring(i-.5,.2,(r+middle)*.5);
      world.solid(...p,r*step,.41,r-middle,'Градирня',(i-.5)*step+breach);
      if(k===1)m.quad(d,a,ring(i-1,-.12,u),ring(i-1,-.12,r),'#514e47');
      if(k===depth.length-1)m.quad(b,c,ring(i,-.12,r),ring(i,-.12,v),'#514e47');
      if(k%3===0){
        const p=ring(i-.5,.48,(r+middle)*.5);
        m.rock(...p,1.3,.67,1.89,'#726558',4,i);
      }
      if(k%3!==1){
        const A=ring(i-1,h,u),B=ring(i,h+.25*sin(i),v);
        m.quad(a,b,B,A,'#6a655b');
        m.quad(A,B,ring(i,B[1],v+.44),ring(i-1,h,u+.44),concrete);
        world.line(...a,...B,.25,'Градирня');
      }
    }
    for(let i=0;i<n;i++){
      const a=ring(i,.76,r+.09),b=ring(i+1,.76,r+.09);
      if(!aisle(i)){
        const foot=(j,h,thickness=0)=>ring(j,h,r+.09-thickness);
        m.quad(foot(i,-.25),foot(i+1,-.25),b,a,'#6a6255');
        m.quad(a,b,foot(i+1,.76,.53),foot(i,.76,.53),concrete);
        m.quad(foot(i,.76,.53),foot(i+1,.76,.53),foot(i+1,-.1,.53),foot(i,-.1,.53),'#494238');
        world.solid(...ring(i+.5,.34,r-.17),r*step,.87,.64,'Градирня',(i+.5)*step+breach);
        const end=ring(i+.46,4.3,r*.98);
        strut(a,end,.36,concrete,'Градирня');
        strut(b,end,.36,'#6e6c63','Градирня');
        bandJoint(i);
      }else if(!aisle(i-1)||!aisle(i+1)){
        // Stumps lean towards the opening, mixed with fallen slabs. Use
        // stepped breaks and loose reinforcement instead of gate frames.
        const side=aisle(i+1)?1:-1,j=side>0?i:i+1;
        const A=ring(j,0,r),B=ring(j+.19*side,.86+.48*rnd(),r+.25);
        strut(A,B,.52,'#7a766b','Градирня');
        const P=ring(j-side*.38,0,r-.45);
        heap(P[0],P[2],1.36+(.29*rnd()),11);
        const end=ring(j+.45*side,B[1]+.61,r+.46);
        bar(B,end,rust);
        bar(end,ring(j+.53*side,B[1]+.87,r+.06),steel);
        const crack=ring(j+.22*side,3.54,r+.21);
        const base=ring(j,3.8,r*1.025),peak=ring(j,4.47,r*1.025);
        m.tri(base,peak,crack,'#756e64');
        m.tri(peak,f(j,1),crack,'#6e645c');
        m.tri(f(j,1),g(j,1),crack,concrete);
      }
      if(!gap(i,levels-1)){
        const a=vertex(i+.42,levels,-.12),b=vertex(i+.56,levels,-.13),c=vertex(i+.49,levels-1.6,-.13);
        m.tri(a,b,c,'#655d53');
      }
      for(let k=0;k<levels;k++){
        if(gap(i,k))continue;
        const a=f(i,k),b=f(i+1,k),c=f(i+1,k+1),d=f(i,k+1);
        const A=g(i,k),B=g(i+1,k),C=g(i+1,k+1),D=g(i,k+1);
        const broken=gap(i-1,k)||gap(i+1,k)||(k<levels-1&&gap(i,k+1));
        const col=broken?'#70685c':k>=10?'#817d74':pick(wall);
        m.quad(a,b,c,d,col);
        m.quad(A,B,C,D,'#4c4a43');
        if(gap(i-1,k))m.quad(a,d,D,A,concrete);
        if(gap(i+1,k)){
          m.quad(b,c,C,B,concrete);
          for(let j=1;j<=3;j++){
            const start=vertex(i+1,k+j*.25,.16),end=vertex(i+1.24+.3*sin(7*k+j)**2,k+j*.25-.16,.21);
            bar(start,end,'#57463a');
          }
        }
        if(gap(i,k+1)){
          m.quad(c,d,D,C,concrete);
          if(k===levels-1)beam(c,d,.29,'#605e54');
          else{
            const rebar=f(i+.34,k+1.47);rebar[0]+=.16;
            bar(d,rebar,rust);
          }
        }
        if(gap(i,k-1)){
          m.quad(a,b,B,A,'#545047');
          if(k>0&&k<=2&&aisle(i)){
            const chip=vertex(i+.15+.71*rnd(),k-.23-rnd()*.51,-.034);
            m.tri(a,b,chip,'#786f64');m.tri(b,B,chip,concrete);
            m.tri(A,B,chip,'#4e4b46');m.tri(a,A,chip,'#594e41');
            bar(vertex(i+.42,k,.17),vertex(i+.72,k-.66,.15),rust);
          }else if(k>0)m.tri(a,b,vertex(i+.62,k-.38,.03),'#8f8271');
        }
        if(broken||rnd()<.155){
          const pt=(s,t)=>vertex(i+s,k+t,-.056);
          m.tri(pt(.12,.98),pt(.43,.88),pt(.29,.11),'#7a7163');
        }
        // Per-panel colliders keep the v-shaped breaches hollow.
        const yaw=(i+.5)*step+breach;
        const mid=ring(i+.5,(a[1]+c[1])/2,radius((k+.5)/levels)-.17);
        world.solid(...mid,radius(k/levels)*step,(h-4.2)/levels,
          .38+abs(radius(k/levels)-radius((k+1)/levels)),'Градирня',yaw);
      }
    }
    function bandJoint(i){
      m.quad(ring(i,3.8,r*1.025),ring(i+1,3.8,r*1.025),ring(i+1,4.47,r*1.025),ring(i,4.47,r*1.025),'#5f5a4f');
    }
    const p=ring(index?8:21,0,r-.9);heap(p[0],p[2],2.75,22);
    // Detached braces lie across the old water line, well clear of the breach.
    const sector=index?12:24;
    strut(ring(sector-2,.66,r-.5),ring(sector+1,1.06,5.75),.62,'#918777','Градирня');
    strut(ring(sector+2,3.51,r-.14),ring(sector-1,.73,6.35),.47,'#645f58','Градирня');
  }
  function stack({x,z,r,h},index){
    const n=14,stone='#807668';
    const R=y=>r*(1-.46*y/h);
    apron(x,z,2*r+2.6,2*r+2.6);
    band(x,z,-.65,2,r+.5,r+.5,stone,n,steel);
    const bands=12;
    for(let k=0;k<bands;k++){
      const y=h*k/bands,next=h*(k+1)/bands;
      const col=k===bands-1?'#483b34':k>3&&k%2?'#bfb5a0':k===0?'#523f35':'#9a5444';
      band(x,z,y,next-y,R(y),R(next),col,n);
      world.line(x,y+R(y)*.5,z,x,next-R(next)*.5,z,(R(y)+R(next))*.5,'Дымовая труба');
      if(k%3===0)band(x,z,y,.21,R(y)+.06,R(y)+.06,steel,n);
    }
    band(x,z,h-.8,.9,R(h)+.12,R(h)+.12,dark,n,'#1b1919');
    const ray=(y,a,d=0)=>[x+sin(a)*(R(y)+d),y,z+cos(a)*(R(y)+d)];
    for(let i=0;i<10;i++){
      const a=twoPi*(i+.1)/10,y=h*(.75+.25*rnd());
      m.tri(ray(y,a,.08),ray(y,a+.25,.08),ray(y-6,a+.11,.08),'#59453b');
    }
    // Inspection walks follow the taper, with sections of railing torn off.
    for(const t of [.5,.83]){
      const y=h*t;
      for(let j=0;j<n;j++){
        const a=j*twoPi/n,b=(j+1)*twoPi/n;
        m.quad(ray(y,a,-.02),ray(y,a,.66),ray(y,b,.66),ray(y,b,-.02),steel);
        m.quad(ray(y,a,.66),ray(y-.2,a,.66),ray(y-.2,b,.66),ray(y,b,.66),rust);
        if(j===index||j===index+1)continue;
        beam(ray(y,a,.59),ray(y+.86,a,.6),.055,steel);
        beam(ray(y+.86,a,.6),ray(y+.86,b,.6),.054,steel);
      }
    }
    const a=2.2+index*.8;
    for(const sign of [-1,1])beam(ray(.36,a+sign*.34/r,.16),ray(h-.4,a+sign*.34/r,.16),.075,rust);
    for(let y=1;y<h;y+=.85)
      m.quad(ray(y,a-.34/r,.16),ray(y,a+.34/r,.16),ray(y+.06,a+.34/r,.16),ray(y+.06,a-.34/r,.16),steel);
  }
  function tank({x,z,r,h},index){
    const c=['#8c8a7b','#8e6352','#747672'][index];
    apron(x,z,r*2+2,r*2+2);
    band(x,z,-.5,1.1,r+.3,r+.3,'#696256',16,steel);
    band(x,z,.6,h-.6,r,r,c,16);
    for(let i=1;i<5;i++)band(x,z,i*h/5,.16,r+.06,r+.06,i===4?'#b59e68':steel,16);
    band(x,z,h,.9,r,r*.18,steel,16,dark);
    band(x,z,h+.8,.7,r*.13,r*.13,rust,8,dark);
    world.line(x,r*.72,z,x,h-r*.8,z,r,'Резервуар');
    for(let i=0;i<16;i++){
      const p=(j,y,f)=>[x+sin(j*PI/8)*(r+f),y,z+cos(j*PI/8)*(r+f)];
      if(i!==index){
        beam(p(i,h,.01),p(i,h+.76,.01),.05,steel);
        beam(p(i,h+.76,.01),p(i+1,h+.76,.01),.05,steel);
      }
      m.tri(p(i,h,.09),p(i+.3,h,.09),p(i+.18,h-rnd()*h*.74,.09),i%3?rust:steel);
    }
    for(const s of [-1,1])beam([x-r-.2,.2,z+s*.24],[x-r-.2,h+.75,z+s*.24],.07,steel);
    for(let y=.4;y<h+.75;y+=.57)beam([x-r-.21,y,z-.24],[x-r-.21,y,z+.24],.043,steel);
  }
  function hall({x,z,w,d,h},index){
    const n=w/6,front=z+d*.5,back=z-d*.5,left=x-w*.5,right=x+w*.5;
    const label='Цех',masonry=index?'#736359':'#8c604b',bay=index?2:1,fall=index?0:4;
    apron(x,z,w+7,d+8);
    for(const s of [-1,1]){
      const width=d/2-3.7;
      block(x,.04,z+s*(3.7+width*.5),w,.16,width,'#4e4b46');
      block(x,.15,z+s*3.74,w,.31,.29,concrete,label);
      for(let j=0;j<w/6;j++){
        const X=left+3+j*6;
        block(X,h-.69,z+s*2.7,2.52,.17,.5,'#464039');
        block(X,h-.81,z+s*2.7,2.24,.11,.43,j===2?'#564e42':'#fae7ad');
      }
    }
    // Open lattice trusses. The roof and a section of the south wall have
    // fallen away, leaving an opening from the yard into the factory nave.
    for(let i=0;i<=n;i++){
      const u=left+6*i;
      for(const v of [front,back]){
        block(u,h/2,v,.49,h,.52,concrete,label);
        block(u,.65,v,.76,1.3,.73,'#675d4f');
      }
      const top=k=>h+1.88*(1-abs(k-3)/3),v=k=>back+d*k/6;
      strut([u,h-.3,back],[u,h-.3,front],.22,steel,label);
      for(let j=0;j<6;j++){
        beam([u,top(j),v(j)],[u,top(j+1),v(j+1)],.2,steel);
        beam([u,j%2?h-.3:top(j),v(j)],[u,j%2?top(j+1):h-.3,v(j+1)],.117,rust);
      }
      if(i===n)continue;
      for(const side of [-1,1]){
        const end=z+d*side*.5;
        if(side===1&&i===bay){
          // Bent loading roller door.
          block(u+3,h*.75,end,5.75,h*.5,.31,masonry,label);
          for(let j=0;j<4;j++)block(u+3,h*.5+.35*j,end+.32,5.51,.31,.14,j%2?steel:'#645b4c');
          block(u+3,h*.5+1.48,end+.72,5.87,.13,1.64,'#565245',label);
        }else if(side===1&&i===fall){
          heap(u+3,end-.48,3.15,32);
          for(let j=0;j<6;j++){
            const height=1.63+rnd()*2;
            block(u+j+.5,height*.5,end,.99,height,.31,masonry,label);
          }
        }else{
          block(u+3,h*.49,end,5.65,h*.98,.31,masonry,label);
          // Banks of factory glass with dark, broken and empty panes.
          const plane=end+side*.17;
          const pane=(a,b,c,t,off,col)=>m.quad([a,b,plane+side*off],[c,b,plane+side*off],[c,t,plane+side*off],[a,t,plane+side*off],col);
          pane(u+.46,h*.36,u+5.54,h*.905,0,'#2d302f');
          for(let l=0;l<4;l++)for(let j=0;j<4;j++){
            const s=u+.53+l*1.25,t=h*(.37+.132*j);
            if(rnd()<.2)continue;
            const c=pick(['#3f4948','#55615f','#606660','#474e4c','#68716d']);
            if(rnd()<.23)m.tri([s,t,plane+side*.035],[s+1.16,t,plane+side*.035],[s,t+h*.12,plane+side*.035],c);
            else pane(s,t,s+1.16,t+h*.12,.035,c);
          }
          block(u+3,h*.36,end+side*.22,5.2,.11,.52,'#979282');
          for(let j=0;j<2;j++)pane(u+.25,h*.13+j*.34,u+5.7,h*.13+j*.34+.13,.023,'#564435');
        }
        // Torn corrugated sheets alternate with open sections.
        const torn=i===fall&&side===1,part=i===fall-1&&side===1;
        if(torn){
          strut([u,h,end],[u+2,h-2.9,end-.37],.2,rust,label);
          m.quad([u,h,end],[u+2,h-2.9,end-.37],[u+2.9,h-3.4,z+1],[u,h+1.88,z],steel);
        }else{
          const width=part?4:6;
          world.solid(u+width*.5,h+.75,z+side*d*.25,width,1.9,d/2,label);
          for(let k=0;k<width;k++){
            const q=u+k,top=h+1.96,bottom=h+.12;
            const c=pick(['#6d6c68','#646665','#5d5e59','#656361']);
            m.quad([q,top,z],[q+1,top,z],[q+1,bottom,end+side*.33],[q,bottom,end+side*.33],c);
          }
          if(!part)block(u+3,h-.03,end+side*.34,6,.31,.26,steel);
        }
      }
    }
    // Side gables and sliding service doors.
    for(const s of [-1,1]){
      const u=x+s*w*.5;
      const clear=6.1,b=3.45;
      for(const sign of [-1,1]){
        const width=d*.5-b;
        block(u,h*.5,z+sign*(b+width*.5),.35,h,width,masonry,label);
        for(let j=0;j<4;j++){
          const Z=z+sign*(5.2+.22*j);
          block(u+s*.28,2.9,Z,.24,5.8,.22,j%2?'#434a47':'#515f55');
        }
        for(const Y of [1,4])block(u+s*.45,Y,z+sign*5.55,.13,.16,1.31,rust);
      }
      block(u,(h+clear)*.5,z,.35,h-clear,2*b,masonry,label);
      portal(u,z,s,clear,b-.32,label);
      m.tri([u,h,back],[u,h,front],[u,h+1.9,z],steel);
    }
    const fire=left+fall*6+3;
    heap(fire,front+2.12,2.8,28);
    addBuilding.fragments(mesh,map,[X(fire+(index?3:-3)),0,Z(front+1.8)],0,masonry,concrete,steel,'sheet',scale);
    if(!index)world.fire(fire,1.2,front+1.65,1.22);
    for(let j=0;j<3;j++){
      const u=left+2.8+j*4;
      block(u,h+2.05,z,1.65,.53,1.87,'#4a4b46');
      band(u,z,h+2.28,.9,.68,.5,'#625f55',8,dark);
    }
  }
  // Bundle centre lines are authored in elevation. Offsetting a common
  // section keeps all parallel tubes seated on their rack through each elbow.
  function rack(alongX,axis,profile,radii,pillars){
    const gap=.19,width=radii.reduce((s,r)=>s+2*r+gap,.25);
    const point=(s,h,o)=>{
      const x=alongX?s:axis+o,z=alongX?axis+o:s;
      return [x,h-Terrain.level(X(x),Z(z))/scale,z];
    };
    let side=-width*.5+.125;
    const label='Трубопровод';
    for(const [index,r] of radii.entries()){
      const offset=side+r+gap*.5;
      side+=2*r+gap;
      const shape=[profile[0]],n=7,col=pipe[index%pipe.length];
      for(let i=1;i<profile.length-1;i++){
        const [u,v]=profile[i];
        const control=([x,y])=>{
          const k=Math.min(.36,1.26/hypot(x-u,y-v));
          return [u+k*(x-u),v+k*(y-v)];
        };
        const a=control(profile[i-1]),b=control(profile[i+1]);
        for(let j=0;j<=3;j++){
          const t=j/3,l=1-t;
          shape.push([l*l*a[0]+2*l*t*u+t*t*b[0],l*l*a[1]+2*l*t*v+t*t*b[1]]);
        }
      }
      shape.push(profile[profile.length-1]);
      let prev,center;
      for(let i=0;i<shape.length;i++){
        const [u,v]=shape[i],a=shape[i-1]||shape[i],b=shape[i+1]||shape[i];
        const ds=b[0]-a[0],dy=b[1]-a[1],len=hypot(ds,dy),c=ds/len,s=dy/len;
        const ring=(x,y,radius)=>Array.from({length:n},(_,k)=>{
          const phi=twoPi*k/n,t=radius*sin(phi);
          return point(x-s*t,y+c*t,offset+radius*cos(phi));
        });
        function join(f,g,color){
          for(let k=0;k<n;k++){
            const l=(k+1)%n;
            m.quad(f[k],f[l],g[l],g[k],color);
          }
        }
        const next=ring(u,v,r),p=point(u,v,offset);
        if(prev){
          join(prev,next,col);
          const span=hypot(u-a[0],v-a[1]);
          // Subdivide the collision path where the ground falls away.
          let last=center;
          for(let j=1,N=Math.ceil(span/2.5);j<=N;j++){
            const q=point(a[0]+(u-a[0])*j/N,a[1]+(v-a[1])*j/N,offset);
            world.line(...last,...q,r,label);last=q;
          }
          if(span>4.6){
            const x=(u+a[0])/2,y=(v+a[1])/2;
            join(ring(x-c*.094,y-s*.094,r+.052),ring(x+c*.094,y+s*.094,r+.052),steel);
          }
        }
        prev=next;center=p;
      }
    }
    const R=Math.max(...radii);
    if(!alongX&&profile.length===6){
      const [l,h]=profile[2],[r]=profile[3],n=7;
      const pos=(k,up,edge)=>point(l+(r-l)*k/n,h+up,edge*(width/2+.065));
      for(const edge of [-1,1]){
        for(const y of [-R-.08,.49])
          strut(pos(0,y,edge),pos(n,y,edge),.114,steel,label);
        for(let j=0;j<n;j++)
          beam(pos(j,j%2?.49:-R-.08,edge),pos(j+1,j%2?-R-.08:.49,edge),.087,rust);
      }
    }
    for(const [s,h] of pillars){
      const cross=h-R-.15,t=width/2-.17;
      for(const sign of [-1,1]){
        const [x,y,z]=point(s,cross,sign*t);
        block(x,.32,z,.71,.64,.71,'#797165','Опора');
        block(x,y/2,z,.24,y,.24,steel,'Опора');
      }
      const a=point(s,cross,-t-.34),b=point(s,cross,t+.34);
      strut(a,b,.31,rust,'Опора');
      if(a[1]>3.5&&b[1]>3.5){
        for(const sign of [-1,1])
          strut(point(s,cross-1.6,t*sign),point(s,cross,t*sign*.12),.125,steel,'Опора');
      }
    }
  }
  towers.forEach(tower);stacks.forEach(stack);tanks.forEach(tank);halls.forEach(hall);
  // High service gallery and its shadow across the lane, low runs along
  // the workshop walls, branches to the chimney bases and storage bank.
  rack(false,237,[[-120,5],[-115,5],[-115,9],[-96,9],[-96,-.7],[-87,-.7]],
    [.66,.54,.31,.23],[[-117,5],[-111.5,9],[-100,9],[-91,-.7]]);
  rack(false,269,[[-120,5.1],[-116,5.1],[-116,7.15],[-92,7.15],[-92,2.1],[-82,2.1]],
    [.45,.39,.26],[[-113,7.15],[-92.4,7.15],[-86,2.1]]);
  rack(true,-114.6,[[218,4.7],[240,4.7],[245,4.7],[245,8.9],[259,8.9],[259,4.7],[283,4.7]],
    [.25,.19,.15],[[221,4.7],[231,4.7],[242,4.7],[247,8.9],[257,8.9],[265,4.7],[280,4.7]]);
  rack(false,218,[[-116,4.7],[-111,4.7],[-111,8.35],[-97,8.35],[-97,-2.5],[-87,-2.5]],
    [.29,.25],[[-114,4.7],[-99,8.35],[-92,-2.5]]);
  rack(true,-94,[[210,-.96],[241,-.96],[241,4.54],[257,4.54],[257,2.35],[267,2.35]],
    [.39,.23,.21],[[213,-.96],[224,-.96],[233,-.96],[240,-.96],[243,4.54],[255,4.54],[260,2.35]]);
  rack(true,-62.5,[[214,-2.16],[236,-2.16],[236,2.3],[242,2.3],[242,6.6],[256,6.6],[256,2.3],[282,2.3]],
    [.47,.33,.31,.19],[[216,-2.16],[225,-2.16],[233,-2.16],[240,2.3],[244,6.6],[254,6.6],[263,2.3],[273,2.3],[280,2.3]]);
  for(const [s,h] of [[214,-2.16],[241,2.3],[256,2.3],[274,2.3]])
    rack(false,s,[[-73,h],[-62.5,h]],[.44,.29],[]);
  rack(false,282,[[-104,1.18],[-87,1.18],[-87,6.65],[-73,6.65],[-73,2.3],[-62,2.3]],
    [.45,.31],[[-93,1.18],[-85,6.65],[-75,6.65],[-65,2.3]]);
  rack(true,-147,[[230,5.5],[247,5.5],[247,10.6],[261,10.6],[261,5.5],[266,5.5]],[.39,.27,.25],[[233,5.5],[243,5.5],[249,10.6],[259,10.6],[264,5.5]]);
  for(const {x,z} of stacks){
    const h=z< -100?5.5:2.3;
    rack(false,x,[[Math.min(z,z< -100?-147:-62.5),h],[Math.max(z,z< -100?-147:-62.5),h]],[.47,.37],[]);
  }
  Factory.detail(m,world,{towers,stacks,tanks,halls});
  for(const a of loading){
    mesh.surface.flat(a.x,.030,a.z,a.w,a.d,'#686358',a.yaw);
    for(let i=-1;i<=1;i++)mesh.surface.flat(a.x,.031,a.z+a.w*i/3,a.d,.09,'#4e4b46');
  }
  // Both service roads now continue past the factory to open loading yards.
  for(const [id,path] of routes.entries()){
    if(path===shortcut)continue;
    const H=.050+id*.002;
    for(const a of path.segments){
      const length=a.length;
      function strip(u,w,h,col){
        mesh.surface.flat(a.x+a.dx*length*.5+a.dz*u*scale,h,a.z+a.dz*length*.5-a.dx*u*scale,w*scale,length+.72,col,a.yaw);
      }
      strip(0,6.93,H,'#665f52');strip(0,5.85,H+.0004,'#474949');
      for(const side of [-1,1]){
        strip(side*1.12,.43,H+.0007,'#3b3c3b');
        strip(side*2.65,.21,H+.001,'#bfac75');
      }
    }
    for(let s=1.5;s<path.length;s+=4.5){
      const p={};path.sample(p,s);
      mesh.surface.flat(p.x,H+.0012,p.z,.18*scale,1.76*scale,'#b4ac90',p.yaw);
    }
  }
  // Flight holds absolute altitude. Account for the slope on both approaches.
  const first=placement(towers[0]),height=Terrain.level(first.x,first.z)+17.5*scale;
  const sight=z=>({x:first.x,y:height-Terrain.level(first.x,z),z});
  const fly={from:sight(Z(-107)),to:sight(Z(-175))};
  map.plant={towers:towers.map(placement),stacks:stacks.map(placement),tanks:tanks.map(placement),
    halls:halls.map(placement),routes,transit,fly,scale};
}
function buildHangars(mesh,map,make){
  const [m,world]=scaled(mesh,map);
  for(const [i,a] of hangars.entries()){
    make(m,world,{x:unX(a.x),z:oz+(a.z-oz)/scale,w:a.w/scale,d:a.d/scale,yaw:a.yaw},i);
  }
}
G.Plant={build,ids,pads:pads.map(placement).concat(loading),loading,reserves:allocation,routes,hangars,
  buildHangars,scale};
})(window);

