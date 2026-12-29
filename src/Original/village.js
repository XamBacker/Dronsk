/* Fictional district. Buildings follow the road frontage, with courtyards
   occupying the space between the main entrance and a damaged street fence. */
window.createVillage = function(m,world){
  'use strict';
  let seed=0x5ca7a9;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const pick=a=>a[Math.floor(rnd()*a.length)],range=(a,b)=>a+(b-a)*rnd();
  const PI=Math.PI,TAU=PI*2,cos=Math.cos,sin=Math.sin,hypot=Math.hypot;
  const {streets,clearance}=Race;
  // Bake flat markings once into the terrain's own orthographic colour map.
  // Ragged road edges, tracks and intersections then follow every fold.
  const surface=m.surface=new Mesh();
  m.level=Terrain.level;
  world.bridges=Terrain.bridges;world.arches=Terrain.arches;world.lower=Race.lower;
  function local(x,z,a){
    const c=cos(a),s=sin(a);
    return (u,y,v)=>[x+u*c+v*s,y,z+v*c-u*s];
  }
  function oval(x,y,z,rx,rz,yaw,col,n=9){
    const p=local(x,z,yaw),points=[];
    for(let i=0;i<n;i++){
      const a=i*TAU/n,k=range(.71,1.15);
      points.push(p(rx*k*cos(a),y,rz*k*sin(a)));
    }
    for(let i=0;i<n;i++)surface.tri([x,y,z],points[i],points[(i+1)%n],col);
  }
  const blocked=[],starts=[];
  function reserve(x,z,r){blocked.push({x,z,r});}
  let plotsReady=false;
  const free=(x,z,r)=>(!plotsReady||Rail.clear(x,z,r)&&!Lake.depth(x,z))&&Utilities.clear(x,z,r)&&blocked.every(q=>(q.x-x)**2+(q.z-z)**2>=(r+q.r)**2);
  // Mud with ragged patches of flattened grass. The continuous underlying
  // surface avoids tile seams and keeps the horizon low above open fields.
  surface.flat(0,-.002,0,1800,1800,'#81765c');
  for(const a of world.bridges){
    for(const u of [-15,0,15])reserve(a.x+u*a.c,a.z-u*a.sn,17);
  }
  for(const a of world.arches)reserve(a.x,a.z,17);
  for(const a of PowerLine.sites)reserve(a.x,a.z,8);
  for(let i=0;i<510;i++){
    const x=range(-390,390),z=range(-390,390);
    oval(x,i*.000009,z,range(5,32),range(3,19),range(0,PI),pick(['#7b745c','#877b5e','#6a6655','#756b56','#928363','#69664f']),8);
  }
  // Keep the 0.4 district seed sequence after moving the backdrop out of this mesh.
  for(let i=0;i<165*4;i++)rnd();
  function segmentQuad(a,l,r,from,to,y,col){
    const pt=(s,o)=>[a.x+a.dx*s+a.dz*o,y,a.z+a.dz*s-a.dx*o];
    surface.quad(pt(from,l),pt(from,r),pt(to,r),pt(to,l),col);
  }
  function road(route,index){
    const w=route.width/2,dirt=w<2.5;
    const y=.035-index*.00027;
    const asphalt=dirt?'#776955':w<3.1?'#5e5c54':pick(['#505459','#55575a','#484e53','#505357']);
    for(let i=0;i<route.segments.length;i++){
      const a=route.segments[i],b=route.segments[(i+1)%route.segments.length],len=a.length;
      const seam=Math.abs(Math.sin(b.yaw-a.yaw))*w+.06;
      segmentQuad(a,-w-1.42,w+1.12,-.49,len+seam,.007+index*.0001,'#71634f');
      segmentQuad(a,-w,w,-.18,len+seam*.62,y,asphalt);
      // Two broken tyre ruts in the dirt. The depth of the surface stamps
      // encodes gravel separately from main pavement; no floating overlays.
      if(w<3.1&&len>1.5){
        for(const side of [-1,1]){
          const u=side*.87;
          segmentQuad(a,u-.31,u+.31,-.23,len+.14,y+.0004,dirt?'#594b3d':'#4c4a43');
          segmentQuad(a,u-.14,u+.18,-.21,len+.12,y+.0007,dirt?'#493d32':'#434239');
        }
      }
      if(len<5)continue;
      for(let j=0;j<len/3.5;j++){
        const s=range(.1,len),sgn=rnd()<.5?1:-1;
        const x=a.x+a.dx*s,z=a.z+a.dz*s;
        const o=sgn*(w+range(-.17,.82));
        oval(x+a.dz*o,y+.002,z-a.dx*o,range(.2,.72),range(.4,2.4),a.yaw,pick(['#76664d','#5f5a4f','#676054']),6);
        if(rnd()<.4){
          const q=range(-.72,.72)*w;
          oval(x+a.dz*q,y+.004,z-a.dx*q,range(.15,.83),range(.3,1.97),a.yaw,dirt?'#615a4b':pick(['#42464a','#626364','#41464b','#4a4b4d']),7);
        }
      }
      if(w>3.7)for(let s=2;s<len-2;s+=7.8){
        if(rnd()>.51)segmentQuad(a,-.127,.127,s,s+range(.75,2.45),y+.005,'#a49d88');
      }
      if(w>3&&rnd()<.6){
        const off=rnd()<.5?1.6:-1.6;
        for(const side of [-.78,.78])segmentQuad(a,off+side-.115,off+side+.115,1,len*.9,y+.001,'#42464b');
      }
    }
  }
  streets.filter(r=>!r.lower).forEach(road);
  // Scuffed central strips in the unpaved lanes, in a separate pass so
  // the existing house and road layout seed stays identical.
  for(const r of streets)if(r.width<5)for(const a of r.segments){
    const len=a.length;
    for(let d=0;d<len-1;d+=3.8){
      const offset=Math.sin(d*.7+a.x)*.12;
      segmentQuad(a,offset-.38,offset+.38,d,d+2.9,.038,'#806c52');
    }
  }
  // Only the upper deck uses a raised mesh. Replace the imprint of that
  // same road in the colour map with graded banks and the lower street.
  for(const a of world.bridges)surface.flat(a.x,.042,a.z,a.width+3.1,29.8,'#665a48',a.yaw);
  for(const r of world.lower){
    const w=r.width/2;
    for(const a of r.segments){
      const len=a.length;
      segmentQuad(a,-w-.86,w+.86,-.27,len+.28,.043,'#796c55');
      segmentQuad(a,-w,w,-.24,len+.25,.047,'#56585a');
      for(const side of [-1,1]){
        segmentQuad(a,side*w-.12,side*w+.12,0,len,.048,'#92866b');
        segmentQuad(a,side*1.14-.21,side*1.14+.21,0,len,.048,'#494c4d');
      }
      for(let d=0;d<len-2;d+=7)segmentQuad(a,-.135,.135,d,d+1.84,.049,'#aaa38d');
    }
  }
  // Reserve lots along different road hierarchies. Density depends on
  // neighborhood, leaving strips of open land by the industrial fringe.
  const lots=world.lots,candidates=[];
  for(const [index,route] of streets.entries()){
    for(const dir of [1,-1]){
      const skip=range(21,29);
      for(let t=range(10,20);t<route.length-6;t+=skip+range(-4,7)){
        const at={};route.sample(at,t);
        const yaw=at.yaw+dir*PI/2+range(-.11,.11);
        const core=hypot(at.x+14,at.z-20)<151;
        const east=at.x>150&&at.z<48;
        if(!core&&rnd()<(east ? .35 : .49))continue;
        const kind=core&&rnd()<.52?'slab':east&&rnd()<.61?'works':rnd()<.08?'works':'cottage';
        const w=kind==='cottage'?range(10,15):kind==='slab'?range(21,32):range(18,28);
        const d=kind==='cottage'?range(8,10.4):range(11,14.7);
        const front=route.width*.5+range(10.3,17);
        const x=at.x+sin(yaw)*(front+d/2),z=at.z+cos(yaw)*(front+d/2);
        if(Math.max(Math.abs(x),Math.abs(z))>323)continue;
        candidates.push({x,z,yaw,kind,w,d,front,roadWidth:route.width,priority:rnd()+(core ? .32 : 0)+(index>6?0:.18)});
      }
    }
  }
  candidates.sort((a,b)=>b.priority-a.priority);
  // Fill narrow frontages left between the new service corridors and houses.
  // Place the original blocks first so small homes only occupy usable gaps.
  for(const a of candidates.slice()){
    const d=8.1,front=a.roadWidth*.5+10.7,p=local(a.x,a.z,a.yaw);
    for(const delta of [11,-11]){
      const [x,,z]=p(delta,0,front-a.front+(d-a.d)*.5);
      if(Math.max(Math.abs(x),Math.abs(z))<=323)
        candidates.push({x,z,yaw:a.yaw,w:10.4,d,front,roadWidth:a.roadWidth,kind:'cottage'});
    }
  }
  for(const a of candidates){
    const {x,z,w,d,yaw,front,kind,roadWidth}=a,p=local(x,z,yaw),rad=hypot(w/2,d/2);
    const [gx,,gz]=p(0,0,-d/2-5);
    const [ex,,ez]=p(0,0,-d/2-front+roadWidth*.5+2.35);
    if(Utilities.crosses(x,z,ex,ez)||!Utilities.clear(ex,ez,.3*w))continue;
    if(!free(x,z,rad+.9)||!free(gx,gz,4.6)||clearance(x,z)<rad+.7||clearance(gx,gz)<4.4)continue;
    a.damage=rnd()<.36?2:rnd()<.74?1:0;
    lots.push(a);reserve(x,z,rad+.55);reserve(gx,gz,4.5);
    if(lots.length===189)break;
  }
  for(const a of Plant.reserves)reserve(a.x,a.z,a.r);
  plotsReady=true;
  Rail.plan(lots);
  Lake.prepare(lots,reserve);
  Courtyards.prepare(world,reserve);
  Terrain.init(lots.concat(Plant.pads,world.courts.pads,Civic.pads),Plant.routes);
  Terrain.ground(m);
  PowerLine.build(m,world);
  Utilities.build(m,world);
  for(const a of world.arches)Crossings.arch(m,world,a);
  for(const a of world.bridges){
    Crossings.bridge(m,world,a);
    const p=local(a.x,a.z,a.yaw);
    m.flat(a.x,.031,a.z,a.width,30.2,'#505458',a.yaw);
    for(let i=-1;i<=1;i++)m.flat(...p(0,.044,i*7),.088,2.1,'#a8a18e',a.yaw);
    for(const sign of [-1,1]){
      const [x,,z]=p(sign*.5*(a.width-.35),.039,0);
      m.flat(x,.039,z,.085,29.4,'#878579',a.yaw);
      // Leave the lower road open and scatter stones on the banks.
      for(let j=0;j<20;j++){
        const u=sign*(6.8+((j*7)%19)*.83),v=Math.sin(j*34.54)*7.4;
        const [bx,,bz]=p(u,0,v),h=Terrain.cut(bx,bz),r=.13+(j%8)*.076;
        if(Math.abs(v)<4.4||clearance(bx,bz)<1.1)continue;
        m.rock(bx,h+.07,bz,r*1.12,r*.75,r,j%2?'#665e4d':'#827866',5,u);
      }
    }
  }
  function fence(p,a,left,right,v,precast=false){
    const length=right-left,count=Math.ceil(length/2.5);
    const col=pick(['#5f5850','#716656','#61675e','#6f6259','#484b45']);
    for(let k=0;k<count;k++){
      const u=left+length*(k+.5)/count;
      if(rnd()<.13)continue;
      const t=length/count, h=range(.95,1.73);
      const rail=rnd()<.5;
      if([-1,0,1].some(k=>{const [x,,z]=p(u+k*t*.5,0,v);return clearance(x,z)<.28||Terrain.cut(x,z)<-.33||!Rail.clear(x,z,.2)||!Utilities.clear(x,z,.2);}))continue;
      if(precast)continue; // Preserve the city seed when replacing this run in Precast.
      const mid=p(u,h/2,v);
      if(Lake.depth(mid[0],mid[2])||Lake.onDam(mid[0],mid[2],.5*t+.15))continue;
      m.box(...mid,t-.065,h,.075,col,a,true);world.solid(...mid,t-.065,h,.075,'Ограда',a);
      m.box(...p(u-t*.5,.92,v),.13,1.84,.13,'#494438',a,true);
      if(rail)m.beam(...p(u-t*.47,h-.09,v+.065),...p(u+t*.47,h-.09,v+.065),.06,'#888074');
    }
  }
  Plant.build(m,world);
  Rail.build(m,world);
  Courtyards.build(m,world);
  for(const [id,a] of lots.entries()){
    if(Plant.ids.includes(id))continue;
    const panel=Panels.ids.includes(id);
    const {x,z,yaw,w,d,kind,damage,front,roadWidth}=a;
    const p=local(x,z,yaw),house=panel?Panels.build(m,world,a,id):addBuilding(m,world,rnd,a);
    a.height=house.height;
    const yard=front-roadWidth/2-2.4,gate=-d/2-yard;
    const [mx,,mz]=p(0,0,-d/2-yard*.5);
    oval(mx,.011,mz,w*.55,yard*.76,yaw,'#695f4e',10);
    for(const side of [-1,1]){
      surface.flat(...p(side*.82,.013,-d/2-yard*.55),.32,yard*1.17,'#554f45',yaw);
    }
    if(!panel&&kind==='cottage'){
      const gap=range(2.3,3.8);
      fence(p,yaw,-w*.63,-gap,gate);fence(p,yaw,gap,w*.63,gate);
      const sign=rnd()<.5?-1:1;
      if(rnd()<.8){
        const [u,,v]=p(sign*w*.48,0,-d/2-range(2.1,4.2));
        if(clearance(u,v)>3&&Rail.clear(u,v,1.5)&&Utilities.clear(u,v,1.5))Debris.tree(m,world,rnd,u,v,range(5,10),rnd()<.45);
      }
      const [u,,v]=p(-sign*w*.26,.22,-d/2-2.5);
      const f=PI+yaw-Math.atan(sign*w*.26/(yard-2.5));
      starts.push({id,x:u,y:.22,z:v,yaw:f});
    }else if(!panel&&kind==='works'){
      fence(p,yaw,-w*.53,-4,gate,true);
      if(rnd()<.55){
        const [cx,,cz]=p(w*.38,0,-d/2-3.1),h=range(16,31);
        for(let i=0;i<8;i++){
          const a0=i*PI/4,a1=a0+PI/4;
          const pt=(b,t)=>[cx+(1.33-t*.62)*sin(b),t*h,cz+(1.33-t*.62)*cos(b)];
          for(let j=0;j<7;j++){
            const l=j/7,r=(j+1)/7;
            m.quad(pt(a0,l),pt(a1,l),pt(a1,r),pt(a0,r),j>3&&j%2?'#a29b88':'#794e40');
          }
        }
        world.line(cx,0,cz,cx,h,cz,.98,'Труба');
      }
    }
    if(damage){
      const [bx,,bz]=p((rnd()<.5?1:-1)*w*.36,0,-d/2-1.35);
      if(rnd()<.83)Debris.rubble(m,world,rnd,bx,bz,range(1.45,3.25));
      if(damage===2&&rnd()<.33)world.fire(x,Math.max(.63,house.fireY||0),z,range(.76,1.5));
    }
  }
  function wire(a,b){
    m.material=9;
    const dx=b[0]-a[0],dz=b[2]-a[2],dist=hypot(dx,dz),wx=.033*dz/dist,wz=-.033*dx/dist;
    const pt=(t,s)=>[a[0]+t*dx+s*wx,a[1]+t*(b[1]-a[1])-3.8*t*(1-t),a[2]+t*dz+s*wz];
    for(let j=0;j<4;j++){
      const s=j/4,t=(j+1)/4,A=pt(s,0),B=pt(t,0);
      m.quad(pt(s,1),pt(t,1),pt(t,-1),pt(s,-1),'#2d2b29');
      m.quad(A,B,[B[0],B[1]+.049,B[2]],[A[0],A[1]+.049,A[2]],'#242426');
      world.line(...A,...B,.034,'Провод');
    }
    m.material=0;
  }
  for(const [idx,route] of Race.routes.entries()){
    let prev=null;
    for(let t=8;t<route.length;t+=range(30,40)){
      const a={};route.sample(a,t);
      const offset=(idx%2?1:-1)*(route.width*.5+1.7);
      const x=a.x+cos(a.yaw)*offset,z=a.z-sin(a.yaw)*offset;
      if(clearance(x,z)<1.17||!free(x,z,.56)||world.arches.some(q=>hypot(q.x-x,q.z-z)<22)){prev=null;continue;}
      const top=Debris.pole(m,world,rnd,x,z,a.yaw,range(7.5,9.1),rnd()<.115);
      reserve(x,z,.31);
      if(prev&&prev.length&&top.length&&!Rail.crosses(x,z,prev[0][0],prev[0][2])&&!Utilities.crosses(x,z,prev[0][0],prev[0][2]))for(let i=0;i<2;i++)wire(prev[i],top[i]);
      prev=top;
    }
  }
  function scatter(n,r,fn){
    let k=0;
    for(let i=0;i<n*15&&k<n;i++){
      const x=range(-330,330),z=range(-330,330);
      if(Civic.inside(x,z,r)||!free(x,z,r)||clearance(x,z)<r+.7)continue;
      reserve(x,z,r);fn(x,z,k++);
    }
    return k;
  }
  scatter(79,2.8,(x,z)=>Debris.crater(m,world,rnd,x,z,range(1.3,3.2)));
  scatter(312,2.1,(x,z)=>Debris.tree(m,world,rnd,x,z,range(5.3,13.4),rnd()<.55));
  function insideHangar(x,z,margin=0){
    return Plant.hangars.some(a=>{
      const dx=x-a.x,dz=z-a.z,c=cos(a.yaw),s=sin(a.yaw);
      return Math.abs(dx*c-dz*s)<a.w/2+margin&&Math.abs(dx*s+dz*c)<a.d/2+margin;
    });
  }
  // Irregular tufts on the verges are small crossed blades, never solid.
  for(const r of streets){
    for(let k=0;k<r.length;k+=range(2.1,6.6)){
      const a={};r.sample(a,k);
      const side=rnd()<.5?-1:1;
      const p=local(a.x,a.z,a.yaw);
      for(let i=0;i<3;i++){
        const u=(r.width/2+range(.78,2.7))*side,v=range(-1.5,1.5),h=range(.16,.76);
        const blade=p(u,0,v);if(Terrain.cut(blade[0],blade[2])<-.03)continue;
        const color=pick(['#887e58','#b3a073','#766c4a','#a8926a','#625d42']);
        if(i===0&&(insideHangar(blade[0],blade[2],.32)||Lake.onDam(blade[0],blade[2],.28)))continue;
        if(i===0)m.tri(p(u-.056,0,v),p(u+.044,0,v),p(u-.18,h,v+.13),color);
        if(i===0)m.tri(p(u,0,v-.057),p(u,0,v+.071),p(u+.15,h*.96,v),color);
      }
    }
  }
  // Scrubby hedges, dry grass, briars and loose stone. Low clumps are
  // decorative and sparse around the takeoff locations.
  function brush(x,z,r,h,angle,col){
    if(Civic.inside(x,z,r)||!Rail.clear(x,z,0)||insideHangar(x,z,r)||Lake.depth(x,z)>0||Lake.onDam(x,z,1.08*r)||Station.reserved(x,z,r))return;
    const p=local(x,z,angle);
    m.material=30;
    const lean=.14*r;
    m.quad(p(-r,0,-lean),p(r,0,lean),p(r*.71,h*1.04,-lean),p(-r*.53,h*1.32,-lean),col);
    m.quad(p(lean,0,-r*.77),p(-lean,0,r*.71),p(-2*lean,h*1.21,r*.56),p(lean,h*.9,-r*.71),col);
    // Mottled foot of the clump, baked before road paint and never redrawn.
    if(r>.88){
      surface.tri(p(-r*.77,.016,lean),p(-lean,.016,-r*.47),p(r*.47,.016,r*.26),'#494331');
      surface.tri(p(-lean,.016,-r*.47),p(r*.19,.016,r*.52),p(r*.52,.016,-lean),'#544f37');
    }
    m.material=0;
  }
  for(const [id,a] of lots.entries()){
    if(Plant.ids.includes(id)||Panels.ids.includes(id))continue;
    const p=local(a.x,a.z,a.yaw);
    for(let i=0;i<8;i++){
      const side=rnd()<.5?1:-1;
      const [x,,z]=p(side*a.w*range(.34,.62),0,-a.d/2-range(1,7.3));
      const size=range(.25,.96);
      brush(x,z,size,size*range(.55,1.8),rnd()*PI,pick(['#766844','#8f7955','#4f5034','#63613b','#a38958']));
    }
    for(let i=0;i<7;i++){
      const [x,,z]=p(range(-.58,.58)*a.w,0,-a.d/2-range(.3,6.6));
      const w=range(.06,.32);
      m.flat(x,.026,z,w,w*range(.51,.89),pick(['#7f7970','#988976','#524838','#694c3d']),range(0,PI));
    }
    const last=a.d/2+a.front-a.roadWidth/2-2.4;
    for(const dir of [-1,1]){
      const x=dir*a.w*.63;
      if(rnd()<.64&&a.kind!=='works'){
        for(let i=0;i<3;i++){
          const v=-last+1.23+i*2.52;
          const q=p(x,.55,v);
          if(Lake.onDam(q[0],q[2],1.3)||[-1.3,0,1.3].some(t=>{
            const [u,,w]=p(x,0,v+t);return Terrain.cut(u,w)<-.33;
          }))continue;
          if(Lake.depth(q[0],q[2])||!Rail.clear(q[0],q[2],1.3)||!Utilities.clear(q[0],q[2],1.3)||clearance(q[0],q[2])<2.1||world.hit({x:q[0],y:.6,z:q[2]}))continue;
          // Test the whole span against the reserved industrial turning lanes.
          if(Plant.reserves.some(b=>(b.x-q[0])**2+(b.z-q[2])**2<(b.r+1.3)**2))continue;
          m.box(...q,.11,1.1,2.4,'#615949',a.yaw,true);
          m.box(...p(x,.71,v+1.22),.15,1.42,.15,'#50483c',a.yaw,true);
          world.solid(...q,.11,1.1,2.4,'Забор',a.yaw);
        }
      }
    }
  }
  for(let i=0;i<520;i++){
    const u=range(-330,330),v=range(-330,330);
    if(!free(u,v,1.45)||clearance(u,v)<3.15)continue;
    const r=range(.6,2.45),a=rnd()*PI;
    oval(u,.014,v,r*1.93,r*1.18,a,'#58553e',8);
    for(let j=0;j<5;j++){
      const x=u+range(-1,1)*r,z=v+range(-1,1)*r;
      brush(x,z,range(.59,1.4)*r,range(.55,1.58)*r,a+j*1.35,pick(['#545337','#686543','#676143','#5d5c3a','#817447']));
    }
  }
  for(const r of streets){
    for(let k=0;k<r.length;k+=range(2.2,5.1)){
      const a={};r.sample(a,k);
      const side=rnd()<.5?-1:1,dist=(r.width/2+range(1.11,2.4))*side;
      const x=a.x+dist*cos(a.yaw),z=a.z-dist*sin(a.yaw);
      if(clearance(x,z)<.71)continue;
      if(Terrain.cut(x,z)<-.03)continue;
      brush(x,z,range(.74,2.7),range(.32,1.07),a.yaw+PI/2,pick(['#978052','#9d8b63','#a58e5e','#6d6645']));
    }
  }
  // Thickets occupy sheltered hollows. Each cluster gets one main tree,
  // smaller neighbours, bare twigs and a broad skirt of late-season leaves.
  const copses=world.copses=[];
  let treeCount=0,bushCount=0;
  for(let i=0;i<1950 && copses.length<76;i++){
    const x=range(-332,332),z=range(-332,332),h=Terrain.level(x,z);
    if(h> -2.05||Civic.inside(x,z,2.1)||Lake.depth(x,z)||!free(x,z,2.2)||clearance(x,z)<3.15)continue;
    if(copses.some(q=>hypot(q.x-x,q.z-z)<15))continue;
    copses.push({x,z,h});
    const th=rnd()*PI;
    oval(x,.009,z,5.3,3.8,th,'#57593b',9);
    for(let k=0;k<4&&treeCount<128;k++){
      const r=k?range(3.2,9.5):0,ax=x+r*cos(th+2*k),az=z+r*sin(th+2*k);
      if(Civic.inside(ax,az,2.1)||!free(ax,az,1.9)||clearance(ax,az)<3.15||Terrain.level(ax,az)>-.9)continue;
      reserve(ax,az,1.8);
      Debris.tree(m,world,rnd,ax,az,range(k?4.6:8,k?9.8:15),rnd()<.21);treeCount++;
    }
    for(let k=0;k<12;k++){
      const ax=x+range(-7,7),az=z+range(-7,7),r=range(.5,1.52);
      if(Lake.depth(ax,az)||clearance(ax,az)<1.65||Terrain.level(ax,az)>-.7||Terrain.cut(ax,az)<-.01)continue;
      // Keep the surrounding lane, front steps and takeoff sight line clear.
      if(starts.some(a=>hypot(a.x-ax,a.z-az)<6))continue;
      const c=pick(['#555338','#72633c','#4d5236','#695436','#78643e','#514f37']);
      for(let t=0;t<3;t++){
        const a=th+t*2.08,u=ax+r*.75*sin(a),v=az+r*.75*cos(a);
        brush(u,v,r*range(.8,1.5),r*range(1.05,1.8),a,c);
        if(!Civic.inside(ax,az,r)&&!Lake.onDam(ax,az,r))m.tri([ax-.04,0,az],[ax+.04,0,az+.06],[u,r*1.4,v],'#3e372a');
      }
      bushCount++;
    }
  }
  // Split clusters along the banks. The centre of each dry span stays open.
  for(const a of world.bridges){
    const p=local(a.x,a.z,a.yaw);
    for(const dir of [-1,1]){
      for(let k=0;k<8;k++){
        const [x,,z]=p(dir*range(9,24),0,(k%2?1:-1)*range(13.9,17.4));
        if(!Utilities.clear(x,z,2)||Terrain.cut(x,z)<-.15||clearance(x,z)<3.6)continue;
        if(world.hit({x,z,y:1}))continue;
        Debris.tree(m,world,rnd,x,z,range(5.3,12.6),rnd()<.15);treeCount++;
      }
      for(let j=0;j<68;j++){
        const u=dir*range(8.8,24),v=(j%2?1:-1)*range(3.2,15);
        const [x,,z]=p(u,0,v);
        if(clearance(x,z)<1.9)continue;
        const h=range(.72,2.38),size=range(.59,1.76);
        for(let i=0;i<3;i++)brush(x+range(-.55,.55),z+range(-.55,.55),size,h*range(.6,1.05),PI*i/3+v,
          pick(['#594b35','#675439','#796641','#565532','#5a5433','#575632']));
        bushCount++;
      }
    }
  }
  world.lowland={treeCount,bushCount};
  // Soot, crushed masonry and spalled bricks between the burnt facades
  // and their street. These remain flat and follow the terrain.
  const rubbleColors=['#54483b','#857568','#704f3c','#716c62','#433d36'];
  for(const [id,a] of lots.entries()){
    if(Plant.ids.includes(id)||!(a.damage||Panels.ids.includes(id)))continue;
    const p=local(a.x,a.z,a.yaw),u=range(-.34,.34)*a.w;
    const [x,,z]=p(u,0,-a.d/2-.68);
    oval(x,.017,z,range(1.4,4.7),range(1.7,3.8),a.yaw,'#4e473e',10);
    for(let i=0;i<42;i++){
      const span=rnd(),b=u+range(-1,1)*span*5.4,v=-a.d/2-span*range(2,7);
      const size=range(.12,.77)*(1.-span*.45);
      surface.flat(...p(b,.018+.00003*i,v),size,size*range(.47,1.1),pick(rubbleColors),range(0,PI));
      if(i<5&&size>.24){
        const [X,,Z]=p(b,0,v);
        if(clearance(X,Z)>.55)m.rock(X,Terrain.cut(X,Z)+.015,Z,size*.52,size*.27,size*.33,pick(rubbleColors),4,v);
      }
    }
  }
  for(const f of world.fires){
    if(f.y>2.5)continue;
    oval(f.x,.021,f.z,f.size*6.4,f.size*4.8,range(0,PI),'#39352f',13);
    oval(f.x,.022,f.z,f.size*3.1,f.size*3.8,range(0,PI),'#272526',12);
  }
  // Test the lift and the first section beyond the gate before accepting a yard.
  starts.push(...(world.courts.starts||[]));
  for(const p of starts){
    for(const bias of [0,.086,-.086,.16,-.16]){
      const yaw=p.yaw+bias;
      let clear=true;
      const startHeight=Terrain.level(p.x+11*sin(yaw),p.z+11*cos(yaw))+3.65;
      for(let i=0;i<=200&&clear;i++){
        const d=i*.2,u=Math.min(1,Math.cbrt(d/11));
        const y=d<=11?.22+3.43*u*u*(3-2*u):Math.max(1.38,startHeight-Terrain.level(p.x+d*sin(yaw),p.z+d*cos(yaw)));
        for(const off of [0,.43,-.43]){
          const x=p.x+d*sin(yaw)+off*cos(yaw),z=p.z+d*cos(yaw)-off*sin(yaw);
          if(Math.max(Math.abs(x),Math.abs(z))>331||world.hit({x,y,z})){clear=false;break;}
        }
      }
      if(clear){
        const launch={};Race.takeoff(launch,{...p,yaw},Race.liftTime);
        if(Race.flight(launch,yaw,0,29/Race.speed,[],world))continue;
        world.yards.push({...p,yaw});break;}
    }
  }
  Roadside.build(m,world);
  Civic.build(m,world,surface);
  Shops.build(m,world,surface);
  Precast.build(m,world,surface);
  Lake.build(m,world,surface);
  Outskirts.build(m,world);
  Station.build(m,world,surface);
  Elevator.build(m,world,surface);
  m.distant=true;
  TvTower.build(m,world,surface);
  m.distant=false;
};
