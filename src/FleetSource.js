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
  pack(indexed=false){
    // Static geometry stores both its true elevation and the authored height
    // above the local surface. Dynamic models keep the compact 16-byte format.
    const stride=this.level?5:4;
    const buffer=new ArrayBuffer(this.triangles*3*stride*4), floats=new Float32Array(buffer), bytes=new Uint8ClampedArray(buffer);
    const chunks=[];let offset=0;
    const groups=Array.from(this.buckets.values());
    if(indexed&&this.chunked)groups.sort((a,b)=>a.order-b.order);
    const parents=new Map();
    for(const g of groups){
      const a=g.data.subarray(0,g.size);
      const c={land:g.land,masked:g.masked,distant:g.distant,start:offset,count:a.length/7,
        xmin:g.xmin,xmax:g.xmax,zmin:g.zmin,zmax:g.zmax,ymin:Infinity,ymax:-Infinity,
        x:(g.xmin+g.xmax)/2,z:(g.zmin+g.zmax)/2,r:Math.hypot(g.xmax-g.xmin,g.zmax-g.zmin)/2};
      chunks.push(c);
      if(this.chunked&&!g.distant){
        let range=parents.get(g.parent);
        if(!range){range={l:Infinity,r:-Infinity,t:Infinity,b:-Infinity};parents.set(g.parent,range);}
        range.l=Math.min(range.l,c.xmin);range.r=Math.max(range.r,c.xmax);
        range.t=Math.min(range.t,c.zmin);range.b=Math.max(range.b,c.zmax);
        c.range=range;
      }
      for(let i=0;i<a.length;i+=7){
        const j=offset*stride,k=(j+stride-4)*4;
        const material=Math.abs(a[i+6]);
        floats[j]=a[i];floats[j+1]=a[i+1];floats[j+2]=a[i+2];
        if(this.level){
          floats[j+3]=a[i+1];
          floats[j+1]+=this.level(a[i],a[i+2]);
          if(material>=24&&material<=104){
            floats[j+1]+=Terrain.cut(a[i],a[i+2]);
            floats[j+3]=material<54?Number(a[i+1]>0):Number(a[i+6]>0);
          }
        }
        c.ymin=Math.min(c.ymin,floats[j+1]);c.ymax=Math.max(c.ymax,floats[j+1]);
        bytes[k+12]=a[i+3];bytes[k+13]=a[i+4];bytes[k+14]=a[i+5];bytes[k+15]=material;offset++;
        if(g.land&&this.level){
          // Interpolate the directional light across neighbouring ground tiles.
          const X=a[i],Z=a[i+2];
          const dx=Terrain.level(X+2,Z)-Terrain.level(X-2,Z)+Terrain.cut(X+2,Z)-Terrain.cut(X-2,Z);
          const dz=Terrain.level(X,Z+2)-Terrain.level(X,Z-2)+Terrain.cut(X,Z+2)-Terrain.cut(X,Z-2);
          bytes[k+12]=128+86*(.86*dx-.51*dz)/Math.hypot(4,dx,dz);
        }
      }
      g.data=null;
    }
    this.buckets.clear();
    for(const r of parents.values()){
      r.x=(r.l+r.r)*.5;r.z=(r.t+r.b)*.5;r.radius=Math.hypot(r.r-r.l,r.b-r.t)*.5;
    }
    const result={bytes:new Uint8Array(buffer),chunks,count:offset,stride:stride*4};
    if(indexed)compact(result);
    return result;
  }
}
// Compact the interleaved buffer in place. Treat all words (including
// material, face colour and UV flags) as part of the key. Each draw range
// uses local 16-bit indices, valid on WebGL 1 without optional extensions.
function compact(g){
  const words=new Uint32Array(g.bytes.buffer),stride=g.stride/4;
  const ids=g.indices=new Uint16Array(g.count),parts=g.parts=[];
  let capacity=256;
  while(capacity<g.count*1.6&&capacity<131072)capacity*=2;
  const keys=new Uint32Array(capacity),mask=capacity-1;
  let next=0,base=0;
  function block(start){
    parts.push({base,start,count:0});keys.fill(0);
  }
  block(0);
  const old=g.chunks;g.chunks=[];
  for(const c of old){
    let start=c.start;
    const end=start+c.count;
    while(start<end){
      if(next-base+Math.min(65532,end-start)>65532){
        base=next;block(start);
      }
      const stop=Math.min(end,start+65532);
      const section={...c,base,start,count:stop-start};
      g.chunks.push(section);parts[parts.length-1].count+=section.count;
      for(let i=start;i<stop;i++){
        const s=i*stride;
        let h=words[s];
        for(let k=1;k<stride;k++)h=Math.imul(h^words[s+k],0x9e3779b1);
        h=(h^(h>>>16))&mask;
        for(;;){
          const q=keys[h]-1;
          if(q<0){
            const d=next*stride;
            for(let k=0;k<stride;k++)words[d+k]=words[s+k];
            keys[h]=next+1;ids[i]=next-base;next++;break;
          }
          let k=0;
          while(k<stride&&words[q*stride+k]===words[s+k])k++;
          if(k===stride){ids[i]=q-base;break;}
          h=(h+1)&mask;
        }
      }
      start=stop;
    }
  }
  g.bytes=g.bytes.subarray(0,next*g.stride);
}
G.Mesh=Mesh;
})(window);

;// Local +Z points forward. The same geometry is reused across the two eyes.
(() => {
    'use strict';
    const sizes = window.vehicleSize = [
        [2.02, 1.86, 5.32], [2.10, 2.06, 4.84], [2.06, 2.17, 4.48],
        [2.78, 3.11, 8.44], [2.70, 3.48, 7.84], [3.04, 2.53, 7.04],
        [3.48, 2.80, 6.72], [3.48, 2.80, 6.72]
    ];
    sizes[9]=[2.96,3.55,6.64];
    sizes[10]=[2.66,3.46,7.88];
    // Keep the length and midpoint on each panel. Halve the width and
    // the centre-to-centre distance of paired stripes at both LODs.
    const stripeScale = window.vehicleStripeScale = .4;
    window.vehicleMarks = (friendly, spacing, mid=0) =>
        friendly ? [mid] : [mid-spacing/2, mid+spacing/2];
    const sides = [-1, 1], black = '#212323', rubber = '#302f2b', steel = '#62635f';
    const dust = '#857762', oxide = '#734c35', seal = '#282c2e', glass = '#36454b';
    const rim = '#898b80', white = '#ffffff', silver = '#aaa699';
    const amber = '#ba763c', head = '#e5d7b6', tail = '#a13729';
    // Restrained variations of the same sun-faded olive paint.
    const paints = [
        ['#727852', '#51583c', '#858962'], ['#686f51', '#464e3a', '#818769'],
        ['#7a8061', '#585f47', '#919675'], ['#686e46', '#4f5339', '#7f845c'],
        ['#777a54', '#51583b', '#8c8e66'], ['#646d50', '#464e38', '#78815f'],
        ['#72764b', '#4b523b', '#878b62']
    ];
    window.buildVehicle = function (m, type, friendly, detail=true) {
        if(type===9)return window.mobileModels.tracked(m,friendly,detail,false);
        if(type===10)return window.mobileModels.truck(m,friendly,detail,false);
        const [width, height, length] = sizes[type], end = length / 2, side = width / 2;
        const [paint, low, high] = paints[type], marks = window.vehicleMarks(friendly, .226);
        const box = (...args) => m.box(...args);
        const flat = (...args) => m.flat(...args);
        function panel(x, y, z, w, h, color) {
            const l = x - w / 2, r = x + w / 2, b = y - h / 2, t = y + h / 2;
            m.quad([l,b,z], [r,b,z], [r,t,z], [l,t,z], color);
        }
        function flank(x, y, z, d, h, color) {
            const l = z - d / 2, r = z + d / 2, b = y - h / 2, t = y + h / 2;
            m.quad([x,b,l], [x,b,r], [x,t,r], [x,t,l], color);
        }
        // Small, three-sided sections catch a line of sky light even when
        // the eye sees an otherwise edge-on handrail or folded window trim.
        function rod(a,b,d,col) {
            const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2];
            const len=Math.hypot(x,y,z),k=Math.hypot(x,z);
            if(len<.00001)return;
            const dx=k?z*d/k:d,dz=k?-x*d/k:0;
            const u=dz*y/len,v=(dx*z-dz*x)/len,w=-dx*y/len;
            const ring=([x,y,z])=>[[x+dx,y,z+dz],[x-.5*dx+.86*u,y+.86*v,z-.5*dz+.86*w],
              [x-.5*dx-.86*u,y-.86*v,z-.5*dz-.86*w]];
            const r=ring(a),t=ring(b);
            for(let i=0;i<3;i++){const j=(i+1)%3;m.quad(r[i],r[j],t[j],t[i],col);}
        }
        function line(points,r,c) {
            for(let i=1;i<points.length;i++)rod(points[i-1],points[i],r,c);
        }
        // Irregular, dried streaks. Both liveries use the same positions.
        function stains(x,y,z,h,d,n){
            const q=(u,v)=>[x,y+v*h,z+u*d];
            for(let i=0;i<n;i++){
                const v=.26+.19*Math.sin(i*7.77+type);
                const u=.91*((i*.618034+type*.37)%1)-.445;
                const f=.28+.13*Math.cos(i*13.73);
                m.tri(q(u,v),q(u+.024,-.449),q(u+.039,-.398),i%4?'#625d48':'#615140');
                if(i%2===0)m.tri(q(u,-.28),q(u+.051,-.41),q(u+.014,f-.4),'#897860');
            }
        }
        function detailsWheel(s,z,cy,r,inner,edge) {
            const truck=type===3||type===4,heavy=type>=3;
            const a=(u,k,x)=>[s*x,cy+r*k*Math.cos(u),z+r*k*Math.sin(u)];
            const n=heavy?8:12;
            // Dished steel centre with outward-facing catches. The light
            // tyre edge is broken at the bottom where mud collects.
            for(let i=0;i<n;i++){
                const j=i*2*Math.PI/n,t=(i+1)*2*Math.PI/n;
                const f=heavy?.51:.57;
                m.quad(a(j,f,side-.014),a(t,f,side-.014),
                       a(t,f-.05,side-.003),a(j,f-.05,side-.003),i%4?rim:'#716350');
                if(!heavy){
                    m.quad(a(j,.79,side-.018),a(t,.79,side-.018),
                           a(t,.764,side-.014),a(j,.764,side-.014),i%4?'#4c463a':'#695d4e');
                    m.quad(a(j,.926,side-.014),a(j+.22,.913,side-.014),
                           a(j+.23,.833,side-.014),a(j+.081,.844,side-.014),i%3?'#3e3a34':'#564e43');
                }
            }
            m.wheel();
            if(type===5)return;
            // A flared, stepped wheel-arch and flexible rubber mud flap.
            const lip=truck?1.12:1.13;
            for(let i=0;i<10;i++){
                const j=(i-5)*Math.PI/10,t=j+Math.PI/10,wide=lip+(truck?.07:.105);
                const p=(u,k,x)=>a(u,k,side+x);
                m.quad(p(j,lip,-.012),p(t,lip,-.012),p(t,wide,-.031),p(j,wide,-.031),i%4?low:'#606041');
                m.quad(p(j,wide,-.031),p(t,wide,-.031),p(t,wide,-.119),p(j,wide,-.119),i%3?paint:high);
                if(!truck)m.quad(p(j,lip-.033,-.006),p(t,lip-.033,-.006),p(t,lip,-.012),p(j,lip,-.012),seal);
            }
            if(truck)return;
            const back=z-r*1.206;
            const p=(x,t,d=0)=>[s*x,cy*(.412+.698*t),back-.075*(1-t)+d];
            m.quad(p(inner,0),p(side-.018,0),p(side-.021,1),p(inner,1),rubber);
            for(let i=0;i<4;i++){
                const x=inner+.033+i*.057;
                m.tri(p(x,.056,-.004),p(x+.014,.049,-.004),p(x+.024,.431+i*.083,-.004),'#635848');
            }
            for(let j=0;j<10;j++){
                const u=-1.52+j*.099,dx=.018*Math.sin(j*11.2);
                m.tri(a(u,.989,side-.004),a(u+.021,1.119,side-.004),
                      a(u+.082+dx,1.037,side-.004),j%3?'#645848':'#736756');
            }
        }
        // Horizontal rings with clipped corners, for pressed steel and rounded roofs.
        function loft(rows, colors) {
            const ring = ([y,x,a,b,r]) => [
                [-x+r,y,a],[x-r,y,a],[x,y,a+r],[x,y,b-r],
                [x-r,y,b],[-x+r,y,b],[-x,y,b-r],[-x,y,a+r]
            ];
            let last;
            rows.forEach((row,i)=>{
                const next=ring(row);
                if(i)for(let k=0;k<8;k++){
                    const j=(k+1)%8;
                    m.quad(last[k],last[j],next[j],next[k],colors[i-1]);
                }
                last=next;
            });
            for(let i=1;i<7;i++)m.tri(last[0],last[i],last[i+1],colors[colors.length-1]);
        }
        function diskZ(x,y,z,r,color,n=12){
            const p=t=>[x+r*Math.cos(t*2*Math.PI/n),y+r*Math.sin(t*2*Math.PI/n),z];
            for(let i=1;i<n-1;i++)m.tri(p(0),p(i),p(i+1),color);
        }
        function lamp(x,y,z,r,bulb=head) {
            diskZ(x,y,z,r*1.25,black);
            diskZ(x,y,z+.006,r*1.09,silver);
            diskZ(x,y,z+.012,r*.86,bulb);
            panel(x,y+.017,z+.017,r*1.24,r*.14,'#f1e7d2');
        }
        function spare(x,y,z,r) {
            const n=16, depth=r*.61;
            const pt=(i,d,k=1)=>[x+r*k*Math.cos(i*2*Math.PI/n),y+r*k*Math.sin(i*2*Math.PI/n),z+d];
            for(let i=0;i<n;i++){
                m.quad(pt(i,0),pt(i+1,0),pt(i+1,depth),pt(i,depth),i%2?rubber:'#414039');
                m.quad(pt(i,0),pt(i+1,0),pt(i+1,-.027,.88),pt(i,-.027,.88),'#46453f');
            }
            diskZ(x,y,z+depth,r,rubber,n);
            diskZ(x,y,z-.03,r*.89,rubber,n);
            diskZ(x,y,z-.035,r*.577,rim);
            diskZ(x,y,z-.04,r*.485,low);
            diskZ(x,y,z-.045,r*.236,black,8);
            for(let i=0;i<5;i++){
                const a=i*Math.PI*.4;
                diskZ(x+Math.cos(a)*r*.338,y+Math.sin(a)*r*.338,z-.048,r*.089,black,6);
            }
        }
        // Each section is [height, longitudinal position, half-width].
        function shell(points, base, edges = []) {
            const make = s => points.map(([y,z,w]) => [s*w,y,z]);
            const l = make(-1), r = make(1);
            for (let i=0; i<points.length; i++) {
                const j=(i+1)%points.length;
                m.quad(l[i],r[i],r[j],l[j],edges[i]||base);
                if (i && j) {
                    m.tri(l[0],l[i],l[j],base);
                    m.tri(r[0],r[i],r[j],base);
                }
            }
        }
        function disc(x, y, z, r, color, n = 10) {
            const ring = Array.from({length:n}, (_,i) => {
                const t = (i+.5)*Math.PI*2/n;
                return [x, y+Math.cos(t)*r, z+Math.sin(t)*r];
            });
            for (let i=1;i<n-1;i++) m.tri(ring[0],ring[i],ring[i+1],color);
        }
        function wheelset(r, tread, axles) {
            const heavy=type>=3, n=heavy?18:20, cy=r+.038;
            for (const z of axles) {
                box(0,cy,z,width-tread,.15,.19,'#22231f');
                for (const s of sides) {
                    const edge=side-.061, inner=edge-tread;
                    const track=(inner+edge)*.5;
                    if(detail){
                        m.wheel(cy,z,r,track);
                        detailsWheel(s,z,cy,r,inner,edge);
                    }
                    m.wheel(cy,z,r,track);
                    const point=(i,x,k=1)=>{
                        const t=(i+.5)*Math.PI*2/n, radius=r*k/Math.cos(Math.PI/n);
                        return [s*x,cy+Math.cos(t)*radius,z+Math.sin(t)*radius];
                    };
                    const ring=(i,a,x,ra,b,y,rb,color)=>{
                        m.quad(point(i,x,ra),point(i+a,x,ra),point(i+b+a,y,rb),point(i+b,y,rb),color);
                    };
                    // Chamfered sidewalls, with alternating diagonal grooves wrapping
                    // round the shoulder. The lowest tread stays clear of the shadow.
                    for(let i=0;i<n;i++){
                        ring(i,1,inner,1,0,edge,1,'#262722');
                        ring(i,1,edge,1,0,side-.027,.865,'#34332e');
                        ring(i,.71,inner,1.008,i%2?.24:-.24,edge+.005,1.008,i%3?'#4a473b':'#565143');
                        ring(i,.71,edge+.005,1.008,i%2?-.08:.08,side-.023,.889,i%2?'#524e41':'#423e37');
                    }
                    if(type===5)for(let i=0;i<n;i+=2){
                        ring(i,.379,side-.022,.979,.523,side-.019,.705,i%3?'#4c4840':'#3e3a32');
                    }
                    disc(s*inner,cy,z,r,black,n);
                    disc(s*(side-.036),cy,z,r*1.061,'#1d1c19',n);
                    disc(s*(side-.027),cy,z,r*.9,'#292926',n);
                    // Recessed split steel rim and proud hub. The holes and fasteners
                    // sit on two circles so the pattern survives a side-on view.
                    const alloy=type===1,rimRad=heavy?.575:.632,holes=alloy?5:heavy?8:6;
                    disc(s*(side-.024),cy,z,r*rimRad,alloy?'#bebeb4':heavy?'#8f8570':'#837e6e',14);
                    disc(s*(side-.021),cy,z,r*(rimRad-.042),'#3c3b35',14);
                    disc(s*(side-.018),cy,z,r*(rimRad-.089),alloy?'#2e2f2c':heavy?'#6c6857':'#636359',14);
                    disc(s*(side-.013),cy,z,r*.261,alloy?silver:'#2a2a27',10);
                    disc(s*(side-.009),cy,z,r*.192,alloy?'#bcbdb3':'#555248',10);
                    disc(s*side,cy,z,r*.101,alloy?'#666964':'#24231f',8);
                    const p=(t,x,k)=>[s*x,cy+r*k*Math.cos(t),z+r*k*Math.sin(t)];
                    for(let j=0;j<holes;j++){
                        const a=2*Math.PI*j/holes, co=r*Math.cos(a), si=r*Math.sin(a);
                        if(alloy){
                            // Five split silver spokes around the recessed centre.
                            for(const sign of sides){
                                const t=a+sign*.161;
                                m.quad(p(t-.131,side-.01,.194),p(t+.131,side-.01,.194),
                                    p(t+.084,side-.012,.61),p(t-.084,side-.012,.61),sign>0?'#cbcbbf':'#a9aaa0');
                            }
                        }else{
                            const k=rimRad-.18;
                            disc(s*(side-.015),cy+k*co,z+k*si,r*.073,'#161712',5);
                        }
                        disc(s*(side-.004),cy+.202*co,z+.202*si,r*.039,alloy?'#494a44':silver,4);
                    }
                    // Irregular dried mud keeps the rolling phase legible at speed.
                    const patch=2.31+z*1.72;
                    m.quad(p(patch,side-.008,.705),p(patch+.346,side-.007,.747),
                        p(patch+.188,side-.008,.91),p(patch+.072,side-.008,.841),'#786954');
                    m.wheel();
                    for(let j=-4;j<4;j++){
                        const a=j*.3927,b=a+.3927;
                        m.quad(p(a,side-.022,1.004),p(b,side-.022,1.004),p(b,side-.022,1.09),p(a,side-.022,1.09),black);
                        m.quad(p(a,side-.016,1.09),p(b,side-.016,1.09),p(b,side-.035,1.205),p(a,side-.035,1.205),type===5?seal:low);
                        m.quad(p(a,side-.035,1.205),p(b,side-.035,1.205),
                            p(b,inner,1.205),p(a,inner,1.205),type===5?'#46453f':j===-2?high:paint);
                    }
                    const flap=cy*.57;
                    m.quad([s*inner,flap*1.94,z-r*1.09],[s*edge,flap*1.94,z-r*1.09],
                        [s*edge,flap*.54,z-r*1.18],[s*inner,flap*.56,z-r*1.18],black);
                    panel(s*(edge-tread*.5),flap*.61,z-r*1.18-.005,tread*.95,flap*.12,'#665e4e');
                }
            }
        }
        function roof(z,w,d,base=low) {
            loft([[height-.121,w*.519,z-.506*d,z+.506*d,.075],
                  [height-.066,w*.506,z-.497*d,z+.5*d,.091],
                  [height-.014,w*.464,z-.479*d,z+.479*d,.149]],
                 [base,type<=1?high:paint]);
            for(const x of marks)flat(w*x,height,z,w*.2096*stripeScale,d*.935,white);
            for(const s of sides) {
                flat(s*w*.438,height-.007,z,w*.017,d*.841,low);
                for(let i=0;i<4;i++)flat(s*w*.42,height-.006,z+(i-1.6)*d*.21,.031,.13+i*.025,i%2?dust:oxide);
            }
        }
        function rear(y,w,h,z=-end+.052,x=0) {
            panel(x,y,z,w,h,low);
            for(const u of marks) panel(x+u*w,y,z-.018,w*.2064*stripeScale,h*.961,white);
            for(const s of sides) {
                panel(x+s*w*.47,y,z-.014,.035,h,seal);
                panel(x+s*w*.437,y+h*.32,z-.022,.062,.047,silver);
            }
        }
        // Recessed windows with raised pillars, dusty glass and faded reflection strips.
        function cabin(back, front, bottom, top, half, rake, panes, color=paint) {
            const left=back+.123, right=front-rake, upper=half-.096;
            const y = t => bottom+(top-bottom)*t, split=type===3||type===4?.018:0;
            shell([[bottom,back,half],[top,left,upper],[top,right,upper],[bottom,front,half]],
                color,[seal,high,seal]);
            for(const s of sides){
                const win = (t,u) => [s*(half-.096*t+.012),y(t),back+.123*t+u*(front-back-t*(rake+.123))];
                for(let i=0;i<panes;i++){
                    // The long-box cab has a narrow rear quarterlight.
                    const cuts=type===0?[0,.341,1]:type===1?[0,.309,.616,1]:null;
                    const edge=type===1?.009:.014;
                    const a=(cuts?cuts[i]:i/panes)+edge,b=(cuts?cuts[i+1]:(i+1)/panes)-edge;
                    const bevel=.066;
                    const port=(v,t,off=0)=>{
                        const p=win(t,a+(b-a)*v);p[0]+=s*off;return p;
                    };
                    const lo=type===1?.04:.069, hi=type===1?.954:.93;
                    const pts=[[0,lo+.105],[bevel,lo],[1-bevel,lo],[1,lo+bevel],[1,.81],[.923,hi],[.082,hi],[0,.804]];
                    for(let k=1;k+1<pts.length;k++)m.tri(port(...pts[0]),port(...pts[k]),port(...pts[k+1]),'#131918');
                    const pane=(v,t,d=0)=>port(.055+v*.89,.066+t*.868,.005+d);
                    for(let k=1;k+1<pts.length;k++)m.tri(pane(...pts[0]),pane(...pts[k]),pane(...pts[k+1]),type===1?(i===panes-1?'#354553':'#26333e'):i===panes-1?glass:'#242e31');
                    m.quad(pane(.066,.81,.005),pane(.093,.909,.005),pane(.93,.909,.005),pane(.93,.673,.005),'#4f5c60');
                    m.tri(pane(.081,.716,.005),pane(.529,.79,.005),pane(.25,.414,.005),'#424e53');
                    m.quad(port(0,.046,.006),port(1,.046,.006),port(1,.014,.006),port(0,.014,.006),high);
                    if(detail){
                        // Folded, bevelled surrounds separate panes from
                        // the body at glancing angles, especially in VR.
                        const lip=(u,t,off=0)=>port(.009+u*.978,.016+t*.963,.011+off);
                        for(let j=0;j<pts.length;j++){
                            const a=pts[j],b=pts[(j+1)%pts.length];
                            m.quad(port(a[0],a[1],.005),port(b[0],b[1],.005),
                                   lip(...b),lip(...a),j===1?steel:j>4?low:seal);
                        }
                        const a=(u,v)=>pane(u,v,.013);
                        // Reflections of the cloud break and two faceted
                        // silhouettes just behind the side glass.
                        m.quad(a(.124,.728),a(.595,.649),a(.765,.711),a(.191,.786),'#627073');
                        m.tri(a(.626,.621),a(.92,.56),a(.909,.692),'#4a5759');
                        m.quad(a(.109,.13),a(.894,.13),a(.862,.216),a(.282,.294),'#283337');
                        m.quad(a(.39,.224),a(.473,.199),a(.409,.623),a(.379,.583),'#394645');
                        if(type!==2||i===3){
                            rod(port(.056,.981,.027),port(.959,.981,.027),.022,seal);
                            rod(port(.056,.957,.037),port(.959,.957,.037),.009,rim);
                        }
                    }
                    if(type===2||type===3||type===4){
                        const v=type===2?.521:.77;
                        m.quad(port(v,.046,.019),port(v+.034,.046,.019),port(v+.034,.934,.019),port(v,.934,.019),seal);
                    }
                }
                const mirror=Math.min(side,half+.196),reach=mirror-half;
                if(type!==3 && type!==4){
                    box(s*(half+.5*reach-.026),bottom+.079,front-.14,reach+.047,.054,.071,seal);
                    box(s*(mirror-.091),bottom+.127,front-.169,.18,.172,.143,low);
                    panel(s*(mirror-.091),bottom+.127,front-.247,.133,.123,'#829093');
                }
                const frontP = (u,t,off) => [u*(half-t*.096),y(t),front-t*rake+off];
                m.quad(frontP(s*split,.07,.009),frontP(s*.93,.07,.009),
                    frontP(s*.93,.924,.009),frontP(s*split,.924,.009),'#46575e');
                m.quad(frontP(s*split,.91,.016),frontP(s*.918,.91,.016),
                    frontP(s*.918,s===1?.60:.79,.016),frontP(s*split,.697,.016),'#657276');
                m.quad(frontP(s*.093,.099,.022),frontP(s*.74,.226,.022),
                    frontP(s*.74,.26,.022),frontP(s*.093,.13,.022),black);
                if(detail){
                    const a=(u,v,d=.031)=>frontP(s*u,v,d);
                    // Recessed windscreen seals, rain channels and separate
                    // wiper pivots against a reflection of the skyline.
                    line([a(.931,.087),a(.941,.798),a(.896,.935),a(split,.935)],.022,seal);
                    rod(a(.967,.081),a(.969,.912),.019,high);
                    rod(a(.078,.08),a(.938,.079),.008,rim);
                    rod(a(.247,.04,.05),a(.462,.188,.041),.015,black);
                    rod(a(.104,.12,.044),a(.721,.245,.044),.015,'#1d2426');
                    m.quad(a(.059,.133,.02),a(.869,.133,.02),a(.867,.283,.02),a(.51,.258,.02),'#333e40');
                    m.tri(a(.932,.306,.02),a(.345,.418,.02),a(.929,.527,.02),'#526366');
                    m.quad(a(.105,.628,.019),a(.319,.544,.019),a(.818,.614,.019),a(.52,.638,.019),'#617071');
                    m.tri(a(.419,.77,.024),a(.834,.682,.024),a(.876,.798,.024),'#748082');
                    // Shallow visor lip. Both halves meet at the centre.
                    m.quad(a(0,.962,.024),a(.951,.951,.024),a(.891,1.006,.082),a(0,1.013,.09),low);
                    if(type<3){
                        const x=s*(mirror-.087),z=front-.162;
                        // Rounded corners and a small amber mirror repeater.
                        for(const dir of sides){
                            const p=(v,t,off)=>[x+s*v,bottom+.123+dir*t,z+off];
                            m.quad(p(-.061,.082,.041),p(.072,.082,.044),p(.048,.051,.094),p(-.059,.038,.094),paint);
                        }
                        panel(x,bottom+.123,z+.096,.129,.076,paint);
                        panel(x+s*.033,bottom+.131,z+.098,.072,.022,amber);
                        rod([x,bottom+.054,z],[s*(half-.082),bottom+.036,front-.087],.026,seal);
                    }
                }
                if(s===1 && type===3){
                    const base = frontP(.577,.584,.027);
                    for(const [a,b] of [[.35,.76],[.71,.884],[.77,.5],[.29,.24],[.43,.585]]){
                        m.tri(base,frontP(.557,.593,.027),frontP(a,b,.027),'#94a1a0');
                    }
                }
                // A dark lip just inside the glass, a dust line, and two slim wiper arms.
                for (const [t,col] of [[.078,black],[.902,seal],[.828,'#758183']]) {
                    const d=t===.828?.017:.026;
                    m.quad(frontP(s*split,t,.019),frontP(s*.935,t,.019),
                        frontP(s*.935,t+d,.019),frontP(s*split,t+d,.019),col);
                }
                m.quad(frontP(s*.241,.05,.024),frontP(s*.288,.054,.024),
                    frontP(s*.48,.187,.024),frontP(s*.435,.197,.024),seal);
                const backP = (u,t) => [u*(half-t*.096),y(t),back+t*.123-.007];
                const seam=type===2?.049:0;
                m.quad(backP(.903*s,.084),backP(seam*s,.084),backP(seam*s,.891),backP(s*.903,.891),glass);
                const reflect=(u,t)=>{const a=backP(u*s,t);a[2]-=.006;return a;};
                m.quad(reflect(.875,.707),reflect(seam,.56),reflect(seam,.851),reflect(.875,.851),'#5c686b');
                if(type<=2)for(let k=0;k<4;k++){
                    const t=.16+k*.136;
                    m.quad(reflect(.856,t),reflect(seam,t),reflect(seam,t+.009),reflect(.856,t+.009),'#272f32');
                }
            }
            box(0,top+.018,(left+right)*.5,2*upper+.1,.098,right-left+.055,color);
            return [(left+right)*.5,2*upper,right-left];
        }
        function doors(x, bottom, top, start, stop, count) {
            const cuts=type===0?[0,.341,1]:null;
            for(const s of sides){
                for(let i=0;i<count;i++){
                    const z=start+(stop-start)*(cuts?cuts[i]:i/count);
                    const span=(stop-start)*(cuts?cuts[i+1]-cuts[i]:1/count);
                    const handle=z+Math.min(span*.26,.194);
                    flank(s*(x+.006),(top+bottom)/2,z,.023,top-bottom,low);
                    flank(s*(x+.008),(top+bottom)/2,z+.021,.009,top-bottom,high);
                    for(let j=0;j<4;j++){
                        const y=bottom+.035+j*.006, zz=z+.071+j*.112;
                        const x2=s*(x+.011);
                        m.tri([x2,y,zz],[x2,y,zz+.128],[x2,y+.178-.04*j,zz+.058],j%2?low:'#706151');
                    }
                    flank(s*(x+.011),top-.112,handle,.197,.061,black);
                    box(s*(x+.028),top-.096,handle,.038,.033,.157,seal);
                    flank(s*(x+.048),top-.087,handle,.135,.009,rim);
                    if(detail){
                        const X=s*(x+.021),v=top-bottom;
                        flank(X,bottom+.086,z+span*.49,span*.854,.043,low);
                        flank(X,bottom+.11,z+span*.49,span*.833,.014,high);
                        flank(X,bottom+v*.345,z+span-.036,.018,v*.596,seal);
                        flank(X,bottom+v*.325,z+span-.057,.008,v*.537,rim);
                        // Black handle recess, hinge studs and the shallow
                        // crease under the window catch different highlights.
                        flank(s*(x+.052),top-.109,handle,.141,.024,steel);
                        flank(s*(x+.054),top-.101,handle,.109,.019,'#949682');
                        flank(s*(x+.055),top-.127,handle+.064,.02,.013,black);
                        const p=(a,h,u)=>[s*(x+u),bottom+h*v,z+span*a];
                        m.quad(p(.089,.46,.02),p(.899,.46,.02),p(.917,.526,.027),p(.061,.528,.027),paint);
                        m.quad(p(.091,.46,.02),p(.899,.46,.02),p(.862,.441,.021),p(.114,.427,.021),low);
                        m.tri(p(.081,.63,.023),p(.171,.896,.017),p(.094,.832,.029),high);
                        if(type<3){
                            rod(p(.032,.077,.023),p(.032,.841,.023),.012,seal);
                            stains(s*(x+.033),bottom+.297*v,z+span*.536,v*.39,span*.81,9);
                        }
                    }
                    if(type>=2)for(const y of [bottom+.083,top-.176]){
                        box(s*(x+.025),y,z+span-.058,.045,.086,.093,low);
                        flank(s*(x+.052),y,z+span-.059,.018,.091,rim);
                    }
                }
                flank(s*(x+.009),top-.028,(start+stop)/2,stop-start,.041,low);
                flank(s*(x+.008),bottom+.03,(start+stop)/2,stop-start,.052,dust);
                // A fixed pattern of flaked paint makes both team meshes identical.
                for(let i=0;i<14;i++){
                    const v=Math.sin(i*7.37+s*22+type)*.5+.5, z=start+.14+v*(stop-start-.38);
                    const y=bottom+.065+Math.abs(Math.cos(i*2.23))*.163;
                    const x1=s*(x+.014);
                    m.tri([x1,y,z],[x1,y+.032+(i%3)*.035,z-.033],[x1,y+.006,z+.17],i%4?dust:oxide);
                }
            }
        }
        // Faceted wraparound fascia for the tall SUV. The black grille,
        // hood lip and folded bumper follow the same shallow shoulder curve.
        function wagonFace(x,face,top){
            const z=end-.078;
            const fall=u=>Math.max(0,Math.abs(u)-.734)*.52;
            const front=(u,y,v=0)=>[u,y,z+v-fall(u)];
            loft([[.358,x-.123,face-.23,face+.033,.063],
                  [.452,x-.044,face-.265,face+.082,.115],
                  [.681,x-.018,face-.239,face+.072,.132],
                  [.785,x-.025,face-.242,face+.057,.154]],
                 ['#313431',paint,paint]);
            // Recessed plate in the lower intake, with a narrow satin edge.
            for(const s of sides){
                const p=(u,y,v=0)=>front(s*u,y,v);
                m.quad(p(0,.413,.069),p(.613,.413,.069),p(.489,.66,.067),p(0,.66,.067),'#171b19');
                m.quad(p(.517,.66,.069),p(.632,.413,.074),p(.61,.411,.074),p(.492,.66,.069),steel);
                const q=(u,y,d)=>[s*u,y,end-.014+d-Math.max(0,u-.796)*.727];
                m.quad(q(.591,.634,-.01),q(.849,.666,-.011),q(.803,.458,-.007),q(.665,.474,-.004),low);
                m.quad(q(.604,.626,0),q(.841,.648,0),q(.793,.495,0),q(.672,.498,.002),black);
                diskZ(s*.741,.552,end-.009,.067,steel,10);
                diskZ(s*.741,.552,end-.007,.05,silver,10);
                diskZ(s*.741,.554,end-.005,.031,head,8);
                // The trim follows the shallow V of the grille.
                m.quad(p(0,.765,.029),p(.387,.777,.029),p(.478,top-.036,.031),p(0,top-.051,.031),'#161c1d');
                m.quad(p(0,top-.05,.036),p(.476,top-.035,.036),p(.473,top+.008,.026),p(0,top-.011,.025),low);
                m.quad(p(0,top-.171,.042),p(.452,top-.062,.039),p(.449,top-.097,.041),p(0,top-.201,.042),'#42483e');
                m.quad(p(0,.812,.038),p(.401,.821,.037),p(.407,.843,.036),p(0,.844,.039),'#343838');
                m.quad(p(0,.753,.043),p(.395,.768,.041),p(.397,.79,.039),p(0,.777,.041),low);
                if(detail)for(let i=1;i<=6;i++){
                    const u=.061*i;
                    m.quad(p(u,.849,.034),p(u+.013,.849,.034),p(u+.025,top-.077,.034),p(u+.016,top-.077,.034),'#292929');
                }
                // Swept projector lamps blend into the edge of the wing.
                const bezel=[[.394,.783],[.628,.794],[.702,.887],[.899,.927],[.844,1.052],[.476,1.064],[.413,.946]];
                const pt=([u,y],k,d)=>p(.617+k*(u-.617),.923+k*(y-.923),d);
                for(let i=0;i<bezel.length;i++){
                    const a=bezel[i],b=bezel[(i+1)%bezel.length];
                    m.quad(pt(a,1.14,.017),pt(b,1.14,.017),pt(b,1,.038),pt(a,1,.038),low);
                    m.tri(pt(a,1,.039),pt(b,1,.039),p(.606,.944,.039),'#3c4548');
                    m.quad(pt(a,1,.041),pt(b,1,.041),pt(b,.942,.042),pt(a,.942,.042),silver);
                }
                const lens=(u,y,r)=>{
                    diskZ(s*u,y,z+.046,r,rim,10);
                    diskZ(s*u,y,z+.051,r*.83,'#d7d7c8',10);
                    diskZ(s*u,y,z+.054,r*.592,'#777e78',10);
                    diskZ(s*u,y,z+.057,r*.33,head,8);
                };
                lens(.531,.928,.097);lens(.655,.936,.052);
                m.quad(p(.452,.822,.055),p(.62,.834,.053),p(.639,.853,.051),p(.454,.84,.055),head);
                m.quad(p(.706,.935,.052),p(.872,.962,.038),p(.832,1.03,.04),p(.706,1.014,.054),amber);
                m.quad(p(.874,.964,.038),[s*(x+.004),.949,face-.216],[s*(x+.005),1.032,face-.298],p(.832,1.03,.04),'#ae6f37');
                m.quad(p(.461,1.062,.019),p(.84,1.073,.022),[s*(x-.122),1.126,face-.192],[s*.474,1.147,face-.096],paint);
                // Rounded, painted lips sit proud of the black wheel liner.
                for(const axle of [-1.22,1.573]){
                    const arch=(i,r,u)=>{
                        const a=(i-6)*Math.PI/12;
                        return [s*(side-u),.471+.438*r*Math.cos(a),axle+.464*r*Math.sin(a)];
                    };
                    for(let i=0;i<12;i++){
                        m.quad(arch(i,1,.013),arch(i+1,1,.013),arch(i+1,1.148,.021),arch(i,1.148,.021),paint);
                        m.quad(arch(i,1.148,.021),arch(i+1,1.148,.021),arch(i+1,1.204,.094),arch(i,1.204,.094),high);
                    }
                }
            }
            panel(0,.612,end-.007,.911,.012,steel);
            panel(0,.547,end-.006,.457,.109,silver);
            for(let i=-3;i<=3;i++)panel(.057*i,.55,end-.004,.022,.053,'#333839');
        }
        // Forward-control cab: the front axle sits below the doors. A high
        // engine cover separates the lower ventilation slots and the glass.
        function cabOver(back,front,x){
            const sill=2.305,top=3.204;
            const face=front+.069;
            loft([[1.222,x-.075,back+.04,face-.114,.146],
                  [1.357,x-.027,back,face-.052,.094],
                  [1.518,x,back,face,.073],
                  [2.216,x,back,face-.036,.072],
                  [sill,x-.021,back,front,.057]],[low,paint,paint,high]);
            cabin(back,front,sill,top,x-.025,.262,1);
            // Rolled eaves and three projecting marker lights.
            loft([[top-.019,x-.063,back+.061,front-.194,.095],
                  [top+.041,x-.073,back+.06,front-.226,.099],
                  [top+.091,x-.149,back+.102,front-.308,.118]],[low,paint]);
            for(const i of [-1,0,1]){
                panel(i*.202,top+.064,front-.21,.116,.061,seal);
                panel(i*.202,top+.066,front-.205,.089,.048,amber);
            }
            // Flat nose and the distinct, low twin-slot grille.
            const apron=end-.164;
            box(0,1.197,front-.112,2.184,.452,.277,paint);
            box(0,.841,apron,2.623,.283,.258,'#333633');
            panel(0,.902,end-.031,2.584,.033,steel);
            panel(0,.723,end-.028,2.612,.026,'#20211c');
            panel(0,.848,end-.025,.452,.122,'#a49d83');
            panel(0,1.260,face+.004,1.489,.354,low);
            for(const y of [1.179,1.335]){
                panel(0,y,face+.012,1.442,.101,'#131911');
                panel(0,y+.056,face+.015,1.448,.013,high);
                for(const k of [-.526,-.219,0,.219,.526])panel(k,y,face+.018,.025,.11,'#414635');
            }
            panel(0,1.849,face-.009,2.107,.023,low);
            panel(0,1.880,face-.01,2.107,.027,high);
            for(const s of sides){
                const p=(u,y,v)=>[s*u,y,v];
                // Short section beneath the flush front avoids a bonnet.
                box(s*.917,1.261,front-.03,.354,.387,.219,low);
                lamp(s*.917,1.256,face+.015,.131);
                box(s*(x-.059),1.622,front-.196,.123,.418,.421,paint);
                panel(s*1.126,1.697,face-.023,.094,.069,amber);
                diskZ(s*.829,.856,end-.025,.056,oxide,8);
                diskZ(s*.829,.856,end-.021,.04,'#50463b',8);
                flank(s*(x+.013),1.604,front-.314,.107,.086,amber);
                // Inner sill above the front wheel with a charcoal rubber lip.
                const axis=end-1.159;
                const shape=[[-.811,.847],[-.685,1.178],[-.524,1.358],[-.271,1.473],
                   [.224,1.473],[.471,1.358],[.648,1.167],[.747,.87]];
                const q=(i,u,h=0)=>p(u,shape[i][1]+h,axis+shape[i][0]);
                for(let i=0;i<shape.length-1;i++){
                    m.quad(q(i,1.286),q(i+1,1.286),q(i+1,1.304,-.094),q(i,1.304,-.094),seal);
                    m.quad(q(i,1.286),q(i+1,1.286),q(i+1,.898,.016),q(i,.898,.016),i===3?high:low);
                    if(detail)m.quad(q(i,1.286),q(i+1,1.286),q(i+1,1.304,-.016),q(i,1.304,-.016),steel);
                }
                // Shallow pressed door. Steps just behind the wheel, and
                // offset cantilevered mirrors on both sides of the nose.
                box(s*1.043,1.226,back+.253,.232,.511,.459,paint);
                box(s*1.024,.839,back+.234,.353,.083,.46,low);
                box(s*1.038,.581,back+.224,.346,.067,.417,steel);
                for(const v of [.367,front-back-.219])flank(s*(x+.012),1.919,back+v,.021,.767,low);
                flank(s*(x+.014),1.784,(front+back)*.5+.043,1.434,.027,high);
                flank(s*(x+.015),1.748,(front+back)*.5+.043,1.432,.027,low);
                flank(s*(x+.016),2.027,back+.556,.258,.081,seal);
                flank(s*(x+.027),2.052,back+.556,.224,.029,silver);
                flank(s*(x+.019),1.727,back+.436,.111,.063,amber);
                const stem=front-.281;
                line([p(x-.021,2.089,front-.196),p(1.307,2.137,stem),
                  p(1.309,2.963,stem),p(x-.086,3.012,stem)],.029,seal);
                box(s*1.253,2.628,stem,.157,.427,.088,black);
                panel(s*1.251,2.626,stem-.049,.134,.369,'#789296');
                box(s*1.249,2.298,stem,.139,.163,.088,low);
                if(detail){
                    for(let i=0;i<5;i++)flat(s*1.067,.888,back+.058+i*.092,.255,.042,seal);
                    for(let i=0;i<4;i++)flank(s*(x+.017),2.15+i*.104,back+.152,.151,.041,low);
                    rod(p(1.12,.612,back+.057),p(1.12,1.18,back+.057),.027,seal);
                    rod(p(1.12,.612,back+.394),p(1.12,1.18,back+.394),.027,seal);
                    stains(s*(x+.022),1.696,back+.994,.282,1.509,14);
                }
            }
            // Raised spare immediately behind the driver. Its side wall
            // faces outwards, leaving the full rear cargo bed unobstructed.
            const z=back-.596;
            const p=(i,x,d=1)=>[x,2.18+.571*d*Math.cos(i*Math.PI/8),z+.571*d*Math.sin(i*Math.PI/8)];
            for(let i=0;i<16;i++){
                m.quad(p(i,-.836),p(i+1,-.836),p(i+1,-1.192),p(i,-1.192),i%2?rubber:'#504c41');
                m.quad(p(i,-1.192),p(i+1,-1.192),p(i+1,-1.236,.911),p(i,-1.236,.911),'#403e34');
            }
            disc(-.836,2.18,z,.571,black,16);
            disc(-1.238,2.18,z,.531,rubber,16);
            disc(-1.241,2.18,z,.338,low,12);
            disc(-1.247,2.18,z,.277,black,12);
            disc(-1.253,2.18,z,.193,steel,10);
            if(detail)for(let i=0;i<8;i++){
                const v=p(2*i,-1.257,.238);disc(...v,.027,black,5);
            }
            box(-.825,1.54,z,.573,.16,1.143,low);
            // The cradle wraps around the spare tyre. Backing plates under
            // the canvas and the intake support the opposite side.
            box(-.788,2.079,z,.103,.974,.088,low);
            for(const sign of sides){
                rod([-1.202,1.636,z+sign*.389],[-1.222,1.809,z+sign*.446],.039,steel);
                rod([-.781,2.524,z],[-.636,1.404,z+.462*sign],.048,low);
            }
            box(.093,2.19,z-.324,1.24,1.688,.092,low);
            // Cooling intake and an equipment box fill the far recess.
            box(.934,2.308,z,.214,1.781,.254,seal);
            box(.935,3.168,z,.286,.248,.353,'#292924');
            for(let j=0;j<4;j++)flank(1.084,3.105+j*.042,z,.292,.018,steel);
            box(.431,1.62,z,.879,.43,.658,low);
            for(let k=0;k<4;k++)box(.531,1.981+k*.218,z-.195,.124,.103,.241,low);
            box(1.039,1.187,z+.074,.421,.477,.895,low);
            flank(1.258,1.196,z+.094,.841,.384,'#494c39');
            for(const dir of sides)flank(1.271,1.196,z+.094+dir*.329,.054,.369,steel);
        }
        // An older split windscreen with a riveted middle post, and a
        // narrow raised bonnet above the broad, detached front wings.
        function bonnetCab(back,front,x){
            const cabTop=height-.168, bumper=end-.122,brow=2.037;
            const bonnet=.769,grille=.677;
            loft([[.974,x-.085,back+.023,front-.016,.111],
                  [1.223,x,back,front,.103],
                  [1.94,x,back,front,.09]],[low,paint]);
            const [rz,rw,rd]=cabin(back,front,1.94,cabTop,x-.008,.151,1);
            roof(rz,rw,rd,paint);
            doors(x,1.064,1.939,back,front-.05,1);
            loft([[1.091,bonnet,front-.037,bumper,.089],
                  [brow-.209,bonnet,front-.038,bumper,.124],
                  [brow-.073,grille+.026,front-.012,bumper-.033,.104],
                  [brow,grille-.043,front-.012,bumper-.107,.101]], [low,paint,high]);
            // Narrow side louvers, grille inset, rolled seams and the lamp boxes.
            panel(0,1.501,bumper+.008,grille*2,.854,'#141914');
            for(let i=-9;i<=9;i++){
                const k=i*.067;
                panel(k,1.501,bumper+.016,.041,.832,low);
                panel(k+.019,1.501,bumper+.025,.011,.832,'#959077');
            }
            panel(0,1.929,bumper+.028,grille*2,.039,low);
            panel(0,1.111,bumper+.029,grille*2,.026,steel);
            box(0,.841,bumper,2.669,.304,.223,'#35392e');
            panel(0,.716,end-.005,2.637,.038,steel);
            panel(0,.938,end-.006,2.621,.027,steel);
            panel(0,.842,end-.002,.449,.126,'#a5a18e');
            rod([0,1.977,front+.029],[0,cabTop-.062,front-.097],.039,low);
            rod([0,brow+.016,front+.031],[0,brow+.016,bumper-.11],.026,low);
            for(const s of sides){
                const l=s*(side-.299),p=(u,y,v)=>[u*s,y,v];
                box(s*grille,1.501,bumper+.023,.067,.871,.075,paint);
                panel(s*(grille-.041),1.511,bumper+.065,.017,.802,rim);
                flat(s*.496,brow+.011,(bumper+front)*.5,.034,bumper-front-.166,low);
                // Folded, convex leading edge extends well past the lamp.
                const point=(u,y,v)=>p(u,y,end-v);
                const profile=[[.101,1.363],[.191,1.51],[.345,1.568],[1.488,1.568],[1.768,1.459],[1.973,.901]];
                for(let j=0;j<profile.length-1;j++){
                    const [v,y]=profile[j],[vv,yy]=profile[j+1];
                    const left=bonnet-.031,right=side-.026,mid=right-.058;
                    m.quad(point(left,y,v),point(mid,y,v),point(mid,yy,vv),point(left,yy,vv),paint);
                    m.quad(point(mid,y,v),point(right,y-.038,v),point(right,yy-.038,vv),point(mid,yy,vv),high);
                    m.quad(point(right,y-.038,v),point(right,y-.138,v),point(right,yy-.138,vv),point(right,yy-.038,vv),low);
                }
                panel(l,1.208,end-.083,.46,.399,'#30342c');
                for(const u of [-.099,.099]){
                    panel(l+u,.814,end-.01,.076,.062,'#151616');
                    diskZ(l+u,.814,end-.004,.021,rim,6);
                }
                panel(s*.549,.765,end-.01,.238,.077,'#171911');
                for(const t of [.918,.166])rod(p(x+.043,1.012,back+t),p(side-.107,.765,back+t),.041,steel);
                for(let j=0;j<7;j++)flat(s*1.103,.844,back+.098+j*.112,.274,.028,seal);
                box(l,1.202,end-.171,.461,.396,.172,low);
                lamp(l,1.181,end-.077,.142);
                panel(l,1.407,end-.068,.135,.071,amber);
                for(let i=0;i<10;i++){
                    const z=front+.152+i*.096;
                    flank(s*(bonnet+.008),1.696,z,.056,.235,black);
                    flank(s*(bonnet+.013),1.696,z+.032,.021,.236,high);
                }
                box(s*1.09,.791,back+.469,.354,.091,1.204,steel);
                box(s*1.066,.612,back+.468,.264,.081,1.092,low);
                line([p(x-.129,1.916,front-.244),p(side-.085,2.099,front-.309),
                    p(side-.085,2.618,front-.307),p(x-.128,2.713,front-.268)],.025,seal);
                box(s*(side-.088),2.369,front-.314,.164,.434,.084,low);
                panel(s*(side-.088),2.37,front-.364,.136,.383,'#829093');
                if(detail){
                    const h=side-.166;
                    line([point(h,1.353,.112),point(h,1.574,.246),point(h,1.595,1.429),
                          point(h,1.495,1.745),point(h,.951,1.943)],.026,low);
                    for(const sign of sides){
                        const dx=side-.299+sign*.195;
                        line([point(dx,1.009,.12),point(dx,1.049,.021),
                              point(dx,1.419,.026),point(dx,1.425,.132)],.022,steel);
                    }
                    for(let i=0;i<3;i++)rod(point(side-.499,1.071+i*.118,.017),point(side-.096,1.071+i*.118,.017),.012,steel);
                    line([p(x+.024,1.353,back+.172),p(x+.071,1.422,back+.17),
                        p(x+.071,2.366,back+.205),p(x-.021,2.425,back+.214)],.039,steel);
                    rod(p(x-.081,cabTop-.011,front-.166),p(x-.131,cabTop+.057,back+.173),.041,low);
                    m.quad(p(.029,cabTop-.008,front-.092),p(x-.102,cabTop-.008,front-.092),
                           p(x-.153,cabTop+.018,front+.078),p(.029,cabTop+.018,front+.078),high);
                    rod(p(.029,cabTop+.012,front+.079),p(x-.153,cabTop+.012,front+.079),.021,low);
                }
            }
            // Round filter and dark curved inlet at the side of the cab.
            const stack=(y,x,r)=>Array.from({length:10},(_,i)=>[x+r*Math.cos(i*.628319),y,front+.161+r*Math.sin(i*.628319)]);
            let a=stack(1.601,-.958,.157);
            for(const [h,r,c] of [[2.093,.16,low],[2.124,.083,steel],[2.769,.083,seal],
                  [2.78,.149,black],[2.854,.166,low],[2.941,.013,paint]]){
                const b=stack(h,-.958,r);
                for(let i=0;i<a.length;i++){
                    let j=(i+1)%a.length;m.quad(a[i],a[j],b[j],b[i],c);
                }
                a=b;
            }
            for(const i of [-1,0,1])panel(i*.177,cabTop+.044,front-.102,.092,.057,amber);
        }
        // A slightly softened perimeter and a dark core keep the wheels grounded.
        for(const [w,d,y,color] of [[.979,.954,.061,'#4e4c44'],[.947,.911,.067,'#3d3b35'],
                                     [.89,.869,.071,'#2d2e2b'],[.78,.818,.074,'#222422']]){
            const p=t=>{
                const e=u=>Math.sign(u)*Math.pow(Math.abs(u),.372);
                const x=side*w*e(Math.cos(t*Math.PI/12)),z=end*d*e(Math.sin(t*Math.PI/12));
                if(type===5)return [x*(1-.085*Math.max(0,z-1.304)),y,z*.816-.188];
                return [x,y,z];
            };
            for(let i=1;i<23;i++)m.tri(p(0),p(i),p(i+1),color);
        }
        if(type===0||type===1){
            const pickup=type===0;
            const x=side-.081,h=pickup?1.192:1.266,r=pickup?.407:.416;
            const front=pickup?1.403:1.249, back=pickup?-.419:-end+.39;
            const aft=pickup?-end+.108:back-.049, face=end-.094;
            wheelset(r,.277,pickup?[-1.67,1.628]:[-1.22,1.573]);
            box(0,.419,0,x*1.82,.198,length-.677,black);
            // Faceted sill, shoulder and sloping nose. The pickup has a separate cargo box.
            loft([[.374,x-.062,aft+.08,face-.091,.133],
                  [.522,x, aft,face,.107],[.852,x,aft,face,.116]],
                 [low,paint]);
            const cabinRear=pickup?back: aft;
            loft([[.844,x,cabinRear,face,.116],[h-.111,x,cabinRear,face-.034,.115],
                  [h,x-.036,cabinRear+.045,front,.077]], [paint,high]);
            const hood=(u,t,off)=>[u,h-.111*t+off,front+t*(face-.034-front)];
            for(const sign of sides){
                // Raised swage lines either side of the bonnet.
                const p=(u,t,off)=>hood(sign*u,t,off);
                m.quad(p(.64,0,.009),p(.717,0,.019),p(.587,1,.019),p(.548,1,.009),paint);
                m.quad(p(.639,0,.01),p(.647,0,.021),p(.558,1,.021),p(.55,1,.01),low);
                m.quad(p(.041,0,.011),p(.69,0,.011),p(.69,.068,.011),p(.041,.068,.011),seal);
                // Stamped rocker, boxed running board and a thin chrome rub strip.
                const step=pickup?.214:.168;
                box(sign*(side-.137),.367,step,.197,.09,1.861,low);
                box(sign*(x+.017),.552,step,.055,.094,1.844,low);
                flank(sign*(x+.048),.579,step,1.832,.011,silver);
                flank(sign*(x+.009),h-.195,(back+front)*.5,front-back-.165,.024,high);
                flank(sign*(x+.009),h-.222,(back+front)*.5,front-back-.165,.019,low);
                for(let j=0;j<12;j++)flat(sign*(side-.095),.429,step-.781+j*.142,.152,.025,'#42443e');
                if(!pickup){
                    // Wider belt and satin trim on the station wagon.
                    box(sign*(x+.017),.727,-.89,.034,.137,2.127,paint);
                    flank(sign*(x+.035),.758,-.89,2.12,.025,'#a7a78e');
                    flank(sign*(x+.03),.896,-1.62,.297,.205,low);
                    flank(sign*(x+.036),.897,-1.62,.269,.18,paint);
                }
                box(sign*(side-.101),.411,step,.151,.02,1.705,dust);
                const z0=pickup?-end+.11:aft;
                // Tall, stacked rear lamps.
                const tx=sign*(x-.147);
                panel(tx,.87,z0-.007,.186,.47,seal);
                panel(tx,.937,z0-.013,.147,.289,tail);
                panel(tx,.698,z0-.014,.147,.096,tail);
                panel(tx,.764,z0-.02,.151,.059,silver);
                flank(sign*(x+.007),.894,z0+.196,.145,.32,tail);
                flank(sign*(x+.013),.856,z0+.196,.144,.059,silver);
            }
            const [rz,rw,rd]=cabin(back,front,h,height-.177,x-.03,pickup?.463:.46,pickup?2:3);
            roof(rz,rw-.012,rd-.011,paint);
            doors(x,.504,h,pickup?back:back+.309*(front-back),front-.082,2);
            box(0,.424,aft+.043,2*x,.186,.235,low);
            panel(0,.442,aft-.083,1.286,.052,steel);
            panel(0,.462,aft-.093,.453,.11,black);
            panel(0,.462,aft-.098,.418,.078,silver);
            if(pickup){
                const bed=(aft+back)/2,depth=back-aft;
                flat(0,.862,bed,2*x-.15,depth,seal);
                for(let i=-5;i<=5;i++)flat(i*.144,.873,bed,.042,depth-.118,steel);
                for(const sign of sides){
                    box(sign*(x-.062),1.011,bed,.124,.386,depth,paint);
                    box(sign*(x-.062),1.218,bed,.135,.041,depth,low);
                    flank(sign*(x+.009),1.109,bed,depth-.18,.024,high);
                    flank(sign*(x+.011),1.027,back-.276,.181,.137,low);
                    // Rolled lip, inner wheel housings and recessed tie points.
                    box(sign*(x-.091),1.255,back-.138,.06,.053,.106,steel);
                    box(sign*(x-.215),.922,-1.67,.262,.188,.67,low);
                    box(sign*(x-.215),1.024,-1.67,.233,.037,.578,'#464a38');
                    flank(sign*(x+.012),.817,back-.039,.031,.78,seal);
                    flank(sign*(x+.016),.851,back-.37,.257,.153,low);
                    flank(sign*(x+.019),.851,back-.37,.224,.128,paint);
                    flat(sign*(x-.066),1.239,bed,.129,depth-.025,'#30342c');
                    for(let k=0;k<4;k++){
                        const p=aft+.19+k*.57;
                        flat(sign*(x-.066),1.241,p,.072,.089,rim);
                        flat(sign*(x-.066),1.244,p,.048,.067,black);
                    }
                }
                box(0,.996,aft+.059,2*x-.235,.398,.118,paint);
                box(0,1.217,aft+.057,2*x-.124,.046,.138,low);
                panel(0,1.142,aft-.012,.36,.078,seal);
                rear(.883,1.262,.418,aft-.014);
                // Open bed with separate internal front wall.
                box(0,1.016,back-.045,2*x-.215,.36,.083,low);
            } else {
                for(const sign of sides){
                    box(sign*(rw*.494),height-.039,rz,.047,.063,rd*.967,seal);
                    for(const v of sides) box(sign*(rw*.49),height-.089,rz+v*rd*.425,.067,.117,.141,black);
                    box(sign*.76,.535,aft+.019,.269,.151,.206,seal);
                }
                // Offset spare wheel on the side-hinged tailgate.
                box(-.321,1.021,aft-.042,.451,.401,.219,black);
                spare(-.321,1.043,-end+.052,.399);
                rear(.925,.638,.538,aft-.029,.435);
                panel(0,1.86,back+.069,.313,.048,tail);
            }
            if(detail){
                for(const s of sides){
                    // Wrap the formerly square shoulder into a slightly
                    // crowned hood with raised longitudinal pressings.
                    const at=(u,t,y)=>hood(s*u,t,y);
                    const edge=(u,t)=>at(.071+.55*u-.089*t,t,.037-.047*(u-.5)**2);
                    for(let i=0;i<5;i++){
                        const a=i/5,b=(i+1)/5;
                        m.quad(edge(a,.091),edge(a,.902),edge(b,.902),edge(b,.091),i===4?high:paint);
                    }
                    for(const t of [.091,.902]){
                        const d=t<.4?.07:.986;
                        m.quad(at(.068,d,.016),at(.633-.07*d,d,.019),edge(1,t),edge(0,t),t<.4?high:paint);
                    }
                    for(let i=0;i<11;i++){
                        const u=.162+.047*i;
                        m.quad(at(u,.017,.024),at(u+.028,.017,.024),at(u+.031,.058,.024),at(u,.058,.024),steel);
                    }
                    rod(at(.53,.113,.034),at(.449,.828,.035),.009,high);
                    line([[s*(x-.084),h-.004,front+.011],[s*(x-.126),height-.158,front-(pickup?.47:.46)],
                          [s*(x-.142),height-.101,front-(pickup?.5:.476)]],.026,low);
                    const base=pickup?-.423:-1.961;
                    stains(s*(x+.021),.582,(base+front)*.5,.196,front-base,22);
                    for(let i=0;i<4;i++){
                        const u=front+.143+.051*i;
                        flank(s*(x+.013),h-.286,u,.026,.057,i%2?steel:low);
                    }
                    // Raised mudguards, two small lenses set into the lower
                    // fascia and a front bumper with separate corner caps.
                    const z0=face+.046,axle=pickup?1.628:1.573;
                    const wing=[[axle-.564,.521],[axle-.473,.786],[axle-.28,.958],[axle,.991],
                                [axle+.28,.936],[axle+.421,.814],[axle+.53,.512]];
                    const p=(j,d)=>[s*(x+d),wing[j][1],wing[j][0]];
                    for(let i=0;i+1<wing.length;i++){
                        m.quad(p(i,.016),p(i+1,.016),p(i+1,.038),p(i,.038),high);
                        const a=p(i,.038),b=p(i+1,.038);
                        m.quad(a,b,[b[0],b[1]-.041,b[2]],[a[0],a[1]-.041,a[2]],paint);
                    }
                    if(pickup){
                        box(s*.824,.45,z0-.061,.195,.184,.103,low);
                        panel(s*.828,.443,z0-.006,.167,.035,dust);
                        panel(s*.672,h-.19,z0+.014,.239,.014,rim);
                    }
                    const top=height-.021;
                    for(const dz of [-.351,.351]){
                        const v=rz+dz*rd;
                        flat(s*(rw*.412),top-.004,v,.051,.157,'#625f50');
                    }
                    if(pickup){
                        // Bed hoop, corner stays, ribbed side wall and
                        // a folded canvas roll strapped to one side.
                        const p=(u,y,v)=>[u*s,y,back+v];
                        line([p(.771,1.067,-.237),p(.766,1.607,-.206),
                              p(.678,1.713,-.219),p(0,1.713,-.219)],.049,'#373b35');
                        rod(p(.763,1.552,-.207),p(.777,1.163,-.98),.038,steel);
                        rod(p(.676,1.157,-.206),p(.631,1.705,-.212),.027,seal);
                        for(let i=0;i<3;i++){
                            const y=1.28+i*.115;
                            rod(p(0,y,-.217),p(.661,y,-.217),.017,steel);
                        }
                        box(s*.539,1.735,back-.216,.269,.093,.092,seal);
                        panel(s*.54,1.733,back-.264,.217,.037,tail);
                        for(let i=0;i<4;i++){
                            const z=aft+.202+i*.543;
                            box(s*(x-.139),1.104,z,.045,.086,.036,steel);
                            flat(s*(x-.149),1.154,z,.059,.055,black);
                        }
                        stains(s*(x+.022),.731,(aft+back)*.5,.271,(back-aft)*.948,17);
                        for(const v of [.232,.498]){
                            panel(s*v,.364,aft-.082,.104,.033,black);
                            panel(s*v,.36,aft-.085,.062,.015,rim);
                        }
                    }else{
                        // Side rails follow the roof without covering the
                        // painted bands. Three feet and a rear spoiler.
                        const rx=rw*.492;
                        line([[s*rx,height-.068,rz-.485*rd],[s*rx,height-.029,rz-.415*rd],
                          [s*rx,height-.027,rz+.381*rd],[s*rx,height-.061,rz+.459*rd]],.027,'#363a33');
                        box(s*rx,height-.051,rz,.049,.097,.192,low);
                        box(s*.654,1.893,back+.148,.105,.093,.23,low);
                        const z=back+.117;
                        rod([s*.32,1.317,z-.152],[s*.637,1.344,z-.128],.018,seal);
                        rod([s*.62,1.318,z-.128],[s*.749,1.317,z-.095],.027,low);
                        panel(s*.592,.701,back-.035,.13,.048,steel);
                        if(s===1)for(let i=0;i<8;i++){
                            const a=i*.7854;
                            diskZ(-.321+.28*Math.sin(a),1.043+.28*Math.cos(a),-end+.015,.026,black,6);
                            diskZ(-.321+.28*Math.sin(a),1.043+.28*Math.cos(a),-end+.011,.012,rim,5);
                        }
                    }
                }
                if(pickup){
                    const z=back-.885;
                    loft([[.869,.364,z-.299,z+.317,.046],[.965,.357,z-.274,z+.301,.076],
                        [1.052,.298,z-.221,z+.285,.098]],[low,'#786849']);
                    for(let i=0;i<6;i++)flat(.036+i*.041,1.056,z+.015,.021,.379,i%2?'#63543c':'#88744c');
                    for(const u of [-.233,.233])line([[u,.881,z-.306],[u,1.065,z-.228],
                        [u,1.065,z+.29],[u,.864,z+.316]],.022,'#3b3b33');
                    panel(0,1.161,aft-.026,.236,.039,steel);
                }else{
                    box(0,1.926,back+.047,1.537,.054,.184,paint);
                    panel(0,1.908,back-.048,.456,.034,tail);
                    rod([-.433,1.412,back-.047],[.332,1.686,back+.014],.019,black);
                    box(.579,1.229,back-.012,.193,.041,.045,seal);
                    panel(.572,1.241,back-.036,.149,.011,rim);
                }
                for(let j=0;j<5;j++){
                    const u=.078*(j-2);
                    panel(u,.464,aft-.101,.029,.052,'#474b43');
                }
            }
            if(!pickup){
                wagonFace(x,face,h-.158);
                return;
            }
            // Wide grille insert with a recessed centre and folded corner panels.
            const fascia=face+.028;
            const y0=.518;
            loft([[.333,x-.141,face-.133,face+.033,.055],
                  [.427,x-.022,face-.161,face+.08,.067],
                  [y0,x-.019,face-.154,face+.061,.063]],
                 ['#313431','#41463a']);
            const gz=fascia, top=h-.158, bottom=.559;
            const band=(y,u)=>[u*(.415+.194*(y-bottom)/(top-bottom)),y,gz];
            m.quad(band(bottom,-1),band(bottom,1),band(top,1),band(top,-1),black);
            for(let j=-4;j<=4;j++)panel(j*.086,(top+bottom)/2,gz+.005,.016,top-bottom,'#40433c');
            for(let i=0;i<4;i++){
                const y=bottom+(top-bottom)*(.16+.224*i);
                panel(0,y,gz+.009,.827+i*.086,.028,steel);
            }
            for(const sign of sides){
                const lip=(y,u)=>{const a=band(y,sign*u);a[2]+=.017;return a;};
                m.quad(lip(bottom,.937),lip(bottom,1),lip(top,1),lip(top,.937),silver);
                const p=(u,y,v)=>[sign*u,y,gz+v];
                const w=.546, hh=.151;
                m.quad(p(w,top-.028,.019),p(.829,top+.018,.019),p(.792,top-hh,.019),p(w-.038,top-hh-.026,.019),seal);
                m.quad(p(w+.01,top-.048,.024),p(.806,top-.004,.024),p(.776,top-hh+.021,.024),p(w-.006,top-hh-.006,.024),head);
                panel(sign*.794,top-.078,gz+.03,.043,.082,amber);
                panel(sign*.684,top-.067,gz+.031,.163,.024,'#fff5ce');
                panel(sign*.64,top-.085,gz+.035,.018,hh-.075,rim);
                m.quad(p(.801,top+.018,.025),p(.846,top-.027,-.039),p(.925,top-.132,-.168),p(.79,top-hh,.024),'#946641');
                m.quad(p(.587,top-.023,.019),p(.818,top+.018,.025),p(.781,top+.083,-.12),p(.587,top+.036,-.12),high);
                flank(sign*(x+.007),top-.039,face-.231,.173,.076,amber);
                // Boxed fog lamp pockets set in a wrap-around lower valance.
                const inset=.126;
                m.quad(p(.602,.548,.02),p(.586,.762,.02),p(.779,.762,.02),p(.769,.548,.02),low);
                m.quad(p(.661-inset*.5,.544,.023),p(.641,.718,.023),p(.753,.695,.023),p(.727,.544,.023),seal);
            }
            panel(0,top,gz+.027,1.199,.046,silver);
            box(0,.465,face-.026,2*x-.097,.209,.198,low);
            panel(0,.44,end-.017,1.149,.113,black);
            panel(0,.471,end-.011,.464,.105,silver);
            for(const sign of sides){
                panel(sign*.677,.632,end-.019,.166,.146,seal);
                lamp(sign*.677,.634,end-.017,.044);
            }
        } else if(type===2){
            // Short-wheelbase forward-control van with a rolled roof edge.
            const x=.934, back=-end+.082, front=end-.094, sill=1.233;
            wheelset(.366,.258,[-1.182,1.149]);
            box(0,.369,0,1.78,.148,3.98,black);
            loft([[.358,x-.071,back+.044,front-.057,.144],
                  [.458,x,back,front,.121],[1.121,x,back,front,.144],
                  [1.209,x-.008,back,front,.118],[sill,x-.016,back,front,.119]],
                 [low,paint,high,paint]);
            cabin(back+.012,front-.024,sill,1.874,.913,.241,4,high);
            loft([[1.891,.882,back+.062,front-.211,.097],
                  [1.957,.878,back+.083,front-.207,.115],
                  [2.068,.836,back+.113,front-.238,.167],
                  [2.139,.731,back+.262,front-.391,.15],
                  [height-.012,.573,back+.394,front-.53,.143]],
                 [low,paint,high,paint]);
            for(const k of marks)flat(k*1.442,height,-.074,.2576*stripeScale,3.057,white);
            for(const sign of sides){
                box(sign*.881,1.919,-.068,.039,.043,3.79,low);
                // Folded roof gutter wrapping a rounded corner, side corrugations,
                // external rear hinges and a projecting metal step.
                for(let j=0;j<7;j++){
                    const u=j/7*Math.PI*.5,v=(j+1)/7*Math.PI*.5;
                    const pt=(a,y)=>[sign*(.749+.147*Math.sin(a)),y,front-.36+.152*Math.cos(a)];
                    m.quad(pt(u,1.903),pt(v,1.903),pt(v,1.938),pt(u,1.938),low);
                }
                for(let i=0;i<2;i++){
                    const y=.833+i*.132;
                    flank(sign*(x+.014),y,.128,3.474,.037,low);
                    flank(sign*(x+.015),y+.025,.128,3.474,.012,high);
                }
                for(const y of [.612,1.056])box(sign*.752,y,back-.023,.113,.082,.068,low);
                box(sign*.705,.517,front+.023,.121,.152,.119,'#30352f');
                box(sign*.63,.324,back+.023,.489,.073,.197,seal);
                box(sign*.64,.922,front-.002,.347,.342,.023,paint);
                for(let j=0;j<5;j++)flank(sign*(x+.018),1.047,.195+j*.093,.039,.131,seal);
                for(let j=0;j<2;j++)flat(sign*(.528+j*.104),2.154-.018*j,-.05,.026,3.301,low);
                box(0,.41,sign*(end-.086),1.881,.151,.158,low);
                panel(0,.433,sign*(end-.003),1.758,.027,steel);
                const x1=sign*(x+.012);
                flank(x1,1.167,-.03,3.93,.057,high);
                flank(x1,.894,-end+.594,.544,.332,low);
                for(let i=0;i<6;i++)flank(x1+sign*.004,.77+i*.05,-end+.598,.483,.024,seal);
                flank(x1,.678,.48,.083,.392,steel);
                box(sign*.872,.364,.194,.248,.041,.938,steel);
                box(sign*.699,.936,back-.021,.14,.399,.046,seal);
                panel(sign*.699,.999,back-.053,.109,.149,tail);
                panel(sign*.699,.853,back-.053,.109,.083,amber);
                lamp(sign*.64,.923,front+.011,.136);
                lamp(sign*.64,.689,front+.014,.058,amber);
                for(const y of [.654,1.09])panel(sign*.604,y,back-.026,.106,.066,steel);
            }
            doors(x,.459,1.109,-.049,1.938,2);
            panel(0,1.904,front-.20,1.51,.045,low);
            panel(0,1.228,front+.008,1.701,.032,high);
            box(0,.864,front,.977,.481,.025,seal);
            panel(0,.864,front+.013,.966,.461,low);
            for(let j=0;j<7;j++){
                panel(0,.704+j*.055,front+.019,.874-.019*Math.abs(j-3),.038,black);
            }
            for(let j=-1;j<=1;j++)panel(j*.235,.869,front+.023,.025,.401,paint);
            panel(0,.502,front+.033,.434,.102,silver);
            panel(0,.914,back-.009,.026,.577,seal);
            if(detail){
                // The old van has a pressed, rounded nose and short,
                // external rear hinges with narrow rubber door stops.
                const p=(u,y,v)=>[u,y,front+v];
                for(const s of sides){
                    const pt=(j,y,offset=0)=>{
                        const a=j*.15707963;
                        return [s*(.722+(.214+offset)*Math.sin(a)),y,front-.197+(.212+offset)*Math.cos(a)];
                    };
                    for(let j=0;j<10;j++){
                        const a=j,b=a+1;
                        for(const [lo,hi,col] of [[.458,.617,low],[.618,1.122,paint],[1.122,1.188,high]]){
                            m.quad(pt(a,lo),pt(b,lo),pt(b,hi),pt(a,hi),col);
                        }
                        for(const y of [.652,1.153])m.quad(pt(a,y,.008),pt(b,y,.008),
                            pt(b,y+.021,.009),pt(a,y+.021,.009),j%3?high:paint);
                    }
                    line([p(s*.852,1.216,-.041),p(s*.756,1.911,-.206),p(s*.703,1.969,-.273)],.026,high);
                    rod(p(.071*s,1.228,.021),p(s*.798,1.219,.012),.019,low);
                    box(.711*s,.552,front+.027,.224,.103,.071,low);
                    panel(s*.711,.559,front+.064,.191,.032,dust);
                    const x=(side-.056)*s;
                    line([[s*.936,.431,-.393],[x,.283,-.324],[x,.283,.777],
                          [s*.936,.394,.836]],.037,steel);
                    for(let j=0;j<7;j++){
                        flat(s*.916,.389,-.236+j*.138,.145,.041,low);
                        flank(s*.955,.754,.17+j*.058,.033,.091,paint);
                    }
                    stains(s*.961,.593,-.294,.317,3.319,24);
                    for(const k of [-.974,.948]){
                        const p=(u,y,d)=>[u*s,y,k+d];
                        line([p(.908,1.919,-.061),p(.929,1.993,-.052),p(.901,2.053,.052),
                              p(.807,2.091,.089)],.025,low);
                    }
                    rod([s*.846,2.042,-1.709],[s*.846,2.042,1.712],.023,seal);
                    for(const y of [.684,1.531,1.778]){
                        box(s*.758,y,back-.041,.127,.067,.041,low);
                        panel(s*.747,y,back-.066,.041,.053,steel);
                        diskZ(s*.717,y,back-.067,.011,silver,6);
                    }
                    panel(.813*s,.565,back-.046,.157,.041,tail);
                    panel(.749*s,.967,back-.048,.02,.172,steel);
                    rod([s*.149,1.443,back-.025],[s*.617,1.73,back+.036],.02,seal);
                    panel(.641*s,1.171,back-.046,.118,.026,steel);
                    panel(.639*s,.925,front+.036,.123,.051,'#e1cf9f');
                    for(let j=0;j<6;j++){
                        const u=s*(.143+.048*j);
                        panel(u,1.172,front+.029,.025,.054,low);
                    }
                    // Uneven headlamp surrounds and exposed lower bumper seams.
                    for(let j=0;j<8;j++){
                        const q=(j,r,y)=>[s*.64+r*Math.cos(j*Math.PI/4),y+r*Math.sin(j*Math.PI/4),front+.041];
                        m.quad(q(j,.137,.923),q(j+1,.137,.923),q(j+1,.155,.923),q(j,.155,.923),j%2?rim:steel);
                    }
                    box(s*.806,.378,front+.034,.108,.251,.1,seal);
                    panel(s*.806,.391,front+.086,.073,.118,rubber);
                }
                // A short rear step-ladder sits to one side of the door,
                // leaving both painted strips fully visible.
                for(const u of [.496,.828]){
                    const a=(y,d)=>[u,y,back+d];
                    line([a(.393,.016),a(.458,-.056),a(1.809,-.056),a(1.909,.081),
                          a(1.931,.159)],.023,steel);
                    for(const y of [.882,1.278])rod(a(y,-.052),a(y,.019),.025,low);
                }
                for(let i=0;i<5;i++){
                    const y=.573+i*.266;
                    rod([.496,y,back-.056],[.828,y,back-.056],.025,i%2?steel:rim);
                }
                panel(-.165,1.131,back-.032,.131,.037,black);
                panel(-.149,1.141,back-.037,.094,.021,steel);
            }
            rear(.877,1.065,.591,back-.015);
        } else if(type<=4){
            const covered=type===4, x=covered?1.171:1.094;
            const front=end-(covered?.235:1.937),back=front-(covered?1.826:1.669);
            const radius=covered?.574:.601;
            wheelset(radius,.413,[-end+1.179,-end+2.617,end-1.159]);
            box(0,.91,0,1.77,.483,length-.519,seal);
            if(covered)cabOver(back,front,x);
            else bonnetCab(back,front,x);
            const stop=back-(covered?1.199:.212), start=-end+.147, depth=stop-start, z=(start+stop)/2;
            for(const s of sides){
                // Saddle tanks, straps and heavy U-section chassis rails.
                const p=(u,y,v)=>[u*s,y,v],tank=covered?.46:back-.89,span=covered?1.764:1.226;
                box(s*1.038,.886,tank,.444,.535,span,low);
                for(const dir of sides)flank(s*1.264,.873,tank+dir*.343*span,.078,.524,steel);
                if(detail){
                    box(s*1.262,.961,tank,.051,.233,.391,paint);
                    flank(s*1.292,.963,tank,.351,.189,low);
                    for(const k of [-1,1])flank(s*1.299,.978,tank+.128*k,.029,.137,steel);
                    rod(p(1.146,.71,tank-.475*span),p(1.172,.751,tank+.475*span),.022,steel);
                }
            }
            const frame=covered?'#565c42':'#51583e';
            box(0,1.315,z,2.543,.198,depth+.025,low);
            box(0,.714,-end+.123,2.489,.149,.174,seal);
            for(const s of sides){
                box(s*1.184,1.805,z,.139,.803,depth,frame);
                box(s*1.119,.61,-end+.266,.358,.58,.084,rubber);
                panel(s*.814,.881,-end+.073,.28,.138,tail);
                panel(s*.931,.884,-end+.067,.078,.119,amber);
                for(let i=0;i<4;i++){
                    flank(s*1.257,1.509+i*.198,z,depth-.017,.171,i%2?paint:high);
                    flank(s*1.106,1.509+i*.198,z,depth-.017,.171,i%2?low:'#706548');
                }
                for(let i=0;i<6;i++){
                    const u=start+.057+i*(depth-.114)/5;
                    const x=s*1.264;
                    m.quad([x,1.398,u-.036],[x,1.398,u+.036],[x,2.214,u+.036],[x,2.214,u-.036],low);
                    flank(s*1.273,1.805,u-.024,.018,.812,high);
                    if(!covered)box(s*1.192,2.232,u,.142,.077,.071,low);
                }
                box(0,1.804,z+s*(depth/2-.052),2.34,.799,.1,frame);
            }
            if(detail)for(const s of sides){
                const p=(u,y,v)=>[u*s,y,v];
                for(let i=0;i<6;i++){
                    const u=start+.057+i*(depth-.114)/5;
                    const X=1.307*s;
                    for(const y of [1.521,2.113]){
                        flank(X,y,u,.059,.069,steel);
                        flank(X+s*.007,y,u,.032,.031,rim);
                    }
                    flat(s*1.185,2.215,u,.178,.065,steel);
                }
                stains(1.259*s,1.69,z,.479,depth-.132,28);
                line([p(1.243,1.168,start+.189),p(1.313,1.035,start+.223),
                     p(1.314,1.039,start+2.571),p(1.245,1.148,start+2.641)],.034,steel);
                for(let i=0;i<5;i++){
                    const t=start+.321+i*.797;
                    flank(s*1.258,1.336,t,.196,.072,seal);
                    flank(s*1.268,1.342,t,.171,.043,amber);
                }
                if(covered){
                    for(let i=0;i<6;i++){
                        const v=start+.054+(depth-.108)*i/5;
                        rod(p(1.239,2.189,v),p(1.222,3.021,v+.009),.021,'#78755b');
                        rod(p(1.222,3.021,v+.009),p(.888,3.352,v),.018,'#737351');
                    }
                }else{
                    // Corner ribs with rusty tie-down loops along the wood.
                    for(let i=0;i<4;i++){
                        const t=start+.592+i*.888;
                        line([p(1.184,2.187,t),p(1.184,2.253,t+.014),
                              p(1.184,2.253,t+.174),p(1.184,2.187,t+.188)],.021,steel);
                    }
                }
            }
            if(covered){
                // Rounded, uneven tarp, segmented by hooped supports and stitched ties.
                const cap=[[2.141,1.217],[height-.431,1.197],[height-.206,1.068],
                    [height-.041,.791],[height-.041,-.791],[height-.206,-1.068],
                    [height-.431,-1.197],[2.141,-1.217]];
                for(let j=0;j<5;j++){
                    const u=start+depth*j/5,v=u+depth/5;
                    const pt=(i,t,slack)=>[cap[i][1]*(1-slack*.02),cap[i][0]-.042*slack,t];
                    for(let i=0;i<cap.length-1;i++){
                        const canvas=i===3?'#747f61':i===1||i===5?'#71785d':'#5f6b51';
                        // A raised seam follows each hoop over the sagging canvas.
                        const seam=(k,t)=>[cap[k][1]*1.008,cap[k][0]+.009,t];
                        m.quad(seam(i,u),seam(i+1,u),seam(i+1,u+.028),seam(i,u+.028),'#434e3c');
                        for(const [a,b] of [[0,.5],[.5,1]]){
                            const p=(i,t)=>pt(i,u+(v-u)*t,t===.5?1:0);
                            m.quad(p(i,a),p(i+1,a),p(i+1,b),p(i,b),canvas);
                        }
                        if(j===0||j===4){
                            const y=j===0?u:v;
                            m.tri(pt(i,y,0),pt(i+1,y,0),[0,2.141,y],frame);
                        }
                    }
                    for(const s of sides){
                        const x1=s*1.294;
                        for(let i=0;i<3;i++){
                            const a=u+.084+i*.115;
                            m.tri([s*1.234,2.155,a],[s*1.236,2.155,a+.069],
                                [s*1.202,2.64+(i%2)*.267,u+.097],'#505a43');
                        }
                        flank(s*1.233,2.212,(u+v)*.5,v-u,.041,'#7f8064');
                        const tag=(f,h,w)=>[s*(1.281+w),h,u+(v-u)*f];
                        for(let i=0;i<3;i++){
                            const a=i/3,b=(i+.5)/3,c=(i+1)/3;
                            m.quad(tag(a,2.209,0),tag(a,2.188,0),tag(b,2.08,.015),tag(b,2.101,.015),'#a19677');
                            m.quad(tag(c,2.209,0),tag(c,2.188,0),tag(b,2.08,.015),tag(b,2.101,.015),'#94876d');
                        }
                        flank(s*1.239,2.163,u+.071,.091,.073,black);
                        m.quad([x1,2.192,u],[x1,2.192,u+.042],[x1,2.028,u+.38],[x1,2.028,u+.338],black);
                        m.quad([x1,2.028,u+.338],[x1,2.028,u+.38],[x1,2.192,v],[x1,2.192,v-.042],black);
                        m.quad([s*1.227,2.152,u],[s*1.227,2.152,u+.037],
                            [s*1.209,height-.416,u+.037],[s*1.209,height-.416,u],frame);
                    }
                    for(const q of marks){
                        const bar=(a,t)=>[(q+a*.1008*stripeScale)*1.82,height-.026-.042*(t===.5?1:0),u+(v-u)*t];
                        for(const [a,b] of [[0,.5],[.5,1]])m.quad(bar(-1,a),bar(1,a),bar(1,b),bar(-1,b),white);
                    }
                }
                rear(2.049,1.967,1.505,start-.014);
                for(const s of sides){
                    panel(s*.83,2.934,start-.013,.592,.142,'#48513b');
                    panel(s*.834,2.949,start-.018,.541,.04,'#828569');
                }
            } else {
                flat(0,1.423,z,2.222,depth-.167,'#3b3e31');
                for(let i=-5;i<=5;i++)flat(.193*i,1.435,z,.177,depth-.237,i%2?'#685f47':'#716b50');
                for(let j=0;j<5;j++){
                    const p=start+.501+j*(depth-1)/4;
                    box(0,1.439,p,2.15,.023,.064,low);
                    for(const s of sides){
                        flat(s*.93,1.452,p,.042,.042,silver);
                        box(s*1.101,1.779,p,.053,.761,.046,low);
                    }
                }
                for(let i=0;i<4;i++)panel(0,1.51+i*.196,start-.007,2.296,.167,i%2?paint:high);
                for(const s of sides){
                    box(s*1.033,1.821,start-.06,.074,.846,.049,low);
                    const z=stop-.388;
                    for(let i=0;i<12;i++){
                        const p=(j,d,k=1)=>[s*.569+.504*k*Math.cos(j*Math.PI/6),1.943+.504*k*Math.sin(j*Math.PI/6),z+d];
                        m.quad(p(i,0),p(i+1,0),p(i+1,.258),p(i,.258),i%2?rubber:'#414039');
                    }
                    diskZ(s*.569,1.943,z,.504,rubber);
                    diskZ(s*.569,1.943,z-.014,.282,steel);
                    diskZ(s*.569,1.943,z-.024,.238,low);
                    diskZ(s*.569,1.943,z-.034,.099,black,8);
                    diskZ(s*.569,1.943,z+.258,.504,rubber);
                }
                rear(1.808,1.54,.719,start-.016);
            }
        } else if(type===5){
            // Four paired axles sit aft of a long, sharply swept bow. Hull
            // stations carry two folded shoulders and a narrower raised deck.
            wheelset(.445,.353,[-1.95,-.866,.504,1.598]);
            const clay='#70604b',pale='#8a8969',trim='#333a30',shadow='#22271f';
            const hull=[
                // z, floor y/x, upper rim y/x, deck y/x
                [ 3.49,.97,.927,1.176,.987,1.209,.945],
                [ 3.11,.75,1.01,1.216,1.163,1.262,1.103],
                [ 2.71,.62,1.01,1.216,1.384,1.664,.861],
                [ 2.24,.43,.951,1.216,1.445,1.664,1.113],
                [ 1.61,.43,.951,1.216,1.445,1.664,1.113],
                [ 1.18,.43,.951,1.216,1.445,1.735,1.113],
                [-2.84,.43,.951,1.216,1.445,1.735,1.113],
                [-3.34,.69,1.021,1.216,1.335,1.735,1.036]
            ];
            function section([z,b,x,h,r,t,q]){
                return [[-x,b,z],[x,b,z],[r,h,z],[q,t,z],[-q,t,z],[-r,h,z]];
            }
            const rings=hull.map(section);
            for(let i=1;i<rings.length;i++){
                const a=rings[i-1],b=rings[i];
                const colors=[shadow,i===1?paint:low,paint,i===2?paint:high,paint,i===1?paint:low];
                for(let j=0;j<a.length;j++){
                    const k=(j+1)%a.length;
                    m.quad(a[j],a[k],b[k],b[j],colors[j]);
                }
            }
            for(const a of [rings[0],rings[rings.length-1]])
                for(let i=1;i<a.length-1;i++)m.tri(a[0],a[i],a[i+1],low);

            // Very thin raised fittings have open ends. Their three visible
            // sides catch light without the cost of a full prism per segment.
            function rail(a,b,w,color){
                const [x,y,z]=a,[u,v,q]=b;
                const dx=u-x,dy=v-y,dz=q-z,k=Math.hypot(dx,dz);
                const ax=k?w*dz/k:w,az=k?-w*dx/k:0,len=Math.hypot(k,dy);
                const bx=az*dy/len,by=(ax*dz-az*dx)/len,bz=-ax*dy/len;
                const end=([x,y,z])=>[[x+ax,y,z+az],[x-ax*.5+bx,y+by,z-az*.5+bz],[x-ax*.5-bx,y-by,z-az*.5-bz]];
                const p=end(a),r=end(b);
                for(let j=0;j<3;j++){
                    const l=(j+1)%3;m.quad(p[j],p[l],r[l],r[j],color);
                }
            }
            function puck(x,y,z,rx,rz,col,n=10){
                const p=i=>[x+rx*Math.sin(i*2*Math.PI/n),y,z+rz*Math.cos(i*2*Math.PI/n)];
                for(let i=1;i<n-1;i++)m.tri(p(0),p(i),p(i+1),col);
            }
            // Inset trapezoidal windows wrap onto the angled front corners.
            function pane(p){
                function frame(u,v,offset,col){
                    m.quad(p(u,v,offset),p(1-u,v,offset),p(.924-u,1-v,offset),p(.052+u,1-v,offset),col);
                }
                frame(0,0,0,trim);frame(.017,.041,.004,pale);frame(.04,.081,.008,black);frame(.071,.13,.012,glass);
                m.quad(p(.108,.842,.016),p(.853,.842,.016),p(.875,.56,.016),p(.094,.66,.016),'#728181');
                m.quad(p(.207,.211,.016),p(.563,.35,.016),p(.565,.39,.016),p(.206,.247,.016),seal);
                rail(p(-.01,1,.028),p(.936,1,.028),.027,low);
            }
            panel(0,1.09,3.498,1.824,.196,paint);
            panel(0,1.006,3.503,1.831,.028,low);
            panel(0,1.185,3.511,1.821,.018,high);
            flat(0,1.278,3.117,1.375,.054,low);
            for(const s of sides){
                const q=(x,y,z)=>[x*s,y,z];
                pane((u,v,d)=>q(.084+u*.631,1.293+v*.335,3.094-.333*v+d));
                // Window at the break between bow and broadside.
                pane((u,v,d)=>q(1.438-.28*v+d,1.248+.379*v,2.161-.436*u+.067*v));
                const windowEdge=q(1.349,1.264,2.669);
                rail(q(.048,1.694,2.705),q(.75,1.694,2.705),.022,trim);
                rail(q(.918,1.265,3.106),q(.819,1.681,2.694),.032,high);
                rail(q(1.08,1.232,3.113),windowEdge,.023,pale);
                rail(windowEdge,q(1.456,1.237,2.132),.026,low);
                // Twin front lights with wire brows and rubber seals.
                box(s*.878,1.307,3.146,.278,.219,.189,trim);
                lamp(s*.878,1.308,3.25,.079);
                panel(s*1.028,1.285,3.198,.053,.08,amber);
                for(const dx of [-.118,.118])
                    rail(q(.876+dx,1.228,3.302),q(.876+dx,1.437,3.228),.018,low);
                rail(q(.744,1.435,3.225),q(1.008,1.435,3.225),.022,high);
                panel(s*.726,1.089,3.515,.16,.053,trim);
                rail(q(1.026,.766,3.109),q(.946,.97,3.489),.019,dust);
                rail(q(1.056,.782,3.112),q(1.325,1.142,2.311),.026,low);
                // Round covers set into the foredeck.
                puck(.398*s,1.672,2.235,.322,.325,trim,14);
                puck(.398*s,1.681,2.235,.291,.294,paint,14);
                flat(.409*s,1.687,2.03,.185,.049,dust);
                rail(q(.76,1.691,2.28),q(.76,1.798,2.291),.018,trim);
                rail(q(.76,1.798,2.291),q(.76,1.798,1.825),.025,pale);
                rail(q(.76,1.798,1.825),q(.76,1.64,1.823),.018,trim);
                rail(q(1.013,1.694,2.289),q(1.067,1.679,1.536),.023,low);
                flat(.43*s,1.671,1.787,.858,.021,trim);
                flat(.883*s,1.674,1.831,.049,.4,low);
                flat(.401*s,1.689,2.407,.174,.059,seal);
                flat(.401*s,1.693,2.405,.139,.028,pale);
                // Raised continuous lip, shallow shoulder recesses and
                // hanging steps occupy the extra space between axle pairs.
                box(1.376*s,1.181,-.277,.212,.085,5.727,low);
                flank(s*1.486,1.194,-.262,5.691,.044,high);
                flank(s*1.487,1.17,-.262,5.665,.012,dust);
                const wall=(z,t,d=.011)=>q(1.445-.332*t+d,1.216+.519*t,z);
                for(const [z,d] of [[-2.332,.837],[-1.41,.907],[-.489,.894],[.437,.906]]){
                    const a=z-d/2,b=z+d/2;
                    m.quad(wall(a,.128),wall(b,.128),wall(b,.965),wall(a,.965),trim);
                    m.quad(wall(a+.018,.161,.018),wall(b-.018,.161,.018),
                        wall(b-.018,.944,.018),wall(a+.018,.944,.018),paint);
                    m.quad(wall(a+.032,.908,.023),wall(b-.024,.908,.023),
                        wall(b-.024,.941,.023),wall(a+.032,.941,.023),high);
                    const port=(r,col,x)=>{
                        const p=t=>wall(z+.083*r*Math.cos(t*Math.PI/4),.571+.221*r*Math.sin(t*Math.PI/4),x);
                        for(let i=1;i<7;i++)m.tri(p(0),p(i),p(i+1),col);
                    };
                    port(1,high,.026);port(.842,seal,.032);port(.636,'#4e5850',.038);
                }
                for(const z of [-2.674,-1.815,-.907,.009,.873]){
                    rail(wall(z,.236,.014),wall(z,.332,.123),.017,low);
                    rail(wall(z,.332,.123),wall(z+.525,.332,.123),.018,pale);
                    rail(wall(z+.525,.332,.123),wall(z+.525,.236,.016),.017,low);
                }
                for(let j=0;j<9;j++){
                    const z=-2.73+.578*j;
                    flank(s*1.49,1.184,z,.049,.081,trim);
                    flank(s*1.493,1.193,z,.031,.023,rim);
                }
                const edge=(z,t,d=.013)=>q(1.445-.494*t+d,1.216-.786*t,z);
                m.quad(edge(-.477,.121),edge(.099,.121),edge(.023,.893),edge(-.411,.893),trim);
                m.quad(edge(-.45,.144,.019),edge(.07,.144,.019),edge(-.01,.867,.019),edge(-.382,.867,.019),paint);
                for(const z of [-.314,-.047]){
                    rail(q(1.37,.997,z),q(1.343,.52,z),.023,trim);
                    rail(q(1.255,.519,z),q(1.355,.519,z),.024,low);
                }
                for(let j=0;j<3;j++)rail(q(1.356,.497+j*.171,-.336),q(1.356,.497+j*.171,-.029),.025,steel);
                for(let i=0;i<28;i++){
                    const z=-2.711+4.878*(.5+.5*Math.sin(i*5.31+s*1.42));
                    const v=.026+.095*Math.abs(Math.sin(z*12));
                    m.tri(wall(z,.03,.021),wall(z+.073,.023,.023),wall(z+.051,v,.022),i%4?clay:dust);
                }
                // Bolt strips, grilles and a divided tail panel frame the
                // high-contrast markings on the deck and rear face.
                flat(.913*s,1.747,-.796,.312,3.891,low);
                flat(.921*s,1.751,-.801,.273,3.858,paint);
                for(let j=0;j<8;j++){
                    const z=-2.548+.498*j;
                    flat(s*.978,1.756,z,.101,.034,trim);
                    flat(s*.978,1.758,z+.014,.085,.014,silver);
                }
                flat(.901*s,1.76,-2.678,.302,.954,trim);
                for(let j=0;j<8;j++)flat(.904*s,1.766,-3.09+.117*j,.282,.063,high);
                box(s*.924,1.198,-3.392,.422,.933,.134,low);
                for(let j=0;j<8;j++){
                    panel(s*.924,.819+j*.096,-3.468,.383,.082,black);
                    panel(s*.924,.826+j*.096,-3.475,.376,.036,paint);
                }
                panel(s*.928,1.603,-3.478,.295,.088,seal);
                panel(s*.991,1.609,-3.484,.102,.069,tail);
                panel(s*.881,1.609,-3.484,.072,.062,amber);
                box(s*.835,.687,-3.404,.312,.112,.171,steel);
                box(s*1.29,.657,-2.539,.418,.694,.073,rubber);
                panel(s*1.302,.344,-2.584,.381,.03,clay);
            }
            // Low faceted cupola, raised seam, slim roof silhouette.
            loft([[1.723,.677,-1.912,-.098,.361],[1.815,.698,-1.92,-.087,.385],
                [1.894,.623,-1.811,-.136,.334]], [trim,paint]);
            loft([[1.878,.631,-1.787,-.224,.201],[1.973,.698,-1.842,-.092,.232],
                [2.364,.603,-1.846,-.234,.204],[2.442,.553,-1.793,-.341,.208]],
                [low,paint,high]);
            for(const s of sides){
                const lip=(z,t,d)=>[s*(.698-.095*t+d),1.973+.391*t,z];
                m.quad(lip(-1.543,.121,.011),lip(-.538,.121,.011),lip(-.63,.824,.011),lip(-1.543,.824,.011),low);
                m.quad(lip(-1.511,.178,.018),lip(-.596,.178,.018),lip(-.664,.77,.018),lip(-1.511,.77,.018),paint);
                for(const z of [-1.43,-.838]){
                    rail(lip(z,.131,.028),lip(z,.873,.028),.021,low);
                    rail(lip(z,.887,.011),lip(z,.887,.119),.021,trim);
                }
                rail(lip(-1.43,.887,.115),lip(-.838,.887,.115),.025,pale);
                rail(lip(-1.53,.1,.018),lip(-.412,.1,.018),.019,dust);
                box(s*.466,2.19,-1.847,.238,.264,.098,low);
                panel(s*.466,2.193,-1.901,.188,.201,paint);
                panel(s*.466,2.265,-1.906,.096,.036,trim);
                box(s*.494,2.25,-.28,.238,.17,.254,trim);
                panel(s*.494,2.251,-.147,.176,.095,glass);
                panel(s*.494,2.284,-.141,.163,.019,'#7e8f91');
            }
            puck(0,2.455,-1.272,.3,.294,low,12);
            puck(0,2.463,-1.272,.27,.273,friendly?white:paint,12);
            box(0,2.483,-1.37,.201,.066,.094,low);
            loft([[2.054,.304,-.298,.062,.047],[2.255,.267,-.316,.133,.036],
                [2.348,.231,-.336,-.016,.031]],[low,high]);
            rail([0,2.207,.056],[0,2.223,1.403],.054,'#514f44');
            rail([0,2.223,1.366],[0,2.231,1.971],.037,steel);
            if(detail)for(const s of sides){
                // Surface seams, faded paint chips and handgrips on the upper fold.
                const p=(u,y,v)=>[u*s,y,v];
                const at=(z,t,d=.016)=>p(1.445-.332*t+d,1.216+.519*t,z);
                for(let j=0;j<7;j++){
                    const z=-2.793+j*.562;
                    rod(at(z,.083),at(z+.028,.952),.014,j%3?low:trim);
                    m.tri(at(z+.014,.211),at(z+.024,.522),at(z+.214,.223),clay);
                    m.tri(at(z+.06,.817),at(z+.119,.89),at(z+.275,.801),pale);
                    for(let i=0;i<5;i++){
                        const t=.051+.184*i;
                        m.quad(at(z,t,.021),at(z+.038,t,.022),at(z+.038,t+.057,.021),at(z,t+.057,.022),rim);
                    }
                }
                line([p(1.048,1.696,-2.698),p(1.054,1.82,-2.614),p(1.054,1.82,-1.839),
                      p(1.054,1.722,-1.785)],.021,low);
                for(const z of [-2.156,-1.76,-.614,.109,.826]){
                    rod(p(1.201,1.602,z),p(1.056,1.79,z+.023),.019,steel);
                }
                line([p(.71,1.647,2.447),p(.726,1.734,2.419),p(.726,1.732,1.859),
                      p(.713,1.646,1.821)],.022,trim);
                rod(p(.083,1.29,3.126),p(.574,1.387,3.018),.015,seal);
                rod(p(.326,1.287,3.132),p(.393,1.354,3.07),.022,steel);
                for(const z of [-3.321,-2.52]){
                    flat(s*.796,1.782,z,.298,.094,steel);
                    flat(s*.795,1.786,z,.257,.056,low);
                }
                for(let j=0;j<4;j++){
                    const z=[-1.95,-.866,.504,1.598][j];
                    for(let i=0;i<9;i++){
                        const a=.69813*i;
                        const x=s*1.516,y=.483+.327*Math.cos(a),v=z+.327*Math.sin(a);
                        m.tri([x,y-.027,v-.016],[x,y+.035,v+.082],[x,y+.039,v-.017],(i+j)%3?'#4a4638':'#655942');
                    }
                    const x=s*1.461;
                    m.quad([x,.988,z-.318],[x,1.045,z-.355],[x,1.102,z+.302],[x,1.019,z+.326],j%2?low:steel);
                }
                for(let j=0;j<4;j++){
                    const y=.899+j*.127;
                    panel(s*.937,y,-3.489,.254,.024,'#504a3c');
                }
                // A visible gasket on either side of the rear deck seam.
                flat(s*.759,1.748,-2.582,.054,1.36,trim);
                flat(s*.764,1.751,-2.592,.026,1.365,pale);
                for(let j=0;j<12;j++){
                    const z=-3.134+j*.104;
                    flat(s*.774,1.754,z,.044,.026,steel);
                }
            }
            rear(1.213,1.342,.925,-3.358);
            for(const u of marks){
                const x=1.612*u;
                flat(x,1.752,-2.597,.3088*stripeScale,1.414,white);
                flat(x,1.75,.562,.3088*stripeScale,1.132,white);
                flat(x,2.449,-1.066,.2624*stripeScale,1.308,white);
            }
        } else {
            // Tracked industrial carrier with a raised glass cabin and ventilated deck.
            for(const s of sides){
                const x=s*1.277, outer=s*1.715;
                const track=[[.04,-2.434],[.169,-2.786],[.69,-3.216],[1.289,-3.088],
                    [1.289,3.088],[.69,3.216],[.169,2.786],[.04,2.434]];
                const p=(j,offset)=>[x+offset,track[j][0],track[j][1]];
                for(let i=0;i<track.length;i++){
                    const j=(i+1)%track.length;
                    m.quad(p(i,-.412),p(i,.412),p(j,.412),p(j,-.412),rubber);
                    if(i&&j)for(const k of [-.412,.412])m.tri(p(0,k),p(i,k),p(j,k),black);
                }
                for(let i=-3;i<=3;i++){
                    const z=i*.863;
                    disc(s*1.697,.635,z,.417,rubber,12);
                    disc(s*1.706,.635,z,.334,low,10);
                    disc(outer,.635,z,.243,steel,8);
                    disc(s*1.728,.635,z,.124,rubber,8);
                    for(let j=0;j<5;j++){
                        const a=j*Math.PI*.4;
                        disc(s*1.721,.635+.185*Math.cos(a),z+.185*Math.sin(a),.038,black,5);
                    }
                }
                // Individual links wrap around the track profile, including the rising
                // ends. The outer pin plates and forked ribs share each local frame.
                for(let j=0;j<track.length;j++){
                    const [y0,z0]=track[j],[y1,z1]=track[(j+1)%track.length];
                    const d=Math.hypot(y1-y0,z1-z0),ny=(z1-z0)/d,nz=-(y1-y0)/d;
                    const count=Math.max(1,Math.round(d/.223));
                    for(let i=0;i<count;i++){
                        const q=(u,v,r)=>{
                            const k=(i+.5+v)/count;
                            return [x+s*u,y0+(y1-y0)*k+ny*r,z0+(z1-z0)*k+nz*r];
                        };
                        const base=j===7?'#554f41':i%4?'#5c564e':'#625946';
                        m.quad(q(.422,-.394,.027),q(.422,.394,.027),
                            q(.422,.394,-.085),q(.422,-.394,-.085),base);
                        if(j===7||j===3)continue;
                        for(const dir of sides){
                            const u=.408*dir;
                            m.quad(q(u,-.277,.032),q(0,-.013,.032),q(0,.21,.032),q(u,-.068,.032),i%3?steel:base);
                            m.quad(q(u,-.277,.032),q(0,-.013,.032),q(0,-.013,0),q(u,-.277,0),seal);
                        }
                    }
                }
                box(x,1.342,0,.901,.123,6.46,low);
                for(let i=-3;i<=3;i++){
                    const z=i*.88;
                    box(s*1.338,1.469,z,.804,.131,.816,i%2?paint:high);
                    box(s*1.672,1.265,z,.119,.391,.823,paint);
                    const corner=(u,h,v)=>[s*u,h,z+v];
                    m.quad(corner(1.732,1.383,-.407),corner(1.732,1.383,.407),
                        corner(1.739,.853+(i%2)*.064,.35),corner(1.739,.877,-.35),i%2?'#565942':'#494c3a');
                    for(let k=0;k<4;k++){
                        const v=-.279+.177*k;
                        flank(s*1.74,1.027,v+z,.147-.023*(k%2),.141,k%3?low:paint);
                    }
                    flank(s*1.739,1.142,z,.8,.036,low);
                    for(const q of sides){
                        flank(s*1.738,1.403,z+q*.244,.107,.041,steel);
                        flat(s*1.381,1.545,z+q*.333,.492,.043,low);
                    }
                }
                for(let i=0;i<8;i++)flat(s*1.337,1.549,-2.939+.128*i,.599,.075,seal);
                for(let j=0;j<2;j++){
                    const z=-1.42+j*.95;
                    box(s*1.337,1.727,z,.531,.346,.895,paint);
                    box(s*1.337,1.927,z,.568,.069,.94,low);
                    flank(s*1.608,1.774,z,.28,.066,black);
                    for(const v of sides){
                        flank(s*1.611,1.728,z+v*.316,.068,.326,dust);
                        flat(s*1.337,1.969,z+v*.316,.543,.068,dust);
                    }
                }
            }
            box(0,1.192,0,2.212,.974,length-.286,paint);
            shell([[1.554,-2.773,1.036],[1.934,-2.468,1.031],[1.934,2.58,.956],[1.561,3.214,1.041]],high);
            // Faceted silhouette for the heavy class. The projecting detail
            // is strictly decorative. All contact tests use the original body.
            loft([[1.859,1.176,-1.521,2.079,.407],[2.12,1.402,-1.413,1.986,.526],
                [2.499,1.243,-1.21,1.614,.467],[2.669,1.012,-1.073,1.402,.286]],
                [low,paint,high]);
            const rz=.146,rw=1.782,rd=2.49;
            box(0,2.669,rz,1.654,.059,2.176,seal);
            const band=(z,h,r,col)=>{
                const at=(d,i)=>[Math.sin(i*Math.PI/5)*r,2.242+Math.cos(i*Math.PI/5)*r,z+d];
                for(let i=0;i<10;i++){
                    m.quad(at(0,i),at(0,i+1),at(h,i+1),at(h,i),col);
                    m.tri(at(h,i),at(h,i+1),[0,2.242,z+h],low);
                }
            };
            band(1.71,.66,.264,low);band(2.34,2.57,.108,paint);
            band(2.53,.54,.144,high);band(3.21,.152,.135,low);
            band(4.53,.282,.134,low);band(4.88,.18,.129,steel);
            panel(0,2.242,5.064,.146,.146,black);
            for(const s of sides){
                // Wedge-shaped blocks pick up different sky and soil tones.
                for(let i=0;i<3;i++){
                    const x=.29+.341*i,z=2.083-.183*i;
                    const section=(d,y,r)=>[s*(x+d+.47*r),y,z-.533*d+r];
                    const q=[[2.039,-.104],[2.234,.107],[2.54,-.227],[2.512,-.444]];
                    const a=q.map(([y,r])=>section(0,y,r)),b=q.map(([y,r])=>section(.321,y,r));
                    for(let j=0;j<4;j++)m.quad(a[j],b[j],b[(j+1)%4],a[(j+1)%4],j===1?(i===1?paint:high):low);
                    m.quad(...a,low);m.quad(...b,paint);
                    rod(section(.047,2.262,.085),section(.259,2.262,.085),.027,steel);
                }
                for(let i=0;i<5;i++){
                    const z=-.989+i*.455;
                    box(s*1.352,2.239,z,.178,.371,.431,i%2?low:paint);
                    box(s*1.335,2.437,z,.205,.048,.431,high);
                    flank(s*1.448,2.234,z,.33,.198,i===3?dust:low);
                    flank(s*1.452,2.344,z,.228,.033,steel);
                }
                box(s*.917,2.639,-.579,.378,.21,.507,low);
                box(s*.927,2.754,-.579,.405,.071,.549,paint);
                panel(s*.92,2.657,-.318,.291,.083,glass);
                // Ribbed rear shelf and raised cast-iron lifting eyes.
                for(let j=0;j<7;j++)panel(s*.472,2.123+j*.051,-1.329+j*.024,.759,.032,seal);
                for(const u of [-.377,.377]){
                    const x=s*1.283+u*.738;
                    box(x,1.291,3.224,.073,.288,.253,low);
                }
                box(s*1.281,1.348,3.319,.629,.073,.069,steel);
                box(s*1.238,1.471,3.146,.84,.127,.225,low);
                panel(s*1.174,1.474,3.262,.18,.065,head);
                for(let j=0;j<4;j++)panel(s*1.149,1.294-j*.11,3.232,.677,.067,'#30342c');
                flat(s*.403,2.012,2.299,.696,.576,low);
                box(s*.408,1.963,2.299,.741,.084,.623,paint);
                for(let j=0;j<3;j++)flat(s*.404,2.015,2.142+j*.147,.598,.096,paint);
            }
            roof(rz,rw,rd-.139);
            for(const sign of sides){
                box(sign*.531,1.961,-1.92,.887,.064,.957,paint);
                for(let i=0;i<8;i++)flat(sign*.531,2,-1.565-i*.101,.745,.059,seal);
                for(let i=0;i<6;i++)flat(sign*1.372,1.553,2.817-i*.116,.45,.049,low);
                panel(sign*.874,1.615,-end+.128,.272,.098,tail);
            }
            if(detail)for(const s of sides){
                const p=(u,y,v)=>[s*u,y,v];
                line([p(1.235,2.442,-1.204),p(1.487,2.453,-.981),
                    p(1.487,2.452,.845),p(1.242,2.433,1.199)],.038,steel);
                for(const z of [-.639,.219,.677])rod(p(1.266,2.484,z),p(1.479,2.44,z),.024,low);
                for(let j=0;j<5;j++)stains(s*1.454,2.199,-.989+j*.455,.302,.383,4);
                for(let i=0;i<7;i++){
                    const v=(i-3)*.863;
                    // Recessed rim and alternating patches of packed clay.
                    const at=(t,r,d)=>p(d,.635+r*Math.cos(t),v+r*Math.sin(t));
                    for(let j=0;j<10;j++){
                        const a=.6283185*j,b=a+.6283185;
                        m.quad(at(a,.345,1.716),at(b,.345,1.716),at(b,.309,1.724),at(a,.309,1.724),
                            (j+2*i)%4?steel:'#786953');
                        if(j%2)m.tri(at(a,.366,1.718),at(a+.264,.344,1.718),
                            at(b,.406,1.718),(i+j)%3?'#514c40':'#655644');
                    }
                    disc(s*1.731,.635,v,.076,steel,8);
                    disc(s*1.734,.635,v,.049,low,8);
                    const z=(i-3)*.88;
                    for(const k of sides){
                        const v=z+k*.339;
                        box(s*1.677,1.423,v,.094,.123,.062,low);
                        flank(s*1.734,1.45,v,.036,.053,rim);
                        flat(s*1.37,1.562,v,.402,.048,steel);
                    }
                    flank(s*1.739,1.184,z,.598,.034,low);
                    stains(s*1.739,1.128,z,.387,.722,7);
                    for(let j=0;j<6;j++){
                        const u=z-.241+j*.094;
                        flank(s*1.739,1.28,u,.027,j%2?.13:.041,j%3?paint:high);
                    }
                }
                for(let i=0;i<6;i++){
                    const z=-2.341+i*.146;
                    box(s*.487,2.017,z,.804,.049,.081,low);
                    flat(s*.48,2.047,z,.709,.038,i%2?rim:steel);
                }
                line([p(1.565,1.582,-2.819),p(1.6,1.735,-2.721),p(1.6,1.742,-1.974),p(1.556,1.549,-1.866)],.029,steel);
                for(let j=0;j<8;j++){
                    const z=-.946+.304*j;
                    flat(s*.719,2.702,z,.179,.062,low);
                    flat(s*.712,2.706,z,.134,.034,steel);
                }
                for(const v of [-1.242,.168,.961]){
                    box(s*1.259,1.817,v,.12,.324,.139,low);
                    flank(s*1.326,1.879,v,.064,.148,rim);
                }
            }
            rear(1.18,1.851,.829);
            loft([[.661,.779,2.779,3.16,.124],[1.083,1.068,2.791,3.352,.109],
                [1.513,1.037,2.689,3.24,.099]],[low,paint]);
            for(const s of sides){
                box(s*.813,1.204,3.318,.227,.162,.065,low);
                lamp(s*.812,1.201,3.342,.058);
                panel(s*.417,1.168,3.338,.459,.084,low);
            }
        }
    };
})();

;// The replay's sport quad. Both meshes are static, with the propeller pivots
// encoded per vertex so a single spin uniform animates the whole rotor pass.
(function(G){
'use strict';
const X=.242,Z=.222,TAU=Math.PI*2;
const vertex=`
{
  if(aColor.a<.90){
    float hub=floor(aColor.a*5.+.01)-1.;
    vec2 side=vec2(mod(hub,2.),floor(hub*.5))*2.-1.;
    vec2 origin=side*vec2(${X},${Z});
    float angle=spin*side.x*side.y;
    float c=cos(angle),s=sin(angle);
    vertex.xz=origin+mat2(c,s,-s,c)*(vertex.xz-origin);
  }
}`;
function build(m,rotors){
  const old=m.material,oldRotor=rotors.material;
  m.material=255;
  const black='#191b1d',rubber='#24252a',edge='#505658',carbon='#333939';
  const ash='#828c8e',metal='#adc0c8',yellow='#f1c12f',red='#cc3b32';
  const {sin,cos}=Math,signs=[-1,1];
  function band(a,b,color){
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length;
      m.quad(a[i],a[j],b[j],b[i],typeof color==='string'?color:color[i%color.length]);
    }
  }
  function cap(ring,color){
    for(let i=2;i<ring.length;i++)m.tri(ring[0],ring[i-1],ring[i],color);
  }
  function cable(points,w,color){
    for(let i=1;i<points.length;i++)m.beam(...points[i-1],...points[i],w,color);
  }
  // Loft the beveled shell over arbitrary outlines in the horizontal plane.
  function shell(points,y0,y1,top,sides,bottom=black){
    const row=y=>points.map(([x,z])=>[x,y,z]);
    const a=row(y0),b=row(y1);
    band(a,b,sides);cap(a,bottom);cap(b,top);
  }
  function lathe(rows,colors,project,n=10){
    let last;
    rows.forEach(([h,r],i)=>{
      const ring=Array.from({length:n},(_,k)=>{
        const a=TAU*(k+.5)/n;
        return project(r*cos(a),h,r*sin(a));
      });
      if(i)band(last,ring,colors[i-1]);
      else cap(ring,black);
      last=ring;
    });
    cap(last,colors[rows.length-1]);
  }

  // Chamfered carbon plates sandwich a dark inset, with a bright edge that
  // stays visible when the aircraft banks against the ground.
  const plate=[[-.031,-.166],[.031,-.166],[.050,-.11],[.050,.092],
    [.031,.161],[-.031,.161],[-.050,.092],[-.050,-.11]];
  shell(plate,-.041,-.033,carbon,edge);
  shell(plate,.021,.029,edge,carbon);
  shell(plate.map(([x,z])=>[x*.6,z*.60]),-.03,.019,'#494c40','#30343a');
  for(const s of signs){
    for(const z of [-.128,-.081,.066,.099])m.box(.035*s,-.005,z,.008,.057,.008,carbon);
    m.box(.034*s,-.016,0,.009,.009,.157,'#9b955e');
    for(let i=-1;i<=1;i++)m.box(.036*s,-.005,i*.039,.011,.014,.026,black);
    m.box(.037*s,-.024,-.128,.01,.015,.017,metal);
    cable([[.035*s,-.015,.113],[.051*s,.005,.087],[.049*s,.013,.047],
      [.035*s,-.006,.010]],.005,s>0?yellow:red);
    cable([[.034*s,-.022,-.016],[.053*s,.004,-.048],[.047*s,.012,-.079],
      [.033*s,-.021,-.11]],.006,edge);
  }

  // The actual catalogue prop is added by DronFleet for the recorded
  // player selection. Keep the dark lower trim on the common shell.
  m.box(0,-.045,0,.06,.012,.178,rubber);
  for(const s of signs){
    // Flat diagonal bracing has a blue highlight on the upper edge.
    m.beam(s*.191,-.035,-.173,s*.191,-.035,.166,.008,'#47505b');
    m.beam(s*.191,-.03,-.173,s*.191,-.03,.166,.003,'#8ba4ab');
  }

  // Long carbon arms with a bevel, graphite bands and a small metal rim.
  for(let i=0;i<4;i++){
    const sx=(i%2)*2-1,sz=(i>>1)*2-1,x=X*sx,z=Z*sz;
    const dx=x-.026*sx,dz=z-.033*sz,span=Math.hypot(dx,dz);
    const arm=(t,y,u)=>[x+dx*(t-1)+u*dz/span,y,z+dz*(t-1)-u*dx/span];
    const section=(t,width,y)=>[arm(t,y,-width),arm(t,y,width)];
    const lower=[...section(.01,.021,-.036),...section(1,.014,-.031).reverse()];
    const upper=[...section(.01,.021,-.022),...section(1,.014,-.016).reverse()];
    m.prism(lower,upper,carbon);
    for(const s of signs){
      m.beam(...arm(.11,-.023,s*.020),...arm(.92,-.018,s*.014),.003,edge);
      m.beam(...arm(.09,-.019,s*.004),...arm(.91,-.012,s*.004),.005,s>0?'#384149':black);
    }
    for(const t of [.29,.55,.79]){
      const y=t*.008-.016,w=.024-.007*t;
      m.quad(...section(t-.021,w,y),...section(t+.021,w,y+.001).reverse(),rubber);
      m.quad(...section(t-.021,w,y+.001),...section(t-.015,w,y+.002).reverse(),edge);
    }
    const hub=(u,h,v)=>[x+u,h,z+v];
    lathe([[-.036,.017],[-.032,.029],[-.016,.031],[-.01,.021],
      [-.005,.028],[.022,.028],[.027,.023],[.03,.012],[.042,.011]],
      [rubber,carbon,edge,black,[rubber,'#373a3d',black,carbon],edge,
       [black,'#517180'],rubber,black],hub);
    lathe([[.042,.009],[.048,.008]],[edge,ash],hub,6);
    // Three curved blades, each with a slight twist and a short swept arc
    // of translucent paint behind it. The arcs share the blades' pivots.
    const label=(i+1)*51,dir=sx*sz;
    for(let blade=0;blade<3;blade++){
      const phase=blade*TAU/3+i*.437;
      const tip=(r,a,h)=>{
        const t=phase+a*dir;
        return hub(r*cos(t),h,r*sin(t));
      };
      rotors.material=label+12;
      for(let k=0;k<4;k++){
        const a=-.21-.31*k;
        rotors.quad(tip(.034,a,.036),tip(.185,a,.036),tip(.185,a-.31,.036),
          tip(.034,a-.31,.036),'#444b4d');
      }
      rotors.material=label;
      const bladeRows=[[.009,-.36,.51,.004],[.039,-.24,.16,.006],[.092,-.216,.124,.006],
        [.146,-.182,-.006,.004],[.174,-.17,-.07,.003],[.186,-.144,-.118,.001]];
      let last;
      bladeRows.forEach(([r,l,h,q],j)=>{
        const next=[tip(r,l,.039-q),tip(r,h,.039+q)];
        if(last)rotors.quad(last[0],last[1],next[1],next[0],j===5?'#5e6e75':j===4?'#41494f':'#353b40');
        last=next;
      });
    }
  }

  // Irregular charcoal wrapping tapers into the corners. The two fabric
  // bands sit proud of the surface, to remain visible even from overhead.
  const pack=(w,d,r)=>[[-w+r,-d],[w-r,-d],[w,-d+r],[w,d-r],
    [w-r,d],[-w+r,d],[-w,d-r],[-w,-d+r]];
  const ring=(w,d,r,y)=>pack(w,d,r).map(([x,z])=>[x,y,z+.016]);
  const base=ring(.04,.107,.008,.029),mid=ring(.042,.109,.011,.118);
  const top=ring(.037,.106,.011,.129).map(([x,y,z],i)=>[x,y+sin(i*1.7)*.003,z]);
  const crown=ring(.025,.092,.008,.133);
  band(base,mid,['#35373a','#53565b','#454649','#383a3f']);
  band(mid,top,['#515960','#5b6368','#515353','#414344']);
  band(top,crown,['#49515a','#66747b','#4a4b4d','#444649']);
  cap(crown,'#3b4145');cap(base,black);
  for(const s of signs){
    const z=s*.042+.016;
    m.box(0,.134,z,.077,.006,.022,black);
    for(const side of signs){
      m.box(side*.043,.079,z,.005,.098,.021,rubber);
      m.beam(side*.043,.124,z,side*.037,.134,z,.012,black);
      m.box(side*.036,.139,z,.011,.005,.026,edge);
      m.box(side*.044,.074,z+.01,.004,.092,.002,edge);
    }
  }
  m.box(0,.076,.125,.043,.065,.003,black);
  m.box(0,.074,.127,.032,.053,.002,rubber);

  // Hooded glass camera with an off-axis sky glint, framed on both sides.
  m.box(0,-.006,.137,.044,.039,.037,rubber);
  for(const s of signs){
    m.beam(s*.032,-.032,.138,s*.027,.021,.138,.014,edge);
    m.beam(s*.033,-.032,.151,s*.029,.021,.151,.006,ash);
    for(let k=0;k<3;k++)m.box(s*(.04-.001*k),-.019+k*.009,.138,.005,.004,.007,black);
  }
  lathe([[.153,.014],[.162,.017],[.166,.018],[.17,.016],[.171,.014],
    [.173,.011],[.175,.009],[.176,.006]],
    [carbon,metal,rubber,edge,black,'#293b45','#23323a','#101419'],(x,z,y)=>[x,y-.006,z],12);
  m.tri([-.009,-.004,.176],[-.003,-.003,.177],[-.004,.002,.177],'#a2c2d5');

  // Curved lead, marker lights and a white cap for a readable chase view.
  for(const s of signs){
    cable([[s*.006,.114,-.088],[s*.008,.13,-.116],[s*.009,.128,-.136],
      [s*.008,.106,-.149],[s*.005,.067,-.145]],.005,s<0?red:black);
    m.box(s*.023,-.009,-.156,.017,.024,.016,carbon);
    m.box(s*.023,-.009,-.165,.013,.008,.004,'#e74b28');
    m.beam(s*.022,-.02,-.147,s*.013,.025,-.199,.007,carbon);
    m.beam(s*.022,.012,-.145,s*.012,.029,-.196,.006,edge);
  }
  m.box(0,.05,-.145,.024,.039,.021,black);
  m.box(0,.05,-.145,.026,.019,.023,yellow);
  m.box(0,.022,-.195,.029,.012,.015,carbon);
  cable([[0,.022,-.193],[0,.055,-.214],[0,.094,-.232],[0,.131,-.24],
    [0,.163,-.241],[0,.193,-.236],[0,.223,-.222]],.0035,carbon);
  m.beam(0,.024,-.195,0,.037,-.202,.009,'#d7c784');
  lathe([[-.012,.013],[-.008,.021],[.003,.024],[.009,.021],[.015,.013]],
    ['#929d9f','#d3d9d7','#fcfaf2','#ffffff','#ffffff'],
    (x,y,z)=>[x,.228+.93*y-.36*z,-.221+.36*y+.93*z],12);
  m.material=old;rotors.material=oldRotor;
}
G.Quad={build,vertex,lean:.18,nose:.176};
})(window);

;// Arcade bonus obstacles. Intersections use the decorated panel itself as
// one continuous surface, independently of the visible slat detail level.
(function(G){
'use strict';
const iron='#41423a',dark='#343630',rim='#928975',rust='#715442';
const sides=[-1,1];
const fences=[
  [-1.12,-3.64,1.12,-3.64],[1.12,3.8,-1.12,3.8]
];
for(const s of sides){
  fences.push([s*1.12,-3.64,s*1.76,-3.13],
    [s*1.76,-3.13,s*1.76,-.22],[s*1.76,-.22,s*1.76,2.52],
    [s*1.76,2.52,s*1.24,3.39],[s*1.24,3.39,s*1.12,3.8]);
}
function rail(m,a,b,lo,hi,color){
  m.quad([a[0],lo,a[1]],[a[0],hi,a[1]],[b[0],hi,b[1]],[b[0],lo,b[1]],color);
}
function fence(m,detail,mask){
  for(const [x,z,X,Z] of fences){
    const p=(u,v=0)=>[x+(X-x)*u+v*(Z-z),z+(Z-z)*u-v*(X-x)];
    const a=p(0),b=p(1),lo=.67,hi=1.94;
    if(mask){rail(m,a,b,lo,hi,iron);continue;}
    const wide=Math.hypot(X-x,Z-z)>1.3;
    const N=detail?10:6;
    for(let i=0;i<=N;i++){
      const y=lo+(hi-lo)*i/N,w=!i||i===N?.055:detail?.029:.049;
      rail(m,a,b,y-w*.5,y+w*.5,i%3===0?dark:iron);
      if(detail||i===N){
        const edge=.026/Math.hypot(X-x,Z-z);
        const [u,v]=p(1,edge),[r,s]=p(0,edge);
        m.quad([x,y+w/2,z],[X,y+w/2,Z],[u,y+w/2,v],[r,y+w/2,s],i%4?rim:rust);
      }
    }
    const n=wide?(detail?3:2):1;
    for(let i=0;i<n;i++){
      const [u,v]=p(i/n);
      m.box(u,1.325,v,.052,1.35,.052,i?iron:dark);
    }
  }
  if(mask)return;
  for(const s of sides)for(const z of [-2.64,.18,2.19]){
    m.box(s*1.56,1.28,z,.42,.065,.067,iron);
    if(detail)m.box(s*1.77,1.28,z,.062,.1,.098,rust);
  }
}
// A continuous run around the front corners. Both LODs and the panel
// contact mesh share this outline. These panels stay with the chassis.
const skirt=[[-2.01,-3.04],[-2.01,2.95],[-1.60,3.66],
             [1.60,3.66],[2.01,2.95],[2.01,-3.04]];
function hull(m,detail,mask=false){
  const lo=.43,hi=1.44;
  for(let i=0;i<5;i++){
    const a=skirt[i],b=skirt[i+1];
    if(mask){rail(m,a,b,lo,hi,iron);continue;}
    const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);
    // Use the ordinary local-space grime and paint shader. A narrow
    // return lip catches the light on the upper edge of each slat.
    const at=(u,y,v=0)=>[a[0]+u*dx+dz*v/l,y,a[1]+u*dz-dx*v/l];
    const rows=detail?8:5;
    for(let j=0;j<rows;j++){
      const w=j===0||j===rows-1?.068:detail?.04:.066;
      const y=lo+w*.5+(hi-lo-w)*j/(rows-1);
      const p=at(0,y+w*.5),q=at(1,y+w*.5);
      const col=j===0?rust:(i+j)%3===0?dark:'#545441';
      m.quad(p,q,at(1,y-w*.5),at(0,y-w*.5),col);
      if(detail||j===rows-1)m.quad(p,q,at(1,y+w*.5,.057),at(0,y+w*.5,.057),
        (i+j)%4===1?'#8a6d4c':j===rows-1?rim:'#71705b');
    }
    const spans=i%2?1:i===2?(detail?4:3):(detail?6:4);
    for(let j=0;j<=spans;j++){
      const half=.034/l,k=half+j/spans*(1-half*2);
      const p=at(k-half,lo,-.011),q=at(k-half,hi,-.011);
      m.quad(p,q,at(k+half,hi,-.011),at(k+half,lo,-.011),j%3?iron:dark);
      if(detail)m.quad(p,q,at(k-half,hi,.073),at(k-half,lo,.073),j%2?rust:'#706958');
      if(i%2||j%2===0)continue;
      const reach=i===2?.56:.35;
      m.quad(at(k-half,1.22),at(k+half,1.22),at(k+half,1.22,reach),at(k-half,1.22,reach),rim);
      if(detail){
        m.quad(at(k-half,1.22),at(k-half,1.22,reach),at(k-half,1.13,reach),at(k-half,1.10),dark);
        m.quad(at(k-half,1.23,-.014),at(k+half,1.23,-.014),
          at(k+half,1.12,-.014),at(k-half,1.12,-.014),j===3?rust:rim);
      }
    }
  }
}
function canopy(m,detail,mask,friendly){
  const w=1.52,d=1.57,h=3.12;
  if(mask){
    m.flat(0,h,0,w*2,d*2,iron);
    for(const s of sides){
      rail(m,[s*w,-d],[s*w,d],h-.34,h,iron);
      rail(m,[-w,s*d],[w,s*d],h-.34,h,iron);
    }
    return;
  }
  const colors=['#4f4a39','#867458','#675941','#575b40','#756950','#554d41','#938161'];
  const dye=(i,j)=>colors[Math.floor((1+Math.sin(i*31.94+j*4.867))*.499*colors.length)];
  for(const s of sides){
    for(const r of sides){
      m.beam(s*1.07,1.96,r*.81,s*w,h,r*d,.044,iron);
      if(detail)m.beam(s*w,h-.6,r*d,s*w,h-.03,r*(d-.46),.03,rust);
    }
    m.box(s*w,h,0,.079,.077,2*d+.08,dark);
    m.box(0,h,s*d,w*2,.077,.079,iron);
    m.box(0,h-.34,s*d,w*2,.039,.042,dark);
    m.box(s*w,h-.34,0,.04,.045,d*2,dark);
    m.box(s*w,h-.014,0,.038,.091,2*d,rim);
    for(let i=0;i<=(detail?12:6);i++){
      const q=2*i/(detail?12:6)-1;
      m.box(s*w,h-.17,q*d,.031,.344,.033,iron);
      m.box(q*w,h-.17,s*d,.031,.344,.033,iron);
    }
  }
  // Patchwork cloth, ragged fringe, small holes, white game livery.
  const n=detail?16:8,dx=2*w/n,dz=2*d/n;
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const color=dye(i,j),x=-w+dx*(i+.5),z=-d+dz*(j+.5);
    const y=h+.047;
    if(Math.abs(x)<.57||Math.sin(i*56.1+j*9.7)<.92)m.flat(x,y,z,dx,dz,color);
    if(detail){
      m.tri([x-dx/2,y+.002,z-dz/2],[x,y+.026,z+dz/2],[x+dx/2,y+.012,z],dye(i+2,j+3));
    }
    if(i===0||i===n-1||j===0||j===n-1){
      const b=h-.17-.34*(Math.sin(i*72.3+j*2.7)*.5+.5);
      if(i===0||i===n-1)rail(m,[Math.sign(x)*(w+.042),z-dz/2],[Math.sign(x)*(w+.042),z+dz/2],b,y,color);
      if(j===0||j===n-1)rail(m,[x-dx/2,Math.sign(z)*(d+.042)],[x+dx/2,Math.sign(z)*(d+.042)],b,y,color);
    }
  }
  for(const x of G.vehicleMarks(friendly,.243))m.flat(x,h+.078,0,.206*G.vehicleStripeScale,d*1.93,'#ffffff');
}
function build(type,m,detail,friendly,mask=false){
  if(type===5)fence(m,detail,mask);
  if(type===7)canopy(m,detail,mask,friendly);
}
function mask(type){
  if(type!==5&&type!==7)return;
  const mesh=new Mesh();build(type,mesh,false,false,true);return mesh;
}
function hullMask(){
  const mesh=new Mesh();hull(mesh,false,true);return mesh;
}
G.Guards={build,mask,hull,hullMask};
})(window);

;// Cinematic vehicle. Both meshes are drawn about the same local origin.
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


;(function(G){const {sin,cos,hypot,atan2,abs,min,max,sqrt,PI}=Math,mix=(a,b,u)=>a+(b-a)*u,stripeScale=G.vehicleStripeScale,tail=[-.46,5.17,-12.24];const olive='#747750',khaki='#a49c70',green='#556041',belly='#74807c',
  steel='#666962',rim='#a3a293',rubber='#242624',dark='#303531',ash='#494741',
  glass='#394c56',white='#ffffff',rust='#77573e',sun='#d7ad56';
const blend=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
function round(axis,x,y,z,n,r,h=r){
  return Array.from({length:n},(_,i)=>{
    const a=2*PI*i/n,u=r*cos(a),v=h*sin(a);
    return axis==='z'?[x+u,y+v,z]:axis==='x'?[x,y+v,z+u]:[x+u,y,z+v];
  });
}
function cap(m,r,col){
  for(let i=2;i<r.length;i++)m.tri(r[0],r[i-1],r[i],col);
}
function join(m,a,b,col){
  for(let i=0;i<a.length;i++){
    const j=(i+1)%a.length;
    m.quad(a[i],a[j],b[j],b[i],col);
  }
}
function column(m,axis,x,y,z,n,rows,back=false){
  let last;
  for(const [d,r,col,h] of rows){
    const row=round(axis,x+(axis==='x'?d:0),y+(axis==='y'?d:0),z+(axis==='z'?d:0),n,r,h);
    if(last)join(m,last,row,col);
    else if(back)cap(m,row,col);
    last=row;
  }
  cap(m,last,rows[rows.length-1][2]);
}
// Split patches at the paint boundary. Neighbouring faces share exactly
// the same edge coordinates, without a second floating decal layer.
function paint(m,q){
  const values=q.map(([x,y,z])=>sin(z*1.65+y*.8)+.93*cos(3.2*y+x+.49*z)+.61*sin(z*2.9-3*x+y));
  const inside=[],outside=[];
  for(let i=0;i<4;i++){
    const j=(i+1)%4,v=values[i],w=values[j];
    (v>=0?inside:outside).push(q[i]);
    if((v>=0)!==(w>=0)){
      const p=blend(q[i],q[j],v/(v-w));inside.push(p);outside.push(p);
    }
  }
  cap(m,inside,values[0]>1.8?green:olive);cap(m,outside,khaki);
}
function pane(m,quad,color,broken){
  const center=blend(blend(quad[0],quad[2],.5),blend(quad[1],quad[3],.5),.5);
  const inner=quad.map(p=>blend(p,center,.107));
  join(m,quad,inner,broken?ash:'#797755');
  if(broken){m.tri(inner[0],inner[1],blend(inner[3],inner[2],.53),dark);return;}
  const [a,b,c,d]=inner,v=blend(b,c,.76),u=blend(a,d,.42);
  m.quad(a,b,v,u,color);m.quad(u,v,c,d,'#61727a');
}
function cabin(m,broken){
  const profile=[[0,1],[.55,.948],[.813,.773],[.956,.529],[1,.11],[1,-.22],
    [.933,-.5],[.745,-.801],[.411,-.95],[0,-1]];
  const rows=[[-4.78,.19,2.77,.35],[-4.4,.74,2.52,.88],[-3.73,1.14,2.33,1.21],
    [-2.66,1.36,2.27,1.39],[-1.85,1.44,2.27,1.43],[-.83,1.46,2.27,1.43],
    [.41,1.46,2.27,1.43],[1.37,1.46,2.27,1.43],[2.55,1.44,2.27,1.43]];
  const nose=[.96,1.58,2,2.41,2.68,2.69,2.54,2.13,1.61,.76];
  for(const s of [-1,1]){
    let prev=null;
    for(const [z,r,y,h] of rows){
      const row=profile.map(([u,v])=>[s*r*u,y+h*v,z]);
      if(prev)for(let i=0;i<profile.length-1;i++){
        const q=[prev[i],prev[i+1],row[i+1],row[i]];
        if(broken&&s<0&&z<=.41&&z> -1.85&&i>=2&&i<=5)continue;
        if(i>=6)m.quad(...q,i===8?steel:belly);
        else paint(m,q);
      }
      if(!prev)cap(m,row,dark);
      prev=row;
    }
    const half=prev;
    for(let k=0;k<4;k++){
      const a=[.47,.815,1.2,PI/2][k];
      const row=half.map(([x,y,z],i)=>[x*cos(a),y,z+nose[i]*sin(a)]);
      for(let j=0;j<profile.length-1;j++){
        if(j===3||j===5)continue;
        const end=(j===2||j===4)?j+2:j+1;
        const q=[prev[end],row[end],row[j],prev[j]];
        if(j===2||j===4&&k>=2)pane(m,q,j===2?(k===2?glass:'#354852'):'#273941',broken);
        else if(j>=6)m.quad(...q,belly);
        else paint(m,q);
      }
      prev=row;
    }
    // Sliding door runners, six round cabin lights and painted trim.
    if(!broken||s>0){
      const flank=(y,z,h,w,color)=>m.quad([s*1.474,y,z],[s*1.474,y,z+w],
        [s*1.474,y+h,z+w],[s*1.474,y+h,z],color);
      flank(2.84,-1.89,.054,4.14,steel);flank(1.81,-1.84,.045,4.11,green);
      for(const z of [.99,2.27])flank(1.81,z,.99,.032,dark);
      flank(2.1,2.08,.063,.17,rim);
      for(const z of [-2.85,-1.99,-1.1,-.22,.69,1.64]){
        const i=rows.findIndex(a=>a[0]>=z),l=rows[i-1],r=rows[i];
        const d=(r[1]-l[1])/(r[0]-l[0]),x=l[1]+(z-l[0])*d+.012;
        const edge=round('x',s*x,2.36,z,10,.218),a=round('x',s*(x+.021),2.36,z,10,.177);
        for(const p of edge.concat(a))p[0]+=s*d*(p[2]-z);
        join(m,edge,a,broken?rust:dark);cap(m,a,broken?rubber:'#314550');
        if(!broken)m.tri(...a.slice(1,4).map(([x,y,z])=>[x+s*.008,y,z]),'#99abb2');
      }
    }
    if(!broken){
      column(m,'z',s*1.32,1.61,0,9,[
        [-2.87,.13,dark],[-2.64,.282,green],[-1.88,.312,olive],
        [-1.01,.31,khaki],[.35,.31,green],[1.63,.32,olive],
        [2.44,.299,khaki],[2.75,.215,olive],[2.86,.13,green]],true);
      for(const z of [-1.97,-.51,1.17,2.12]){
        join(m,round('z',s*1.32,1.61,z,9,.326),round('z',s*1.32,1.61,z+.066,9,.326),steel);
      }
      m.beam(s*.27,2.44,5.18,s*.74,3.01,4.57,.033,dark);
      m.beam(s*.35,2.69,5.012,s*.817,3.064,4.48,.026,dark);
      m.beam(s*.78,1.27,4.14,s*.95,.94,4.62,.038,dark);
      column(m,'z',s*.633,1.498,0,9,[[4.41,.138,green],[4.756,.139,olive],
        [4.778,.102,steel],[4.789,.087,'#dbd8bb']]);
      m.box(s*1.389,2.26,2.91,.067,.071,.085,s<0?'#ab4533':'#86b179');
    }
    // The pair of raised pods is blended into a low swept roof.
    column(m,'z',s*.55,3.81,0,10,[
      [-2.93,.19,green,.12],[-2.15,.59,olive,.49],[-.45,.665,khaki,.68],
      [1.32,.56,olive,.56],[1.88,.465,green,.42],[2.63,.409,olive,.39],
      [2.77,.35,steel,.331],[2.73,.315,rubber,.301]],true);
    if(!broken){
      column(m,'x',s,3.93,-.95,9,[[0,.589,steel,.33],[s*.21,.516,dark,.31],
        [s*.32,.456,rubber,.305]]);
      for(let j=0;j<5;j++)m.beam(s*1.324,3.75,-1.31+.142*j,s*1.324,4.16,-1.24+.142*j,.03,steel);
      for(const z of G.vehicleMarks(false,.195,.665))m.beam(s*1.17,3.15,z,s*.625,3.75,z,.127*stripeScale,white);
    }
  }
  column(m,'y',0,0,-.36,10,[[4.16,.83,olive],[4.51,.61,olive],[4.65,.45,khaki],[4.7,.32,dark]]);
  if(broken)return;
  column(m,'y',0,0,-.36,9,[[4.63,.176,steel],[4.85,.178,dark],[4.9,.26,rim],
    [5.01,.26,steel],[5.06,.153,dark],[5.25,.167,steel]]);
  for(const s of [-1,1]){
    m.beam(s*.425,4.5,-.35,s*.14,5.11,-.18,.063,dark);
    m.beam(s*.267,4.49,-.76,s*.21,5.07,-.56,.052,steel);
  }
}
function gear(m){
  for(const s of [-1,1]){
    // Main wheels and paired front wheels with recessed centres.
    for(const [x,y,z,r,w] of [[1.88,.445,-1.62,.445,.152],[.136,.293,3.32,.293,.109]]){
      column(m,'x',s*x,y,z,12,[
        [-s*w,.7*r,steel],[-s*w*.57,r,rubber],[s*w*.57,r,rubber],[s*w,.76*r,rubber],
        [s*w,.515*r,dark],[s*w*.95,.414*r,green],[s*w*1.1,.19*r,steel]],true);
    }
    m.beam(s*1.07,2.04,-.23,s*1.755,.461,-1.62,.117,steel);
    m.beam(s*.86,1.197,-2.61,s*1.755,.461,-1.62,.082,dark);
    m.beam(s*1.435,2.44,-1.82,s*1.755,.461,-1.62,.087,rim);
    m.beam(s*1.306,3.05,-1.955,s*1.583,1.62,-1.733,.119,steel);
    m.beam(0,.29,3.32,s*.45,1.07,2.88,.076,dark);
  }
  m.beam(0,.29,3.32,0,1.2,3.32,.113,rim);
}
function boom(m){
  let last;
  for(const [z,y,r] of [[-2.4,3.055,.87],[-3.2,3.08,.78],[-4.28,3.116,.665],[-5.65,3.18,.599],
     [-7.02,3.22,.47],[-8.23,3.27,.39],[-9.67,3.31,.326],[-11.26,3.35,.248]]){
    const ring=round('z',0,y,z,10,r);
    if(last)for(let i=0;i<10;i++){
      const j=(i+1)%10;
      paint(m,[last[i],last[j],ring[j],ring[i]]);
    }
    last=ring;
  }
  cap(m,last,green);
  for(const s of [-1,1]){
    const f=(x,y,z)=>[s*x,y,z];
    const fin=(a,b)=>m.quad(f(a[2],a[1],a[0]),f(b[2],b[1],b[0]),f(b[5],b[4],b[3]),f(a[5],a[4],a[3]),a[6]);
    const sections=[[-10.19,3.12,.174,-11.33,3.16,.19,olive],
      [-11.49,4.85,.114,-12.58,4.94,.121,khaki],[-11.94,5.46,.089,-12.66,5.44,.083,steel]];
    for(let i=0;i<2;i++){
      const a=sections[i],b=sections[i+1];fin(a,b);
      const n=s<0?0:3;
      m.quad(f(a[n+2],a[n+1],a[n]),f(-a[n+2],a[n+1],a[n]),
        f(-b[n+2],b[n+1],b[n]),f(b[n+2],b[n+1],b[n]),olive);
    }
    const p=f(.143,3.44,-8.47),q=f(2.36,3.295,-9.41),
      r=f(2.28,3.31,-10.04),t=f(.16,3.44,-9.64);
    m.quad(p,q,r,t,green);
    m.beam(...p,...q,.096,olive);
    m.beam(...f(.18,3.2,-9.69),...f(0,1.58,-10.21),.056,steel);
    m.beam(...f(.11,3.25,-11.05),...f(0,1.58,-10.21),.043,dark);
  }
  for(const z of G.vehicleMarks(false,.185,-5.455)){
    const r=.606+.05*(z+5.64);
    // Narrow both edges symmetrically along the existing tapered skin.
    const edge=t=>round('z',0,3.18,z+.128*t,10,r+.008*t);
    join(m,edge((1-stripeScale)/2),edge((1+stripeScale)/2),white);
  }
  m.quad([-.089,5.46,-11.94],[.089,5.46,-11.94],[.083,5.44,-12.66],[-.083,5.44,-12.66],steel);
  m.beam(...tail,.15,5.17,-12.24,.19,dark);
  m.beam(0,2.67,-6.59,0,2.69,-5.01,.15,green);
  m.beam(0,3.72,-6.29,0,4.04,-6.435,.043,steel);
  m.beam(0,3.37,-12,0,3.37,-11.1,.055,steel);
}
function rotor(m,small){
  const n=small?3:5;
  column(m,small?'x':'y',0,0,0,8,small?
    [[-.184,.046,rim],[-.08,.178,steel],[.067,.135,dark]]:
    [[-.168,.25,dark],[0,.44,steel],[.126,.31,rim],[.22,.204,dark]],true);
  for(let i=0;i<n;i++){
    const a=2*PI*i/n,c=cos(a),s=sin(a);
    const p=(u,v,h=0)=>small?[h,u*c-v*s,u*s+v*c]:[u*c-v*s,h,u*s+v*c];
    let last;
    const sections=small?[[.12,0,.063],[.37,.015,.109],[1.19,.079,.095],[1.36,.091,.09],[1.53,.1,.087]]:
      [[.35,0,.087],[1.33,.047,.18],[8.93,.18,.214],[9.51,.24,.207],[9.91,.335,.16]];
    for(const [k,[u,v,w]] of sections.entries()){
      const tilt=small?.022:.041,up=small?0:.023*u;
      const row=[p(u,v-w,up+tilt),p(u,v+w,up-tilt)];
      if(last)m.quad(last[0],last[1],row[1],row[0],k===1?steel:k===4?sun:k===3?rim:'#343832');
      last=row;
    }
    if(!small){
      m.beam(...p(.32,0),...p(1.42,.054),.127,dark);
      m.beam(...p(.24,-.25,-.11),...p(.94,.046,.09),.061,rim);
    }
  }
}
function build(body,blades,fan){
  cabin(body,false);gear(body);boom(body);
  // Shallow side silhouettes from the reference, with a dark recessed face.
  for(const s of [-1,1]){
    body.box(s*2,2.14,-.27,1.52,.11,.73,olive);
    body.beam(s*1.35,2.91,-.9,s*2.52,2.16,-.51,.068,green);
    body.beam(s*1.38,2.77,.57,s*2.45,2.16,.03,.067,green);
    column(body,'z',s*2.4,1.75,0,10,[[-1.42,.206,dark],[-1.27,.291,green],
      [.56,.291,'#8a8a78'],[.69,.264,steel],[.698,.227,dark]],true);
  }
  rotor(blades,false);rotor(fan,true);
}
// A damaged blade is a strip of twisted metal. Its front and back edges
// follow different curves so even the folded sections catch the light.
G.buildHeli=build;})(window);
// The mobile units share the local +Z forward axis and the same vertex format
// as the traffic fleet. Close, distant, contact and scorched geometry come
// from the same shapes. Nothing below is generated in the animation loop.
;(function(G){
'use strict';
const {cos,sin,PI}=Math,sides=[-1,1];
const steel='#60635b',rust='#77432e',tire='#292a28',voids='#1f2222',ash='#35322f';
const edge='#898875',glass='#35464a',white='#ffffff';
const ring=(n,point)=>Array.from({length:n},(_,i)=>point(i*PI*2/n));
function join(m,a,b,col){
 for(let i=0;i<a.length;i++){
  const j=(i+1)%a.length;
  m.quad(a[i],a[j],b[j],b[i],col)
 }
}
function cap(m,a,col){
 for(let i=2;i<a.length;i++)m.tri(a[0],a[i-1],a[i],col)
}
function drum(m,x,y,z,r,h,col,n=10){
 const point=v=>ring(n,a=>[x+r*cos(a),v,z+r*sin(a)]);
 const a=point(y-h/2),b=point(y+h/2);
 join(m,a,b,col);cap(m,b,col);cap(m,a,col)
}
// Local frame of a tilted rack. All seams, hinges, trim, stripes and end
// covers use that frame, including after the rack folds into the wreck.
function rack(m,x,y,z,elev,bank=0,yaw=0){
 const c=cos(elev),s=sin(elev),a=cos(bank),b=sin(bank),u=cos(yaw),v=sin(yaw);
 const at=(i,j,k)=>{
  const p=j*c+k*s,l=k*c-j*s,d=i*a-p*b;
  return [x+d*u+l*v,y+i*b+p*a,z+l*u-d*v]
 };
 const panel=(i,j,k,w,h,d,col)=>{
  const corner=(p,q)=>at(i+p*w/2,j+q*h/2,k+(h?0:q*d/2));
  m.quad(corner(-1,-1),corner(1,-1),corner(1,1),corner(-1,1),col)
 };
 function box(i,j,k,w,h,d,col){
  const face=l=>[at(i-w/2,j-h/2,l),at(i+w/2,j-h/2,l),at(i+w/2,j+h/2,l),at(i-w/2,j+h/2,l)];
  m.prism(face(k-d/2),face(k+d/2),col)
 }
 return {at,box,panel}
}
function roadWheel(m,side,track,y,z,r,width,lugs,detail,dead){
 const n=detail?(lugs?14:10):8;
 const outer=track+width/2;
 const circle=(offset,k=1)=>ring(n,a=>[side*(outer+offset),y+k*r*cos(a),z+k*r*sin(a)]);
 if(!dead&&detail)m.wheel(y,z,r,track);
 const inner=circle(-width),outside=circle(-.02),recess=circle(-.008,.55);
 join(m,inner,outside,tire);cap(m,inner,voids);
 join(m,outside,recess,dead?'#272423':lugs?'#373733':'#504f42');
 cap(m,recess,dead?'#594438':'#686c55');
 if(detail){
  const hub=circle(.006,.27);
  join(m,circle(.002,.35),hub,dead?rust:steel);cap(m,hub,dead?ash:'#4b513d');
  for(let j=0;j<n;j++){
   const a=j*PI*2/n,k=cos(a),l=sin(a);
   if(lugs){
    const p=(u,v,t)=>[side*(outer-u),y+r*(k*t+l*v),z+r*(l*t-k*v)];
    m.quad(p(.04,-.07,1.005),p(.04,.04,1.005),p(width,.12,1.005),p(width,.015,1.005),dead?ash:'#504e42');
   }
   if(j%2===0)m.tri(...[a,a+.16,a+.09].map((t,i)=>[side*(outer-.003),y+r*(i===2?.37:.5)*cos(t),z+r*(i===2?.37:.5)*sin(t)]),voids)
  }
 }
 if(!dead&&detail)m.wheel()
}
function tracks(m,s,detail,dead){
 const loop=[[-3.14,.32],[-2.56,.002],[2.43,.002],[3.1,.37],[3.06,.76],[2.88,.89],[-2.91,.89],[-3.14,.67]];
 const path=(x,k)=>loop.map(([z,y])=>[x*s,(y-.46)*k+.46,z*(.95+.05*k)]);
 const outer=path(1.439,1),inner=path(1.439,.81);
 join(m,outer,path(.962,1),voids);join(m,outer,inner,dead?ash:'#544e42');
 join(m,inner,path(.962,.81),tire);
 for(let i=-1;i<=6;i++){
  const end=i===-1||i===6,z=end?(i<0?-2.76:2.73):i*.796-2;
  if(dead&&s>0&&i===1)continue;
  const r=end?.272:.346;
  roadWheel(m,s,1.213,end?.491:.42,z,r,.404,false,detail,dead)
 }
 if(!detail)return;
 for(let i=0;i<32;i++){
  const z=-2.49+.156*i;
  m.quad([s*1.442,.023,z],[s*1.442,.023,z+.062],[s*1.442,.096,z+.07],[s*1.442,.096,z+.008],i%4?steel:rust)
 }
 for(const sign of sides){
  const z=sign<0?-3.15:3.11;
  for(let i=0;i<5;i++){
   const y=.38+i*.067;
   m.quad([s*.967,y,z],[s*1.432,y,z],[s*1.432,y+.043,z],[s*.967,y+.043,z],i%3?steel:ash)
  }
 }
}
function tracked(m,friendly,detail,dead){
 const paint=dead?ash:'#68715a',shadow=dead?voids:'#424d3d',lit=dead?'#584339':'#7c8265';
 const hull=(y,w,rear,nose,k)=>[[-w+k,y,rear],[w-k,y,rear],[w,y,rear+k],
  [w,y,nose-k],[w-k,y,nose],[-w+k,y,nose],[-w,y,nose-k],[-w,y,rear+k]];
 const a=hull(.31,.97,-2.91,2.38,.26),b=hull(.884,1.195,-3.26,3.32,.2);
 const c=hull(1.28,1.31,-3.23,2.29,.19),d=hull(1.46,1.25,-3.17,1.93,.16);
 cap(m,a,shadow);join(m,a,b,shadow);join(m,b,c,paint);join(m,c,d,lit);cap(m,d,paint);
 for(const s of sides){
  tracks(m,s,detail,dead);
  m.box(s*1.215,.954,-.02,.52,.094,6.346,shadow);
  m.box(s*1.385,1.114,-1.62,.19,.24,2.87,paint);
  m.box(s*.927,1.116,2.72,.301,.212,.273,shadow);
  m.box(s*.927,1.116,2.866,.229,.129,.027,dead?voids:'#c3ae83');
  m.box(s*.93,1.17,-3.235,.195,.087,.04,dead?voids:'#923e28');
  if(detail){
   for(let j=0;j<7;j++){
    const z=-2.96+j*.814;
    m.box(s*1.313,1.176,z,.067,.234,.068,shadow);
    m.box(s*1.322,1.282,z,.092,.032,.124,dead?rust:edge);
   }
   m.beam(s*1.312,1.34,-3,s*1.312,1.34,-.27,.043,shadow);
   for(let i=0;i<3;i++)m.box(s*1.19,1.42,-.49-i*1.19,.25,.175,.84,lit);
   for(let z of [1.71,2.04])m.beam(s*1.28,1.31,z,s*1.42,1.09,z,.035,steel);
   m.beam(s*.56,.833,3.232,s*.6,.744,3.255,.074,dead?rust:steel);
  }
 }
 if(!dead){
  const front=rack(m,0,1.105,2.793,-.365);
  for(const x of G.vehicleMarks(friendly,.342)){
   front.panel(x,0,0,.123,0,1.008,white);
   m.flat(x,1.472,1.323,.123,1.067,white);m.flat(x,1.471,-2.478,.123,1.172,white)
  }
 }
 drum(m,-.568,1.538,1.504,.386,.134,shadow);
 drum(m,-.568,1.63,1.504,.316,.065,lit);
 m.box(-.568,1.637,1.807,.431,.135,.133,shadow);
 m.box(-.568,1.654,1.878,.34,.071,.016,dead?voids:glass);
 m.box(.643,1.484,1.362,.82,.057,1.042,shadow);
 if(detail)for(let i=0;i<9;i++)m.box(.643,1.521,.91+i*.113,.784,.029,.052,i%3?paint:lit);
 drum(m,0,1.551,-.738,1.022,.177,shadow);
 drum(m,0,1.743,-.738,.91,.233,paint);
 m.box(0,dead?1.83:2.074,-.751,.846,dead?.29:.694,1.012,shadow);
 if(!dead){
  m.box(0,2.445,-.657,.762,.464,.832,paint);
  m.box(0,2.474,-.221,.564,.186,.051,voids);
  m.box(0,2.728,-.665,.551,.102,.626,lit);
 }
 for(const s of sides){
  const fallen=dead&&s<0;
  const rail=dead?(fallen?rack(m,-.735,1.866,-1.49,-.103,-.264,.178):
    rack(m,.791,2.036,-.629,.222,.102,-.112)):rack(m,s*.868,2.614,-.725,.564);
  const {box,at,panel}=rail;
  if(!dead)m.beam(s*.39,1.831,-1,s*.823,2.585,-.717,.187,steel);
  box(0,-.343,0,.794,.12,2.262,shadow);
  for(const t of sides){
   const x=.208*t;
   box(x,0,0,.392,.542,2.447,paint);
   panel(x,0,1.231,.346,.464,0,shadow);
   panel(x,0,-1.231,.344,.46,0,voids);
   if(!dead)panel(x,.003,1.236,.283,.394,0,lit);
   if(detail){
    box(x,.277,0,.266,.014,2.375,lit);
    box(x,.019,-1.235,.286,.041,.013,dead?rust:steel)
   }
  }
  for(const j of (detail?[-1.137,-.53,.39,1.132]:[-1.139,1.132])){
   box(0,0,j,.85,.572,.063,dead?rust:shadow)
  }
  if(detail){
   box(s*.414,.142,.03,.021,.062,2.34,lit);
   box(s*.414,-.142,.03,.021,.062,2.34,shadow);
   for(const z of [-.815,.812])box(0,.313,z,.213,.057,.118,dead?rust:steel);
  }
  if(dead){
   m.beam(...at(s*.336,.319,-.96),...at(s*.603,.397,.607),.058,rust);
   m.beam(...at(s*.603,.397,.607),...at(s*.289,.549,.94),.045,steel);
   m.tri(at(s*.395,.288,-.746),at(s*.58,.531,-.418),at(s*.017,.29,.184),rust)
  }
 }
}
// Decorative pack: rotate the authored rear-facing mouth to face the cab.
// The centre follows the rear hinge while the visible front end rises.
function truckRack(m,lift){
 const angle=.045+.67*lift;
 return rack(m,0,2.235+1.94*sin(angle),-3.273+1.94*cos(angle),-angle,0,PI)
}
function truckMouth(lift,side){
 const {at}=truckRack(null,lift);
 return {mouth:at(side,0,-2.212),ahead:at(side,0,-3.212)}
}
function truck(m,friendly,detail,dead,lift=0){
 const paint=dead?ash:'#74785b',low=dead?voids:'#51553f',lit=dead?'#5e473b':'#8c8d6e';
 const cab=dead?'#473c36':'#85866b',iron=dead?rust:steel;
 const axle=[-2.978,-1.58,2.638];
 m.box(0,.841,-.13,1.411,.582,7.166,low);
 m.box(0,1.265,-1.167,2.463,.246,5.451,paint);
 for(const s of sides){
  m.box(s*.796,.929,-.142,.126,.408,7.257,voids);
  m.box(s*1.013,.766,-.051,.514,.636,1.157,paint);
  m.box(s*1.007,.815,1.251,.532,.546,1.18,low);
  for(const z of axle){
   roadWheel(m,s,1.046,.549,z,.545,.493,true,detail,dead);
   m.box(s*1.102,1.177,z,.451,.132,1.367,low);
   m.box(s*1.095,.726,z-.649,.457,.727,.049,tire)
  }
  if(detail){
   for(const z of [-.426,.299])m.box(s*1.017,.766,z,.553,.665,.083,iron);
   for(const j of [0,1])m.box(s*1.105,.588+j*.306,1.286,.402,.067,.841,iron);
   for(const z of [-3.554,-2.36,-1.256,-.064])m.box(s*1.233,1.336,z,.063,.193,.103,lit);
  }
  m.box(s*.931,1.038,-3.854,.502,.207,.142,low);
  m.box(s*.931,1.038,-3.93,.351,.127,.018,dead?voids:'#85432e');
 }
 for(const z of axle)m.box(0,.519,z,1.936,.228,.322,tire);
 m.box(0,.92,3.719,2.587,.456,.416,low);
 m.box(0,1.504,2.544,2.432,.592,2.654,cab);
 m.box(0,1.933,2.632,2.448,.284,2.483,paint);
 m.box(0,1.724,3.877,1.283,.852,.084,voids);
 for(let j=0;j<7;j++)m.box(0,1.359+j*.119,3.929,1.262,.043,.016,iron);
 const roof=dead?2.54:3.076;
 for(const s of sides){
  const inner=s*.059,outer=s*1.166;
  m.box(s*.931,1.415,3.886,.437,.212,.064,low);
  m.box(s*.948,1.424,3.922,.304,.104,.019,dead?voids:'#e1d3b1');
  m.box(s*.924,.879,3.918,.434,.132,.029,voids);
  m.box(s*1.173,1.114,3.837,.214,.087,.184,iron);
  const a=[inner,2.094,3.774],b=[outer,2.094,3.774],c=[outer,roof,3.568],d=[inner,roof,3.568];
  const corner=[outer,roof,2.664],base=[outer,2.094,2.664];
  m.beam(...a,...d,.136,paint);m.beam(...b,...c,.152,paint);
  m.beam(...base,...corner,.142,paint);
  if(!dead){
   m.quad(a,b,c,d,glass);m.quad(b,c,corner,base,glass);
   m.quad([s*.12,2.906,3.625],[s*1.118,2.906,3.625],[s*1.117,2.618,3.687],
    [s*.12,2.747,3.659],'#677575');
   m.quad([s*1.171,2.973,3.491],[s*1.171,2.969,2.732],[s*1.171,2.68,2.732],[s*1.171,2.559,3.582],'#687474');
  }
  m.box(s*1.163,(2.094+roof)/2,2.219,.114,roof-2.094,.824,cab);
  m.box(s*1.229,1.849,2.36,.033,.091,.332,voids);
  if(detail){
   if(!dead){
    m.beam(s*.313,2.099,3.785,s*.861,2.589,3.684,.039,voids);
    m.beam(s*.237,2.419,3.723,s*.991,2.619,3.681,.032,voids);
    m.beam(s*1.143,2.969,3.604,s*1.287,2.842,3.367,.042,iron);
    m.box(s*1.282,2.614,3.389,.093,.535,.182,low)
   }
   for(let j=0;j<4;j++)m.box(s*1.222,2.158+j*.092,2.02,.024,.044,.221,low);
   m.beam(s*1.241,1.494,2.559,s*1.24,2.079,2.559,.027,low);
   m.box(s*.883,1.126,3.925,.345,.042,.022,iron)
  }
 }
 m.box(0,(2.082+roof)/2,1.875,2.224,roof-2.082,.139,dead?voids:low);
 if(dead){
  const roofPanel=rack(m,.099,2.469,2.586,-.19,.102,-.017);
  roofPanel.box(0,0,0,2.244,.076,1.76,ash);
  m.beam(-1.164,2.082,2.194,-1.296,2.324,2.712,.071,rust);
  m.beam(-1.296,2.324,2.712,-.41,2.273,3.554,.073,iron);
  m.tri([.212,2.23,3.511],[1.195,2.066,3.471],[1.129,2.419,3.59],iron)
 }else{
  m.box(0,roof,2.719,2.432,.161,1.863,cab);
  m.box(0,3.151,3.696,2.401,.092,.486,lit);
  for(const x of G.vehicleMarks(friendly,.37)){
   m.flat(x,3.166,2.719,.141,1.547,white);
   m.flat(x,3.203,3.683,.141,.482,white)
  }
  if(detail)for(const s of sides)for(let i=0;i<4;i++)m.box(s*(.384+.17*i),3.161,2.715,.045,.053,1.373,paint);
 }
 m.box(0,2.016,1.507,2.08,1.201,.401,low);
 m.box(0,2.616,1.508,2.101,.086,.463,paint);
 if(detail)for(const s of sides)for(let i=0;i<7;i++)m.box(s*1.046,1.749+i*.102,1.507,.057,.044,.341,iron);
 drum(m,0,1.425,-1.193,1.067,.151,low);
 // The openings face the cab; raising about the rear hinge lifts them.
 const pack=dead?rack(m,0,1.81,-1.318,.116,-.148,PI+.041):truckRack(m,lift);
 const {at,box,panel}=pack;
 box(0,-.725,0,2.297,.142,4.633,low);
 box(0,0,.082,2.132,1.368,4.478,paint);
 for(const s of sides){
  box(s*1.053,.662,.043,.132,.137,4.585,lit);
  box(s*1.092,-.544,-.005,.091,.173,4.63,low);
  if(detail){
   m.beam(s*1.126,1.398,-1.458,...at(s*1.097,-.588,-1.957),.105,iron);
   for(let j=0;j<4;j++){
    const z=-1.988+j*1.082;
    box(s*1.09,.018,z,.07,1.233,.106,low);
    box(s*1.1,.534,z+.364,.078,.099,.149,iron)
   }
   for(const [z,k] of [[-1.833,1.21],[.23,.876],[1.137,.51]]){
    const p=(u,v)=>at(s*1.073,u,z+v*k);
    m.quad(p(-.447,0),p(.607,.262),p(.608,.681),p(-.447,.533),dead?rust:'#606650');
    m.tri(p(-.447,.53),p(.605,.68),p(-.441,.807),dead?ash:'#515b43')
   }
  }
 }
 panel(0,0,-2.171,2.067,1.323,0,voids);
 for(const x of [-.8,-.4,0,.4,.8])for(const y of [-.4,0,.4]){
  const face=ring(detail?10:7,a=>at(x+.165*cos(a),y+.165*sin(a),-2.212));
  cap(m,face,dead?voids:'#4f573e');
  join(m,face,ring(face.length,a=>at(x+.19*cos(a),y+.19*sin(a),-2.174)),iron);
 }
 for(const z of [-2.263,-.352,2.267])box(0,.711,z,2.292,.093,.097,low);
 if(!dead){
  for(const x of G.vehicleMarks(friendly,.371))panel(x,.692,-.022,.135,0,4.373,white);
  for(const s of sides){
   box(s*1.046,.774,-2.258,.098,.218,.146,lit);
   box(s*1.046,.882,-2.09,.098,.087,.424,lit)
  }
  box(0,.882,-1.938,2.189,.081,.132,lit)
 }else{
  box(.271,.893,-1.541,1.417,.189,1.224,voids);
  for(const s of sides){
   m.beam(...at(s*.787,.701,-2.177),...at(s*1.079,1.071,-1.417),.102,rust);
   m.tri(at(s*.747,.726,-2.046),at(s*.4,1.118,-1.46),at(s*.991,.699,-.211),iron);
   m.tri(at(s*.831,.67,.308),at(s*.189,.726,.051),at(s*.63,.966,-1.06),ash)
  }
 }
}
function tripod(m){
 const p=[.13,.636,-.094];
 for(const [x,z,u,v] of [[-1.28,-.48,-.426,.039],[.841,-1.029,.648,-.727],[.504,1.129,.445,.471]]){
  const knee=[u,z<0?.342:.176,v];
  m.beam(...p,...knee,.154,ash);
  m.beam(...knee,x,.076,z,.106,steel);
  m.box(x,.044,z,.326,.086,.187,rust,Math.atan2(x,z));
  m.beam(...knee,.08,.314,-.148,.04,rust)
 }
 drum(m,.114,.618,-.073,.278,.218,ash);
 m.beam(.131,.703,-.094,.318,1.159,.057,.132,rust);
 m.beam(.318,1.159,.057,-.121,1.001,.318,.099,steel);
 m.beam(.318,1.159,.057,.572,1.278,-.029,.053,ash);
 const arm=rack(m,-.502,.318,.369,.135,.255,.344);
 arm.box(0,0,0,.536,.295,1.763,ash);
 for(const z of [-.753,-.197,.44])arm.box(0,.06,z,.578,.253,.061,rust);
 for(const s of sides)for(let i=0;i<4;i++){
  const t=i*.722+.45*s,z=s*(.334+i*.134),x=.63*cos(t)-.132;
  m.tri([x-.312,.012,z],[x+.164,.036,z+s*.256],[x+.093,.199+.141*(i%2),z-s*.194],i%2?steel:rust)
 }
 m.beam(.268,1.119,.123,.719,.458,.476,.037,voids);
 m.beam(.719,.458,.476,1.007,.044,.511,.031,voids);
 m.rock(-.514,.133,-.088,.291,.119,.342,ash,7)
}
G.mobileModels={tracked,truck,tripod,truckMouth};
})(window);
