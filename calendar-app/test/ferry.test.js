'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createSqliteAdapter}=require('./helpers/sqlite-compatible');
const S=require('../ferry-store'),E=require('../ferry-engine'),{service}=require('../ferry-api');
async function fixture(t){const db=createSqliteAdapter();await S.migrate(db);t.after(()=>db.close());let time=0;const svc=service(db,()=>time);
 return {db,svc,tick:ms=>time+=ms,ask:(user,action,more={})=>svc.perform(user,{action,style:0,...more})}}
const item={id:'sword-1',name:'渡口铁剑',tier:'低级',q:0,roll:0};
test('server advances both fighters, admits the leader, and locks exactly when both enter',async t=>{
 const {ask,svc,tick}=await fixture(t);
 const r=await ask(1,'host',{chapter:0});assert.ok(r.waiting);
 await assert.rejects(ask(1,'join',{code:r.room}));await ask(2,'join',{code:r.room,style:3});
 const room=svc.rooms.get(r.room),g=room.sim.game;
 for(let i=0;i<35;i++){tick(50);await ask(1,'input',{room:r.room,held:2,seq:i});await ask(2,'input',{room:r.room,seq:i})}
 assert.ok(g.players[0].x>230);assert.equal(g.lock,null);assert.equal(g.enemies.length,0);
 g.setPos(g.players[0],905,279);g.tick(1/60);assert.ok(g.players[0].x>900);assert.equal(g.lock,null);
 for(let i=35;i<75;i++){tick(50);await ask(1,'input',{room:r.room,seq:i});await ask(2,'input',{room:r.room,held:2,seq:i})}
 assert.ok(g.lock);assert.ok(g.enemies.length>0);assert.equal(g.players[1].style,3);
 g.players[0].bag.push(item);const other=await ask(2,'input',{room:r.room});
 assert.ok(!JSON.stringify(other.frame.players[0]).includes(item.id));
 await assert.rejects(ask(3,'input',{room:r.room}),/结束/);await assert.rejects(ask(2,'equip',{room:r.room,item:item.id}),/找不到/);
});
test('solo and co-op use the same career record, another career starts separately',async t=>{
 const {ask,db,svc}=await fixture(t);
 const p=await S.load(db,1,0);Object.assign(p,{xp:100,bag:[item],gear:{weapon:item.id}});await S.save(db,1,p);
 for(const mode of ['solo','host']){const r=await ask(1,mode,{chapter:0});if(mode==='host')await ask(2,'join',{code:r.room});const g=svc.rooms.get(r.room).sim.game;
 assert.equal(g.players[0].base,100);assert.equal(g.players[0].gear.weapon,item.id);await ask(1,'leave')}
 const second=await ask(1,'status',{style:1});assert.equal(second.level,1);assert.deepEqual(second.profile.bag,[]);
 await assert.rejects(ask(1,'solo',{chapter:2}),/未解锁/);
});
test('market enforces system floor, account-wide ownership, unique purchase and upfront resale tax',async t=>{
 const {ask,db}=await fixture(t);
 for(const id of [1,2,3]){const p=await S.load(db,id,0);p.gold=1000;if(id===1)p.bag.push(item);await S.save(db,id,p)}
 await assert.rejects(ask(1,'list',{item:item.id,price:E.saleValue(item)-1}),/系统售价/);
 let r=await ask(1,'list',{item:item.id,price:100});const id=r.market.rows[0].id;
 await assert.rejects(ask(1,'buy',{style:1,listing:id}),/同一账号/);
 const bids=await Promise.allSettled([ask(2,'buy',{listing:id}),ask(3,'buy',{listing:id})]);
 assert.equal(bids.filter(x=>x.status==='fulfilled').length,1);
 let p=(await ask(2,'status')).profile;assert.equal(p.gold,900);assert.equal(p.bag[0].traded,true);
 assert.equal((await ask(1,'status')).profile.gold,1100);
 r=await ask(2,'list',{item:item.id,price:101});assert.equal(r.profile.gold,829);
 await assert.rejects(ask(2,'cancel',{style:1,listing:r.market.rows[0].id}),/撤下/);
 r=await ask(2,'cancel',{listing:r.market.rows[0].id});assert.equal(r.profile.gold,829);assert.equal(r.profile.bag.length,1);
 await assert.rejects(ask(2,'list',{item:item.id,price:99999}),/税款/);assert.equal((await ask(2,'status')).profile.bag.length,1);
});
test('purchase with a full bag rolls back debit, payout and escrow',async t=>{
 const {ask,db}=await fixture(t);const a=await S.load(db,1,0);a.bag=[item];await S.save(db,1,a);
 const b=await S.load(db,2,0);b.gold=1000;b.bag=Array.from({length:64},(_,i)=>({...item,id:'f'+i}));await S.save(db,2,b);
 const id=(await ask(1,'list',{item:item.id,price:100})).market.rows[0].id;
 await assert.rejects(ask(2,'buy',{listing:id}),/背包已满/);
 assert.equal((await ask(2,'status')).profile.gold,1000);assert.equal((await ask(1,'status')).market.rows.length,1);assert.equal((await ask(1,'status')).profile.gold,0);
});
