/* Original Vitok scenery generators. Private scope keeps source Y-up/yaw
   conventions separate from the Dronsk graph. No eval or external files. */
(function(G){
'use strict';
const window={};
let Terrain, Race, Utilities, Lake, Rail;

(function(G){
'use strict';
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
function unit(v,s=1){ const f=s/(Math.hypot(...v)||1);return [v[0]*f,v[1]*f,v[2]*f]; }
function corners(x,y,z,w,d,a) {
  const c=Math.cos(a)*.5,s=Math.sin(a)*.5;
  return [[-w,-d],[w,-d],[w,d],[-w,d]].map(([u,v])=>[x+u*c+v*s,y,z+v*c-u*s]);
}
function shade(a,b,c,hex){
  const n=unit(cross(sub(b,a),sub(c,a)));
  const light= .69+.34*Math.abs(n[1])+.17*Math.abs(n[2])-.035*Math.abs(n[0])
    - .15*(n[0]+n[2]*.7)*n[1];
  const k=hex==='#ffffff'?1:light;
  const col=parseInt(hex.slice(1),16);
  // The spare colour byte selects world-space texture projection.
  const projection=Math.abs(n[1])>.55?255:Math.abs(n[0])>Math.abs(n[2])?120:186;
  return [((col>>16)&255)*k, ((col>>8)&255)*k, (col&255)*(.75*k+.25),projection];
}
class Mesh{
  constructor(chunked=false){
    this.material=0;this.chunked=chunked;this.buckets=new Map();this.triangles=0;
  }
  // On moving models only, material bytes 1..8 identify local axles.
  // Both tyres and their separately modelled trim reuse the same pivot.
  wheel(y,z,r,track){
    if(y===undefined){this.material=0;return;}
    const axles=this.axles||(this.axles=[]);
    let i=axles.findIndex(q=>q.y===y&&q.z===z);
    if(i<0){
      i=axles.length;
      if(i>=8)throw Error('Wheel palette full');
      axles.push({y,z,r,track});
    }
    this.material=i+1;
  }
  // The driver accumulates signed ground distance and unwrapped yaw.
  // Positive yaw shortens the right wheel's path. Never integrate time
  // here: both eyes, paused frames and replay seeks must agree exactly.
  static wheelPose(axles,travel,turn,out){
    let last;
    for(let i=0;i<axles.length;i++){
      const a=axles[i],k=i*8;
      out[k]=out[k+4]=a.y;
      out[k+1]=out[k+5]=a.z;
      if(last&&a.r===last.r&&a.track===last.track){
        out[k+2]=out[k-6];out[k+3]=out[k-5];
        out[k+6]=out[k-2];out[k+7]=out[k-1];
      }else{
        const side=a.track*turn,left=(travel+side)/a.r,right=(travel-side)/a.r;
        out[k+2]=Math.cos(left);out[k+3]=Math.sin(left);
        out[k+6]=Math.cos(right);out[k+7]=Math.sin(right);
      }
      last=a;
    }
    return out;
  }
  face(a,b,c,d,hex){
    const color=shade(a,b,c,hex);
    const longFace=Math.abs(a[0]-c[0])+Math.abs(a[2]-c[2])>30;
    // Ground stays continuous up to the field boundary, independently of
    // the quality-dependent distance used to cull houses and vegetation.
    const horizon=this.chunked==='horizon',land=!horizon&&this.material===232;
    const distant=horizon||this.distant||land||longFace;
    const cell=horizon?224:land?46:longFace?70.5:23.5;
    const ix=Math.floor(a[0]/cell),iz=Math.floor(a[2]/cell),index=ix*1024+iz;
    const masked=!!this.level&&(this.material===30||this.material===60||this.material===90);
    const key=this.chunked?index+(masked?4000000:0)+(land?1000000:this.distant?2000000:longFace?3000000:0):0;
    let group=this.buckets.get(key);
    if(!group){
      // Adjacent cells share a run of indices. Keep the 47 m parent for the
      // original distance cutoff so small cells do not shrink the skyline.
      const parent=distant?null:Math.floor(ix/2)*1024+Math.floor(iz/2);
      const scatter=v=>{v=(v+64)&127;v=(v|(v<<4))&3855;v=(v|(v<<2))&13107;return (v|(v<<1))&21845;};
      const order=(masked?131072:land?65536:0)+scatter(ix)+2*scatter(iz);
      group={land,masked,distant,parent,order,data:new Float32Array(14*64),size:0,xmin:Infinity,xmax:-Infinity,zmin:Infinity,zmax:-Infinity};
      this.buckets.set(key,group);
    }
    // Bound temporary memory while baking dense scenery on a phone.
    if(group.size+42>group.data.length){
      const next=new Float32Array(Math.ceil(group.data.length*1.5));
      next.set(group.data);group.data=next;
    }
    const buf=group.data;
    const put=p=>{
      const k=group.size;group.size+=7;
      buf[k]=p[0];buf[k+1]=p[1];buf[k+2]=p[2];buf[k+3]=color[0];
      buf[k+4]=color[1];buf[k+5]=color[2];// Grass cards carry a horizontal UV in the reserved alpha range.
      const left=p===a||p===d;
      buf[k+6]=this.material===30?(left?24:42):
        this.material===60?(left?54:76):this.material===90?(left?82:104):
        // Paired U coordinates for the two precast fence tiles.
        this.material===136||this.material===158?this.material+(left?0:16):this.material||color[3];
      // Foliage cards may start high above the ground. Keep their bottom
      // edge in the sign bit until packing instead of guessing it from Y.
      if(this.level&&(this.material===60||this.material===90)&&(p===a||p===b))buf[k+6]*=-1;
      group.xmin=Math.min(group.xmin,p[0]);group.xmax=Math.max(group.xmax,p[0]);
      group.zmin=Math.min(group.zmin,p[2]);group.zmax=Math.max(group.zmax,p[2]);
    };
    put(a);put(b);put(c);this.triangles++;
    if(d){put(a);put(c);put(d);this.triangles++;}
  }
  tri(a,b,c,col){this.face(a,b,c,null,col);}
  quad(a,b,c,d,col){
    // Grass and shrubs get the trench offset separately at pack time. Keep
    // raised canopy cards and the moving vehicle palettes untouched.
    if(this.level&&a[1]<=0&&b[1]<=0&&(this.material===30||this.material===60||this.material===90))
      Terrain.bury([a,b],true);
    this.face(a,b,c,d,col);
  }
  wall(a,b,c,d,col){
    if(this.level)Terrain.bury([a,b]);
    this.face(a,b,c,d,col);
  }
  flat(x,y,z,w,d,col,a=0){this.quad(...corners(x,y,z,w,d,a),col);}
  prism(bottom,top,col){
    for(let i=0;i<4;i++){const j=(i+1)%4;this.quad(bottom[i],bottom[j],top[j],top[i],col);}
    this.quad(...bottom,col);this.quad(...top,col);
  }
  box(x,y,z,w,h,d,col,a=0,grounded=false){
    const b=corners(x,y-h*.5,z,w,d,a);
    const t=b.map(p=>[p[0],y+h*.5,p[2]]);
    // Only explicit foundations follow the soil into cuts. Deck edges can
    // have both ends at grade and still cross an open underpass. Return
    // the base height so long walls can extend their collision volume.
    if(this.level&&y-h*.5<=.001&&(grounded||b.every(p=>Terrain.cut(p[0],p[2])>-.01))){
      if(grounded)Terrain.bury(b);
      for(let i=0;i<4;i++){const j=(i+1)%4;this.quad(b[i],b[j],t[j],t[i],col);}
      this.quad(...t,col);
      if(grounded)return b[0][1];
    }else this.prism(b,t,col);
  }
  beam(x,y,z,xx,yy,zz,w,col){
    const d=unit([xx-x,yy-y,zz-z]);
    const e=unit(cross(d,Math.abs(d[1])>.94?[1,0,0]:[0,1,0]),w/2);
    const f=unit(cross(d,e),w/2);
    // At this thickness a triangular extrusion keeps the 3D silhouette
    // of rods and rails while saving four triangles per static beam.
    if(this.level&&w<=.135){
      const end=p=>[[0,1.14],[1,-.58],[-1,-.58]].map(([u,v])=>p.map((q,i)=>q+u*e[i]+v*f[i]));
      const A=end([x,y,z]),B=end([xx,yy,zz]);
      for(let i=0;i<3;i++){const j=(i+1)%3;this.quad(A[i],A[j],B[j],B[i],col);}
      this.tri(...A,col);this.tri(...B,col);return;
    }
    const ring=p=>[[1,-1],[1,1],[-1,1],[-1,-1]].map(([u,v])=>p.map((q,i)=>q+u*e[i]+v*f[i]));
    this.prism(ring([x,y,z]),ring([xx,yy,zz]),col);
  }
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
}
G.Mesh=Mesh;
})(window);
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
      world.paneAt(p(...plane(u,y,.062)),p(...plane(u,y,1)),a,b,kind,broken);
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
  const k=ids.indexOf(id),{levels:original,core,tint}=blocks[k];
  // Extend the stair core and surviving facade bays by complete floors.
  const levels=lot.extraFloors?original.map(n=>n+lot.extraFloors):original;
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
    world.paneAt(p(...point(u,y-.04,.096)),p(...point(u,y-.04,1)),a,b,'slab',burnt);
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
    m.surface.flat(X2,.02,Z2,w*.89,1.88,'#7f7c74',yaw);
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
  world.solid(x,H*.5,z,w,H,d,'Сарай',yaw,true);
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
  world.solid(x,h*.5,z,width,h,.12,'Забор',yaw,true);
}
G.Frontage={shed,fence};
})(window);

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
  const L=site.w*.5,D=site.d*.5,R=site.portal,H=12.8,top=6.35;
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
      // Fan soot and flaked plaster from the broken lintel. Use the same
      // faded colours as the detached Vitok blocks, with no emissive glass.
      const t=y+.78,u=rand(),r=rand(),rise=.49+.81*r,d=.62*(u-.5);
      if(u>.39)for(let j=0;j<3;j++){
       const a=x-.55*w+j*.36*w,b=a+.39*w,h=rise*(j===1?1:.62+.29*u);
       quad(v(a,t,.03),v(b,t,.03),v(b+d,t+h,.03),v(a+d,t+h*(.68+.46*r),.03),
         j===1?'#695e56':j?'#7c736a':'#786f65');
      }
      quad(v(x-.53*w,t,.041),v(x+.53*w,t,.041),v(x+.44*w,t+.28+u*.44,.041),
           v(x-.49*w,t+.17+r*.47,.041),u>.39?'#4e4943':'#656055');
    }
    rect(x,y,w+.21,h+.22,damaged?slate:'#c0b9a7',.049);
    rect(x,y,w,h,damaged?black:pick(['#354045','#424d50','#51585b','#343739']),.065);
    world.paneAt(p(...v(x,y,.065)),p(...v(x,y,1)),w,h,'court',damaged);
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
      const n=site.bays||3,pitch=(L-R)/n;
      const bay=j=>t*(R+(j+.5)*pitch);
      const door=gate?bay(1):t*(L-5.67);
      const entry=t===s*(site.entryHand||1);
      if(gate||t===s)worn(f,t*(L-3.85),.88,t);
      if(gate||t!==s)worn(f,t*(L-3.85),8.95,-t);
      for(let i=0;i<4;i++){
        const y=1.78+i*3.11;
        if(gate){
          if(i>1)pane(f,t*1.72,y,false);
          for(let j=0;j<n;j++)if(j!==1)pane(f,bay(j),y,j===0?i>1:j%2===1);
        }else{
          if(L>9)pane(f,t*1.72,y,false);
          if(L>13)pane(f,t*5.09,y,true);
        }
        if(!gate)pane(f,t*(L-2.08),y,false);
        if(!i&&entry){
          const x=door;
          f.rect(x,1.38,1.99,2.76,black,.064);
          f.rect(x,1.26,1.7,2.52,'#48534e',.078);
          f.rect(x,1.31,.058,2.39,soot,.09);
          box(x,2.84,s*(D+.42),2.83,.16,1.14,slate,'Козырёк');
          box(x,.13,s*(D+.37),2.42,.26,.84,stone,'Крыльцо');
        }else pane(f,door,y,true);
        // Alternating enamel panels and exposed balcony slabs.
        if(i&&((entry&&i>1)||(!entry&&i===1))){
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
  // Gables at a corner face the open path. Scatter their broken plaster
  // along the outer elevation instead of piling it in the gap.
  if(site.path||!scatter(p(L+1.24,0,1.61),site.yaw+Math.PI/2))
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
  const {p,quad,tri,solid,box,beam,rand,pick,half,face}=frame(m,world,site);
  const outer=half+1.6,edge=outer-.17;
  const concrete='#837f75',cap='#9b9686',iron='#554d42',rust='#79503b',dark='#504f48';
  // Keep the bearing level and extend only its foot into the bank. Sample
  // both edges as an oblique cut can dip below the corners of a wide wall.
  function foundation(x,z,w,d,top,depth,color,label){
    let bottom=top-depth;
    const steps=Math.ceil(w/.5);
    for(let i=0;i<=steps;i++)for(const side of [-.5,0,.5]){
      const [X,,Z]=p(x+w*(i/steps-.5),0,z+d*side);
      bottom=Math.min(bottom,m.level(X,Z)-site.deck-.26);
    }
    box(x,(top+bottom)*.5,z,w,top-bottom,d,color,label);
  }
  box(0,-.205,0,outer*2,.42,30,concrete,'Мост');
  for(const s of sides){
    for(const k of [.31,.85]){
      box(s*k*outer,-.681,0,.49,.59,28,dark,'Балка моста');
    }
    foundation(0,s*12.53,2*outer-.21,2.45,-.385,4.45,'#6d6a64','Устой');
    // Leave room for the full width of the skew road, including its shoulders.
    const z=s*site.pierOffset;
    box(0,-1.184,z,2*outer-.91,.54,1.15,concrete,'Опора');
    for(const k of sides){
      const x=k*outer*.57;
      box(x,-3.55,z,.93,4.42,1.06,concrete,'Опора');
      foundation(x,z,1.63,1.86,-5.07,1.24,dark,'Опора');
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
(function(G){
'use strict';
const {sin,cos,PI}=Math;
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
    world.paneAt(pane(0,h/2,.089),pane(0,h/2,1),w-.13,h-.12,small?'nursery':'school');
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
G.Civic={campus};
})(window);
(function(G){
'use strict';
const {sin,cos,abs,PI}=Math;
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
function court(m,world,a,id){
  const {p,box,beam,tile}=frame(m,world,a,'Двор');
  const end=a.w*.5,door=5.67-end,span=a.front;
  const paint=['#67392d','#3e5653','#635743','#69554b'][id%4];
  const concrete='#857e72',wood='#785536',iron='#4a443b';
  // A path to the entrance and a bed of overgrown grass with patchy turf.
  tile(0,-4.8-span/2,a.w,span,.012,'#65583e');
  tile(0,-6.01,a.w+.18,2.52,.025,'#8b8576');
  tile(door,-4.8-span/2,1.76,span,.025,'#7e796f');
  for(let u=-end+.12;u<end;u+=2.1)tile(u,-6.01,.087,2.49,.0253,'#544c40');
  for(let v=-7.55;v>-4.7-span;v-=1.9)tile(door,v,1.78,.09,.0253,'#4e473c');
  for(let i=0;i<17;i++){
    const u=sin(id*12.32+i*31.22)*(end-.33);
    const v=-7.41-(span-2.9)*(.5+.5*cos(id*6.92+i*3.88));
    m.surface.flat(...p(u,.017,v),.53+sin(i)*.27,1.19,i%2?'#8a775a':'#574d3a',i);
  }
  // Old benches have rusted supports and just two surviving back slats.
  // Keep the seat and its backrest clear of the projected shop windows.
  const bench=2.52,offset=Shops.hasStorefront(id)?1:0;
  for(const s of [-1,1]){
    box(bench+s*.89,.21,-6.57-offset,.14,.42,.55,iron,false);
    box(bench+s*.89,.49,-6.33-offset,.075,.94,.068,iron,false);
  }
  box(bench,.44,-6.56-offset,2.32,.08,.54,wood,false);
  for(const y of [.68,.879])box(bench,y,-6.36-offset,2.24,.14,.06,paint,false);
  world.solid(...p(bench,.47,-6.55-offset),2.3,.94,.53,'Скамья',a.yaw);
  if(span<8.5)return;
  // Empty swings or the remnants of a play yard. Thin rods leave open
  // gaps, including the side triangles of the A-frame.
  const z=-9.65,x=1.65;
  tile(x,z,4.52,2.46,.019,'#967957');
  // Short, bent playground rail, open at both ends. Its crossbars and
  // chipped uprights share the muted enamel of the original schoolyard.
  const railX=3.99,railZ=-11.63;
  for(let n=0;n<3;n++){
   const v=railZ+n*1.91;
   beam(p(railX,-.12,v),p(railX,.86,v),.095,iron);
   if(n===2)break;
   const tilt=n===1&&id%4===0?.12:0;
   for(const y of [.21,.74])beam(p(railX,y,v),p(railX,y-tilt,v+1.91),.067,paint);
   for(let j=1;j<=6;j++){
    if((j+id+n)%7===0)continue;
    const q=v+j*.272,lean=j===3?-.071:0;
    m.quad(p(railX,.16,q-.025),p(railX,.16,q+.025),p(railX,.79-tilt*j/7,q+.025+lean),p(railX,.79-tilt*j/7,q-.025+lean),j%4?paint:iron);
   }
  }
  // Patch of compacted soil immediately below the moving seat.
  if(id%3!==0)tile(x-.78,z-.1,1.43,2.07,.024,'#726149');
  if(id%3===0){
    for(const s of [-1,1]){
      box(x+1.93*s,1.38,z,.094,2.76,.11,paint);
      box(x+1.93*s,.33,z,.28,.66,.28,concrete,false);
    }
    beam(p(x-2,2.72,z),p(x+2,2.72,z),.11,iron);
    for(let u=-1.85;u<=1.85;u+=.34){
      beam(p(x+u,2.72,z),p(x+u-.07,2.38,z+.1),.044,iron,false);
    }
  }else{
    for(const s of [-1,1])for(const t of [-1,1]){
      beam(p(x+s*1.82,0,z+t*.96),p(x+s*1.82,2.72,z),.107,paint);
    }
    beam(p(x-1.96,2.73,z),p(x+1.96,2.73,z),.11,iron);
    for(const s of [-1,1]){
      const u=x-.78+.42*s;
      beam(p(u,2.74,z),p(u,.51,z-.12),.036,iron);
    }
    box(x-.78,.5,z-.12,.99,.09,.36,wood);
    beam(p(x+.84,2.74,z),p(x+.77,1.59,z+.1),.037,iron);
  }
}
G.Courtyards={court};
})(window);
(function(G){
'use strict';
const tau=2*Math.PI;
const pick=(rnd,palette)=>palette[Math.floor(rnd()*palette.length)];
const ash=['#33312f','#49443e','#403c38','#2e2e2b'];
const masonry=['#857970','#99938b','#9c9488','#77736b','#b0a698','#6c6862'];
const timber=['#715847','#504237','#826751','#5c4b40'];
const brick=['#985f4d','#835441','#694738','#a5765d'];
const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const around=(x,y,z,phi,r)=>[x+Math.cos(phi)*r,y,z+Math.sin(phi)*r];
const ring=(o,r,n,a)=>Array.from({length:n},(_,i)=>around(...o,a+i*tau/n,r));
function wrap(m,lower,upper,col){
  for(let i=0;i<lower.length;i++){
    const j=(i+1)%lower.length;
    m.quad(lower[i],lower[j],upper[j],upper[i],typeof col==='string'?col:col[i%col.length]);
  }
}
// Crossed, tapering ribbons have a useful silhouette from both ground level and above.
function twig(m,a,b,r,t,color){
  const u=b[0]-a[0],v=b[1]-a[1],w=b[2]-a[2];
  const d=Math.hypot(u,v,w)||1, l=Math.hypot(u,w);
  const c=l?u/l:1,s=l?w/l:0;
  for(const [x,y,z] of [[-s,0,c],[c*v/d,-l/d,s*v/d]]){
    const shift=(p,k)=>[p[0]+x*k,p[1]+y*k,p[2]+z*k];
    if(!t)m.tri(shift(a,r),shift(a,-r),b,color);
    else m.quad(shift(a,r),shift(a,-r),shift(b,-t),shift(b,t),color);
  }
}
function rubble(m,world,rnd,x,z,r){
  const a=rnd()*tau,h=Math.min(1.48,r*(.31+.17*rnd()));
  const foot=ring([x,.049,z],r,9,a),shoulder=ring([x,h*.58,z],r*.54,9,a+.1);
  shoulder.forEach(p=>{p[1]*=.56+rnd()*.75;});
  Terrain.bury(foot);
  wrap(m,foot,shoulder,['#645d55','#71685f','#594f47','#5e554d']);
  for(let i=0;i<9;i++)m.tri(shoulder[i],shoulder[(i+1)%9],[x,h*.81,z],pick(rnd,masonry));
  if(h>.25)world.solid(x,h*.36,z,r*.91,h*.72,r*.91,'Обломки',a);
  // Pieces sit at the slope of the pile instead of a common horizontal plane.
  for(let i=0;i<7;i++){
    const phi=a+i*2.4;
    const radius=.12+.62*rnd(),w=r*(.14+.145*rnd());
    const p=around(x,(1-radius)*h*.78+.04,z,phi,r*radius);
    if(i%3===0)m.box(...p,w,w*.57,w*1.43,pick(rnd,brick),phi+.6);
    else m.rock(...p,w,w*.74,w*.92,pick(rnd,masonry),4,phi);
  }
  const slab=around(x,h*.83,z,a,.23*r);
  const edge=around(x,.115,z,a+Math.PI,r*.82);
  m.beam(...edge,...slab,r*.093,pick(rnd,timber));
  for(let i=0;i<2;i++){
    const dir=a+1.5+i*.42;
    const foot=around(x,.16*h,z,dir,.18*r);
    const kink=around(x,h*(1.17+i*.24),z,dir,.45*r);
    const tip=around(x,kink[1]+(rnd()-.44)*.3,z,dir-.74,.72*r);
    twig(m,foot,kink,.027,.023,'#4e3b2e');twig(m,kink,tip,.023,.016,'#574033');
  }
}

G.Debris={rubble};
})(window);
// Street-level insertions into occupied, intact ground-floor bays. All
// offsets are local to the original facade, with positive depth outward.
(function(G){
'use strict';
const {sin,cos,min}=Math;
const iron='#414645',stone='#928d81',black='#242525',paper='#c7bfa6';
// Enamel, faded facing, base tiles, edge trim, surviving sign paint.
const schemes=[
  ['#33726c','#95ada0','#475e59','#d6d2b9','#d9cdab'],
  ['#9a5837','#ccac7a','#825742','#edc591','#e8bf82'],
  ['#873b32','#b5977c','#6f4640','#d3c7ac','#ddb98c'],
  ['#375675','#83928e','#41515a','#bcb7a4','#bac6bb'],
  ['#557b88','#b4b6a2','#687269','#ddd8c3','#d6d7bf']
];
// Storefronts occupy one continuous group of window bays, clear of the
// stairs of neighbouring flats. The first six retain their own pitched roof.
const sites=[
  ['cottage',53,1],['cottage',118,2],['cottage',136,3],['cottage',128,0],
  ['cottage',108,4],['cottage',54,2],
  ['panel',20,2,2.25,10.98],['panel',45,0,-4.88,9.23],['panel',58,3,-11.98,1.31],
  ['wing',1,3,-.24,10.28],['wing',6,1,-2.84,10.38],['wing',9,4,.21,13.8],
  ['slab',16,4,-9.88,3.98],['slab',51,0,-11.74,-2.46]
];
const hasStorefront=(id,building='wing')=>sites.some(([kind,i])=>kind===building&&i===id);
function build(m,world,surface,entries=sites){
  const shops=world.shops=[];
  for(const [kind,id,style,left,right] of entries){
    const a=kind==='wing'?world.courts.wings[id]:world.lots[id];
    if(!a)continue;
    const rural=kind==='cottage',panel=kind==='panel';
    const yaw=a.yaw,c=cos(yaw),s=sin(yaw),w=rural?a.w-.64:right-left,L=w*.5;
    const u=rural?0:(left+right)*.5,depth=a.d*.5;
    const x=a.x+c*u-s*depth,z=a.z-s*u-c*depth;
    const grade=Terrain.level(a.x,a.z);
    const front=rural?.55:panel?1.88:kind==='slab'?1.76:1.39;
    const inset=rural?front:kind==='wing'?.51:.68;
    const p=(u,y,v)=>{
      const X=x+u*c-v*s,Z=z-u*s-v*c;
      // A plinth takes up the slope instead of tilting the panes.
      return [X,rural?y:grade+y-Terrain.level(X,Z),Z];
    };
    // These are scenery only. A reserved line of sight or a new rail spur
    // takes priority over placing the storefront.
    if(!Rail.clear(x,z,L+front+.28))continue;
    let blocked=false;
    for(let i=0;i<=w+.5;i+=.5){
      const [X,,Z]=p(min(L,i-L),1,front+.29);
      if(Race.clearance(X,Z)<1.07||!Utilities.clear(X,Z,.39)||
        world.plant.routes.some(r=>Drivers.nearRoute(r,{x:X,z:Z},3.7)))blocked=true;
    }
    if(blocked)continue;
    let seed=id*3331+style*4177;
    const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const [paint,faded,base,trim,chalk]=schemes[style];
    const top=panel?3.29:kind==='wing'?3.16:3.03;
    const band=top-.367;
    const rec={kind,id,x,z,yaw,w,style,front,inset};
    shops.push(rec);
    function rect(x,y,b,h,t,col){
      m.quad(p(x-b/2,y-h/2,t),p(x+b/2,y-h/2,t),p(x+b/2,y+h/2,t),p(x-b/2,y+h/2,t),col);
    }
    function slash(x,y,u,v,b,t,col){
      const f=b*.5/Math.hypot(u-x,v-y),dx=(v-y)*f,dy=(x-u)*f;
      m.quad(p(x-dx,y-dy,t),p(x+dx,y+dy,t),p(u+dx,v+dy,t),p(u-dx,v-dy,t),col);
    }
    function box(x,y,z,b,h,d,col,label){
      const ring=v=>[p(x-b/2,v,z-d/2),p(x+b/2,v,z-d/2),p(x+b/2,v,z+d/2),p(x-b/2,v,z+d/2)];
      m.prism(ring(y-h/2),ring(y+h/2),col);
      if(label)world.solid(...p(x,y,z),b,h,d,label,yaw);
    }
    const bays=rural?5:Math.max(4,Math.round(w/2.26));
    const step=(w-.58)/bays,door=kind==='wing'?bays-2:rural?2:id%2?1:bays-2;
    const center=i=>(i+.5-bays*.5)*step;
    const entrance=center(door),head=top-.79;
    rec.entrance=entrance;rec.doorWidth=step;
    // The full-depth masonry and collision boxes stop at both jambs.
    // The shop door sits back from the two glazed bays on a short landing.
    const bottom=rural?-.1:-.42;
    function plinth(l,r,t){
      const size=r-l,u=(l+r)/2;
      box(u,(top+bottom)/2,t/2,size,top-bottom,t,faded,'Магазин');
      rect(u,.29,size,.85,t+.016,base);
      rect(u,.105,size,.22,t+.027,iron);
      rect(u,.66,size,.08,t+.036,trim);
      for(let j=l+.16;j<r;j+=.55)rect(j,.42,.023,.404,t+.039,iron);
    }
    const l=entrance-step/2,r=entrance+step/2;
    plinth(-L,l,front);plinth(l,r,inset);plinth(r,L,front);
    if(!rural){
      // A continuous narrow roof edge follows the stepped glass facade.
      const span=front-inset;
      box(entrance,top-.38,inset+span/2,step,.76,span,paint,'Вывеска');
      m.flat(...p(0,top+.018,front*.5),w+.08,front+.17,'#595954',yaw);
      rect(0,top-.026,w+.1,.079,front+.11,iron);
      function side(u,normal,back){
        const z0=back+.08,z1=front-.046;
        const q=(z,y,d)=>p(u+normal*d,y,z);
        const panel=(a,b,y,Y,d,color)=>m.quad(q(a,y,d),q(b,y,d),q(b,Y,d),q(a,Y,d),color);
        panel(back,front,-.15,.72,.012,base);
        panel(back,front,.62,.695,.026,trim);
        panel(z0,z1,.733,head,.017,iron);
        panel(z0+.045,z1-.035,.766,head-.04,.03,trim);
        panel(z0+.11,z1-.11,.819,head-.107,.046,back>.25?'#303a3f':'#48585b');
        m.tri(q(z0+.105,head-.39,.055),q(z1-.128,head-.39,.055),
          q(z1-.128,.92,.055),back>.25?'#414d4c':'#65706c');
        panel(z0,z1,head-.375,head-.31,.067,trim);
        panel(z0,z1,1.03,1.09,.064,iron);
        if(z1-z0>1.16)panel((z0+z1)/2-.035,(z0+z1)/2+.035,.73,head,.068,trim);
        panel(0,front,head+.05,top,.013,paint);
        panel(back,front,top-.08,top,.03,iron);
      }
      side(-L,-1,.075);side(L,1,.075);
      side(l,1,inset);side(r,-1,inset);
      for(const u of [-L+.126,L-.126])rect(u,1.55,.085,1.77,front+.054,iron);
    }
    for(let i=0;i<bays;i++){
      const u=center(i),d=step-.135,edge=u-d*.5;
      const isDoor=i===door,low=isDoor?.2:.73,h=head-low,mid=(low+head)*.5;
      const cracked=!isDoor&&(i+id)%4===1;
      const face=isDoor?inset:front;
      rect(u,mid,d+.11,h+.075,face+.037,iron);
      rect(u,mid,d,h,face+.054,trim);
      rect(u,mid,d-.15,h-.15,face+.073,cracked?black:['#384147','#465657','#343d3d'][(i+style)%3]);
      if(!isDoor)world.paneAt(p(u,mid,face+.073),p(u,mid,face+1),d-.15,h-.15,'shop',cracked);
      rect(u,head-.349,d,.067,face+.115,trim);
      if(isDoor){
        rect(u,.51,d-.06,.58,face+.09,paint);
        rect(u,mid,.11,h,face+.102,trim);
        rect(u-.186,1.16,.061,.41,face+.13,'#c7c0a3');
        rect(u+.186,1.16,.061,.41,face+.13,'#c7c0a3');
        // One curling notice in a window, its ink almost washed away.
        rect(u+.39,1.58,.36,.48,face+.13,paper);
        for(let l=0;l<3;l++)rect(u+.39,1.7-l*.065,.29-l*.03,.027,face+.148,'#625f55');
      }else if(cracked){
        for(let j=0;j<4;j++){
          const a=edge+.1+j*(d-.2)/4,b=a+(d-.2)/4;
          m.tri(p(a,head-.39,front+.12),p(b,head-.39,front+.12),
            p(b-rnd()*.41,head-.5-rnd()*.68,front+.12),'#808987');
        }
        for(const sig of [-1,1])slash(edge,mid-.35*sig,edge+d,mid+.32*sig,.135,
          front+.144+sig*.011,sig===1?'#967452':'#755b46');
      }else{
        m.tri(p(edge+.1,head-.39,front+.092),p(u+.39,head-.39,front+.092),
          p(edge+.1,low+.24,front+.092),'#596669');
        rect(u,mid,.066,h,front+.122,trim);
        if((i+style)%3===1){
          // A buckled roller shutter in the old hardware shop.
          const H=style===3?h-.46:h*.41;
          rect(u,head-.366-H/2,d-.18,H,front+.127,'#6d7370');
          for(let t=.11;t<H;t+=.136)rect(u,head-.37-t,d-.18,.032,front+.141,'#494f4c');
        }else{
          rect(u,1.08,d-.08,.067,front+.118,iron);
          for(let j=0;j<5;j++){
            const H=.13+.33*rnd();
            rect(edge+.22+(d-.5)*j/4,.801+H/2,.12+rnd()*.13,H,front+.104,
              [base,'#9b8261','#5d6e65',paint][(i+j)%4]);
          }
        }
      }
    }
    // Old enamel fascia. Only isolated strokes of letters remain; missing
    // tubes, oxidised gaps and long leaks break up the original rhythm.
    box(0,band,front+.10,w+.105,.726,.253,paint,'Вывеска');
    const F=front+.23,writing=F+.039;
    for(const dir of [-1,1])rect(0,band+dir*.313,w,.04,F+.012,trim);
    const n=Math.floor((w-2.7)/.81),spacing=(w-2.7)/n;
    for(let i=0;i<n;i++){
      const u=-L+1.64+spacing*(i+.5),v=band+.04*(rnd()-.5);
      const ink=rnd()<.48?chalk:faded;
      if(rnd()<.17)continue;
      rect(u-.188,v+.04,.091,.20+.25*rnd(),writing,ink);
      if(rnd()<.75)rect(u+.17,v-.054,.097,.2+.18*rnd(),writing,ink);
      if(rnd()<.73)rect(u,v+(rnd()>.5?.167:-.06),.25+.21*rnd(),.074,writing,ink);
      if(rnd()<.41)slash(u-.12,v+.13,u+.13,v-.175,.065,writing,ink);
    }
    for(let j=0;j<21;j++){
      const b=(rnd()-.5)*(w-.51),h=band+.27-rnd()*.52;
      m.tri(p(b-.15,h,F+.055),p(b+.32,h+.039,F+.056),
        p(b+.087,band+(rnd()-.5)*.51,F+.055),j%4?paint:base);
    }
    const crest=-L+.72;
    if(style===0){
      rect(crest,band,.55,.18,writing,trim);
      rect(crest,band,.18,.55,writing,trim);
    }else if(style===1){
      for(const d of [-1,1])for(let i=0;i<3;i++)
        slash(crest,band-.22+i*.147,crest+d*.18,band-.04+i*.147,.087,writing,chalk);
    }else{
      for(const t of [-1,1])for(const d of [-1,1])
        m.tri(p(crest,band+d*.26,writing),p(crest+t*.26,band,writing),p(crest+.06*t,band+.06*d,writing),trim);
    }
    const run=front-inset+.58;
    box(entrance,.095,inset+run/2,step+.16,.19,run,stone,'Крыльцо');
    box(entrance,.055,front+.70,step+.36,.11,.31,base,'Крыльцо');
    surface.flat(...p(entrance,.022,front+.9),step+.95,1.64,'#786d59',yaw);
    if(rural&&(style===1||style===2)){
      // An abandoned slatted produce bin and a crooked price card.
      const e=id===118?L-1.77:-L+1.79,Z=front+.75;
      box(e,.26,front+.39,2.13,.53,.69,'#514137','Ящик');
      for(let j=0;j<3;j++)rect(e,.097+j*.17,2.14,.136,Z,j?'#8f6c4b':'#746043');
      for(const d of [-1,1])rect(e+.95*d,.26,.11,.54,Z+.018,'#a5895e');
      for(let j=0;j<7;j++){
        const x=e-.86+.28*j;
        m.rock(...p(x,.52,front+.26+rnd()*.23),.17,.146,.155,j%3?'#725438':'#998050',4,j);
      }
      slash(e+.64,.49,e+.79,.99,.043,front+.67,iron);
      rect(e+.79,.938,.46,.249,front+.684,paper);
      for(let j=0;j<3;j++)rect(e+.7+.08*j,.931,.04,.097,front+.701,base);
    }else if(style===3||style===4){
      // A faded local announcement with strips of paper still hanging.
      const e=center(door===1?bays-1:0)+step*.21;
      rect(e,1.43,.597,.75,front+.158,'#9b7955');
      rect(e,1.687,.521,.143,front+.167,'#b74537');
      for(let i=0;i<5;i++){
        rect(e,1.55-i*.06,.51-rnd()*.22,.027,front+.168,iron);
        const x=e-.27+.11*i;
        m.tri(p(x,1.16,front+.169),p(x+.08,1.16,front+.169),
          p(x+.07,.956+rnd()*.097,front+.203),paper);
      }
    }
    if(style===0||style===3){
      // A small double-sided enamel blade on a bent arm.
      const e=L-.61,Y=2.167;
      box(e,Y,front+.522,.115,.706,.95,paint,'Вывеска');
      for(const d of [-1,1]){
        const u=e+.07*d;
        for(const [a,b] of style===0?[[.55,.18],[.18,.54]]:[[.6,.096],[.42,.27]]){
          const q=(x,y)=>p(u,Y+y*b,front+.55+x*a);
          m.quad(q(-.5,-.5),q(.5,-.5),q(.5,.5),q(-.5,.5),paper);
        }
      }
    }
  }
}
G.Shops={build,hasStorefront};
})(window);

const {Mesh,addBuilding,Panels,Crossings,Civic,Courtyards,Shops,Frontage,Debris}=window;
function build(p,out,ctx){
 const {floor,collider,roadNear,hit,shift,roof}=ctx;
 const {abs,sin,cos,min,max,hypot,PI}=Math;
 const {dist,project}=Geo;
 const taken=p.yards.concat(p.high.flatMap(h=>h.targets||[]));
 const free=(x,z,r=1)=>!taken.some(q=>hypot(q[0]-x,q[1]-z)<r+1.4)&&(!G.VitokStarts||!p.starts||G.VitokStarts.clear(p,x,z,r));
 let pad,phoneDetail=false,bridge=false;
 // Continue the plinth below the downhill corners of the plot, keeping
 // horizontal sills and roof lines. Bridge soffits must stay open.
 Terrain={level:floor,cut:()=>0,bury(points){
  let base=-.36;
  if(pad!=null&&!bridge)for(const [x,,z] of points)base=min(base,floor(x,z)-pad-.18);
  for(const v of points)v[1]=min(base,v[1]-.18)
 }};
 Race={clearance:(x,z)=>{
  const q=[x,z];let range=8;
  if(!free(x,z,1.05))return 0;
  if(!roadNear(q,8))return 8;
  for(const a of p.raw){
   if(x<min(a.a[0],a.b[0])-13||x>max(a.a[0],a.b[0])+13||z<min(a.a[1],a.b[1])-13||z>max(a.a[1],a.b[1])+13)continue;
   range=min(range,dist(q,project(q,a.a,a.b))-[4.5,3.3,2.3,1.9][a.i])
  }
  return range
 }};
 Utilities={clear:free}; Lake={depth:(x,z)=>floor(x,z)<.31};
 Rail={clear:(x,z,r)=>dist([x,z],project([x,z],...p.rail))>r+3.9};
 let seed=0x5ca7a9;
 const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 // Keep complete window frames, chipped plaster, reinforcement and the fine
 // geometry of the original models nearby. Keep the silhouette farther out.
 const detail=new Mesh();
 class StreetMesh extends Mesh{
  face(a,b,c,d,hex){
   let u=b[0]-a[0],v=b[1]-a[1],w=b[2]-a[2],x=c[0]-a[0],y=c[1]-a[1],z=c[2]-a[2];
   const long=max(u*u+v*v+w*w,x*x+y*y+z*z);
   const area2=(v*z-w*y)**2+(w*x-u*z)**2+(u*y-v*x)**2;
   if(long<1.53*1.53||area2<.24*.24*long){
    detail.face(a,b,c,d,hex);return
   }
   super.face(a,b,c,d,hex)
  }
 }
 const m=new StreetMesh(),surface=m.surface=new Mesh();
 m.level=floor;

 const elevation=(x,z)=>pad==null?floor(x,z):pad;
 const world={
  lots:[],courts:{wings:[]},plant:{routes:[]},
  paneAt([x,y,z],normal,w,h,kind,broken){
   ctx.windowAt?.([x,y+elevation(x,z),z],normal,w,h,kind,broken)
  },
  hit:({x,y,z})=>hit(x,y+floor(x,z),z),
  solid(x,y,z,w,h,d,label,yaw=0,followBank=false){
   const datum=elevation(x,z);
   let extra=!bridge&&y-h*.5<.01?.42:0;
   // Follow the buried lower edge of a frontage panel or shed on a
   // cutting. Preserve the roof level and the existing plan dimensions.
   if(followBank){
    const c=cos(yaw),s=sin(yaw);
    for(const u of [-w*.5,w*.5])for(const v of [-d*.5,d*.5]){
     extra=max(extra,datum-floor(x+c*u+s*v,z+c*v-s*u)+.18)
    }
   }
   collider(x,y+datum-extra/2,z,w,h+extra,d,-yaw)
  },
  line(x,y,z,X,Y,Z,r){
   y+=elevation(x,z);Y+=elevation(X,Z);
   const length=hypot(X-x,Z-z),angle=Math.atan2(Z-z,X-x);
   const n=length<.2?1:min(7,Math.ceil(abs(y-Y)/max(.4,r*3))+1);
   for(let j=0;j<n;j++){
    const t=(j+.5)/n;
    collider(x+(X-x)*t,y+(Y-y)*t,z+(Z-z)*t,length/n+2*r,abs(y-Y)/n+2*r,2*r,angle)
   }
  }
 };
 // Flush each lot to the renderer. The same small staging buffer is reused,
 // and is released before the next scene is generated.
 function transfer(source,onGround=false){
  const group=source.buckets.get(0);
  if(!group||!group.size)return;
  const {size,data:a}=group;
  out.near=onGround||phoneDetail;
  for(let i=0;i<size;i+=7){
   a[i+1]+=onGround?floor(a[i],a[i+2])+.055:elevation(a[i],a[i+2])
  }
  if(out.original)out.original(a,size);
  else{
   for(let i=0;i<size;i+=21){
    const P=j=>[a[j],a[j+1],a[j+2]];
    const color=(max(0,min(255,Math.round(a[i+3])))<<16)+(max(0,min(255,Math.round(a[i+4])))<<8)+max(0,min(255,Math.round(a[i+5])));
    out.tri(P(i),P(i+7),P(i+14),'#'+color.toString(16).padStart(6,'0'))
   }
  }
  out.near=false;group.size=0;source.triangles=0
 }
 function flush(){transfer(m);phoneDetail=true;transfer(detail);transfer(surface,true);pad=undefined;phoneDetail=false}
 // The original 30 m spans share their centreline with the elevated road.
 // Their local forward direction is +Z, while the graph measures east as zero.
 bridge=true;
 for(const b of p.trusses){
  for(let j=0;j<b.spans;j++){
   const [x,z]=shift(b.v,b.angle,30*(j+.5-.5*b.spans),0);
   pad=b.deck;
   Crossings.bridge(m,world,{x,z,yaw:PI*.5-b.angle,width:9,truss:true,deck:b.deck,pierOffset:b.spans===1?6.5:6.95});
   flush()
  }
 }
 bridge=false;
 for(const [id,b]of (p.homes||[]).entries()){
  const {q:[x,z],s,ang,w,h:d,shop,shed}=b;
  const yaw=-ang+(s<0?PI:0);
  const local=(u,v)=>[x+cos(yaw)*u+sin(yaw)*v,z-sin(yaw)*u+cos(yaw)*v];
  // Keep the already ruined cottage beyond the sixth courtyard as in 0.32.
  // Removing five outlying lots for the service roads used to regrow its roof.
  if(hypot(x-232.72,z-709.31)<.1)seed=2880590386;
  const damage=shop?0:rnd()<.36?2:rnd()<.74?1:0;
  const lot={x,z,w,d,yaw,damage,kind:'cottage'};
  pad=floor(x,z);world.lots[id]=lot;
  const house=addBuilding(m,world,rnd,lot);
  b.fireAnchor=damage===2&&house?.fireY ? {x:local(w*.25,0)[0],y:pad+house.fireY,z:local(w*.25,0)[1]} : null;
  if(shop){
   const entry=[['cottage',id,id%5]];
   Shops.build(m,world,surface,entry);
   // A narrow plot between streets can have the launch corridor at its
   // first facade. Use the other street only when all checks pass there.
   if(!world.shops.length){
    world.lots[id]={...lot,yaw:yaw+PI};
    Shops.build(m,world,surface,entry)
   }
  }
  flush();
  if(shed&&free(...shed,1.15)){
   pad=floor(...shed);
   Frontage.shed(m,world,...shed,yaw+PI,4.1,2.9,id+1);flush()
  }
  if(!shop){
   const v=-d/2-2.29;
   for(const k of [-1,1]){
    if(rnd()<.19)continue;
    const half=w*.53,gate=1.6+rnd()*.81,center=k*(half+gate)*.5;
    const q=local(center,v);
    if(!free(...q,1.03)||[gate,half].some(u=>roadNear(local(u*k,v),.36)))continue;
    phoneDetail=true;pad=floor(...q);Frontage.fence(m,world,...q,yaw+PI,half-gate,1001+id*2+k);
    flush()
   }
   if(damage&&rnd()<.35){
    const q=local((rnd()-.5)*w*.67,-d*.5-1.42);
    if(free(...q,1.1)&&!roadNear(q,1.2)){
     phoneDetail=true;Debris.rubble(m,world,rnd,...q,1.05+.47*rnd());flush()
    }
   }
  }
 }
 let courtId=0,panelIndex=0;
 for(const s of p.sites){
  const {x,y:z,type,w,h,angle:a}=s;
  const Q=(u,v)=>shift([x,z],a,u,v);
  if(type==='court'){
   for(const row of CityCourts.wings(s)){
    const [X,Z]=Q(row.x,row.z),yaw=-a-row.turn;
    const gate={x:X,z:Z,yaw,width:row.street,w:2*row.half,d:row.depth,
      wing:!row.open,portal:row.portal,bays:row.bays,path:!row.side,entryHand:row.side?-1:1};
    pad=floor(X,Z)+.08;
    Crossings.arch(m,world,gate);flush();
    if(row.side){
     // Line the pavement up with the door of this wing. Each courtyard
     // occupies a quadrant opposite the reserved pads. Leave takeoffs clear.
     const u=row.portal+(row.half-row.portal)*1.5/row.bays+.53,q=shift([X,Z],-yaw,u+1.65,-9.65);
     const [x,z]=shift([X,Z],-yaw,u,0);
     const seat=shift([X,Z],-yaw,u+2.52,-6.55);
     if(free(...q,2.35)&&free(...seat,1.6)&&!roadNear(q,2.9)){
      Courtyards.court(m,world,{x,z,yaw,front:8.6,w:12.4},courtId);
      flush()
     }
    }else{
     // A narrow path of worn concrete squares follows the grade between
     // the gable and the neighbouring wall. All four exits remain open.
     for(const side of [-1,1]){
      const u=side*(row.half+row.gap*.5);
      for(let j=-4;j<=4;j++){
       const [x,z]=Q(u,row.z+1.48*j);
       surface.flat(x,.012,z,1.55,1.48,'#635d50',-a);
       surface.flat(x,.016,z,1.47,1.4,j%3?'#8b8576':'#807969',-a);
      }
     }
     flush()
    }
    courtId++
   }
  }else if(type==='slab'){
   const [X,Z]=Q(0,-6),id=[71,135,20,11][panelIndex++%4];
   const lot={x:X,z:Z,w:w-2,d:8.2,yaw:PI-a,kind:'slab',front:11.2,roadWidth:5,
     damage:1,extraFloors:({71:4,135:4,20:3,11:4})[id]};
   Panels.build(m,world,lot,id);
   if(w>35){world.lots[id]=lot;Shops.build(m,world,surface,[['panel',id,2,2.25,10.98]])}
   flush()
  }else if(type==='nursery'||type==='school'){
   const small=type==='nursery';
   Civic.campus(m,world,surface,{x,z,w:small?21:34,d:small?17:22,yaw:-a,edge:h/2,name:s.name},small);
   flush()
  }
 }
 // Generate parcels only after recording the complete building hulls. The
 // terrain tile and roadside verges can be steep. Anchor each furrow, post
 // and threshold to its own sample instead of flattening the whole plot.
 function parcels(){
  const sides=[-1,1],oldNear=out.near,oldMat=out.material;
  const stats={fences:0,metres:0,gardens:0,rows:0,cottageTrees:0,cityTrees:0,props:0,racks:0};
  const fields=[],lineColor=['#796854','#655e51','#616958','#777369','#6a645c','#675548'];
  const crop=['#697341','#7e7637','#556134','#697047','#86743f','#58683f'];
  const fruit=['#515832','#666b3e','#74643b','#545d39','#7a7549'];
  const beds=['#604934','#735439','#6e5642','#654a37','#755d43'];
  let state=313539;
  const roll=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const pick=a=>a[roll()*a.length|0];
  const loc=(q,a)=>{
   const c=cos(a),s=sin(a);
   return (x,z)=>[q[0]+x*c-z*s,q[1]+z*c+x*s]
  };
  const at=(q,h)=>[q[0],floor(...q)+h,q[1],h];
  const flat=(xy,u,v,l,w,dy,col)=>{
   out.material=232;
   out.quad(at(xy(u-l,v-w),dy),at(xy(u+l,v-w),dy),at(xy(u+l,v+w),dy),at(xy(u-l,v+w),dy),col);
   out.material=0
  };
  const rail=[p.rail,...p.spurs.flatMap(line=>Geo.runs(line))];
  const viable=(t,r=.32)=>free(...t,r)&&floor(...t)>.44&&!roadNear(t,r+.43)&&
    roof(...t)<floor(...t)+.19&&Geo.distanceTo(t,rail)>4.4+r;
  const outside=(q,r)=>p.sites.every(s=>{
   const dx=q[0]-s.x,dz=q[1]-s.y;
   return abs(dx*cos(s.angle)+dz*sin(s.angle))>s.w*.5+r||
          abs(dz*cos(s.angle)-dx*sin(s.angle))>s.h*.5+r
  });
  const bucket=new Map(),cell=([x,z])=>Math.floor(x/16)+64*Math.floor(z/16);
  const inBed=(q,r)=>bucket.get(cell(q))?.some(t=>{
   const dx=q[0]-t.x,dz=q[1]-t.z;
   return abs(dx*t.c+dz*t.s)<t.u+r&&abs(dz*t.c-dx*t.s)<t.v+r
  });
  // Open the field gate by omitting the panel itself. Original cottages
  // have separate fences along the road and their own pedestrian gates.
  const courtyards=p.sites.filter(s=>s.type==='court');
  // The pickup's tail swings past the kerb where a narrow gate feeds a street.
  const gateTurns=p.nodesList.filter(n=>n.e.some(e=>e.site)&&n.e.some(e=>!e.site)).map(n=>n.a);
  function fence(a,b,c,city=false){
   const len=dist(a,b),ang=Math.atan2(b[1]-a[1],b[0]-a[0]);
   const n=Math.ceil(len/3.15),w=len/n,xy=loc(a,ang),h=city?.75:1.26+roll()*.45;
   const shade=city?'#484d49':'#50453a';
   let link=false;
   for(let i=0;i<n;i++){
    const u=i*w,V=xy(u,0),W=xy(u+w,0),M=xy(u+w*.5,0);
    if(!viable(M,.47)||!viable(W,.19)||(!link&&!viable(V,.19))||
      !viable(xy(u+w*.24,0),.16)||!viable(xy(u+w*.76,0),.16)||
      inBed(M,.13)||!outside(M,.37)&&!city||abs(floor(...V)-floor(...W))>.51){
      link=false;continue
    }
    const H=h*(.93+.09*roll()),K=H-roll()*.072;
    if(city){
     for(const y of [.23,.7])out.quad(at(V,y),at(W,y),at(W,y+.069),at(V,y+.069),c)
    }else{
     // Keep the per-lot colour sequence stable. A fence centre can be
     // outside a rotated courtyard while its end post blocks the corner.
     const tint=i%4?c:pick(lineColor);
     // Leave the low service strip of the hangar heat main open.
     const gallery=max(V[0],W[0])>525&&min(V[0],W[0])<579&&
       max(V[1],W[1])>543.5&&min(V[1],W[1])<546.5;
     if(gallery||courtyards.some(s=>Geo.clipSite(s,V,W))||gateTurns.some(q=>dist(q,Geo.project(q,V,W))<4.55)){link=false;continue}
     out.near=false;
     out.quad(at(V,-.12),at(W,-.12),at(W,K),at(V,H),tint);
     out.near=true;
     if(i%3===0)out.quad(at(V,H),at(W,K),at(xy(u+w,.082),K),at(xy(u,.082),H),'#8f8573')
    }
    // A cross-section post at every join. Only the main silhouettes survive
    // the distance cut. Ground slope also determines each panel collider.
    for(let j=link?1:0;j<2;j++){
     let x=u+j*w,L=xy(x-.068,.046),R=xy(x+.068,.046);
     out.quad(at(L,-.14),at(R,-.14),at(R,h+.12),at(L,h+.12),shade);
     if(i===n-1||!link){
      L=xy(x,-.068);R=xy(x,.087);
      out.quad(at(L,-.14),at(R,-.14),at(R,h+.12),at(L,h+.12),shade)
     }
    }
    const divisions=city?5:i%3===0?4:2;
    for(let j=1;j<divisions;j++){
     const x=u+j*w/divisions;
     const t=city?.024:.014,L=xy(x-t,.027),R=xy(x+t,.027);
     out.quad(at(L,city?.24:-.09),at(R,city?.24:-.09),at(R,city?.74:K),at(L,city?.74:K),city?c:'#574e40')
    }
    const y0=min(floor(...V),floor(...W))-.16,y1=max(floor(...V)+H,floor(...W)+K);
    collider(M[0],(y0+y1)*.5,M[1],w,y1-y0,.117,ang);
    stats.metres+=w;stats.fences++;link=true
   }
  }
  // Existing Vitok masks provide grass, cabbage and orchard foliage. The
  // irregular burnt soil and leaf cards both retain their pattern at a dive.
  function parcel(center,angle,w,d){
   const xy=loc(center,angle),a=w*.5,b=d*.5;
   if(!outside(center,Math.hypot(a,b))||!viable(center,.8))return false;
   for(let i of [-1,0,1])for(let j of [-1,0,1]){
    const q=xy(a*i,b*j);
    if(!viable(q,.24)||inBed(q,.35)||abs(floor(...q)-floor(...center))>.48)return false
   }
   const rect={x:center[0],z:center[1],u:a,v:b,c:cos(angle),s:sin(angle)};
   fields.push(rect);
   for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++){
    const id=cell(center)+u+64*v;
    if(!bucket.has(id))bucket.set(id,[]);
    bucket.get(id).push(rect)
   }
   stats.gardens++;
   flat(xy,0,0,a+.15,b+.14,.077,pick(beds));
   const n=Math.max(3,Math.floor(w/.81)),step=w/n;
   let hue=pick(crop);
   const bare=roll()<.14;
   for(let j=0;j<n;j++){
    const u=(j+.5)*step-a,l=-b+.09+roll()*.25,r=b-.1-roll()*.22;
    const A=xy(u,l),B=xy(u,r);
    if(j===Math.ceil(n/2)&&roll()<.7)hue=pick(crop);
    const green=!bare&&roll()>.13;
    // Ridges and lighter sunlit edges follow the slope of each garden.
    for(const k of sides){
     const x=u+k*.415*step;
     out.material=232;
     out.quad(at(xy(x,l),.087),at(xy(x,r),.087),at(B,.169),at(A,.169),
      k<0?'#523d2d':(green?'#817047':'#86684f'))
    }
    if(!green)continue;
    const H=.29+roll()*.28;
    // Fragment the crop into low clusters so the row also reads from above.
    // Reuse the two cut-out leaf masks of the native hedge atlas, and
    // alternate the leaf pairs instead of leaving a continuous green stripe.
    const groups=Math.ceil((r-l)/1.31),span=(r-l)/groups;
    for(let i=0;i<groups;i++){
     if((stats.rows+13*i)%23===2)continue;
     const t=l+span*(i+.54),L=t-span*.6,R=t+span*.54;
     const bend=sin(i*4.29+u*7.9)*.113,high=H+.047*cos(t*4.1);
     for(const k of sides){
      const U=u+bend*.55,wing=U+k*step*(.34+.055*sin(i+u));
      out.material=(i+(k>0))%2?60:90;
      out.quad(at(xy(U,L),.132),at(xy(U,R),.133),
       at(xy(wing,R-.07),high),at(xy(wing+bend,L+.09),high+.039),hue)
     }
    }
    out.material=0;
    stats.rows++
   }
   out.material=0;
   return true
  }
  function tree(q,city){
   if(!viable(q,1.45)||inBed(q,.35)||!free(...q,2.1)||!city&&!outside(q,1.55))return false;
   const [x,z]=q,h=city?5.8+roll()*3.8:3.85+roll()*2.13,Y=floor(x,z),twist=roll()*PI;
   const xy=loc(q,twist);
   for(const k of sides)for(const d of sides){
    const t=xy(k*1.05,d*1.05);
    if(roof(...t)-floor(...t)>2.05)return false
   }
   out.near=false;
   for(let i=0;i<2;i++){
    const pos=loc(q,twist+i*PI*.5);
    out.quad(at(pos(-.143,0),-.13),at(pos(.143,0),-.13),at(pos(.074,0),.77*h),at(pos(-.076,0),.77*h),i?'#635344':'#4a4034')
   }
   collider(x,Y+h*.34,z,.247,h*.77,.247,twist);
   const color=pick(fruit);
   for(let i=0;i<5;i++){
    const t=loc(q,twist+i*2.39),w=h*(.159+roll()*.06);
    const pt=(u,y,v)=>{const [a,b]=t(u*w,v*w);return [a,Y+y*h,b,y*h]};
    const low=.24+i*.073,high=.81+i*.049;
    out.material=i&1?60:90;
    out.quad(pt(-1,low,.36),pt(1,low,.36),pt(.89,high,-.22),pt(-.88,high,-.22),i%3?color:pick(fruit));
    out.near=true;out.material=0;
    out.tri(pt(0,.27,0),pt(.05,.37,0),pt(.67,low+.21,.21),'#5f493e');
    out.near=false
   }
   out.near=true;
   flat(xy,0,0,.52,.49,.076,'#605134');
   if(city)stats.cityTrees++;else stats.cottageTrees++;
   return true
  }
  function fixture(q,angle,kind){
   if(!viable(q,1.1)||inBed(q,.74))return;
   const xy=loc(q,angle),y=floor(...q);
   for(let u of [-.9,.9])for(let v of [-.5,.5]){
    const t=xy(u,v);if(!viable(t,.16)||abs(floor(...t)-y)>.29)return
   }
   const box=(u,h,v,w,b,d,c)=>{
    const [x,z]=xy(u,v);out.box(x,y+h,z,w,b,d,c,angle)
   };
   const z0=q[1],x0=q[0];
   if(kind===0){
    // Weathered green refuse bin and an old fruit crate.
    box(-.23,.41,0,.96,1.02,.92,'#45514d');
    box(-.23,.94,0,1.05,.075,1.02,'#5e675f');
    box(.59,.16,.04,.57,.45,.69,'#7c5c44');
    box(.59,.39,.04,.47,.02,.59,'#534537');
    collider(x0,y+.41,z0,1.48,1.04,.92,angle)
   }else if(kind===1){
    // Round enamel rainwater barrel with a dark opening and steel bands.
    for(let i=0;i<7;i++){
     const P=(j,h,r=.39)=>at(xy(r*cos(2*PI*j/7),r*sin(2*PI*j/7)),h);
     out.quad(P(i,-.18),P(i+1,-.18),P(i+1,.97),P(i,.97),i%3?'#4c6066':'#44595e');
     out.quad(P(i,.82,.4),P(i+1,.82,.4),P(i+1,.88,.4),P(i,.88,.4),'#574e43');
     out.tri(P(i,.93),P(i+1,.93),[x0,y+.93,z0],'#272928')
    }
    collider(x0,y+.4,z0,.74,1.14,.74)
   }else{
    for(let k of sides)box(k*.71,.28,0,.15,.78,.56,'#645444');
    for(let j of [-1,0,1])box(0,.74,j*.25,1.92,.1,.23,'#837157');
    collider(x0,y+.33,z0,1.91,.92,.75,angle)
   }
   stats.props++
  }
  // Worn concrete aprons on the service side face lawns with a bent steel
  // carpet-beating frame on the other. Keep both carriageways unobstructed.
  function courtyard(xy,a,hand,w,h){
   const z=hand*9,x=hand*min(12.15,w*.5-15.15);
   const paver=(u,v,b,d,t,c)=>{
    out.material=233;
    out.quad(at(xy(u-b,v-d),t),at(xy(u+b,v-d),t),at(xy(u+b,v+d),t),at(xy(u-b,v+d),t),c);
    out.material=0
   };
   const endX=w*.5-11.42,endZ=h*.5-11.42;
   for(const k of sides){
    // Slabs at the narrow entrances and worn side paths. Thin seams and
    // grass cards are only drawn near the camera.
    const U=k*hand,span=endZ-4.9,v0=4.9+span/2;
    paver(U*5.61,hand*v0,.77,span*.5,.089,'#625f55');
    const n=Math.ceil(span/1.76);
    for(let i=0;i<n;i++)paver(U*5.61,hand*(4.9+span*(i+.5)/n),.736,span*.5/n-.041,.099,i%3?'#888174':'#817c72');
    paver(U*(endX+6.37)*.5,hand*(endZ-.71),(endX-6.37)*.5,.75,.084,'#817c70');
    // Concrete kerbstones taper off at each opening.
    for(let j=0;j<n;j++){
     const [X,Z]=xy(U*4.77,hand*(5.2+(span-.42)*(j+.5)/n));
     out.box(X,floor(X,Z)+.088,Z,.155,.137,(span-.42)/n-.078,j%3?'#8f8779':'#787366',a)
    }
   }
   const b=min(5.36,endX-6.42),u=(6.42+b);
   paver(u*hand,hand*8.83,b,4.4,.08,'#66635d');
   for(let j=0;j<4;j++){
    const U=hand*(u+b*(.5*j-.75));
    paver(U,hand*8.83,b*.25-.033,4.3,.091,j===2?'#73736b':'#6d6c65');
    for(let k=0;k<4;k++){
     if((k+j)%5===0)continue;
     paver(U-hand*b*.243,hand*(5.84+1.79*k),.052,.74,.106,'#bdb49b')
    }
    if(j%2)paver(U,hand*12.16,b*.18,.067,.111,'#b5aa92')
   }
   flat(xy,-x,z,min(4.5,endX-abs(x)),3.66,.08,'#65643d');
   for(let i=0;i<11;i++){
    const U=-x+sin(i*4.72)*2.77,V=z+cos(i*3.13)*2.31;
    const t=xy(U,V);
    if(roof(...t)>floor(...t)+.19)continue;
    out.material=30;
    out.quad(at(xy(U-.48,V),.055),at(xy(U+.63,V),.056),at(xy(U+.43,V+.26),.64),at(xy(U-.58,V+.26),.57),i%2?'#91804d':'#7a753f')
   }
   out.material=0;
   // Narrow rack to the side of the footpath. Check all three contact
   // footprints before drawing. The air below the crossbar remains open.
   const pos=(u,h)=>at(xy(-hand*(u+9.87),hand*5.92),h);
   if([-1.53,0,1.53].some(k=>!viable(xy(-hand*(9.87+k),5.92*hand),.83)))return;
   const height=2.12,steel='#5b5645';
   for(const k of sides){
    const [X,Y,Z]=pos(k*1.53,.975);
    out.box(X,Y,Z,.085,2.38,.085,steel,a);
    collider(X,Y,Z,.085,2.38,.085,a);
    out.box(X,Y-.84,Z,.23,.33,.23,'#797266',a)
   }
   const [X,Y,Z]=pos(0,height);
   out.box(X,Y,Z,3.32,.08,.08,'#564e43',a);
   collider(X,Y,Z,3.32,.08,.08,a);
   stats.racks++
  }
  out.near=true;out.material=0;
  for(const [id,b]of (p.homes||[]).entries()){
   if(b.shop)continue;
   const {w,h,q,ang,s}=b,xy=loc(q,ang),l=w*.5+.92,d=h*.5;
   const hand=s<0?1:-1;
   const far=d+7.86+roll()*1.7;
   if(!parcel(xy(hand*w*.207,s*(d+4.4)),ang,4.4,6.45)&&
      !parcel(xy(hand*w*.191,s*(d+3.46)),ang,3.38,4.1)){
    parcel(xy(-hand*.79,s*(d+7.62)),ang+PI*.5,3.71,6.05)
   }
   const tint=pick(lineColor);
   if(roll()<.74)fence(xy(-l,-s*(d+2.25)),xy(-l,s*far),tint);
   if(roll()<.51)fence(xy(l,-s*(d+2.25)),xy(l,s*far),tint);
   if(roll()<.63)fence(xy(-l,s*far),xy(l,s*far),tint);
   const corner=xy(-hand*w*.26,s*(d+5.23));
   if(roll()<.74&&!tree(corner,false))tree(xy(hand*w*.305,-s*(d+1.41)),false);
   if(id%3===0)fixture(xy(-hand*.39,s*(d+2.09)),ang,id%2)
  }
  for(const s of p.sites){
   const {x,y:z,w,h,type,angle:a}=s,xy=loc([x,z],a);
   if(type==='court'){
    for(const hand of sides){
     courtyard(xy,a,hand,w,h);
     for(const [u,v]of [[7.44,-7.72],[10.23,-7.61],[7.94,-13.21],[7.2,12.3],[7.71,7.27],[11.3,-13.8]]){
      const U=u*hand,V=v*hand;
      if(u<w/2-13.2&&abs(v)<h/2-13.19)tree(xy(U,V),true)
     }
     fence(xy(6.82*hand,-5.18*hand),xy((w*.5-13)*hand,-5.18*hand),'#405451',true);
     fixture(xy(7.5*hand,-10.51*hand),a,0);
     fixture(xy(11.71*hand,-6.86*hand),a,2)
    }
   }else if(type==='slab'){
    for(const k of sides){
     tree(xy(k*3.18,7.49),true);
     fence(xy(k*3.28,10.06),xy(k*(w*.5-2),10.06),'#605949',true);
     fixture(xy(k*(w*.5-2),.7),a,0)
    }
   }
  }
  out.near=oldNear;out.material=oldMat;
  if(ctx.inspectYards)ctx.inspectYards(stats,fields)
 }
 parcels();
 Terrain=Race=Utilities=Lake=Rail=null
}
G.VitokBuildings={build};
})(globalThis);
