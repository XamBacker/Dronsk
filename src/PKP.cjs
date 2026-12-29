'use strict';
// External art for the assault pickup. Uses the same palette, art coordinates
// and projection as the AK. The sight and its translucent pane are shared.
module.exports=function pecheneg({box,bar,chamfer,round,extrude,stud,slot,bolt,join,cap}){
 const dark='171b20',black='111418',steel='40474d',edge='777f83',iron='30373d',grey='565f68';
 // A hollow moulded stock with a bevel following both contours.
 function frame(outer,inner,depth,bevel,paint){
  const ring=(v,z)=>v.map(([x,y])=>[x,y,z]);
  const inset=(v,w)=>v.map(([x,y],i)=>{
   const dx=w[i][0]-x,dy=w[i][1]-y,d=bevel/Math.hypot(dx,dy);
   return [x+dx*d,y+dy*d]
  });
  const a=inset(outer,inner),b=inset(inner,outer);
  join(ring(outer,-depth+bevel),ring(outer,depth-bevel),iron);
  join(ring(inner,-depth+bevel),ring(inner,depth-bevel),black);
  for(const z of [-depth,depth]){
   const edge=z-Math.sign(z)*bevel;
   join(ring(outer,edge),ring(a,z),steel);
   join(ring(a,z),ring(b,z),paint);
   join(ring(b,z),ring(inner,edge),dark)
  }
 }
 frame([[4,27],[21,32],[44,34],[136,34],[171,34],[186,31],[207,21],[211,2],
  [203,-25],[173,-31],[159,-56],[150,-61],[126,-51],[64,-50],[41,-60],[20,-61],[9,-57],[4,-34]],
  [[49,3],[53,8],[60,10],[123,10],[140,10],[148,8],[154,3],[156,-1],
  [155,-9],[150,-13],[143,-18],[138,-20],[122,-20],[67,-20],[56,-19],[51,-16],[48,-11],[47,-4]],18,3.8,'252a30');
 chamfer([[0,-59,32,18,4],[5,-62,36,21,5],[16,-62,36,21,5],[22,-59,31,18,3]],[dark,iron,dark]);
 chamfer([[180,-26,28,15,4],[203,-20,22,17,5],[249,-25,19,21,4]],[dark,iron]);
 bar(12,35,25,44,7,28,steel);bar(22,44,46,36,4,27,dark);
 for(const side of [-1,1]){
  bar(43,31,164,31,1.3,1,steel,18*side);
  bolt(13,-52,21*side,4);bolt(216,13,17*side,3)
 }
 // Stepped cover. Narrow rolled edge, rear shoulder and stamped side ridges.
 chamfer([[246,-28,20,20,4],[254,-29,26,23,4],[528,-29,26,23,4],[554,-26,18,20,4]],[steel,iron,dark]);
 chamfer([[247,1,19,20,4],[253,2,28,23,5],[271,3,44,25,9],[355,5,45,25,8],
   [375,6,57,28,6],[489,10,57,28,6],[511,11,45,24,5],[521,10,17,21,3]],
   [dark,steel,'3b424a',grey,steel,iron,grey]);
 for(const s of [-1,1]){
  const z=24*s;
  slot(270,-24,145,22,z,dark);slot(273,-22,139,17,z+s*.6,steel);
  bar(283,-15,405,-15,4,3,iron,z+s*1.7);
  bar(282,-11,402,-11,1.2,2,grey,z+s*2);
  bar(266,18,353,18,4,2,grey,z+s*1.6);
  bar(351,18,387,29,4,2,grey,z+s*3.5);
  for(const x of [256,273,315,351,387,411,472,537])stud(x,0,z,3.1,grey,1);
  for(const x of [267,277,328,440,478])bolt(x,19,(x<370?26:29)*s,3);
  for(const x of [273,282,315,392,454])bar(x,33,x+11,34,1,1,edge,(x<370?25:28)*s)
 }
 // Raised leaf behind the optic, fluted ramp and rounded rear seam.
 chamfer([[262,39,45,15,2],[276,40,52,16,3],[342,40,53,16,3],[365,40,58,14,2]],[iron,steel,grey]);
 box(278,50,354,54,24,dark,0,steel);
 for(const z of [-11,11])bar(279,55,349,59,3,3,grey,z);
 for(let j=0;j<7;j++)box(287+j*8,54,290+j*8,55.5,9,j%2?grey:iron);
 box(346,50,358,63,29,iron,0,grey);
 for(const x of [248,253,504]){
  chamfer([[x,-22,22,23,4],[x+3,-22,26,24,4]],dark)
 }
 box(352,52,469,59,32,dark,0,steel);
 for(let i=0;i<11;i++)box(354+10*i,58,360+10*i,61,31,iron,0,grey);
 // Sliding charging handle silhouette on the right, baked independently.
 slot(350,-8,94,15,-27.8,black);slot(359,-5,62,8,-28.3,grey);
 box(384,-5,405,5,18,steel,-36,grey);
 extrude([[380,-5],[381,-9],[399,-7],[406,0],[400,8],[383,6]],19,dark,grey,-53);
 bar(383,5,400,6,2,15,edge,-54);slot(385,-4,12,5,-62.8,iron);
 // Grip and curved guard, with an opening below the receiver.
 extrude([[271,-24],[330,-24],[320,-46],[294,-124],[249,-115],[254,-93]],36,dark,iron);
 bar(251,-113,296,-121,9,38,iron);
 for(const s of [-1,1])for(let i=0;i<6;i++)bar(272-3*i,-49-i*10,308-3*i,-53-i*10,2,1,grey,18*s);
 const guard=[[321,-28],[322,-47],[335,-56],[382,-56],[398,-45],[397,-28]];
 for(let i=1;i<guard.length;i++)bar(...guard[i-1],...guard[i],4.6,13,steel);
 bar(351,-28,346,-45,6,9,grey);
 // The broad ribbed faces of the olive tin run ACROSS the gun. Its
 // narrow end has a strap and latch. The belt curves over the right lip.
 const olive='64703c',green='47562f',seam='34422a',rim='89954d';
 const tin=(x,X,b,t,d,r,c)=>{
  const ring=z=>[[x+r,t,z],[X-r,t,z],[X,t-r,z],[X,b+r,z],
   [X-r,b,z],[x+r,b,z],[x,b+r,z],[x,t-r,z]];
  const a=ring(-13-d),b0=ring(-13+d);
  join(a,b0,c);cap(a,green);cap(b0,green)
 };
 tin(433,503,-173,-44,98,8,[olive,green,olive,green,seam,green,olive,rim]);
 tin(430,506,-73,-43,100,10,[olive,rim,green,green,green,green,olive,rim]);
 tin(428,508,-74,-70,102,1.7,[rim,olive,green,green,green,green,olive,rim]);
 tin(433,503,-176,-171,99,2,seam);
 // Raised ribs along the rear and front faces with rounded bevels.
 for(const x of [433,503])for(let i=0;i<3;i++){
  const y=-94-27*i,s=x===433?-1:1;
  const strip=(u,r)=>[[-93,y+r],[67,y+r],[67+r,y+r*.48],[67+r,y-r*.48],[67,y-r],[-93,y-r],[-93-r,y-r*.48],[-93-r,y+r*.48]].map(([z,Y])=>[u,Y,z]);
  const a=strip(x,7),b=strip(x+s*2.7,4.7);
  join(a,b,[rim,olive,green,seam,seam,green,olive,rim]);cap(b,'66773e')
 }
 for(const z of [-114,88]){
  const s=z<0?-1:1;
  box(440,-80,496,-62,4,green,z,rim);
  box(444,-97,491,-91,6,rim,z+s*2,green);
  bar(468,-95,468,-160,15,6,'71603d',z+s*6,'453928');
  bar(468,-160,468,-165,15,8,dark,z+s*3);
  for(const x of [440,496])bolt(x,-84,z+4*s,3)
 }
 box(442,-44,493,-29,49,seam,0,olive);
 box(428,6,512,34,19,steel,-33,grey);
 box(427,6,514,12,22,iron,-36,grey);
 for(let i=0;i<6;i++){
  const u=i/5, y=12-49*u*u,s=-39-62*Math.sin(1.48*u);
  const ring=(x,r)=>Array.from({length:8},(_,j)=>[x,y+r*Math.cos(j*.7854),s+r*Math.sin(j*.7854)]);
  const rows=[[439,5],[442,5],[443,4.3],[469,4.3],[477,3],[485,3],[500,.7]];
  for(let j=1;j<rows.length;j++)join(ring(...rows[j-1]),ring(...rows[j]),j===6?'bb6236':j===2?'efd082':'d29942');
  cap(ring(439,5),'dca74e');cap(ring(438.7,2.4),'775236');
  for(const x of [449,464])join(ring(x,6.1),ring(x+5,6.1),iron);
  if(i)bar(454,y,462,12-49*((i-1)/5)**2,7,14,steel,s+5)
 }
 // Low, open carrying handle with a sloping spine. Leave a long
 // plain section of barrel in front of the jacket.
 round([[502,12,22],[560,12,22],[736,12,21],[756,12,15],[798,12,14],[808,12,11],[966,12,11]],[iron,steel,iron,steel,dark,steel],16);
 round([[524,-11,9],[641,-11,11],[651,-11,7],[761,-11,7],[777,-6,8]],[dark,grey,iron,grey],10);
 box(560,-23,627,3,27,iron,0,steel);
 for(const x of [554,637,773,795,931,960]){
  const r=x<680?23:x<870?15:16;
  round([[x,12,r],[x+5,12,r],[x+6,12,r-2]],[dark,grey],12)
 }
 frame([[523,37],[525,54],[532,60],[546,63],[629,63],[642,61],[649,58],[650,40],[646,25],[540,25],[530,28],[525,32]],
       [[535,39],[536,46],[540,50],[548,52],[622,52],[628,51],[631,48],[631,40],[627,34],[544,34],[539,35],[536,37]],11,2.4,iron);
 bar(646,60,754,32,6,9,steel,0,grey);bar(752,33,774,24,6,9,iron,0,grey);
 for(let j=0;j<7;j++)box(546+12*j,50,551+12*j,53,20,dark);
 for(const s of [-1,1]){
  bar(539,60,634,60,1.1,1,edge,11*s);
  bolt(638,47,11*s,4);bolt(581,-12,14*s,6);
  bar(650,62,750,36,1.2,1,edge,4.7*s);
  for(const x of [662,704])for(let j=0;j<8;j++){
   const u=x+j*4;
   bar(u,27,u+2,29,2.6,1.4,dark,14*s)
  }
 }
 // Front post and fluted cap. No legs or folded supports.
 extrude([[929,17],[932,44],[947,59],[961,58],[961,17]],15,iron,grey);
 for(const s of [-1,1])box(946,54,963,65,4,dark,s*10,grey);
 box(952,56,956,62,4,steel);
 round([[948,12,11],[954,12,16],[962,12,14],[993,12,16],[998,12,17],[1002,12,15]],[steel,dark,iron,steel,grey],14,dark);
 for(const s of [-1,1])for(let j=0;j<4;j++)slot(964+j*7,6,4,12,15*s,black)
}
