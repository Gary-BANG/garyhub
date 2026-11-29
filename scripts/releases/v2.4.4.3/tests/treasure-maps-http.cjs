'use strict';
// Real WebSocket checks for v2.4.4.3 through Tools/Lab: 骰子抢宝箱 maps. The released maps file, page and room scripts
// (games CSP, released hashes); a room on the largest map: the host picks and changes the map in the lobby (an unknown
// one is refused), the game has no round limit, a 15×15 map, hidden chest contents and items (others see a count), item
// slots, no attack or discard without the item, and turns in order; a room made the old way (rounds, no map) keeps the
// old 7×7 rules; a starter-map table where the computer plays two seats and Alice's (托管) for two rounds.
const assert=require('node:assert/strict'),http=require('node:http'),crypto=require('node:crypto');
const config=require('./asset-checks.json');
const CAL=process.env.CHECK_CALENDAR||'http://calendar-check:3000',LAB=process.env.CHECK_LAB||'http://lab-check:3000',VERSION=process.env.CHECK_VERSION;
const HOST='games.garyhub.uk',ORIGIN='https://'+HOST,SOCKET='/api/hub/play/socket';
let count=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);count++;};const ok=(v,m)=>{assert.ok(v,m);count++;};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const sha=data=>crypto.createHash('sha256').update(data).digest('hex');
function raw(path,{method='GET',host=HOST,cookie,headers={},body}={}){
 return new Promise((resolve,reject)=>{const url=new URL(LAB);
  const req=http.request({hostname:url.hostname,port:url.port,path,method,agent:false,headers:{host,...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{}),...headers}},res=>{const chunks=[];res.on('data',c=>chunks.push(c));res.on('end',()=>{const data=Buffer.concat(chunks),text=data.toString('utf8');resolve({status:res.statusCode,headers:res.headers,data,text,json:()=>JSON.parse(text)});});});
  req.on('error',reject);req.end(body);});
}
function frame(opcode,payload){const key=crypto.randomBytes(4),body=Buffer.from(payload);for(let i=0;i<body.length;i++)body[i]^=key[i&3];
 const head=body.length<126?Buffer.from([0x80|opcode,0x80|body.length]):Buffer.from([0x80|opcode,0x80|126,body.length>>8,body.length&255]);return Buffer.concat([head,key,body]);}
function socket(cookie){
 return new Promise((resolve,reject)=>{const url=new URL(LAB);
  const req=http.request({hostname:url.hostname,port:url.port,path:SOCKET,method:'GET',agent:false,headers:{host:HOST,connection:'Upgrade',upgrade:'websocket','sec-websocket-version':'13','sec-websocket-key':crypto.randomBytes(16).toString('base64'),cookie,origin:ORIGIN}});
  req.on('response',res=>{res.resume();reject(Error('socket refused '+res.statusCode));});
  req.on('upgrade',(res,s,head)=>{
   let buffer=Buffer.from(head||[]);const inbox=[],waiters=[];
   const c={s,closed:false,inbox,send:m=>s.write(frame(1,JSON.stringify(m))),bye:()=>{try{s.write(frame(8,Buffer.from([3,232])));}catch{}s.end();},
    next(test,ms=15000){const i=inbox.findIndex(test);if(i>=0)return Promise.resolve(inbox.splice(i,1)[0]);
     return new Promise((ok_,no)=>{const w={test,ok_,timer:setTimeout(()=>{waiters.splice(waiters.indexOf(w),1);no(Error('no message in time: '+String(test).slice(0,140)));},ms)};waiters.push(w);});}};
   const parse=()=>{while(buffer.length>=2){const op=buffer[0]&15;let len=buffer[1]&127,off=2;if(len===126){if(buffer.length<4)return;len=buffer.readUInt16BE(2);off=4;}else if(len===127){if(buffer.length<10)return;len=Number(buffer.readBigUInt64BE(2));off=10;}
    if(buffer.length<off+len)return;const p=buffer.subarray(off,off+len);buffer=buffer.subarray(off+len);
    if(op===1){const m=JSON.parse(p.toString());const i=waiters.findIndex(w=>w.test(m));if(i>=0){const[w]=waiters.splice(i,1);clearTimeout(w.timer);w.ok_(m);}else inbox.push(m);}
    else if(op===9)s.write(frame(10,p));else if(op===8)c.closed=true;}};
   s.on('data',d=>{buffer=Buffer.concat([buffer,d]);parse();});s.on('error',()=>{});s.on('close',()=>{c.closed=true;});parse();
   let n=0;
   c.act=async(a,d={})=>{const id='c'+(++n)+'-'+Math.random();c.send({t:'act',id,a,d});return c.next(m=>m.t==='ack'&&m.id===id);};
   c.state=test=>c.next(m=>m.t==='state'&&m.room.code===c.room&&(!test||test(m.room))).then(m=>m.room);
   c.hello=code=>{c.room=code;c.send({t:'hello',room:code});return c.state();};
   resolve(c);
  });
  req.on('error',reject);req.end();});
}
async function login(name,ip){
 let cookie='';const take=r=>{const v=r.headers.getSetCookie();if(v.length)cookie=v.map(x=>x.split(';')[0]).join('; ');};
 let r=await fetch(CAL+'/api/csrf',{headers:{'x-forwarded-for':ip}});take(r);const {token}=await r.json();
 r=await fetch(CAL+'/api/login',{method:'POST',headers:{'x-forwarded-for':ip,cookie,origin:'https://calendar.garyhub.uk','x-csrf-token':token,'content-type':'application/json'},body:JSON.stringify({username:'check_'+name,password:'Synthetic-Only-2026!'})});
 if(r.status!==200)throw Error('login '+name+' '+r.status);take(r);
 const me=(await (await fetch(CAL+'/api/me',{headers:{cookie}})).json()).user;
 const post=async(path,body)=>{const token_=(await raw('/api/csrf',{cookie})).json().token;return raw(path,{cookie,method:'POST',headers:{origin:ORIGIN,'x-csrf-token':token_},body:JSON.stringify({accountId:me.id,...body})});};
 const open=async()=>{const c=await socket(cookie);await c.next(m=>m.t==='welcome');return c;};
 // Earlier suites leave rooms open and an account may be in three at most: leave them first.
 const tidy=async()=>{const rooms=(await raw('/api/hub/play',{cookie})).json().rooms.filter(x=>x.status!=='finished');if(rooms.length){const c=await open();for(const x of rooms){await c.hello(x.code);await c.act('leave');}c.bye();}};
 return {cookie,me,post,open,tidy};
}
(async()=>{
 assert.match(VERSION,/^\d+\.\d+\.\d+\.\d+$/);
 // The files this release changes, public with the games CSP and the released hashes.
 for(const route of ['/play/treasure-maps.js','/play/treasure.js','/play/play.js','/play/play.css']){
  const asset=config.games_asset_checksums.find(a=>a.route===route);ok(asset,'checked asset '+route);
  const r=await raw(route+'?v='+VERSION);eq(r.status,200,route);eq(sha(r.data),asset.sha256,route);ok(/connect-src 'self' wss:\/\/games\.garyhub\.uk;/.test(r.headers['content-security-policy']),'CSP '+route);
  if(route==='/play/treasure-maps.js')ok(r.text.includes('root.TreasureMaps = factory();')&&r.text.includes("isles: {name: ['熔岩群岛'"),'the maps file');
 }
 eq((await raw('/play/treasure-maps.cjs')).status,404,'only the listed files');
 const alice=await login('alice','192.0.2.239'),bob=await login('bob','192.0.2.240');
 await alice.tidy();await bob.tidy();
 for(const map of ['moon','toString',3])eq((await alice.post('/api/hub/play',{game:'treasure',settings:{players:2,map,limit:0}})).status,400,'map '+map);
 // The largest map, chosen when the room is made and changed in the lobby by the host only.
 let r=await alice.post('/api/hub/play',{game:'treasure',settings:{players:2,map:'isles',limit:0}});eq(r.status,200);const room=r.json().code;
 // Each room gets its own socket: a socket may send about 20 messages in a burst.
 let a=await alice.open();const b=await bob.open();
 let view=await a.hello(room);eq(view.settings,{players:2,limit:0,map:'isles'});
 eq((await a.act('settings',{settings:{players:2,limit:0,map:'jungle'}})).ok,true);view=await a.state(v=>v.settings.map==='jungle');
 eq((await a.act('settings',{settings:{players:2,limit:0,map:'moon'}})).status,400);
 eq((await a.act('settings',{settings:{players:2,limit:0,map:'isles'}})).ok,true);view=await a.state(v=>v.settings.map==='isles');
 await b.hello(room);eq((await b.act('settings',{settings:{players:2,limit:0,map:'canyon'}})).status,403);
 await b.act('ready',{ready:true});eq((await a.act('start')).ok,true);
 view=await a.state(v=>v.status==='playing');const s=view.state;
 eq([s.mapId,s.size,s.map.length,s.maxRounds,s.goal,s.turn,s.round],['isles',15,15,null,25,0,1]);
 ok(s.chests.length===4&&s.chests.every(c=>!('value' in c)),'chest contents stay on the server');
 eq(s.players.map(p=>p.place),[null,null]);eq(s.players.map(p=>p.items),[[],0],'own items listed, others counted');
 eq([s.slots,s.targets,Array.isArray(s.spots)],[[0,3],{sword:[],bow:[]},true]);
 eq((await b.act('roll')).status,409,'not his turn');
 eq((await a.act('attack',{with:'bow',seat:1})).status,400,'no bow');
 eq((await a.act('discard',{item:'knife'})).status,400,'nothing to throw away');
 eq((await a.act('item',{item:'scooter'})).status,400);
 // Alice, then Bob, then Alice again in round 2.
 eq((await a.act('roll')).ok,true);view=await a.state(v=>v.state?.phase==='move');
 ok(view.state.reach.length>1&&view.state.steps>=1,'tiles to walk to');
 eq((await a.act('move',{to:view.state.reach.at(-1)})).ok,true);
 eq((await b.act('roll')).ok,true);view=await b.state(v=>v.state?.phase==='move'&&v.state.turn===1);
 eq((await b.act('move',{to:view.state.players[1].pos})).ok,true);
 view=await a.state(v=>v.state?.turn===0&&v.state.round===2);eq(view.state.players[1].items,0);
 await a.act('leave');a.bye();b.bye();
 // A room made the old way keeps the 7×7 rules with rounds.
 r=await alice.post('/api/hub/play',{game:'treasure',settings:{players:2,rounds:8,limit:0}});eq(r.status,200);const old=r.json().code;
 a=await alice.open();view=await a.hello(old);eq(view.settings,{players:2,limit:0,rounds:8});
 eq((await a.act('addBot',{level:'normal'})).ok,true);eq((await a.act('start')).ok,true);
 view=await a.state(v=>v.status==='playing');
 eq([view.state.mapId,view.state.size,view.state.maxRounds,view.state.goal,'place' in view.state.players[0]],[undefined,7,8,12,false]);
 eq((await a.act('attack',{with:'sword',seat:1})).status,400,'no attacks in old rooms');
 await a.act('leave');a.bye();
 // The starter map: two computers and Alice on 托管 play two rounds by themselves.
 r=await alice.post('/api/hub/play',{game:'treasure',settings:{players:3,map:'starter',limit:0}});eq(r.status,200);const table=r.json().code;
 a=await alice.open();view=await a.hello(table);await a.act('addBot',{level:'smart'});await a.act('addBot',{level:'easy'});eq((await a.act('start')).ok,true);
 view=await a.state(v=>v.status==='playing');eq([view.state.goal,view.state.size,view.state.chests.length],[15,7,3]);
 eq((await a.act('takeover',{auto:true})).ok,true);
 const started=Date.now();
 while(!(view.state.round>=3||view.status!=='playing')){
  if(Date.now()-started>180000)throw Error('the starter table did not reach round 3 in time (round '+view.state.round+')');
  await sleep(250);const list=a.inbox.filter(m=>m.t==='state'&&m.room.code===table&&m.room.state);a.inbox.length=0;if(list.length)view=list.at(-1).room;
 }
 const log=view.state.log;
 ok([0,1,2].every(seat=>log.some(e=>e.seat===seat&&e.kind==='roll')),'all three seats moved');
 ok(view.state.players.every(p=>p.gold>=0&&(Array.isArray(p.items)?p.items.length:p.items)<=3),'gold and item slots in range');
 ok(view.state.players[0].items.every(i=>['boots','trap','shield','recall'].includes(i.id)),'the starter map hands out the old four items');
 eq((await a.act('takeover',{auto:false})).ok,true);
 await a.act('leave');a.bye();
 console.log('TREASURE MAPS HTTP PASS: '+count+' assertions; released maps and page files, map choice and lobby change, a 15×15 room without a round limit, hidden chests and items, item checks, an old-rules room and a computer-played starter table verified.');
 process.exit(0);
})().catch(error=>{console.error(error);process.exit(1);});
