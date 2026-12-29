// An old passenger stop on the west siding. Station coordinates run along
// the track (+x) and towards the town (+z). The railway falls to the east.
(function(G){
'use strict';
const {sin,cos,atan,atan2,PI,hypot}=Math;
const iron='#434844',tar='#34302e',dark='#292927',slate='#536260',copper='#60726a';
const plaster='#bd9a69',cornice='#d6ccb4',stone='#918979',red='#88503f',oak='#80644b';
const name='Вокзал',platform='Перрон';
const x=-274.6,z=-214-.035*x,yaw=atan(.035),c=cos(yaw),s=sin(yaw);
function reserved(X,Z,r=0){
  const u=(X-x)*c-(Z-z)*s,v=(Z-z)*c+(X-x)*s;
  return v>=7.75-r&&v<22+r&&Math.abs(u)<(v<13?20.5:9.55)+r;
}
function build(m,world,surface){
  const local=(u,y,v)=>[x+c*u+s*v,y,z+c*v-s*u];
  const base=1.69;
  const p=(u,y,v)=>{
    const a=local(u,y,v);a[1]+=base-Terrain.level(a[0],a[2]);return a;
  };
  const beam=(a,b,w,col)=>m.beam(...p(...a),...p(...b),w,col);
  const solid=(u,y,v,w,h,d,label)=>world.solid(...p(u,y,v),w,h,d,label,yaw);
  function block(u,y,v,w,h,d,col,label){
    const row=h=>[p(u-w/2,h,v-d/2),p(u+w/2,h,v-d/2),p(u+w/2,h,v+d/2),p(u-w/2,h,v+d/2)];
    m.prism(row(y-h/2),row(y+h/2),col);
    if(label)solid(u,y,v,w,h,d,label);
  }
  const face=(u,y,v,w,h,col)=>m.quad(p(u-w/2,y-h/2,v),p(u+w/2,y-h/2,v),p(u+w/2,y+h/2,v),p(u-w/2,y+h/2,v),col);
  const sides=[-1,1];
  // The concrete platform follows the line, but the hall and the clock
  // have a single level datum. Short steps absorb the difference.
  const deck=u=>-.28-.036*u;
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
      addBuilding.fragments(m,world,local(7.5,0,22.6),yaw,'#99765c',red,copper,'brick');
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
  const glyphs=[[6,5,6,5,6],[9,9,11,13,9],[7,2,2,2,2],[7,5,5,5,7],[5,5,6,5,5]];
  let left=11.2;
  for(let i=0;i<5;i++){
    const N=i===1?4:3;
    for(let j=0;j<5;j++)for(let n=0;n<N;n++)if(glyphs[i][j]&(1<<(N-1-n)))
      face(left+.155*n,bh+.134*(2-j),10.57,.156,.135,(i*j+n)%7?cornice:stone);
    left+=(N+2)*.155;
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
  const eye=p(8.35,8.48,-6.14);
  const target=p(0,3.25,13.2),dx=target[0]-eye[0],dz=target[2]-eye[2];
  const view={pos:{x:eye[0],y:eye[1],z:eye[2]},yaw:atan2(dx,dz),pitch:atan2(3.25-8.48,hypot(dx,dz))};
  world.station={x,z,yaw,view,platform:{x:p(0,0,9.4)[0],z:p(0,0,9.4)[2]},hall:{x:p(0,0,17)[0],z:p(0,0,17)[2]}};
}
G.Station={build,reserved};
})(window);
