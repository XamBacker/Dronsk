'use strict';
// In 0.43.0 the two lenses used the same tablet coordinates. Tap those
// coordinates directly, without following a control if its position drifts.
// Reuse the shipped HTML harness, including real pointer projection/clicks.
const harness=require('node:fs').readFileSync('vrmenu-test.cjs','utf8').split('function app(id){')[0];
function run(){
 const market={
  back:[0,-335,84,82],group0:[-174,-233,132,75],group1:[-12,-233,176,75],group2:[163,-233,162,75],
  prevPage:[-335,0,84,92],nextPage:[335,0,84,92],empty:[335,-100,84,80],order:[116,261,218,82],
  buy0:[-116,261,218,82],minus0:[-192,261,74,82],plus0:[-40,261,74,82]
 };
 const contacts=[1,0,2,3,4];
 const mars={back:[74,-346,68,64],marsPrev:[-349,0,78,78],marsNext:[349,0,78,78],marsUnread:[0,341,190,69]};
 contacts.forEach((i,k)=>mars['mars'+i]=[(k-2)*110,-235,106,100]);
 let eye=0;
 function check(keys){
  const app=vrProbe.route;
  const refs=app==='market'?market:mars;
  assert.equal(app,refs===market?'market':'mars');
  for(const key of keys){
   const [target,...extra]=vrProbe.buttons.filter(b=>b.id===key);
   assert(target&&!extra.length,app+' needs a single '+key);
   const {x,y,w,h}=target;
   assert.deepEqual([x,y,w,h],refs[key],app+' moved '+key);
   assert.equal(typeof target.act,'function');
  }
 }
 function absent(...keys){
  for(const key of keys)assert(!vrProbe.buttons.some(b=>b.id===key),'stale '+key)
 }
 function tap(key){
  check([key]);
  const [x,y]=(vrProbe.route==='market'?market:mars)[key];
  touchEye(eye,x,y);eye^=1
 }
 function stock(group){
  const m=desk.panel();
  assert.equal(m.category,group);
  check(['back','group0','group1','group2','prevPage','nextPage']);
  const active=dom.pane.querySelectorAll('[data-go]').filter(b=>b.getAttribute('aria-pressed')==='true');
  assert.deepEqual(active.map(b=>b.dataset.go),['group-'+group]);
  const visible=dom.pane.querySelectorAll('[data-sku]').filter(b=>!b.hidden);
  assert.deepEqual(visible.map(b=>+b.dataset.sku),[m.shopItems[m.shopIndex]]);
  return m.shopItems[m.shopIndex]
 }
 t.inv.drone=2;
 const price=2*Campaign.prices.drone[1]+Campaign.prices.video[1];
 t.inv.credit=price;
 desk.open('market');cycle();assert.equal(stock(0),0);
 absent('order','empty');
 tap('buy0');tap('plus0');tap('plus0');absent('plus0');
 // A tap on the former plus button cannot exceed backpack capacity.
 touchEye(1,...market.plus0.slice(0,2));assert.equal(desk.panel().cart[0],3);
 tap('minus0');tap('group1');const sku=stock(1);
 assert.equal(desk.panel().catalog[sku].key,'video');
 market['buy'+sku]=market['minus'+sku]=market.buy0;
 tap('buy'+sku);check(['minus'+sku,'order']);absent('buy'+sku);
 tap('group2');const first=stock(2);
 tap('prevPage');assert.notEqual(stock(2),first);
 tap('nextPage');assert.equal(stock(2),first);
 tap('group0');stock(0);assert.equal(desk.panel().cart[0],2);
 assert.equal(t.inv.credit,price);assert.equal(t.inv.drone,2);
 // Switch between exactly affordable and too expensive without losing items.
 tap('plus0');absent('order');
 touchEye(0,...market.order.slice(0,2));assert.equal(t.inv.credit,price);
 tap('minus0');tap('order');absent('order','empty','minus0');
 assert.equal(t.inv.credit,0);assert.equal(t.inv.drone,4);assert.equal(t.inv.video,1);
 assert(!desk.panel().cart.some(Boolean));
 tap('group1');stock(1);absent('buy'+sku,'minus'+sku);
 tap('group0');tap('buy0');absent('order');tap('empty');absent('order','empty');
 tap('back');assert.equal(vrProbe.route,'home');
 const launch=vrProbe.buttons.find(b=>b.id==='mars');
 touchEye(1,launch.x,launch.y);
 function chat(i){
  check(['back',...contacts.map(n=>'mars'+n)]);
  assert.equal(Mars.current().group,i);
  const links=[...dom.pane.innerHTML.matchAll(/<button\b[^>]*\bdata-go="mars-([0-4])"[^>]*>/g)];
  assert.deepEqual(links.map(m=>+m[1]),contacts);
  assert.deepEqual(links.filter(m=>m[0].includes('aria-pressed="true"')).map(m=>+m[1]),[i]);
  absent('order','empty','group0','buy0')
 }
 // Spending the exact balance generates a reserve notice in the HQ channel.
 chat(2);tap('marsUnread');chat(0);tap('marsUnread');chat(1);absent('marsUnread');
 tap('marsPrev');chat(0);tap('marsNext');chat(1);
 for(const i of [4,2,3,0,1]){
  tap('mars'+i);chat(i);
  if(i>2)absent('marsNext','marsPrev')
 }
 tap('back');assert.equal(vrProbe.route,'home');
 assert.equal(t.inv.credit,0);assert.equal(t.inv.drone,4);
 console.log('0.43.0 VR hit areas, alternate-eye taps, HTML selections, mixed cart and chat transitions OK');
 process.exit(0)
}
eval(harness+';('+run.toString()+')()');
