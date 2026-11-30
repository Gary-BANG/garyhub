'use strict';
// Real WebSocket checks for v2.4.4.4 through Tools/Lab: 骰子抢宝箱 moves. The released page script and stylesheet
// (games CSP, released hashes, the walk and item-offer code); a map room where Alice walks a path she picked (a jump,
// a path from elsewhere and junk are refused and change nothing), the robbery on a tile is refused when nobody shares
// it, swap and pass are refused with no item waiting, and the view keeps `targets` as before with the new `rob` and
// `offer` beside it; an old-rules room takes a picked walk too but none of the new actions; a canyon table where the
// computer plays every seat (Alice on 托管) for three rounds with the new rules.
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
   c.act=async(a,d={})=>{const id='m'+(++n)+'-'+Math.random();c.send({t:'act',id,a,d});return c.next(m=>m.t==='ack'&&m.id===id);};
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
 for(const [route,marker] of [['/play/treasure.js','function offerBox()'],['/play/play.css','.tr-offer{']]){
  const asset=config.games_asset_checksums.find(a=>a.route===route);ok(asset,'checked asset '+route);
  const r=await raw(route+'?v='+VERSION);eq(r.status,200,route);eq(sha(r.data),asset.sha256,route);ok(/connect-src 'self' wss:\/\/games\.garyhub\.uk;/.test(r.headers['content-security-policy']),'CSP '+route);
  ok(r.text.includes(marker),'released code '+route);
 }
 // The room page needs a session (signed out it is a 302 to the login page, checked by earlier suites).
 const alice=await login('alice','192.0.2.243'),bob=await login('bob','192.0.2.244');
 const page=await raw('/play/',{cookie:alice.cookie});eq(page.status,200);ok(page.text.includes('/play/treasure.js?v='+VERSION),'the page loads this release');
 await alice.tidy();await bob.tidy();
 // A canyon room for two: Alice at the top-left corner (tile 0), Bob at the bottom-right (tile 120).
 let r=await alice.post('/api/hub/play',{game:'treasure',settings:{players:2,map:'canyon',limit:0}});eq(r.status,200);const room=r.json().code;
 // Each room gets its own socket: a socket may send about 20 messages in a burst.
 let a=await alice.open();const b=await bob.open();
 await a.hello(room);await b.hello(room);await b.act('ready',{ready:true});eq((await a.act('start')).ok,true);
 let view=await a.state(v=>v.status==='playing');let s=view.state;
 eq([s.mapId,s.turn,s.players[0].pos,s.players[1].pos],['canyon',0,0,120]);
 eq([s.targets,s.rob,s.offer],[{sword:[],bow:[]},[],null],'targets as before; rob and offer beside it');
 eq((await a.act('attack',{with:'hand',seat:1})).status,400,'nobody on her tile');
 for(const action of ['swap','pass'])eq((await a.act(action,{drop:[]})).status,409,action+' with no item waiting');
 eq((await a.act('roll')).ok,true);view=await a.state(v=>v.state?.phase==='move');s=view.state;ok(s.steps>=1,'steps to walk');
 for(const path of [[0,2],[1],['x'],[0,0],'0,1'])eq((await a.act('move',{path})).status,400,'refused walk '+JSON.stringify(path));
 eq((await a.act('move',{path:[0,1]})).ok,true);
 view=await a.state(v=>v.state?.turn===1);s=view.state;
 eq([s.players[0].pos,s.last.path,s.last.seat],[1,[0,1],0],'the walk she picked');
 eq((await b.act('roll')).ok,true);view=await b.state(v=>v.state?.phase==='move'&&v.state.turn===1);
 eq((await b.act('attack',{with:'hand',seat:0})).status,400,'Alice is not on his tile');
 eq((await b.act('move',{path:[120]})).ok,true,'a one-tile walk stays');
 view=await a.state(v=>v.state?.turn===0&&v.state.round===2);eq(view.state.players[1].pos,120);
 await a.act('leave');a.bye();b.bye();
 // A room made the old way: a picked walk works, the new actions do not.
 r=await alice.post('/api/hub/play',{game:'treasure',settings:{players:2,rounds:8,limit:0}});eq(r.status,200);const old=r.json().code;
 a=await alice.open();view=await a.hello(old);eq(view.settings,{players:2,limit:0,rounds:8});
 eq((await a.act('addBot',{level:'easy'})).ok,true);eq((await a.act('start')).ok,true);
 view=await a.state(v=>v.status==='playing');eq([view.state.size,view.state.maxRounds,'rob' in view.state],[7,8,false]);
 for(const [action,data] of [['attack',{with:'hand',seat:1}],['swap',{drop:[]}],['pass',{}]])eq((await a.act(action,data)).status,400,'no '+action+' in old rooms');
 eq((await a.act('roll')).ok,true);await a.state(v=>v.state?.phase==='move');
 eq((await a.act('move',{path:[0,1]})).ok,true);view=await a.state(v=>v.state?.players[0].pos===1);
 ok(view.state.last.seat!==0||JSON.stringify(view.state.last.path)==='[0,1]','the walk she picked in the old room');
 await a.act('leave');a.bye();
 // The computer plays a canyon table with the new rules (Alice on 托管) for three rounds.
 r=await alice.post('/api/hub/play',{game:'treasure',settings:{players:3,map:'canyon',limit:0}});eq(r.status,200);const table=r.json().code;
 a=await alice.open();view=await a.hello(table);await a.act('addBot',{level:'smart'});await a.act('addBot',{level:'normal'});eq((await a.act('start')).ok,true);
 view=await a.state(v=>v.status==='playing');
 eq((await a.act('takeover',{auto:true})).ok,true);
 const started=Date.now();
 while(!(view.state.round>=4||view.status!=='playing')){
  if(Date.now()-started>240000)throw Error('the canyon table did not reach round 4 in time (round '+view.state.round+', phase '+view.state.phase+')');
  await sleep(250);const list=a.inbox.filter(m=>m.t==='state'&&m.room.code===table&&m.room.state);a.inbox.length=0;if(list.length)view=list.at(-1).room;
 }
 const log=view.state.log;
 ok([0,1,2].every(seat=>log.some(e=>e.seat===seat&&e.kind==='roll')),'all three seats moved');
 ok(view.state.players.every(p=>p.gold>=0),'gold in range');
 ok(view.state.phase!=='offer'||(view.state.turn===0)===(view.state.offer!=null),'only the finder sees the item waiting');
 eq((await a.act('takeover',{auto:false})).ok,true);
 await a.act('leave');a.bye();
 console.log('TREASURE MOVES HTTP PASS: '+count+' assertions; released page and stylesheet, a picked walk (refused ones change nothing), no robbery or item choice without cause, the old view fields kept, an old-rules room with a picked walk only, and a computer-played canyon table verified.');
 process.exit(0);
})().catch(error=>{console.error(error);process.exit(1);});
