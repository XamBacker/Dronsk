(function(G){
const {mix,sat,css}=SkyCycle,{sin,cos,PI}=Math;
const unpack=(string,scale)=>{let b=Uint8Array.from(atob(string),p=>p.charCodeAt(0)),v=new DataView(b.buffer),a=[];for(let i=0;i<b.length;i+=9)a.push([v.getInt16(i,true)/scale,v.getInt16(i+2,true)/scale,v.getInt16(i+4,true)/scale,b[i+6],b[i+7],b[i+8]]);return a}
// A single small, repeatable dry-earth mask shared by every catalogue view.
// It is created on demand, then sampled in object space. No extra triangles,
// animated texture, network image or per-frame work in the pickup HUD.
let patina;
function surface(){
 if(patina)return patina;
 const M=255,N=128*256;
 const tile=new Uint8Array(N),dust=new Uint8Array(N),fibre=new Int8Array(N);
 let seed=147;
 const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let i=0;i<N;i++)tile[i]=rng()*256;
 const pos=(u,v)=>(u&M)|((v&127)<<8);
 function noise(x,y){
  const u=Math.floor(x),v=Math.floor(y),a=x-u,b=y-v;
  return ((1-a)*(tile[pos(u,v)]*(1-b)+tile[pos(u,v+1)]*b)+
   a*(tile[pos(u+1,v)]*(1-b)+tile[pos(u+1,v+1)]*b))/255
 }
 for(let y=0;y<128;y++)for(let x=0;x<256;x++){
  const i=pos(x,y),g=tile[i]/255;
  const cluster=.40*noise(x/32,y/16)+.29*noise(x/8,y/8)+.20*noise(x/4,y/4)+.11*g;
  dust[i]=Math.max(0,Math.min(190,(cluster-.518)*570+(g-.50)*73));
  fibre[i]=(g-.5)*17+(noise(x/16,y)-.5)*12
 }
 // Irregular splash clusters, with a darker edge around dried spots.
 for(let j=0;j<58;j++){
  const x=rng()*256,y=rng()*128;
  for(let n=0;n<22;n++){
   const u=x+(rng()-rng())*14,v=y+(rng()-rng())*10,r=.4+rng()**4*2;
   for(let iy=Math.floor(v-r);iy<=v+r;iy++)for(let ix=Math.floor(u-r);ix<=u+r;ix++){
    const i=pos(ix,iy),t=((u-ix)**2+(v-iy)**2)/(r*r);
    if(t<.78+tile[i]/520)dust[i]=Math.max(dust[i],t>.8?118:160+tile[i]*.32);
   }
  }
 }
 for(let j=0;j<92;j++){
  const u=rng()*256,v=rng()*128,n=2+rng()*15,slope=(rng()-.5)*.54;
  for(let x=0;x<n;x++)if(rng()>.24)fibre[pos(u+x,v+x*slope)]+=8+rng()*20;
 }
 return patina={dust,fibre}
}
function material(k,v){
 const seed=k==='ak'?13:k==='saiga'?96:167;
 // Project through the whole mesh rather than repeating the texture per
 // triangle. The same coordinates are used for each inspection angle.
 const uv=new Float32Array(v.length*2);
 for(let j=0;j<v.length;j++){
  const [x,y,z]=v[j];
  uv[2*j]=4096+seed+(z+.63*x+.26*y)*223;
  uv[2*j+1]=4096+seed+(y-1.11*x+.15*z)*229
 }
 return {uv,wood:k==='shotgun'}
}
function create(data,canvas){
 const sky=canvas(488,216),g={};for(let k in data)g[k]=unpack(data[k],k==='cruise'?2000:3600)
 for(let key of ['AA','EW','Radar-A','Radar-B'])if(g.truck&&g[key+'-cargo'])g[key+'-truck']=g.truck.concat(g[key+'-cargo'].map(([x,y,z,...q])=>[x,y+1.46,z-1.98,...q]));
 function prepare(v){
 let lo=[1e4,1e4,1e4],hi=[-1e4,-1e4,-1e4];for(let p of v)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],p[k]);hi[k]=Math.max(hi[k],p[k])}
 const center=mix(lo,hi,.5),span=Math.max(...hi.map((x,i)=>x-lo[i]));return {v,center,span}}
 const models={};for(let k in g){models[k]=prepare(g[k]);
 if(k==='ak'||k==='pkp'||k==='shotgun'||k==='saiga')models[k].skin=material(k,g[k]);
 if(['aircraft','delta','cruise'].includes(k)){
 let pieces=Array.from({length:10},()=>[]),q=g[k];for(let j=0;j<q.length;j+=3){let [x,y,z]=q[j],id=Math.abs(x)>.12*models[k].span?(x<0?0:1)+(z<0?2:0):Math.max(4,Math.min(9,Math.floor((z/models[k].span+.5)*6)+4));pieces[id].push(q[j],q[j+1],q[j+2])}models[k].parts=pieces.filter(p=>p.length).map(prepare)}}
 function project(point,center,yaw,pitch,roll){
 let [x,y,z]=point.map((v,i)=>v-center[i]),X=x*cos(yaw)+z*sin(yaw),Z=z*cos(yaw)-x*sin(yaw),Y=y*cos(pitch)-Z*sin(pitch);
 return [X*cos(roll)-Y*sin(roll),-X*sin(roll)-Y*cos(roll),Z*cos(pitch)+y*sin(pitch)]}
 const layer=canvas(1,1);
 function draw(ctx,obj,x,y,size,yaw,pitch,roll=0,light=[255,252,238],scale=1){
 if(typeof obj==='string')obj=models[obj];
 const painted=obj===models.item1,skin=obj.skin,finish=skin&&surface();
 // The first-person bake only needs the lower right quarter of the
 // projection. Crop before depth allocation; do not lower its resolution.
 const extent=size*1.68,full=Math.max(8,Math.min(1280,Math.ceil(extent)));
 const crop=skin&&x===0&&y===0&&full===extent&&full%2===0&&
  ctx.canvas?.width===full/2&&ctx.canvas?.height===full/2;
 const w=crop?full/2:full,k=full/1.68/obj.span*scale,n=w*w;
 const centre=crop?0:full/2;
 if(layer.width!==w||layer.height!==w)layer.width=layer.height=w;
 const c=layer.getContext('2d'),im=c.createImageData(w,w),p=im.data,dep=new Float32Array(n).fill(-1e7),v=obj.v;
 const a=cos(yaw),b=sin(yaw),h=cos(pitch),i=sin(pitch),r=cos(roll),s=sin(roll),[cx,cy,cz]=obj.center;
 function point(q){let X=q[0]-cx,Y=q[1]-cy,Z=q[2]-cz,u=X*a+Z*b,j=Z*a-X*b,f=Y*h-j*i;return [(u*r-f*s)*k+centre,(-u*s-f*r)*k+centre,(j*h+Y*i)*k]}
 for(let t=0;t<v.length;t+=3){
 // A red-channel sequence (1,2,3) marks the final, translucent pane of AK.cjs.
 const glass=v[t][3]===1&&v[t+1][3]===2&&v[t+2][3]===3;
 let A=point(v[t]),B=point(v[t+1]),C=point(v[t+2]),dx=B[0]-A[0],dy=B[1]-A[1],du=C[0]-A[0],dv=C[1]-A[1],dz=B[2]-A[2],dw=C[2]-A[2],det=dx*dv-dy*du;
 if(Math.abs(det)<.00001)continue;
 let x0=Math.max(0,Math.ceil(Math.min(A[0],B[0],C[0]))),x1=Math.min(w-1,Math.floor(Math.max(A[0],B[0],C[0]))),y0=Math.max(0,Math.ceil(Math.min(A[1],B[1],C[1]))),y1=Math.min(w-1,Math.floor(Math.max(A[1],B[1],C[1])));
 let nx=dy*dw-dz*dv,ny=dz*du-dx*dw,sh=.76+.54*Math.max(0,(-.35*nx-.69*ny+.55*det)*Math.sign(det)/Math.hypot(nx,ny,det)),R=v[t][3]*sh*light[0]/235,G=v[t][4]*sh*light[1]/235,H=v[t][5]*sh*light[2]/235;
 let s0,t0,s1,t1,s2,t2,wood,weight;
 if(skin&&!glass){
  const u=skin.uv,j=t*2;
  s0=u[j];t0=u[j+1];
  s1=u[j+2]-s0;t1=u[j+3]-t0;
  s2=u[j+4]-s0;t2=u[j+5]-t0;
  wood=skin.wood&&v[t][3]>v[t][4]+11;
  weight=wood?.36:.46;
  if(v[t][1]>.19)weight*=.6
 }
 for(let j=y0;j<=y1;j++)for(let u=x0;u<=x1;u++){
 let U=((u-A[0])*dv-(j-A[1])*du)/det,V=((j-A[1])*dx-(u-A[0])*dy)/det;if(U<-.00001||V<-.00001||U+V>1.00001)continue;
 let l=j*w+u,D=A[2]+U*dz+V*dw;if(dep[l]>D||(glass&&dep[l]>=D-.0001))continue;dep[l]=D;l*=4;
 if(glass){
  // The pane comes last. Its gradient overlays solid artwork or the scene.
  const tone=k=>v[t][k]*(1-U-V)+v[t+1][k]*U+v[t+2][k]*V;
  const green=tone(4),alpha=.17+.10*Math.min(1,Math.abs(green-119)/49),
    dst=(1-alpha)*p[l+3]/255,out=alpha+dst;
  p[l]=(R*alpha+p[l]*dst)/out;p[l+1]=(green*alpha+p[l+1]*dst)/out;
  p[l+2]=(tone(5)*alpha+p[l+2]*dst)/out;p[l+3]=255*out;
  continue
 }
 if(skin){
  // Use the reference mesh even for the perspective-baked HUD. This keeps
  // dust marks anchored to the same panels in profile and first person.
  const q=((s0+U*s1+V*s2)&255)|(((t0+U*t1+V*t2)&127)<<8);
  const mud=finish.dust[q]*weight/255;
  const scratch=finish.fibre[q]*(wood?.42:.68);
  const relief=sh*.58+.40;
  p[l]=R*(1-mud)+mud*114*relief+scratch;
  p[l+1]=G*(1-mud)+mud*99*relief+scratch*.92;
  p[l+2]=H*(1-mud)+mud*76*relief+scratch*.74
 }else if(painted){
  // Surface shading stays tied to model coordinates while rotating the catalogue.
  const A=v[t],B=v[t+1],C=v[t+2],x=A[0]*(1-U-V)+B[0]*U+C[0]*V,y=A[1]*(1-U-V)+B[1]*U+C[1]*V,z=A[2]*(1-U-V)+B[2]*U+C[2]*V;
  let grain=Math.sin(Math.floor(x*322)*4.651+Math.floor(y*363)*26.384+Math.floor(z*379)*17.17)*145.102;
  grain-=Math.floor(grain);
  let mx=a*x, my=h*y+i*b*x,mz=i*y-h*b*x;
  const normal=Math.max(.001,Math.hypot(mx,my,mz));
  const shine=Math.pow(Math.max(0,(my*.45+mz*.89)/normal),30);
  const gleam=shine*76+Math.max(0,grain-.984)*5800+grain*14-7;
  const paint=A[3]>A[4]*1.18,tonal=.5+.51*Math.max(0,(my*.84+mz*.56)/normal)+.23*(mz/normal);
  const mix=paint?.81:1;
  p[l]=R*mix*tonal+gleam;p[l+1]=G*tonal+gleam*.83;p[l+2]=H*tonal+gleam*.63
 }else{p[l]=R;p[l+1]=G;p[l+2]=H}
 p[l+3]=255}
 }
 c.putImageData(im,0,0);
 if(crop)ctx.drawImage(layer,0,0);
 else ctx.drawImage(layer,x-size*.84,y-size*.84,extent,extent)
 }
 function landscape(c,W,H,h,time){
 let floor=H*.81,light=SkyCycle.sky(c,sky,W,floor,h,time),fog=SkyCycle.lighting(h)[1];
 c.fillStyle=css(light.map(v=>v*.2));c.fillRect(0,floor,W,H);
 for(let j=0;j<3;j++){let col=mix(light.map(v=>v*.125),fog,[.58,.33,.13][j]);c.fillStyle=css(col);let z=floor+j*H*.038;
 for(let i=0;i<122;i++){let x=i*W/120,l=(1+sin(i*4.11+j))*H*.021+H*.008;c.fillRect(x,z-l,W/112,l+H*.11);
 if(i%13===4)c.fillRect(x,z-l*1.7,W*.002,l*1.8);
 if(j===1&&i%23===9){c.beginPath();c.moveTo(x,z);c.lineTo(x+.03*W,z);c.quadraticCurveTo(x+.021*W,z-H*.04,x+.026*W,z-.1*H);c.lineTo(x+.004*W,z-.1*H);c.quadraticCurveTo(x+.009*W,z-.04*H,x,z);c.fill()}}}
 c.fillStyle=css(light.map(v=>v*.1));c.fillRect(0,H*.925,W,H*.075);return light}
 function puff(c,x,y,r,col,a){
 if(r<.1||a<=0)return;let grad=c.createRadialGradient(x,y,0,x,y,r);grad.addColorStop(0,css(col,a));grad.addColorStop(.52,css(col,a*.73));grad.addColorStop(1,css(col,0));c.fillStyle=grad;c.fillRect(x-r,y-r,2*r,2*r)}
 function flash(c,x,y,u,r){
 if(u<0||u>3.2)return;
 for(let j=0;j<36;j++){let a=j*7.83,d=r*(.16+.75*Math.abs(sin(j*11)))*(1-Math.exp(-4*u)),q=x+cos(a)*d+u*r*.19,z=y+sin(a)*d*.67-u*r*.41;
 puff(c,q,z,r*(.21+.28*u+.17*sin(j)),[48+j%7*5,44+j%6*4,45+j%6*5],.49*sat(1-u/3.2));
 puff(c,q,z,r*.34,[255,93+90*(j%3)/2,37],.9*sat(1-u*.97))}
 puff(c,x,y,r*1.7,[255,222,141],sat(1-u*2.9));puff(c,x,y,r*.54,[255,254,232],sat(1-u*2.3))}
 function show(c,W,H,t,type,h,clock){
 let light=landscape(c,W,H,h,clock),size=Math.min(W*.225,H*.4),q=t-3.85,obj=models[type],X=W*.43,Y=H*.327;
 let at=u=>[W*(.135+.295*u),H*(.801-.474*u-.064*sin(PI*u))];
 for(let j=0;j<160;j++){let u=j/159,age=t-(1.4+u*2.45);if(age<0||age>4.5)continue;let [x,y]=at(u);
 puff(c,x+age*(9+sin(j*.32)*2.1),y-(4+cos(j*.24)*3.3)*age,H*(.006+.012*age)*(1.2+.22*sin(j*77)),[215,210,198],.74*sat(1-age/4.5))}
 if(t>=1.4&&q<0){let u=(t-1.4)/2.45,[x,y]=at(u),angle=Math.atan2(H*(.474+.064*PI*cos(u*PI)),W*.295);draw(c,'interceptor',x,y,size*.46,1.56,0,angle,light);puff(c,x-cos(angle)*size*.215,y+sin(angle)*size*.215,H*.029,[255,185,76],1)}
 if(q<0)draw(c,obj,X+q*W*.094,Y+q*H*.017,size,1.12,-.39,.02,light);
 else{
 let first=3,big=0,mainX=0;
 obj.parts.forEach((v,j)=>{let d=v.center.map((e,i)=>(e-obj.center[i])*size/obj.span),[dx,dy]=project(d,[0,0,0],1.12,-.39,0);
 let speed=(.102+.031*sin(5*j))*W,acc=H*(.084+.009*sin(2*j)),vy=H*(.017+.076*cos(4.5*j)),impact=(-vy+Math.sqrt(vy*vy+4*acc*(H*.926-Y-dy)))/(2*acc);
 let u=Math.min(q,impact),x=X+dx+u*speed,y=Y+dy+u*(vy+acc*u);
 if(v.span>big){big=v.span;first=impact;mainX=X+dx+impact*speed}if(q<=impact)draw(c,v,x,y,size*v.span/obj.span,1.12+u*sin(j+1)*3,-.39+u*1.9,u*(1.9+cos(j)*2),light);
 if(j%3===0)flash(c,x,y,q-impact,H*.055);
 });
 flash(c,X,Y,q,H*.133);flash(c,mainX,H*.906,q-first,H*.169)}
 }
 return {models,show,draw,landscape}
}
G.VitokStage={create};
})(globalThis);
