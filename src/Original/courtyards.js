// Neighbouring four-storey walk-ups form courts either side of the
// street. Each entrance remains linked to the through arch and main road.
(function(G){
'use strict';
const {sin,cos,abs,PI}=Math;
// Gatehouse, lateral and longitudinal setbacks in that street's local
// frame, and the number of window bays along the full frontage.
const wings=[
  [0,-19,-15.26,4],[0,19,-18.9,6],
  [2,-19,-15.26,4],[2,19,28.52,8],
  [4,-18,15.26,4],[4,19,15.26,4],
  [5,-14,18.9,6],[5,19,18.9,6],
  [6,-19,18.9,6],[6,15,22.52,8]
];
function prepare(world,reserve){
  const blocks=wings.map(([index,u,v,bays])=>{
    const a=world.arches[index];
    return {x:a.x+u*a.c+v*a.sn,z:a.z-u*a.sn+v*a.c,yaw:a.yaw+Math.sign(u)*PI/2,
      w:3.63*bays,d:9.6,wing:true,index,anchor:a,front:abs(u)-4.8-a.width/2};
  });
  const hangars=Plant.hangars.map(a=>({...a,anchor:{x:a.x,z:a.z}}));
  // The short apron on either side keeps the two thresholds level
  // with the approach even where the street descends into a hollow.
  const pads=[...blocks,...hangars.map(a=>({...a,d:a.d+35}))];
  for(const a of blocks.concat(Plant.loading)){
    // Reserve the entire footprint before individual trees, poles and
    // sheds are placed. A string of discs also covers narrow wings.
    const C=cos(a.yaw),S=sin(a.yaw);
    for(let i=0,n=Math.ceil(a.w/4);i<=n;i++){
      const u=a.w*(i/n-.5);
      reserve(a.x+u*C,a.z-u*S,a.d/2+1.6);
      if(a.wing)reserve(a.x+u*C-7.5*S,a.z-u*S-7.5*C,3.8);
    }
  }
  // A low path links the doors to the street. Keep its opening free of
  // roadside thickets and aim the takeoff at the centre of the vault.
  const walks=[],starts=[];
  for(const [id,a] of blocks.entries()){
    const C=cos(a.yaw),S=sin(a.yaw),door=5.67-a.w/2;
    const pos=(u,d)=>({x:a.x+u*C-d*S,z:a.z-u*S-d*C});
    walks.push({...pos(door,4.8),dx:-S,dz:-C,length:a.front,width:1.55});
    if(a.front>=8.5)walks.push({...pos(-.52,9.65),dx:C,dz:-S,length:4.34,width:1.33});
    // Give the initial climb a shallow angle through the slimmer
    // opening. Each position is in its wing's local courtyard frame.
    const [u,d]=[
      [-5.7,12.4],[3.3,12.4],[-5.7,12.6],[door,8.9],[5.3,10.35],
      [-5.2,11.4],[5.3,7.15],[door,12],[3.5,12.35],[door,7]
    ][id];
    const q=pos(u,d),b=a.anchor;
    starts.push({...q,y:.22,id:world.lots.length+id,yaw:Math.atan2(b.x-q.x,b.z-q.z)});
  }
  world.courts={pads,wings:blocks,hangars,walks,starts};
}
function frame(m,world,a,label){
  const C=cos(a.yaw),S=sin(a.yaw);
  const p=(u,y,v)=>[a.x+u*C+v*S,y,a.z-u*S+v*C];
  const box=(u,y,v,w,h,d,color,block=true)=>{
    m.box(...p(u,y,v),w,h,d,color,a.yaw);
    if(block)world.solid(...p(u,y,v),w,h,d,label,a.yaw);
  };
  const beam=(u,v,w,color,block=true)=>{
    m.beam(...u,...v,w,color);
    if(block)world.line(...u,...v,w*.52,label);
  };
  const tile=(u,v,w,d,h,c)=>m.surface.flat(...p(u,h,v),w,d,c,a.yaw);
  return {p,box,beam,tile};
}
function court(m,world,a,id){
  const {p,box,beam,tile}=frame(m,world,a,'Двор');
  const end=a.w*.5,door=5.67-end,span=a.front;
  const paint=['#67392d','#3e5653','#635743','#69554b'][id%4];
  const concrete='#857e72',wood='#785536',iron='#4a443b';
  // A path to the entrance and a bed of overgrown grass with patchy turf.
  tile(0,-4.8-span/2,a.w,span,.012,'#65583e');
  tile(0,-6.01,a.w+.18,2.52,.025,'#8b8576');
  tile(door,-4.8-span/2,1.76,span,.025,'#7e796f');
  for(let u=-end+.12;u<end;u+=2.1)tile(u,-6.01,.087,2.49,.0253,'#544c40');
  for(let v=-7.55;v>-4.7-span;v-=1.9)tile(door,v,1.78,.09,.0253,'#4e473c');
  for(let i=0;i<17;i++){
    const u=sin(id*12.32+i*31.22)*(end-.33);
    const v=-7.41-(span-2.9)*(.5+.5*cos(id*6.92+i*3.88));
    m.surface.flat(...p(u,.017,v),.53+sin(i)*.27,1.19,i%2?'#8a775a':'#574d3a',i);
  }
  // Old benches have rusted supports and just two surviving back slats.
  // Keep the seat and its backrest clear of the projected shop windows.
  const bench=2.52,offset=Shops.hasStorefront(id)?1:0;
  for(const s of [-1,1]){
    box(bench+s*.89,.21,-6.57-offset,.14,.42,.55,iron,false);
    box(bench+s*.89,.49,-6.33-offset,.075,.94,.068,iron,false);
  }
  box(bench,.44,-6.56-offset,2.32,.08,.54,wood,false);
  for(const y of [.68,.879])box(bench,y,-6.36-offset,2.24,.14,.06,paint,false);
  world.solid(...p(bench,.47,-6.55-offset),2.3,.94,.53,'Скамья',a.yaw);
  if(span<8.5)return;
  // Empty swings or the remnants of a play yard. Thin rods leave open
  // gaps, including the side triangles of the A-frame.
  const z=-9.65,x=1.65;
  tile(x,z,4.52,2.46,.019,'#967957');
  if(id%3===0){
    for(const s of [-1,1]){
      box(x+1.93*s,1.38,z,.094,2.76,.11,paint);
      box(x+1.93*s,.33,z,.28,.66,.28,concrete,false);
    }
    beam(p(x-2,2.72,z),p(x+2,2.72,z),.11,iron);
    for(let u=-1.85;u<=1.85;u+=.34){
      beam(p(x+u,2.72,z),p(x+u-.07,2.38,z+.1),.044,iron,false);
    }
  }else{
    for(const s of [-1,1])for(const t of [-1,1]){
      beam(p(x+s*1.82,0,z+t*.96),p(x+s*1.82,2.72,z),.107,paint);
    }
    beam(p(x-1.96,2.73,z),p(x+1.96,2.73,z),.11,iron);
    for(const s of [-1,1]){
      const u=x-.78+.42*s;
      beam(p(u,2.74,z),p(u,.51,z-.12),.036,iron);
    }
    box(x-.78,.5,z-.12,.99,.09,.36,wood);
    beam(p(x+.84,2.74,z),p(x+.77,1.59,z+.1),.037,iron);
  }
}
function hangar(m,world,a,id){
  const label='Ангар';
  const {p,box,beam,tile}=frame(m,world,a,label);
  const half=a.w/2,end=a.d/2,rise=id?6.58:6.95,spring=2.43;
  const steel=id?'#5c655d':'#686f72',iron='#363b38',rust='#875238',edge='#8c8f89',base='#7a7467';
  const sides=[-1,1];
  // A solid floor hides both the street paint and the terrain's procedural
  // grass. Keep the edges of the individual worn slabs flush with the sill.
  tile(0,0,a.w+.14,a.d+.94,.042,'#746e61');
  m.flat(...p(0,.026,0),a.w,a.d+.36,'#494744',a.yaw);
  for(let i=0;i<4;i++)for(let j=0;j<5;j++){
    const u=(i-1.5)*a.w/4,v=(j-2)*a.d/5;
    const faded=['#757470','#807d75','#838177','#74716b','#787775'];
    m.flat(...p(u,.043,v),a.w/4-.06,a.d/5-.066,faded[(i+2*j+id)%5],a.yaw);
    const x=u+.7*sin(i*j+id),z=v+.66*cos(i+j);
    if((i+j)%3===id){
      const crack=t=>p(x+.31*sin(t*2.7),.051,z+.46*t);
      for(let k=-2;k<2;k++){
        const l=crack(k),r=crack(k+1);
        m.tri(l,r,p(x+.31*sin(k*2.7)+.063,.051,z+k*.46),'#47453f');
      }
    }else if(j===id+1||j===4){
      m.flat(...p(x,.052,z),.38+.14*cos(i*j),.78+.4*sin(5*i+2*j),'#656158',i+j);
    }
  }
  for(const s of sides){
    box(s*half,spring/2,0,.37,spring,a.d,base);
    box(s*(half-.19),.38,0,.23,.76,a.d,'#4b4842',false);
    box(s*half,spring,0,.5,.21,a.d+.38,iron);
  }
  // Bent corrugated ribs on a continuous semicircular frame. A torn
  // section of the shell admits daylight above one side of each shed.
  const n=14,bays=5,step=a.d/bays;
  const at=(i,v,inset=0)=>p((half-inset)*cos(i*PI/n),spring+(rise-inset)*sin(i*PI/n),v);
  const sheet=(i,j)=>-end+(j+(.05*sin(i*2.88+j*4.4)))*step;
  const missing=(i,j)=>id?(i===4&&j===3||i===5&&j===3||i===4&&j===2):
    (i===9&&j===1||i===8&&j===1||i===8&&j===2||i===7&&j===2);
  for(let i=0;i<n;i++){
    const angle=(i+.5)*PI/n;
    const x=half*cos(angle),y=spring+rise*sin(angle);
    const dy=Math.abs(rise*(sin(i*PI/n)-sin((i+1)*PI/n)));
    const du=Math.abs(half*(cos(i*PI/n)-cos((i+1)*PI/n)));
    for(let j=0;j<bays;j++){
      const v=-end+j*step;
      // The collision ribbon follows the roof cross section instead of
      // filling the entire curved shoulder with a rectangular collider.
      if(missing(i,j)){
        const A=at(i,v),B=at(i+1,v),C=at(i+.68,v+step*.45,.67);
        m.tri(A,B,C,rust);m.tri(at(i,v+step),at(i+.51,v+.8*step,.3),at(i+1,v+step),iron);
        world.line(...A,...C,.11,label);
        continue;
      }
      const col=[steel,'#737870','#73756f',steel,steel,'#595e5c'][(i*3+j*5+id)%6];
      const A=at(i,v),B=at(i+1,v),C=at(i+1,v+step),D=at(i,v+step);
      m.quad(A,B,C,D,col);
      world.solid(...p(x,y,v+step*.5),du+.08,dy+.13,step,label,a.yaw);
      // Narrow longitudinal folds catch sky light. Broken panels have
      // a short rust streak leading away from the raw edge.
      for(const q of [.29,.65]){
        const t=i+q;
        m.quad(at(t,v,-.033),at(t+.049,v,-.033),at(t+.049,v+step,-.033),
          at(t,v+step,-.033),q<.5?'#545855':edge);
      }
      if((j+2*i+id)%3===0)m.tri(at(i+.19,v+.07,-.052),at(i+.29,v+.06,-.052),
        at(i+.27,sheet(i,j+.8),-.052),rust);
    }
    for(let j=0;j<=bays;j++){
      const v=-end+j*step;
      const A=at(i,v,.11),B=at(i+1,v,.11),color=j%2?iron:'#46463e';
      m.quad(A,B,at(i+1,v,.35),at(i,v,.35),color);
      m.quad(at(i,v-.096,.35),at(i+1,v-.096,.35),at(i+1,v+.096,.35),at(i,v+.096,.35),edge);
      if(missing(i,j)||missing(i,j-1))world.line(...A,...B,.17,label);
    }
  }
  // Metal doors slide to the sides. The opening under the header is
  // real, including across both ends, with no central collision plane.
  const door=4.18,top=5.72;
  for(const s of sides){
    const v=s*end,outer=v+s*.15;
    const decal=(x,y,w,h,t,col)=>{
      const f=(u,b)=>p(x+w*u,y+h*b,v+s*t);
      m.quad(f(-.5,-.5),f(.5,-.5),f(.5,.5),f(-.5,.5),col);
    };
    for(let i=0;i<n;i++){
      const basePt=k=>p(half*cos(k*PI/n),spring,v);
      // The arch is clipped to a rectangular lower aperture.
      const cut=k=>p(Race.clamp(half*cos(k*PI/n),-door,door),top,v);
      const sidePt=k=>i<2||i>=n-2?basePt(k):cut(k);
      m.quad(at(i,v),at(i+1,v),sidePt(i+1),sidePt(i),i%2?steel:'#616863');
    }
    for(const t of sides){
      const U=t*door;
      const X=half*cos(2*PI/n)*t,Y=spring+rise*sin(2*PI/n);
      m.quad(p(t*half,0,v),p(U,0,v),p(U,spring,v),p(t*half,spring,v),steel);
      m.tri(p(U,spring,v),p(X,spring,v),p(X,Y,v),steel);
      m.tri(p(U,spring,v),p(X,Y,v),p(U,top,v),steel);
      world.solid(...p((U+t*half)*.5,spring*.5,v),half-door,spring,.23,label,a.yaw);
      world.solid(...p((X+U)*.5,(spring+top)/2,v),abs(X-U),top-spring,.24,label,a.yaw);
      const x=U+t*1.41;
      box(x,2.77,outer,2.76,5.55,.18,id?'#495a4f':'#515d60');
      for(const k of sides)decal(x+1.24*k,2.78,.084,5.46,.267,iron);
      for(const h of [.22,2.76,5.23])decal(x,h,2.61,.12,.266,iron);
      for(const y of [.29,2.83]){
        const x1=x-1.23,x2=x+1.23;
        m.quad(p(x1,y,v+s*.275),p(x1,y+.14,v+s*.275),
          p(x2,y+2.42,v+s*.275),p(x2,y+2.28,v+s*.275),iron);
      }
      for(let j=0;j<6;j++){
        const X=x-1.04+j*.404;
        const h=.2+.41*(1+sin(j*3.65+id));
        m.tri(p(X,.02,v+s*.283),p(X+.32,.02,v+s*.283),p(X+.18,h,v+s*.283),rust);
      }
      box(U+t*.15,top/2,outer,.28,top,.44,iron);
      box(U+t*.17,.58,outer,.31,1.16,.5,base,false);
    }
    box(0,top+.13,outer,12.42,.26,.45,iron);
    world.solid(...p(0,(top+spring+rise)/2,v),11.35,spring+rise-top,.2,label,a.yaw);
    // Broken clerestory panes above both entrances.
    for(const t of sides){
      decal(t*3.44,6.65,3.54,1.08,.085,iron);
      for(let j=0;j<5;j++){
        if((j+id+(t===s?2:0))%5===1)continue;
        decal(t*(2.12+j*.66),6.65,.58,.89,.12,j%3?'#798585':'#465151');
      }
    }
    box(0,6.05,v-s*.59,1.83,.12,.21,'#c7bd98',false);
  }
  // Store goods outside the clear central path, including a split
  // stack of crates under the damaged roof bay.
  for(const t of sides)for(let j=0;j<4;j++){
    const u=t*(half-1.44),v=(j-1.5)*2.12+(id?-1:1);
    const h=.96+.73*(j===id+1||j===id+2);
    box(u,h*.5,v,1.78,h,1.94,j%2?'#805c40':'#68523f');
    for(const s of sides)box(u-t*.91,h*.5,v+s*.63,.066,h,.12,iron,false);
  }
}

function build(m,world){
  const {wings}=world.courts;
  for(const [id,a] of wings.entries()){
    Crossings.arch(m,world,a);
    court(m,world,a,id);
  }
  Plant.buildHangars(m,world,hangar);
}
G.Courtyards={prepare,build};
})(window);
