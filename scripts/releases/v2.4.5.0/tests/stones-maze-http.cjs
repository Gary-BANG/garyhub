'use strict';
// Real WebSocket checks for v2.4.5.0 through Tools/Lab: 棋类对弈 and 双人迷宫. The released page scripts (games CSP,
// released hashes); a gomoku room for two (turns, occupied points, a take-back the other side allows, five in a row);
// a 9×9 go room against the smart computer (it answers with a legal move; a pass; resigning); a reversi room against the
// easy computer (only legal squares); and a maze room where the guide receives the whole maze and the shadows while the
// runner's view and frames hold only the cells in sight, beacons are the guide's alone, messages reach both, and the
// runner walks through an open side.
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
 const post=async(path,body)=>{const token_=(await raw('/api/csrf',{cookie})).json().token;return raw(path,{cookie,method:'POST',headers:{origin:ORIGIN,'x-csrf-token':token_},body:JSON.stringify({accountId:me.id,...body})});};
 const open=async()=>{const c=await socket(cookie);await c.next(m=>m.t==='welcome');return c;};
 // Earlier suites leave rooms open and an account may be in three at most: leave them first.
 const tidy=async()=>{const rooms=(await raw('/api/hub/play',{cookie})).json().rooms.filter(x=>x.status!=='finished');if(rooms.length){const c=await open();for(const x of rooms){await c.hello(x.code);await c.act('leave');}c.bye();}};
 return {cookie,me,post,open,tidy};
}
// The newest state that has arrived (computer players move on their own; intermediate states may be merged).
async function settle(c,test,ms=20000){
 const until=Date.now()+ms;let latest=null;
 while(Date.now()<until){const list=c.inbox.filter(m=>m.t==='state'&&m.room.code===c.room);c.inbox.splice(0,c.inbox.length,...c.inbox.filter(m=>!(m.t==='state'&&m.room.code===c.room)));if(list.length)latest=list.at(-1).room;if(latest&&test(latest))return latest;await sleep(150);}
 throw Error('state not reached in time');
}
(async()=>{
 assert.match(VERSION,/^\d+\.\d+\.\d+\.\d+$/);
 for(const [route,marker] of [['/play/stones.js',"window.Play.register('stones'"],['/play/maze.js',"window.Play.register('maze'"],['/play/play.js',"stones: 'stonesSettings'"],['/play/play.css','.mz-pad{']]){
  const asset=config.games_asset_checksums.find(a=>a.route===route);ok(asset,'checked asset '+route);
  const r=await raw(route+'?v='+VERSION);eq(r.status,200,route);eq(sha(r.data),asset.sha256,route);ok(/connect-src 'self' wss:\/\/games\.garyhub\.uk;/.test(r.headers['content-security-policy']),'CSP '+route);
  ok(r.text.includes(marker),'released code '+route);
 }
 for(const path of ['/play/stones.js','/play/maze.js'])eq((await raw('/games'+path,{host:'tools.garyhub.uk'})).status,404,'not on other hosts '+path);
 const alice=await login('alice','192.0.2.250'),bob=await login('bob','192.0.2.201');
 const page=await raw('/play/',{cookie:alice.cookie});eq(page.status,200);ok(page.text.includes('/play/stones.js?v='+VERSION)&&page.text.includes('/play/maze.js?v='+VERSION),'the page loads this release');
 await alice.tidy();await bob.tidy();
 eq((await alice.post('/api/hub/play',{game:'stones',settings:{variant:'chess'}})).status,400,'unknown board game');
 eq((await alice.post('/api/hub/play',{game:'stones',settings:{variant:'go',size:11}})).status,400,'go sizes are 9, 13, 19');
 // Gomoku for two: Alice plays black.
 let r=await alice.post('/api/hub/play',{game:'stones',settings:{variant:'gomoku',limit:0,black:0}});eq(r.status,200);let room=r.json().code;
 let a=await alice.open(),b=await bob.open();
 await a.hello(room);await b.hello(room);await b.act('ready',{ready:true});eq((await a.act('start')).ok,true);
 let view=await a.state(v=>v.status==='playing');let s=view.state;
 eq([s.variant,s.size,s.colors,s.turn,s.board.length],['gomoku',15,['b','w'],'b',225]);
 eq((await b.act('move',{p:112})).status,409,'not his turn');
 eq((await a.act('move',{p:112})).ok,true);
 eq((await b.act('move',{p:112})).status,400,'occupied');
 eq((await b.act('move',{p:0})).ok,true);
 // Alice takes her move back; Bob allows it.
 eq((await a.act('undo')).ok,true);eq((await a.act('move',{p:113})).status,409,'waiting for the answer');
 eq((await b.act('undoAnswer',{accept:true})).ok,true);
 view=await a.state(v=>v.state&&v.state.placed===0);eq([view.state.turn,view.state.board,view.state.undos],['b','.'.repeat(225),[1,0]],'back before her move (and his reply)');
 for(const [p,q] of [[112,1],[113,2],[114,3],[115,4]]){eq((await a.act('move',{p})).ok,true);eq((await b.act('move',{p:q})).ok,true);}
 eq((await a.act('move',{p:116})).ok,true);
 view=await a.state(v=>v.status==='finished');eq([view.result.winner,view.result.reason,view.state.win],[0,'five',[112,113,114,115,116]]);
 await a.act('leave');a.bye();b.bye();
 // Go 9×9 against the smart computer.
 r=await alice.post('/api/hub/play',{game:'stones',settings:{variant:'go',size:9,limit:0,black:0}});eq(r.status,200);room=r.json().code;
 a=await alice.open();await a.hello(room);eq((await a.act('addBot',{level:'smart'})).ok,true);eq((await a.act('start')).ok,true);
 view=await a.state(v=>v.status==='playing');eq([view.state.size,view.state.board.length],[9,81]);
 eq((await a.act('move',{p:40})).ok,true);
 view=await settle(a,v=>v.state&&v.state.placed>=2);ok(view.state.board.split('').filter(x=>x==='w').length===1&&view.state.turn==='b','the computer answered with a legal move');
 eq((await a.act('move',{p:view.state.last})).status,400,'occupied point');
 eq((await a.act('move',{pass:true})).ok,true);view=await settle(a,v=>v.state&&v.state.moves>=3);ok(view.state.phase==='play'||view.state.phase==='score','a pass is a move');
 eq((await a.act('resign')).ok,true);view=await settle(a,v=>v.status==='finished');eq([view.result.winner,view.result.reason],[1,'resign']);
 await a.act('leave');a.bye();
 // Reversi against the easy computer: only legal squares.
 r=await alice.post('/api/hub/play',{game:'stones',settings:{variant:'reversi',limit:0,black:0}});eq(r.status,200);room=r.json().code;
 a=await alice.open();await a.hello(room);await a.act('addBot',{level:'easy'});eq((await a.act('start')).ok,true);
 view=await a.state(v=>v.status==='playing');s=view.state;eq([s.size,s.discs],[8,{b:2,w:2}]);eq(s.legal.slice().sort((x,y)=>x-y),[19,26,37,44]);
 eq((await a.act('move',{p:0})).status,400,'a move that turns nothing');
 eq((await a.act('move',{p:19})).ok,true);view=await settle(a,v=>v.state&&v.state.turn==='b'&&v.state.placed>=2);ok(view.state.discs.b+view.state.discs.w===6,'the computer replied');
 await a.act('leave');a.bye();
 // The maze: Alice guides, Bob runs.
 eq((await alice.post('/api/hub/play',{game:'maze',settings:{level:4}})).status,400,'no such level');
 r=await alice.post('/api/hub/play',{game:'maze',settings:{level:2,guide:0,vision:2}});eq(r.status,200);room=r.json().code;
 a=await alice.open();b=await bob.open();await a.hello(room);await b.hello(room);await b.act('ready',{ready:true});eq((await a.act('start')).ok,true);
 const av=await a.state(v=>v.status==='playing'),bv=await b.state(v=>v.status==='playing');
 eq([av.state.role,bv.state.role],['guide','runner']);
 ok(typeof av.state.maze==='string'&&av.state.maze.length===av.state.w*av.state.h&&av.state.exit>=0&&av.state.key>=0,'the guide has the whole maze');
 eq([bv.state.maze,bv.state.exit,bv.state.key],[null,null,null],'the runner does not');
 ok(Array.isArray(av.state.frame.g)&&av.state.frame.v===undefined,'guide frame: shadows, no window');
 eq(bv.state.frame.v.length,25,'runner frame: the 5×5 cells in sight only');
 ok(!JSON.stringify(bv).includes(av.state.maze),'the maze never reaches the runner');
 eq((await b.act('mark',{c:5})).status,403,'beacons are the guide’s');
 r=await a.act('mark',{c:5});eq([r.ok,r.result.marksLeft],[true,2]);
 eq((await b.act('chat',{text:'往哪走？'})).ok,true);
 const heard=await a.state(v=>v.state&&v.state.chat.some(x=>x.text==='往哪走？'&&x.s===1));ok(heard,'messages reach both');
 // Runner frames keep to the window while the game runs; then he walks through an open side of the start.
 const f=await b.next(m=>m.t==='f'&&m.d.p==='running',10000);ok(f.d.v.length===25&&f.d.g.every(c=>{const w=bv.state.w,x0=f.d.x%w,y0=Math.floor(f.d.x/w);return Math.abs(c%w-x0)<=2&&Math.abs(Math.floor(c/w)-y0)<=2;}),'only shadows in sight');
 const centre=parseInt(f.d.v[12],16),dir=centre&2?'e':'s';
 b.send({t:'in',q:1,k:{dir,tap:1}});await sleep(400);b.send({t:'in',q:2,k:{dir:null,tap:1}});
 const moved=await b.next(m=>m.t==='f'&&m.d.x!==f.d.x,5000);ok(moved.d.x===(dir==='e'?1:bv.state.w),'he walked one cell or more that way');
 const guideFrame=await a.next(m=>m.t==='f'&&m.d.x!==0,5000);ok(Array.isArray(guideFrame.d.g)&&guideFrame.d.v===undefined,'the guide follows him on the whole map');
 await a.act('leave');a.bye();b.bye();
 console.log('STONES MAZE HTTP PASS: '+count+' assertions; released scripts, gomoku turns/take-back/five, go and reversi against the computer, and a maze where the runner only ever receives the cells in sight.');
 process.exit(0);
})().catch(error=>{console.error(error);process.exit(1);});
