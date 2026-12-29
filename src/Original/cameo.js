// Cinematic vehicle. Both meshes are drawn about the same local origin.
// The flash marker is a screen-effects anchor only.
(function(G){
'use strict';
const {sin,cos,PI}=Math,turn=2*PI;
const shade='#434b3a',paint='#6a7255',sage='#82886a',rubber='#242526',
      deep='#32332f',iron='#57584d',lip='#a19b83',mud='#655c49',black='#141817';
const flash=[0,2.185,5.91];
const sides=[-1,1],stripeScale=G.vehicleStripeScale;
function ring(n,pt){
  return Array.from({length:n},(_,i)=>pt(turn*i/n));
}
function join(m,a,b,color){
  for(let i=0;i<a.length;i++){
    const j=(i+1)%a.length;
    m.quad(a[i],a[j],b[j],b[i],typeof color==='string'?color:color[i%color.length]);
  }
}
function cap(m,r,color){
  for(let i=1;i<r.length-1;i++)m.tri(r[0],r[i],r[i+1],color);
}
function lid(m,x,y,z,r,h,color,n=12){
  const disc=(v,u)=>ring(n,a=>[x+sin(a)*u,v,z+cos(a)*u]);
  const top=disc(y+h,r*.95);
  join(m,disc(y,r),top,shade);cap(m,top,color);
}
function plate(m,x,y,z,w,h,color){
  m.quad([x-w/2,y-h/2,z],[x+w/2,y-h/2,z],[x+w/2,y+h/2,z],[x-w/2,y+h/2,z],color);
}
function tread(m,s){
  const p=(u,y,v)=>[u*s,y,v];
  const loop=[[.053,-2.36],[.145,-2.68],[.57,-3.07],[.82,-3.13],[1.16,-2.99],
              [1.16,2.91],[.91,3.124],[.56,3.07],[.11,2.6],[.053,2.4]];
  const strip=u=>loop.map(([y,z])=>p(u,y,z));
  const inside=strip(.922),outside=strip(1.63);
  cap(m,inside,rubber);cap(m,outside,black);join(m,inside,outside,deep);
  for(let i=0;i<loop.length;i++){
    if(i===4)continue;
    const [y,z]=loop[i],[Y,Z]=loop[(i+1)%loop.length];
    const l=Math.hypot(Y-y,Z-z),ny=(Z-z)/l,nz=-(Y-y)/l;
    const n=Math.ceil(l/.179);
    for(let k=0;k<n;k++){
      const point=(u,t,r)=>p(u,y+ny*r+(Y-y)*(k+t)/n,z+nz*r+(Z-z)*(k+t)/n);
      const color=k%4===1?mud:k%4===2?iron:'#514c42';
      m.quad(point(1.638,.06,.034),point(1.638,.94,.034),point(1.638,.94,-.081),point(1.638,.06,-.081),color);
      if(i===9)continue;
      for(const sign of sides){
        const edge=1.28+sign*.358;
        m.quad(point(1.28,.13,.033),point(edge,.33,.033),point(edge,.89,.033),point(1.28,.68,.033),color);
        m.quad(point(1.28,.13,.033),point(edge,.33,.033),point(edge,.33,0),point(1.28,.13,0),rubber);
      }
    }
  }
  for(let i=0;i<8;i++){
    const raised=!i||i===7,z=raised?(i?2.708:-2.708):(i-3.5)*.803;
    const y=raised?.734:.499,r=raised?.318:.383;
    m.wheel?.(y,z,r,1.29);
    const disc=(u,w)=>ring(12,a=>p(u,y+cos(a)*r*w,z+sin(a)*r*w));
    const a=disc(1.673,1),b=disc(1.682,.786),c=disc(1.65,.585);
    join(m,a,b,deep);join(m,b,c,[iron,shade,paint,shade]);cap(m,c,shade);
    cap(m,disc(1.686,.305),i%2?paint:iron);
    for(let j=0;j<5;j++){
      const t=turn*j/5;
      const v=z+sin(t)*r*.455,u=y+cos(t)*r*.455;
      m.quad(p(1.656,u+.036,v),p(1.656,u,v+.036),p(1.656,u-.036,v),p(1.656,u,v-.036),black);
    }
    m.wheel?.();
  }
  // Faceted side sheets and chipped lower edges.
  m.box(...p(1.312,1.228,0),.81,.16,6.31,shade);
  for(let k=0;k<8;k++){
    const z=(k-3.5)*.745,base=k%3===2?.7:k===0?.81:.768;
    const q=(x,y,v)=>p(x,y,z+v);
    m.quad(q(1.704,1.245,-.366),q(1.704,1.245,.366),q(1.725,base,.364),q(1.713,base+.058,-.359),k===2?iron:shade);
    m.box(...p(1.683,1.196,z),.11,.326,.719,k%3?paint:sage);
    m.flat(s*1.336,1.319,z,.586,.695,k%3?paint:'#777b63');
    for(const edge of sides){
      const v=.227*edge;
      m.quad(q(1.739,1.237,v-.038),q(1.739,1.237,v+.038),q(1.739,1.315,v+.038),q(1.739,1.315,v-.038),iron);
      m.flat(s*1.316,1.327,z+v,.392,.038,shade);
    }
  }
  // Curled edges at both ends leave the bands visible.
  for(const d of sides){
    const layers=[[2.98,1.393],[3.137,1.352],[3.29,1.26],[3.354,1.106]];
    const a=(i,u,h=0)=>p(u,layers[i][1]+h,layers[i][0]*d);
    for(let k=1;k<layers.length;k++){
      m.quad(a(k-1,.918),a(k-1,1.705),a(k,1.705),a(k,.918),k===1?sage:paint);
      m.quad(a(k-1,1.705),a(k,1.705),a(k,1.705,-.113),a(k-1,1.705,-.091),shade);
    }
    m.quad(a(3,.918),a(3,1.705),a(3,1.705,-.054),a(3,.918,-.054),iron);
  }
}
function hull(m,marks){
  const side=[[-3.224,.724,.958],[-3.293,1.29,1.024],[-2.881,1.456,1.024],
              [1.543,1.456,1.024],[3.32,.964,.948],[2.537,.464,.88],[-2.9,.464,.875]];
  const strip=s=>side.map(([z,y,w])=>[w*s,y,z]);
  const a=strip(1),b=strip(-1);
  join(m,a,b,[shade,iron,paint,paint,shade,deep,shade]);cap(m,a,deep);cap(m,b,deep);
  for(const s of sides){
    const deck=(u,v,h=0)=>[s*u,1.456-.492*(v-1.543)/(3.32-1.543)+h,v];
    const patch=(u,x,v,z,h,c)=>m.quad(deck(u,v,h),deck(x,v,h),deck(x,z,h),deck(u,z,h),c);
    patch(.02,.817,1.605,3.171,.018,shade);
    for(let j=0;j<3;j++){
      const t=1.66+j*.467;
      patch(.044,.789,t,t+.418,.034,j===1?sage:paint);
      for(const k of [.1,.725])patch(k-.026,k+.026,t+.31,t+.38,.044,iron);
    }
    m.box(s*.637,1.108,3.004,.34,.252,.308,shade);
    plate(m,s*.637,1.117,3.165,.273,.197,rubber);
    plate(m,s*.637,1.115,3.176,.199,.104,'#d0c595');
    m.box(s*.637,1.272,3.034,.413,.041,.395,paint);
    for(const k of sides)m.box(s*.637+k*.17,1.12,3.168,.034,.276,.047,iron);
    m.box(s*.592,.94,3.314,.521,.096,.073,shade);
    for(let i=0;i<3;i++)plate(m,s*(.184+.26*i),.873,3.198,.116,.097,iron);
    // Louvered back deck and cool grey rails.
    m.flat(s*.52,1.467,-2.22,.904,1.184,deep);
    for(let j=0;j<10;j++)m.flat(s*.52,1.479,-2.742+j*.115,.826,.074,iron);
    for(const u of [.25,.72])m.flat(s*u,1.486,-2.22,.03,1.143,paint);
    m.box(s*1.26,1.384,-2.285,.537,.143,1.34,shade);
    for(let j=0;j<9;j++)m.flat(s*1.26,1.463,-2.81+j*.128,.446,.052,deep);
    plate(m,s*.927,1.167,-3.302,.152,.108,'#8a3928');
    m.box(s*1.09,.807,-3.124,.406,.39,.095,deep);
  }
  m.box(0,1.059,-3.258,1.538,.484,.154,shade);
  for(const x of marks)plate(m,x,.987,-3.346,.276*stripeScale,.438,'#ffffff');
}
// The upper silhouette is shaped by stepped rings and an uneven fringe
// of overlapping panels. The two versions differ only in the painted bands.
function shell(m,marks){
  const plane=(a,y,w,d)=>[sin(a)*w,y,cos(a)*d];
  const rim=(y,w,d)=>ring(24,a=>plane(a,y,w,d));
  const rings=[[1.493,.949,1.071],[1.609,1.194,1.295],[1.852,1.348,1.474],[2.173,1.146,1.226],
               [2.361,.897,.86],[2.421,.787,.707]].map(p=>rim(...p));
  const colors=[deep,shade,[paint,shade,paint,paint],[paint,sage,paint],sage];
  for(let j=0;j<rings.length-1;j++)join(m,rings[j],rings[j+1],colors[j]);
  cap(m,rings[5],paint);
  lid(m,0,1.441,0,1.149,.104,iron,20);
  for(const s of sides){
    for(let k=0;k<6;k++){
      const a=s*(.306+k*.255),b=a+s*.219;
      const at=(u,h,deep)=>plane(u,1.958+h,1.567-deep,1.738-deep);
      const p=[at(a,0,0),at(b,0,0),at(b,.251,.516),at(a,.251,.516)];
      const q=p.map(([x,y,z])=>[x*.99,y-.147,z*.99]);
      join(m,q,p,[shade,deep,shade,iron]);m.quad(...p,k===2?sage:k===4?shade:'#737b60');
    }
    const a=s*1.17;
    m.box(a,1.863,-.671,.402,.427,.871,shade,-s*.272);
    m.box(a,2.08,-.671,.421,.058,.903,paint,-s*.272);
    m.box(s*.914,2.231,-.818,.391,.261,.57,paint,-s*.351);
    m.box(s*.914,2.327,-.818,.415,.088,.614,shade,-s*.351);
    m.box(s*.529,2.004,-1.262,.977,.433,.531,paint);
    m.box(s*.529,2.241,-1.262,.998,.054,.569,shade);
    for(const j of sides)plate(m,s*.529+j*.276,2.013,-1.538,.082,.376,iron);
    lid(m,s*.535,2.367,-.168,.316,.092,deep);
    lid(m,s*.535,2.45,-.168,.277,.067,sage);
    m.box(s*.535,2.544,-.176,.212,.064,.071,iron);
    m.box(s*.468,2.35,.607,.392,.168,.303,shade);
    plate(m,s*.468,2.369,.767,.314,.087,'#29393e');
    m.box(s*.468,2.45,.607,.429,.044,.336,paint);
  }
  for(const x of marks){
    m.flat(x,2.428,.084,.2056*stripeScale,1.047,'#ffffff');
    m.flat(x,2.281,-1.239,.2088*stripeScale,.548,'#ffffff');
    plate(m,x,2.014,-1.541,.2088*stripeScale,.401,'#ffffff');
  }
  // Small asymmetric silhouette details for distant views.
  m.box(.788,2.361,-.664,.276,.438,.228,shade);
  m.box(.783,2.547,-.675,.31,.149,.27,paint);
  m.box(-.728,2.615,-.627,.038,.363,.042,deep);
  const contour=[[1.14,.309],[1.545,.309],[1.775,.179],[1.922,.141],[2.831,.125],
    [2.9,.157],[3.65,.137],[3.72,.103],[5.16,.093],[5.2,.121],[5.32,.121],[5.37,.091],[5.88,.087]];
  const point=(z,r)=>ring(10,a=>[sin(a)*r,1.911+.0464*z+cos(a)*r,z]);
  const lines=contour.map(p=>point(...p));
  for(let i=1;i<lines.length;i++)join(m,lines[i-1],lines[i],i===1?shade:i%3===0?iron:paint);
  const center=point(5.883,.062);
  join(m,lines[lines.length-1],center,iron);cap(m,center,black);
}
// Weathered cast rims, scraped paint, straps and folded edges are
// cosmetic. Keep the low detail meshes and animation pivots identical.
function finish(base,top){
  for(const s of sides){
    const p=(u,y,v)=>[u*s,y,v];
    for(let i=0;i<8;i++){
      const high=!i||i===7,z=high?(i?2.708:-2.708):(i-3.5)*.803;
      const y=high?.734:.499,r=high?.318:.383;
      base.wheel?.(y,z,r,1.29);
      const at=(a,k,d)=>p(d,y+r*k*cos(a),z+r*k*sin(a));
      for(let j=0;j<12;j++){
        const a=j*PI/6,b=a+PI/6;
        base.quad(at(a,.787,1.687),at(b,.787,1.687),at(b,.692,1.679),at(a,.692,1.679),
          (i+j)%3?'#646554':'#776750');
        if(j%2)base.tri(at(a,.944,1.683),at(b,.952,1.683),at(a+.264,.841,1.683),
          (i+j)%5?'#48453a':'#615342');
      }
      cap(base,ring(8,a=>at(a,.176,1.698)),deep);
      cap(base,ring(8,a=>at(a,.126,1.702)),iron);
      base.wheel?.();
      const v=(i-3.5)*.745;
      const lip=(k,y)=>p(1.738,y,v+k);
      for(const d of sides){
        const z=d*.248;
        base.quad(lip(z-.029,1.119),lip(z+.028,1.119),
          lip(z+.029,1.328),lip(z-.029,1.328),shade);
        base.flat(s*1.382,1.335,v+z,.405,.064,iron);
        base.flat(s*1.376,1.339,v+z,.341,.036,deep);
      }
      for(let j=0;j<7;j++){
        const k=-.31+j*.09;
        base.tri(lip(k,.91),lip(k+.078,.93),lip(k+.017,.972+.159*Math.abs(sin(j*2.7+i*19))),j%3?'#5c5444':'#736451');
      }
      base.quad(lip(-.345,1.016),lip(.352,1.016),lip(.336,1.043),lip(-.326,1.047),iron);
    }
    const bar=(a,b,w=.043,c=iron)=>base.beam(...a,...b,w,c);
    const a=p(1.298,1.477,-2.678),b=p(1.316,1.595,-2.641);
    const c=p(1.319,1.595,-1.944),d=p(1.296,1.477,-1.895);
    bar(a,b);bar(b,c);bar(c,d);
    for(let j=0;j<10;j++){
      const z=-2.774+.122*j;
      base.flat(s*.564,1.493,z,.608,.034,j%3?iron:'#777463');
    }
    for(const z of [-2.793,-1.849]){
      base.box(s*1.317,1.443,z,.682,.043,.09,iron);
      base.flat(s*1.314,1.471,z,.532,.021,deep);
    }
    bar(p(.815,1.307,2.104),p(.837,1.188,2.661),.041,iron);
    for(const d of sides){
      const x=.52*s+d*.32;
      top.box(x,2.254,-1.263,.059,.047,.527,iron);
      plate(top,x,2.048,-1.556,.058,.381,shade);
      plate(top,x,2.077,-1.562,.037,.087,lip);
    }
    const x=s*1.338;
    top.beam(x,1.911,-.981,x,2.136,-.924,.042,iron);
    top.beam(x,2.136,-.924,x,2.14,-.419,.042,iron);
    top.beam(x,2.14,-.419,x,1.926,-.342,.042,iron);
    for(let j=0;j<6;j++){
      const a=s*(.306+j*.255),b=a+s*.219;
      const q=(t,r)=>[sin(t)*(1.57-r),1.969+.484*r,cos(t)*(1.747-r)];
      top.quad(q(a,.041),q(b,.041),q(b,.073),q(a,.073),iron);
      top.tri(q(a,.122),q(a+s*.039,.224),q(b,.156),j%3?'#857858':sage);
      top.quad(q(a+s*.067,.292),q(a+s*.143,.291),q(a+s*.132,.356),q(a+s*.066,.362),shade);
    }
    plate(top,s*.468,2.387,.773,.207,.026,'#697778');
  }
}
function build(base,top,friendly,detail=true){
  const marks=G.vehicleMarks(friendly,.243);
  base.flat(0,.026,0,3.06,5.917,'#393632');
  base.flat(0,.033,0,2.459,5.56,'#252621');
  for(const s of sides)tread(base,s);
  hull(base,marks);shell(top,marks);
  if(detail)finish(base,top);
}
G.Cameo={build,flash};
})(window);

