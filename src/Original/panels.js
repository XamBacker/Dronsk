// Housing estate. Profiles give the number of surviving storeys in each
// precast bay. A cut through the facade also cuts the roof and collision hull.
(function(G){
'use strict';
const blocks=[
  {id:20,levels:[9,9,9,9,9,7,6],core:3,tint:0},
  {id:33,levels:[2,3,6,8,8,8,8],core:4,tint:1},
  {id:45,levels:[7,7,6,4,3,6,7],core:1,tint:2},
  {id:58,levels:[8,5,7,9,9,9,9],core:4,tint:0},
  {id:71,levels:[4,5,5,4],core:1,tint:2},
  {id:135,levels:[6,6,6,5],core:2,tint:1},
  {id:11,levels:[5,5,3,2],core:1,tint:0}
];
const ids=blocks.map(b=>b.id);
function build(m,world,lot,id){
  const k=ids.indexOf(id),{levels,core,tint}=blocks[k];
  const {x,z,yaw,w,d}=lot,cs=Math.cos(yaw),sn=Math.sin(yaw);
  const base=Terrain.level(x,z),L=w/2,D=d/2,bays=levels.length,bay=w/bays;
  const H=2.96,plinth=.52,top=Math.max(...levels),roof=plinth+top*H;
  const cx=i=>(i+.5)*bay-L,sy=f=>plinth+H*f;
  let seed=10591+id;
  function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  const pick=a=>a[Math.floor(rnd()*a.length)];
  const pale=['#b5b4ab','#c1bba8','#b7b3a5','#aba99f','#b7b6ac'];
  const accent=['#598086','#a16450','#8b825b'][tint],muted=['#68716f','#755750','#716749'][tint];
  const soot='#3d3935',inside='#252628',edge='#8c887f',joint='#625f59',metal='#424647';
  const ash=['#7b7266','#8d877f','#5b5652','#66554c','#999389'];
  const sides=[-1,1];
  // Bake the inverse terrain offset into each vertex. Even where a lot meets
  // a sloping approach, parapets line up and the balconies remain horizontal.
  function p(u,y,v){
    const X=x+cs*u+sn*v,Z=z-sn*u+cs*v;
    return [X,base+y-Terrain.level(X,Z),Z];
  }
  const quad=(a,b,c,e,color)=>m.quad(p(...a),p(...b),p(...c),p(...e),color);
  const tri=(a,b,c,color)=>m.tri(p(...a),p(...b),p(...c),color);
  const solid=(u,y,v,a,b,c,label)=>world.solid(...p(u,y,v),a,b,c,label,yaw);
  function box(u,y,v,a,b,c,color,label){
    const ring=h=>[p(u-a/2,h,v-c/2),p(u+a/2,h,v-c/2),p(u+a/2,h,v+c/2),p(u-a/2,h,v+c/2)];
    m.prism(ring(y-b/2),ring(y+b/2),color);
    if(label)solid(u,y,v,a,b,c,label);
  }
  function beam(a,b,t,color,hit=false){
    const first=p(...a),last=p(...b);
    m.beam(...first,...last,t,color);
    if(hit)world.line(...first,...last,t*.56,'Балка');
  }
  // An elevation in its own coordinates. Horizontal distances are measured
  // along the wall, depth is positive outwards. A frame sits above its panel.
  function elevation(sign,end=false,offset=end?L:D){
    const point=(u,y,r)=>end?[sign*(offset+r),y,u]:[u,y,sign*(offset+r)];
    function rect(u,y,a,b,color,r=.035){
      quad(point(u-a/2,y-b/2,r),point(u+a/2,y-b/2,r),
           point(u+a/2,y+b/2,r),point(u-a/2,y+b/2,r),color);
    }
    function crack(u,y,h){
      const cut=(a,b,c,e)=>tri(point(a,b,.055),point(a+.06,b,.055),point(c,e,.055),soot);
      const reach=.17+.3*rnd(),mid=.22+.29*rnd();
      y-=rnd()*.43;h*=.58+.45*rnd();
      cut(u,y,u+reach,y-h*mid);cut(u+reach-.04,y-h*(mid-.04),u-.07,y-h*.67);
      cut(u-.05,y-h*.62,u+.39*rnd(),y-h);
      if(rnd()<.48)cut(u+reach*.9,y-h*mid,u+.34+rnd()*.41,y-h*.5);
    }
    return {point,rect,crack};
  }
  function opening(face,u,y,a,b,burnt,stair=false){
    const {rect,point}=face;
    const frame=burnt?'#534d46':pick(['#969389','#b4b1a1','#bfc1b6','#8c8a83']);
    const glass=burnt?pick(['#282828','#1d1d1e','#242325']):pick(['#3b4548','#373d3f','#485355','#525b5b','#2d3439']);
    if(burnt){
      // Blackening fans up from a broken lintel. Patches at different
      // heights break the repetitive window grid.
      const bot=y+b*.41,x0=u-a*.57,x1=u+a*.57;
      const rise=.16+.64*rnd(),shift=(rnd()-.5)*.8;
      for(let j=0;j<3;j++){
        const x=x0+(x1-x0)*j/3,z=x+(x1-x0)*.37;
        const h=rise*(.42+.85*rnd())+.17;
        quad(point(x,bot,.052),point(z,bot,.052),point(z+shift,bot+h,.052),
             point(x+shift,bot+h*(.62+.54*rnd()),.052),pick(['#786f65','#7c736a','#695e56']));
      }
      quad(point(x0,bot,.059),point(x1,bot,.059),point(x1-.07,bot+.27+rnd()*.37,.059),
           point(x0+.14,bot+.21+rnd()*.43,.059),'#4e4943');
    }
    rect(u,y,a+.21,b+.2,soot,.066);
    rect(u,y-.04,a+.09,b+.08,frame,.081);
    rect(u,y-.04,a,b,glass,.096);
    if(!burnt){
      rect(u-a*.1,y-.04,.075,b,frame,.111);
      if(stair||rnd()<.59)rect(u,y+.19*b,a,.067,frame,.113);
      if(!stair&&rnd()<.33)rect(u+.35*a,y-.05,a*.29,b-.1,'#737573',.108);
    }else if(rnd()<.48){
      const s=rnd()<.5?1:-1;
      tri(point(u-s*.47*a,y+.43*b,.11),point(u-s*.11*a,y+.42*b,.11),
          point(u-s*.39*a,y+.32-.61*rnd(),.11),'#7a817c');
      if(rnd()<.6)rect(u+s*.26*a,y+.29*b,.061,.35*b,frame,.12);
    }else if(rnd()<.35){
      const tilt=(rnd()-.5)*.86,dy=(rnd()-.5)*.29;
      quad(point(u-.56*a,y+dy-tilt,.12),point(u+.56*a,y+dy+tilt,.12),
           point(u+.56*a,y+dy+tilt+.18,.12),point(u-.56*a,y+dy-tilt+.18,.12),'#846e56');
      if(rnd()<.39)rect(u,y-.31,a+.18,.17,'#69584c',.127);
    }
    rect(u,y-b*.5-.105,a+.28,.08,burnt?edge:'#c5c1b4',.142);
  }

  function balcony(u,y,side,damaged){
    const e=elevation(side),a=bay*.81,dist=.99,left=u-a/2,right=u+a/2;
    const pt=(x,h,r)=>e.point(x,y+h,r);
    const open=damaged&&rnd()<.78;
    const color=open?joint:pick([accent,'#9b9990',muted,'#96938a']);
    // Concrete lip and underside, projecting far enough to shade the wall.
    quad(pt(left,.04,0),pt(right,.04,0),pt(right,.04,dist),pt(left,.04,dist),edge);
    quad(pt(left,-.14,0),pt(right,-.14,0),pt(right,-.14,dist),pt(left,-.14,dist),'#5f5c57');
    e.rect(u,y-.05,a,.18,'#aaa79f',dist);
    for(const dir of sides){
      const end=u+dir*a*.5;
      quad(pt(end,-.14,0),pt(end,-.14,dist),pt(end,.04,dist),pt(end,.04,0),joint);
      if(!open)quad(pt(end,0,.03),pt(end,0,dist),pt(end,.97,dist),pt(end,.97,.03),muted);
    }
    if(open){
      quad(pt(left,.08,dist),pt(u,.08,dist),pt(u-.18,.51,dist+.18),pt(left,.96,dist),joint);
      tri(pt(right,.04,dist),pt(right-.29,.04,dist),pt(right-.21,.73,dist-.07),metal);
    }else{
      e.rect(u,y+.54,a,.9,color,dist);
      e.rect(u,y+1.02,a+.04,.07,metal,dist+.025);
      for(const dir of sides)e.rect(u+dir*a*.262,y+.54,.045,.93,edge,dist+.02);
      if(!damaged&&rnd()<.29){
        e.rect(u,y+1.86,a,1.58,'#41494b',dist);
        for(let i=0;i<5;i++)e.rect(left+i*a*.25,y+1.86,.074,1.58,'#c7c2ac',dist+.025);
        e.rect(u,y+2.35,a,.07,'#b4b2a1',dist+.03);
        for(const end of [left,right])quad(pt(end,.99,.04),pt(end,.99,dist),pt(end,2.65,dist),pt(end,2.65,.04),'#636768');
        solid(u,y+1.79,side*(D+.53),a,1.6,.93,'Лоджия');
      }
    }
    solid(u,y+(open?.07:.44),side*(D+.5),a,open?.44:1.16,dist,'Балкон');
  }

  function entrance(u,face){
    face.rect(u,1.54,2.05,2.33,inside,.08);
    face.rect(u,1.47,1.56,2.03,'#415352',.105);
    face.rect(u+.33,1.45,.052,2,inside,.12);
    face.rect(u-.26,1.91,.54,.27,'#273337',.134);
    face.rect(u+.21,1.32,.072,.33,edge,.134);
    box(u,2.77,-D-.71,2.83,.21,1.62,edge,'Козырёк');
    box(u,.22,-D-.41,2.33,.44,.88,'#a09c91','Крыльцо');
    box(u,.145,-D-1.11,2.49,.29,.49,edge,'Крыльцо');
    box(u,.079,-D-1.57,2.67,.16,.46,joint,'Крыльцо');
    for(const s of sides)beam([u+s*1.14,1.12,-D-1.57],[u+s*1.14,1.47,-D-.09],.065,metal);
  }

  // Full-height cut ends show the old partitions and door frames above the
  // adjacent roofline. Only real concrete gets a collision volume here.
  function rooms(i,s){
    const n=levels[i],other=levels[i+s],u=cx(i)+s*bay/2;
    if(other==null||other>=n)return;
    const face=elevation(s,true,u*s);
    for(let f=other;f<n;f++){
      const y=sy(f),{rect}=face;
      for(const dir of sides){
        const v=dir*D*.52;
        rect(v,y+H*.5,D-.32,H-.23,pick(['#76655c','#838071','#656e69','#545557']),.034);
        rect(v,y+1.09,1.1,2.18,'#a59a85',.072);
        rect(v,y+1.04,.95,2.08,inside,.1);
        rect(v+dir*.86,y+.53,D*.27,1.03,'#56514d',.062);
      }
      const l=.49+rnd()*1.34;
      quad([u,y,0],[u+s*l,y,0],[u+s*l*.71,y+H*.64,0],[u,y+H,0],edge);
      solid(u+s*l*.46,y+1.03,0,l*.91,2.06,.12,'Перегородка');
      const span=.72+rnd()*1.2,v0=-D+.36,v1=-.28;
      const A=[u,y,v0],B=[u+s*span,y-.2,v0+.46],C=[u+s*span*.62,y-.33,v1-.72],E=[u,y,v1];
      if(f>other){
        quad(A,B,C,E,edge);
        quad(B,C,[C[0],C[1]-.16,C[2]],[B[0],B[1]-.16,B[2]],joint);
        solid(u+s*span*.41,y-.16,-D*.53,span*.82,.42,D-.74,'Плита');
        tri(B,[B[0]-.06,B[1],B[2]],[B[0]+s*.11,y-1.15,B[2]+.32],metal);
        const inset=s*(1.15+rnd()*.57),tip=s*(.6+rnd()*1.2);
        const R=[u,y,D-.24],S=[u+inset,y-.12,D-.61],T=[u+tip,y-.56,.31],U=[u,y,.21];
        quad(R,S,T,U,'#92897b');
        quad(S,T,[T[0],T[1]-.17,T[2]],[S[0],S[1]-.17,S[2]],joint);
        solid(u+inset*.46,y-.27,D*.48,Math.abs(inset)*.91,.54,D-.59,'Плита');
        // A collapsed room corner leans away from its original floor.
        if(rnd()<.63){
          const end=[u+tip,y-1.42,.09];
          quad(S,T,end,[u+tip*.63,y-1.17,D-.86],pick(ash));
          beam([u,y-1.05,D-.28],end,.07,soot,true);
        }
      }
    }
  }

  function brokenRoof(i,y){
    const u=cx(i),l=u-bay*.5,r=l+bay;
    // Bent slabs, torn facing and fragments left at the edge.
    for(const s of sides){
      const v=s*(D-.16),stump=.25+rnd()*1.27;
      const a=[l,y,v],b=[r,y,v],c=[r-.06,y+.41,v],e=[u-.22,y+stump,v],f=[l,y+.72,v];
      quad(a,b,c,e,joint);tri(a,e,f,edge);
      const above=[l+.1,y+.73,v+.12*s];
      quad(f,above,[u-.24,y+stump+.03,v+.12*s],e,'#ada496');
      tri([r-.46,y+.2,v],[r-.34,y+.28,v],[r-.37,y+1.67,v+.19*s],metal);
      solid(u,y+.33,v,bay,.66,.23,'Обломки');
    }
    for(let j=0;j<10;j++){
      const x0=u+bay*(rnd()-.5)*.74,v=(rnd()-.5)*(d-1.2),sz=.29+rnd()*.39;
      const A=[x0-sz,y,v-.5],B=[x0+sz*.4,y,v-.72],C=[x0+sz,y,v+.31],E=[x0-sz*.7,y,v+.41];
      const peak=[x0,y+.23+rnd()*.69,v];
      tri(A,B,peak,pick(ash));tri(B,C,peak,pick(ash));tri(C,E,peak,soot);tri(E,A,peak,pick(ash));
    }
    const a=[l+.05,y+.94,-D+.39],b=[r-.06,y+.26,-D+1.84],c=[r-.21,y+.09,1.61],e=[l+.2,y+.97,.23];
    quad(a,b,c,e,'#9b9184');
    quad(a,b,[b[0],b[1]-.23,b[2]],[a[0],a[1]-.25,a[2]],joint);
    for(let j=0;j<5;j++){
      const off=l+.26+j*.47;
      tri([off,y,-D],[off+.09,y,-D],[off+.23,y+.47+rnd()*1.36,-D-.33],metal);
    }
    solid(u,y+.23,0,bay,.48,d-.3,'Обломки');
  }

  function endWall(sign,n){
    const e=elevation(sign,true),{rect}=e;
    const panels=4,step=d/panels,h=sy(n);
    for(let i=0;i<panels;i++){
      const v=-D+step*(i+.5);
      for(let f=0;f<n;f++){
        const y=sy(f)+H*.5;
        rect(v,y,step-.067,H-.07,i===2?accent:pick(pale));
        if(i===2)opening(e,v,y,1.18,1.29,rnd()<.29,true);
        else if(rnd()<.28)e.crack(v-.68,y+1.32,1.88);
      }
    }
    // A faded painted street number, correctly oriented on both end walls.
    if(n>=4){
      const u=-D+step*1.06,cy=h-3.85;
      const segments=[[0,1.61,1.87,.37],[.84,.82,.39,1.62],[.84,-.82,.39,1.62],[0,-1.61,1.87,.37],
        [-.84,-.82,.39,1.62],[-.84,.82,.39,1.62],[0,0,1.87,.37]];
      const digit=['01246','01236','1256','02356','023456','012','0123456'][k];
      for(const slot of digit){
        const [dx,dy,a,b]=segments[Number(slot)];
        rect(u+sign*dx,cy+dy,a,b,muted,.085);
      }
    }
  }

  for(let i=0;i<bays;i++){
    const u=cx(i),n=levels[i],y=sy(n);
    // Single closed shell per column. Adjacent columns can step down by
    // several storeys without leaving an invisible full-height collision box.
    box(u,(y-.94)/2,0,bay,y+.94,d,joint,'Панельный дом');
    for(const side of sides){
      const face=elevation(side),front=side<0,stair=front&&i===core;
      const hasDeck=!stair&&(front?i===0||i===bays-2:i===1||i===bays-1);
      const {rect}=face;
      for(let f=0;f<n;f++){
        const low=sy(f),mid=low+H*.5;
        const exposed=n<top&&f>=n-2;
        const burnt=rnd()<(exposed?.84:.19+lot.damage*.076);
        rect(u,mid,bay-.069,H-.068,stair?accent:pick(pale));
        if(stair&&!f){entrance(u,face);continue;}
        if(stair){
          rect(u,mid,bay*.56,H-.07,muted,.048);
          opening(face,u,mid-.32,1.26,1.82,burnt,true);
        }else opening(face,u,mid+.06,hasDeck?bay*.65:1.68,1.45,burnt);
        if(f&&hasDeck)balcony(u,low+.09,side,burnt);
        else if(!stair&&rnd()<.08){
          const X=u+bay*.29;
          box(X,low+.39,side*(D+.22),.78,.47,.39,'#99968a');
          rect(X+.12,low+.39,.36,.33,'#474846',.438);
        }
        if((exposed||burnt)&&rnd()<.63)face.crack(u-bay*.47,low+H-.09,2.47);
      }
      if(!stair)rect(u,.25,.78,.26,inside,.078);
    }
    for(const dir of sides)rooms(i,dir);
    box(u,y+.095,0,bay-.009,.19,d+.18,n===top?'#505051':soot,'Крыша');
    if(n<top)brokenRoof(i,y+.2);
    else{
      for(const side of sides)box(u,y+.35,side*D,bay,.33,.23,edge,'Парапет');
      if(i!==core){
        box(u,y+.61,1.32,.79,.98,1.06,'#88837b','Вентиляция');
        box(u,y+1.12,1.32,1.02,.12,1.3,metal);
      }
    }
  }
  for(const s of sides)endWall(s,levels[s===1?bays-1:0]);
  const hall=cx(core);
  box(hall,roof+1.27,-.63,bay,2.16,3.98,'#8e8b81','Надстройка');
  box(hall,roof+2.42,-.63,bay+.4,.18,4.27,metal,'Крыша');
  const face=elevation(-1,false,2.62);
  face.rect(hall,roof+1.14,1.07,1.88,soot,.035);
  for(let j=0;j<4;j++)face.rect(hall,roof+1.45+j*.091,.64,.043,edge,.066);
  if(bays>4){
    beam([hall+.77,roof+2.51,.64],[hall+1.11,roof+5.23,.38],.054,metal,true);
    beam([hall+.23,roof+4.94,.39],[hall+1.94,roof+4.94,.39],.045,metal);
  }

  // A concrete apron and broken bench beside the entrance. Ground furniture
  // follows the local yard grade rather than floating off its foundation.
  const path=lot.front-lot.roadWidth*.5-2.4;
  if(m.surface){
    const [X,,Z]=p(hall,0,-D-path*.47);
    m.surface.flat(X,.021,Z,2.32,path*.94,'#817c70',yaw);
    const [X2,,Z2]=p(0,0,-D-2.24);
    m.surface.flat(X2,.02,Z,w*.89,1.88,'#7f7c74',yaw);
  }
  const u=hall+(hall>0?-1:1)*2.65,v=-D-3.41;
  const [bx,,bz]=p(u,0,v);
  if(Race.clearance(bx,bz)>1.9&&Utilities.clear(bx,bz,1.4)){
    for(const s of sides){
      const [X,,Z]=p(u+.74*s,0,v);
      m.box(X,.23,Z,.12,.46,.47,metal,yaw);
    }
    m.box(bx,.47,bz,1.91,.09,.46,'#775849',yaw);
    m.box(bx-sn*.21,.76,bz-cs*.21,1.43,.22,.07,'#6d5749',yaw);
    world.solid(bx,.4,bz,1.91,.8,.49,'Скамья',yaw);
  }
  // A worn swing frame or a discarded service cabinet in the apron on the
  // road side. Keep the footprints clear of roads, utilities and other props.
  const a=hall>0?-2.53:2.53,b=-D-6.49;
  const [X,,Z]=p(a,0,b),grade=Terrain.level(X,Z)-base;
  if(Race.clearance(X,Z)>2.35&&Utilities.clear(X,Z,2)&&!world.hit({x:X,y:1,z:Z})){
    if(k%2===0){
      const post='#874f40';
      for(const s of sides){
        const end=a+1.57*s;
        for(const t of sides)beam([end,grade-.43,b+.89*t],[end,grade+2.29,b],.087,post,true);
        beam([end,grade+.77,b-.52],[end,grade+.77,b+.52],.065,'#59726d');
      }
      beam([a-1.68,grade+2.26,b],[a+1.68,grade+2.26,b],.11,post,true);
      const dx=a-.62;
      for(const s of sides)beam([dx+s*.29,grade+2.24,b],[dx+s*.29,grade+.54,b+.12],.036,metal);
      box(dx,grade+.51,b+.1,.82,.084,.36,'#62503c','Качели');
      beam([a+.84,grade+2.25,b],[a+.88,grade+1.6,b],.035,metal);
      beam([a+.37,grade+2.25,b],[a+.42,grade+.79,b],.035,metal);
      if(m.surface)m.surface.flat(X,.021,Z,3.8,2.4,'#615341',yaw);
    }else{
      box(a,grade+.47,b,2.34,1.76,1.11,muted,'Шкаф');
      box(a,grade+1.38,b,2.48,.094,1.21,joint);
      const doors=elevation(-1,false,.57-b);
      for(const s of sides){
        const du=a+.57*s;
        doors.rect(du,grade+.72,1.06,1.1,'#73756c');
        for(let i=0;i<4;i++)doors.rect(du,grade+.84+.092*i,.61,.039,metal,.058);
        doors.rect(du-.36*s,grade+.54,.062,.27,metal,.058);
      }
    }
  }
  const damaged=levels.indexOf(Math.min(...levels)),drop=cx(damaged);
  const scatter=(side,size)=>addBuilding.fragments(m,world,p(drop,0,side*(D+1.5*size)),
    side>0?yaw:yaw+Math.PI,pale[k%pale.length],joint,accent,'panel',size);
  const rear=scatter(1,1.22);
  if((!rear||top-levels[damaged]>=2)&&Math.abs(drop-hall)>3.4&&!Shops.hasStorefront(id,'panel'))scatter(-1,.94);
  const mid=levels[Math.floor(bays*.5)],fireY=sy(mid)+(mid===top?.26:.85);
  return {height:roof+2.51,fireY};
}
G.Panels={ids,build};
})(window);
