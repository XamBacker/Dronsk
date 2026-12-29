/*
 * Local X follows the ridge. The street is at -Z. Damage changes the structure
 * itself, including the collision volumes, so exposed upper floors stay open.
 */
window.addBuilding = function addBuilding(m, world, random, lot) {
  'use strict';
  const {x,z,yaw=0,w,d,kind,damage=0}=lot;
  const L=w/2, D=d/2, slab=kind==='slab', hall=kind==='works';
  const R=random, pick=a=>a[Math.floor(R()*a.length)], sign=R()<.5?1:-1;
  const C=Math.cos(yaw), S=Math.sin(yaw);
  const p=(u,y,v)=>[x+C*u*sign+S*v,y,z-S*u*sign+C*v];
  const quad=(a,b,c,e,color)=>{
    if(a[1]===0&&b[1]===0&&c[1]>0&&e[1]>0)m.wall(p(...a),p(...b),p(...c),p(...e),color);
    else m.quad(p(...a),p(...b),p(...c),p(...e),color);
  };
  const tri=(a,b,c,color)=>m.tri(p(...a),p(...b),p(...c),color);
  const solid=(u,y,v,a,b,c,label='Дом')=>world.solid(...p(u,y,v),a,b,c,label,yaw);
  function box(u,y,v,a,b,c,color,hit=false){
    const foot=m.box(...p(u,y,v),a,b,c,color,yaw,Math.abs(y-b/2)<.001);
    if(hit){
      const extra=foot<0?-foot:0;
      solid(u,y-extra/2,v,a,b+extra,c,hit);
    }
  }
  function beam(a,b,t,color,collision=false){
    const from=p(...a),to=p(...b);
    m.beam(...from,...to,t,color);
    if(collision)world.line(...from,...to,t*.55,'Балка');
  }
  // Two crossed strips give roof trusses thickness from above and from the street.
  function timber(a,b,t,color){
    const [u,y,v]=a,[x1,y1,z1]=b;
    quad([u-t,y,v],[u+t,y,v],[x1+t,y1,z1],[x1-t,y1,z1],color);
    quad([u,y-t,v],[u,y+t,v],[x1,y1+t,z1],[x1,y1-t,z1],'#382e28');
    world.line(...p(...a),...p(...b),t,'Стропила');
  }
  const plaster=pick(slab?['#afa999','#b8b2a1','#a19e92','#aaaa9d','#a19484']:
    hall?['#966d58','#957763','#797975','#998f7c']:['#bcb095','#b8b7ab','#a8aba2','#987663','#ae9b82','#adb0a4','#b49d81']);
  const trim=pick(['#85928d','#b7b2a8','#9d9890','#9c947f','#737f7d']);
  const roof=pick(['#625d56','#726963','#655954','#565b58','#696d68','#83584a','#644d43']);
  const slate='#494b49', soot='#393734', iron='#424543', shade='#232629', brick='#885e49';
  const base=pick(['#6a645c','#69564b','#655e58','#525a57']);
  const sides=[-1,1];
  let height=0,fireY=0;

  // Project flat architectural detail on either the long or short elevation.
  function wall(side,end=false){
    const plane=(u,y,t)=>end?[side*(L+t),y,u]:[u,y,side*(D+t)];
    function rect(u,y,a,b,color,t=.02){
      quad(plane(u-a/2,y-b/2,t),plane(u+a/2,y-b/2,t),
        plane(u+a/2,y+b/2,t),plane(u-a/2,y+b/2,t),color);
    }
    function shard(u,y,a,b,color,t=.042){
      tri(plane(u-a*.5,y,t),plane(u+a*.5,y,t),plane(u+a*(R()-.5),y+b,t),color);
    }
    function crack(u,y,h){
      const cut=(a,b,c,e)=>tri(plane(a,b,.025),plane(a+.055,b,.025),plane(c,e,.025),soot);
      cut(u,y,u+.35,y-h*.51);cut(u+.28,y-h*.45,u-.05,y-h*.71);
      cut(u-.08,y-h*.69,u+.13,y-h);cut(u+.29,y-h*.47,u+.55,y-h*.62);
    }
    function windowPane(u,y,a,b,broken,detail){
      if(broken){
        const stain=pick(['#474441','#56524c','#655c51']);
        const left=u-a*(.38+R()*.22),right=u+a*(.23+R()*.32),sill=y+b*.43;
        quad(plane(left,sill,.03),plane(right,sill,.03),
             plane(right-.23,sill+.16+R()*.77,.03),plane(left+.04,sill+.2+R()*.68,.03),stain);
      }
      rect(u,y,a+.18,b+.19,broken?base:trim,.04);
      rect(u,y,a,b,broken?shade:pick(['#364149','#343a3b','#4a5354','#2e3537']),.062);
      if(detail){
        if(!broken){
          rect(u-a*.085,y,.065,b,trim,.08);
          rect(u,y+b*.21,a,.064,trim,.08);
          shard(u+a*.21,y+b*.41,a*.45,-.17*b,'#626862',.084);
        }else if(R()<.5){
          shard(u-.15*a,y+b*.49,a*.65,-.45*b,'#777e79',.08);
        }else{
          quad(plane(u-a*.55,y-.18,.09),plane(u+a*.55,y+.14,.09),
               plane(u+a*.55,y+.29,.09),plane(u-a*.55,y-.03,.09),'#74604e');
        }
        rect(u,y-b*.5-.09,a+.29,.105,'#ada694',.11);
      }
    }
    return {rect,shard,crack,windowPane};
  }

  function rubble(left,right,y,n){
    const width=right-left;
    for(let i=0;i<n;i++){
      const radius=.34+R()*.69, u=left+radius+R()*Math.max(0,width-2*radius);
      const v=(R()-.5)*(d-1.6),ry=.2+R()*.51;
      const col=pick([soot,'#726c63','#80776c','#564c45','#765341','#8c877d']);
      const a=[u-radius,y+.03,v-.51*radius],b=[u+radius,y+.03,v-.69*radius];
      const c=[u+radius*.79,y+.03,v+.73*radius],e=[u-radius*.57,y+.03,v+.71*radius];
      const f=[u-radius*.45,y+ry,v-.28],g=[u+radius*.63,y+ry*.81,v+.31];
      quad(a,b,g,f,col);quad(e,f,g,c,base);tri(b,c,g,col);tri(a,e,f,soot);
      if(i%2===0)quad([u-.2,y+.06,v-.3],[u+.43,y+.09,v-.23],[u+.31,y+.67,v+.09],[u-.25,y+.53,v+.06],col);
    }
    // A tilted concrete floor fragment with its cut edge showing.
    const a=left+width*.13,b=left+width*.63;
    quad([a,y+.56,-D+.45],[b,y+.1,-D+1.6],[b,y+.24,.4],[a,y+.69,-.32],'#827c71');
    quad([a,y+.56,-D+.45],[b,y+.1,-D+1.6],[b,y,-D+1.6],[a,y+.4,-D+.45],'#45413b');
    solid(left+width*.5,y+.2,0,width,.4,d,'Обломки');
  }

  if(slab){
    const floorH=3.03, floors=3+Math.floor(R()*3), bays=Math.max(5,Math.round(w/3.46));
    const dx=w/bays, cut=Math.max(2,Math.floor(bays*(.32+.34*R()))), accent=pick(['#847665','#737f7c','#885f51']);
    const levels=[];
    for(let i=0;i<bays;i++){
      const gap=Math.abs(i-cut);
      levels.push(!damage?floors:damage===1?
        floors-(gap===0?2:gap===1?1:0):
        i<cut-1?floors:i===cut-1?floors-1:i===cut?1:Math.floor(R()*2));
    }
    const a=wall(-1),b=wall(1);
    // Construct contiguous surviving runs instead of hiding a full-sized box.
    for(let i=0;i<bays;){
      const n=levels[i];let j=i+1;
      while(j<bays&&levels[j]===n)j++;
      const l=-L+i*dx,r=-L+j*dx,u=(l+r)/2,y=n*floorH,len=r-l;
      if(n){
        box(u,y/2,0,len-.008,y,d,plaster,'Дом');
        box(u,y+.11,0,len+.02,.22,d+.19,slate,'Крыша');
        for(const face of [a,b]){
          face.rect(u,.37,len,.74,base);
          for(let f=1;f<n;f++)face.rect(u,f*floorH,len,.08,'#716f67');
        }
        if(n===floors&&len>5){
          box(u,y+.94,.7,3.54,1.56,2.68,'#878278','Надстройка');
          box(u,y+1.79,.7,3.84,.17,2.98,iron);
          height=Math.max(height,y+1.88);
        }
        height=Math.max(height,y+.23);
      }else{
        box(u,.18,0,len,.36,d,soot,'Фундамент');
      }
      if(i<=bays/2&&j>bays/2)fireY=y+(n===floors ? len>5 ? 1.85 : .26 : .74);
      if(n<floors){
        const ground=y+(n ? .23 : .36);
        rubble(l,r,ground,Math.min(6,2+j-i));
        // Exposed room: burnt wallpaper, window holes, concrete nibs, rebar.
        const h=ground+1+R()*1.5;
        height=Math.max(height,ground+2.6);
        // Strips of wallpaper, a burned door opening and a sheared internal partition.
        const wallH=h-ground;
        box(l+.13,(h+ground)/2,0,.24,wallH,d-.4,'#655f57','Стена');
        quad([l+.275,ground,-D+.3],[l+.275,h,-D+.3],
             [l+.275,h,-.7],[l+.275,ground,-.7],i%2?'#766b59':'#697065');
        const partitionY=ground+wallH*.78;
        quad([l+.26,ground,-.91],[l+.26,h,-.91],[u+.43,partitionY,-.91],[u+.43,ground,-.91],base);
        quad([l+.42,ground,-.93],[l+.42,partitionY,-.93],
          [l+1.32,partitionY,-.93],[l+1.32,ground,-.93],shade);
        solid((l+u+.69)*.5,(ground+partitionY)*.5,-.91,len*.5+.17,wallH*.78,.14,'Перегородка');
        box(u,ground+.45,D-.23,len,.9,.42,base,'Стена');
        for(let k=0;k<4;k++){
          const x0=l+len*k*.25,x1=x0+len*.25;
          const rise=.95+R()*1.33;
          quad([x0,ground+.89,D],[x1,ground+.89,D],
               [x1-.06,ground+rise,D],[x0+.08,ground+rise*.83,D],base);
        }
        const v=ground+.29;
        quad([l,v,-D],[r,v,-D+1.6],[r-.51,v-.6,-D-.24],[u+.15,v-.84,-D-.51],base);
        tri([l+.25,v+.03,-D],[u+.15,v-.81,-D-.51],[l+.94,ground+.1,-D-.22],soot);
        beam([l+.12,h,-D+.3],[r-.25,ground+.11,-D+2],.18,'#57504a',true);
        for(let k=0;k<3;k++){
          const u0=l+len*(.15+.31*k);
          tri([u0,ground,-D+.2],[u0+.09,ground,-D+.2],[u0-.18,ground+.8+R(),-D+.13],iron);
        }
      }
      i=j;
    }
    for(let i=0;i<bays;i++){
      const u=-L+dx*(i+.5),n=levels[i],stair=i===Math.floor((bays-1)/2);
      if(!n)continue;
      if(i)a.rect(u-dx*.5+.03,n*floorH/2,.055,n*floorH,'#746f68');
      if(stair)a.rect(u,n*floorH/2,dx-.11,n*floorH,accent,.024);
      for(let f=0;f<n;f++){
        const y=f*floorH+1.63;
        const broken=R()<.1+damage*.25;
        if(!f&&stair){
          a.rect(u,1.19,1.81,2.38,shade,.05);
          box(u,2.54,-D-.24,2.74,.19,.56,base);
        }else{
          a.windowPane(u,y,stair?1.13:1.75,1.4,broken,!stair&&(i+f)%3===0);
        }
        b.windowPane(u,y,1.8,1.42,R()<.08+damage*.22,false);
        if(f&&i%3===0&&!stair&&(!broken||R()>.6)){
          // Overhanging concrete balconies, some reduced to a bare slab.
          const h=f*floorH+.21;
          a.rect(u,h,2.52,.23,base,.51);
          quad([u-1.26,h,-D],[u+1.26,h,-D],[u+1.26,h,-D-.5],[u-1.26,h,-D-.5],slate);
          if(!broken){
            a.rect(u,h+.49,2.47,.86,accent,.48);
            a.rect(u,h+.93,2.54,.075,iron,.5);
            for(const s of sides)quad([u+s*1.23,h,-D],[u+s*1.23,h,-D-.48],
              [u+s*1.23,h+.9,-D-.48],[u+s*1.23,h+.9,-D],base);
          }
        }
      }
      if(damage&&R()<.42)a.crack(u+dx*.29,n*floorH-.1,2.42);
      if(n<floors){
        const y=n*floorH;
        quad([u-dx*.48,y,-D-.026],[u+dx*.48,y,-D-.026],
          [u+dx*.4,y-.21,-D-.026],[u-dx*.47,y-.58,-D-.026],base);
        tri([u-dx*.45,y,-D-.031],[u-dx*.27,y,-D-.031],[u-dx*.41,y-1.42,-D-.031],soot);
      }
    }
    for(const s of sides){
      const face=wall(s,true),n=levels[s===1?bays-1:0];
      if(!n)continue;
      face.rect(-D*.65,n*floorH/2,d*.15,n*floorH,accent);
      for(let f=0;f<n;f++)face.windowPane(D*.23,f*floorH+1.63,1.42,1.46,R()<.4,false);
      if(damage)face.crack(-1,n*floorH,3.9);
    }
    if(damage){
      const u=(cut+.5)*dx-L;
      addBuilding.fragments(m,world,p(u,0,D+1.68),yaw,plaster,base,accent,'panel',1.14);
    }
    return {height,fireY};
  }

  const eave=hall?5.4+R()*1.6:3.21+R()*.65;
  const rise=hall?d*.13:d*(.228+R()*.115),ridge=eave+rise;
  const collapsed=damage===2;
  const cut=collapsed?-L+w*(.28+R()*.13):L;
  const end=collapsed?cut:L+.26;
  const doors=hall?Math.max(3,Math.floor(w/5.5)):Math.max(3,Math.floor(w/3.1));
  const bay=w/doors,front=wall(-1),back=wall(1);
  // A black ceiling is visible through a missing skin of the roof.
  box((cut-L)*.5,eave*.5,0,cut+L,eave,d,plaster,'Дом');
  m.flat(...p((cut-L)*.5,eave+.025,0),cut+L,d,soot,yaw);
  for(const s of sides){
    const face=s===-1?front:back;
    face.rect((cut-L)*.5,.27,cut+L,.54,base);
    face.rect((cut-L)*.5,eave-.15,cut+L,.3,base);
    for(let i=0;i<doors;i++){
      const u=-L+(i+.5)*bay;
      if(u+bay*.37>cut)break;
      if(s===-1&&i===(collapsed?0:Math.floor(doors/2))){
        const a=hall?Math.min(4.4,bay*.83):1.24, h=hall?4.25:2.44;
        face.rect(u,h/2,a+.28,h+.14,base,.03);
        face.rect(u,h/2,a,h,pick([shade,'#4e524d','#624f40']),.055);
        face.rect(u,h/2,a*.04,h,iron,.07);
        if(hall){
          face.rect(u,h*.84,a,.12,iron,.08);
          face.rect(u,h*.36,a,.12,iron,.08);
        }else{
          box(u,2.59,-D-.19,1.91,.145,.55,slate);
          box(u,.115,-D-.24,1.78,.23,.55,base);
        }
      }else{
        const broken=R()<damage*.36+.09;
        face.windowPane(u,hall?eave-.97:1.81,hall?bay*.73:1.47,hall?1.17:1.55,broken,true);
        if(hall)face.rect(u-bay*.44,eave*.5,.16,eave,base,.085);
      }
    }
    if(damage||R()<.62)face.crack(-L+.3,eave-.18,2.47);
    face.rect(-L+.36,.68,.72,.32,brick,.03);
    face.rect(-L+.23,.92,.46,.17,brick,.03);
  }
  for(const s of sides){
    if(collapsed&&s===1)continue;
    const face=wall(s,true);
    tri([s*L,eave,-D],[s*L,eave,D],[s*L,ridge,0],hall?base:plaster);
    face.rect(0,.27,d,.54,base);
    face.rect(0,eave-.1,d,.19,base);
    for(const t of sides){
      const cut=s*(L+.26),edge=t*(D+.29);
      quad([cut,eave,edge],[cut,ridge,0],[cut,ridge-.17,0],[cut,eave-.17,edge],base);
    }
    face.rect(0,eave+rise*.37,.91,.72,base,.05);
    face.rect(0,eave+rise*.37,.69,.52,shade,.073);
    for(const t of sides)face.windowPane(D*.47*t,hall?eave-1.1:1.81,
      hall?D*.69:1.36,hall?1.38:1.47,R()<damage*.24+.1,!hall&&s===-1);
  }
  if(collapsed){
    const width=L-cut,mid=(cut+L)*.5;
    box(mid,.13,0,width,.26,d,soot,'Фундамент');
    rubble(cut,L,.265,hall?10:7);
    // Surviving wall segments stop at different heights around a broken corner.
    for(const s of sides){
      const n=hall?6:5,step=width/n;
      for(let i=0;i<n;i++){
        const l=cut+i*step,r=l+step;
        const h=.35+(s===1?.83:.4)*(1-i/n)*eave*(.37+.63*R());
        const peak=h+R()*(eave-h)*.43;
        const side=s*D,inside=side-s*.31;
        quad([l,.26,side],[r,.26,side],[r,h,side],[l,h,side],plaster);
        const left=l+step*R()*.23,right=r-step*R()*.28;
        quad([l,h,side],[r,h,side],[right,h+(peak-h)*.74,side],[left,peak,side],base);
        if(i%2)tri([left,peak,side],[left+.37,h+(peak-h)*.81,side],[left+.12,peak+.17,side],brick);
        quad([l,.26,inside],[r,.26,inside],[r,h,inside],[l,h,inside],base);
        quad([l,h,side],[r,h,side],[r,h,inside],[l,h,inside],brick);
        const hc=h+(peak-h)*.68;
        solid((l+r)*.5,hc*.5,(side+inside)*.5,step,hc,.32,'Стена');
      }
    }
    const h=eave*(.54+.35*R());
    // Tilted roofing sheets still hang on one broken support.
    quad([cut,eave*.72,-D+.32],[mid,eave*.34,-D+.5],
      [mid+.48,.41,-D+1.56],[cut+.13,.53,-D+1.43],roof);
    quad([mid,.32,.11],[L-.44,.51,D-.6],[L-.65,.32,-.64],[mid+.14,.37,-1.41],slate);
    solid((mid+cut)*.5,eave*.24,-D+.92,width*.5,eave*.48,1.05,'Обломки');
    beam([cut,h+.15,D*.65],[mid,.38,-D*.7],.25,iron,true);
    beam([cut,eave-.04,-D*.78],[L-.54,.32,D*.57],.31,base,true);
    box(cut+.11,eave*.44,0,.2,eave*.88,d-.15,'#504942','Стена');
    box(cut+.23,1.25,.25,.07,2.46,1.23,shade);
    fireY=.73;
  }

  const l=-L-.26,r=end,edge=D+.29;
  const holeCenter=damage===1?w*(R()-.5)*.24:cut;
  const holeWidth=w*(.16+R()*.15);
  for(const side of sides){
    const e=side*edge;
    const pitch=(ridge-eave)/edge;
    const patch=(u,v,b,h,color)=>{
      const pt=(i,j)=>[u+i*b,ridge-pitch*(v+j*h)+.035,side*(v+j*h)];
      quad(pt(0,0),pt(1,0),pt(1,1),pt(0,1),color);
    };
    function panel(a,b){
      const n=Math.max(1,Math.ceil((b-a)/(hall?3.7:2.7)));
      for(let i=0;i<n;i++){
        const t=a+(b-a)*i/n,u=a+(b-a)*(i+1)/n;
        quad([t,eave,e],[u,eave,e],[u,ridge,0],[t,ridge,0],i===0||R()>.22?roof:base);
        if(i)patch(t,.08,.065,D,slate);
      }
      quad([a,eave,e],[b,eave,e],[b,eave-.17,e],[a,eave-.17,e],iron);
      if(b-a>2.7)patch(a+.34,D*.13,(b-a)*.31,D*.52,pick([slate,base,'#79756e']));
    }
    if(damage===1&&(side===-1||R()<.65)){
      const a=holeCenter-holeWidth*.5,b=holeCenter+holeWidth*.5;
      panel(l,a);panel(b,r);
      const middle=.5*(a+b);
      const outward=side*(D+.026);
      quad([a-.36,eave-.3,outward],[a+.08,eave-.23,outward],
           [a+.24,eave-1.77,outward],[a-.13,eave-.69,outward],base);
      tri([b-.06,eave,outward],[b+.47,eave,outward],[b+.28,eave-1.2,outward],soot);
      const q=(u,t)=>[u,ridge-t*rise,t*e];
      quad(q(a,.05),q(a,1),q(a+.18,.98),q(middle-.29,.38),roof);
      quad(q(b,.1),q(b,.88),q(middle+.19,.84),q(b-.15,.27),roof);
      timber([a,eave+.14,e*.88],[b,eave+.35,e*.82],.06,soot);
      for(let k=0;k<3;k++){
        const u=a+(b-a)*(k+.5)/3;
        timber([u,eave,e],[u,ridge,0],.068,base);
      }
    }else{
      panel(l,r);
    }
    if(collapsed){
      timber([cut-.04,eave,e],[cut-.04,ridge,0],.105,soot);
      timber([cut,ridge,0],[cut+w*.12,eave+.4,e*.78],.09,base);
    }
  }
  box((l+r)/2,ridge,0,r-l,.135,.23,slate);
  // A terraced roof hull follows the pitch and leaves the broken central bay open.
  const skirt=(a,b)=>{
    for(let i=0;i<5;i++){
      solid((a+b)*.5,eave+rise*(i+.5)/5,0,b-a,rise/5,d*(.9-i*.2),'Крыша');
    }
  };
  if(damage===1){
    skirt(-L,holeCenter-holeWidth*.5);skirt(holeCenter+holeWidth*.5,L);
    world.line(...p(holeCenter-holeWidth*.5,ridge,0),...p(holeCenter+holeWidth*.5,ridge,0),.12,'Конёк');
  }else skirt(-L,cut);
  height=ridge+.08;
  if(!hall||R()<.36){
    const u=-L+Math.min(1.7,(cut+L)*.45),v=D*.29;
    const h=ridge+.45+.86*R();
    box(u,(h+eave)/2,v,.67,h-eave,.71,pick([brick,base,soot]),'Труба');
    box(u,h,v,.82,.22,.85,slate);
    m.flat(...p(u,h+.119,v),.52,.54,shade,yaw);
    height=h+.119;
  }
  if(!collapsed)fireY=damage===1?eave+.39:ridge;
  if(hall&&damage){
    const u=collapsed?(cut+L)/2:holeCenter;
    const front=addBuilding.fragments(m,world,p(u,0,-D-1.6),yaw+Math.PI,plaster,brick,roof,'sheet');
    if(collapsed||!front)addBuilding.fragments(m,world,p(u,0,D+1.6),yaw,plaster,brick,roof,'sheet',.86);
  }
  return {height,fireY};
};

// Scattered masonry beneath a specific damaged bay. Local +Z points away
// from its wall. Use the same projected materials as the parent structure.
window.addBuilding.fragments=function(m,world,[x,,z],yaw,finish,core,trim,type,k=1){
  if(Race.clearance(x,z)<2.24*k||!Rail.clear(x,z,2.24*k)||Lake.depth(x,z)||
     Terrain.cut(x,z)<-.03||world.hit({x,z,y:.32}))return false;
  // This decoration must not advance any of the street or building seeds.
  let seed=Math.imul(Math.round(x*997),1103515245)^Math.round(z*991);
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const pick=a=>a[Math.floor(rnd()*a.length)];
  const angle=yaw+(rnd()-.5)*.32,c=Math.cos(angle)*k,s=Math.sin(angle)*k;
  const pos=(u,h,v)=>{
    const X=x+c*u+s*v,Z=z-s*u+c*v;
    return [X,Terrain.cut(X,Z)+h*k,Z];
  };
  const ash='#4c4640',rust='#744b39',chips=[finish,finish,core,core,trim,ash,'#817970','#696259'];
  // A tilted plate with a snapped-off corner and exposed core. Sink the
  // base of each side below the local ground, including on uneven slopes.
  function slab(u,v,w,d,h,a,col){
    const cs=Math.cos(a),sn=Math.sin(a);
    const q=(i,j,y)=>pos(u+i*w*cs+j*d*sn,y,v+j*d*cs-i*w*sn);
    const shape=[[-.5,-.5,.08+rnd()*.4],[-.5+rnd()*.16,.37,.15+rnd()*.32],
      [.17-rnd()*.31,.5,.43+rnd()*.5],[.46,.12+rnd()*.12,1],[.5,-.5,.53+.4*rnd()]];
    const top=shape.map(([i,j,y])=>q(i,j,h*y));
    const base=shape.map(([i,j])=>q(i*.93,j*.87,-.06));
    for(let i=0;i<5;i++){
      const j=(i+1)%5;
      m.quad(base[i],base[j],top[j],top[i],i===2?ash:core);
    }
    m.quad(top[0],top[1],top[2],top[3],col);
    m.tri(top[0],top[3],top[4],col);
    return {q,top};
  }
  const dir=rnd()<.5?1:-1;
  const {q,top}=slab(-.29*dir,-.18,1.36+.56*rnd(),.7+.36*rnd(),.51+.16*rnd(),
    (dir<0?Math.PI:0)+.9*(rnd()-.5),finish);
  // Follow the triangulated face exactly as the crack crosses the fold.
  const seam=(i,t)=>top[i].map((p,j)=>top[0][j]+(p-top[0][j])*t+(j===1?.01:0));
  for(let i=1;i<4;i++){
    const a=seam(i,i%2?.61:.51),b=seam(i+1,i%2?.51:.61);
    m.tri(a,b,seam(i,i%2?.64:.54),ash);
  }
  if(type==='panel'){
    // Rusted reinforcement still embedded in a piece of concrete.
    for(let i=0;i<3;i++){
      const v=-.36+i*.25,t=.76+.23*rnd(),h=.37+.41*rnd();
      m.quad(q(.21,v,.23),q(.21,v+.045,.23),q(t,v+.045,h),q(t,v,h),rust);
      m.quad(q(.21,v,.21),q(.21,v,.25),q(t,v,h+.017),q(t,v,h-.017),ash);
    }
  }else if(type==='sheet'){
    // Twisted roofing with torn parallel ribs and an oxidised edge.
    const crest=.35+rnd()*.18;
    const edge=(i,j)=>pos((.48+.172*i)*dir,j===1?crest+i*.012+(i%2)*.12:-.04,
      j===0?-.92:j===1?-.53:.68-.13*(i%3));
    for(let i=0;i<7;i++)for(let j=0;j<2;j++)
      m.quad(edge(i,j),edge(i+1,j),edge(i+1,j+1),edge(i,j+1),i===6?rust:trim);
  }else{
    // Exposed brick course, still bonded together by pale mortar.
    const slant=.32*rnd()-.12;
    const end=(u,v,y)=>pos(dir*u,y,v+slant*u);
    for(let i=0;i<3;i++){
      const a=.54+i*.36,b=a+.33;
      m.quad(end(a,-.3,-.05),end(b,-.3,-.05),end(b,-.3,.33),end(a,-.3,.33),core);
      m.quad(end(a,-.3,.33),end(b,-.3,.33),end(b,-.62,.29),end(a,-.62,.29),core);
    }
    m.quad(end(.54,-.62,.29),end(1.59,-.62,.29),end(1.59,-.62,-.05),end(.54,-.62,-.05),core);
    m.quad(end(1.59,-.3,.33),end(1.59,-.62,.29),end(1.59,-.62,-.05),end(1.59,-.3,-.05),core);
    m.quad(end(.56,-.305,.31),end(1.57,-.305,.31),end(1.57,-.305,-.05),end(.56,-.305,-.05),finish);
    // A surviving staggered second course with its outer end broken off.
    const b=rnd()>.5?1.39:1.04;
    m.quad(end(.73,-.29,.29),end(b,-.29,.29),end(b,-.29,.49),end(.73,-.29,.49),core);
    m.quad(end(.73,-.29,.49),end(b,-.29,.49),end(b-.09,-.6,.47),end(.73,-.6,.47),finish);
    m.quad(end(b,-.29,.29),end(b,-.29,.49),end(b-.09,-.6,.47),end(b-.09,-.6,.25),core);
    m.quad(end(.73,-.29,.29),end(.73,-.29,.49),end(.73,-.6,.47),end(.73,-.6,.25),core);
    m.quad(end(.73,-.6,.25),end(.73,-.6,.47),end(b-.09,-.6,.47),end(b-.09,-.6,.25),core);
  }
  for(let i=0;i<3;i++){
    const u=(i===0?-1.26:i===1?.26:1.18)*dir+.26*(rnd()-.5);
    slab(u,(i===0?-.2:.52)+.42*(rnd()-.5),.5+.45*rnd(),.35+.3*rnd(),.15+.28*rnd(),
      (rnd()-.5)*2.1,i===1?trim:pick(chips));
  }
  for(let i=0;i<13;i++){
    const t=i*2.4+rnd()*.5,u=(1.34+.5*rnd())*Math.cos(t),v=(.68+.37*rnd())*Math.sin(t);
    const w=.12+rnd()*.23;
    const a=pos(u-w,-.04,v),b=pos(u+w*.43,-.04,v-w*.72),d=pos(u+w,-.04,v+w*.58);
    const top=pos(u,w*.76,v),col=pick(chips);
    m.tri(a,b,top,col);m.tri(b,d,top,core);m.tri(d,a,top,col);
  }
  // Bake contact shading, plaster flakes and fine material into the ground
  // atlas. This layer has no per-frame geometry or transparent overdraw.
  if(m.surface){
    const stamp=(u,h,v)=>[x+c*u+s*v,h,z-s*u+c*v];
    let a=stamp(1.7,.026,-.09);
    for(let i=1;i<=12;i++){
      const t=i*Math.PI/6,b=stamp((1.53+rnd()*.49)*Math.cos(t),.026,(.7+rnd()*.34)*Math.sin(t)-.09);
      m.surface.tri(stamp(0,.026,-.09),a,b,i%3?'#554d44':'#514941');a=b;
    }
    for(let i=0;i<52;i++){
      const t=rnd()*Math.PI*2,r=Math.sqrt(rnd()),w=(.09+.37*rnd())*(1-.5*r);
      const u=2.2*r*Math.cos(t),v=1.17*r*Math.sin(t);
      m.surface.flat(...stamp(u,.027+i*.00002,v),k*w,k*w*(.23+.46*rnd()),pick(chips),angle+3*rnd());
    }
  }
  return true;
};
