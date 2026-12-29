// Coordinates in the road frame. A site is centred on a straight street,
// with +Z along the traffic direction and y=0 just below the pavement.
(function(G){
'use strict';
const sides=[-1,1];
function frame(m,world,{x,z,yaw,width=0}){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const p=(u,y,v)=>[x+u*c+v*s,y,z+v*c-u*s];
  const quad=(a,b,c,d,col)=>m.quad(p(...a),p(...b),p(...c),p(...d),col);
  const tri=(a,b,c,col)=>m.tri(p(...a),p(...b),p(...c),col);
  const solid=(u,y,v,w,h,d,label)=>world.solid(...p(u,y,v),w,h,d,label,yaw);
  function box(u,y,v,w,h,d,col,label){
    m.box(...p(u,y,v),w,h,d,col,yaw);
    if(label)solid(u,y,v,w,h,d,label);
  }
  function beam(a,b,w,col,label){
    m.beam(...p(...a),...p(...b),w,col);
    if(label)world.line(...p(...a),...p(...b),w*.56,label);
  }
  // Décor is stable for each site without changing the map's random stream.
  let seed=(Math.imul(Math.round(x*97),1103515245)^Math.round(z*997))>>>0;
  const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  const pick=a=>a[Math.floor(rand()*a.length)];
  // Plane at a signed offset, either perpendicular or parallel to the street.
  function face(offset,along=false){
    const vertex=(x,y,t=0)=>along?[offset+Math.sign(offset)*t,y,x]:[x,y,offset+Math.sign(offset)*t];
    function rect(x,y,w,h,col,t=.022){
      quad(vertex(x-w/2,y-h/2,t),vertex(x+w/2,y-h/2,t),
           vertex(x+w/2,y+h/2,t),vertex(x-w/2,y+h/2,t),col);
    }
    return {vertex,rect};
  }
  return {p,quad,tri,solid,box,beam,rand,pick,face,half:width*.5};
}

function arch(m,world,site){
  const {p,quad,tri,solid,box,rand,pick,face,half}=frame(m,world,site);
  // Matching walk-ups either straddle the street or form the side of
  // a court. Only the original gatehouses carry the barrel vault.
  const gate=!site.wing;
  const L=gate?14.52:site.w*.5,D=4.8,R=gate?(half+1.91)/1.5*.70:0,H=12.8,top=6.35;
  site.opening=R*2;
  const plaster=pick(['#b2a898','#aaa99e','#ad9b89','#b6ad98']);
  const trim=pick(['#927865','#717f7f','#806d62']);
  const stone='#a09b8b',slate='#50514c',iron='#484746',soot='#3b3a36',black='#262728';
  if(!gate)box(0,H*.5-.16,0,2*L,H+.32,2*D,plaster,'Жилой дом');
  else{
    const label='Подворотня',curb=.2,clear=R-curb;
    // The stone feet sit flush with the narrow curb. Both sides
    // of the gate are measured from the same through lane.
    site.clearWidth=2*clear;
    m.surface.flat(...p(0,.0473,0),2*R,2*D,'#484949',site.yaw);
    for(const s of sides){
      const u=s*(L+R)/2;
      box(u,H*.5-.16,0,L-R,H+.32,2*D,plaster,label);
      const inside=face(s*R,true);
      inside.rect(0,2.25,2*D,4.52,'#686358',-.024);
      inside.rect(0,.92,2*D,1.84,'#475451',-.045);
      inside.rect(0,1.82,2*D,.083,'#a5a08c',-.061);
      inside.rect(0,.16,2*D,.32,soot,-.06);
      for(let i=-1;i<=1;i++)inside.rect(i*2.7,2.2,.062,4.4,'#474640',-.054);
      const edgeX=s*(R-curb*.5);
      box(edgeX,.095,0,curb,.19,D*2,slate,label);
      for(const v of sides){
        box(edgeX,.58,v*4.43,curb,1.13,.37,stone,label);
        face(v*4.615).rect(edgeX,.82,curb,.18,'#655342');
        // Fan out the approach from the projecting curb to the full
        // width of the street. The asphalt and sidewalk meet exactly,
        // with no seam underneath the arch or grass across the lane.
        const far=12,outer=half+1.7;
        const at=(u,h,d)=>p(s*u,h,v*d);
        m.surface.quad(at(0,.0473,D),at(R,.0473,D),
          at(half+.13,.0473,far),at(0,.0473,far),'#505355');
        m.surface.quad(at(clear,.0475,D),at(outer,.0475,D),
          at(outer,.0475,far),at(half,.0475,far),'#79756b');
        // Taper the raised kerb down to grade before the entrance ends.
        const point=(t,w=0,h=1)=>at(clear+(half-clear)*t+w,h*.19*(1-t),D+(far-D)*t);
        m.quad(point(0),point(1),point(1,curb),point(0,curb),stone);
        m.tri(point(0,0,0),point(0),point(1),slate);
        m.tri(point(0,curb,0),point(0,curb),point(1,curb),slate);
        world.line(...point(0,curb*.5,.5),...point(1,curb*.5,.5),curb*.5,'Бордюр');
        for(let i=1;i<4;i++){
          const t=i/4,z=D+(far-D)*t;
          const x=clear+curb+(half-clear)*t;
          m.surface.quad(at(x,.0477,z),at(outer,.0477,z),
            at(outer,.0477,z+.11),at(x,.0477,z+.11),'#575650');
        }
      }
      inside.rect(1.34,1.3,1.46,2.6,black,-.085);
      inside.rect(1.34,1.22,1.24,2.43,slate,-.098);
    }
    // Two upper floors bridge the gap. A segmented barrel vault leaves the
    // opening and its far end genuinely transparent in both stereo views.
    box(0,(H+top)/2,0,2*R,H-top,2*D,plaster,label);
    function rib(i){
      const a=i*Math.PI/14;
      return [R*Math.cos(a),4.47+1.84*Math.sin(a)];
    }
    for(let i=0;i<14;i++){
      const [a,y]=rib(i),[b,h]=rib(i+1);
      quad([a,y,-D],[b,h,-D],[b,h,D],[a,y,D],i%3?'#54524d':'#5f5b52');
      // Sample the centre of each short span for a close fit to the vault.
      const low=(y+h)/2;
      solid((a+b)/2,(top+low)/2,0,a-b,top-low,2*D,label);
      for(const faceSign of sides){
        const z=faceSign*D,t=faceSign*(D+.061);
        quad([a,y,z],[b,h,z],[b,top,z],[a,top,z],plaster);
        const block=i===6||i===7?.44:.31;
        quad([a,y,t],[b,h,t],[b*1.05,h+block,t],[a*1.05,y+block,t],
          i%4?stone:'#7e786e');
      }
    }
    for(const z of [-2.7,2.7]){
      box(0,6.21,z,1.12,.135,.38,iron);
      box(0,6.13,z,.92,.07,.29,'#a69b75');
    }
  }
  function pane(f,x,y,big){
    const w=big?1.98:1.55,h=1.6;
    const damaged=rand()<.31;
    const {rect,vertex:v}=f;
    if(damaged){
      const t=y+.78;
      quad(v(x-.86,t,.026),v(x+.8,t,.026),v(x+.55,t+.32+rand()*.63,.026),
           v(x-.89,t+.2+rand()*.61,.026),'#656055');
    }
    rect(x,y,w+.21,h+.22,damaged?slate:'#c0b9a7',.049);
    rect(x,y,w,h,damaged?black:pick(['#354045','#424d50','#51585b','#343739']),.065);
    if(damaged){
      tri(v(x-.47*w,y+.8,.087),v(x+.21*w,y+.8,.087),v(x-.15*w,y+.24,.087),'#777973');
      if(rand()<.4)quad(v(x-w*.55,y-.33,.097),v(x+w*.55,y+.06,.097),
        v(x+w*.55,y+.22,.097),v(x-w*.55,y-.17,.097),'#735b49');
    }else{
      rect(x+.11,y,.066,h,'#aaa79e',.085);
      rect(x,y+.41,w,.073,'#98958c',.086);
    }
    rect(x,y-.88,w+.39,.105,stone,.102);
  }
  function worn(f,x,y,dir){
    const {rect,vertex:v}=f;
    // Uneven delamination and the staggered courses of the wall underneath.
    for(let i=0;i<4;i++){
      const w=.41*(4-i)+(rand()-.5)*.51,u=x+dir*i*.11;
      rect(u,y+.19*i,w,.195,'#664c3d',.034);
      for(let j=0;j<w-.29;j+=.42)rect(u-w/2+j+.2,y+.19*i,.38,.16,
        pick(['#92604b','#814f42','#966c54']),.049);
    }
    let a=x,b=y+.6;
    for(let i=0;i<5;i++){
      const u=a+dir*(i%2?.36:-.18),h=b+.32+rand()*.3;
      quad(v(a,b,.055),v(a+.053,b,.055),v(u+.04,h,.055),v(u,h,.055),soot);
      a=u;b=h;
    }
  }
  for(const s of sides){
    const f=face(s*D);
    f.rect(0,6.92,2*L,.23,trim);
    f.rect(0,9.65,2*L,.066,'#777164');
    f.rect(0,H-.21,2*L,.19,trim);
    for(const t of sides){
      const x=t*(L+R)/2;
      f.rect(x,.42,L-R,.84,'#615e58');
      f.rect(x,3.19,L-R,.094,'#827666');
      if(gate)f.rect(t*(R+.2),2.25,.4,4.55,stone,.067);
      f.rect(t*(L-.23),H*.5,.34,H,trim,.036);
      const door=t*(gate?8.74:L-5.67);
      if(gate||t===s)worn(f,t*(L-3.85),.88,t);
      if(gate||t!==s)worn(f,t*(L-3.85),8.95,-t);
      for(let i=0;i<4;i++){
        const y=1.78+i*3.11;
        if(gate){
          if(i>1)pane(f,t*1.72,y,false);
          pane(f,t*(i>1?5.09:5.86),y,i>1);
        }else{
          if(L>9)pane(f,t*1.72,y,false);
          if(L>13)pane(f,t*5.09,y,true);
        }
        pane(f,t*(L-2.08),y,false);
        if(!i&&t===s){
          const x=door;
          f.rect(x,1.38,1.99,2.76,black,.064);
          f.rect(x,1.26,1.7,2.52,'#48534e',.078);
          f.rect(x,1.31,.058,2.39,soot,.09);
          box(x,2.84,s*(D+.42),2.83,.16,1.14,slate,'Козырёк');
          box(x,.13,s*(D+.37),2.42,.26,.84,stone,'Крыльцо');
        }else pane(f,door,y,true);
        // Alternating enamel panels and exposed balcony slabs.
        if(i&&((s===t&&i>1)||(s!==t&&i===1))){
          const x=door,b=y-1.11;
          box(x,b,s*(D+.52),2.95,.16,1.18,slate,'Балкон');
          if(rand()>.24){
            const col=pick(['#837566','#667574','#79837f','#9a8d7e']);
            f.rect(x,b+.53,2.84,.93,col,1.09);
            f.rect(x,b+.96,2.87,.085,iron,1.12);
            for(const k of sides){
              const edge=x+k*1.42;
              quad([edge,b,s*D],[edge,b,s*(D+1.09)],[edge,b+1,s*(D+1.09)],
                   [edge,b+1,s*D],col);
              f.rect(x+k*.5,b+.55,.045,.88,iron,1.117);
            }
            solid(x,b+.51,s*(D+.55),2.84,1,1.09,'Балкон');
          }
        }
      }
    }
    const end=face(s*L,true);
    end.rect(0,.4,2*D,.8,slate);
    end.rect(-1.65,H*.5,2.88,H,trim,.015);
    for(let i=0;i<4;i++)pane(end,-1.65,1.74+i*3.11,false);
    if(gate||s===1)worn(end,1.61,4.2,s);
  }
  // Fallen render at the scar on the gable, keeping the barrel vault clear.
  const scatter=(at,yaw)=>addBuilding.fragments(m,world,at,yaw,plaster,'#92604b',trim,'brick',.79);
  if(!scatter(p(L+1.24,0,1.61),site.yaw+Math.PI/2))
    scatter(p(L-3.85,0,D+1.24),site.yaw);
  box(0,H+.13,0,2*L+.48,.26,9.96,slate,'Крыша');
  for(const s of sides){
    box(0,H+.37,s*4.82,2*L+.32,.25,.19,stone,'Парапет');
    if(!gate&&s===1)continue;
    box(s*(L-4.1),H+.95,-s*1.97,2.93,1.5,2.36,stone,'Надстройка');
    box(s*(L-4.1),H+1.76,-s*1.97,3.13,.17,2.58,iron);
    box(s*(gate?4.64:1.55),H+.85,s*1.17,1.29,1.21,.93,'#815c4c','Вентиляция');
    box(s*(gate?4.64:1.55),H+1.49,s*1.17,1.48,.13,1.11,soot);
  }
}

// A through truss bears on the same curbs as the plain span. All members
// have separate colliders so the triangular openings remain flyable.
function steelTruss(m,world,site){
  const {p,quad,tri,solid,box,beam,rand,pick,half,face}=frame(m,world,site);
  const x=half+.83,lo=.59,hi=6.78,bay=4.6,label='Ферма моста';
  const dark='#374344',lead='#5b6866',lip='#7c8880',rust='#875337';
  const paint=pick(['#526766','#546265','#566b66']);
  const flake=()=>pick([rust,'#80533e','#77513b','#996744']);
  for(const s of sides){
    // Three narrow ribbons make an I-section. The web is recessed between
    // the two projecting flanges, leaving a shadow line at oblique angles.
    function girder(z1,y1,z2,y2,depth,width,web){
      const length=Math.hypot(z2-z1,y2-y1);
      const dy=(z2-z1)/length,dz=-(y2-y1)/length;
      const at=(t,u,v)=>[s*(x+u),y1+(y2-y1)*t+dy*v,z1+(z2-z1)*t+dz*v];
      const h=depth/2,w=width/2;
      quad(at(0,0,-h),at(1,0,-h),at(1,0,h),at(0,0,h),web);
      for(const f of sides){
        const outer=f*h,inner=f*(h-.048);
        for(const v of [outer,inner]){
          const color=v===inner?dark:f===1?lip:lead;
          quad(at(0,-w,v),at(1,-w,v),at(1,w,v),at(0,w,v),color);
        }
        for(const u of [-w,w]){
          quad(at(0,u,inner),at(1,u,inner),at(1,u,outer),at(0,u,outer),
            rand()<.19?flake():lead);
        }
      }
      world.line(...p(s*x,y1,z1),...p(s*x,y2,z2),Math.hypot(h,w)*.86,label);
    }
    girder(-3*bay,lo,3*bay,lo,.52,.41,dark);
    girder(-2*bay,hi,2*bay,hi,.54,.42,paint);
    for(let i=-2;i<=2;i++){
      girder(i*bay,lo,i*bay,hi,.286,.28,rand()<.16?flake():dark);
    }
    // Inclined portals at the ends, then four diagonals meeting the posts.
    for(const t of sides){
      girder(t*3*bay,lo,t*2*bay,hi,.51,.4,paint);
      girder(t*2*bay,hi,t*bay,lo,.347,.31,lead);
      girder(t*bay,lo,0,hi,.347,.31,rand()<.18?flake():paint);
      const z=t*3*bay;
      box(s*x,.31,z,.78,.26,1.15,'#88857a',label);
      box(s*x,.478,z,.72,.125,1.025,dark,label);
      // Faded striped end plate facing the approach.
      box(s*x,.816,z+t*.42,.55,.91,.095,dark,label);
      const board=face(z+t*.474);
      for(let j=0;j<3;j++){
        const v=board.vertex,y=.385+j*.244;
        quad(v(s*x-.237,y+.13),v(s*x+.237,y),v(s*x+.237,y+.127),
          v(s*x-.237,y+.26),j===1?'#ac8a50':'#c6af78');
      }
    }
    // Riveted gussets on both faces. The flared ends cover the web joints
    // while leaving the lighter rust streaks visible on the main chords.
    for(const upper of [false,true]){
      const y=upper?hi:lo,sign=upper?-1:1,n=upper?2:3;
      for(let i=-n;i<=n;i++){
        const z=bay*i,plate=rand()<.22?flake():paint;
        const inset=!upper&&Math.abs(i)===3?-.34*Math.sign(i):0;
        for(const side of sides){
          const a=s*(x+side*.222);
          const v=(u,h)=>[a,y+sign*h,z+u+inset];
          quad(v(-.68,-.215),v(.68,-.215),v(.315,.56),v(-.315,.56),plate);
          const f=face(a,true);
          for(const d of sides){
            for(const h of [.015,.33]){
              f.rect(z+inset+d*(h>.2?.244:.426),y+sign*h,.076,.076,
                h>.2?'#99a198':'#303938',side*.014);
            }
          }
          const r=rand()*.45-.22;
          const mark=(u,h)=>[a+s*side*.017,y+sign*h,z+inset+r+u];
          tri(mark(-.112,-.17),mark(.118,-.17),mark(-.025,.09+rand()*.3),flake());
        }
        // Close the exposed edges of the portal joints.
        if(Math.abs(i)===n){
          const end=Math.sign(i),a=z+inset;
          const edge=(u,k)=>[s*(x+u*.222),y+sign*(k?.56:-.215),a+end*(k?.315:.68)];
          quad(edge(-1,0),edge(1,0),edge(1,1),edge(-1,1),lead);
          const cap=(u,v)=>[s*(x+u*.222),y-sign*.215,a+v*.68];
          quad(cap(-1,-1),cap(1,-1),cap(1,1),cap(-1,1),dark);
        }
        solid(s*x,y+sign*.136,z+inset,.452,.617,.93,label);
      }
    }
  }
  // Overhead X bracing is above the clear road envelope, including the
  // lateral knee braces at the inner edge of the walkways.
  for(let i=-2;i<=2;i++){
    const z=i*bay;
    box(0,hi-.11,z,2*x,.388,.253,paint,label);
    for(const h of [hi-.309,hi+.09])box(0,h,z,2*x,.064,.441,h<hi?dark:lip);
    for(const s of sides){
      beam([s*x,5.91,z],[s*(x-1.11),hi-.136,z],.182,lead,label);
      if(i<2){
        const h=hi+.147+s*.068;
        beam([s*x,h,z],[-s*x,h,z+bay],.133,i===s?rust:dark,label);
      }
    }
    if(i<2)box(0,hi+.296,z+bay/2,.523,.056,.478,lead,label);
  }
}

function bridge(m,world,site){
  const {quad,tri,solid,box,beam,rand,pick,half,face}=frame(m,world,site);
  const outer=half+1.6,edge=outer-.17;
  const concrete='#837f75',cap='#9b9686',iron='#554d42',rust='#79503b',dark='#504f48';
  box(0,-.205,0,outer*2,.42,30,concrete,'Мост');
  for(const s of sides){
    for(const k of [.31,.85]){
      box(s*k*outer,-.681,0,.49,.59,28,dark,'Балка моста');
    }
    box(0,-2.61,s*12.53,2*outer-.21,4.45,2.45,'#6d6a64','Устой');
    const z=s*5.8;
    box(0,-1.184,z,2*outer-.91,.54,1.15,concrete,'Опора');
    for(const k of sides){
      const x=k*outer*.57;
      box(x,-3.55,z,.93,4.42,1.06,concrete,'Опора');
      box(x,-5.69,z,1.63,1.24,1.86,dark,'Опора');
    }
    // Walkway, raised curb and aged fascia. The curb sits outside the asphalt.
    box(s*(half+.93),.089,0,1.31,.191,30,'#88867e','Бордюр');
    box(s*(half+.42),.235,0,.26,.153,30,cap,'Бордюр');
    box(s*edge,.213,0,.34,.44,30,concrete,'Бордюр');
    const f=face(s*outer,true);
    f.rect(0,-.301,30,.135,dark);
    f.rect(0,.375,30,.086,cap);
    for(const t of sides){
      box(s*(outer-.31),.67,t*14.37,.56,1.34,1.26,concrete,'Ограждение');
      box(s*(outer-.31),1.42,t*14.37,.61,.16,1.26,cap);
    }
    // One damaged section per railing, at different stations on each bank.
    const missing=(s>0?3:7)+(rand()>.5?1:0),station=i=>-13.8+i*2.3;
    for(let i=1;i<12;i++){
      const z=station(i);
      if(i!==missing){
        const x=s*edge;
        // Two faces of a vertical steel angle.
        quad([x-.056,.4,z],[x+.056,.4,z],[x+.056,1.5,z],[x-.056,1.5,z],i%3?iron:rust);
        quad([x,.4,z-.056],[x,.4,z+.056],[x,1.5,z+.056],[x,1.5,z-.056],iron);
        solid(x,.94,z,.116,1.16,.116,'Ограждение');
      }
      const d=.27+rand()*.46;
      tri(f.vertex(z-.18,.35,.035),f.vertex(z+.16,.35,.035),
          f.vertex(z+.1,.35-d,.035),pick([rust,'#595448','#65584a']));
      f.rect(z,.06,.045,.74,dark,.027);
      if(i%2){
        const x=s*(half+.42);
        quad([x-.13,.325,z-1.14],[x+.13,.325,z-1.14],[x+.13,.325,z+1.14],[x-.13,.325,z+1.14],dark);
      }
    }
    for(const h of [.88,1.42]){
      for(const k of sides){
        const color=h>1?'#795746':iron;
        const start=station(missing+k);
        beam([s*edge,h,start],[s*edge,h,k*13.85],.093,color,'Ограждение');
        beam([s*edge,h,start],[s*(edge-.29),h*.53,start-k*(.97+rand())],
          .089,rust,'Ограждение');
      }
    }
    for(let i=0;i<12;i++){
      if(i===missing-1||i===missing)continue;
      const z=station(i);
      for(const k of [1,-1]){
        const lo=k===1?.49:1.38,hi=k===1?1.38:.49;
        quad([s*edge,lo,z],[s*edge,hi,z+2.3],[s*edge,hi+.057,z+2.3],[s*edge,lo+.057,z],
             i%4?iron:rust);
      }
    }
  }
  if(site.truss)steelTruss(m,world,site);
}
G.Crossings={arch,bridge};
})(window);
