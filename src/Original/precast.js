// The relief of each ПО-2 slab is painted once into a two-tile atlas.
// Both eyes use the same mip chain. No per-diamond geometry or draw calls.
(function(G){
'use strict';
const {floor,abs,cos,sin,hypot,min,max,PI}=Math;
const size=512;
function texture(){
  const pixels=new Uint8ClampedArray(size*size*4);
  let seed=12764;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const fract=x=>x-floor(x),sat=x=>min(1,max(0,x));
  for(let tile=0;tile<2;tile++){
    const offset=tile*size*256;
    const mark=new Float32Array(size*256),streak=new Float32Array(size);
    for(let i=0;i<145;i++){
      const origin=rand()*size,w=2+rand()**3*23,value=rand()-.34;
      for(let x=max(0,floor(origin-w));x<min(size,origin+w);x++)streak[x]+=value*(1-abs(x-origin)/w);
    }
    function nick(x,y,k){
      if(x>=0&&x<size&&y>=0&&y<256)mark[floor(x)+floor(y)*size]+=k;
    }
    // Chipped aggregate and thin, branching hairline fractures.
    for(let i=0;i<2100;i++){
      const x=rand()*size,y=rand()*256,r=.38+rand()**10*(tile?3:1.75);
      for(let j=-floor(r);j<=r;j++)for(let u=-floor(r);u<=r;u++)
        if(j*j+u*u<=r*r)nick(x+u,y+j,j<0?19:-28);
    }
    function crack(x,y,t,n,branch){
      for(let i=0;i<n;i++){
        if((i%5)===0)t+=(rand()-.5)*.84;
        const u=(rand()-.5)*.99;
        x+=cos(t)+u;y+=sin(t)-u;
        nick(x,y,-52);nick(x-1,y,16);nick(x+1,y,-16);
        if(branch&&rand()<.026)crack(x,y,t+1.12,26,false);
      }
    }
    if(tile){crack(371,264,-1.47,167,true);crack(93,1,.97,73,true);}
    for(let y=0;y<256;y++)for(let x=0;x<size;x++){
      const id=x+y*size,at=(id+offset)*4;
      const edgeX=min(x,511-x),edgeY=min(y,255-y);
      const noise=rand()+rand()-1;
      const erosion=mark[id]+noise*21;
      const wet=streak[x]*sat((y-109)/146);
      let value=163+erosion-wet*23;
      const edge=min(edgeX-20,y-29,237-y);
      if(edge>0){
        // A square lattice on the diagonal. Each tile has four faces
        // with a light top and a shaded lower slope under overcast light.
        const u=(x-20)*7/471,v=(y-29)*3/208;
        const a=2*fract(u+v)-1,b=2*fract(u-v)-1;
        const d=max(abs(a),abs(b)),upper=abs(a)>abs(b)?a:-b;
        value+=sat((.97-d)*6)*(upper<0?-29:30)+11*(a+b);
        value-=38*sat((d-.93)*14);
        if(edge<4)value-=42-7*edge;
      }else{
        value+=edge>-5?20:edge>-10?-27:0;
        if(edgeY<5||edgeX<6)value-=61;
        if(y<16)value-=22;
      }
      const stain=sat((64-y)/54+streak[x]*.17+noise*.09);
      const oxide=tile?sat((y-60)*.007)*max(0,wet-.39)*17:0;
      value-=26*stain;
      pixels[at]=value+2+oxide;
      pixels[at+1]=value+1+stain*2-oxide*.76;
      pixels[at+2]=value-1-8*stain-oxide;
      pixels[at+3]=255;
    }
  }
  return new Uint8Array(pixels.buffer);
}
const paint=['#f1f3eb','#eae9e2','#f7f6f1','#e0e1dc','#dfd8c9'];
function build(m,world,surface){
  const sections=world.precast=[],lanes=world.plant.routes.flatMap(r=>r.segments);
  const mat=m.material;
  const starts=world.yards.map(p=>({x:p.x,z:p.z,c:cos(p.yaw),s:sin(p.yaw)}));
  // Leave the actual shoulder, the shop entrances and launch strips open.
  function free(x,z){
    if(Race.clearance(x,z)<1.70||Terrain.cut(x,z)<-.035||!Rail.clear(x,z,.8))return false;
    for(const a of lanes){
      const u=x-a.x,v=z-a.z,t=min(a.length,max(0,u*a.dx+v*a.dz));
      if((u-t*a.dx)**2+(v-t*a.dz)**2<5.13**2)return false;
    }
    for(const a of starts){
      const u=x-a.x,v=z-a.z,t=u*a.s+v*a.c;
      if(t>=-2&&t<40&&abs(u*a.c-v*a.s)<2.6)return false;
    }
    for(let y=.12;y<2.71;y+=.4)if(world.hit({x,z,y}))return false;
    return true;
  }
  function span(x,z,X,Z,site){
    const l=hypot(X-x,Z-z),dx=(X-x)/l,dz=(Z-z)/l;
    const n=max(1,Math.round(l/4.15)),w=l/n,a=Math.atan2(-dz,dx);
    let joined=false;
    for(let i=0;i<n;i++){
      const d=(i+.5)*w,u=x+d*dx,v=z+d*dz;
      const key=abs(Math.round(31*u+v*173));
      let clear=true;
      for(let j=-4;j<=4;j++)if(!free(u+j*.125*(w-.61)*dx,v+j*.125*(w-.61)*dz)){clear=false;break;}
      if(!clear){joined=false;continue;}
      const p=(s,y,t)=>[u+dx*s-dz*t,y,v+dz*s+dx*t];
      const side=w*.5-.018,h=2.49+.04*cos(key),depth=.109;
      const tint=paint[key%paint.length];
      // The slab has two textured faces, a top and two plain end caps.
      const footing=Terrain.bury([[-1,-1],[1,-1],[1,1],[-1,1]].map(([s,t])=>p(s*side,-.052,depth*t)));
      const pt=(s,y,t)=>p(s*side,y?h:footing[0][1],depth*t);
      for(const s of [-1,1]){
        m.material=(key%5<2)?158:136;
        m.quad(pt(-1,0,s),pt(1,0,s),pt(1,1,s),pt(-1,1,s),tint);
        m.material=mat;
        m.quad(pt(s,0,-1),pt(s,0,1),pt(s,1,1),pt(s,1,-1),'#88877e');
      }
      m.quad(pt(-1,1,-1),pt(1,1,-1),pt(1,1,1),pt(-1,1,1),'#9d9a8f');
      // Individual trapezoidal shoes stand proud of the flat relief.
      for(const sign of joined?[1]:[-1,1]){
        const base=(r,y,b)=>[[-r,-b],[r,-b],[r,b],[-r,b]].map(([s,t])=>p(sign*w*.5+s,y,t));
        m.prism(Terrain.bury(base(.32,-.13,.49)),base(.235,.285,.215),'#8e8a7b');
      }
      joined=true;
      surface.flat(u,.017,v,w,1.18,'#5e5746',a);
      world.solid(u,h*.5,v,w,h,.28,'Бетонная ограда',a);
      sections.push({x:u,z:v,w,h,yaw:a,site});
    }
  }
  // Existing service drives enter through intentional gaps in the perimeter.
  const walls=[
    [211.5,-112,244,-112],[262,-112,290,-112],[290,-112,290,-103],
    [228,-158,251,-158],[204,-162,204,-128],[204,-128,198,-128],
    [216,-48,244,-48],[244,-48,244,-60],[259,-52,287,-52],
    [286,-95,286,-83],[267,-86,286,-86],[196,-122,196,-98],
    [311.5,-62,340,-62],[340,-62,340,-46],[340,-46,333,-46],
    [314,-86,339,-86],[314,-86,314,-99],[339,-86,339,-101]
  ];
  for(const a of walls)span(...a,'plant');
  for(const [id,b] of world.lots.entries()){
    if(b.kind!=='works'||Plant.ids.includes(id)||Panels.ids.includes(id))continue;
    const c=cos(b.yaw),s=sin(b.yaw),x=b.w*.56,gate=-b.d/2-b.front+b.roadWidth/2+2.4;
    const p=(u,v)=>[b.x+u*c+v*s,b.z-u*s+v*c];
    for(const side of [-1,1]){
      span(...p(side*4.25,gate),...p(side*x,gate),id);
      span(...p(side*x,gate+.65),...p(side*x,-b.d*.5+.7),id);
    }
  }
  m.material=mat;
}
G.Precast={build,texture,size};
})(window);
