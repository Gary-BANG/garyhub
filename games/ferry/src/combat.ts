import {rewardHit} from "./skills";
// Times are fractions of the full animation. Hit positions use world pixels.
type Beat = [number, number, number, number?]; // time, attack multiplier, reach, direction (0 both, -1 back)
function patterns(p: any): Beat[] {
  if(p.skill)return [];
  if(p.style===0)return [[.34,[1.22,1,1.05][p.combo],54]];
  if(p.style===1)return [[.47,p.combo%2?1.13:1.32,78]];
  if(p.style===3)return [[.31,[.9,1,1.05,1.35][p.combo],[42,42,46,46][p.combo]]];
  return [];
}
export function combatTick(g: any, p: any) {
  const phase = 1 - p.swing / p.swingTime,
    slot = p.skill,
    style = p.style;
  for (const [i, [when, mult, reach, direction = 1]] of patterns(p).entries()) {
    if (phase < when || p.hitIds.has(i)) continue;
    p.hitIds.add(i);
    g.sound("swing");
    const color = ["#ffdca2", "#ffc57e", "#a8e8ff", "#ff986c"][style];
    const center=p.x;
    if(style!==0)g.burst(center,p.y-20,reach,color,style===3?"fist":"sweep",0,p.face*direction);
    let landed = false;
    for (const e of g.enemies) {
      const dx = (e.x - center) * p.face,
        vertical = p.y - e.y;
      if (
        e.hp <= 0 ||
        e.state === "arrive" ||
        Math.abs(dx) > reach + (e.kind === "boss" ? 15 : 0) ||
        (direction !== 0 && dx * direction < -7) ||
        vertical < -(e.kind === "boss" ? 82 : 49) ||
        vertical > (style === 3 && slot === 2 ? 89 : 52)
      )
        continue;
      landed = true;
      const light = !["mini", "boss", "lost"].includes(e.kind);
      const scale =
        style === 3 && slot === 4 && p.level >= 100 && g.weak(e) ? 1.2 : 1;
      g.hitEnemy(p, e, p.atk * mult * scale);

      if (slot && light)
        e.stagger = Math.max(e.stagger || 0, style === 1 ? 0.32 : 0.16);
      if (light && style === 3 && slot === 2)
        e.y = i ? g.ground : g.ground - 21;
      if (light && g.lock)
        e.x = Math.max(
          g.lock.a + 8,
          Math.min(g.lock.b - 8, e.x + p.face * (style === 3 ? 2 : 4)),
        );
    }
    if (landed) {
      rewardHit(p);
      g.freezeFrames = Math.max(g.freezeFrames, slot || style === 1 ? 4 : 2);
      g.shake = slot || style === 1 ? 0.12 : 0.06;
      g.sound(slot ? "heavyHit" : "hit");
    }
  }
}
export function boltTick(g: any, dt: number) {
  for (const b of g.bolts) {
    const step = Math.min(b.remaining, 320 * dt);
    b.x += step * b.dx;
    b.remaining -= step;
    if (b.p.dead) {
      b.remaining = 0;
      continue;
    }
    const hit = g.enemies.find(
      (e: any) =>
        e.hp > 0 &&
        e.state !== "arrive" &&
        Math.abs(e.x - b.x) < (e.kind === "boss" ? 31 : 17) &&
        Math.abs(e.y - 25 - b.y) < (e.kind === "boss" ? 55 : 30),
    );
    if (!hit) continue;
    g.hitEnemy(b.p,hit,b.atk??b.p.atk);
    rewardHit(b.p);
    g.burst(b.x,b.y,13,"#8be1ff","ring");
    b.remaining = 0;
  }
  g.bolts = g.bolts.filter((b: any) => b.remaining > 0);
}
