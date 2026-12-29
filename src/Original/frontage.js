// Small outbuildings and boundary panels. Local +Z faces the street.
(function(G){
'use strict';
const tar='#282824',wood='#54473c',rust='#874e37';
function frame(x,z,yaw,seed){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const p=(u,y,v)=>[x+c*u+s*v,y,z+c*v-s*u];
  // Mix adjacent frontage IDs before choosing the palette and damage.
  seed=Math.imul(seed^(seed>>>16),0x45d9f3b);
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const pick=a=>a[Math.floor(rnd()*a.length)];
  return {p,rnd,pick};
}

function shed(m,world,x,z,yaw,w,d,seed){
  const {p,rnd,pick}=frame(x,z,yaw,seed);
  const style=Math.floor(rnd()*3),side=rnd()<.5?1:-1;
  const W=w/2,D=d/2,H=2.2+.34*rnd(),rise=style===1?.39:.67+.28*rnd();
  const ridge=style===1?D:(rnd()-.5)*.49;
  const wall=pick([['#786454','#6e6554','#604e43'],['#907361','#965f48','#997660'],['#59615d','#776d5d','#645c50']][style]);
  const tin=pick(['#7a7770','#7e5140','#616662','#60514b']);
  const paint=pick(['#556561','#456260','#785442','#696553','#63513f']);
  function rect(l,r,b,t,v,color){
    if(b<=0)m.wall(p(l,b,v),p(r,b,v),p(r,t,v),p(l,t,v),color);
    else m.quad(p(l,b,v),p(r,b,v),p(r,t,v),p(l,t,v),color);
  }
  const front=H+(style===1?rise:0);
  rect(-W,W,-.19,front,D,wall);rect(-W,W,-.19,H,-D,wall);
  for(const sign of [-1,1]){
    const end=(v,y,offset=0)=>p(sign*(W+offset),y,v);
    m.wall(end(-D,-.18),end(D,-.18),end(D,H),end(-D,H),wall);
    m.tri(end(-D,H),end(ridge,H+rise),end(D,H),style===1?wall:wood);
    // Boarded-up side window, with a triangular shard and crooked brace.
    const a=sign*.31,b=a-.54,k=a+.5;
    m.quad(end(b,1.08,.025),end(k,1.08,.025),end(k,1.85,.025),end(b,1.85,.025),tar);
    m.tri(end(b,1.85,.04),end(a+.22,1.85,.04),end(b+.09,1.49,.04),'#64706e');
    m.quad(end(b-.12,1.11,.07),end(k+.12,1.54,.07),end(k+.12,1.69,.07),end(b-.12,1.26,.07),'#8f7658');
    if(style===1){
      for(let j=0;j<3;j++){
        const v=-D+j*.19;
        m.quad(end(v,1.82-j*.24,.02),end(v+.33,1.82-j*.24,.02),
          end(v+.33,2.01-j*.24,.02),end(v,2.01-j*.24,.02),'#87503b');
      }
    }else{
      for(const v of [-D+.1,D-.17])
        m.wall(end(v,0,.03),end(v+.09,0,.03),end(v+.09,H,.03),end(v,H,.03),wood);
    }
  }
  rect(-W,W,-.1,.22,D+.022,'#514942');
  rect(-W,W,front-.16,front,D+.028,wood);
  const mid=.12*W*side,leaf=style===1?1.27:.88;
  rect(mid-leaf-.07,mid+leaf+.07,0,2.1,D+.044,tar);
  for(const sign of [-1,1]){
    const l=mid+sign*(sign===side?.08:.018),r=mid+sign*(leaf-.035);
    const depth=D+.065;
    const panel=(u,y)=>p(l+(r-l)*u,y,depth+.025);
    rect(l,r,.032,2.03,depth,paint);
    for(const h of [.31,1.71]){
      m.quad(panel(0,h),panel(1,h),panel(1,h+.107),panel(0,h+.107),style===1?rust:wood);
    }
    m.quad(panel(.01,1.71),panel(.86,.417),panel(.99,.417),panel(.14,1.71),style===1?'#554740':'#877660');
    rect(l,l+.085*sign,.88,1.1,depth+.068,'#322f2c');
  }
  // Soot and splintering beside the lintel.
  for(let i=0;i<5;i++){
    const u=-side*(W-.19-.068*i);
    m.tri(p(u,H-.02,D+.056),p(u-.13*side,H-.02,D+.056),
      p(u-.025,H-.31-rnd()*.98,D+.056),pick(['#493a2e','#52463c','#433731']));
  }
  // A missing sheet opens onto a dark loft with the rafters left standing.
  m.flat(x,H-.1,z,w-.025,d-.025,tar,yaw);
  const cap=H+rise;
  for(const sign of (style===1?[-1]:[-1,1])){
    const roof=(u,t,lift=0)=>p(u,cap+.047-t*rise+lift,ridge+t*(sign*D-ridge));
    const n=7,span=(w+.26)/n,hole=1+Math.floor(rnd()*(n-2));
    for(let i=0;i<n;i++){
      const a=-W-.13+i*span,b=a+span,eave=1+(.11+rnd()*.072)/Math.abs(sign*D-ridge);
      const tone=i===hole-1?rust:rnd()<.32?'#736960':tin;
      if(i===hole){
        m.quad(roof(a,0),roof(b,0),roof(b,.37),roof(a,.18),tone);
        m.tri(roof(a,.17),roof(a+.39*span,.249),roof(a+.28*span,.68,-.076),rust);
        for(const u of [a+.1,b-.18])
          m.quad(roof(u,.21,-.119),roof(u+.075,.21,-.119),roof(u+.075,1.026,-.119),roof(u,1.026,-.119),wood);
      }else{
        m.quad(roof(a,0),roof(b,0),roof(b,eave),roof(a,eave),tone);
        if(i%2===0)m.tri(roof(a,0,.024),roof(a+.068,0,.024),roof(a,eave,.024),'#4d4942');
      }
    }
    m.quad(roof(-W-.13,1.025,-.13),roof(W+.13,1.025,-.13),
      roof(W+.13,1.025,-.01),roof(-W-.13,1.025,-.01),wood);
  }
  m.quad(p(-W-.14,cap+.058,ridge-.077),p(W+.14,cap+.058,ridge-.077),
    p(W+.14,cap+.058,ridge+.077),p(-W-.14,cap+.058,ridge+.077),'#665e56');
  world.solid(x,H*.5,z,w,H,d,'Сарай',yaw);
  world.solid(...p(0,H+rise*.5,ridge*.43),w,rise,d*.57,'Сарай',yaw);
}

function fence(m,world,x,z,yaw,width,seed){
  const {p,rnd,pick}=frame(x,z,yaw,seed);
  const style=Math.floor(rnd()*3),L=width*.5,h=1.72+rnd()*.39;
  const n=style===0?Math.min(9,Math.ceil(width/.47)):style===1?5:3;
  const palette=[['#766453','#836d56','#675446','#776556'],
    ['#696f66','#625c50','#6d6960','#7b6455'],['#928879','#898175','#837d72']][style];
  const broken=Math.floor(n*rnd());
  for(let i=0;i<n;i++){
    const u=-L+width*i/n,v=-L+width*(i+1)/n-(style===0?.025:.007);
    const H=h-(i===broken?.25+rnd()*.4:rnd()*.09),tilt=(rnd()-.5)*.082;
    const a=p(u,H,tilt),b=p(v,H+(i===broken?.21:.045),tilt);
    m.wall(p(u,-.11,0),p(v,-.11,0),b,a,pick(palette));
    if(i===broken)m.tri(a,b,p(u+.08,H+.29,tilt+.046),style===2?'#736a5d':wood);
    if(style===1)m.tri(p(u+.04,H,tilt+.02),p(u+.17,H,tilt+.02),p(u+.12,H-.95*rnd(),.018+tilt*.53),rust);
    if(style===2){
      const mid=(u+v)*.5;
      m.quad(p(u+.07,.11,.056),p(mid,.32,.068),p(v-.07,.11,.056),p(mid,.044,.068),'#716a60');
      m.tri(p(v-.25,H,tilt+.015),p(v-.31,H,tilt+.015),p(mid,H*.46,.028),'#4f4b46');
    }
  }
  for(const sign of [-1,1]){
    const u=sign*(L-.066),H=h+.08;
    m.wall(p(u-.061,0,.077),p(u+.061,0,.077),p(u+.061,H,.077),p(u-.061,H,.077),wood);
    m.wall(p(u,0,-.09),p(u,0,.09),p(u,H,.09),p(u,H,-.09),wood);
  }
  if(style===0)m.quad(p(-L,h*.58,-.06),p(L,h*.52,-.06),p(L,h*.59,-.06),p(-L,h*.65,-.06),wood);
  world.solid(x,h*.5,z,width,h,.12,'Забор',yaw);
}
G.Frontage={shed,fence};
})(window);
