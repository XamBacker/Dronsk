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
