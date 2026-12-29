/** Stylized external-only silhouette for Vitok's rotatable catalogue.
 * Artwork in arbitrary art space. No internal parts or operational geometry.
 */
'use strict';
function makeAK(variant){
 const out=[],pkp=variant==='pkp';
 const black='13181b',iron='30353c',shadow='22272b',matte='272c30',alloy='474f59',
       bead='5b636d',silver='878b91',rust='c7643b',tan='262b32',sand='40454c',
       earth='1b2027',umber='15181d',rib='373c3e',groove='191e21';
 const point=([x,y,s])=>[s*.00335,y*.00335,(x-500)*.00335];
 function tri(a,b,c,k){let val=parseInt(k,16);if(!Number.isFinite(val))throw Error(k);
  // Satin charcoal finish. Compress the old painted highlights and take
  // saturation out of worn edges, inscriptions and coloured inlays.
  const R=val>>16,G=(val>>>8)&255,B=val&255,tone=.26*R+.57*G+.17*B;
  const limit=pkp&&(R>G*1.21||G-B>22)?188:91;
  const scale=Math.min(.91,limit/Math.max(R,G,B)),sat=limit>91?.87:G-R>20?.42:R-G>24?.27:.62;
  const rgb=[R,G,B].map(v=>Math.round(1.7+(tone+(v-tone)*sat)*scale));
  for(let p of [a,b,c])out.push([...point(p),...rgb]);}
 function quad(a,b,c,d,k){tri(a,b,c,k);tri(a,c,d,k)}
 function join(A,B,k) {for(let j=0;j<A.length;j++){let i=(j+1)%A.length;quad(A[j],A[i],B[i],B[j],Array.isArray(k)?k[j%k.length]:k)}}
 function cap(a,k){for(let i=2;i<a.length;i++)tri(a[0],a[i-1],a[i],k)}
 function face(p,s,k){cap(p.map(([x,y])=>[x,y,s]),k)}
 function extrude(p,depth,k,edge=k,s=0){
  let a=p.map(([x,y])=>[x,y,s-depth/2]),b=p.map(([x,y])=>[x,y,s+depth/2]);
  cap(a,k);cap(b,k);join(a,b,edge)
 }
 function box(x0,y0,x1,y1,d,k,s=0,e=k){extrude([[x0,y0],[x1,y0],[x1,y1],[x0,y1]],d,k,e,s)}
 function bar(x,y,X,Y,w,d,k,s=0,e=k){const n=.5*w/Math.hypot(X-x,Y-y),u=n*(y-Y),v=n*(X-x);
  extrude([[x+u,y+v],[X+u,Y+v],[X-u,Y-v],[x-u,y-v]],d,k,e,s)}
 function loft(rows,polyFn,k,capCol){let prev;for(let i=0;i<rows.length;i++){
  const p=polyFn(...rows[i]),col=Array.isArray(k)?k[Math.max(i-1,0)%k.length]:k;
  if(!i||i===rows.length-1)cap(p,capCol||col);if(i)join(prev,p,col);prev=p;
 }}
 function round(rows,k,n=10,plug=null){loft(rows,(x,y,r,d=r)=>Array.from({length:n},(_,i)=>[x,y+r*Math.cos((i+.5)*Math.PI*2/n),d*Math.sin((i+.5)*Math.PI*2/n)]),k,plug)}
 function chamfer(rows,k){loft(rows,(x,y,Y,s,r)=>[[x,y,s-r],[x,y+r,s],[x,Y-r,s],[x,Y,s-r],[x,Y,r-s],[x,Y-r,-s],[x,y+r,-s],[x,y,r-s]],k)}
 function stud(x,y,s,r,k,d=1.5,n=8){
  const ring=(u,z)=>Array.from({length:n},(_,i)=>[x+z*Math.cos((i+.5)*Math.PI*2/n),y+z*Math.sin((i+.5)*Math.PI*2/n),u]);
  let a=ring(s,r),b=ring(s+Math.sign(s)*d,.85*r);join(a,b,k);cap(b,k)
 }
 function bolt(x,y,z,r=3.8){
  for(const [rad,l,c] of [[r,.32,alloy],[r*.57,.48,shadow]]){
   const ring=Array.from({length:6},(_,i)=>[x+rad*Math.cos(i*Math.PI/3),y+rad*Math.sin(i*Math.PI/3),z+l*Math.sign(z)]);
   cap(ring,c)
  }
 }
 function slot(x,y,w,h,z,k){
   let r=h*.35;
   face([[x+r,y],[x+w-r,y],[x+w,y+r],[x+w,y+h-r],[x+w-r,y+h],[x+r,y+h],[x,y+h-r],[x,y+r]],z,k)
 }
 let M;
 if(pkp)require('./PKP.cjs')({box,bar,chamfer,round,extrude,stud,slot,bolt,join,cap});
 else{
 // Slim black buffer with broad polymer cheek riser and angular pad.
 round([[38,17,19,17],[270,17,19,17],[271,17,17,15]],iron);
 chamfer([[127,-8,12,10,3],[247,-8,14,10,3],[249,-5,18,12,3]],shadow);
 for(let i=0;i<5;i++)round([[225+i*7,17,20],[227+i*7,17,20]],alloy,10);
 box(262,-21,290,38,42,shadow);
 box(258,-12,267,42,46,iron);
 chamfer([[1,-90,26,19,5],[8,-95,30,22,6],[24,-95,31,23,6],[27,-92,28,21,6]],[shadow,matte,alloy]);
 for(let j=0;j<10;j++)bar(0,-82+11*j,6,-85+11*j,4,36,iron);
 chamfer([[22,-91,30,21,4],[33,-87,36,22,6],[49,-80,36,20,7],[66,-39,36,18,6],[80,-18,36,20,5]],[earth,tan,tan,earth]);
 chamfer([[37,-17,32,20,6],[52,-17,40,22,7],[169,-17,40,23,7],[189,-12,37,21,6],[196,-6,34,19,6]],[earth,tan,tan,earth]);
 chamfer([[53,20,39,22,4],[67,15,45,24,7],[157,15,45,24,7],[172,18,39,22,6]],[umber,earth,umber]);
 bar(39,-78,154,-11,19,31,tan,0,earth);
 bar(87,-53,138,-54,16,30,earth);
 extrude([[112,-56],[140,-62],[178,-23],[158,-14]],28,earth,umber);
 extrude([[137,-14],[154,-44],[170,-44],[189,-13]],32,tan,earth);
 for(let i of [-1,1]){
  slot(68,-1,88,10,23.5*i,earth);slot(72,2,80,5,23.8*i,umber);
  bar(54,-68,134,-22,4,1,sand,15.9*i);
  bar(43,-48,42,-7,8,2,umber,21*i);
  slot(76,20,72,3,24.5*i,tan);
  bolt(48,-61,20*i,7);bolt(165,-24,17*i);
  bolt(276,-2,21*i,6.6);
 }
 // Faceted dark receiver, contrasting controls and individual rivet heads.
 chamfer([[283,-24,27,20,3],[299,-25,34,20,3],[518,-25,34,20,3],[542,-23,34,19,3]],iron);
 round([[283,35,15,15],[297,35,22,21],[340,35,22,21],[482,35,22,21],[505,35,19,20]],[shadow,alloy,iron,shadow],14);
 box(282,26,512,32,44,shadow);
 box(294,27,485,28,45,bead);
 box(299,53,475,58,24,matte);
 for(let j=0;j<16;j++)if(j<6||j>12)box(302+11*j,57,309+11*j,62,24,iron,0,alloy);
 for(let i of [-1,1]){
  slot(444,-11,54,15,21.5*i,shadow);slot(449,-8,44,9,21.8*i,alloy);
  bar(299,-20,401,-20,2,1,alloy,21*i);
  for(let [x,y] of [[296,-9],[315,10],[337,-12],[392,-12],[412,9],[432,-12],[516,-11],[531,12],[509,14]])bolt(x,y,21*i,4.2)
 }
 box(363,12,508,26,3,black,-21);
 box(413,16,472,25,3,bead,-23);
 // Catalogue right side is -X: looking down the barrel reverses lateral X.
 // Sculpt the return lip so a small silhouette remains visible beyond the lid.
 box(386,19,404,28,21,iron,-31,alloy);
 box(386,21,402,26,14,alloy,-47,iron);
 extrude([[380,19],[383,17],[399,19],[402,27],[395,31],[382,29]],10,matte,alloy,-55);
 bar(382,28,396,29,1.8,9,bead,-55);
 slot(384,21,13,5,-60.25,black);
 extrude([[317,13],[332,21],[479,9],[493,-2],[465,-5],[334,7]],6,alloy,iron,-25);
 bolt(326,13,-29,9);stud(339,1,-22,2.4,rust);
 bar(467,2,486,3,9,11,matte,-32);
 extrude([[313,-4],[321,11],[383,12],[407,0],[397,-7],[328,-7]],7,shadow,matte,24);
 bar(323,5,385,5,6,6,bead,29);
 for(let x of [324,380,396])bolt(x,1,31,3);
 chamfer([[489,23,57,18,4],[502,21,62,21,6],[548,21,58,19,6],[562,25,52,16,6]],[shadow,iron,matte]);
 box(497,57,551,65,21,alloy);box(493,61,504,69,26,shadow);
 for(let i of [-1,1])bolt(515,44,21*i,6);
 // Sculpted grip and frame.
 extrude([[304,-20],[362,-20],[355,-44],[327,-130],[272,-119],[278,-90],[297,-46]],39,earth,umber);
 extrude([[272,-111],[331,-125],[326,-140],[265,-125]],40,matte,iron);
 for(let i of [-1,1]){
  face([[306,-32],[351,-37],[324,-124],[279,-113]],20*i,tan);
  face([[309,-45],[342,-49],[318,-114],[287,-108]],20.4*i,earth);
  for(let j=0;j<7;j++)bar(308-j*2.9,-51-j*8.6,338-j*2.9,-55-j*8.6,2.6,1.4,umber,20.8*i);
  bolt(326,-35,20*i);
 }
 const arc=[[348,-22],[349,-50],[357,-63],[408,-62],[423,-50],[424,-22]];
 for(let j=1;j<arc.length;j++)bar(...arc[j-1],...arc[j],5.4,16,matte,0,alloy);
 bar(382,-23,376,-38,7,10,bead);bar(376,-38,382,-49,5,12,alloy);
 bar(419,-23,428,-54,10,27,matte);box(421,-56,434,-51,28,iron);
 // Distinct curved graphite polymer magazine, cast ribs and inset panels.
 M=[[438,-18,527,-18],[438,-44,527,-40],[441,-73,531,-63],[447,-100,537,-82],
          [457,-128,546,-103],[471,-154,557,-122],[489,-180,570,-140],[509,-204,586,-156],
          [532,-227,603,-172],[545,-238,615,-181]];
 function ring([x,y,X,Y],s){const at=(r,t)=>[x+r*(X-x),y+r*(Y-y),t];
  return [at(0,s-6),at(.06,s),at(.94,s),at(1,s-6),at(1,-s+6),at(.94,-s),at(.06,-s),at(0,-s+6)]}
 for(let j=1;j<M.length;j++)join(ring(M[j-1],20),ring(M[j],20),[iron,matte,rib,black,rib,matte,iron,black]);
 box(435,-39,531,-23,44,shadow);
 join(ring([529,-228,604,-169],23),ring([545,-244,620,-182],23),[alloy,iron,alloy,shadow,alloy,iron,alloy,shadow]);
 cap(ring([545,-244,620,-182],23),shadow);
 for(let i of [-1,1]){
   function strip(f,l,j0,j1,k,d){
    const xy=j=>{let [x,y,X,Y]=M[j];return [x+f*(X-x),y+f*(Y-y)]};
    const pos=(n,b)=>{let [x,y,X,Y]=M[n],h=b*l/(2*Math.hypot(X-x,Y-y)),[u,v]=xy(n);return [u+h*(X-x),v+h*(Y-y),i*(20+.5*d)]};
    for(let j=j0;j<j1;j++)quad(pos(j,-1),pos(j,1),pos(j+1,1),pos(j+1,-1),k);
   }
   for(let f of [.15,.38,.62,.85])strip(f,13,2,8,groove,1.2);
   for(let f of [.07,.265,.5,.74,.925])strip(f,4.7,1,8,rib,4.2);
   for(let j of [2,5,7,8])bar(...M[j],5,4.3,rib,20.3*i,alloy);
   for(let j=0;j<3;j++)stud(476+j*9,-53+j*.78,21*i,2,black);
 }
 // Vented fore-end with dark rails and inset panels.
 round([[531,12,14],[742,12,14],[795,12,11],[933,12,11]],alloy);
 round([[547,37,14],[675,37,14],[736,37,12],[758,37,12]],iron);
 chamfer([[538,-20,28,21,5],[554,-27,31,25,7],[737,-27,31,25,7],[752,-20,27,22,5]],[shadow,earth,shadow]);
 chamfer([[556,18,48,18,4],[564,18,54,22,7],[717,18,54,22,7],[731,21,48,19,5]],[matte,iron,shadow]);
 box(557,51,733,57,20,matte);
 for(let j=0;j<16;j++)box(558+j*11,55,565+j*11,61,24,iron,0,alloy);
 box(581,-33,713,-25,22,matte);
 for(let j=0;j<12;j++)if(j<3||j>7)box(582+j*11,-38,588+j*11,-32,23,iron);
 for(let i of [-1,1]){
  for(let j=0;j<7;j++){
    const x=568+j*22;
    slot(x,27,14,12,22.4*i,black);bar(x+2,27,x+13,27,1.7,1,bead,22.75*i)
  }
  bar(558,16,736,16,4,3.8,tan,25*i);
  for(let j=0;j<5;j++){
   let x=567+j*32;
   slot(x,-1,26,10,25.3*i,black);slot(x+1,-2,24,2.3,25.6*i,tan);
   slot(x,-17,26,10,25.3*i,umber);slot(x+2,-15,22,6,25.7*i,shadow)
  }
  bolt(558,-7,25*i);bolt(734,-7,25*i);
 }
 // Stub grip.
 box(609,-48,674,-32,37,shadow);
 extrude([[610,-43],[668,-42],[651,-61],[646,-106],[610,-106],[616,-53]],33,matte,shadow);
 box(607,-111,648,-104,36,iron);
 for(let i of [-1,1]){
  for(let j=0;j<5;j++)bar(616-j,-63-j*9,650-j,-63-j*9,3,2,rib,16.9*i);
  bolt(624,-41,18*i);
 }
 // Separated front silhouette and faceted tip.
 round([[731,12,18],[760,12,18],[776,12,15],[779,12,11]],[iron,shadow,alloy]);
 extrude([[731,13],[730,49],[739,51],[769,23],[765,12]],25,iron,alloy);
 for(let i of [-1,1])bolt(749,21,14*i);
 bar(757,-4,893,-4,5,6,iron);
 round([[855,12,13],[862,12,18],[892,12,18],[897,12,13]],[shadow,iron,shadow]);
 extrude([[860,13],[865,42],[873,63],[891,63],[889,15]],25,iron,alloy);
 for(let i of [-1,1]){
  extrude([[870,59],[872,76],[890,78],[893,59]],5,shadow,iron,10*i);
  slot(875,29,9,20,13*i,shadow);bolt(879,11,18*i)
 }
 box(876,60,882,71,5,bead);
 round([[918,12,13],[923,12,20],[936,12,20],[939,12,18],[989,12,18],[993,12,20],[999,12,20],[1001,12,17]],[iron,shadow,alloy,iron,shadow,iron,alloy],14);
 round([[1001.1,12,13],[1002,12,13]],black,12);
 for(let i of [-1,1])for(let j=0;j<3;j++)slot(944+j*15,6,9,13,18*i,black);
 }
 // Compact reflex sight, a low matte-black shoe and bevelled upper housing.
 chamfer([[363,59,68,22,2],[365,58,69,24,2],[444,58,69,24,2],[447,59,68,22,2]],['58616a',shadow,black]);
 box(366,68,444,70,42,black);
 chamfer([[368,70,79,21,2],[371,69,83,24,2],[411,69,83,24,2],[424,69,83,24,2],[443,69,82,24,2],[445,69,80,22,2]],['444e57','242b31','36434a','23333a',alloy]);
 chamfer([[366,77,85,21,2],[368,77,87,23,2],[385,77,87,23,2],[395,77,82,23,2]],[bead,iron,'242a30']);
 for(const side of [-1,1]){
  const z=24*side;
  slot(369,60,55,6,z+.2*side,black);
  stud(394,74,z,8.5,black,1.3,12);
  stud(394,74,25.3*side,7,alloy,2,12);
  stud(394,74,27.3*side,5.7,'737c83',1,12);
  bar(390,71,398,77,1.8,.7,black,28.5*side);
  for(const x of [373,436])bolt(x,63,z,3.8);
  for(const x of [375,385]){
   stud(x,76,z,3,alloy,1);
   stud(x,76,z+side,2.1,black,.6);
  }
  bar(411,78,435,78,1.2,.7,'60696d',24.3*side);
 }
 function plate(x,X,y,s,S,c){quad([x,y,s],[X,y,s],[X,y,S],[x,y,S],c)}
 plate(368,384,87.16,-21,21,'464f57');
 tri([374,87.32,-3],[374,87.32,3],[381,87.32,0],'cdd6d8');
 plate(395,427,83.17,-22,22,'41525c');
 plate(405,426,83.24,-20,20,'3d747e');
 for(let i=0;i<5;i++){
  const paint=['3d7782','398890','369da3','37a6ac','3db6b8'][i];
  plate(411+i*3,414+i*3,83.3+i*.035,-19+i*.9,19-i*.9,paint);
 }
 plate(397,405,83.52,-10,10,'151b21');
 plate(403,404,83.61,-8,8,'83bec1');
 for(const z of [-15,15]){
  for(const [r,y,c] of [[4.8,83.46,bead],[4,83.59,black],[2,83.75,alloy]]){
   cap(Array.from({length:10},(_,i)=>[403+r*Math.cos(i*.6283),y,z+r*Math.sin(i*.6283)]),c);
  }
 }
 // The rolled rim is continuous across the rounded crown. No aiming mark.
 function rim(t,depth){
  const at=(s,y)=>[424+(y-83)*.22+depth,y,s],r=11-t;
  const half=[at(24.4-t,80),at(27-t,96),at(27-t,114)];
  for(let n=1;n<=6;n++)half.push(at(16+r*Math.cos(n*Math.PI/12),114+r*Math.sin(n*Math.PI/12)));
  half.push(at(0,125-t));
  return half.concat(half.slice(0,-1).reverse().map(([x,y,z])=>[x,y,-z]));
 }
 function ribbon(a,b,col){
  for(let i=1;i<a.length;i++)quad(a[i-1],a[i],b[i],b[i-1],typeof col==='string'?col:col[i-1]);
 }
 const shell=[rim(0,1.3),rim(.85,0),rim(2.9,0),rim(3.75,1),rim(3.75,8),rim(2.9,9),rim(.85,9),rim(0,8)];
 const bands=['56616a','1c2226','2c3439','101b23','3e484f',shadow,'576166',iron];
 shell.forEach((v,i)=>ribbon(v,shell[(i+1)%shell.length],bands[i]));
 ribbon(rim(3.73,3.5),rim(4.85,4.1),'236679');
 ribbon(rim(4.85,4.1),rim(5.5,4.7),['6ae0de','88e4e6','62bcc7','509998','337481','28566e','305570','315876','315678','2b5b79','306780','397c92','3f8d99','619aa7','5fb5bc','83cacc','82d7d2','55c6c3']);
 for(const side of [-1,1]){
  const v=side*26.8;
  face([[428,95],[429.35,97],[432,112],[430.55,110]],v+side*.4,'646e76');
  face([[433,95],[434,95],[438,113],[436,112]],v+side*.4,'171e21');
 }
 // Inset backplate, dark sockets and pale engraved ticks.
 const endPlate=(x,y,s,w,h,k)=>quad([x,y,s],[x,y+h,s],[x,y+h,s+w],[x,y,s+w],k);
 endPlate(362.7,62,-15,30,3,'171b21');
 endPlate(362.5,64,-12,24,.6,'505960');
 endPlate(365.75,78,-18,36,6,shadow);
 for(const side of [-1,1]){
  const z=side*12.2;
  for(const [x,r,col] of [[365.5,3.8,alloy],[365.3,3.2,black],[365.1,1.8,iron],[365,1.15,groove]]){
   cap(Array.from({length:10},(_,i)=>[x,81+r*Math.cos(i*.6283),z+r*Math.sin(i*.6283)]),col)
  }
  endPlate(365.5,80,side<0?-7:4,3,.9,silver);
  endPlate(365.5,79,side<0?-5:4,1,3,silver);
 }
 endPlate(365.5,82,-2,.7,1.7,'97a0a9');
 endPlate(365.5,82,-1.3,3,.55,'97a0a9');
 if(!pkp){
 // Two-tone phosphate coating. The long ridge remains visible in first person.
 function roofskin(x,X,y,r,d,paint){
  const n=paint.length;
  const p=(u,j)=>[u,y+r*Math.cos((j/n-.5)*Math.PI),d*Math.sin((j/n-.5)*Math.PI)];
  for(let j=0;j<n;j++)quad(p(x,j),p(x,j+1),p(X,j+1),p(X,j),paint[j]);
 }
 roofskin(297,482,35,22.17,21.22,
  ['191e23','343b42','3e464e','4d565f','65707a','525b64','414a51','384047','3d4750','515962','3e4750','323941','20292e','151b20']);
 for(const x of [300,350,461]){
  roofskin(x-1.6,x,35,22.45,21.5,Array(8).fill('191e23'));
  roofskin(x,x+2.6,35,23,22,['30373e','545a60','6a7277','778083','454d55','3d4549','545b5e','2a3036'])
 }
 // Separate rear cover and chamfered buffer collar.
 chamfer([[254,-10,42,18,4],[257,-12,44,22,6],[262,-12,44,24,6],[267,-12,41,23,5]],[alloy,matte,shadow]);
 chamfer([[267,23,38,10,3],[275,24,45,13,3],[288,23,48,13,4],[294,23,45,10,3]],[iron,shadow,alloy]);
 round([[280,36,9,10],[282,36,10,11],[288,36,10,11]],[iron,black],12,alloy);
 for(let j=0;j<4;j++)box(279.2,31+3*j,281,32+3*j,14,groove);
 for(const x of [302,313,324,335,346,357,445,456,467]){
  box(x,61.8,x+1.6,62.35,23,'71808a',0,iron);
  box(x+5.7,61.5,x+7.5,62.25,23,'333c44',0,black);
 }
 for(const i of [-1,1]){
  // Shallow stock moulding, raised vents and magazine seams.
  bar(22,-82,28,21,2.4,1.8,'545a5d',22*i);
  bar(44,-10,166,-10,2.1,1.1,'454b4d',22.9*i);
  slot(68,.6,80,3.8,24*i,'101419');
  slot(70,1.1,49,1.4,24.3*i,'4c545b');
  for(let j=0;j<5;j++)slot(57+j*5,-3,2.2,10,24.5*i,groove);
  for(let j=0;j<7;j++){
   const x=568+j*22;
   slot(x-.8,38.5,15.8,1.75,22.85*i,'636a6f');
   slot(x-.8,25.9,15.8,1.45,22.85*i,'424a4d');
  }
  for(const [x,y] of [[296,-9],[315,10],[337,-12],[392,-12],[412,9],[432,-12],[516,-11],[531,12],[509,14]]){
   stud(x,y,21.7*i,2.5,'1c2125',.65,7);
   face([[x-2,y+.5],[x-.2,y+2],[x+2.1,y+.75]],22.55*i,'89918f')
  }
  for(let j=1;j<M.length-1;j++){
   const [x,y,X,Y]=M[j], [u,v,U,V]=M[j+1];
   const p=(a,b,c,d,r,q)=>[a+(c-a)*r,b+(d-b)*r,i*q];
   for(const f of [.07,.265,.5,.74,.925]){
    const z=22.24;
    quad(p(x,y,X,Y,f-.03,z),p(x,y,X,Y,f-.016,z),p(u,v,U,V,f-.016,z),p(u,v,U,V,f-.03,z),'565f64')
   }
   for(const f of [.20,.45,.69,.89]){
    const z=20.96;
    tri(p(x,y,X,Y,f-.012,z),p(x,y,X,Y,f+.007,z),p(u,v,U,V,f+.015,z),'42474a')
   }
  }
  for(let j=0;j<6;j++)slot(611+j*6,-109,2.1,2.7,i*18.6,'727673');
  for(let j=0;j<4;j++)bar(306+j*7,-44,283+j*7,-114,1.1,.55,'434751',i*20.8);
 }
 // Broken-in finish on the raised edges of the selector plate.
 face([[334,18],[469,8],[476,6],[380,12]],-28.22,'70767a');
 for(let i=0;i<4;i++)slot(469+4*i,-1,1.6,5,-37.76,bead);
 for(let j=0;j<3;j++)slot(348+12*j,1.5,7.7,2.2,-21.6,'a5a199');
 // Stamped seams and surface tramlines.
 for(const s of [-1,1]){
  const scratch=(x,y,n,t,z,c)=>face([[x,y],[x+n,y+t],[x+n*.74,y+t*.75+.96]],s*z,c);
  for(let i=0;i<6;i++)scratch(570+i*24,47.02,12,1,22.26,i%2?bead:'515961');
  for(const [x,y,n,t,z] of [[45,-68,12,6,16],[88,37,37,.55,23.2],[151,-8,22,1.4,23.2],[306,-5,9,.5,20.23],[318,19,17,1.2,20.39],[408,-18,42,.35,20.24],[352,1,11,1.4,20.53],[500,-13,28,.3,20.38],[312,-44,7,-.3,20.43],[722,-16,11,2,25.25],[776,17,27,-.8,12.25],[891,26,4,.75,12.75],[432,-26,20,1,22.35],[536,-228,17,14,23.6],[555,-221,34,26,23.4]]){
   scratch(x,y,n,t,z,'686d6e')
  }
  for(let j=0;j<6;j++)face([[617,-57-j*8],[644,-57-j*8],[645,-55.65-j*8],[617,-55.65-j*8]],17*s,'586064');
  for(let j=0;j<4;j++)slot(870,22+7*j,8,2,13.3*s,'31373d');
  for(const x of [560,725])stud(x,18,26.99*s,1.8,'717573',.3,6)
 }
 // Painted corner glints.
 for(let i of [-1,1])for(let [x,y,z,n]of [[283,22,21,6],[303,29,22,11],[369,29,22,13],[438,29,22,6],[332,-20,21,8],[583,17,27,12],[646,17,27,9],[664,17,27,6],[81,26,24,7]])face([[x,y],[x+n,y+.4],[x+2,y+1.8]],i*(z+.8),silver);
 }
 // Render the lens last. VitokStage reads the 1,2,3 sequence as translucent.
 const pane=rim(5.33,4.55);
 function glassTri(a,b,c){
  [a,b,c].forEach((p,i)=>{
   const u=Math.max(0,Math.min(1,(p[1]-83)/37));
   out.push([...point(p),i+1,Math.round(164-95*u),Math.round(169-25*u)])
  })
 }
 for(let n=0;n<9;n++){
  glassTri(pane[n],pane[n+1],pane[18-n]);
  if(n<8)glassTri(pane[n+1],pane[17-n],pane[18-n]);
 }
 const bin=Buffer.alloc(out.length*9);
 out.forEach((v,j)=>v.forEach((val,k)=>{if(!Number.isFinite(val))throw Error('Nonfinite coordinate');if(k<3)bin.writeInt16LE(Math.round(val*3600),9*j+k*2);else bin[9*j+k+3]=val}));
 return bin.toString('base64');
}
module.exports=makeAK;
