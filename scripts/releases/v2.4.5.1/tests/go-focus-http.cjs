'use strict';
// Real WebSocket checks for v2.4.5.1 through Tools/Lab: the go computer on the KataGo network and the focus page. The
// released page scripts and the focus page markup (lengths under the dial, sounds beside the controls); a 9×9 room
// where the smart computer answers with a network move; a 13×13 room where the normal computer (black) opens with one;
// and a game between two players where, after the passes, counting suggests as dead the lone stone inside the other
// side's area (the network looked at the board after the first pass).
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
    if(op===1){const m=JSON.parse(p.toString());const i=waiters.findIndex(w=>w.test(m));if(i>=0){const[w]=waiters.splice(i,1);clearTimeout(w.timer);w.ok_(m);}else{inbox.push(m);if(inbox.length>400)inbox.splice(0,200);}}
    else if(op===9)s.write(frame(10,p));else if(op===8)c.closed=true;}};
   s.on('data',d=>{buffer=Buffer.concat([buffer,d]);parse();});s.on('error',()=>{});s.on('close',()=>{c.closed=true;});parse();
   let n=0;
   c.act=async(a,d={})=>{const id='m'+(++n)+'-'+Math.random();c.send({t:'act',id,a,d});return c.next(m=>m.t==='ack'&&m.id===id);};
   c.state=(test,ms)=>c.next(m=>m.t==='state'&&m.room.code===c.room&&(!test||test(m.room)),ms).then(m=>m.room);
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
 // Room creation is limited per address (30 an hour) and the earlier suites share the container's: this suite's
 // requests carry its own documentation address, which Tools/Lab passes on to Calendar.
 const post=async(path,body)=>{const token_=(await raw('/api/csrf',{cookie})).json().token;return raw(path,{cookie,method:'POST',headers:{origin:ORIGIN,'x-csrf-token':token_,'x-forwarded-for':ip},body:JSON.stringify({accountId:me.id,...body})});};
 const open=async()=>{const c=await socket(cookie);await c.next(m=>m.t==='welcome');return c;};
 // Earlier suites leave rooms open and an account may be in three at most: leave them first.
 const tidy=async()=>{const rooms=(await raw('/api/hub/play',{cookie})).json().rooms.filter(x=>x.status!=='finished');if(rooms.length){const c=await open();for(const x of rooms){await c.hello(x.code);await c.act('leave');}c.bye();}};
 return {cookie,me,post,open,tidy};
}
// The newest state that has arrived (computer players move on their own; intermediate states may be merged).
async function settle(c,test,ms=30000){
 const until=Date.now()+ms;let latest=null;
 while(Date.now()<until){const list=c.inbox.filter(m=>m.t==='state'&&m.room.code===c.room);c.inbox.splice(0,c.inbox.length,...c.inbox.filter(m=>!(m.t==='state'&&m.room.code===c.room)));if(list.length)latest=list.at(-1).room;if(latest&&test(latest))return latest;await sleep(150);}
 throw Error('state not reached in time');
}
(async()=>{
 assert.match(VERSION,/^\d+\.\d+\.\d+\.\d+$/);
 // The released scripts and pages.
 const stones=config.games_asset_checksums.find(a=>a.route==='/play/stones.js');ok(stones,'checked asset /play/stones.js');
 let r=await raw('/play/stones.js?v='+VERSION);eq(r.status,200);eq(sha(r.data),stones.sha256,'released stones.js');ok(r.text.includes('KataGo'),'the rules name the network');
 for(const [route,marker] of [['/focus/index.html','id="fx-lengths"'],['/focus/focus.js','fx-len-focus'],['/focus/focus.css','.fx-stepper{']]){
  const asset=config.asset_checksums.find(a=>a.host==='tools.garyhub.uk'&&a.route===route);ok(asset,'checked asset '+route);
  r=await raw(route,{host:'tools.garyhub.uk'});eq(r.status,200,route);eq(sha(r.data),asset.sha256,route);ok(r.text.includes(marker),'released '+route);
 }
 const page=(await raw('/focus/',{host:'tools.garyhub.uk'})).text;
 ok(page.indexOf('id="fx-lengths"')<page.indexOf('id="fx-sounds"')&&page.indexOf('id="fx-sounds"')<page.indexOf('class="fx-panels"'),'lengths, then sounds, both before the record');
 ok(page.includes('/focus/focus.js?v='+VERSION),'the focus page loads this release');
 const alice=await login('alice','192.0.2.202'),bob=await login('bob','192.0.2.203');
 await alice.tidy();await bob.tidy();
 // 9×9 against the smart computer: it answers with a network move.
 r=await alice.post('/api/hub/play',{game:'stones',settings:{variant:'go',size:9,limit:0,black:0}});eq(r.status,200);let room=r.json().code;
 let a=await alice.open();await a.hello(room);eq((await a.act('addBot',{level:'smart'})).ok,true);eq((await a.act('start')).ok,true);
 await a.state(v=>v.status==='playing');
 eq((await a.act('move',{p:40})).ok,true);
 let view=await settle(a,v=>v.state&&v.state.placed>=2);
 eq([view.state.lastMove.c,view.state.lastMove.ai,view.state.turn],['w','net','b'],'the smart computer played a network move');
 ok(view.state.lastMove.p>=0&&view.state.lastMove.p<81&&view.state.lastMove.p!==40&&view.state.board[view.state.lastMove.p]==='w','on an empty point');
 eq((await a.act('resign')).ok,true);await settle(a,v=>v.status==='finished');await a.act('leave');a.bye();
 // 13×13 with the normal computer as black: it opens with a network move.
 r=await alice.post('/api/hub/play',{game:'stones',settings:{variant:'go',size:13,limit:0,black:1}});eq(r.status,200);room=r.json().code;
 a=await alice.open();await a.hello(room);eq((await a.act('addBot',{level:'normal'})).ok,true);eq((await a.act('start')).ok,true);
 view=await settle(a,v=>v.state&&v.state.placed>=1);
 eq([view.state.size,view.state.lastMove.c,view.state.lastMove.ai,view.state.you],[13,'b','net','w'],'the normal computer opened with a network move');
 eq((await a.act('resign')).ok,true);await settle(a,v=>v.status==='finished');await a.act('leave');a.bye();
 // Two players: walls down the middle, a white stone inside black's side, then pass, pass — counting marks it dead.
 r=await alice.post('/api/hub/play',{game:'stones',settings:{variant:'go',size:9,limit:0,black:0}});eq(r.status,200);room=r.json().code;
 a=await alice.open();let b=await bob.open();
 await a.hello(room);await b.hello(room);await b.act('ready',{ready:true});eq((await a.act('start')).ok,true);
 await a.state(v=>v.status==='playing');
 for(let y=0;y<9;y++){eq((await a.act('move',{p:y*9+4})).ok,true);eq((await b.act('move',{p:y*9+5})).ok,true);}
 eq((await a.act('move',{pass:true})).ok,true);eq((await b.act('move',{p:10})).ok,true);
 eq((await a.act('move',{pass:true})).ok,true);
 await sleep(4000);  // the network looks at the board after the first pass
 eq((await b.act('move',{pass:true})).ok,true);
 view=await settle(a,v=>v.state&&v.state.phase==='score');
 eq(view.state.dead,[10],'the lone white stone is suggested dead');
 eq([view.state.score.b,view.state.score.w],[45,36+7.5],'black 45, white 36 + 7.5');
 eq((await a.act('resign')).ok,true);await settle(a,v=>v.status==='finished');await a.act('leave');await b.act('leave');a.bye();b.bye();
 console.log('GO FOCUS HTTP PASS '+count+' assertions');
})().catch(error=>{console.error(error.stack||error.message);process.exit(1);});
