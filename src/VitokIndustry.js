/* Виток → Дронск. Original authored geometry adapted from mesh, station, tower,
   elevator, courtyards, plant and factory. The simulation owns the road network
   and the perimeter gates. Only the original local object frames are baked here. */
(function(G){
'use strict';
const {cos,sin,PI,hypot,sqrt,abs,floor}=Math;
function corners(x,y,z,w,d,a) {
  const c=Math.cos(a)*.5,s=Math.sin(a)*.5;
  return [[-w,-d],[w,-d],[w,d],[-w,d]].map(([u,v])=>[x+u*c+v*s,y,z+v*c-u*s]);
}

function bind({quad,tri,hit,land,rod,mesh,paneAt},ox,oz,k=1,ky=1){
  // Keep the skyline level while bedding the lower edges in the new hills.
  // The same transform is used for openings, decks and collision heights.
  const datum=land(ox,oz);
  const height=(x,h,z)=>datum+h*ky+(h>=5?0:(land(x,z)-datum)*Math.min(1,(5-h)/4));
  const P=([u,h,v])=>{
    const x=ox+u*k,z=oz+v*k;
    return [x,height(x,h,z),z]
  };
  const m={
    set close(v){mesh.near=!!v}, get close(){return mesh.near},
    paneAt(a,b,w,h){paneAt?.(P(a),P(b),k*w,ky*h)},
    quad(a,b,c,d,color){quad(P(a),P(b),P(c),P(d),color)},
    tri(a,b,c,color){tri(P(a),P(b),P(c),color)},
    beam(x,y,z,X,Y,Z,w,color){const before=mesh.near;if(w<.13)mesh.near=true;rod(P([x,y,z]),P([X,Y,Z]),k*w,color);mesh.near=before},
    flat(x,y,z,w,d,color,a=0){this.quad(...corners(x,y,z,w,d,a),color)},
    prism(bottom,top,col){
      for(let i=0;i<4;i++){const j=(i+1)%4;this.quad(bottom[i],bottom[j],top[j],top[i],col)}
      this.quad(...bottom,col);this.quad(...top,col)
    },
    box(x,y,z,w,h,d,col,a=0){
      this.prism(corners(x,y-h*.5,z,w,d,a),corners(x,y+h*.5,z,w,d,a),col)
    },
  rock(x,y,z,rx,ry,rz,col,n=6,a=0){
    const top=[x+.14*rx,y+ry,z-.08*rz],base=[x-.09*rx,y-ry,z];
    const ring=Array.from({length:n},(_,i)=>{
      const t=a+2*Math.PI*i/n;
      return [x+rx*Math.cos(t),y+(.14-.29*(i%2))*ry,z+rz*Math.sin(t)];
    });
    for(let i=0;i<n;i++){
      const j=(i+1)%n; this.tri(top,ring[i],ring[j],col);this.tri(base,ring[i],ring[j],col);
    }
  }

  };
  m.surface=m;
  // The original engine used the opposite convention for yaw.
  const world={
    solid(x,y,z,w,h,d,tag,a=0){
      const X=ox+x*k,Z=oz+z*k,A=height(X,y-h*.5,Z),B=height(X,y+h*.5,Z);
      hit(X,(A+B)*.5,Z,w*k,B-A,d*k,-a)
    },
    line(x,y,z,X,Y,Z,r){
      const dx=X-x,dy=Y-y,dz=Z-z,len=hypot(dx,dz),ang=Math.atan2(dz,dx);
      const n=Math.max(1,Math.ceil(Math.min(len,abs(dy))/.85));
      for(let i=0;i<n;i++){
        const t=(i+.5)/n;
        this.solid(x+t*dx,y+t*dy,z+t*dz,len/n+2*r,abs(dy)/n+2*r,2*r,'',-ang)
      }
    }
  };
  return [m,world,m.surface]
}

function station(m,world,surface){
const iron='#434844',tar='#34302e',dark='#292927',slate='#536260',copper='#60726a';
const plaster='#bd9a69',cornice='#d6ccb4',stone='#918979',red='#88503f',oak='#80644b';
const name='Вокзал',platform='Перрон';

  const yaw=0;
  const local=(u,y,v)=>[u,y,v-17.14];
  const p=(u,y,v)=>[u,y+.76,v-17.14];
  const beam=(a,b,w,col)=>m.beam(...p(...a),...p(...b),w,col);
  const solid=(u,y,v,w,h,d,label)=>world.solid(...p(u,y,v),w,h,d,label,yaw);
  function block(u,y,v,w,h,d,col,label){
    const row=h=>[p(u-w/2,h,v-d/2),p(u+w/2,h,v-d/2),p(u+w/2,h,v+d/2),p(u-w/2,h,v+d/2)];
    m.prism(row(y-h/2),row(y+h/2),col);
    if(label)solid(u,y,v,w,h,d,label);
  }
  const face=(u,y,v,w,h,col)=>m.quad(p(u-w/2,y-h/2,v),p(u+w/2,y-h/2,v),p(u+w/2,y+h/2,v),p(u-w/2,y+h/2,v),col);
  const sides=[-1,1];
  // The cement platform and stairs follow the station track.
  const deck=u=>-.28;
  const slab=(a,b,v,V,y,col)=>m.quad(p(a,deck(a)+y,v),p(b,deck(b)+y,v),p(b,deck(b)+y,V),p(a,deck(a)+y,V),col);
  for(let i=0;i<18;i++){
    const u=-19+2*i;
    slab(u,u+2,7.92,12.58,0,'#5d5952');
    slab(u,u+1.966,7.92,12.55,.026,['#867f74','#797366','#807c73'][i%3]);
    slab(u,u+1.973,7.85,8.16,.045,'#ada28a');
    slab(u+.03,u+1.95,8.51,8.625,.046,i===10||i===3?'#8f856e':'#c3ab72');
    for(const v of [7.92,12.58]){
      m.quad(p(u,deck(u)+.03,v),p(u+2,deck(u+2)+.03,v),p(u+2,deck(u+2)-1.9,v),p(u,deck(u)-1.9,v),'#665e56');
      face(u+1,deck(u+1)-.37,v+(v<9?-.01:.01),.31,.155,'#403f39');
    }
    solid(u+1,deck(u+1)-.88,10.25,2,1.76,4.66,platform);
  }
  for(const k of sides){
    const u=k<0?-19:17,h=deck(u);
    m.quad(p(u,h,7.92),p(u,h,12.58),p(u,h-1.91,12.58),p(u,h-1.91,7.92),'#655e56');
    const n=k>0?7:4,run=k>0?.23:.312;
    for(let i=0;i<n;i++)block(u+k*run*(.5+i),h-.195*(i+1)-.2,10.24,run+.005,.4,3.54,i%2?stone:'#7a7469',platform);
  }
  // Old central hall with paired pilasters and a deep triangular pediment.
  block(0,3.15,17.14,7.57,8.36,8.9,plaster,name);
  block(0,-.52,17.14,7.76,2,9.04,'#645a4a',name);
  block(0,7.37,17.14,8.09,.23,9.42,cornice);
  for(const k of sides){
    const v=k<0?12.69:21.59;
    const rect=(u,y,w,h,o,color)=>face(u,y,v+k*o,w,h,color);
    m.tri(p(-4,7.46,v+k*.15),p(4,7.46,v+k*.15),p(0,10.34,v+k*.15),plaster);
    rect(0,7.015,7.56,.084,.085,cornice);
    for(const dir of sides){
      beam([4.1*dir,7.43,v+k*.275],[0,10.42,v+k*.275],.24,cornice);
      beam([3.32*dir,7.48,v+k*.186],[0,9.847,v+k*.186],.086,'#8e7757');
      for(const u of [2.78,3.48]){
        block(dir*u,3.8,v+k*.078,.345,6.85,.29,cornice);
        block(dir*u,.49,v+k*.097,.49,.79,.43,stone);
        block(dir*u,6.88,v+k*.11,.53,.26,.45,cornice);
      }
    }
    // A fanlight, missing glass and the surviving radial muntins.
    const arch=(angle,r,o)=>p(r*cos(angle),4.09+r*sin(angle),v+k*o);
    for(let j=0;j<18;j++){
      const a=PI*j/18,b=PI*(j+1)/18;
      m.tri(arch(a,0,.063),arch(a,2.1,.063),arch(b,2.1,.063),j%5===3?dark:j%3?'#394142':'#536264');
      m.quad(arch(a,2.1,.081),arch(a,2.38,.081),arch(b,2.38,.081),arch(b,2.1,.081),j%5?cornice:'#b8ad96');
      m.quad(arch(a,.73,.11),arch(a,.8,.11),arch(b,.8,.11),arch(b,.73,.11),stone);
      if(j%2)m.quad(arch(a,.79,.12),arch(a+.05,.79,.12),arch(a+.028,2.11,.12),arch(a,2.11,.12),stone);
    }
    rect(0,4.06,4.89,.145,.16,cornice);
    rect(0,3.47,4.7,.87,.124,'#4b595c');
    for(let i=-5;i<=5;i++){
      const u=i*.375;
      rect(u,3.49,.175+(i%3)*.035,.345,.148,'#b3aa99');
      if(i%2)rect(u,3.47,.112,.166,.163,'#546063');
    }
    for(const i of [-1,0,1]){
      const u=i*1.53;
      rect(u,1.53,1.51,2.97,.115,cornice);
      rect(u,1.51,1.365,2.84,.132,'#34332e');
      for(const h of [-1,1]){
        rect(u+h*.315,1.89,.532,1.51,.157,i===1&&h===1?dark:'#456061');
        rect(u+h*.315,.627,.515,.816,.155,'#715340');
        rect(u+h*.063,1.15,.048,.29,.198,'#c7ae7a');
      }
    }
    block(0,3.036,v+k*.86,5.29,.135,1.79,slate,name);
    for(const j of sides)beam([j*2.37,2.22,v],[j*2.37,2.99,v+k*1.67],.089,iron);
    const depth=k<0?.29:.46,steps=k<0?2:6;
    for(let i=0;i<steps;i++)block(0,-.137*i-.167,v+k*(i+.54)*depth,5.22,.33,depth+.019,i%2?stone:'#afa593');
    solid(0,-.49,v+k*steps*depth/2,5.22,.635,steps*depth,name);
    // Stopped dial. The face is flat geometry, with no extra texture pass.
    function dial(a,r,o){return p(sin(a)*r,8.551+cos(a)*r,v+k*o);}
    for(let j=0;j<24;j++){
      const a=j*PI/12,b=a+PI/12;
      m.tri(dial(0,0,.21),dial(a,.823,.21),dial(b,.823,.21),'#d0c8b3');
      m.quad(dial(a,.823,.218),dial(b,.823,.218),dial(b,.951,.218),dial(a,.951,.218),iron);
      if(j%2===0)m.quad(dial(a-.046,.606,.23),dial(a+.046,.606,.23),dial(a+.04,.765,.23),dial(a-.04,.765,.23),dark);
    }
    for(const a of [-1.1,2.86])m.tri(dial(a-PI/2,.079,.247),dial(a+PI/2,.079,.248),dial(a,a>0?.7:.47,.248),dark);
  }
  for(const dir of sides){
    const roof=(u,v,h=0)=>p(dir*u,10.37-.706*u+h,v);
    m.quad(roof(0,12.28),roof(4.21,12.28),roof(4.21,22.03),roof(0,22.03),copper);
    for(let j=0;j<12;j++){
      const v=12.28+j*.878;
      m.quad(roof(0,v,.04),roof(4.21,v,.04),roof(4.21,v+.059,.04),roof(0,v+.059,.04),slate);
    }
    world.line(...roof(0,17.14),...roof(4.21,17.14),.09,name);
  }
  for(let i=-3;i<=3;i++)solid(i,8.62-Math.abs(i)*.348,17.14,1.02,2.68-Math.abs(i)*.696,9.3,name);
  // One side of the pitched roof has fallen in, leaving broken rafters.
  for(const dir of sides){
    const damaged=dir>0,U=6.47;
    block(dir*U,1.51,18.235,5.4,6.27,5.52,damaged?'#99765c':plaster,name);
    block(dir*U,-.63,18.235,5.53,2.47,5.65,'#645951',name);
    block(dir*U,4.71,18.235,5.65,.18,5.79,damaged?stone:cornice);
    for(const k of sides){
      const v=18.235+k*2.762;
      for(let j=0;j<3;j++){
        const u=(4.76+j*1.694)*dir;
        face(u,2.48,v+k*.05,1.3,2.75,damaged?stone:cornice);
        face(u,2.52,v+k*.075,1.075,2.51,dark);
        m.paneAt(p(u,2.52,v+k*.075),p(u,2.52,v+k),1.075,2.51);
        if(!damaged||j===0){
          face(u,2.56,v+k*.104,.956,2.36,'#455253');
          face(u,2.58,v+k*.143,.063,2.44,stone);
          face(u,3.21,v+k*.146,1,.082,stone);
        }else{
          m.tri(p(u-.92,4.51,v+k*.021),p(u+.58,4.56,v+k*.021),p(u+.47,1.95,v+k*.021),'#594338');
          for(let t=0;t<3;t++)face(u,1.66+.48*t,v+k*.142,1.18,.165,t===1?oak:'#604d3d');
          m.tri(p(u-.5,3.82,v+k*.11),p(u+.49,3.82,v+k*.11),p(u-.5,3.23,v+k*.11),'#6b7771');
        }
        face(u,1.108,v+k*.176,1.43,.123,stone);
        m.tri(p(u-.658,1.046,v+k*.047),p(u-.614,.64,v+k*.047),p(u-.487,1.04,v+k*.047),'#82674d');
      }
      const root=18.235;
      const roof=(u,t,h=0)=>p(u*dir,6.35-1.5*t+h,root+k*3.23*t);
      m.tri(roof(9.16,0),roof(9.16,1),p(9.16*dir,4.85,root),plaster);
      for(let i=0;i<7;i++){
        const u=3.74+i*.825,burnt=damaged&&k<0&&i>=2&&i<=5;
        const t=burnt?.08+.25*sin(i*7.33)**2:1;
        m.quad(roof(u,0),roof(u+.825,0),roof(u+.825,t),roof(u,t),burnt?'#514c49':i%4?copper:slate);
        m.quad(roof(u,0,.041),roof(u+.057,0,.041),roof(u+.057,t,.041),roof(u,t,.041),slate);
        if(burnt)m.beam(...roof(u,0,-.15),...roof(u,.81+.13*cos(i),-.23),.118,'#403534');
      }
      beam([dir*3.946,4.75,root+k*3.19],[dir*9.34,4.75,root+k*3.19],.105,slate);
      world.line(...roof(4,0),...roof(9.4,0),.146,name);
    }
    // Raised clerestory vents, oxidised downpipes and stained plaster.
    for(const k of sides){
      const v=18.235+k*2.99;
      beam([dir*9.18,4.76,v],[dir*9.18,-.21,v],.135,iron);
      beam([dir*9.18,-.21,v],[dir*9.18,-.58,v+k*.28],.133,iron);
    }
    for(let j=0;j<4;j++){
      const v=13.74+j*2.22;
      const side=(w,y,h,d,col)=>m.quad(p(dir*d,y,v-w),p(dir*d,y,v+w),p(dir*d,y+h,v+w),p(dir*d,y+h,v-w),col);
      side(.68,5.87,1.072,3.82,cornice);
      side(.555,5.976,.836,3.858,dark);
      for(let i=0;i<3;i++)side(.54,6.107+i*.229,.08,3.885,slate);
      side(.696,5.78,.086,3.933,stone);
      m.tri(p(3.802*dir,5.749,v-.43),p(3.802*dir,4.86,v-.24),p(3.802*dir,5.749,v-.06),'#9d7e55');
    }
    for(let i=0;i<3;i++){
      const v=16.48+i*1.77;
      const section=(d,w,h,y,col)=>m.quad(p(dir*d,y,v-w),p(dir*d,y,v+w),p(dir*d,y+h,v+w),p(dir*d,y+h,v-w),col);
      section(9.223,.555,2.49,1.3,stone);
      section(9.257,.458,2.32,1.38,dark);
      section(9.278,.421,1.65,1.47,damaged?iron:'#526568');
      section(9.303,.042,2.08,1.46,stone);
    }
    if(damaged){
      for(let j=0;j<8;j++){
        const u=7.49+1.33*sin(j*1.83),v=14.32+.795*cos(j*2.73);
        const q=local(u,.066,v);
        m.rock(...q,.418,.26+j*.026,.33,j%2?'#736258':red,4,j);
      }
      block(7,4.821,16.76,3.91,.042,2.75,tar);
      for(let i=0;i<9;i++){
        const u=5.59+i*.33;
        beam([u,4.98,15.92],[u+.43*sin(i*6.66),4.89,17.8+.65*cos(i)],.136,i%2?iron:oak);
      }
    }else{
      block(-7.3,5.77,18.93,.7,2.05,.73,red,name);
      block(-7.3,6.84,18.93,.85,.155,.86,iron);
    }
  }
  // Passenger shelter and benches. Keep a wide open strip by the track.
  for(const u of [-15.5,-11.2,-6.9]){
    const h=deck(u);
    block(u,h+1.62,11.3,.159,3.24,.146,slate,platform);
    for(const k of sides)beam([u,h+2.35,11.31],[u,h+3.16,11.3+k*1.22],.101,iron);
    block(u,h+.475,11.3,.296,.95,.277,stone);
  }
  for(const v of [10.26,12.41])beam([-16.3,deck(-16.3)+3.19,v],[-6.06,deck(-6.06)+3.19,v],.136,iron);
  for(let i=0;i<14;i++){
    const u=-16.36+i*.75;
    if(i===2)continue;
    const corner=(x,v)=>p(x,deck(x)+3.32+(v-11)*.101,v);
    m.quad(corner(u,i===3?10.82:9.78),corner(u+.75,9.78),corner(u+.75,12.87),corner(u,12.87),i%4?slate:iron);
  }
  solid(-11.1,deck(-11.1)+3.32,11.33,10.36,.27,2.95,platform);
  for(const u of [-13.36,-9.07,8.56]){
    const h=deck(u);
    for(let i=0;i<4;i++)block(u,h+.481,10.72+.126*i,2.58,.075,.103,oak);
    block(u,h+.845,11.14,2.58,.26,.073,'#725444');
    for(const d of sides){
      block(u+d*.887,h+.224,10.96,.237,.45,.46,stone);
      block(u+d*.887,h+.74,11.19,.084,.524,.098,iron);
    }
    solid(u,h+.43,10.94,2.58,.86,.54,platform);
  }
  // Railway enamel board and two old lamps.
  const bh=deck(13)+2.25;
  block(13,bh,10.68,4.78,1.08,.12,stone,platform);
  face(13,bh,10.608,4.64,.961,'#394d59');
  for(const k of sides){
    const u=13+2.07*k,h=deck(u);
    block(u,h+1.05,10.68,.125,2.24,.119,iron,platform);
  }
  // ДРОНСК. The enamel sign faces the platform, towards local -Z.
  const glyphs=[[14,10,10,31,17],[6,5,6,4,4],[7,5,5,5,7],[5,5,7,5,5],[7,4,4,4,7],[5,5,6,5,5]];
  let left=14.86;
  for(let i=0;i<glyphs.length;i++){
    const N=i===0?5:3;
    for(let j=0;j<5;j++)for(let n=0;n<N;n++)if(glyphs[i][j]&(1<<(N-1-n)))
      face(left-.154*n,bh+.134*(2-j),10.57,.156,.135,(i*j+n)%7?cornice:stone);
    left-=(N+1)*.154;
  }
  for(const u of [-18.08,5.25]){
    const h=deck(u);
    block(u,h+2.73,9.79,.131,5.46,.136,iron,platform);
    block(u,h+.54,9.79,.262,1.08,.26,stone);
    for(const k of sides){
      beam([u,h+4.81,9.79],[u+k*.67,h+5.34,9.79],.087,iron);
      block(u+k*.67,h+5.23,9.79,.61,.12,.354,iron);
      block(u+k*.67,h+5.12,9.79,.52,.11,.286,'#aba491');
    }
  }
  for(let i=0;i<12;i++){
    const a=local(.18*sin(i),.04,21.68+.716*i);
    surface.flat(...a,4.57,.728,i%3?stone:'#7e776c',yaw);
  }
}
function mast(m,world,surface){
  const name='Телевышка',height=76.8,yaw=0;
  const at=(u,h,v)=>[u,h,v],ground=()=>0;
  const red='#ab453b',ox='#7e4137',rust='#774932',cream='#ddd9ca',grey='#a5a293';
  const dark='#323738',steel='#5b6464',stain='#52504b',concrete='#a19988';
  const p=([u,h,v])=>at(u,h-ground(u,v),v);
  const solid=(a,w,h,d)=>world.solid(...p(a),w,h,d,name,yaw);
  const line=(a,b,r)=>world.line(...p(a),...p(b),r,name);
  const face=(a,b,c,d,col)=>m.quad(p(a),p(b),p(c),p(d),col);
  const tri=(a,b,c,col)=>m.tri(p(a),p(b),p(c),col);
  const box=(u,h,v,w,H,d,col)=>{
    const row=y=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>p([u+i*w/2,y,v+j*d/2]));
    m.prism(row(h-H/2),row(h+H/2),col);
  };
  // Two intersecting steel flanges keep a brace visible end-on for four
  // triangles. Only structural members need individual collision volumes.
  function brace(a,b,w,col,hit=true){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],d=hypot(dx,dz);
    const k=w*.5/hypot(d,dy),u=d?dx/d:1,v=d?dz/d:0;
    function strip(x,y,z,color){
      const offset=([i,j,l],q)=>[i+q*x,j+q*y,l+q*z];
      face(offset(a,-1),offset(a,1),offset(b,1),offset(b,-1),color);
    }
    strip(-v*w*.5,0,u*w*.5,col);
    strip(u*dy*k,-d*k,v*dy*k,col===red?ox:col===cream?grey:col);
    if(hit)line(a,b,w*.49);
  }
  // Flat ring platforms have no observation cabin. The open centre carries
  // the mast and a service ladder.
  const circle=(h,r,i,n=8)=>[r*cos(i*2*PI/n),h,r*sin(i*2*PI/n)];
  function tube(lo,hi,r,R,color,n=8){
    for(let i=0;i<n;i++)
      face(circle(lo,r,i,n),circle(lo,r,i+1,n),circle(hi,R,i+1,n),circle(hi,R,i,n),typeof color==='string'?color:color[i%color.length]);
  }
  const corner=(y,r,i)=>[(i===0||i===3?-1:1)*r,y,i<2?-r:r];
  // Taper and asymmetric paint intervals follow the supplied tower photo.
  // The wide lower bays have two steel ties for each pair of long diagonals.
  const tiers=[[1.66,3.8],[5.41,3.49],[8.93,3.22],[12.33,2.96],[15.48,2.72],
    [18.42,2.52],[21.21,2.32],[23.97,2.14],[27.06,2.01],[30.21,1.87],
    [33.37,1.74],[36.51,1.61],[39.86,1.49],[43.14,1.36],[46.26,1.25],
    [49.24,1.14],[51.96,1.04],[54.51,.94],[57.38,.83],[60.31,.73],
    [62.4,.62],[64.38,.55],[66.4,.48],[68.24,.42],[70.18,.36]];
  const painted=y=>y>=23.97&&y<30.21||y>=36.51&&y<43.14||y>=60.31&&y<62.4;
  for(let j=1;j<tiers.length;j++){
    const [y0,r0]=tiers[j-1],[y,r]=tiers[j],paint=painted(y0)?red:cream;
    for(let i=0;i<4;i++){
      const k=(i+1)%4,a=corner(y0,r0,i),b=corner(y0,r0,k),c=corner(y,r,i),d=corner(y,r,k);
      brace(a,c,.133+.058*r0,paint);
      brace(c,d,.114+.024*r,paint);
      if(j===1)brace(a,b,.18,grey);
      // Cross braces meet opposite legs every second bay at the foot.
      if(j<8&&(j&1)===0)continue;
      const [H,R]=tiers[j<7?j+1:j],w=.109+.021*r0;
      brace(a,corner(H,R,k),w,paint);
      brace(b,corner(H,R,i),w,paint);
    }
  }
  // Slim feeder column. The rails flank the darker bundle and continue
  // through both decks to the equipment shelf at the base of the spire.
  tube(.1,70.22,.246,.15,[dark,steel],4);
  line([0,.14,0],[0,70.21,0],.26);
  for(const u of [-.22,.22])brace([u,.12,.27],[u,70.17,.23],.078,grey,false);
  for(let i=0;i<60;i++){
    const y=.53+i*.39;
    face([-.22,y,.272],[.22,y,.272],[.22,y+.052,.272],[-.22,y+.052,.272],steel);
  }
  function platform(index,r){
    const [h]=tiers[index],[foot,f]=tiers[index-1],upper=h>50;
    const top=h+(h>60?.53:.84);
    tube(h-.21,h,r,r,ox);
    tube(h,h,r,.23,steel);
    tube(h-.21,h-.21,r,.23,stain);
    tube(top-.07,top,r,r,red);
    for(let i=0;i<8;i++){
      const a=circle(h-.14,r,i),b=circle(top,r,i);
      brace(a,b,.074,red,false);
      line(a,circle(h-.14,r,i+1),.115);
      line(b,circle(top,r,i+1),.067);
      line([0,h-.12,0],a,.23);
      if(i%2&&upper)brace(circle(foot,f*1.41,i),a,.091,red);
      if(h>60&&i%2===0){
        const tip=circle(top+.29,r+.12,i);
        brace(a,tip,.097,grey,false);
        const [u,y,v]=tip;
        face([u-.09,y,v],[u+.09,y,v],[u+.09,y+.19,v],[u-.09,y+.19,v],'#ef6040');
        face([u,y,v-.09],[u,y,v+.09],[u,y+.19,v+.09],[u,y+.19,v-.09],'#ef6040');
      }
    }
  }
  platform(7,3.05);
  platform(17,2.05);
  platform(24,1.09);
  // A small cantilever platform and two weathered relay dishes break
  // up the symmetry without obscuring the open truss seen from below.
  const [rack,leg]=tiers[3];
  box(-leg-.43,rack,0,1.22,.13,2.23,grey);
  solid([-leg-.43,rack,0],1.22,.13,2.23);
  for(const v of [-1,1]){
    brace([-leg-.98,rack,v],[-leg-.98,rack+.86,v],.067,grey,false);
    brace([-leg-.98,rack,v],[-leg,rack-1.08,v],.09,steel,false);
    brace([-leg-.98,rack+.86,v],[-leg+.08,rack+.86,v],.067,grey,false);
  }
  brace([-leg-.98,rack+.86,-1],[-leg-.98,rack+.86,1],.067,grey);
  function dish(index,side,r){
    const [h,d]=tiers[index],y=h+r+.14;
    const q=(u,v,l)=>[side*(d+.31+l),y+v,u-d];
    const lip=i=>q(r*cos(i*PI*.25),r*sin(i*PI*.25),.42*r);
    brace(q(0,-r,-.32),q(0,0,0),.108,steel);
    for(let i=0;i<8;i++){
      tri(q(0,0,0),lip(i),lip(i+1),i===3?steel:grey);
      if(i%2===0)brace(lip(i),q(0,0,r),.039,steel,false);
    }
    line(q(0,0,.26*r),q(0,0,.47*r),r*.85);
    brace(q(0,0,.84*r),q(0,0,1.23*r),.117,dark,false);
  }
  dish(10,-1,.52);
  dish(9,1,.39);
  // White lattice below a thin red aerial, with a white break near the tip.
  const spire=[[70.18,.25],[71.67,.18],[74.94,.127],[75.56,.116],[height,.09]];
  for(let i=1;i<spire.length;i++){
    const [h,r]=spire[i-1],[H,R]=spire[i];
    tube(h,H,r,R,i===3?cream:red,6);
    tube(h-.07,h+.07,r+.045,r+.045,steel,6);
    line([0,h,0],[0,H,0],(r+R)*.5);
  }
  for(const s of [-1,1])brace([s*.33,70.18,0],[s*.14,74.53,0],.067,red,false);
  tube(height-.16,height,.14,.12,'#ff5534',6);
  for(let i=0;i<6;i++)tri(circle(height,.12,i,6),circle(height,.12,i+1,6),[0,height+.02,0],'#ec663d');
  const flat=(u,v,w,d,col,h)=>surface.flat(...at(u,h,v),w,d,col,yaw);
  flat(0,1.28,11.44,14.01,'#766e5b',.025);
  flat(9.63,-2.16,8.42,3.19,'#6c6151',.026);
  for(const s of [-1,1])flat(8.76,-2.16+.86*s,10.36,.27,'#49463e',.027);
  box(0,.01,0,1.02,.37,1.02,concrete);
  for(let j=0;j<4;j++){
    const [u,h,v]=corner(1.66,3.8,j),y=ground(u,v)-.33;
    box(u,(y+h)/2,v,1.51,h-y,1.51,concrete);
    box(u,h-.05,v,1.63,.18,1.63,stain);
    box(u,h+.072,v,.85,.089,.85,rust);
    solid([u,(h+y)/2,v],1.53,h-y,1.53);
    flat(u,v,2.18,2.28,'#4e473f',.026);
  }
  // Utility cabin backed up to the fence. The uphill side steps into
  // the slope; the down-slope side exposes a concrete plinth.
  const cabinGround=ground(0,6.42),roof=cabinGround+3.64;
  box(0,cabinGround,6.42,5.64,1.28,2.79,stain);
  box(0,roof-1.6,6.42,5.54,3.2,2.7,'#ad9e84');
  box(0,roof,6.42,5.88,.21,2.94,dark);
  solid([0,cabinGround+1.54,6.42],5.65,4.13,2.81);
  const panel=(u,h,w,H,col)=>face([u,h,5.04],[u+w,h,5.04],[u+w,h+H,5.04],[u,h+H,5.04],col);
  panel(.98,roof-3.18,1.17,2.43,'#505956');
  panel(-2.16,roof-2.14,2.18,1.2,dark);
  m.paneAt(p([-1.07,roof-1.54,5.04]),p([-1.07,roof-1.54,4]),2.18,1.2);
  for(let k=0;k<4;k++){
    const u=-2.08+k*.515;
    face([u,roof-2.07,5.02],[u+.44,roof-2.07,5.02],[u+.44,roof-1.04,5.02],[u,roof-1.04,5.02],k===1?'#232325':'#485256');
  }
  for(let j=0;j<6;j++){
    const h=roof-1.76+j*.155;
    face([2.788,h,5.72],[2.788,h,7.13],[2.788,h+.1,7.13],[2.788,h+.1,5.72],stain);
  }
  box(-1.39,roof+.23,6.62,1.36,.37,1.15,grey);
  for(const v of [6.24,6.46,6.68,6.9])box(-1.39,roof+.51,v,1.44,.115,.096,dark);
}
function elevator(m,world,surface){
  const yaw=0;
  const at=(u,h,v)=>[-u,h,-v],p=at;
  const stone='#a9a28d',wall='#b5ae99',shade='#817c6e',soot='#514c46',rust='#754939';
  const blue='#537779',faded='#79908c',iron='#464540',pane='#4d585c',black='#262627';
  let seed=217;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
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
  surface.flat(...at(-13.8,.022,0),43.7,14.4,'#736c5c',yaw);
  for(const k of sides){
    surface.flat(...at(-13.8,.026,k*6.66),43.7,.52,'#605e53',yaw);
    for(let i=0;i<11;i++)surface.flat(...at(-35+i*4.15,.026,k*3.1),.072,6.6,'#56544b',yaw);
  }
  // Bank of twelve concrete silos. Two of the upper shells
  // have split, exposing the blackened inside and twisted bars.
  box(-17.84,.24,0,35.66,5.86,12.25,shade,true);
  box(-17.84,3.21,0,35.74,.2,12.31,iron);
  for(let i=0;i<6;i++)for(const k of sides){
    const u=-32.48+i*5.84,v=k*2.925,r=2.92,n=14;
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
      if(k*sin((j+.5)*2*PI/n)<-.13&&i!==0&&i!==5)continue;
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
  box(-17.36,25.22,0,34.49,2.52,3.62,'#928d7c',true);
  box(-17.35,26.56,0,34.92,.19,4.01,iron);
  for(const k of sides){
    strip(-17.37,25.45,1.84*k,34.22,1.18,black);
    for(let i=0;i<27;i++){
      const u=-33.87+i*1.28;
      if(rand()>.16)strip(u,25.44,1.89*k,1.14,.91,i%3?pane:'#607074');
      strip(u-.6,25.49,1.928*k,.118,1.37,stone);
    }
    strip(-17.26,24.79,k*1.86,34.43,.11,blue);
    for(let i=0;i<22;i++){
      const a=-34.75+1.58*i;
      if(k>0&&i===1)continue;
      quad([a,26.65,2.16*k],[a+1.575,26.65,2.16*k],[a+1.575,27.14,0],[a,27.14,0],
        i%4===0?'#774f40':'#654c43');
    }
    for(let i=0;i<4;i++){
      const u=-34.58+i*2.32;
      beam([u,24.03,k*2.19],[u,24.98,k*2.19],.06,rust);
    }
    beam([-34.58,24.98,k*2.19],[-27.63,24.98,k*2.19],.064,rust);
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
      if(i!==3&&i!==4){
        strip(u,30.9,k*5.89,.94,1.87,i%3?pane:'#626c6e');
        m.paneAt(p(u,30.9,k*5.89),p(u,30.9,k*6.89),.94,1.87)
      }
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
      if(i!==5){
        strip(5.47,h-.03,k*5.48,1.88,1.32,i%3===0?black:pane);
        m.paneAt(p(5.47,h-.03,k*5.48),p(5.47,h-.03,k*6.48),1.88,1.32)
      }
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
  for(let i=0;i<12;i++){
    const u=(i%2?-35.62:-30.18)+6.32*rand(),v=(i%2?1:-1)*(6.22+.78*rand()),r=.16+.5*rand();
    m.rock(...at(u,.08,v),r,r*.7,r*.55,i%3?shade:soot,4,i);
  }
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
      m.close=true;for(const q of [.29,.65]){
        const t=i+q;
        m.quad(at(t,v,-.033),at(t+.049,v,-.033),at(t+.049,v+step,-.033),
          at(t,v+step,-.033),q<.5?'#545855':edge);
      }
      if((j+2*i+id)%3===0)m.tri(at(i+.19,v+.07,-.052),at(i+.29,v+.06,-.052),
        at(i+.27,sheet(i,j+.8),-.052),rust);m.close=false;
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
      const cut=k=>p(Math.max(-door,Math.min(door,half*cos(k*PI/n))),top,v);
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
      m.paneAt(p(t*3.44,6.65,v+s*.085),p(t*3.44,6.65,v+s),3.54,1.08);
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

function plant(m,world,{towers=[],stacks=[],tanks=[],halls=[]}){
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
    m.close=true;for(let i=0;i<32;i++){
      const u=x+(rnd()-.5)*(w-2),v=z+(rnd()-.5)*(d-1);
      surface.flat(u,.0244+i*.00001,v,rnd()*2+.28,rnd()*.77+.25,pick(['#534e45','#58564b','#777064']),rnd()*PI);
    }
    for(let u=-w*.5+4;u<w*.5;u+=4.5)surface.flat(x+u,.025,z,.115,d,'#4d4b44');m.close=false;
  }
  function heap(x,z,scale,n){
    m.close=true;surface.flat(x,.026,z,scale*2,scale*1.6,'#4f473d',rnd());
    for(let i=0;i<n;i++){
      const a=i*2.39,d=sqrt(i/n),r=scale*(.32-.21*d)*(.7+.6*rnd());
      const u=x+cos(a)*scale*d,v=z+sin(a)*scale*d;
      m.rock(u,Math.max(.055,.54*(1-d)*scale-r*.3),v,r*1.3,r,r*.81,pick(rubble),4,a);
    }
    world.line(x,0,z,x,.23*scale,z,.4*scale,'Обломки');m.close=false;
  }
  function band(x,z,y,h,r,top,c,n=12,cap=false){
    const p=(j,y,r)=>[x+sin(twoPi*j/n)*r,y,z+cos(twoPi*j/n)*r];
    for(let i=0;i<n;i++){
      const a=p(i,y+h,top),b=p(i+1,y+h,top);
      m.quad(p(i,y,r),p(i+1,y,r),b,a,c);
      if(cap)m.tri(a,b,[x,y+h,z],cap);
    }
  }
  // The concrete bearings, safety paint and reflective strips correspond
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
    // Opposed missing shell bays connect the decommissioned basins.
    const breaks=[7,21];
    const dist=i=>{
      const mid=(i+n+.5)%n;
      return Math.min(abs(mid-breaks[0]),abs(mid-breaks[1]));
    };
    const aisle=i=>dist(i)<2.85;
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
      if(aisle(i-1)||Math.abs(cos((i-.5)*step))*Math.min(u,v)<4.2)continue;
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
    const p=ring(index?12:2,0,r-.9);heap(p[0],p[2],2.75,22);
    // Detached braces lie across the old water line, well clear of the breach.
    const sector=index?12:26;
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
        block(X,h-.81,z+s*2.7,2.24,.11,.43,j===2?'#564e42':'#807864');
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
          m.paneAt([u+3,h*.63,plane],[u+3,h*.63,plane+side],5.08,h*.545);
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
    for(let j=0;j<3;j++){
      const u=left+2.8+j*4;
      block(u,h+2.05,z,1.65,.53,1.87,'#4a4b46');
      band(u,z,h+2.28,.9,.68,.5,'#625f55',8,dark);
    }
  }

  towers.forEach(tower);stacks.forEach(stack);tanks.forEach(tank);halls.forEach(hall);
  m.close=true;detail(m,world,{towers,stacks,tanks,halls});m.close=false;
}
const tau=2*PI,iron='#423c35',oxide='#8f5239',chalk='#c5b999',steel='#68675e';
const faded='#bf823c',ink='#292b2b',ash='#625c53',mist='#7c827d';
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
function detail(m,world,{towers,stacks,tanks,halls}){
  // Crossed ribbons preserve the silhouette of slender service rails.
  function rod(a,b,w,c){
    const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2];
    const l=hypot(x,z),d=hypot(x,y,z);
    if(d<1e-5)return;
    const s=l?x/l:1,t=l?z/l:0;
    function strip(i,j,k,col){
      const p=(a,f)=>[a[0]+i*f*w*.5,a[1]+j*f*w*.5,a[2]+k*f*w*.5];
      m.quad(p(a,-1),p(a,1),p(b,1),p(b,-1),col);
    }
    strip(t,0,-s,c);strip(-s*y/d,l/d,-t*y/d,c);
  }
  const plate=(p,x,y,w,h,c)=>m.quad(p(x,y),p(x+w,y),p(x+w,y+h),p(x,y+h),c);
  function digit(p,n,c){
    const bars=[[.05,.82,.9,.18],[.72,.51,.23,.31],[.72,.17,.23,.32],[.05,0,.9,.17],
      [.05,.17,.23,.32],[.05,.51,.23,.31],[.05,.422,.9,.156]];
    for(let i=0;i<7;i++)if(['1111110','0110000','1101101','1111001'][n][i]==='1')plate(p,...bars[i],c);
  }
  // Small vent caps have hollow-looking dark tops and arrestor bands.
  function vent(x,y,z,r,h,c){
    const p=(j,u,k)=>[x+r*k*sin(j*PI/3),y+u*h,z+r*k*cos(j*PI/3)];
    for(let i=0;i<6;i++){
      m.quad(p(i,0,.73),p(i+1,0,.73),p(i+1,1,.73),p(i,1,.73),c);
      m.quad(p(i,.8,1),p(i+1,.8,1),p(i+1,1,1),p(i,1,1),iron);
      m.tri(p(i,1,1),p(i+1,1,1),[x,y+h,z],ink);
    }
  }

  function basin({x,z,r,h,breach},index){
    const step=tau/28;
    // Sample exactly the panel corners from the cooling-tower shell, then
    // interpolate inside the same two triangles to keep paint on the wall.
    function corner(i,k,off){
      const t=k/12,rho=r*.558*sqrt(1+4.78*(t-.684)**2)+off;
      const a=breach+step*(i+.12*sin(i*step*9+k*14.23));
      const y=4.2+t*(h-4.2)+.32*sin(i*step*7-k*13.44)*sin(t*PI);
      return [x+sin(a)*rho,y,z+cos(a)*rho];
    }
    function wall(u,v,off=.07){
      const i=floor(u),k=floor(v),a=u-i,b=v-k;
      const l=corner(i,k,off),r=corner(i+1,k+1,off);
      const p=corner(i+(a>b?1:0),k+(b>a?1:0),off);
      return l.map((x,j)=>x*(1-Math.max(a,b))+r[j]*Math.min(a,b)+p[j]*Math.abs(a-b));
    }
    const number=index?7:21;
    for(let j=0;j<2;j++){
      const to=(s,t)=>wall(number+1.05-j-.97*s,5.9+2.18*t,.115);
      digit(to,j?index+1:0,'#8a4538');
    }
    // Remaining arcs of the upper walkway stop at the torn rim.
    const intact=i=>index?i>=4&&i<25:i<2||i>6;
    for(let i=0;i<28;i++){
      if(!intact(i))continue;
      const p=(j,w,y)=>{const a=corner(j,12,w);a[1]+=y;return a;};
      const s=i===10+index*6,drop=s?-.67:0;
      m.quad(p(i,0,0),p(i,.42,0),p(i+1,.42,drop*.35),p(i+1,0,0),steel);
      m.quad(p(i,.42,0),p(i,.42,-.19),p(i+1,.42,drop*.35-.19),p(i+1,.42,drop*.35),oxide);
      if((i+index)%7!==1){
        rod(p(i,.32,0),p(i,.32,.82),.076,iron);
        rod(p(i,.32,.82),p(i+1,.32,drop+.82),.091,oxide);
      }
      if(i%3===0)rod(p(i,.35,-.1),wall(i,11.67,.02),.085,iron);
      if(i%2!==index){
        m.tri(wall(i+.62,12,.11),wall(i+.93,12,.1),wall(i+.72,10.94,.096),'#62564b');
        m.tri(wall(i+.5,11.94,.09),wall(i+.59,12,.11),wall(i+.52,11.3,.09),'#b2a893');
      }
      if(i%5===0){
        const a=p(i,.09,0),b=p(i,.22,1.86);
        rod(a,b,.091,iron);m.rock(...b,.134,.18,.134,'#d85837',4);
      }
    }
    // A rung ladder following an intact vertical seam from sill to lip.
    const u=index?10:24;
    for(let k=0;k<12;k++){
      const p=(s,v,off=.31)=>wall(u+s*.145,k+v,off);
      for(const s of [-1,1]){
        rod(p(s,0),p(s,1),.093,oxide);
        if(k%2===0)rod(p(s,0,.01),p(s,0),.087,iron);
      }
      for(let j=0;j<4;j++)if(k!==3||j!==2){
        const a=j*.25+.086;
        m.quad(p(-1,a),p(1,a),p(1,a+.031),p(-1,a+.031),steel);
      }
    }
    // Torn flaps of sheet metal and rust at the inner ends of braces.
    // Keep every horizontal opening, including the upper pair, unobstructed.
    for(const i of index?[2,10,12,16,17,25]:[1,3,10,13,16,25]){
      const p=(f,d,y)=>[x+(r-d)*sin((i+f)*step+breach),y,z+(r-d)*cos((i+f)*step+breach)];
      const down=.22+.6*sin(i*2.7)**2;
      m.quad(p(.07,.08,4.14),p(.81,.08,4.14),p(.84,.24,3.52-down),p(.1,.12,3.73),ash);
      m.tri(p(.13,.25,3.81),p(.3,.27,3.76),p(.33,.21,2.64),oxide);
      rod(p(.82,.09,4.11),p(.88,.4,3.29-down),.075,iron);
    }
  }

  function chimney({x,z,r,h},index){
    const p=(a,y,d)=>[x+sin(a)*(r*(1-.46*y/h)+d),y,z+cos(a)*(r*(1-.46*y/h)+d)];
    for(const u of [.5,.83]){
      const y=h*u;
      for(let i=0;i<14;i+=2){
        const a=i*tau/14;
        rod(p(a,y-.93,0),p(a,y-.1,.57),.11,oxide);
        if(i!==index&&i!==index+1){
          const b=a+tau/14;
          m.quad(p(a,y+.41,.61),p(a,y+.47,.61),p(b,y+.47,.61),p(b,y+.41,.61),iron);
        }
      }
    }
    for(let j=0;j<3;j++){
      const a=j*tau/3+index*.8,b=p(a,h+1.23,.23);
      rod(p(a,h-.6,.13),b,.092,iron);
      m.rock(...b,.17,.23,.17,j===index%3?'#fb7843':'#912f25',4);
    }
    // A narrow, damaged cage around the existing access ladder.
    const a=2.2+index*.8;
    const cage=(t,v)=>p(a+cos(t*PI)*.39/r,h*v,.18+.57*sin(t*PI));
    for(let i=0;i<4;i++){
      const u=.52+i*.085;
      if(i===2&&index%2)continue;
      for(let j=0;j<4;j++)
        m.quad(cage(j/4,u),cage((j+1)/4,u),cage((j+1)/4,u+.08/h),cage(j/4,u+.08/h),oxide);
    }
    for(const t of [.25,.75])rod(cage(t,.52),cage(t,.778),.06,steel);
    // Flaked edges leave dark seams in the inspection coats.
    for(let i=0;i<18;i++){
      const j=(i*5+index)%14,u=j*tau/14,v=(j+1)*tau/14;
      const y=h*(.12+((i*13)%17)*.045);
      const paint=i%4?'#75574a':'#aa8465';
      const patch=(s,h)=>mix(p(u,y+h,.086),p(v,y+h,.086),s);
      const f=sin(7.46*i)**2;
      m.quad(patch(.19,.02),patch(.61,-.08),patch(.68+f*.23,-.52),patch(.06,-.27),paint);
      m.tri(patch(.28,-.35),patch(.49,-.35),patch(.32,-.71-.82*f),paint);
    }
    rod(p(a+1.51,.7,.14),p(a+1.51,h-.75,.14),.12,'#684e40');
  }

  function storage({x,z,r,h},index){
    const radial=(u,y,o=0)=>[x+(r+o)*sin(u*PI/8),y,z+(r+o)*cos(u*PI/8)];
    // Align stencilled capacity panels and weathering to the faceted shell.
    const plateAt=(i,o)=>(s,t)=>mix(radial(i,t,o),radial(i+1,t,o),s);
    for(let i=0;i<16;i++){
      const p=plateAt(i,.025);
      plate(p,0,.67,.028,h-.71,'#62554b');
      if(i%2===index%2){
        m.tri(p(.19,h*.61),p(.38,h*.61),p(.31,h*.29),oxide);
        m.tri(p(.29,h*.76),p(.39,h*.76),p(.28,h*.46),ash);
      }
    }
    for(const j of [6,13]){
      const p=plateAt(j,.083),q=plateAt(j,.114);
      plate(p,.055,h*.41,.89,.169*h,'#444948');
      digit((s,t)=>q(.71-s*.41,h*(.429+t*.13)),index+1,chalk);
    }
    const riser=(y,d)=>radial(10,y,d);
    // A buried supply enters the pad. Both return elbows have round
    // sections and the short leg ends inside the conical tank lid.
    const start=riser(0,.29),axis=[cos(10*PI/8),0,-sin(10*PI/8)];
    m.box(start[0],.22,start[2],.54,.65,.54,ash);
    const bends=[[.29,-.16],[.29,h+.87],[.25,h+1.01],[.14,h+1.11],[0,h+1.15],[-1.42,h+1.15],[-1.59,h+1.1],[-1.69,h+.99],[-1.74,h+.84],[-1.74,h+.52]];
    const rims=bends.map(([d,y],i)=>{
      const [a,b]=bends[Math.max(0,i-1)],[c,e]=bends[Math.min(i+1,bends.length-1)];
      const l=hypot(c-a,e-b),rx=(e-b)/l,ry=(a-c)/l;
      return Array.from({length:6},(_,j)=>{
        const u=.126*cos(j*PI/3),v=.126*sin(j*PI/3);
        return riser(y+ry*u,d+rx*u).map((w,k)=>w+axis[k]*v)
      })
    });
    for(let i=1;i<rims.length;i++)for(let j=0;j<6;j++){
      const n=(j+1)%6,A=rims[i-1],B=rims[i];
      m.quad(A[j],A[n],B[n],B[j],i===5?steel:oxide)
    }
    for(const f of [.15,.37,.57,.79,.96])rod(riser(h*f,.01),riser(h*f,.3),.15,iron);
    const hatch=plateAt(9,.172),seam=plateAt(9,.14);
    const disk=(p,i,r)=>p(.5+r*sin(i*PI/5),1.81+r*1.52*cos(i*PI/5));
    for(let i=0;i<10;i++){
      m.quad(disk(seam,i,.44),disk(seam,i+1,.44),disk(hatch,i+1,.35),disk(hatch,i,.35),steel);
      m.tri(disk(hatch,i,.35),disk(hatch,i+1,.35),hatch(.5,1.81),ash);
      plate(plateAt(9,.19),.474+.39*sin(i*PI/5),1.77+.59*cos(i*PI/5),.05,.076,ink);
    }
    vent(x+1.59,h+.37,z+.21,.38,.93,steel);
    vent(x+.54,h+.42,z-1.77,.27,.87,oxide);
    for(let i=0;i<16;i+=2){
      rod(radial(i,h+.04,.03),radial(i,h+.94,-r*.82),.068,ash);
      const a=radial(i,.08,.29);
      if(i!==6&&i!==12)m.rock(...a,.35,.17,.51,i%3?ash:iron,4,i);
    }
    for(const s of [-1,1]){
      const a=[x-r-.21,h+.68,z+s*.24],b=[x-r+.52,h+.68,z+s*.24];
      rod(a,b,.071,oxide);rod(b,[b[0],h,b[2]],.071,steel);
    }
  }

  function workshop({x,z,w,h,d},index){
    const left=x-w*.5,bays=w/6,fall=index?0:4,gate=index?2:1;
    for(const side of [-1,1]){
      const end=z+d*.5*side,plane=off=>(a,b)=>[a,b,end-side*off];
      // Interior clerestories sit between the masonry pillars. The missing
      // bay and open roller door stay free right through to the courtyard.
      for(let i=0;i<bays;i++){
        if(side===1&&(i===fall||i===gate))continue;
        const X=left+6*i;
        const wall=plane(.18),glass=plane(.21),edge=plane(.246);
        plate(wall,X+.29,.27,5.43,2.31,i%3?'#596560':'#504f46');
        plate(wall,X+.29,2.64,5.43,.133,'#a39670');
        plate(wall,X+.42,h*.348,5.16,h*.56,ink);
        for(let l=0;l<4;l++)for(let j=0;j<3;j++){
          const a=X+.55+l*1.24,b=h*(.36+j*.18),t=h*.163;
          const k=(i*47+l*7+j*3+index*2+side)%13;
          if(k===1||k===2)continue;
          const c=k<4?mist:k%2?'#576361':'#465250';
          if(k%3===0)m.tri(glass(a,b+t),glass(a+1.13,b+t),glass(a+.23,b),c);
          else plate(glass,a,b,1.13,t,c);
        }
        plate(edge,X+.39,h*.34,5.2,.094,steel);
        for(let j=0;j<4;j++){
          const a=X+j*1.16+.63;
          m.tri(edge(a,2.61),edge(a+.37,2.53),edge(a+.18,.53+.3*j),j%3?'#3f433d':'#857461');
        }
        // Riveted cheek plates and diagonal braces on the corroded posts.
        const p=plane(.29);
        plate(p,X-.163,.92,.35,h-.99,ash);
        if(i%2===0)rod(p(X,h*.59),p(X+2.92,h-.13),.089,oxide);
        if(i%2!==index){
          const U=X+1.41,Z=end-side*.59;
          m.box(U,1.28,Z,1.15,2.15,.85,'#535756');
          const cover=plane(1.04);
          plate(cover,U-.49,.29,.94,1.94,'#707469');
          plate(cover,U-.39,1.71,.76,.36,'#282d2c');
          for(let j=0;j<4;j++)plate(cover,U-.31,.54+j*.122,.67,.061,iron);
          m.tri(cover(U-.23,1.08),cover(U+.2,1.08),cover(U,1.52),'#d0a444');
        }
        // Rain run-off follows the outside sill, with cracks in brickwork.
        const outside=plane(-.214);
        for(let j=0;j<3;j++){
          const a=X+.53+j*1.73,b=h*.338;
          m.tri(outside(a,b),outside(a+.45,b),outside(a+.09,b-1.64),j?ash:'#523f35');
        }
        if(i%2===0){
          rod([X,h,end+side*.39],[X,.48,end+side*.39],.155,oxide);
          rod([X,.48,end+side*.39],[X,.31,end+side*.76],.152,steel);
        }
      }
      const rail=z+side*(d/2-1.53);
      m.box(x,h-1.4,rail,w-.32,.38,.28,iron);
      m.box(x,h-1.23,rail,w-.3,.11,.46,oxide);
      for(let i=0;i<=bays;i++){
        const X=left+i*6;
        rod([X,h-1.51,end],[X,h-1.51,rail],.16,steel);
        rod([X,h-2.37,end],[X,h-1.48,rail],.139,oxide);
      }
    }
    // A weathered overhead travelling crane, with a seized trolley high
    // above the open through lane. The hook remains above the portal lintel.
    const X=x+(index?3.5:-3.9),Y=h-1.92,D=d-2.5;
    for(const s of [-1,1]){
      const u=X+s*.64;
      m.box(u,Y,z,.43,.63,D,faded);
      m.box(u,Y-.35,z,.63,.1,D+.1,iron);
      const panel=(a,b)=>[u+s*.238,Y+b,z+a];
      for(let i=0;i<16;i++){
        const a=-D*.5+i*D/16;
        m.quad(panel(a,-.27),panel(a+.29,-.27),panel(a+.57,.27),panel(a+.28,.27),i%4?iron:ash);
      }
      m.box(X,Y+.14,z+s*(d*.5-1.58),1.98,.44,.55,oxide);
    }
    const Z=z+(index?-2.4:2.22);
    m.box(X,Y-.41,Z,1.93,.48,1.41,'#6d5743');
    m.box(X,Y-.27,Z+.57,1.07,.31,.52,iron);
    if(!index){
      rod([X-.28,Y-.44,Z],[X-.07,Y-2.04,Z],.06,ink);
      rod([X+.28,Y-.44,Z],[X+.07,Y-2.04,Z],.06,ink);
      m.rock(X,Y-2.12,Z,.25,.32,.2,faded,5);
      rod([X,Y-2.29,Z],[X-.16,Y-2.64,Z],.091,iron);
      rod([X-.16,Y-2.64,Z],[X+.18,Y-2.51,Z],.1,iron);
    }
    // Drooping power lead along the edge of the runway.
    const V=z-d*.5+1.12;
    for(let i=0;i<5;i++){
      const a=left+(X-left)*i/5,b=left+(X-left)*(i+1)/5;
      const mid=[(a+b)/2,Y-.56-.27*cos(i*4.8),V];
      rod([a,Y+.22,V],mid,.056,ink);
      rod(mid,[b,Y+.22,V],.056,ink);
    }
    // Cracked enamel, lintel and brick piers on the inner end walls.
    for(const s of [-1,1]){
      const X=x+s*w*.5;
      const face=offset=>(u,v)=>[X-s*offset,v,z+u];
      const wall=face(.233),rim=face(.415);
      for(const k of [-1,1]){
        const start=k<0?-d*.5+.27:3.72;
        const width=d*.5-3.99;
        plate(wall,start,.15,width,2.4,'#59645e');
        plate(wall,start,2.59,width,.108,'#938c66');
        plate(wall,start,.22,width,.45,'#4e4c44');
        plate(wall,start+.22,3.8,width-.44,1.22,iron);
        for(let i=0;i<5;i++)plate(face(.257),start+.33,3.91+i*.211,width-.66,.083,steel);
        rod(rim(k*3.86,6.45),rim(k*(d/2-.2),h-.82),.148,oxide);
        rod(rim(k*3.86,6.39),rim(k*3.86,h-.36),.17,steel);
        m.tri(wall(k*4.56,h-.05),wall(k*5.25,h-.08),wall(k*4.91,h-2.52),ash);
      }
      plate(rim,-3.69,6.69,7.38,.49,iron);
      for(let j=0;j<12;j++){
        const a=-3.64+j*.605;
        m.quad(rim(a,6.71),rim(a+.25,6.71),rim(a+.56,7.14),rim(a+.31,7.14),faded);
      }
      m.box(X-s*.33,7.72,z,.49,.35,2.38,iron);
      plate(face(.604),-1.03,7.62,2.06,.18,'#e1c897');
      rod(rim(-3.88,h-.41),rim(3.88,h-.41),.167,steel);
    }
    // Roof seams, fan cowls with broken louvres and ducts washed by soot.
    for(let j=0;j<bays;j++){
      const u=left+6*j+3.1;
      for(const side of [-1,1]){
        if(side===1&&(j===fall||j===fall-1))continue;
        const roof=t=>[u,h+2.01-1.84*t,z+side*t*(d*.5+.33)];
        rod(roof(0),roof(1),.112,ash);
      }
      const Z=z-d*.28;
      if((j+index)%2===0){
        m.box(u,h+1.14,Z,2.8,.97,1.73,steel);
        m.box(u,h+1.69,Z,3.03,.15,1.92,'#8b887c');
        for(let i=0;i<4;i++){
          const y=h+1.04+i*.134,v=Z-.89;
          m.quad([u-1.23,y,v],[u+1.23,y,v],[u+1.23,y+.085,v],[u-1.23,y+.085,v],ink);
        }
        m.box(u,h+1.73,Z+1.41,.63,.54,1.52,ash);
        m.box(u,h+1.47,Z+.88,.79,.51,.59,steel);
        m.box(u,h+1.82,Z+2.44,1.01,.31,.89,'#6a5145');
      }else vent(u,h+.68,Z,.55,1.29,ash);
    }
  }
  towers.forEach(basin);stacks.forEach(chimney);tanks.forEach(storage);halls.forEach(workshop);
}

// Object frames stay independent on the hillside. Site coordinates are
// shared with Sites.js, including the two separate rows of the silo bank.
// Straight insulated sections and swept elbows use the same generator as
// the town network. Their axis stays level as the supports step up the slope.
function heatYard({mesh,quad,tri,hit,box,rod,land,site}){
  if(!G.VitokGrid?.drawPipe)return;
  const before=mesh.near,material=mesh.material;
  const skin={quad,tri,set near(v){mesh.near=v}};
  const world={floor:land,line(x,y,z,X,Y,Z,r){
    hit((x+X)/2,(y+Y)/2,(z+Z)/2,hypot(X-x,Z-z)+r*.43,abs(Y-y)+2*r,2*r,Math.atan2(Z-z,X-x))
  }};
  const steel='#585651',red='#864331',stone='#918b7d',step='#6b6259';
  for(const {axes,supports,rise} of site.circuits){
    const y=land(...axes[0].at(-1))+rise;
    // Cooling-tower shells stand on an open arcade. A low valve chamber
    // couples both runs to the basin even where the facade has collapsed.
    const X=supports[0][0],Z=-11.12,base=land(X,Z)-.32,top=y+.89;
    box(X,(base+top)/2,Z,3.68,top-base,2.42,stone);
    hit(X,(base+top)/2,Z,3.68,top-base,2.42);
    box(X,top,Z,3.91,.24,2.71,step);
    mesh.near=true;
    for(const k of [-1,1]){
      box(X+.81*k,top+.15,Z,1.31,.11,1.33,steel);
      box(X+.81*k,top+.25,Z,.45,.1,.07,red);
      rod([X+1.63*k,base+.25,Z+1.22],[X+1.63*k,top-.24,Z+1.22],.147,step)
    }
    mesh.near=false;
    for(const axis of axes){
      G.VitokGrid.drawPipe(skin,world,{points:axis.map(([x,z])=>({x,y,z})),
        kind:'heat',radius:.505,supports:[]});
      // Cuffs and ironwork by the basin and the wall penetration.
      for(const [x,z] of [[axis[0][0],-9.24],[axis[3][0],18.38]]){
        box(x,y,z,1.15,1.15,.28,step);
        hit(x,y,z,1.15,1.15,.28)
      }
      const [x]=axis[0],z=-5.85;
      box(x,y+.51,z,.49,.33,.31,step);
      rod([x,y+.6,z],[x,y+1.12,z],.085,steel);
      mesh.near=true;
      const wheel=t=>[x+.34*cos(t),y+1.12,z+.34*sin(t)];
      for(let j=0;j<8;j++){
        rod(wheel(j*PI/4),wheel((j+1)*PI/4),.072,red);
        if(j%2===0)rod([x,y+1.12,z],wheel(j*PI/4),.035,red)
      }
      hit(x,y+.75,z,.26,.88,.26);
      mesh.near=false
    }
    for(const [x,z,across] of supports){
      const base=land(x,z),top=y-.49;
      function piece(h,w,H,d,color,solid=true,off=0){
        const body=[x+(across?0:off),h,z+(across?off:0),across?d:w,H,across?w:d];
        box(...body,color);if(solid)hit(...body)
      }
      piece(base+.04,3.22,.47,.91,stone);
      piece(top-.17,3.03,.29,.55,stone);
      for(const side of [-1,1]){
        piece((base+top)/2-.06,.38,top-base-.22,.43,step,true,side*.95);
        mesh.near=true;
        piece(top-.02,.72,.15,.41,steel,false,side*.71);
        piece(top-.14,.13,.32,.57,red,false,side*1.27);
        mesh.near=false
      }
    }
  }
  mesh.near=before;mesh.material=material
}
// Off-axis containers, shoring beams and cast concrete dividers across
// the former through lane. Detail faces are culled at street-view distance.
function scrapYard({site,mesh,quad,tri,box,hit,land,rod}){
  const before=mesh.near;
  for(const [index,[kind,x,z,w,d,a]] of site.obstacles.entries()){
    const C=cos(a),S=sin(a),y=land(x,z);
    const at=(u,h,v)=>[x+u*C-v*S,y+h,z+u*S+v*C];
    const part=(u,h,v,W,H,D,c)=>box(...at(u,h,v),W,H,D,c,a);
    const sides=[-1,1],dark='#3e3a34',oxide='#6c4838',pale='#b1a184';
    mesh.near=false;
    if(kind==='bin'){
      const paint=index?'#495957':'#7a4636',tint=index?'#606965':'#8c5740';
      part(0,1.21,0,w,2.72,d,paint);hit(...at(0,1.21,0),w,2.72,d,a);
      for(const v of sides){
        for(const h of [.11,2.49])part(0,h,d*.5*v,w,.13,.1,dark);
        for(const u of sides)part(u*(w*.5-.05),1.27,d*.5*v,.14,2.59,.13,tint);
        mesh.near=true;
        for(let i=-9;i<=9;i++){
          const u=i*.29,b=d*.5*v;
          quad(at(u-.072,.2,b+v*.025),at(u+.072,.2,b+v*.025),at(u+.072,2.36,b+v*.025),at(u-.072,2.36,b+v*.025),tint)
        }
        for(let i=-2;i<=2;i++)part(v*w*.5,1.3,i*.46,.08,2.3,.065,i?dark:pale);
        part(v*w*.5,1.43,.67,.092,.46,.59,pale);
        for(let i=0;i<3;i++)part(v*(w*.5+.054),1.31+i*.107,.69,.034,.052,.39,dark);
        mesh.near=false
      }
    }else if(kind==='beam'){
      for(const side of sides)part(side*w*.31,.11,0,.32,.37,d+.1,oxide);
      for(let i=0;i<3;i++){
        const h=.52+i*.45;
        for(let j=-1;j<=1;j++){
          const v=j*.56;
          part(0,h,v,w,.38,.08,oxide);
          for(const k of sides)part(0,h+k*.196,v,w,.062,.5,k<0?dark:'#72523d')
        }
      }
      hit(...at(0,.84,0),w,1.67,d,a)
    }else{
      const k=w*.5,profile=[[-d*.5,-.23],[-d*.5,.34],[-.16,.71],[-.16,1.1],[.16,1.1],[.16,.71],[d*.5,.34],[d*.5,-.23]];
      const Q=(u,i)=>at(u,profile[i][1],profile[i][0]);
      for(let i=0;i<7;i++)quad(Q(-k,i),Q(k,i),Q(k,i+1),Q(-k,i+1),['#777569','#a09985','#8d887e','#aea99a','#888679','#aaa390','#797466'][i]);
      for(const sign of sides){
        for(let j=0;j<7;j++)tri(at(sign*k,.35,0),Q(sign*k,j),Q(sign*k,j+1),'#77736c');
        mesh.near=true;
        for(const u of [-1,0,1])quad(at(u-.13,.74,.165*sign),at(u+.13,.74,.165*sign),at(u+.37,1.07,.165*sign),at(u+.11,1.07,.165*sign),'#4a4540');
        mesh.near=false
      }
      hit(...at(0,.11,0),w,.59,d,a);hit(...at(0,.72,0),w,.76,.44,a)
    }
  }
  mesh.near=before
}

function build(type,ctx){
  const {box,hit,land}=ctx;
  function plantUnit(x,z,spec){
    const [mesh,world]=bind(ctx,x,z);
    plant(mesh,world,spec)
  }
  function halls(list){
    // Bays of the original works are six metres wide. Keep the end arches open.
    for(const [x,z,w,d,h,id] of list){
      const hall={x:0,z:0,w,d,h},a=[];
      a[id]=hall;
      plantUnit(x,z,{halls:a});
    }
  }
  switch(type){
    case 'station':
      station(...bind(ctx,0,0,1.51,1.14));
      break;
    case 'radio':
      mast(...bind(ctx,0,0,.94,1));
      break;
    case 'elevator':
      elevator(...bind(ctx,-20.4,-15.88,1.38,.99));
      break;
    case 'hangars':
      for(const [x,z,w,d,id,yaw=0] of [[-32,-21,25,18,0],[0,11,19,24,1,PI/2],[32,-21,25,18,0],[-32,21,19,16,1]]){
        const [mesh,world]=bind(ctx,x,z,1,1.02);
        hangar(mesh,world,{x:0,z:0,w,d,yaw},id)
      }
      break;
    case 'works':
      if(ctx.site?.obstacles)scrapYard(ctx);
      halls([[-25,-22,30,21,11,0],[21,-22,42,21,9,1]]);
      break;
    case 'plant':
      if(ctx.site?.circuits)heatYard(ctx);
      for(const [i,x] of [-25,4].entries()){
        const towers=[];towers[i]={x:0,z:0,r:i?11.8:11.42,h:i?29:36,breach:0};
        plantUnit(x,-22,{towers});
        // Only a narrow inspection catwalk crosses the tall tower. Preserve
        // both open sides, the hollow throat and the broken spans below.
        if(!i){
          const y=land(x,-22)+36.19;
          box(x,y,-22,17.04,.38,2.4,'#615348');hit(x,y,-22,17.04,.38,2.4);
          for(const j of [-1,1]){
            for(let u=-8;u<=8;u+=2)box(x+u,y+.6,-22+j*1.1,.088,1.12,.088,'#7d5039');
            box(x,y+1.17,-22+j*1.1,16.3,.09,.09,'#443e36');
          }
        }
      }
      for(const [i,x] of [-36,-21,-6,9,24].entries()){
        const stacks=[];stacks[i]={x:0,z:0,h:[56,40,21,44,26][i],r:[3.1,2.05,1.47,2.62,1.35][i]};
        plantUnit(x,12,{stacks})
      }
      for(const [i,[x,z]] of [[33.2,-14],[39,-14],[39,-8]].entries()){
        const tanks=[];tanks[i]={x:0,z:0,r:2.24,h:[8,8,7.4][i]};
        plantUnit(x,z,{tanks})
      }
      halls([[-15,27,48,17,12,0],[21,27,18,17,9,1],[33,-26,18,16,9,1]]);
      break;
  }
}
G.VitokIndustry=build;
})(globalThis);
