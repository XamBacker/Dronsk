/** Stylized external display mesh for the rotating Workshop catalogue.
 * All coordinates are arbitrary art units. No internal parts or moving mechanism.
 * Run node Saiga.cjs to write the keyed geometry, or import for turntable tests.
 */
'use strict';
const fs=require('node:fs'),path=require('node:path');
function makeSaiga(){
 const out=[];
 const dark='22282a',rubber='282b2a',black='14191c',steel='464d52',rim='646d6c',wear='909285',cast='30363c',cover='394146',poly='202329',sage='393d44',dust='3e424b',oxide='b56640';
 let boxProfile=false;
 const point=([x,y,s])=>{
  if(boxProfile){x=433+(x-433)*1.31;y=-14+(y+14)*1.11;s*=1.22}
  return [s*.00335,y*.00335,(x-500)*.00335]
 };
 function tri(a,b,c,k){let val=parseInt(k,16);if(!Number.isFinite(val))throw Error(k);
  // Satin charcoal finish. Compress the old painted highlights and take
  // saturation out of worn edges, inscriptions and coloured inlays.
  const R=val>>16,G=(val>>>8)&255,B=val&255,tone=.26*R+.57*G+.17*B;
  const scale=Math.min(.91,91/Math.max(R,G,B)),sat=G-R>20?.42:R-G>24?.27:.62;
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
 function round(rows,k,n=12,plug=null){loft(rows,(x,y,r,d=r)=>Array.from({length:n},(_,i)=>[x,y+r*Math.cos((i+.5)*Math.PI*2/n),d*Math.sin((i+.5)*Math.PI*2/n)]),k,plug)}
 function chamfer(rows,k){loft(rows,(x,y,Y,s,r)=>[[x,y,s-r],[x,y+r,s],[x,Y-r,s],[x,Y,s-r],[x,Y,r-s],[x,Y-r,-s],[x,y+r,-s],[x,y,r-s]],k)}
 function stud(x,y,s,r,k,d=1.5,n=8){
  const ring=(u,z)=>Array.from({length:n},(_,i)=>[x+z*Math.cos((i+.5)*Math.PI*2/n),y+z*Math.sin((i+.5)*Math.PI*2/n),u]);
  let a=ring(s,r),b=ring(s+Math.sign(s)*d,.85*r);join(a,b,k);cap(b,k)
 }
 // Open triangle stock, moulded comb and ridged recoil pad.
 chamfer([[0,-90,26,17,5],[6,-97,31,21,5],[20,-94,32,21,5],[26,-89,29,18,4]],[dark,rubber,cast]);
 for(let j=0;j<9;j++)box(-1,-83+j*12,2,-80+j*12,28,'3d4140');
 chamfer([[21,3,33,16,5],[75,7,36,16,5],[240,13,39,14,4],[283,13,37,15,4]],[cast,steel,cast]);
 chamfer([[40,12,35,17,5],[49,8,41,20,7],[191,13,45,19,6],[203,18,38,15,4]],[poly,poly,dark]);
 bar(19,-78,245,6,16,26,cast,0,steel);
 bar(21,-77,28,21,11,26,cast);
 extrude([[198,-9],[229,23],[276,30],[274,-15],[257,-23]],28,cast,steel);
 bar(45,-66,78,13,12,22,cast);
 bar(39,-59,52,-21,6,24,steel);
 box(267,-20,294,39,38,steel);box(273,-24,281,41,42,cast);
 for(let i of [-1,1]){
  bar(66,14,175,17,1.8,1,sage,20*i);
  stud(279,6,21*i,6,rim);stud(279,6,23*i,3,dark);
  bar(55,-57,186,-8,2,1,rim,13*i)
 }
 // Faceted blued receiver, folded edge and asymmetric surface details.
 chamfer([[289,-18,33,19,3],[321,-22,35,20,3],[513,-22,35,20,3],[545,-18,34,19,3]],cast);
 round([[285,33,11,14],[295,35,18,19],[330,35,20,19],[501,35,20,19],[517,32,17,18]],[dark,steel,cover,cast],14);
 box(286,28,518,33,43,dark);
 box(304,35,487,40,39,cast);
 box(324,53,495,57,14,steel);
 for(let i of [-1,1]){
  bar(297,30,513,30,1,1,rim,21.5*i);
  bar(329,-16,414,-16,1.3,1,steel,20*i);
  for(let [x,y] of [[304,-9],[307,17],[327,8],[378,-10],[397,-3],[424,14],[500,8],[527,15],[530,-6]]){
   stud(x,y,20*i,3.8,black);stud(x,y,21.7*i,2.7,rim)}
  box(447,-10,495,1,3,dark,20*i);
  box(451,-8,491,-1,1,steel,22*i);
  for(let j=0;j<4;j++)box(453+9*j,-7,456+9*j,-2,1,cast,23*i)
 }
 box(364,16,503,30,1,black,-21);
 box(429,19,483,29,2,rim,-22);
 extrude([[330,20],[341,27],[488,16],[495,7],[460,5],[363,13]],5,'4b5557',cast,-24);
 stud(342,20,-27,8,rim);stud(342,20,-29,4,cast);
 bar(477,10,492,9,7,12,steel,-27);
 stud(353,6,-21,2.8,oxide);
 // Outer lip on the right (-X) side of the workshop prop.
 box(386,19,399,27,23,steel,-30);
 box(386,19,400,28,12,cast,-46,steel);
 extrude([[382,17],[401,17],[403,29],[398,31],[384,31],[381,28]],12,dark,steel,-55);
 for(let y of [20,24,28])bar(383,y,399,y,1,1,rim,-61);
 bar(383,30,398,30,1.4,11,rim,-55);
 box(314,-2,405,12,7,dark,21);box(321,1,399,9,7,rim,24);
 box(322,3,400,7,3,steel,28);
 for(let x of [324,396])stud(x,6,29,3.1,dark);
 // Ribbed polymer grip and slim rounded guard.
 extrude([[305,-18],[359,-19],[354,-48],[317,-139],[270,-126],[268,-113]],35,poly,dark);
 extrude([[268,-113],[319,-128],[317,-142],[265,-130]],37,dark,steel);
 for(let i of [-1,1]){
  face([[311,-29],[350,-31],[313,-124],[278,-113]],18*i,cast);
  for(let j=0;j<8;j++)bar(306-3.85*j,-39-j*10,339-3.85*j,-44-j*10,3.5,2,sage,18.3*i);
  stud(322,-31,19*i,3.7,dark)
 }
 const guard=[[346,-17],[349,-48],[358,-59],[409,-59],[421,-48],[421,-21]];
 for(let j=1;j<guard.length;j++)bar(...guard[j-1],...guard[j],5,16,dark,0,cast);
 bar(377,-19,372,-36,6,10,steel);bar(372,-36,379,-44,4,11,steel);
 bar(420,-18,425,-49,9,24,steel);box(416,-51,434,-45,27,cast);
 // Broad box magazine, gently arced and reinforced with fluted panels.
 boxProfile=true;
 const M=[[435,531,-14],[435,531,-43],[436,532,-86],[437,533,-134],[440,536,-182],[444,540,-230]];
 const ring=([l,r,y],s=22)=>[[l,y,s-6],[l+5,y,s],[r-5,y,s],[r,y,s-6],[r,y,-s+6],[r-5,y,-s],[l+5,y,-s],[l,y,-s+6]];
 for(let j=1;j<M.length;j++)join(ring(M[j-1]),ring(M[j]),[cast,'24282e',cast,dark,cast,'262a30',cast,dark]);
 box(429,-37,536,-18,46,dark);
 extrude([[438,-221],[544,-221],[546,-236],[439,-237]],48,dark,steel);
 for(let s of [-1,1]){
  for(let f of [.12,.28,.5,.72,.88])for(let j=2;j<M.length;j++){
    const [a,b,y]=M[j-1],[x,z,h]=M[j];
    bar(a+(b-a)*f,y,x+(z-x)*f,h,5.5,4.2,steel,22*s,cast);}
  bar(443,-46,522,-46,7,4.8,cast,22*s);bar(447,-218,536,-218,6,4.8,cast,22*s);
  for(let j=0;j<3;j++)stud(487+j*8,-60,22.3*s,1.7,black,1,6)
 }
 join(ring([436,538,-159],25.3),ring([438,539,-172],25.4),'32373d');
 join(ring([438,539,-172],25.4),ring([438,539,-176],25.5),'494f55');
 for(let s of [-1,1]){
  bar(442,-54,449,-213,5,4,steel,23*s);
  bar(524,-54,533,-213,5,4,steel,23*s);
 }
 boxProfile=false;
 // Handguard, interrupted vents, raised ribs and low upper line.
 round([[508,9,19],[552,9,19],[585,9,16],[799,9,20],[950,9,19],[973,9,19]],[dark,cast,steel,cast,steel]);
 chamfer([[503,25,55,17,5],[517,24,60,18,5],[554,25,56,17,5],[570,27,50,14,4]],[cast,steel,cast]);
 box(511,55,564,62,20,cast);box(510,60,521,67,22,dark);
 for(let s of [-1,1])stud(529,44,18*s,5,rim);
 round([[551,38,13],[561,38,15],[579,38,13],[717,38,13],[751,37,12],[769,35,12]],[cast,dark,steel,cover,cast]);
 chamfer([[540,-18,24,20,5],[557,-29,28,25,7],[670,-30,26,25,7],[731,-25,24,24,6],[749,-14,22,21,5]],[dark,poly,poly,cast]);
 chamfer([[569,23,48,17,4],[580,22,51,19,6],[704,22,50,19,6],[721,22,45,15,4]],[dark,poly,cast]);
 for(let s of [-1,1]){
  for(let j=0;j<6;j++){
   box(580+j*22,23,596+j*22,30,3,black,20*s);
   bar(581+j*22,21,595+j*22,21,2,2,sage,22*s)}
  for(let j=0;j<14;j++){
   let x=567+j*11;
   bar(x,-19,x+7,7,4.7,3.8,'31353a',24.8*s,cast)}
  bar(564,13,724,13,3,2,sage,25*s);
  for(let j=0;j<7;j++)box(584+j*17,34,591+j*17,40,2,dark,19*s)
 }
 for(let j=0;j<13;j++)box(571+j*11,-32,576+j*11,-28,31,cast);
 chamfer([[740,-11,52,15,5],[768,-10,52,17,5],[779,-7,26,16,4]],[cast,steel]);
 round([[757,36,12],[769,36,12],[779,35,10],[785,33,8]],[steel,cast,dark]);
 for(let j=0;j<3;j++)round([[766+j*7,37,13],[771+j*7,37,13]],dark);
 round([[778,9,22],[792,9,22],[796,9,20]],[cast,dark]);
 for(let s of [-1,1]){stud(750,8,18*s,5,dark);stud(750,8,20*s,2.6,rim)}
 // Compact silhouette above the upper tube, clear barrel profile.
 extrude([[741,43],[749,66],[765,66],[771,40]],21,cast,steel);
 for(let s of [-1,1])box(748,64,766,78,4,steel,9*s);
 box(754,64,760,73,4,rim);box(754,73,760,76,4,oxide);
  round([[931,9,19],[935,9,23],[945,9,23],[948,9,21],[981,9,21],[986,9,24],[1000,9,24],[1003,9,20]],[cast,dark,rim,steel,cast,dark,steel],16);
 round([[1003.1,9,16],[1004,9,16]],black,14);
 for(let j=0;j<5;j++)round([[948+j*7,9,22],[951+j*7,9,22]],cast);
 // Cold blue highlights run lengthwise along the pressed lid.
 function pressed(x,X,h,r,d,paint){
  const n=paint.length;
  const p=(u,j)=>[u,h+r*Math.cos((j/n-.5)*Math.PI),d*Math.sin((j/n-.5)*Math.PI)];
  for(let j=0;j<n;j++)quad(p(x,j),p(x,j+1),p(X,j+1),p(X,j),paint[j]);
 }
 pressed(299,502,35,20.2,19.1,['23282d','32383e','444b51','424b51','333e44','272e34','2f373c','465057','3c484e','383f47','2b3033','283033']);
 for(const x of [310,347,403,466,493]){
  pressed(x-1.6,x,35,20.6,19.65,Array(8).fill('161b1f'));
  pressed(x,x+4,35,21.6,20.45,['2e3439','424d52','60676b','757e81','494e52','515658','474d51','272e32']);
  pressed(x+4,x+5.5,35,20.9,19.85,Array(8).fill('34393c'));
 }
 for(let s of [-1,1]){
  const R=(x,X,u,z,Z,k)=>quad([x,u,s*z],[X,u,s*z],[X,u,s*Z],[x,u,s*Z],k);
  // A pair of narrow raised seams continue the top insert.
  R(324,495,57.27,5.1,6.6,'748088');
  R(325,494,57.18,1.8,5.1,'1f272c');
  for(let j=0;j<12;j++)R(329+j*13.7,335+j*13.7,57.44,2.4,4.7,'424b4f');
  for(const [x,y,k] of [[304,-9,'1e2224'],[307,17,black],[327,8,dark],[378,-10,dark],[397,-3,dark],[424,14,black],[500,8,black],[527,15,dark],[530,-6,black]]){
   cap([[x-1.6,y-.5,s*23.35],[x+1.6,y-.5,s*23.35],[x+1.6,y+.5,s*23.35],[x-1.6,y+.5,s*23.35]],k)
  }
  for(const y of [14,20])face([[69,y],[181,y+3],[173,y+4.4],[67,y+1.2]],s*20.1,'353b42');
  for(let j=0;j<7;j++){
   const x=576+19.5*j;
   face([[x,36],[x+7,36],[x+6,42],[x,42]],s*19.98,'14191b');
   face([[x,42],[x+7,42],[x+6,43.7],[x,43.7]],s*20.16,'53585e')
  }
  for(let j=0;j<14;j++){
   const x=567+j*11;
   face([[x-2,-18],[x-.5,-18],[x+6,7],[x+4.5,7]],s*26.96,'61666a')
  }
  for(let j=0;j<8;j++){
   const x=306-3.85*j,y=-39-j*10;
   face([[x,y+.6],[x+32,y-4.4],[x+32,y-3.3],[x,y+1.7]],s*19.72,'575e63');
   const rib=(u,v)=>[x+u,y+v,s*19.95];
   for(let k=0;k<8;k++)tri(rib(3.9*k,-k*.55),rib(3.9*k+1,-2-k*.55),rib(3.9*k+2.6,-k*.55),'171c1f')
  }
 }
 // Rear contour as seen from the pickup.
 chamfer([[269,25,39,12,4],[277,23,43,14,4],[288,23,47,14,4],[296,25,46,12,4]],[dark,'394149',black]);
 round([[281,35,10,12],[283,35,11,13],[294,35,11,13]],[rim,black],12,steel);
 for(let j=0;j<4;j++)box(279.5,30+j*3,281.6,31.4+j*3,15,black,0,cover);
 chamfer([[280,8,37,19,3],[284,9,38,19,3],[289,9,38,18,3]],[dark,'272c31']);
 for(const x of [275,282,286])box(x,-17,x+1.5,36,43,dark,0,rim);
 // The long body of the box magazine has cast recesses and a broad heel.
 boxProfile=true;
 for(let s of [-1,1]){
  const P=(u,y,v)=>[u+Math.pow(Math.max(0,(-y-46)/177),1.48)*7,y,s*v];
  function pad(u,U,y,Y,v,k){quad(P(u,y,v),P(U,y,v),P(U,Y,v),P(u,Y,v),k)}
  for(const [x,X] of [[448,457],[466,478],[487,500],[508,518]]){
   for(const [a,b] of [[-53,-86],[-86,-133],[-133,-161],[-177,-214]]){
    pad(x,X,a,b,22.17,'151a20');
    pad(x+1.6,X,a,b,22.33,'1f2429');
    pad(X-1.1,X,a,b,22.55,'3b4246');
   }
  }
  for(const [y,b] of [[-51,-49],[-158,-156],[-215,-213]]){
   pad(442,523,y,b,22.77,'51595e')
  }
  for(let i=0;i<13;i++){
   pad(437+7.2*i,441+7.2*i,-166,-169,25.48,'161d21');
   pad(437+7.2*i,441+7.2*i,-169,-170.1,25.49,'687073')
  }
  for(let j=0;j<8;j++)pad(447+8.8*j,451+8.8*j,-22,-33,23.12,'43494d');
  pad(441,534,-223,-225,24.6,'51595e');
  pad(441,534,-227,-232,24.6,'1d2224');
 }
 boxProfile=false;
 // Blued front sleeve and the dark side of the upper sight.
 for(const s of [-1,1]){
  quad([803,20,16.9*s],[932,20,15.86*s],[932,21.35,15.05*s],[803,21.35,16.14*s],'606c71');
  quad([801,6,20.05*s],[930,6,19.19*s],[930,9.5,19.26*s],[801,9.5,20.17*s],'21272c');
  face([[746,48],[752,62],[762,62],[766,48]],s*11.01,'1f2427');
  face([[750,49],[753,60],[760,60],[762,49]],s*11.32,'394148');
  stud(758,51,11.44*s,2.7,rim,1,7);
  for(let i=0;i<3;i++)face([[746+i*5,18],[750+i*5,18],[750+i*5,31],[746+i*5,31]],17.46*s,'22282c')
 }
 round([[796,9,20],[800,9,20.1],[802,9,20]],[dark,steel]);
 round([[926,9,19.3],[929,9,19.45],[931,9,19.4]],[rim,black]);
 // Slightly abraded raised details and recessed grip band.
 for(const s of [-1,1]){
  const mark=(x,y,X,Y,z,w,c)=>face([[x,y],[X,Y],[X,Y+w],[x,y+w]],s*z,c);
  mark(51,29,188,33,20.11,1.4,'565c5f');
  mark(249,1,263,7,14.2,1.1,'6f7878');
  mark(329,8,357,8,20.4,1,'4c5258');
  mark(370,13,456,13,20.38,1,'54595c');
  mark(431,-15,529,-14,20.25,1,'565e61');
  mark(325,-23,346,-23,18.64,1,'697170');
  mark(505,36,525,36,18.28,1,'52595b');
  mark(420,41,461,41,18.65,1.22,'60676b');
  for(let i=0;i<6;i++)mark(349+3.1*i,-2,350+3.1*i,-2,20.56,2.4,'898579');
  for(let j=0;j<11;j++)mark(56+j*11,18+j*.32,61+j*11,18+j*.32,20.4,.85,'4c5158');
  stud(303,43,17.4*s,3,'171b20',1,7);
  for(const x of [560,727]){stud(x,4,24*s,3.8,steel,1.65,8);stud(x,4,25.65*s,2.55,dark,.72,8)}
  for(const x of [560,727])mark(x-1.6,3,x+1.6,4.4,26.74,.61,'899293')
 }
 // A few restrained paint chips at exposed corners give the flat shader a readable edge.
 for(let s of [-1,1])for(let [x,y,z,l]of [[283,22,21,5],[310,29,22,9],[374,30,22,12],[433,30,22,6],[531,20,20,5],[345,-16,20,4],[584,13,26,13],[640,13,26,8],[699,13,26,8],[125,15,20,7]])face([[x,y],[x+l,y+.5],[x+2,y+1.6]],s*(z+.75),wear);
 const bin=Buffer.alloc(out.length*9);
 out.forEach((v,j)=>v.forEach((val,k)=>{if(!Number.isFinite(val))throw Error('Nonfinite coordinate');if(k<3)bin.writeInt16LE(Math.round(val*3600),9*j+k*2);else bin[9*j+k+3]=val}));
 return bin.toString('base64');
}
if(require.main===module){
 const file=path.join(__dirname,'geo.json'),data=JSON.parse(fs.readFileSync(file,'utf8'));
 data.saiga=makeSaiga();fs.writeFileSync(file,JSON.stringify(data));
 console.log('saiga',data.saiga.length/36,'faces',data.saiga.length,'encoded bytes');
}
module.exports=makeSaiga;
