import {Ferry,keys} from './game';
export {saleValue,templates,statBlock} from './gear';
export {levelOf} from './game';
export {manaCost} from './skills';

// The same fixed-step combat engine runs solo and co-op. Only rectangle motion needs a headless body.
function simulationScene(){
  const bodies=new Set<any>();
  const add={zone(x:number,y:number,w:number,h:number){
    const body={center:{x,y},bottom:y+h/2,velocity:{x:0,y:0},allowGravity:true,
      reset(a:number,b:number){this.center={x:a,y:b};this.bottom=b+h/2},
      setVelocity(a:number,b:number){this.velocity={x:a,y:b}},
      setVelocityX(a:number){this.velocity.x=a},setVelocityY(b:number){this.velocity.y=b}};
    bodies.add(body); return {body,destroy(){bodies.delete(body)}};
  }};
  const world={update(_time:number,ms:number){const dt=ms/1000;for(const b of bodies){
    if(b.allowGravity)b.velocity.y+=780*dt;
    b.center.x+=b.velocity.x*dt;b.center.y+=b.velocity.y*dt;b.bottom+=b.velocity.y*dt;
  }},postUpdate(){}};
  return {add,physics:{add:{existing(){}},world}};
}
export function run(profiles:any[],chapter:number){
  const game=new Ferry(simulationScene() as any);
  game.readProfile=id=>profiles[id];
  game.styles=profiles.map(v=>v.style);
  const dirty=new Set<number>();
  game.save=p=>{dirty.add(p.id)};
  game.start(profiles.length,false,chapter);
  return {game,dirty};
}
export function applyKeys(game:Ferry,seat:number,held:number,edges:number){
  const map=keys[seat], codes=[map.left,map.right,map.up,map.down,map.jump,map.hit,...map.skills];
  codes.forEach((code,i)=>{
    const mask=1<<i;
    if(edges&mask){game.key(code,false);game.key(code,true)}
    game.key(code,Boolean(held&mask));
  });
}
const scalar=(o:any)=>Object.fromEntries(Object.entries(o).filter(([,v])=>v===null||['boolean','string','number'].includes(typeof v)));
export function frame(g:Ferry){
  return {...scalar(g),zone:g.zoneName(),goal:g.objective(),lock:g.lock,
    players:g.players.map(p=>{const {gold,...publicStats}=scalar(p);return {...publicStats,castPose:p.castPose,gear:p.gear,
      bag:p.bag.filter((v:any)=>Object.values(p.gear).includes(v.id)),pet:p.pet?scalar(p.pet):null}}),
    enemies:g.enemies.map(e=>({...scalar(e),burn:!!e.burn})), hazards:g.hazards.map(h=>({...scalar(h)})),drops:g.drops,
    remnants:g.remnants.map(f=>({...scalar(f),actor:scalar(f.actor)})),impacts:g.impacts,bursts:g.bursts,effects:g.effects,
    bolts:g.bolts.map(scalar),casts:g.casts.map(c=>({...scalar(c),track:{origin:c.track.origin,fx:c.track.fx},liveFx:c.liveFx}))};
}
export function saved(p:any){return {style:p.style,xp:p.base,cleared:p.cleared,wins:p.wins,bag:p.bag,reserve:p.reserve,gear:p.gear,petXp:p.petXp,gold:p.gold}}
