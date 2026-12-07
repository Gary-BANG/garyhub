const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { pipeline } = require('node:stream');
const { createAccessStore } = require('./access-store.cjs');
const { createConnections } = require('./access-connection.cjs');
const auth = require('./public/auth-redirect.js');
const ROOT = path.join(__dirname, 'public');
const DATA = process.env.LAB_DATA_DIR || '/data';
const CALENDAR = process.env.CALENDAR_URL || 'http://calendar-app:3000';
const ORIGIN = process.env.PUBLIC_ORIGIN || 'https://lab.garyhub.uk';
const TRUSTED = new Set(['https://garyhub.uk','https://tools.garyhub.uk','https://lab.garyhub.uk','https://calendar.garyhub.uk','https://games.garyhub.uk']);
const LIMIT = 24 * 1024 * 1024;
fs.mkdirSync(DATA, {recursive:true, mode:0o700});
const access = createAccessStore(DATA);
const connections=createConnections(access,process.env.ACCESS_RUNTIME_FILE||'/access-runtime/status.json',process.env.ACCESS_SUB_ORIGIN||ORIGIN);
function json(res, status, value) { res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}); res.end(JSON.stringify(value)); }
async function calendar(req, route, method='GET', body, timeout=10000) {
  return fetch(CALENDAR + route, {method, redirect:'manual', signal:AbortSignal.timeout(timeout), headers:{
    cookie:req.headers.cookie || '', 'content-type':'application/json',
    'x-forwarded-proto':'https', origin:req.headers.origin||'', 'x-forwarded-for':(req.headers['x-forwarded-for']||req.socket.remoteAddress||'').split(',').at(-1).trim(), 'x-csrf-token':req.headers['x-csrf-token'] || ''
  }, body});
}
async function identity(req) {
  const r = await calendar(req, '/api/me');
  if (r.status === 401 || r.status === 403) return null;
  if (!r.ok) throw Error('Identity service unavailable');
  const {user} = await r.json();
  if (!user || !Number.isSafeInteger(user.id) || user.id < 1) throw Error('Invalid identity');
  if(fs.existsSync(path.join(DATA,'.deleting-user-'+user.id)))return null;
  if(user.mustChangePassword)throw Object.assign(Error('请先修改临时密码'),{status:428});
  return user;
}
async function body(req) {
  const maxSize=req.url.startsWith('/api/hub/site-navigator')||req.url.startsWith('/api/lab/distribution')||req.url.startsWith('/api/access/')||req.url.startsWith('/api/hub/totp')||req.url.startsWith('/api/password-reset/')?8192:req.url.startsWith('/api/assistant/')?16384:LIMIT;
  let size=0; const chunks=[];
  for await (const chunk of req) { size+=chunk.length; if(size>maxSize) { const e=Error('Payload too large'); e.status=413; throw e; } chunks.push(chunk); }
  try {return JSON.parse(Buffer.concat(chunks).toString());} catch {const e=Error('Invalid JSON');e.status=400;throw e;}
}
async function validCsrf(req) {
  const csrf=await calendar(req,'/api/csrf');
  if(!csrf.ok) throw Error('CSRF service unavailable');
  const token=(await csrf.json()).token;
  const supplied=req.headers['x-csrf-token'];
  return typeof token==='string' && typeof supplied==='string' && /^[0-9a-f]{64}$/.test(token) && /^[0-9a-f]{64}$/.test(supplied) && crypto.timingSafeEqual(Buffer.from(token,'hex'),Buffer.from(supplied,'hex'));
}
function storeUrl() {
  try {const configured=access.settings().storeUrl;const url=new URL(configured===undefined?process.env.ACCESS_STORE_URL:configured);return url.protocol==='https:'?url.href:null;} catch {return null;}
}
const mime={'.mp3':'audio/mpeg','.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff','.zip':'application/zip','.md':'text/plain; charset=utf-8','.webmanifest':'application/manifest+json'};
const academic = require('./academic.cjs').createAcademic({DATA,identity,validCsrf,calendar,json});
const profileHandler=require("./homepage-privacy.cjs").createProfile({calendar,json});
const cleanup=require('./user-cleanup.cjs').createCleanup({DATA,CALENDAR,access,identity,validCsrf,calendar,json,body,runtimeFile:process.env.ACCESS_RUNTIME_FILE||'/access-runtime/status.json'});
const distribution=require('./lab-distribution.cjs').createDistribution({DATA,ROOT,identity,validCsrf,calendar,json,body});
const monitor=require('./server-monitor.cjs').createMonitor({identity,calendar,json});
const readingProxy=require('./reading-proxy.cjs').createReadingProxy({calendar,json});
const hubExtras=require('./hub-extras.cjs').createExtras({DATA,identity,calendar,json});
const games=require('./games-host.cjs').createGamesHost({identity,json,auth,calendarUrl:CALENDAR});
const server = http.createServer(async (req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Referrer-Policy','same-origin');
  try {
    const url=new URL(req.url, 'http://localhost');
    const host=(req.headers.host||'').split(':')[0];
    const publicOrigin=['garyhub.uk','tools.garyhub.uk','lab.garyhub.uk'].includes(host)?'https://'+host:'https://tools.garyhub.uk';
    const redirectLogin=target=>{res.writeHead(302,{Location:auth.loginUrl(target,publicOrigin),'Cache-Control':'no-store'});res.end();};
    // The Elsewhere host only serves its own static page; other hosts never expose /sites/.
    if(host==='sites.garyhub.uk'){
      const page=url.pathname==='/'?'/index.html':url.pathname;
      if(!['GET','HEAD'].includes(req.method)||!/^\/(index\.html|sites\.(css|js)|favicon\.svg|thumbs\/[a-z0-9-]+\.webp)$/.test(page))return json(res,404,{message:'Not found'});
      res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
      url.pathname='/sites'+page;
    }else if(/^\/sites(\/|$)/i.test(url.pathname))return json(res,404,{message:'Not found'});
    if(await games(req,res,url,host))return;
    if(['/login','/login/','/login.html'].includes(url.pathname))return redirectLogin(url.searchParams.get('next')||(host==='garyhub.uk'?'/':'/lab/'));

    if(await hubExtras(req,res,url))return;
    if(await readingProxy(req,res,url))return;
    if(await monitor(req,res,url))return;
    if(await profileHandler(req,res,url))return;
    if(await cleanup(req,res,url))return;
    if(await distribution(req,res,url))return;
    if(await academic(req,res,url))return;
    if(['/grades','/grades/','/study','/study/'].includes(url.pathname))url.pathname='/academic/index.html';
    url.pathname=decodeURIComponent(url.pathname);
    if(url.pathname==='/health') return json(res,200,{ok:true,service:'garyhub-lab',version:1,accessVersion:2,hubVersion:"2.4.6.0"});
    if(url.pathname.startsWith('/sub/')) {
      if(req.method!=='GET') return json(res,405,{message:'Method not allowed'});
      const sub=connections.subscription(url.pathname.slice(5));
      if(!sub)return json(res,404,{message:'订阅不可用、未开通或已到期'});
      res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','profile-update-interval':'1',...(sub.expires?{'subscription-userinfo':`expire=${sub.expires}`}:{})});
      return res.end(sub.body);
    }
    if(url.pathname.startsWith('/api/')) {
      res.setHeader('Cache-Control','no-store');
      if(!['GET','HEAD'].includes(req.method) && !TRUSTED.has(req.headers.origin)) return json(res,403,{message:'Origin check failed'});
      if(url.pathname==='/api/hub/academics' && req.method==='GET') {
        const upstream=await calendar(req,'/api/hub/profile-access');
        if(!upstream.ok)return json(res,upstream.status,{allowed:false});
        if(!(await upstream.json()).allowed.includes('academics'))return json(res,200,{allowed:false});
        const p=JSON.parse(fs.readFileSync(path.join(__dirname,'profile-private.json'),'utf8'));
        return json(res,200,{allowed:true,gpa:p.gpa,rank:p.rank});
      }
      const profileRoute=/^\/api\/hub\/(?:profile-access|profile-unlock|profile-lock|admin\/profile-privacy|admin\/profile-revoke)$/.test(url.pathname);
      const hubRoute=/^\/api\/hub\/(?:me|preferences|notifications(?:\/\d+\/read|\/(?:read-all|delete-all))?|notify(?:\/devices\/\d+\/remove|\/feed)?|games(?:\/[1-9]\d{0,8}(?:\/(?:decline|cancel|choose|open|offer|answer|reveal|honor))?)?|play|ferry|focus\/sessions(?:\/[0-9a-f-]{36}\/remove)?|admin\/users(?:\/\d+\/(?:academics|status|reset-password|deletion-preview|tier|stock-vip))?)$/.test(url.pathname);
      const registrationRoute=/^\/api\/admin\/register-requests(?:\/\d+\/(?:approve|reject))?$/.test(url.pathname);
      const totpRoute=/^\/api\/hub\/totp(?:\/codes|\/[0-9a-f-]{36}(?:\/reveal|\/grants(?:\/[1-9][0-9]*)?)?)?$/.test(url.pathname);
      const siteRoute=/^\/api\/hub\/site-navigator(?:\/(?:edit|remove|permission))?$/.test(url.pathname);
      if(hubRoute||registrationRoute||profileRoute||totpRoute||siteRoute){
        if(!(totpRoute?['GET','POST','PUT','DELETE']:['GET','POST','PUT']).includes(req.method))return json(res,405,{message:'Method not allowed'});
        const payload=req.method==='GET'?undefined:JSON.stringify(await body(req));
        const upstream=await calendar(req,url.pathname+url.search,req.method,payload);
        const cookies=upstream.headers.getSetCookie();if(cookies.length)res.setHeader('Set-Cookie',cookies);
        return json(res,upstream.status,await upstream.json());
      }
      // The companion assistant lives in Calendar; a model reply may take several rounds, so chat waits longer.
      if(/^\/api\/assistant\/(?:status|chat|memory\/clear|actions\/[0-9a-f-]{36}\/(?:confirm|cancel)|admin\/(?:settings|test|calls|errors))$/.test(url.pathname)){
        if(!['GET','POST','PUT'].includes(req.method))return json(res,405,{message:'Method not allowed'});
        const payload=req.method==='GET'?undefined:JSON.stringify(await body(req));
        const slow=['/api/assistant/chat','/api/assistant/admin/test'].includes(url.pathname);
        const upstream=await calendar(req,url.pathname+(req.method==='GET'?url.search:''),req.method,payload,slow?130000:10000);
        return json(res,upstream.status,await upstream.json());
      }
      if(/^\/api\/password-reset\/(request|verify|complete)$/.test(url.pathname)&&req.method==='POST'){
        const payload=JSON.stringify(await body(req));const upstream=await calendar(req,url.pathname,'POST',payload);
        return json(res,upstream.status,await upstream.json());
      }
      if(url.pathname==='/api/music/selected'&&req.method==='GET'){const upstream=await calendar(req,url.pathname);return json(res,upstream.status,await upstream.json());}
      const allowed={'/api/csrf':'GET','/api/me':'GET','/api/login':'POST','/api/logout':'POST'};
      if(allowed[url.pathname]===req.method) {
        const payload=req.method==='POST'?JSON.stringify(await body(req)):undefined;
        const upstream=await calendar(req,url.pathname,req.method,payload);
        const cookies=upstream.headers.getSetCookie();
        if(cookies.length) res.setHeader('Set-Cookie',cookies);
        return json(res,upstream.status,await upstream.json());
      }
      if(url.pathname.startsWith('/api/access/')) {
        const user=await identity(req);
        if(!user) return json(res,401,{message:'请使用 Calendar 账号登录'});
        if(url.pathname==='/api/access/status' && req.method==='GET') return json(res,200,{user:{id:user.id,username:user.username,role:user.role},grant:connections.status(user.id),storeUrl:storeUrl(),syncHealthy:connections.healthy()});
        if(url.pathname==='/api/access/redeem' && req.method==='POST') {
          if(!await validCsrf(req)) return json(res,403,{message:'请刷新登录校验后重试'});
          const input=await body(req);
          access.redeem(user.id,input.code);
          return json(res,200,{grant:connections.status(user.id)});
        }
        if(url.pathname==='/api/access/rotate'&&req.method==='POST') {
          if(!await validCsrf(req))return json(res,403,{message:'请刷新登录校验后重试'});
          access.rotate(user.id);return json(res,200,{ok:true});
        }
        if(['/api/access/admin/grants','/api/access/admin/revoke','/api/access/admin/settings'].includes(url.pathname)) {
          if(user.role!=='admin')return json(res,403,{message:'需要管理员权限'});
          if(req.method==='GET'&&url.pathname.endsWith('/grants'))return json(res,200,{grants:access.listGrants()});
          if(req.method==='GET'&&url.pathname.endsWith('/settings'))return json(res,200,{storeUrl:storeUrl()});
          if(req.method!=='POST')return json(res,405,{message:'Method not allowed'});
          if(!await validCsrf(req))return json(res,403,{message:'请刷新登录校验后重试'});
          const input=await body(req);
          if(url.pathname.endsWith('/revoke'))access.revoke(user.id,input.userId);
          else if(url.pathname.endsWith('/settings'))access.setStore(user.id,input.storeUrl);
          else return json(res,405,{message:'Method not allowed'});
          return json(res,200,{ok:true});
        }
        if(url.pathname==='/api/access/admin/codes' && ['GET','POST'].includes(req.method)) {
          if(user.role!=='admin') return json(res,403,{message:'需要管理员权限'});
          if(req.method==='GET') return json(res,200,{codes:access.listCodes()});
          if(!await validCsrf(req)) return json(res,403,{message:'请刷新登录校验后重试'});
          const input=await body(req);
          return json(res,201,{codes:access.createCodes(user.id,input.duration,input.count)});
        }
        return json(res,404,{message:'Not found'});
      }
      if(url.pathname!=='/api/lab/state' || !['GET','PUT'].includes(req.method)) return json(res,404,{message:'Not found'});
      const user=await identity(req);
      if(!user) return json(res,401,{message:'请重新登录；未保存的代码仍留在本机。'});
      const file=path.join(DATA,`user-${user.id}.json`);
      const current=()=>fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{revision:0,state:null};
      if(req.method==='GET') return json(res,200,{...current(),user});
      if(!await validCsrf(req)) return json(res,403,{message:'请刷新登录校验后重试'});
      const input=await body(req);
      if(input.accountId!==user.id)return json(res,409,{message:'当前登录账号已变化，请先导出本机备份，再重新加载页面'});
      if(!Number.isSafeInteger(input.revision)||input.revision<0||!input.state||!Array.isArray(input.state.custom)||!Array.isArray(input.state.instances)||!Array.isArray(input.state.history)||!input.state.images||typeof input.state.images!=='object') return json(res,400,{message:'Invalid workspace'});
      // Synchronous compare + durable replace keeps a single process's writes serialized.
      if(fs.existsSync(path.join(DATA,'.deleting-user-'+user.id)))return json(res,409,{message:'账号正在删除'});
      const old=current();
      if(input.revision!==old.revision) return json(res,409,{message:'另一页面或设备已更新进度。请先导出本机备份，再重新加载云端。'});
      const next={revision:old.revision+1,state:input.state,updatedAt:new Date().toISOString()};
      const tmp=file+'.tmp'; const fd=fs.openSync(tmp,'w',0o600);
      try {fs.writeFileSync(fd,JSON.stringify(next));fs.fsyncSync(fd);} finally {fs.closeSync(fd);}
      fs.renameSync(tmp,file);
      return json(res,200,{revision:next.revision,updatedAt:next.updatedAt});
    }
    if(!['GET','HEAD'].includes(req.method)) return json(res,405,{message:'Method not allowed'});
    if(['/useful/site-navigator','/useful/site-navigator/','/useful/site-navigator/index.html'].includes(url.pathname)){
      if(url.pathname.endsWith('site-navigator')){res.writeHead(302,{Location:url.pathname+'/'+url.search});return res.end();}
      res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline' blob: data:; style-src 'self' 'unsafe-inline' blob: data:; img-src 'self' blob: data:; font-src 'self' blob: data:; frame-src blob: about:; worker-src 'self' blob:; connect-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'");
    }
    // v2.4.5.0: the focus timer works for guests too; only saving its records needs a sign-in.
    if(url.pathname==='/focus'){res.writeHead(302,{Location:'/focus/'+url.search});return res.end();}
    if(/^\/useful\/(image-eraser|markdown-viewer|pdf-gray)(?:\/|\/index.html)?$/.test(url.pathname)){
      // These three tools work on files inside the browser and store nothing, so guests may use them (v2.4.1.3).
      if(!url.pathname.endsWith('/')&&!url.pathname.endsWith('.html')){res.writeHead(302,{Location:url.pathname+'/'});return res.end();}
      res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:; connect-src 'self'; media-src 'self' https://*.r2.cloudflarestorage.com; object-src 'none'; base-uri 'none'");
    }
    if(['/totp','/totp/','/totp/index.html'].includes(url.pathname)){if(!await identity(req)){return redirectLogin(url.pathname+url.search);}if(url.pathname==='/totp'){res.writeHead(302,{Location:'/totp/'});return res.end();}}
    if(url.pathname==='/lab' || url.pathname==='/lab/' || url.pathname==='/lab/index.html' || url.pathname==='/access' || url.pathname==='/access/' || url.pathname==='/access/index.html') {
      if(!await identity(req)) {return redirectLogin(url.pathname+url.search);}
      if(url.pathname==='/lab') {res.writeHead(302,{Location:'/lab/'});return res.end();}
      if(url.pathname==='/access') {res.writeHead(302,{Location:'/access/'});return res.end();}
    }
    if(url.pathname.startsWith('/server-monitor')){const user=await identity(req);if(!user)return redirectLogin('/server-monitor/');if(user.role!=='admin')return json(res,403,{message:'需要管理员权限'});if(url.pathname==='/server-monitor'){res.writeHead(302,{Location:'/server-monitor/'});return res.end();}}
    if(host!=='garyhub.uk'&&['/personalize','/personalize/','/personalize/index.html'].includes(url.pathname)){
      if(!await identity(req))return redirectLogin('https://tools.garyhub.uk/personalize/'+url.search);
      if(url.pathname==='/personalize'){res.writeHead(302,{Location:'/personalize/'+url.search});return res.end();}
    }
    if(['/ai-logs','/ai-logs/','/ai-logs/index.html'].includes(url.pathname)){const user=await identity(req);if(!user)return redirectLogin('/ai-logs/'+url.search);if(user.role!=='admin')return json(res,403,{message:'需要管理员权限'});if(url.pathname==='/ai-logs'){res.writeHead(302,{Location:'/ai-logs/'});return res.end();}}
    if(url.pathname==='/admin/' || url.pathname==='/admin' || url.pathname==='/admin.html' || url.pathname==='/admin/index.html') {
      const user=await identity(req);
      if(!user){return redirectLogin('/admin/'+url.search);}
      if(user.role!=='admin')return json(res,403,{message:'需要管理员权限'});
    }
    const isHome=(req.headers.host||'').split(':')[0]==='garyhub.uk';
    // The developer profile page lives on the homepage host only; its content comes from /api/hub/developer-profile.
    if(!isHome&&/^\/developer(?:\/|$)/i.test(url.pathname))return json(res,404,{message:'Not found'});
    if(isHome&&url.pathname==='/developer'){res.writeHead(302,{Location:'/developer/'+url.search,'Cache-Control':'no-store'});return res.end();}
    // The homepage host serves its own page assets plus the companion bundle and the public tool catalogue it reads.
    if(isHome&&!/^\/companion\/[\w.\/-]+$/.test(url.pathname)&&!['/','/index.html','/developer/','/developer/index.html','/developer/developer.css','/developer/developer.js','/home/site.css','/home/home.css','/home/cosmos.js','/home/site.js','/home/today.js','/developer/public-card.json','/hub-prefs.js','/brand.css','/hub-nav.js','/hub-search.js','/hub-search.css','/manifest.webmanifest','/favicon.svg','/icons/icon-192.png','/icons/icon-512.png','/icons/icon-maskable-512.png','/icons/apple-touch-icon.png','/tools-catalog.js','/hub-account.js','/auth-redirect.js','/hub-account.css','/profile-privacy.js','/profile-privacy.css','/login.html','/login.js','/password-reset.js','/password-reset.css','/hub.css','/ambient-music.js','/ambient-music.css','/ambient.mp3','/i18n/dictionary.js','/i18n/i18n.js','/i18n/i18n.css'].includes(url.pathname))return json(res,404,{message:'Not found'});
    let name=decodeURIComponent(url.pathname); if(name.endsWith('/')) name+='index.html';
    if(isHome&&name==='/index.html')name='/homepage.html';
    if(['/admin','/admin/','/admin/index.html'].includes(name))name='/admin.html';
    const file=path.resolve(ROOT,'.'+name);
    if(!file.startsWith(ROOT+path.sep)) return json(res,404,{message:'Not found'});
    const stat=fs.statSync(file); if(!stat.isFile()) return json(res,404,{message:'Not found'});
    res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Length':stat.size,'Cache-Control':name.includes('/vendor/')||(name.startsWith('/companion/')||name.startsWith('/sites/'))&&url.searchParams.has('v')?'public, max-age=86400':'no-store'});
    if(req.method==='HEAD')return res.end();
    pipeline(fs.createReadStream(file),res,()=>{});
  } catch(e) {if(e.status===428&&!req.url.startsWith('/api/')){res.writeHead(302,{Location:'https://calendar.garyhub.uk/change-password/','Cache-Control':'no-store'});return res.end();}if(!res.headersSent)json(res,e.code==='ENOENT'?404:e.status||503,{message:e.code==='ENOENT'?'Not found':e.status?e.message:'服务暂时不可用，请稍后重试。'});else res.destroy();}
});
server.on('upgrade',games.upgrade);
server.listen(Number(process.env.PORT||3000),'0.0.0.0');

