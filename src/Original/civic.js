// Neighbourhood landmarks. The pads are shared with Terrain.init, while
// visible masonry keeps a horizontal datum even above a sloping foundation.
(function(G){
'use strict';
const {sin,cos,PI}=Math;
// Anchor the centre line of the main door and both gateposts to a
// point on an existing street. Positive local depth faces the road.
function frontage(name,road,at,side,gap,w,d,h){
  const street=Race.streets[road],point={};
  street.sample(point,at);
  const yaw=point.yaw+side*PI/2;
  const distance=d*.5+gap+street.width*.5;
  return {x:point.x-sin(yaw)*distance,z:point.z-cos(yaw)*distance,
    yaw,w,d,h,name,road,at,distance,edge:distance-street.width*.5};
}
// Each gate stands 0.35 m inside the lot, 0.55 m from the road edge.
const pads=[
  frontage('Школа',14,233.35,1,.2,34,22,13.235),
  frontage('Детский сад',15,42.25,-1,.2,21,17,8.425)
];
const enamel='#527476',ochre='#bf884c',iron='#484b47',mortar='#a6a296',brick='#965f46';
const red='#a15b46',cream='#d0c4a4',slate='#565952',tile='#b7b6aa',navy='#3e555a';
function campus(m,world,surface,a,small){
  const c=cos(a.yaw),s=sin(a.yaw),base=Terrain.level(a.x,a.z);
  const local=(u,y,v)=>[a.x-u*c+v*s,y,a.z+u*s+v*c];
  const p=(u,y,v)=>{
    const q=local(u,y,v);q[1]+=base-Terrain.level(q[0],q[2]);return q;
  };
  let seed=small?8301:1957;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const pos=(u,y,v)=>{const [x,H,z]=p(u,y,v);return {x,y:H,z};};
  const paint=(x,z,w,d,y,col)=>surface.flat(...local(x,y,z),w,d,col,a.yaw);
  const solid=(x,y,z,w,h,d)=>world.solid(...p(x,y,z),w,h,d,a.name,a.yaw);
  function box(x,y,z,w,h,d,col,hit=false){
    // Individually compensate all four corners for the grade.
    const corners=Y=>[p(x-w/2,Y,z-d/2),p(x+w/2,Y,z-d/2),p(x+w/2,Y,z+d/2),p(x-w/2,Y,z+d/2)];
    const b=corners(y-h/2),t=corners(y+h/2);
    if(y-h/2<=.001)Terrain.bury(b);
    m.prism(b,t,col);if(hit)solid(x,y,z,w,h,d);
  }
  function line(start,end,w,col,hit=false){
    const l=p(...start),r=p(...end);
    m.beam(...l,...r,w,col);if(hit)world.line(...l,...r,w*.5,a.name);
  }
  function panel(x,y,z,w,h,col){
    m.quad(p(x-w/2,y-h/2,z),p(x+w/2,y-h/2,z),p(x+w/2,y+h/2,z),p(x-w/2,y+h/2,z),col);
  }
  function windows(x,y,z,w,h,panes,side){
    const pane=(u,v,o)=>side===1?p(x+u,y+v,z+o):side===-1?p(x-u,y+v,z-o):p(x+side*o/2,y+v,z-u*side/2);
    const rect=(u,v,W,H,o,col)=>m.quad(pane(u,v,o),pane(u+W,v,o),pane(u+W,v+H,o),pane(u,v+H,o),col);
    rect(-w/2-.07,-.074,w+.14,h+.148,.045,'#5e6057');
    rect(-w/2,0,w,h,.067,'#c7c1af');
    rect(-w/2+.065,.06,w-.13,h-.12,.089,'#283034');
    const width=(w-.12)/panes;
    for(let i=0;i<panes;i++){
      const u=-w*.5+.087+width*i;
      if(rand()<.09){
        m.tri(pane(u,.09,.11),pane(u+width*.91,.09,.11),pane(u,.81*h,.11),'#536160');
      }else{
        const col=['#667577','#515c5d','#414a4b','#363f43','#69716b'][Math.floor(rand()*5)];
        rect(u,.091,width-.063,h*.695,.113,col);
        if(rand()<.21)rect(u,.092,width*.26,h*.67,.123,'#8a8775');
        if(rand()<.14)rect(u,.08,width-.065,h*.69,.131,'#8b7361');
      }
      rect(u,h*.775,width-.063,h*.17,.118,rand()<.52?'#8a928a':'#5a6668');
      if(i)rect(u-.05,.066,.059,h-.132,.14,cream);
    }
    rect(-w*.5+.06,h*.744,w-.12,.057,.14,mortar);
    rect(-w*.5-.1,-.114,w+.2,.097,.18,mortar);
    if(rand()<.65){
      const u=-w*.48+rand()*w*.7;
      m.tri(pane(u,-.108,.039),pane(u+.25,-.108,.039),pane(u+.14,-.38-rand()*.36,.039),'#817461');
    }
  }
  function block(x,z,w,d,h,col){
    box(x,h/2,z,w,h,d,col,true);
    box(x,-.35,z,w+.14,1.96,d+.14,'#766e62',true);
    box(x,.65,z,w+.23,.13,d+.23,mortar);
    box(x,h-.16,z,w+.28,.23,d+.28,tile);
    box(x,h+.027,z,w+.35,.143,d+.35,slate);
    for(const sign of [-1,1]){
      box(x,h+.21,z+sign*d*.5,w+.37,.28,.19,mortar);
      box(x+sign*w*.5,h+.21,z,.19,.28,d,mortar);
      for(const k of [-1,1]){
        const u=x+k*(w*.5-.23),v=z+sign*(d*.5+.13);
        line([u,h+.11,v],[u,.53,v],.128,'#777268');
        line([u,.53,v],[u,.25,v+sign*.4],.132,iron);
      }
    }
    const vents=Math.max(1,Math.floor(w/6));
    for(let i=0;i<vents;i++){
      const u=x+((i+.5)/vents-.5)*w;
      box(u,h+.49,z-.93,.94,.88,.83,'#938c7d',true);
      box(u,h+.94,z-.93,1.21,.17,1.04,iron);
      for(let j=0;j<3;j++)panel(u,h+.34+j*.14,z-.49,.68,.069,'#454139');
    }
    for(let i=1;i<d;i+=1.3)m.flat(...p(x,h+.106,z-d*.5+i),w-.58,.046,'#393c37',a.yaw);
  }
  function entry(x,z,w,col){
    box(x,1.67,z+.15,w,3.28,.42,navy,true);
    box(x,.38,z+1.01,w+.44,.76,2.1,mortar,true);
    for(let j=0;j<4;j++)box(x,.32-.08*j,z+2.17+.28*j,w+.21,.64-.16*j,.31,j%2?'#918b80':'#a9a192',true);
    for(let i=0;i<4;i++){
      const u=x+w*(i-1.5)/4;
      panel(u,1.94,z+.39,w/4-.067,2.3,col);
      panel(u,2.27,z+.411,w/4-.19,1.39,'#394244');
      panel(u,2.92,z+.45,w/4-.21,.19,'#858d89');
      panel(u+(i%2?-1:1)*.28,1.68,z+.462,.067,.38,'#b2ad95');
    }
    for(const k of [-1,1]){
      box(x+k*(w*.5-.1),2.02,z+1.46,.18,2.9,.18,slate,true);
      line([x+k*w*.5,1.44,z+1.98],[x+k*w*.5,.76,z+3.32],.075,iron);
      line([x+k*w*.5,.76,z+3.32],[x+k*w*.5,0,z+3.32],.072,iron);
    }
    box(x,3.42,z+1.01,w+.88,.25,2.44,iron,true);
    box(x,3.57,z+1.01,w+.94,.12,2.48,mortar);
  }
  function bench(x,z,w,col){
    for(const side of [-1,1]){
      const u=x+side*(w*.5-.18);
      box(u,.26,z,.16,.53,.45,slate);
      line([u,.24,z-.19],[u,1,z-.32],.075,iron);
    }
    for(let j=0;j<3;j++)box(x,.51,z+(j-1)*.19,w,.082,.162,col);
    for(let j=0;j<2;j++)box(x,.73+j*.18,z-.29,w,.14,.08,j?col:brick);
    solid(x,.43,z,w,1,.56);
  }
  function fence(x,z,width,side=0){
    const n=Math.ceil(width/2.6),span=width/n;
    // The school sits on a level pad. Its outer fence follows the slope.
    const at=(u,y)=>side?local(x,y,z+u):local(x+u,y,z);
    const H=small?1.13:1.55;
    for(let i=0;i<=n;i++){
      const off=i*span;
      m.beam(...at(off,-.3),...at(off,H+.07),.13,slate);
      if(i===n)continue;
      for(const y of [.23,H-.09])m.beam(...at(off,y),...at(off+span,y),.072,navy);
      for(let j=0;j<8;j++){
        const k=off+(j+.5)*span/8;
        if(rand()<.06)continue;
        const bend=rand()<.075?.15:0;
        m.quad(at(k-.027,.12),at(k+.027,.12),at(k+.027+bend,H),at(k-.027+bend,H),small?enamel:iron);
      }
    }
    world.solid(...at(width/2,H*.5),side?.09:width,H,side?width:.09,a.name,a.yaw);
  }
  if(!small){
    block(0,-5.43,31.8,9.12,11.28,brick);
    const front=-.87,back=-9.99;
    for(const f of [1,2]){
      for(const v of [front+.077,back-.077])box(0,.66+f*3.46,v,31.82,.31,.14,tile);
      for(const s of [-1,1])box(s*15.93,.66+f*3.46,-5.43,.17,.31,9.13,tile);
    }
    for(let f=0;f<3;f++){
      const y=1.28+f*3.43;
      for(let j=-4;j<=4;j++){
        const u=j*3.36;
        if(j!==-3&&(f||j!==0)&&(j<3||f===2))windows(u,y,front,2.71,2.12,3,1);
        windows(u,y,back,2.71,2.12,3,-1);
      }
      for(const k of [-1,1])for(const v of [-7.14,-3.46])windows(k*15.9,y,v,2.19,2,2,k*2);
    }
    // Narrow joints in the cladding continue below the stair windows.
    block(-10.14,-.5,4.35,2.09,12.21,'#bcb497');
    const V=.601;
    for(const f of [1,2,3])windows(-10.12,.33+f*3.19-.38,V,3.2,1.83,4,1);
    for(let i=-1;i<=1;i++)panel(-10.14+i*1.08,1.82,V,.037,2.18,'#8e877b');
    entry(0,front,5.51,enamel);
    box(-1.04,11.99,-5.19,4.6,1.51,3.17,mortar,true);
    box(-1.04,12.78,-5.19,4.79,.16,3.48,slate);
    box(-1.03,11.94,-3.56,1.2,1.12,.1,iron);
    // Lower gymnasium wing along the edge of the yard.
    block(11.98,2.66,7.62,7.4,6.89,'#9b7156');
    for(let j=0;j<3;j++){
      windows(8.17,3.77,.33+j*2.35,1.79,2.23,2,-2);
      windows(15.79,3.77,.33+j*2.35,1.79,2.23,2,2);
    }
    // A weathered course of masonry across the unmarked end wall.
    panel(11.98,3.44,6.405,7.62,.16,'#a18c78');
    for(const x of [9.56,13.63,13.97])
      m.tri(p(x,6.65,6.41),p(x+.21,6.65,6.41),p(x+.05,5.17+sin(3*x)*.81,6.41),'#82624e');
    // A small practice court, backboard and chipped goal frame.
    paint(-9.33,5.67,11.83,8.48,.036,'#796457');
    for(const k of [-1,1]){
      paint(-9.33+k*5.52,5.67,.17,7.63,.056,cream);
      paint(-9.33,5.67+k*3.76,11.1,.17,.056,cream);
    }
    paint(-9.33,5.67,.124,7.61,.056,cream);
    for(let i=0;i<16;i++){
      const r=PI*i/8;
      surface.flat(...local(-9.33+1.5*cos(r),.056,5.67+1.5*sin(r)),.125,.61,cream,a.yaw+r);
    }
    const u=-14.76;
    line([u,-.28,5.67],[u,3.8,5.67],.142,navy,true);
    line([u,2.48,5.67],[u+.83,3.34,5.67],.15,navy,true);
    box(u+.88,3.29,5.67,.116,1.25,1.93,cream,true);
    for(let j=0;j<8;j++){
      const corner=t=>[u+1.26+.316*cos(t*PI/4),2.97,5.67+.316*sin(t*PI/4)];
      line(corner(j),corner(j+1),.072,red);
    }
    bench(5.2,1.19,2.8,'#976445');
    bench(5.2,3.6,2.8,'#976445');
  }else{
    block(0,-4.47,18.86,6.48,7.4,'#c0a472');
    const front=-1.23;
    for(let j=-2;j<=2;j++)for(let f=0;f<2;f++){
      windows(3.55*j,1.23+f*3.22,-7.71,2.91,2.15,3,-1);
      if(Math.abs(j)===1||(!j&&f))windows(3.55*j,1.23+f*3.22,front,2.91,2.15,3,1);
    }
    for(const k of [-1,1]){
      block(k*7.52,-.088,4.03,3.51,7.14,k<0?'#668682':'#b37b5b');
      for(let f=0;f<2;f++){
        windows(k*7.52,1.18+f*3.19,1.667,3.08,2.11,4,1);
        for(let j=0;j<3;j++)windows(k*(j?9.43:9.535),1.25+3.22*f,-.14-j*2.58,1.71,2.07,2,k*2);
      }
      panel(k*7.52,3.84,1.72,4.03,.15,mortar);
    }
    entry(0,front,3.66,red);
    // A weathered open-sided veranda, painted pickets and a low sandpit.
    box(-6.97,.1,4.86,4.27,.23,3.09,mortar,true);
    for(const k of [-1,1])for(const f of [-1,1])
      box(-6.97+k*1.95,1.32,4.86+f*1.33,.142,2.65,.149,enamel,true);
    box(-6.97,1.1,3.49,4.06,2.2,.09,'#92866e',true);
    for(const k of [-1,1]){
      const top=(u,v)=>p(-6.97+u*k,3.24-.29*u,4.86+v);
      m.quad(top(0,-1.7),top(2.36,-1.7),top(2.36,1.7),top(0,1.7),k<0?'#885744':'#a25e48');
      m.tri(top(0,1.69),top(2.33,1.69),p(-6.97,2.57,6.55),ochre);
    }
    solid(-6.97,2.82,4.86,4.63,.53,3.32);
    bench(-6.94,3.98,3.16,ochre);
    paint(6.43,4.87,3.87,3.19,.036,'#b8a783');
    for(const k of [-1,1]){
      box(6.43+k*1.85,.21,4.87,.22,.46,3.22,red,true);
      box(6.43,.21,4.87+k*1.51,3.65,.46,.21,enamel,true);
    }
    for(const k of [-1,1]){
      const u=3.08+.36*k;
      for(let i=0;i<8;i++){
        const point=j=>[u,.31+1.24*sin(PI*j/8),4.76+1.35*cos(PI*j/8)];
        line(point(i),point(i+1),.088,k<0?ochre:red,true);
        if(k===1)line(point(i),[u-.72,...point(i).slice(1)],.076,enamel,true);
      }
    }
  }
  const front=small?-1.23:-.87,width=a.w/2-.22,far=a.d*.5-.35;
  paint(0,(front+far)/2,small?3.4:5.68,far-front,.035,'#867f6f');
  for(let i=1;i<far;i+=1.25)paint(0,i,small?3.4:5.64,.079,.049,'#59564e');
  for(const k of [-1,1]){
    fence(k<0?-width:2.41,far,width-2.41);
    fence(k*width,front,far-front,1);
    const u=k*2.32;
    box(u,.87,far,.42,1.77,.42,mortar,true);
    box(u,1.78,far,.56,.14,.56,iron);
  }
  // Tie the steps and courtyard to the shoulder with a worn footpath.
  const path=small?1.98:2.68;
  const n=Math.ceil((a.edge-far)/1.44);
  const mark=(j,u,y)=>{
    const t=j/n,v=far+t*(a.edge-far+.07),off=.18*sin(t*9);
    const w=path*.5+.13*sin(t*14.3)+.29*t**4;
    return local(off+u*w,y,v);
  };
  for(let i=0;i<n;i++){
    const strip=(l,r,y,col)=>surface.quad(mark(i,l,y),mark(i,r,y),mark(i+1,r,y),mark(i+1,l,y),col);
    strip(-1.22,1.22,.025,'#65563f');
    strip(-1,1,.030,'#978265');
    strip(-.74,-.08,.031,'#a18c6f');
    strip(.14,.41,.031,'#897451');
  }
  const eye=small?[5,7,21,2.4]:[10,10,31,3.9];
  const view={pos:pos(eye[0],eye[1],eye[2]),yaw:a.yaw+PI-Math.atan2(eye[0],eye[2]),
    pitch:Math.atan2(eye[3]-eye[1],Math.hypot(eye[0],eye[2])*.84)};
  return {...a,view};
}
function build(m,world,surface){
  const [school,kindergarten]=pads.map((a,i)=>campus(m,world,surface,a,!!i));
  world.civic={school,kindergarten};
}
// Keep foliage out of the courts while retaining its normal seed sequence.
function inside(x,z,r=0){
  return pads.some(a=>{
    const dx=x-a.x,dz=z-a.z;
    if(Math.abs(dx)>22+r||Math.abs(dz)>22+r)return false;
    const c=cos(a.yaw),s=sin(a.yaw);
    return Math.abs(dx*c-dz*s)<a.w/2+r&&Math.abs(dx*s+dz*c)<a.d/2+r;
  });
}
G.Civic={pads,inside,build};
})(window);
