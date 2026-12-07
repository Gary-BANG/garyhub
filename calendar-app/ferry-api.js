'use strict';
const crypto=require('node:crypto');
const S=require('./ferry-store'),engine=require('./ferry-engine');
function sellItems(p,b){
 const ids=Array.isArray(b.items)?[...new Set(b.items)]:[b.item];
 if(!ids.length||ids.length>64||ids.some(id=>!p.bag.some(it=>it.id===id)||Object.values(p.gear).includes(id)))throw S.fail('装备已变动，请刷新背包');
 for(const id of ids)S.equipment(p,id,true);
}
function service(db,clock=Date.now){
 const rooms=new Map(),members=new Map();
 // Serialized commands also make a simultaneous join, sale or room exit deterministic.
 let tail=Promise.resolve();
 function perform(uid,b){
   const result=tail.then(()=>command(uid,b));tail=result.catch(()=>{});return result;
 }
 const tx=fn=>S.transaction(db,fn);
 function close(r){rooms.delete(r.code);for(const u of r.users)members.delete(u)}
 async function flush(r){
   if(!r.sim?.dirty.size)return;
   const dirty=[...r.sim.dirty];await tx(async()=>{for(const i of dirty)await S.save(db,r.users[i],engine.saved(r.sim.game.players[i]))});
   r.sim.dirty.clear();
 }
 function info(r,uid){
   const seat=r.users.indexOf(uid);
   return {room:r.code,seat,waiting:!r.sim,style:r.profiles[seat].style,mode:r.mode,
     state:r.sim?.game.state,paused:r.pauses.some(Boolean), chapter:r.chapter,
     frame:r.sim?engine.frame(r.sim.game):null};
 }
 function advance(r,now){
   const elapsed=Math.min(240,Math.max(0,now-r.last));r.last=now;
   if(!r.sim||r.pauses.some(Boolean)||r.seen.some(t=>now-t>1500)){r.remainder=0;if(r.sim)r.sim.game.clearKeys();return}
   r.remainder+=elapsed;
   while(r.remainder>=1000/60){r.sim.game.tick(1/60);r.remainder-=1000/60}
 }
 async function command(uid,b){
   let r=members.get(uid),now=clock();
   if(b.action==='sweep'){for(const v of rooms.values())if(now-Math.max(...v.seen)>120000){await flush(v);close(v)}return}
   if(b.action==='status'&&r){r.seen[r.users.indexOf(uid)]=now;return info(r,uid)}
   if(b.action==='leave'){if(r){await flush(r);close(r)}return {ok:true}}
   if(b.action==='input'||b.action==='pause'){
     if(!r||b.room!==r.code)throw S.fail('房间已结束',410);
     const seat=r.users.indexOf(uid);advance(r,now);r.seen[seat]=now;
     if(b.action==='pause')r.pauses[seat]=Boolean(b.on);
     if(r.sim && Number.isSafeInteger(b.seq)&&b.seq>r.seq[seat]){
       r.seq[seat]=b.seq;
       if(!r.pauses.some(Boolean))engine.applyKeys(r.sim.game,seat,(Number(b.held)||0)&1023,(Number(b.edges)||0)&1023);
     }
     await flush(r);return info(r,uid);
   }
   if(r && ['bag','equip','sell'].includes(b.action)){
     if(b.room!==r.code || !r.sim)throw S.fail('游戏尚未开始');
     const seat=r.users.indexOf(uid),g=r.sim.game,p=g.players[seat];r.seen[seat]=now;
     if(b.action!=='bag'){
       if(p.dead)throw S.fail('角色已倒地');
       const ratio=p.hp/p.maxHp;
       if(b.action==='sell')sellItems(p,b);else S.equipment(p,b.item);
       g.restat(p);p.hp=ratio*p.maxHp;p.mp=Math.min(p.mp,p.maxMp);g.save(p);await flush(r);
     }
     return {profile:engine.saved(p),level:p.level,stats:{atk:p.atk,armor:p.armor,maxHp:p.maxHp,maxMp:p.maxMp}};
   }
   if(r)throw S.fail('请先离开当前房间');
   const style=S.styleOf(b.style??0);
   if(['solo','host','join'].includes(b.action)){
     const p=await tx(()=>S.load(db,uid,style));
     if(b.action==='join'){
       r=rooms.get(String(b.code).toUpperCase());
       if(!r||r.mode!=='host'||r.users.length!==1)throw S.fail('房间不存在或已满');
       if(p.cleared<r.chapter)throw S.fail('该职业尚未解锁此关');
     }else{
       if(!Number.isInteger(b.chapter)||b.chapter<0||b.chapter>Math.min(2,p.cleared))throw S.fail('该职业尚未解锁此关');
       let code;do{code=crypto.randomBytes(4).toString('hex').toUpperCase()}while(rooms.has(code));
       r={code,mode:b.action,chapter:b.chapter,users:[],profiles:[],seen:[],seq:[],pauses:[],last:now,remainder:0};rooms.set(code,r);
     }
     r.users.push(uid);r.profiles.push(p);r.seen.push(now);r.seq.push(-1);r.pauses.push(false);members.set(uid,r);
     if(r.mode==='solo'||r.users.length===2){r.sim=engine.run(r.profiles,r.chapter);r.last=now}
     return info(r,uid);
   }
   return tx(async()=>{
     const p=await S.load(db,uid,style);
     if(['list','cancel','buy'].includes(b.action))await S.market(db,uid,p,b);
     else if(['equip','sell'].includes(b.action)){if(b.action==='sell')sellItems(p,b);else S.equipment(p,b.item);await S.save(db,uid,p)}
     else if(b.action!=='status')throw S.fail('操作无效',400);
     return {profile:p,level:engine.levelOf(p.xp),market:await S.listings(db,uid,style,b.page)};
   });
 }
 return {perform,rooms};
}
function register(app,{db,requireLogin}){
 const svc=service(S.connection(db.dataDir));
 const timer=setInterval(()=>svc.perform(0,{action:'sweep'}).catch(e=>console.error('Ferry cleanup',e.code)),30000);timer.unref();
 app.post('/api/hub/ferry',requireLogin,async(req,res,next)=>{
   try{
     if(req.body?.accountId!==req.session.user.id)throw S.fail('账号已变化，请刷新页面');
     if(req.body.action==='sweep')throw S.fail('操作无效',400);
     res.set('Cache-Control','no-store').json(await svc.perform(req.session.user.id,req.body));
   }catch(e){if(e.status)res.status(e.status).json({message:e.message});else next(e)}
 });
}
module.exports={service,register,migrate:S.migrate};
