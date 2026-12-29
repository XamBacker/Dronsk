// Grain terminal on the uphill side of the eastern rail approach.
(function(G){
'use strict';
const {cos,sin,PI,atan2,hypot}=Math;
function build(m,world,surface){
  const x=234,z=-214-.035*x-17,yaw=Math.atan(.035),c=cos(yaw),s=sin(yaw);
  const base=Terrain.level(x,z);
  const stone='#a9a28d',wall='#b5ae99',shade='#817c6e',soot='#514c46',rust='#754939';
  const blue='#537779',faded='#79908c',iron='#464540',pane='#4d585c',black='#262627';
  let seed=217;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  // One datum for the bins and conveyor. The ground falls away by five
  // metres from the western end of the slab to the receiving shed.
  const at=(u,h,v)=>[x+u*c+v*s,h,z-u*s+v*c];
  function p(u,h,v){
    const q=at(u,h,v);q[1]+=base-Terrain.level(q[0],q[2]);return q;
  }
  const solid=(u,h,v,w,H,d,y=yaw)=>world.solid(...p(u,h,v),w,H,d,'Элеватор',y);
  function box(u,h,v,w,H,d,col,hit=false){
    const ring=y=>[p(u-w/2,y,v-d/2),p(u+w/2,y,v-d/2),p(u+w/2,y,v+d/2),p(u-w/2,y,v+d/2)];
    m.prism(ring(h-H/2),ring(h+H/2),col);
    if(hit)solid(u,h,v,w,H,d);
  }
  const quad=(a,b,c,d,col)=>m.quad(p(...a),p(...b),p(...c),p(...d),col);
  const beam=(a,b,t,col)=>m.beam(...p(...a),...p(...b),t,col);
  const strip=(u,h,v,w,H,col)=>quad([u-w/2,h-H/2,v],[u+w/2,h-H/2,v],
    [u+w/2,h+H/2,v],[u-w/2,h+H/2,v],col);
  const end=(u,h,v,w,H,col)=>quad([u,h-H/2,v-w/2],[u,h-H/2,v+w/2],
    [u,h+H/2,v+w/2],[u,h+H/2,v-w/2],col);
  const sides=[-1,1];
  surface.flat(...at(-.52,.022,0),47.64,14.4,'#736c5c',yaw);
  for(const k of sides){
    surface.flat(...at(-.3,.026,k*6.66),47.3,.52,'#605e53',yaw);
    for(let i=0;i<11;i++)surface.flat(...at(-22+i*4.4,.026,k*3.1),.072,6.6,'#56544b',yaw);
  }
  // Bank of eight concrete silos. Two of the upper shells
  // have split, exposing the blackened inside and twisted bars.
  box(-12,.24,0,23.98,5.86,12.25,shade,true);
  box(-12,3.21,0,24.06,.2,12.31,iron);
  for(let i=0;i<4;i++)for(const k of sides){
    const u=-20.8+i*5.84,v=k*2.925,r=2.92,n=14;
    const broken=(i===0&&k>0)||(i===1&&k<0);
    const ring=(j,h,R=r)=>p(u+R*cos(2*PI*j/n),h,v+R*sin(2*PI*j/n));
    const rim=k>0
      ?[24,24,24,22.64,21.32,14.45,17.92,16.33,21.62,23.85,24,24,24,24,24]
      :[24,24,24,24,24,24,24,24,22.41,16.89,17.87,14.36,20.13,23.14,24];
    const core=broken?14:24;
    // Crossed volumes follow the round edge more closely than a single box.
    for(let j=0;j<4;j++)solid(u,(core+3)/2,v,5.65,core-3,2.23,yaw+j*PI/4);
    for(let j=0;j<n;j++){
      const a=broken?rim[j]:24,b=broken?rim[j+1]:24;
      const panel=(low,L,H,col,R=r)=>m.quad(ring(j,low,R),ring(j+1,low,R),ring(j+1,H,R),ring(j,L,R),col);
      const sun=cos((j+.5)*2*PI/n+.28);
      const col=sun<-.7?'#888477':sun<-.2?'#969284':sun<.32?stone:sun<.87?wall:'#c0bba9';
      panel(3.21,a,b,col);
      const t=ring(j,a),T=ring(j+1,b);
      if(a===24&&b===24)panel(22.96,a,b,'#8b8679',r+.032);
      else{
        const lip=(k,y)=>ring(k,y,r+.042);
        m.quad(lip(j,a-.48),lip(j+1,b-.48),lip(j+1,b),lip(j,a),shade);
        m.tri(lip(j,a-.48),lip(j+1,b-.48),ring(j+.19,(a+b)*.5-1.42,r+.059),shade);
      }
      if(!broken)m.tri(p(u,24,v),t,T,shade);
      else{
        m.tri(p(u,14,v),ring(j,14),ring(j+1,14),black);
        const inside=(idx,h)=>ring(idx,h,r-.23);
        m.quad(inside(j,14),inside(j+1,14),inside(j+1,b),inside(j,a),j%3?soot:'#393632');
        m.quad(t,T,inside(j+1,b),inside(j,a),shade);
        if(a<22.5)m.beam(...ring(j,a,r-.09),...ring(j+.26,a+rand()*1.97+.54,r+.19),.071,rust);
        const mid=(j+.5)*2*PI/n,h=Math.min(a,b)-14;
        solid(u+cos(mid)*2.71,14+h/2,v+sin(mid)*2.71,.32,h,1.31,yaw-mid);
      }
      if(k*sin((j+.5)*2*PI/n)<-.13&&i!==0&&i!==3)continue;
      // Surface runoff follows each facet down from the cornice.
      const drip=(q,h)=>{const a=ring(j,h,r+.059),b=ring(j+1,h,r+.059);return a.map((v,i)=>v+(b[i]-v)*q);};
      const l=.11+.52*rand(),width=.09+.18*rand(),high=Math.min(a,b)-.09;
      m.tri(drip(l,high),drip(l+width,high),drip(l+.05,high-1.6-7.5*rand()),j%3?'#888071':'#967863');
      if(j%2)m.tri(drip(.75,4.4+rand()*3.4),drip(.59,3.3),drip(.96,3.3),'#716d61');
      panel(4.66,5.01,5.01,'#766f5f',r+.037);
      panel(12.81,12.91,12.91,shade,r+.04);
    }
  }
  // Low spine spanning both rows of bins, roof sheets and a narrow
  // clerestory. Bent steelwork is visible over the broken end.
  box(-11.1,25.22,0,21.99,2.52,3.62,'#928d7c',true);
  box(-11.09,26.56,0,22.42,.19,4.01,iron);
  for(const k of sides){
    strip(-11.11,25.45,1.84*k,21.72,1.18,black);
    for(let i=0;i<17;i++){
      const u=-21.37+i*1.28;
      if(rand()>.16)strip(u,25.44,1.89*k,1.14,.91,i%3?pane:'#607074');
      strip(u-.6,25.49,1.928*k,.118,1.37,stone);
    }
    strip(-11,24.79,k*1.86,21.93,.11,blue);
    for(let i=0;i<14;i++){
      const a=-22.25+1.58*i;
      if(k>0&&i===1)continue;
      quad([a,26.65,2.16*k],[a+1.575,26.65,2.16*k],[a+1.575,27.14,0],[a,27.14,0],
        i%4===0?'#774f40':'#654c43');
    }
    for(let i=0;i<4;i++){
      const u=-22.08+i*2.32;
      beam([u,24.03,k*2.19],[u,24.98,k*2.19],.06,rust);
    }
    beam([-22.08,24.98,k*2.19],[-15.13,24.98,k*2.19],.064,rust);
  }
  // Elevator headhouse, with a glazed lift shaft and a weathered upper storey.
  box(3.72,14.15,0,7.64,34.2,10.8,stone,true);
  box(3.72,30.77,0,8.48,4.94,11.65,wall,true);
  box(3.72,33.42,0,8.81,.36,11.94,iron);
  box(3.89,34.22,-.86,5.37,1.62,6.08,shade,true);
  box(3.89,35.04,-.86,5.84,.21,6.46,soot);
  for(const k of sides){
    strip(3.71,28.96,k*5.85,8.38,.66,blue);
    strip(3.71,32.72,k*5.85,8.38,.64,blue);
    strip(3.71,30.92,k*5.86,7.92,2.11,iron);
    for(let i=0;i<7;i++){
      const u=.42+i*1.1;
      if(i!==3&&i!==4)strip(u,30.9,k*5.89,.94,1.87,i%3?pane:'#626c6e');
      strip(u+.54,30.9,k*5.94,.11,2.38,faded);
    }
    strip(3.69,31.25,k*5.98,7.88,.09,faded);
    strip(2,15,k*5.438,2.58,25.3,blue);
    strip(2,15,k*5.483,2.15,24.87,black);
    for(let i=0;i<9;i++){
      const h=3.98+2.72*i;
      for(let j=0;j<2;j++)if(rand()>.24)strip(1.48+1.03*j,h,k*5.53,.91,2.37,rand()<.4?pane:'#626b69');
      strip(2,h+1.36,k*5.59,2.26,.19,stone);
      strip(5.47,h,k*5.443,2.14,1.49,iron);
      if(i!==5)strip(5.47,h-.03,k*5.48,1.88,1.32,i%3===0?black:pane);
      strip(5.47,h,k*5.52,.09,1.51,faded);
      strip(5.46,h-.8,k*5.55,2.3,.12,shade);
    }
    strip(2,15,5.614*k,.09,25,shade);
    const outer=3.72+4.29*k;
    end(outer,30.91,0,10.52,2.22,iron);
    for(let i=-4;i<=4;i++){
      if(rand()>.26)end(outer+.031*k,30.91,i*1.16,1.035,1.98,pane);
      end(outer+.09*k,30.91,i*1.16+.567,.096,2.31,faded);
    }
    end(outer+.14*k,31.25,0,10.58,.11,faded);
    end(outer,32.76,0,11.58,.63,blue);
    end(outer,28.96,0,11.58,.66,blue);
    for(let i=0;i<7;i++)end(3.89+k*2.699,33.85+i*.139,-.86,4.56,.082,iron);
    for(let i=0;i<8;i++){
      const h=i*3.4+1.9;
      end(3.72+k*3.84,h,0,10.79,.084,shade);
      for(const row of sides){
        const v=3.52*row;
        end(3.72+k*3.85,h+1.43,v,1.72,1.91,iron);
        end(3.72+k*3.897,h+1.42,v,1.49,1.68,rand()>.36?pane:black);
        end(3.72+k*3.93,h+1.63,v,1.66,.08,faded);
      }
    }
  }
  // Spalled concrete at one corner; broken panes and irregular soot stains.
  for(let i=0;i<23;i++){
    const u=4.96+rand()*1.62,h=17.6+rand()*2.49;
    m.tri(p(u-1.35*rand(),h,5.619),p(u+.9*rand(),h+.62*rand(),5.619),p(u,h-1.6+4*rand(),5.619),
      [soot,shade,'#655244','#383633'][i%4]);
  }
  for(const k of sides){
    beam([5,33.42,k*4.67],[5,35.7,k*4.67],.115,iron);
    beam([4.3,35.5,k*4.67],[5.7,35.5,k*4.67],.082,iron);
  }
  // Lower receiving shed on the downhill side.
  box(18.9,1.36,0,8.26,9.34,9.06,'#99846e',true);
  box(18.9,6.09,0,8.91,.25,9.64,iron);
  box(18.66,7.65,0,4.95,3.01,5.19,shade,true);
  box(18.66,9.24,0,5.22,.25,5.46,rust);
  for(const k of sides){
    strip(18.9,.94,k*4.57,5.4,4.66,black);
    strip(18.9,.87,k*4.61,4.98,4.38,blue);
    for(let i=0;i<9;i++)strip(18.9,-1.03+.49*i,k*4.655,4.91,.06,iron);
    strip(18.89,4.48,k*4.58,7.56,1.42,iron);
    for(let i=0;i<8;i++)strip(15.65+i*.93,4.45,k*4.62,.82,1.15,i%3?pane:black);
    strip(18.68,7.52,2.64*k,4.2,1.27,iron);
    for(let i=0;i<5;i++)strip(18.68,7.06+i*.22,2.68*k,4.11,.082,shade);
  }
  end(23.05,3,0,7.59,1.57,iron);
  for(let i=-3;i<4;i++)end(23.11,3.03,i*1.05,.94,1.34,pane);
  // Sloped, enclosed conveyor with exposed cross braces under the floor.
  const deck=(u,v,h)=>[u,17.4-(u-7.5)*.946+h,v];
  for(let i=0;i<7;i++){
    const u=7.49+i*1.29,b=u+1.29;
    for(const k of sides){
      const f=(t,h,r=1.5)=>deck(t,r*k,h);
      quad(f(u,0),f(b,0),f(b,2),f(u,2),i%3?shade:'#93816d');
      quad(f(u+.04,.93,1.53),f(b-.06,.93,1.53),f(b-.06,1.72,1.53),f(u+.04,1.72,1.53),i===2?black:pane);
      quad(f(u,-.28,1.59),f(b,-.28,1.59),f(b,.07,1.59),f(u,.07,1.59),rust);
      beam(f(u,-1.47),f(b,-.17),.129,rust);
      beam(f(u,-1.48),f(b,-1.48),.132,iron);
      beam(f(u,0),f(u,-1.48),.129,rust);
    }
    quad(deck(u,-1.5,0),deck(b,-1.5,0),deck(b,1.5,0),deck(u,1.5,0),iron);
    quad(deck(u,-1.72,2.01),deck(b,-1.72,2.01),deck(b,1.72,2.01),deck(u,1.72,2.01),i%2?'#785548':'#67473c');
    solid(...deck(u+.645,0,.24),1.29,3.76,3.11);
  }
  box(16.65,9.95,0,1.04,1.62,3.17,iron,true);
  for(let i=0;i<12;i++){
    const u=(i%2?-23.94:-18.5)+6.32*rand(),v=(i%2?1:-1)*(6.22+.78*rand()),r=.16+.5*rand();
    m.rock(...at(u,.08,v),r,r*.7,r*.55,i%3?shade:soot,4,i);
  }
  const eye=at(10,20,-42);
  world.elevator={x,z,yaw,view:{pos:{x:eye[0],y:base+eye[1]-Terrain.level(eye[0],eye[2]),z:eye[2]},
    yaw:PI+atan2(eye[0]-x,eye[2]-z),pitch:atan2(16.7-eye[1],hypot(eye[0]-x,eye[2]-z))}};
}
G.Elevator={build};
})(window);
