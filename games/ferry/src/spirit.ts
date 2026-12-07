import {progress} from "./growth";
export function spiritLevel(xp:number){return progress(xp,true).level}
export function grow(s: any, xp: number) {
  const old = s.max ?? 84;
  s.earned += xp;
  s.level = spiritLevel(s.base + s.earned);
  s.form =
    1 + Number(s.level >= 15) + Number(s.level >= 30) + Number(s.level >= 45);
  s.max = 84 + 4 * (s.level - 1);
  const oldMp=s.maxMp??24; s.maxMp=24+s.level-1; s.mp=Math.min(s.maxMp,(s.mp??24)+s.maxMp-oldMp);
  s.atk = 12 + s.level - 1;
  s.hp = Math.min(s.max, (s.hp ?? 84) + s.max - old);
}
export function createSpirit(owner: any) {
  const s = {
    base: owner.petXp,
    earned: 0,
    hp: 84,
    x: owner.x - 22,
    y: owner.y,
    dir: 1,
    target: null,
    engaged: new Set(),
    dead: false,
    cd: [0, 0],
    rest: 0,
    calm:3, healClock:0,
    anim: 0,
    shield: 0,
    inv: 0,
  };
  grow(s, 0);
  return s;
}
export function provoke(owner: any, e: any) {
  const s = owner.pet;
  if (!s || s.dead || !(e?.hp > 0)) return;
  s.calm=0;s.healClock=0;
  s.engaged.add(e);
  if (!s.target || s.target.hp <= 0) s.target = e;
}
export function killSpirit(s: any) {
  if (!s) return;
  s.earned = 0;
  grow(s, 0);
  s.hp = 0;
  s.dead = true;
  s.engaged.clear();
  s.target = null;
  s.echo = null;
}
export function hurtSpirit(owner: any, e: any, raw: number) {
  const s = owner.pet;
  if (!s || s.dead || s.inv > 0) return;
  provoke(owner, e);
  const used = Math.min(s.shield, raw);
  s.shield -= used;
  s.hp -= Math.max(0, raw - used);
  s.inv = 0.85;
  if (s.hp <= 0) killSpirit(s);
}
export function spiritTick(g: any, p: any, dt: number) {
  const s = p.pet;
  if (!s || s.dead || p.dead) return;
  s.cd = s.cd.map((v: number) => Math.max(0, v - dt));
  s.rest -= dt;
  s.anim = Math.max(0, s.anim - dt);
  s.inv = Math.max(0, s.inv - dt);
  if (Math.hypot(s.x - p.x, s.y - p.y) > 480) {
    s.engaged.clear();
    s.target = null;
    s.echo = null;
    s.calm=0;s.healClock=0;
    s.x = p.x;
    s.y = p.y;
    return;
  }
  if (s.target && (s.target.hp <= 0 || !g.enemies.includes(s.target)))
    s.target = null;
  for (const v of s.engaged)
    if (v.hp <= 0 || !g.enemies.includes(v)) s.engaged.delete(v);
  if (!s.target)
    s.target =
      [...s.engaged].sort(
        (a: any, b: any) => Math.abs(a.x - s.x) - Math.abs(b.x - s.x),
      )[0] ?? null;
  const wasCalm=s.calm;
  s.calm=s.target?0:Math.min(3,wasCalm+dt);
  const quietTime=s.target?0:Math.max(0,dt-Math.max(0,3-wasCalm));
  if(s.target||s.hp>=s.max)s.healClock=0;
  else {s.healClock+=quietTime;const amount=Math.floor((s.healClock+1e-9)/.05);
    s.hp=Math.min(s.max,s.hp+amount);s.healClock=Math.max(0,s.healClock-.05*amount);}
  s.mp=Math.min(s.maxMp,s.mp+dt+3*quietTime);
  const e = s.target,
    dest = e ? e.x : p.x - 42 * p.face,
    dy = e ? e.y : p.y;
  const dx = dest - s.x;
  if (Math.abs(dx) > 3) s.dir = Math.sign(dx);
  if (Math.abs(dx) > (e ? 26 : 12))
    s.x += Math.sign(dx) * Math.min(Math.abs(dx), dt * (e ? 157 : 196));
  s.y += Math.sign(dy - s.y) * Math.min(Math.abs(dy - s.y), dt * 180);
  if (g.lock) s.x = Math.max(g.lock.a + 4, Math.min(g.lock.b - 4, s.x));
  const hit = (range: number, power: number, area: boolean) => {
    const targets = area ? g.enemies : [s.target];
    for (const v of targets)
      if (
        v &&
        v.hp > 0 &&
        v.state !== "arrive" &&
        Math.hypot(v.x - s.x, v.y - s.y) < range
      ) {
        (v.assists ??= new Set()).add(p.id);
        g.hitEnemy(p, v, s.atk * power, true);
      }
    g.burst(s.x, s.y - 9, range, "#aade89", "ring");
    s.anim = 0.24;
  };
  if (s.echo) {
    s.echo.wait -= dt;
    if (s.echo.wait <= 0) {
      hit(s.echo.range, s.echo.power, s.echo.area);
      s.echo = null;
    }
  }
  if (
    !e ||
    e.hp <= 0 ||
    e.state === "arrive" ||
    s.rest > 0 ||
    Math.hypot(dx, dy - s.y) > 43
  )
    return;
  if (s.cd[0] <= 0 && s.mp>=6) {
    s.mp-=6;
    hit(s.form >= 3 ? 72 : 45, 1.5, s.form >= 3);
    s.shield = Math.round(s.atk * 0.9);
    if (s.form >= 3) {
      p.shield = Math.max(p.shield || 0, s.atk * 0.6);
      p.shieldTime = 3;
    }
    s.cd[0] = 8;
    s.rest = 0.72;
  } else if (s.form >= 2 && s.cd[1] <= 0 && s.mp>=9) {
    s.mp-=9;
    hit(61, 1.65, true);
    if (s.form === 4)
      s.echo = { wait: 0.23, range: 74, power: 1.05, area: true };
    s.cd[1] = 13;
    s.rest = 0.8;
  } else {
    hit(46, 1, false);
    if (s.form >= 3)
      s.echo = { wait: 0.18, range: 48, power: 0.65, area: false };
    s.rest = 0.78;
  }
}
