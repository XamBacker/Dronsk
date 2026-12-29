// Charred variants retain each vehicle’s footprint, axle spacing and silhouette.
(function(G){
'use strict';
// The same local mesh serves as a welded shape on the static model and a
// separate tumbling prop. It is centred over its footprint with y=0 at the base.
const heights=[1.54,1.71,1.90,2.52,2.82,2.12,2.29,2.35];
const sizes=G.vehicleSize.slice(0,8).map(([w,,l],i)=>[w,heights[i],l]);
sizes[8]=[3.8,3.55,10.6];
const sides=[-1,1],{sin,cos,PI}=Math;
const black='#1e1b19',iron='#3e3936',tin='#868078',edge='#a19380',rust='#9a5533',
      scale='#6a412d',cinder='#292825',ash='#625c53',rim='#776050',enamel='#525340';
const deck=1.414;
function join(m,a,b,colors){
  for(let i=0;i<a.length;i++){
    const j=(i+1)%a.length;
    m.quad(a[i],a[j],b[j],b[i],colors[i%colors.length]);
  }
}
function cap(m,a,col){
  for(let i=2;i<a.length;i++)m.tri(a[0],a[i-1],a[i],col);
}
function ring(x,y,z,w,d,n=10){
  return Array.from({length:n},(_,i)=>[x+w*sin(2*PI*i/n),y,z+d*cos(2*PI*i/n)]);
}
function clipped(y,w,a,b,r){
  return [[-w+r,y,a],[w-r,y,a],[w,y,a+r],[w,y,b-r],
          [w-r,y,b],[-w+r,y,b],[-w,y,b-r],[-w,y,a+r]];
}
function top(m,type,base=0){
  const round=type===7;
  const h=heights[type]-deck;
  // A low rounded dome or a much flatter, angular cab. The charred edges
  // are intentionally uneven so the inverted version has a visible break.
  const tiers=round?
    [[0,1.04,1.09],[.108,1.29,1.39],[.357,1.357,1.463],[.657,1.124,1.18],[.81,.77,.71]]
      .map(([y,w,d])=>ring(0,base+y,0,w,d,14)):
    [[0,1.136,-1.30,2.13,.321],[.154,1.194,-1.253,1.927,.39],
      [.585,1.098,-1.039,1.602,.342],[.746,.924,-.98,1.42,.251]]
      .map(([y,w,a,b,r])=>clipped(base+y,w,a,b,r));
  for(let k=0;k<tiers.length;k++){
    const row=tiers[k];
    if(k)for(const [i,p] of row.entries())p[1]-=.043*(1+sin(i*1.418+.1*k))*(p[0]>.4?.99:.3);
    if(k)join(m,tiers[k-1],row,k<2?[iron,scale,cinder]:[ash,enamel,iron,rim,scale,iron]);
  }
  cap(m,tiers[0],cinder);
  const ceiling=tiers[tiers.length-1];
  const inner=ceiling.map(([x,y,z])=>[x*.57-.17,y-.033+.049*sin(z*27+x*66),z*.49]);
  join(m,ceiling,inner,[iron,scale,ash,tin,scale]);
  const throat=inner.map(([x,y,z])=>[x,base+.397,z]);
  join(m,inner,throat,[black,cinder,iron]);cap(m,throat,black);
  const lip=ring(.492,base+h-.066,-.26,.251,.236,8);
  join(m,lip,ring(.49,base+h,-.257,.206,.212,8),[rim,iron]);cap(m,lip,black);
  for(const s of sides){
    if(round){
      // Missing chunks in the fringe and a broken silhouette on one side.
      for(let j=0;j<5;j++){
        if(s<0&&(j===2||j===3))continue;
        const p=(u,v)=>[s*(1.495-v*.43)*sin(u),base+.388+v*.266+.045*sin(j*4), (1.65-v*.478)*cos(u)];
        const a=.317+.298*j,b=a+.257;
        m.quad(p(a,0),p(b,0),p(b,1),p(a,1),j===3?iron:j%2?rim:enamel);
        m.quad(p(a,0),p(b,0),p(b,-.34),p(a,-.34),scale);
      }
      m.box(s*.48,base+.446,-1.229,.921,.387,.58,s>0?enamel:iron);
      for(let i=0;i<5;i++)m.flat(s*.548,base+.645,-1.446+i*.107,.701,.054,i%2?black:rim);
      m.box(s*1.214,base+.365,-.553,.386,.267,.781,scale,-.25*s);
    }else{
      const p=(v,t)=>[s*(1.211-.087*t),base+.143+t*.375,v];
      for(let i=0;i<3;i++){
        const a=-.713+i*.643,b=a+.55;
        m.quad(p(a,.19),p(b,.19),p(b-.04,.82),p(a+.03,.82),black);
        m.quad(p(a,.18),p(b,.18),p(b,.27),p(a,.27),i%2?iron:rim);
        if(i!==1)m.tri(p(a,.69),p(b,.67),p(a-.03,.82),tin);
      }
      m.box(s*.471,base+.553,1.499,.735,.095,.33,iron);
      for(let i=0;i<6;i++)m.quad([s*.079,base+.196+i*.056,-1.303+i*.02],
        [s*.844,base+.19+i*.056,-1.303+i*.02],[s*.844,base+.222+i*.056,-1.301+i*.02],
        [s*.079,base+.224+i*.056,-1.301+i*.02],i%2?cinder:rim);
    }
  }
  if(round){
    const stub=(z,r,y)=>Array.from({length:7},(_,i)=>[r*cos(i*2*PI/7),base+y+r*sin(i*2*PI/7),z]);
    const a=stub(1.11,.255,.387),b=stub(1.61,.189,.336),c=stub(1.84,.128,.296);
    join(m,a,b,[iron,scale]);join(m,b,c,[iron,ash]);cap(m,c,black);
  }
  if(base===0)cap(m,ring(0,-.013,0,.962,.993,12),black);
}
function build(m,type,detached=false,ground=true){
  const [width,H,length]=sizes[type],side=width/2,end=length/2;
  const truck=type===3||type===4,van=type===2,carrier=type===5,tracked=type===6||type===7;
  const oxide=[rust,'#7f482d','#895134','#83452a','#874f34','#704431','#664333','#635146'][type];
  // Fixed local pattern. No calls to the session RNG while rendering.
  let seed=5981+type*387;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const mid=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k);
  // Folded angle sections for thin exposed ribs. Two perpendicular faces
  // make the members visible edge-on with little mesh overhead.
  function rib(a,b,w,col=ash){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
    const axis=Math.abs(dy)>Math.hypot(dx,dz)?1:Math.abs(dx)>Math.abs(dz)?0:2;
    for(const i of [1,2]){
      const u=(axis+i)%3,p=(a,d)=>{const v=a.slice();v[u]+=w*d;return v;};
      m.quad(p(a,-.5),p(a,.5),p(b,.5),p(b,-.5),i===1?col:iron);
    }
  }
  // Each band shares its exact perimeter with its neighbour. This avoids
  // coplanar layers when a slanted road is viewed almost edge-on.
  function scorch(){
    let prev;
    for(const [k,col] of [[.84,black],[1.26,'#403831'],[1.45,'#52483c']]){
      const row=[];
      for(let j=0;j<12;j++){
        const a=PI*j/6,e=t=>Math.sign(t)*Math.pow(Math.abs(t),.67);
        const r=k+(random()-.5)*.215;
        row.push([side*r*e(cos(a)),.025,end*(.91*r)*e(sin(a))]);
      }
      for(let i=0;i<12;i++){
        const j=(i+1)%12;
        if(prev)m.quad(prev[i],prev[j],row[j],row[i],i%4?col:'#3a3530');
        else m.tri([0,.025,0],row[i],row[j],col);
      }
      prev=row;
    }
    for(let i=0;i<10;i++){
      const a=i*2.39+type*.76,r=1.05+random()*.61,x=side*r*cos(a),z=end*r*sin(a),d=.056+random()*.16;
      const apex=[x,.049+d*.38,z],p=[x-d,.026,z+.07],q=[x+d*.66,.026,z-.074],t=[x+d,.03,z+.065];
      m.tri(p,apex,q,i%2?iron:scale);m.tri(q,apex,t,i%3?cinder:rim);m.tri(p,apex,t,ash);
    }
  }
  // The rubber is gone. Exposed steel rims have a rolled lip, a recessed
  // centre and small negative spaces. Some rims have buckled sideways.
  function wheel(s,z,r,lean){
    const n=type>=3?8:10,outer=side-.061,y=r+.022;
    const p=(j,k,d)=>{
      const a=2*PI*j/n,u=r*k*cos(a);
      return [s*(outer+d+lean*u),y+u,z+r*k*sin(a)];
    };
    for(let i=0;i<n;i++){
      const a=p(i,1,0),b=p(i+1,1,0);
      m.quad(a,b,p(i+1,1,-r*.95),p(i,1,-r*.95),i%4===0?scale:iron);
      m.quad(a,b,p(i+1,.78,-.032),p(i,.78,-.032),i%3?rim:tin);
      m.tri(p(i,.78,-.032),p(i+1,.78,-.032),p(0,0,.011),i%2?scale:ash);
      if(i%2===0){
        m.tri(p(i,.67,-.017),p(i+.83,.67,-.017),p(i+.43,.33,.004),black);
        m.tri(p(i,.26,.018),p(i+2,.26,.018),p(0,0,.034),cinder);
      }
    }
  }
  function wheels(axles,r){
    for(const [i,z] of axles.entries()){
      m.box(0,r+.04,z,width-r*.85,r*.56,r*.48,black);
      for(const s of sides){
        const bent=(i+type+s)%3===0;
        wheel(s,z,r,bent?-.3:.06);
        const arch=(j,u,k=0)=>{
          const a=j*PI/6;
          return [s*(side+u),r+.028+cos(a)*(r*1.53+k),z+sin(a)*(r*1.66+k)];
        };
        for(let j=-3;j<3;j++){
          if((bent&&j===-2)||(carrier&&j%3===0))continue;
          m.quad(arch(j,-.01),arch(j+1,-.01),arch(j+1,-.34),arch(j,-.34),j%3?iron:scale);
          if(!carrier)m.quad(arch(j,-.01),arch(j+1,-.01),arch(j+1,.014,.068),arch(j,.014,.068),j%3?rim:ash);
        }
      }
    }
    m.box(0,r+.11,0,(side-r)*1.95,.22,length-.48,cinder);
  }
  // A hollow shell, missing glass, torn open roof and crumpled door. Upper
  // and lower window corners are paired even on the sunken side.
  function cabin(x,back,front,base,sill,rake,bays){
    const len=front-back,span=len/bays;
    const low=(s,j)=>[s*x,sill+.04*sin(type+3*j+s),back+span*j];
    const high=(s,j)=>[s*(x-.116)+.075,H-.045-(s<0?.12:.008)-(.12+.053*(type%3))*sin(PI*j/bays),
      back+.09+(len-rake-.09)*j/bays];
    m.box(0,base-.035,(front+back)/2,x*1.98,.11,len,iron);
    for(const s of sides){
      const a=low(s,0),b=low(s,bays),c=high(s,0),d=high(s,bays);
      for(let j=0;j<=bays;j++){
        const bottom=low(s,j),top=high(s,j),strength=j===0||j===bays?.113:.067;
        if(!(j===1&&s<0&&bays>2))rib(bottom,top,strength,j%2?ash:oxide);
        if(j===bays)break;
        const next=low(s,j+1),far=high(s,j+1);
        rib(top,far,.075,ash);
        rib([s*x,base+.075,bottom[2]],[s*x,base+.075,next[2]],.087,oxide);
        const open=j===bays-1&&s===(type%2?1:-1);
        const b0=[s*x,base+.058,bottom[2]],b1=[s*x,base+.052,next[2]];
        const q=[s*(x+(open?.46:0)),sill-(open?.126:0),bottom[2]+(open?.154:0)];
        if(open){
          b0[0]+=s*.43;b0[2]+=.154;b0[1]-=.078;
          const bent=[q[0]+s*.02,q[1]+.28,q[2]+.03];
          rib(q,bent,.048,rust);rib(bent,[bent[0]-s*.09,bent[1]-.093,bent[2]+.253],.043,ash);
        }
        m.quad(b0,b1,next,q,j%2?scale:oxide);
        rib(q,next,.055,tin);
        rib(b0,q,.04,iron);
        const dent=mid(b0,next,.3+random()*.35);dent[0]+=s*.03;
        m.tri(mid(q,b0,.17+random()*.4),mid(b0,b1,.32),dent,j%2?scale:iron);
        m.tri(mid(b1,b0,.14+random()*.28),mid(b1,next,.1),dent,j%3?iron:scale);
        const lip=mid(q,next,.25);
        lip[1]-=.08;lip[0]+=s*.022;
        rib(lip,[lip[0],lip[1],lip[2]+.127],.036,cinder);
      }
      // Scorched seat back and a leaning cross member, visible through the roof.
      const z=front-Math.min(.95,len*.61);
      const seat=(u,h)=>[s*x*u,base+h*(sill-base+.096),z-h*.13];
      m.quad(seat(.12,0),seat(.78,0),seat(.74,.97),seat(.19,1),cinder);
      rib(seat(.19,1),seat(.74,.97),.056,rim);
      const A=s<0?a:b,B=s<0?low(1,0):low(-1,bays),C=s<0?c:d,D=s<0?high(1,0):high(-1,bays);
      m.quad([A[0],base,A[2]],[B[0],base,B[2]],B,A,iron);
      rib(A,B,.066,ash);rib(C,D,.081,rim);
      if(van||truck)rib(mid(A,B,.51),mid(C,D,.51),.052,iron);
      for(let j=0;j<bays;j++){
        const l=high(s,j),r=high(s,j+1);
        const q=mid(l,high(-s,j),.1+random()*.23),t=mid(r,high(-s,j+1),.16+random()*.13);
        q[1]-=random()*.136;t[1]+=.043;
        m.quad(l,r,t,q,j%2?ash:oxide);
        const fold=mid(q,t,.67);
        fold[0]-=.138*s;fold[1]-=.14;
        m.tri(q,t,fold,tin);
      }
    }
    const l=high(-1,0),r=high(1,0),a=high(-1,bays),b=high(1,bays);
    m.quad(l,r,mid(r,b,.362),mid(l,a,.207),ash);
    const bend=mid(a,b,.44);bend[1]-=.135;bend[2]-=.18;
    m.tri(a,b,bend,scale);
    if(bays>1)rib(high(-1,1),high(1,1),.07,iron);
  }
  function nose(x,back,base,h){
    const front=end-.129,top=h-.158;
    const p=(s,k)=>[s*x,h-.158*k,back+(front-back)*k];
    const hinge=[x*.18,h-.22,back+.44*(front-back)];
    for(const s of sides){
      const a=p(s,0),b=p(s,1);
      const midFront=[s*x*(s>0?.42:.19),top+(s>0?.128:-.16),front-.124];
      m.quad(a,b,midFront,hinge,s>0?oxide:scale);
      const fold=mid(hinge,midFront,.57);
      fold[0]-=s*.09;fold[1]+=.09;
      m.tri(hinge,midFront,fold,s>0?rim:ash);
      rib(b,midFront,.046,rim);
      m.quad(a,b,[b[0],base,front],[a[0],base,back],scale);
      rib(a,b,.042,tin);
      const lip=side-.062;
      m.quad(p(s,.066),p(s,.954),[s*lip,top-.23,front],[s*lip,h-.18,back],iron);
      rib([s*lip,top-.23,front],[s*lip,h-.18,back],.071,oxide);
      m.box(s*x*.812,(base+top)/2,front,.25,.168,.04,cinder);
    }
    m.quad([-x,base,front],[x,base,front],p(1,1),p(-1,1),black);
    m.quad([-x,base+.04,back],[x,base+.04,back],[x,base+.04,front],[-x,base+.04,front],black);
    m.tri(p(-1,0),p(1,0),hinge,scale);
    const floor=mid(hinge,[0,base,front],.82);
    m.tri(p(-1,1),p(1,1),floor,cinder);
    m.box(0,base+.14,front-(front-back)*.48,x*1.1,.195,(front-back)*.67,iron);
    for(let j=-4;j<=4;j++){
      if(j===2)continue;
      if(type<2){
        const y=base+(top-base)*(.5+j*.108);
        rib([-x*.66,y,front+.018],[x*.69,y+.008*sin(j),front+.028],.036,j%3?iron:ash);
        continue;
      }
      const x0=j*x*.134;
      rib([x0,base,front+.029],[x0+.025,top-(j===1?.146:.039),front+.021],.036,j%3?rim:ash);
    }
    rib([-side+.08,base-.111,front+.06],[side-.08,base+.041,front+.032],.144,ash);
  }
  function bed(x,back,front,y){
    const n=truck?5:3,len=front-back,h=truck?.641:.35;
    m.box(0,y-.078,(front+back)/2,2*x,.152,len,iron);
    for(let i=-4;i<=4;i++)m.flat(i*x*.204,y+.009,(front+back)/2,x*.175,len*.954,i%3?cinder:scale);
    for(const s of sides)m.box(s*x*.68,y-.264,(front+back)/2,.144,.235,len-.07,cinder);
    for(const s of sides){
      let prev;
      for(let i=0;i<=n;i++){
        const z=back+len*i/n,lean=sin(i*4+s)*.093;
        const a=[s*x,y,z],b=[s*(x+lean),y+h*(.68+random()*.33),z+.023];
        rib(a,b,.069,ash);
        if(prev){
          const [l,r]=prev;
          m.quad(l,a,mid(a,b,.41),mid(l,r,.41),i%2?scale:iron);
          if(i!==2 && !(s<0&&i===4))m.quad(mid(l,r,.46),mid(a,b,.46),b,r,i%2?oxide:ash);
          else m.tri(mid(l,r,.46),r,mid(a,b,.325),scale);
          if(i!==2)rib(b,r,.043,rim);
        }
        prev=[a,b];
      }
    }
    // A fallen tailgate and a buckled front bulkhead.
    m.quad([-x,y,back],[x,y,back],[x-.046,y-.52*h,back-.11],[-x+.06,y-.941*h,back-.071],scale);
    m.quad([-x,y,front],[x,y,front],[x,y+h,front],[-x,y+h*.94,front],iron);
    if(type===4){
      for(const i of [0,1,3,5]){
        const v=back+len*i/n,d=(i===1?.468:.066),p=(u,k,t)=>[u*x,H-.058-k*d,t+v];
        let last;
        for(const s of sides){
          const a=[s*x,y+.242,v],b=p(s,1.32,-d*.41),c=p(s*.706,1.05,-d*.39);
          rib(a,b,.059,scale);rib(b,c,.061,tin);
          if(i===3&&s===1)rib(c,[.377,H-.356,v-.234],.062,ash);
          if(i===3||i===5)m.tri(a,b,[s*x,y+.395,v-.489],iron);
          if(last&&i!==3)rib(last,c,.05,ash);
          last=c;
        }
      }
    }
  }
  function tracks(){
    const round=type===7;
    const row=[[.034,-2.62],[.27,-3.04],[.65,-3.25],[1.08,-2.87],
      [1.01,-1.23],[.88,.17],[1.08,2.68],[.57,3.17],[.225,2.92],[.034,2.5]];
    for(const s of sides){
      const at=(i,x)=>[s*x,...row[i]];
      for(let i=0;i<row.length;i++){
        const j=(i+1)%row.length;
        m.quad(at(i,.928),at(i,1.701),at(j,1.701),at(j,.928),i%2?iron:cinder);
        if(i&&j)m.tri(at(0,1.603),at(i,1.603),at(j,1.603),black);
      }
      const n=round?8:7;
      for(let j=0;j<n;j++){
        const high=round&&(!j||j===7),radius=high?.303:round?.367:.398;
        const z=high?(j?2.708:-2.708):round?(j-3.5)*.803:(j-3)*.863;
        const y=high?.71:.487+(j===2&&s>0?-.078:0);
        const pt=(i,r,x)=>[s*x,y+cos(i*PI*.25)*r*radius,z+sin(i*PI*.25)*r*radius];
        for(let i=0;i<8;i++){
          m.quad(pt(i,1,1.694),pt(i+1,1,1.694),pt(i+1,.75,1.673),pt(i,.75,1.673),i%3?rim:scale);
          m.tri(pt(i,.75,1.673),pt(i+1,.75,1.673),pt(0,0,1.72),iron);
          if(i%2===0)m.tri(pt(i,.341,1.74),pt(i+2,.341,1.74),pt(0,0,1.748),oxide);
        }
      }
      for(let j=0;j<n;j++){
        if((s>0&&j===5)||(s<0&&j===2))continue;
        const half=2.91/n,z=(2*j-n+1)*half,edgeY=1.154+random()*.157;
        const a=[s*.87,1.29,z-half],b=[s*.87,1.29,z+half],
              c=[s*1.738,edgeY,z+half],d=[s*1.738,edgeY-.07,z-half];
        m.quad(a,b,c,d,j%2?iron:scale);
        const y=edgeY-(j%2?.13:.296);
        m.quad(c,d,[s*1.729,y-.057,z-half],[s*1.719,y,z+half],j%3?enamel:ash);
        rib(c,d,.07,ash);
      }
      const pads=round?15:21;
      for(let j=0;j<pads;j++)m.flat(s*1.301,.07,-2.54+j*5/(pads-1),.848,3/pads,j%2?iron:scale);
    }
    if(round){
      // Broken sections still hanging from the skirts. The loose end of
      // each panel folds outwards, with a different crease on each side.
      function twisted(a,b,c){
        const point=([x,y,z],h)=>[x,y+h,z];
        for(const [p,q] of [[a,b],[b,c]]){
          for(const h of [0,.16,.32])
            m.quad(point(p,h),point(q,h),point(q,h+.058),point(p,h+.058),h===.16?scale:ash);
          const d=mid(p,q,.07),e=mid(p,q,.12);
          e[0]+=(p[2]-q[2])*.025;e[2]+=(q[0]-p[0])*.025;
          m.quad(d,e,point(e,.39),point(d,.39),iron);
        }
      }
      twisted([-1.69,.86,2.51],[-1.95,.64,1.14],[-2.08,.14,-.48]);
      twisted([1.68,.89,-2.43],[1.98,.65,-1.47],[1.82,.38,.72]);
      twisted([-.89,.71,3.21],[.15,.66,3.55],[1.41,.11,3.74]);
    }
    const outline=round?[[-3.224,.724,.958],[-3.293,1.224,1.023],[-2.881,1.389,1.024],
      [1.543,1.389,1.024],[3.32,.964,.948],[2.537,.464,.88],[-2.9,.464,.875]]:
      [[-3.139,.548,1.002],[-3.188,1.377,1.051],[2.528,1.377,1.051],
      [3.31,1.141,.968],[3.16,.524,.932]];
    const slab=s=>outline.map(([z,y,w])=>[s*w,y,z]);
    join(m,slab(1),slab(-1),[iron,rim,iron,oxide,cinder]);
    for(const s of sides){
      cap(m,slab(s),iron);
      for(let i=0;i<8;i++)m.flat(s*.509,1.396,-2.831+i*.162,.876,.104,i%2?cinder:ash);
      for(const d of sides){
        m.box(s*.778,1.032,d*3.175,.28,.128,.097,black);
        rib([s*.965,.816,d*3.239],[s*.21,.89,d*3.221],.091,scale);
        const a=[s*.921,1.352,d*3.113],b=[s*1.634,1.229,d*3.07];
        m.tri(a,b,[s*1.49,.713,d*3.131],scale);
      }
      const incline=v=>round?1.402-.425*(v-1.543)/1.777:1.393-.236*(v-2.528)/.782;
      for(let j=0;j<4;j++){
        const z=2.563+j*.14,at=(x,v)=>[s*x,incline(v),v];
        m.quad(at(.068,z),at(.829,z),at(.829,z+.107),at(.068,z+.107),j%2?enamel:scale);
      }
    }
    const inset=ring(0,1.409,0,1.031,1.091,16),outside=ring(0,1.406,0,1.189,1.229,16);
    join(m,inset,outside,[ash,scale,iron]);cap(m,inset,black);
    if(detached){
      for(let i=0;i<16;i++){
        const a=inset[i],b=inset[(i+1)%16],k=.68+.219*random();
        if(i%3)m.tri(a,b,[a[0]*k,1.431+random()*.134,a[2]*k],i%2?scale:iron);
      }
    }else top(m,type,deck);
  }
  function carrierShell(){
    wheels([-1.95,-.866,.504,1.598],.302);
    // Keep the raked upper shell, raised bow and shallow deck of the original.
    const sections=[[3.49,.701,.927,.941,.987,.966,.945],[3.11,.547,1.01,.973,1.163,1.035,1.103],
      [2.71,.411,1.01,.973,1.384,1.413,.861],[2.24,.272,.951,.973,1.445,1.413,1.113],
      [1.18,.272,.951,.973,1.445,1.485,1.113],[-2.84,.272,.951,.973,1.445,1.485,1.113],
      [-3.34,.491,1.021,.973,1.335,1.485,1.036]];
    const rings=sections.map(([z,b,x,h,r,t,q])=>[[-x,b,z],[x,b,z],[r,h,z],[q,t,z],[-q,t,z],[-r,h,z]]);
    for(let i=1;i<rings.length;i++)join(m,rings[i-1],rings[i],[cinder,iron,i===2?rust:oxide,ash,scale,iron]);
    cap(m,rings[0],iron);cap(m,rings[6],cinder);
    for(const s of sides){
      const pane=(u,v)=>[s*u,1.049+.328*v,3.112-.331*v];
      m.quad(pane(.078,0),pane(.729,0),pane(.644,1),pane(.097,1),black);
      rib(pane(.078,1),pane(.729,1),.061,rim);
      rib(pane(.078,1),pane(.078,0),.059,ash);
      const q=(z,t,d=.014)=>[s*(1.445-.332*t+d),.973+.512*t,z];
      for(let j=0;j<7;j++){
        const z=-2.774+.563*j;
        m.quad(q(z,0),q(z+.51,0),q(z+.52,.16),q(z,.15),j%2?enamel:ash);
        m.tri(q(z+.011,.21),q(z+.23,.776),q(z+.493,.24),j%2?iron:scale);
        rib(q(z+.217,.58),q(z+.314,.61),.077,black);
      }
      for(let j=0;j<5;j++){
        const z=-2.741+j*.901;
        rib(q(z,.27,.15),q(z+.469,.27,.15),.049,ash);
        rib(q(z,.26,0),q(z,.27,.15),.052,iron);
      }
      m.box(s*.92,.97,-3.366,.385,.857,.093,iron);
      for(let j=0;j<8;j++){
        const y=.628+.088*j;
        rib([s*.764,y,-3.429],[s*1.089,y,-3.429],.039,j%2?ash:cinder);
        m.flat(s*.917,1.496,-3.047+j*.117,.265,.073,j%2?iron:enamel);
      }
      cap(m,ring(.4*s,1.428,2.274,.317,.318),black);
      rib([s*.947,.714,3.489],[s*1.027,.561,3.1],.083,ash);
      m.box(s*.921,1.024,3.122,.234,.131,.23,cinder);
    }
    const a=clipped(1.48,.658,-1.926,-.063,.292),b=clipped(1.628,.711,-1.823,-.115,.305),
          c=clipped(2.038,.573,-1.814,-.302,.237),d=c.map(([x,y,z])=>[.638*x-.078,2.023,-1.154+(z+1.058)*.53]);
    join(m,a,b,[cinder,iron]);join(m,b,c,[enamel,ash,iron,scale]);
    join(m,c,d,[scale,iron,rim]);cap(m,d,black);
    rib([-.226,2.041,-1.725],[.343,2.068,-1.656],.072,rim);
    rib([0,1.756,-.249],[.097,1.636,1.115],.113,iron);
    rib([.097,1.636,1.115],[.187,1.553,1.832],.089,rim);
  }
  function spare(x,y,z,r){
    const p=(j,d,k=1)=>[x+r*k*sin(j*.62832),y+r*k*cos(j*.62832),z+d];
    for(let j=0;j<10;j++){
      m.quad(p(j,0),p(j+1,0),p(j+1,.167),p(j,.167),j%2?oxide:iron);
      m.quad(p(j,0),p(j+1,0),p(j+1,.026,.64),p(j,.026,.64),j%2?rim:tin);
      m.tri(p(j,.026,.64),p(j+1,.026,.64),p(0,.044,0),j%2?cinder:iron);
    }
  }
  if(ground)scorch();
  if(tracked)tracks();
  else if(carrier)carrierShell();
  else if(truck){
    const covered=type===4, rear=-end+.174;
    const front=end-(covered?.235:1.937),back=front-(covered?1.826:1.669);
    wheels([-end+1.179,-end+2.617,end-1.159],.365);
    cabin(covered?1.161:1.094,back,front,.673,covered?1.896:1.603,covered?.262:.151,1);
    bed(1.218,rear,back-(covered?1.199:.212),1.046);
    if(covered){
      // A crumpled cab-over has no bonnet. The bent lower vents and
      // hanging lamp rims remain attached to the vertical bulkhead.
      const face=(u,y)=>[u,y,front+.136-.074*Math.abs(u)+.016*sin(u*3+y*5)];
      for(const s of sides){
        const p=(u,y)=>face(s*u,y);
        m.quad(p(0,.728),p(1.104,.699),p(1.104,1.572),p(0,1.428),scale);
        m.quad(p(0,1.428),p(1.104,1.572),[1.141*s,1.89,front],[0,1.87,front],s>0?iron:oxide);
        rib(p(0,1.428),p(1.104,1.572),.047,tin);
        for(const y of [.873,1.034]){
          const q=(u,h)=>{const a=p(u,h);a[2]+=.047;return a;};
          m.quad(q(0,y),q(.69,y+.045),q(.69,y+.112),q(0,y+.105),black);
          rib(q(0,y+.115),q(.69,y+.11),.034,ash);
        }
        const lens=(j,r)=>[s*(.87+r*cos(j*PI/4)),.968+r*sin(j*PI/4),front+.158];
        for(let j=0;j<8;j++){
          m.tri(lens(j,.127),lens(j+1,.127),lens(0,0),black);
          if(j!==4||s<0)m.quad(lens(j,.127),lens(j+1,.127),lens(j+1,.154),lens(j,.154),j%2?rim:ash);
        }
        rib([0,.588,end-.091],[s*1.28,.596+s*.094,end-(s>0?.27:.025)],.202,iron);
        rib([s*1.19,.429,back+.015],[s*1.27,.358,back+.549],.068,ash);
        rib([s*1.127,.752,back+.093],[s*1.191,.377,back+.091],.066,tin);
      }
      // The upright spare has burned down to a bare rim in its rack.
      const z=back-.597;
      const wheel=(j,x,k=1)=>[x,1.524+.333*k*cos(j*PI/4),z+.333*k*sin(j*PI/4)];
      for(let j=0;j<8;j++){
        m.quad(wheel(j,-.939),wheel(j+1,-.939),wheel(j+1,-1.192),wheel(j,-1.192),j%2?scale:rust);
        m.quad(wheel(j,-1.192),wheel(j+1,-1.192),wheel(j+1,-1.215,.764),wheel(j,-1.215,.764),rim);
        m.tri(wheel(j,-1.215,.764),wheel(j+1,-1.215,.764),wheel(0,-1.16,0),iron);
      }
      m.box(-.991,1.152,z,.428,.109,.758,iron);
      rib([.832,1.038,z],[.718,2.52,z+.224],.168,scale);
      rib([.718,2.52,z+.224],[.734,2.063,z+.714],.117,iron);
    }else{
      nose(.769,front,.791,1.643);
      for(const s of sides){
        m.box(s*1.09,.528,back+.467,.344,.087,1.063,scale);
        const f=front+.122,x=s*.833;
        rib([x,1.216,f],[x,1.148,end-.107],.115,ash);
        rib([x,1.148,end-.107],[s*1.264,1.028,end-.078],.119,iron);
        spare(s*.571,1.531,back-.746,.314);
        for(let j=0;j<9;j++){
          const v=front+.151+j*.097;
          m.quad([s*.784,1.215,v],[s*.784,1.206,v+.055],
                 [s*.784,1.422,v+.052],[s*.784,1.424,v],black);
        }
        m.box(s*1.052,.911,end-.189,.352,.253,.164,cinder);
        rib([s*.887,.746,end-.097],[s*.907,1.121,end-.087],.041,rim);
        rib([s*1.217,.746,end-.097],[s*1.201,1.117,end-.074],.041,oxide);
      }
      rib([-.926,1.418,front+.227],[-1.064,2.199,front+.091],.175,scale);
      rib([-1.064,2.199,front+.091],[-1.31,2.439,front+.429],.123,ash);
    }
  }else{
    const pickup=type===0,back=pickup?-.419:van?-end+.089:-end+.341,front=van?end-.128:pickup?1.403:1.249;
    wheels(pickup?[-1.67,1.628]:van?[-1.182,1.149]:[-1.22,1.573],van?.229:.246);
    cabin(van?.919:.893,back,front,.376,van?1.096:pickup?.955:1.011,van?.241:.439,van?4:pickup?2:3);
    if(pickup)bed(.91,-end+.134,back-.063,.608);
    if(!van)nose(.856,front,.469,pickup?1.014:1.072);
    for(const s of sides){
      if(van||s===-1){
        const z=s*(end-(type===1?.301:.074));
        rib([-.932,.373,z],[.923,.285,z],.137,ash);
      }
      if(van){
        const x=s*.682;
        const circle=(i,r)=>[x+r*sin(i*PI/5),.864+r*cos(i*PI/5),front+.026];
        for(let j=0;j<10;j++){
          m.tri(circle(j,.119),circle(j+1,.119),circle(0,0),black);
          m.quad(circle(j,.119),circle(j+1,.119),circle(j+1,.144),circle(j,.144),j%2?ash:rim);
        }
        for(const y of [.743,.868])rib([s*.943,y,back+.218],[s*.943,y+.038,front-.251],.048,ash);
        rib([s*.843,1.726,back+.11],[s*.839,1.779,front-.231],.068,oxide);
      }else if(!pickup){
        const a=[s*.694,1.673,back+.22],b=[s*.692,1.631,front-.559];
        rib(a,b,.055,iron);rib(a,[a[0],1.471,a[2]],.063,rim);
        rib(b,[b[0],1.542,b[2]],.062,ash);
        const q=(u,y,v=.012)=>[s*u,y,end-.102+v];
        m.quad(q(.388,.634),q(.634,.654),q(.826,.796),q(.444,.885),cinder);
        rib(q(.388,.634),q(.634,.654),.036,rim);
        rib(q(.634,.654),q(.826,.796),.036,ash);
        rib(q(.444,.885),q(.826,.796),.031,oxide);
        const lamp=(j,r)=>q(.531+r*cos(j*PI/4),.757+r*sin(j*PI/4),.039);
        for(let j=0;j<8;j++){
          m.tri(lamp(j,.071),lamp(j+1,.071),lamp(0,0),black);
          if(j<5||s===1)m.quad(lamp(j,.071),lamp(j+1,.071),lamp(j+1,.092),lamp(j,.092),rim);
        }
        rib(q(0,.732,.062),q(.371,.811,.048),.029,tin);
        rib([s*.968,.211,-.737],[s*1.019,.241,1.073],.112,ash);
      }else{
        const z=back-.082;
        rib([s*.865,.871,z],[s*.804,1.393,z],.077,ash);
        rib([s*.804,1.393,z],[s*.749,.864,z-.528],.068,iron);
      }
    }
    if(van){
      for(let i=0;i<7;i++)rib([-.451,.554+i*.064,front+.029],[.451,.569+i*.064,front+.031],.043,black);
      rib([.013,.367,back-.024],[.021,1.774,back+.054],.047,cinder);
    }else if(!pickup)spare(-.321,.866,-end+.052,.273);
    else rib([-.804,1.393,back-.082],[.804,1.393,back-.082],.07,ash);
  }
}
// An overturned shell has no baked-in ground patch. Reusing these buffers
// keeps the replay deterministic and does not upload meshes while flying.
function index(c){
  if(c.fragment)return 20+c.type-6;
  return c.type+(c.detached?2:0)+(c.rolling?10:0);
}
// Keep the mesh IDs shared with traffic and the replay without uploading
// retired variants or picking them as random scenery.
const groundTypes=Race.regular.concat(7);
function models(upload){
  const out=[];
  for(const rolling of [false,true]){
    for(const type of groundTypes){
      const m=new Mesh();
      build(m,type,false,!rolling);
      out[index({type,rolling})]=upload(m);
    }
    const m=new Mesh();
    build(m,7,true,!rolling);
    out[index({type:7,detached:true,rolling})]=upload(m);
  }
  const part=new Mesh();top(part,7);
  out[index({type:7,fragment:true})]=upload(part);
  return out;
}
G.Salvage={build,sizes,models,index,deck,groundTypes};
})(window);
