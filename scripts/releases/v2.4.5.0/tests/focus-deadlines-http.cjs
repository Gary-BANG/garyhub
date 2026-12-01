'use strict';
// Real HTTP checks for v2.4.5.0 on both services: the focus timer page (public, released hashes, guests allowed) and its
// records through the Tools proxy (login, origin and CSRF gates, idempotent ids, owner-only removal, Study Hub courses
// beside the summary, the homepage "today" focus line), and course deadlines on Calendar: the page, login, origin and
// CSRF gates, and every address that must never be fetched (http, private and reserved addresses, this site's own hosts,
// credentials, other ports). No address is fetched for real: the isolated network has no Internet.
const assert=require('node:assert/strict'),http=require('node:http'),crypto=require('node:crypto');
const config=require('./asset-checks.json');
const CAL=process.env.CHECK_CALENDAR||'http://calendar-check:3000',LAB=process.env.CHECK_LAB||'http://lab-check:3000',VERSION=process.env.CHECK_VERSION;
let count=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);count++;};const ok=(v,m)=>{assert.ok(v,m);count++;};
const sha=data=>crypto.createHash('sha256').update(data).digest('hex');
function raw(base,path,{method='GET',host,cookie,headers={},body}={}){
 return new Promise((resolve,reject)=>{const url=new URL(base);
  const req=http.request({hostname:url.hostname,port:url.port,path,method,agent:false,headers:{...(host?{host}:{}),...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{}),...headers}},res=>{const chunks=[];res.on('data',c=>chunks.push(c));res.on('end',()=>{const data=Buffer.concat(chunks),text=data.toString('utf8');resolve({status:res.statusCode,headers:res.headers,data,text,json:()=>JSON.parse(text)});});});
  req.on('error',reject);req.end(body);});
}
async function login(name,ip){
 let cookie='';const take=r=>{const v=r.headers.getSetCookie();if(v.length)cookie=v.map(x=>x.split(';')[0]).join('; ');};
 let r=await fetch(CAL+'/api/csrf',{headers:{'x-forwarded-for':ip}});take(r);const {token}=await r.json();
 r=await fetch(CAL+'/api/login',{method:'POST',headers:{'x-forwarded-for':ip,cookie,origin:'https://calendar.garyhub.uk','x-csrf-token':token,'content-type':'application/json'},body:JSON.stringify({username:'check_'+name,password:'Synthetic-Only-2026!'})});
 if(r.status!==200)throw Error('login '+name+' '+r.status);take(r);
 const me=(await (await fetch(CAL+'/api/me',{headers:{cookie}})).json()).user;
 // Through the Tools proxy, as the focus page does it.
 const tools=async(path,body,{origin='https://tools.garyhub.uk',csrf=true}={})=>{const t=csrf?(await raw(LAB,'/api/csrf',{host:'tools.garyhub.uk',cookie})).json().token:'';
  return raw(LAB,path,{host:'tools.garyhub.uk',cookie,method:body?'POST':'GET',headers:body?{origin,...(csrf?{'x-csrf-token':t}:{})}:{},body:body?JSON.stringify(body):undefined});};
 // Directly on Calendar, as the deadlines page does it.
 const cal=async(path,method='GET',body,{origin='https://calendar.garyhub.uk'}={})=>{const t=(await raw(CAL,'/api/csrf',{cookie})).json().token;
  return raw(CAL,path,{cookie,method,headers:method==='GET'?{}:{origin,'x-csrf-token':t},body:body?JSON.stringify(body):undefined});};
 return {cookie,me,tools,cal};
}
(async()=>{
 assert.match(VERSION,/^\d+\.\d+\.\d+\.\d+$/);
 // Released files: the focus page and its scripts on Tools, the deadlines page on Calendar, the Study Hub panel.
 for(const [base,host,route,marker] of [[LAB,'tools.garyhub.uk','/focus/index.html','/focus/focus.js?v='+VERSION],[LAB,'tools.garyhub.uk','/focus/focus.js','/api/hub/focus/sessions'],
   [LAB,'tools.garyhub.uk','/focus/sound.js','window.FocusSound'],[LAB,'tools.garyhub.uk','/focus/focus.css','fx-breathe'],[LAB,'tools.garyhub.uk','/academic/focus-week.js','/api/hub/focus'],
   [CAL,null,'/deadlines/index.html','/deadlines/deadlines.js?v='+VERSION],[CAL,null,'/deadlines/deadlines.js','/api/course-feeds/preview'],[CAL,null,'/deadlines/deadlines.css','.dl-feed']]){
  const asset=config.asset_checksums.find(a=>a.route===route&&a.host===(host||'calendar.garyhub.uk'));ok(asset,'checked asset '+route);
  const r=await raw(base,route+(route.endsWith('.html')?'':'?v='+VERSION),{host});eq(r.status,200,route);eq(sha(r.data),asset.sha256,route);ok(r.text.includes(marker),'released code '+route);
 }
 let r=await raw(LAB,'/focus',{host:'tools.garyhub.uk'});eq([r.status,r.headers.location],[302,'/focus/'],'the focus page address');
 eq((await raw(LAB,'/focus/',{host:'tools.garyhub.uk'})).status,200,'guests may use the timer');
 const toolsPage=(await raw(LAB,'/',{host:'tools.garyhub.uk'})).text;ok(toolsPage.includes('<li data-tool="focus" data-guest><a class="tool-link" href="/focus/">'),'the tools desk lists the timer');
 for(const base of [CAL,LAB])ok((await raw(base,'/tools-catalog.js',{host:base===LAB?'tools.garyhub.uk':undefined})).text.includes("id:'focus'"),'catalogue on '+base);
 ok((await raw(CAL,'/')).text.includes('href="/deadlines/"'),'Calendar links to course deadlines');
 // Guests: every new API needs a session.
 for(const host of ['tools.garyhub.uk','garyhub.uk'])eq((await raw(LAB,'/api/hub/focus',{host})).status,401,'guest focus via '+host);
 // A guest has no page token, so the CSRF gate answers first.
 eq((await raw(LAB,'/api/hub/focus/sessions',{host:'tools.garyhub.uk',method:'POST',headers:{origin:'https://tools.garyhub.uk'},body:'{}'})).status,403,'guest save');
 for(const path of ['/api/hub/focus','/api/course-feeds'])eq((await raw(CAL,path)).status,401,'guest '+path);
 const alice=await login('alice','192.0.2.245'),bob=await login('bob','192.0.2.249');
 // The summary through the proxy, with Study Hub courses and the choices beside it.
 let s=(await alice.tools('/api/hub/focus')).json();
 eq(s.accountId,alice.me.id);ok(Array.isArray(s.courses)&&Array.isArray(s.choices.tasks)&&Array.isArray(s.choices.todos),'courses and choices');
 eq(s.week.days.length,7);ok(/^\d{4}-\d\d-\d\d$/.test(s.weekStart),'week start');
 const before=s.today.seconds,id=crypto.randomUUID(),started=new Date(Date.now()-26*60_000).toISOString();
 const record={accountId:alice.me.id,id,startedAt:started,seconds:25*60,completed:true,target:{kind:'course',key:'c-check',label:'ECE 470'}};
 eq((await alice.tools('/api/hub/focus/sessions',record,{origin:'https://evil.example'})).status,403,'origin gate');
 eq((await alice.tools('/api/hub/focus/sessions',record,{csrf:false})).status,403,'CSRF gate');
 eq((await alice.tools('/api/hub/focus/sessions',{...record,accountId:bob.me.id})).status,409,'account gate');
 for(const bad of [{seconds:30},{seconds:5*3600},{startedAt:new Date(Date.now()+3600_000).toISOString()},{startedAt:'yesterday'},{id:'not-a-uuid'},{target:{kind:'task',key:'',label:'x'}}])
  eq((await alice.tools('/api/hub/focus/sessions',{...record,...bad})).status,400,'refused '+JSON.stringify(bad));
 r=await alice.tools('/api/hub/focus/sessions',record);eq(r.status,201);s=r.json();
 eq(s.today.seconds,before+1500);ok(s.week.targets.some(x=>x.kind==='course'&&x.key==='c-check'&&x.seconds>=1500),'the week by course');
 r=await alice.tools('/api/hub/focus/sessions',record);eq([r.status,r.json().repeat,r.json().today.seconds],[200,true,before+1500],'a resend counts once');
 eq((await bob.tools('/api/hub/focus/sessions',{...record,accountId:bob.me.id})).status,409,'another account cannot reuse the id');
 ok(!(await bob.tools('/api/hub/focus')).json().week.targets.some(x=>x.key==='c-check'),'records are per account');
 const today=(await raw(LAB,'/api/hub/today',{host:'garyhub.uk',cookie:alice.cookie})).json();ok(today.focus&&today.focus.today>=1500&&today.focus.week>=1500,'homepage today has the focus time');
 eq((await bob.tools('/api/hub/focus/sessions/'+id+'/remove',{accountId:bob.me.id})).status,404,'not someone else’s record');
 r=await alice.tools('/api/hub/focus/sessions/'+id+'/remove',{accountId:alice.me.id});eq(r.status,200);eq(r.json().today.seconds,before);
 // Course deadlines: the page and the empty list, and the addresses that are never fetched.
 const listed=(await alice.cal('/api/course-feeds')).json();eq([listed.accountId,listed.limits.feeds],[alice.me.id,5]);ok(Array.isArray(listed.feeds));
 eq((await alice.cal('/api/course-feeds/preview','POST',{accountId:alice.me.id,url:'https://canvas.example.edu/feed.ics'},{origin:'https://evil.example'})).status,403,'origin gate');
 eq((await alice.cal('/api/course-feeds/preview','POST',{accountId:bob.me.id,url:'https://canvas.example.edu/feed.ics'})).status,409,'account gate');
 for(const url of ['http://canvas.example.edu/feed.ics','https://127.0.0.1/a.ics','https://10.1.2.3/a.ics','https://169.254.169.254/latest','https://[::1]/a.ics','https://192.0.2.10/a.ics',
   'https://localhost/a.ics','https://calendar.garyhub.uk/feed/abc.ics','https://evil.garyhub.uk/a.ics','https://calendar-check/a.ics','https://user:pw@canvas.example.edu/a.ics',
   'https://canvas.example.edu:8443/a.ics','webcal://192.168.1.10/a.ics','ftp://canvas.example.edu/a.ics','',' '])
  eq((await alice.cal('/api/course-feeds/preview','POST',{accountId:alice.me.id,url})).status,400,'never fetched: '+url);
 eq((await alice.cal('/api/course-feeds','POST',{accountId:alice.me.id,url:'https://10.0.0.5/a.ics',name:'x'})).status,400,'cannot be saved either');
 eq((await alice.cal('/api/course-feeds/nope/sync','POST',{accountId:alice.me.id})).status,404,'unknown source');
 // The new tool may be pinned (the fixed list of tools grew by one).
 r=await alice.cal('/api/hub/preferences','PUT',{accountId:alice.me.id,set:{'tools.pinned':['focus','study']}});eq(r.status,200,'pin the focus timer');
 await alice.cal('/api/hub/preferences','PUT',{accountId:alice.me.id,set:{'tools.pinned':null}});
 console.log('FOCUS DEADLINES HTTP PASS: '+count+' assertions; released pages and scripts, guest timer, focus records through the proxy (gates, idempotent ids, per account, removal, today line), course deadline gates and every refused address, the new tool in the catalogue and preferences.');
 process.exit(0);
})().catch(error=>{console.error(error);process.exit(1);});
