'use strict';
// Ledger, thumbnails and packaging labels in the shipped game.
const fs=require('node:fs'),assert=require('node:assert/strict');
require('./Campaign');
const baseline={
 drone:[0,100],kit:[0,120],ration:[0,80],
 frame:[0,620],cell:[0,240,480],video:[0,230,460],cam:[0,460],load:[0,180,360],
 car:[0,340],bag:[0,280],weapon:[0,250,460],night:[0,300],sat:[0,600],radio:[0,300]
};
const fixed=new Set(['drone','kit','ration','sat','radio']);
let changed=0;
assert.deepEqual(Object.keys(Campaign.prices).sort(),Object.keys(baseline).sort());
for(const [k,amounts] of Object.entries(baseline)){
 const values=amounts.map(n=>n*(fixed.has(k)?1:10));
 assert.deepEqual(Campaign.prices[k],values,k);
 for(let v=1;v<values.length;v++){
  if(!fixed.has(k))changed++;
  const profile={run:{open:[]},unlocked:{},hangar:[]};
  const inv={credit:values[v]-1,drone:0,kit:0,ration:0};
  assert(!Campaign.buy(profile,inv,k,v),k);
  assert.equal(inv.credit,values[v]-1);assert.deepEqual(profile.run.open,[]);
  inv.credit++;assert(Campaign.buy(profile,inv,k,v),k);assert.equal(inv.credit,0);
  if(!fixed.has(k)){
   inv.credit=values[v];assert(!Campaign.buy(profile,inv,k,v));
   assert.equal(inv.credit,values[v]);assert.equal(inv[k],v);
   assert(profile.hangar.includes(Campaign.tag(k,v)));
  }
 }
}
assert.equal(changed,13);
const harness=fs.readFileSync('vrmenu-test.cjs','utf8').split('function app(id){')[0];
function run(){
 desk.open('market');image('market-new');
 const m=desk.panel(),rows=dom.pane.querySelectorAll('[data-sku]');
 assert.equal(rows.length,18);
 const boxed=[4,5,6,7,10,11];
 function click(go){dom.window.onclick({target:{closest:()=>({dataset:{go}})}})}
 for(const [i,p] of m.catalog.entries()){
  assert.equal(p.boxed,boxed.includes(i),p.name);
  assert(!p.desc.includes('Цена за коробку'),p.name);
  assert.equal(m.priceOf(p),Campaign.prices[p.key][p.v]);
  if(!p.boxed)continue;
  const row=rows[i];
  assert.equal(row.querySelector('.availability').textContent,'1 коробка');
  click('inc-'+i);click('inc-'+i);
  assert.equal(m.cart[i],1);
  assert.match(row.querySelector('.basketAction').innerHTML,/Убрать коробку/);
  assert(!dom.cartCount.textContent.includes('шт.'));
  click('dec-'+i);assert.equal(m.cart[i],0)
 }
 click('group-2');image('modules');
 assert(labels.includes('за коробку'));
 assert.deepEqual(m.sections.map(s=>s.label),['Запасы','Снаряжение','Модули дрона']);
 assert.equal(new Set(m.sections.flatMap(s=>s.items)).size,18);
 for(const id of [8,9]){
  assert(!/1 шт/.test(m.catalog[id].desc));
  assert.equal(rows[id].querySelector('.availability').textContent,'1 шт.')
 }
 click('group-1');image('gear');assert(labels.includes(desk.money(2300)));
 click('inc-8');click('inc-10');assert.equal(dom.cartTotal.innerHTML,desk.money(4100));
 const credit=t.inv.credit;
 click('buy');assert.equal(t.inv.credit,credit);
 click('dec-8');click('buy');assert.equal(t.inv.credit,credit-1800);
 assert.equal(rows[10].querySelector('.availability').textContent,'Куплено');
 assert.equal(dom.cartNote.textContent,'Заказ получен');
 click('shopNext');
 assert.equal(dom.cartNote.textContent,'');
 assert.equal(dom.cartCount.textContent,'Корзина пуста');
 for(const k of ['radio','car']){
  const bytes=fs.readFileSync('Packaging/'+k+'.webp').toString('base64');
  assert.equal(TabletArt.pack[k+'/1'],'data:image/webp;base64,'+bytes)
 }
 const fleet=DronFleet.create(require('./geo.json')),kit=fleet.fixture({kind:0,jam:true});
 assert.equal(fleet.equippedBed(),fleet.equippedBed());
 assert.equal(fleet.equippedBed().length,fleet.bed.length+kit.length);
 const mesh=on=>{const out=[];PickupExterior.create(fleet).append(out,{x:0,y:0,z:0,travel:0},on);return out};
 const plain=mesh(false),up=mesh(true);
 assert.equal(up.length,plain.length);
 assert.equal(up[1].mesh.length,plain[1].mesh.length+kit.length);
 assert.equal(mesh(false)[1].mesh,plain[1].mesh);
 console.log('13 upgrades x10, 5 fixed prices, 9 box labels, VR, basket, device photos, roof kit OK');
}
new Function('require','__dirname',harness+';('+run.toString()+')();process.exit(0)')(require,__dirname);
