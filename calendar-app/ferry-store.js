'use strict';
const {saleValue,templates}=require('./ferry-engine');
const fail=(message,status=409)=>Object.assign(Error(message),{status});
function styleOf(n){if(!Number.isInteger(n)||n<0||n>3)throw fail('职业无效',400);return n}
const fresh=style=>({style,xp:0,cleared:0,wins:0,bag:[],reserve:[],gear:{},petXp:null,gold:0});
async function migrate(db){
 await db.run('CREATE TABLE IF NOT EXISTS ferry_roles(user_id INTEGER NOT NULL,style INTEGER NOT NULL,body TEXT NOT NULL,credit INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(user_id,style))');
 await db.run('CREATE TABLE IF NOT EXISTS ferry_listings(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL,style INTEGER NOT NULL,item TEXT NOT NULL,price INTEGER NOT NULL)');
}
// All game writes use this dedicated connection to the Calendar database. A transaction cannot mix with unrelated API writes.
function connection(dataDir){
 const sqlite=require('sqlite3'), con=new sqlite.Database(require('node:path').join(dataDir,'calendar.sqlite'));
 con.configure('busyTimeout',5000);
 return Object.fromEntries(['run','get','all'].map(k=>[k,(sql,args=[])=>new Promise((ok,no)=>{
   con[k](sql,args,function(err,value){if(err)no(err);else ok(k==='run'?this:value)});
 })]));
}
async function transaction(db,fn){
 await db.run('BEGIN IMMEDIATE');
 try{const v=await fn();await db.run('COMMIT');return v}
 catch(e){await db.run('ROLLBACK');throw e}
}
async function load(db,uid,style){
 styleOf(style);let row=await db.get('SELECT body,credit FROM ferry_roles WHERE user_id=? AND style=?',[uid,style]);
 if(!row){const p=fresh(style);await db.run('INSERT INTO ferry_roles(user_id,style,body) VALUES(?,?,?)',[uid,style,JSON.stringify(p)]);return p}
 const p=JSON.parse(row.body);
 if(row.credit){p.gold+=row.credit;await db.run('UPDATE ferry_roles SET body=?,credit=0 WHERE user_id=? AND style=?',[JSON.stringify(p),uid,style])}
 return p;
}
const save=(db,u,p)=>db.run('UPDATE ferry_roles SET body=? WHERE user_id=? AND style=?',[JSON.stringify(p),u,p.style]);
function equipment(p,id,sell=false){
 const item=p.bag.find(v=>v.id===id);if(!item)throw fail('找不到这件装备');
 const tpl=templates[item.name],slot=tpl.slot;
 if(sell){
   if(Object.values(p.gear).includes(id))throw fail('请先卸下装备');
   p.bag.splice(p.bag.indexOf(item),1);p.gold+=saleValue(item);return;
 }
 if(p.gear[slot]===id){delete p.gear[slot];return}
 if(slot==='weapon' && (['剑士','剑士','法师','武者'][p.style]!==tpl.job || (p.style<2 && Number(item.name==='压舱重剑')!==p.style)))throw fail('此武器属于另一个职业');
 p.gear[slot]=id;
}
async function market(db,uid,p,b){
 if(b.action==='list'){
   const i=p.bag.findIndex(v=>v.id===b.item);
   if(i<0||Object.values(p.gear).includes(b.item))throw fail('只能上架背包中未穿戴的装备');
   const item=p.bag[i],price=b.price;
   if(!Number.isSafeInteger(price)||price<saleValue(item)||price>100000000)throw fail('价格须为整数且不低于系统售价',400);
   const fee=item.traded?Math.ceil(price*7/10):0;
   if(p.gold<fee)throw fail('金币不足以支付再次上架的税款');
   const {n}=await db.get('SELECT count(*) n FROM ferry_listings WHERE user_id=? AND style=?',[uid,p.style]);
   if(n>=64)throw fail('该职业的挂单已满');
   p.gold-=fee;p.bag.splice(i,1);
   await db.run('INSERT INTO ferry_listings(user_id,style,item,price) VALUES(?,?,?,?)',[uid,p.style,JSON.stringify(item),price]);
 }else{
   const row=await db.get('SELECT * FROM ferry_listings WHERE id=?',[b.listing]);
   if(!row)throw fail('该挂单已结束');
   const item=JSON.parse(row.item);
   if(b.action==='buy'){
     if(row.user_id===uid)throw fail('同一账号的任何职业都不能购买自己的挂单');
     if(p.gold<row.price)throw fail('金币不足');
     p.gold-=row.price;item.traded=true;
     const r=await db.run('UPDATE ferry_roles SET credit=credit+? WHERE user_id=? AND style=?',[row.price,row.user_id,row.style]);
     if(!r.changes)throw fail('卖方角色已不存在');
   }else if(b.action!=='cancel'||row.user_id!==uid||row.style!==p.style)throw fail('只能撤下本职业的挂单',403);
   if(p.bag.length>=64)throw fail('背包已满');
   p.bag.push(item);await db.run('DELETE FROM ferry_listings WHERE id=?',[row.id]);
 }
 await save(db,uid,p);
}
async function listings(db,uid,style,page=0){
 const size=16;page=Number.isSafeInteger(page)?Math.max(0,Math.min(100000,page)):0;
 const rows=await db.all('SELECT * FROM ferry_listings ORDER BY id DESC LIMIT ? OFFSET ?',[size+1,page*size]);
 return {page,more:rows.length>size,rows:rows.slice(0,size).map(r=>({id:r.id,item:JSON.parse(r.item),price:r.price,own:r.user_id===uid,cancel:r.user_id===uid&&r.style===style}))};
}
module.exports={migrate,connection,transaction,load,save,equipment,market,listings,fail,styleOf,fresh};
