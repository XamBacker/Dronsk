'use strict';
// Exercise the shipped application with the same tablet and campaign as the VR menu.
const env=require('node:fs').readFileSync('vrmenu-test.cjs','utf8').split('const frames=[];')[0];
function scenario(){
 const shortcut=dom.dock.querySelector('[data-app="video"]');
 const keys=['summary','commander','hq','maverick','nakedgun','banana'];
 const data=keys.map(k=>avatar44(k));
 assert.equal(new Set(data).size,6);
 keys.forEach((key,i)=>{
  assert(data[i]==='data:image/webp;base64,'+fs.readFileSync('Source/'+key+'.webp').toString('base64'),key);
 });
 const normalTile=dom.dock.querySelector('[data-app="mars"]').svg.outerHTML;
 assert(normalTile.includes('<svg')&&!normalTile.includes(data[5]));
 desk.open('mars');
 assert(dom.appBadge.innerHTML.includes(data[5])&&dom.appBadge.innerHTML.includes('Банан'));
 for(const i of [1,0,2,3,4]){
  Mars.open(String(i));
  const html=dom.pane.innerHTML;
  for(const key of [0,1,2,3,4])assert(html.includes(data[key]),'missing '+keys[key]);
  assert(html.split('class="msThreadHead"')[1].split('class="msArea"')[0].includes(data[i]));
 }
 const drawn=[],images=new Map(),noop=()=>{};
 const g={clip:noop,arc:noop,save:noop,restore:noop,beginPath:noop,stroke:noop,moveTo:noop,lineTo:noop,drawImage:(img,...pos)=>drawn.push({img,pos})};
 Mars.draw({g,box:noop,text:noop,paragraph:noop,go:noop,buttons:[],exitDesk:noop,images,art:k=>images.get(k)});
 assert(drawn.some(x=>x.img===images.get('profileBanana')&&x.pos[1]<-300));
 for(let i=0;i<5;i++)assert(drawn.some(x=>x.img===images.get('mars-face/'+i)),keys[i]);
 dom.closeWindow.click();
 assert.equal(dom.dock.querySelector('[data-app="mars"]').svg.outerHTML,normalTile);
 assert(!desk.canWatch()&&shortcut.disabled);
 desk.open('video');assert(!dom.window.open);
 const unmodified={innerHTML:'protected'};DrinDron.open(unmodified);
 assert.equal(unmodified.innerHTML,'protected');
 const product=desk.panel().catalog.find(item=>item.key==='sat');
 assert.equal(product.name,'DroneLink');assert.match(product.desc,/Drin Dron/);
 const price=Campaign.prices.sat[1],before=t.inv.credit;
 assert(game.buy('sat',1));assert.equal(t.inv.credit,before-price);
 assert(!game.buy('sat',1)&&desk.canWatch()&&!shortcut.disabled);
 desk.open('video');assert.equal(desk.panel().app,'video');
 assert(dom.pane.innerHTML.includes(data[5])&&dom.pane.innerHTML.includes('ddFeed'));
 dom.closeWindow.click();
 assert.equal(Campaign.loseGear(t.s,t.inv,()=>0),'Радиостанция Р-5');assert(desk.canWatch());
 assert.equal(Campaign.loseGear(t.s,t.inv,()=>0),'DroneLink');game.save();
 assert(!desk.canWatch()&&shortcut.disabled);
 desk.open('video');assert(!dom.window.open);
 assert(game.buy('sat',1)&&desk.canWatch()&&!shortcut.disabled);
 assert.equal(t.inv.credit,before-2*price);
 assert.equal(DrinSpots.filter(v=>v.title==='У градирен').length,1);
 const clip=DrinSpots.find(v=>v.title==='У градирен');
 assert(clip.src.endsWith(fs.readFileSync('Media/spot11.mp4').toString('base64')));
 assert.equal(DrinSpots.length,10);
 t.actions.reset();assert(!desk.canWatch()&&shortcut.disabled);
 console.log('Six portraits, unchanged desktop tile, stereo profile, locked feed, purchase, loss, repurchase, campaign reset and replacement MP4 OK');
 process.exit(0)
}
eval(env+';('+scenario.toString()+')()');
