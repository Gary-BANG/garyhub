'use strict';
const http=require('node:http'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs');
const CAL=process.env.CHECK_CALENDAR||'http://calendar-check:3000',LAB=process.env.CHECK_LAB||'http://lab-check:3000',ORIGIN='https://games.garyhub.uk';
function raw(base,path,method='GET',headers={},data){
 return new Promise((resolve,reject)=>{const req=http.request(new URL(path,base),{method,headers},res=>{let chunks=[];res.on('data',c=>chunks.push(c));res.on('end',()=>{const buf=Buffer.concat(chunks);resolve({status:res.statusCode,h:res.headers,buf,json:()=>JSON.parse(buf)})})});req.on('error',reject);req.end(data?JSON.stringify(data):undefined)});
}
async function login(name,ip){
 let r=await raw(CAL,'/api/csrf'),token=r.json().token,cookie=r.h['set-cookie'][0].split(';')[0];
 r=await raw(CAL,'/api/login','POST',{cookie,origin:'https://calendar.garyhub.uk','x-csrf-token':token,'content-type':'application/json','x-forwarded-for':ip},{username:'check_'+name,password:'Synthetic-Only-2026!'});
 assert.equal(r.status,200,'synthetic login '+name);cookie=r.h['set-cookie'][0].split(';')[0];
 token=(await raw(CAL,'/api/csrf','GET',{cookie})).json().token;
 const uid=(await raw(CAL,'/api/me','GET',{cookie})).json().user.id;
 return {cookie,uid,call:(action,body={},extra={})=>raw(LAB,'/api/hub/ferry','POST',{host:'games.garyhub.uk',cookie,origin:ORIGIN,'x-csrf-token':token,'x-forwarded-for':ip,'content-type':'application/json',...extra},{accountId:uid,action,style:0,...body})};
}
async function main(){
 const h={host:'games.garyhub.uk'},a=await login('alice','192.0.2.219'),b=await login('bob','192.0.2.220');
 assert.equal((await raw(LAB,'/ferry/','GET',h)).status,302);
 const config=JSON.parse(fs.readFileSync(process.env.FERRY_RELEASE_CONFIG||require('node:path').join(__dirname,'asset-checks.json')));
 for(const v of [...config.games_asset_checksums,...config.games_page_checksums].filter(v=>v.route.startsWith('/ferry/'))){
 const r=await raw(LAB,v.route,'GET',{...h,cookie:a.cookie});assert.equal(r.status,200);assert.equal(crypto.createHash('sha256').update(r.buf).digest('hex'),v.sha256)}
 assert.equal((await a.call('status',{}, {'x-csrf-token':'bad'})).status,403);
 assert.equal((await a.call('status',{}, {origin:'https://invalid.example'})).status,403);
 assert.equal((await a.call('status',{accountId:b.uid})).status,409);
 await a.call('leave');await b.call('leave');
 const solo=(await a.call('solo',{chapter:0})).json();assert.equal(solo.frame.players.length,1);await a.call('leave');
 const room=(await a.call('host',{chapter:0})).json().room;assert.match(room,/^[A-F0-9]{8}$/);
 const joined=(await b.call('join',{style:3,code:room})).json();assert.equal(joined.seat,1);assert.equal(joined.frame.players[1].job,'武者');
 const bag=(await b.call('bag',{room})).json();assert.equal(bag.profile.style,3);
 assert.equal((await b.call('input',{room:'BAD'})).status,410);
 await b.call('leave');console.log('PASS ferry: login, protected HTML, public assets, CSRF, origin, account, solo and two seats');
}
module.exports={raw,login,main};if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1});
