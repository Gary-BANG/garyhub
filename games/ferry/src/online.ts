import {ready} from './images';
import {paint} from './art';
import {run,frame,applyKeys,saved} from './authority';
import {mapPage,available,positionMap} from './map';
import {bagView,inspect,changeListing,resetBag,quoteSale,takeQuote} from './bag';
import {saleValue,templates,quality,total} from './gear';
import {jobs,techniques} from './route';
import {manaCost} from './skills';
const $=(id:string)=>document.getElementById(id)!;
const app=$('app'), overlay=$('overlay'),canvas=$('view') as HTMLCanvasElement,ctx=canvas.getContext('2d')!;
const roles=['单手剑士','双手剑士','法师','武者'];
let style=0,page=0,chapter=0,profile:any,market:any,level=1,room='',seat=0,seq=0,held=0,edges=0,mode='solo',screen='home',snapshot:any,stats:any,asking=false,loop=false,accountId=0;
let local:any=null,localSecond=3,localStamp=0,p2mask=0,p2edges=0;
let bagChoice='',paused=false,lastTime=0;
const bitCodes=['KeyA','KeyD','KeyW','KeyS','KeyK','KeyJ','KeyL','KeyU','KeyI','KeyO'];
const aliases=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Numpad2','Numpad1','Numpad3','Numpad4','Numpad5','Numpad6'];
const title=(msg:string)=>{$('note').textContent=msg};
const button=(id:string,label:string)=>'<button data-action="'+id+'">'+label+'</button>';
const panel=(html:string)=>'<article class="panel">'+html+'</article>';
async function api(action:string,params:any={}){return (window as any).Games.api.post('/api/hub/ferry',{action,style,room,page,...params})}
function assign(d:any){profile=d.profile;level=d.level;market=d.market??market;stats=d.stats??null}
function bagActor(){
 const sum=(k:any)=>profile.bag.filter((v:any)=>Object.values(profile.gear).includes(v.id)).reduce((n:number,v:any)=>n+total(v,jobs[style],k),0);
 const maxHp=[120,120,100,132][style]+[5,5,4,6][style]*(level-1)+sum('hp');
 const maxMp=[60,60,90,54][style]+[2,2,3,2][style]*(level-1)+sum('mp');
 return {...profile,id:seat,job:jobs[style],level,maxHp,maxMp,hp:maxHp,mp:maxMp,atk:[20,26,20,16][style]+2*(level-1)+sum('atk'),armor:[8,8,5,10][style]+Math.floor((level-1)/4)+sum('armor'),earned:0,...snapshot?.players?.[seat],bag:profile.bag,gear:profile.gear,...stats};
}
function show(){
 let html='';
 if(screen==='home')html=panel('<h1>雾灯邮路</h1><label>职业存档 <select id="role">'+roles.map((n,i)=>'<option value="'+i+'" '+(style===i?'selected':'')+'>'+n+'</option>').join('')+'</select></label><p>'+level+' 级 · '+profile.gold+' 铜币 · 已通关 '+profile.cleared+' 站</p><div class="actions">'+button('solo','单人出发')+button('host','创建双人房间')+button('bag','背包')+button('market','交易所')+'</div><p><label>同机 2P <select id="second">'+roles.map((n,i)=>'<option value="'+i+'" '+(i===localSecond?'selected':'')+'>'+n+'</option>').join('')+'</select></label> '+button('local','同机试招')+'</p><p><label>队友房间码 <input id="code" maxlength="8" autocomplete="off" size="9"></label> '+button('join','加入')+'</p>');
 if(screen==='map')html=mapPage(chapter,profile.cleared);
 if(screen==='wait')html=panel('<h2>等待队友</h2><p>把房间码发给队友</p><h1>'+room+'</h1>'+button('leave','离开房间'));
 if(screen==='pause')html=panel('<h2>暂停</h2><p>A / D 移动，W / S 爬梯，S 优先拾取，K 跳跃，J 普攻。</p><p>'+techniques[style].map((v,i)=>'LUIO'[i]+' '+v+' · '+manaCost(style,i+1,snapshot?.players[seat].level??level)+' 蓝').join('　')+'</p>'+button('resume','继续')+button('bag','背包'));
 if(screen==='other')html=panel('<h2>队友已暂停</h2>');
 if(screen==='end')html=panel('<h2>'+(snapshot?.state==='win'?'邮路通关':'挑战结束')+'</h2>'+button('leave','回到整备'));
 if(screen==='bag')html=bagView([bagActor()])+(profile.gear&&Object.values(profile.gear).includes(bagChoice)?button('unequip','卸下此件'): '');
 if(screen==='market'){
 const sellable=profile.bag.filter((v:any)=>!Object.values(profile.gear).includes(v.id));
 html=panel('<div class="market"><h2>交易所</h2><p>'+roles[style]+' · '+profile.gold+' 铜币</p><div><select id="item">'+sellable.map((v:any)=>'<option value="'+v.id+'">'+v.name+' · '+quality[v.q][0]+' · 底价 '+saleValue(v)+(v.traded?' · 转售':'')+'</option>').join('')+'</select> <input type="number" min="1" max="100000000" id="price" placeholder="售价" size="8"> '+button('list','上架')+'</div><p>交易所得装备再次上架时缴售价的 70%，向上取整。撤单不退税。</p><ol>'+market.rows.map((r:any)=>'<li><span>'+r.item.name+' · '+quality[r.item.q][0]+' · '+r.price+' 铜币</span>'+(r.own?(r.cancel?'<button data-action="cancel" data-id="'+r.id+'">撤单</button>':'本账号挂单'):'<button data-action="buy" data-id="'+r.id+'">购买</button>')+'</li>').join('')+'</ol>'+(!market.rows.length?'<p>暂无挂单</p>':'')+(page?button('prev','上一页'):'')+' 第 '+(page+1)+' 页 '+(market.more?button('next','下一页'):'')+button('home','返回整备')+'</div>');
 }
 overlay.className=html?'visible':'';overlay.innerHTML=html;if(screen==='map')positionMap(overlay);overlay.querySelectorAll<HTMLElement>('[data-color]').forEach(el=>el.style.setProperty('--q',el.dataset.color!));
 $('leave').hidden=!room;$('pause').hidden=!room;$('packs').hidden=screen==='wait';
}
async function home(){const d=await api('status');if(d.room){enter(d);return}assign(d);seat=0;snapshot=null;screen='home';show()}
function enter(d:any){room=d.room;seat=d.seat;style=d.style;seq=Date.now();held=edges=0;paused=false;accept(d);poll()}
function accept(d:any){
 if(d.waiting){if(screen!=='wait'||!overlay.textContent?.includes(room)){screen='wait';show()}return}
 snapshot=d.frame;if(snapshot.players.length===2&&!snapshot.lock && Math.abs(snapshot.players[0].x-snapshot.players[1].x)>480)snapshot.cam=Math.max(0,Math.min(3710,snapshot.players[seat].x-320));lastTime=performance.now();
 const next=['win','defeat'].includes(d.state)?'end':(screen==='bag'||paused)?screen:d.paused?'other':'play';
 if(next!==screen){screen=next;show();if(screen==='play')canvas.focus()}
}
async function poll(){
 if(loop)return;loop=true;
 try{while(room){const token=room,press=edges;edges=0;
   try{const d=await api('input',{seq:++seq,held,edges:press});if(room===token)accept(d)}
   catch(e:any){if(room!==token)break;if(e.status===410){room='';paused=false;await home();title(e.message);break}title('连接中断，正在重连');held=edges=0}
   await new Promise(r=>setTimeout(r,45));
 }}finally{loop=false}
}
async function action(a:string,b?:HTMLElement){
 if(a==='local'){
   localSecond=Number(($('second') as HTMLSelectElement).value);
   const guest={...profile,style:localSecond,bag:[],reserve:[],gear:{},petXp:null,gold:0};
   local=run([structuredClone(profile),guest],0);local.game.trialLevel=50;local.game.start(2,true,0);
   room='同机试招';held=edges=p2mask=p2edges=0;localStamp=0;screen='play';show();title('同机试招 · 2P 方向键、小键盘 1 / 2 / 3–6 · 练习独立于账号存档');return;
 }
 if(local&&a==='leave'){local=null;room='';paused=false;await home();return}
 if(local&&(a==='resume'||a==='pause')){paused=a==='pause'&&!paused;held=edges=p2mask=p2edges=0;screen=paused?'pause':'play';show();return}
 if(local&&a==='bag'){title('试招使用练习装备；返回整备后可管理职业背包');return}
 if(a==='home'){await home();return}
 if(a==='leave'){await api('leave');room='';paused=false;await home();return}
 if(a==='solo'||a==='host'){mode=a;chapter=Math.min(2,profile.cleared);screen='map';show();return}
 if(a==='pin'){chapter=Number(b!.dataset.i);show();return}
 if(a==='sail'||a==='join'){if(a==='sail'&&!available(chapter,profile.cleared))return;enter(await api(a==='join'?'join':mode,{chapter,code:($('code') as HTMLInputElement)?.value.trim()}));return}
 if(a==='market'){assign(await api('status'));screen='market';show();return}
 if(a==='prev'||a==='next'){page=Math.max(0,page+(a==='next'?1:-1));assign(await api('status'));show();return}
 if(['buy','list','cancel'].includes(a)){
   const params=a==='list'?{item:($('item') as HTMLSelectElement).value,price:Number(($('price') as HTMLInputElement).value)}:{listing:Number(b!.dataset.id)};
   if(a==='list'){const it=profile.bag.find((v:any)=>v.id===params.item);if(!it)throw Error('请选择待售装备');if(it.traded&&!confirm('本次上架立即缴税 '+Math.ceil(params.price!*7/10)+' 铜币，确认上架？'))return}
   assign(await api(a,params));show();return;
 }
 if(a==='pause'||a==='resume'){
   if(!room){await home();return}held=edges=0;paused=a==='pause'&&!paused;
   await api('pause',{on:paused});screen=paused?'pause':'play';show();return;
 }
 if(a==='bag'){
   if(screen==='bag'){await action('resume');return}
   if(room){held=edges=0;paused=true;await api('pause',{on:true});assign(await api('bag'))}
   else assign(await api('status'));
   resetBag();bagChoice='';screen='bag';show();return
 }
 if(a==='listing')changeListing(b!.dataset.value!);
 if(a==='inspect-bag'||a==='inspect-worn'){const key=b!.dataset.item!;inspect(a==='inspect-bag'?'bag':'worn',key);bagChoice=a==='inspect-worn'?profile.gear[key]:key}
 if(a==='equip'||a==='unequip')assign(await api('equip',{item:a==='equip'?b!.dataset.item:bagChoice}));
 if(a==='bulk'||a==='sell')quoteSale(bagActor(),a==='bulk');
 if(a==='cancel-sale')takeQuote();
 if(a==='confirm-sale')assign(await api('sell',{items:takeQuote()}));
 show();
}
function click(a:string,b?:HTMLElement){if(asking)return;asking=true;action(a,b).catch(e=>title(e.message)).finally(()=>asking=false)}
overlay.onclick=e=>{const b=(e.target as HTMLElement).closest<HTMLElement>('[data-action]');if(b)click(b.dataset.action!,b)};
overlay.onchange=async e=>{if((e.target as HTMLElement).id==='role'&&!asking){asking=true;overlay.inert=true;const previous=style,typed=($('code') as HTMLInputElement)?.value;style=Number((e.target as HTMLSelectElement).value);try{await home();if(typed&&$('code'))($('code') as HTMLInputElement).value=typed}catch(e:any){style=previous;show();title(e.message)}finally{overlay.inert=false;asking=false}}};
$('leave').onclick=()=>click('leave');$('packs').onclick=()=>click('bag');$('pause').onclick=()=>click(paused?'resume':'pause');
$('full').onclick=async()=>{try{if(document.fullscreenElement){await document.exitFullscreen()}else{await app.requestFullscreen();try{await (navigator as any).keyboard?.lock([...bitCodes,...aliases,'KeyP','KeyB'])}catch{}canvas.focus()}}catch{title('此浏览器未开放网页全屏，可用浏览器的全屏按钮。')}};
document.addEventListener('fullscreenchange',()=>{$('full').textContent=document.fullscreenElement?'退出全屏':'全屏';if(!document.fullscreenElement)(navigator as any).keyboard?.unlock()});
function key(e:KeyboardEvent,down:boolean){
 if(!room||['INPUT','SELECT','TEXTAREA'].includes((e.target as HTMLElement)?.tagName)||e.ctrlKey||e.metaKey||e.altKey)return;
 if(['KeyP','KeyB'].includes(e.code)){e.preventDefault();if(down&&!e.repeat)click(e.code==='KeyB'?'bag':paused?'resume':'pause');return}
 if(local&&aliases.includes(e.code)&&screen==='play'){const bit=1<<aliases.indexOf(e.code);e.preventDefault();if(down){if(!(p2mask&bit))p2edges|=bit;p2mask|=bit}else p2mask&=~bit;return}
 const n=Math.max(bitCodes.indexOf(e.code),aliases.indexOf(e.code));if(n<0||screen!=='play')return;
 e.preventDefault();if(down){if(!(held&(1<<n)))edges|=1<<n;held|=1<<n}else held&=~(1<<n);
}
window.addEventListener('keydown',e=>key(e,true));window.addEventListener('keyup',e=>key(e,false));
window.addEventListener('blur',()=>{held=edges=p2mask=p2edges=0});
['←','→','爬','拾','跳','攻','L','U','I','O'].forEach((v,i)=>{const b=document.createElement('button');b.textContent=v;$('touch').append(b);b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);held|=1<<i;edges|=1<<i};b.onlostpointercapture=()=>{held&=~(1<<i)}});
function draw(t:number){
 if(local&&!paused){if(!localStamp)localStamp=t;localStamp=Math.max(t-150,localStamp);
   if(t-localStamp>=1000/60){applyKeys(local.game,0,held,edges);applyKeys(local.game,1,p2mask,p2edges);edges=p2edges=0}
   while(t-localStamp>=1000/60){local.game.tick(1/60);localStamp+=1000/60}
   snapshot=frame(local.game);lastTime=t;if(['win','defeat'].includes(snapshot.state)&&screen!=='end'){screen='end';show()}
 }else if(local)localStamp=t;
 if(snapshot)paint(ctx,{...snapshot,zoneName:()=>snapshot.zone,objective:()=>snapshot.goal},snapshot.time+Math.min(.08,(t-lastTime)/1000));else paint(ctx,{menu:true,styles:[style],cam:0,selected:0},t/1000);requestAnimationFrame(draw)}
Promise.all([ready,(window as any).Games.account()]).then(async([_,me])=>{accountId=me.id;await home();requestAnimationFrame(draw)}).catch(e=>title(e.message));
