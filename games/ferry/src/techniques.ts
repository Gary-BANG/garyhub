import {rewardHit,enhanced} from "./skills";
import {martialPlan} from "./martial";
import { choreography } from "./choreography";
const B = 32, scale = B / 58;
const active = (e: any) => e.hp > 0 && e.state !== "arrive";
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (n: number) => (n = clamp(n, 0, 1), n * n * (3 - 2 * n));
const distance = (a: any, b: any) => Math.hypot(a.x - b.x, a.y - b.y);
const timing = [[.60, 1.13], [1.05, 1.05], [1.02, 1.24], [1.4, 2.56], [1.43, 2.04], [1.17, 1.17], [.89, .96], [1.08, 2.83], [.59, .59], [.60, .60], [.78, .78], [.76, .86], [.76, .76]];
export function startTechnique(g: any, p: any, slot: number) {
    const martial=p.style===3;
    const i=martial?12+slot:p.style===2?8+slot:p.style*4+slot-1;
    const up=enhanced(p.level,slot);
    if(martial && slot===4){
        p.ironUntil=g.time+5;
        p.ironCounters=up?new Map():null;
    }
    const plan=martial?martialPlan(slot,up,p.ironUntil>g.time?1.3:1):choreography[i][Number(up)];
    const duration=martial?plan.duration:timing[i][Number(up)];
    const intended = i === 1 ? (up ? 6 : 4.5) : i === 10 ? 4 : 0;
    const travel = intended ? Math.abs(limits(g, p, p.x + p.face * intended * B) - p.x) / B : 0;
    const track = intended ? { ...plan, fx: plan.fx.map((f: any) => f.k === "backsweep" ? { ...f, x: plan.origin + travel * 58, w: travel * .4 * 58 } : ["blink", "thrustline"].includes(f.k) ? { ...f, end: plan.origin + travel * 58 } : f) } : plan;
    const cast = { p, i, up, x: p.x, y: p.y, dir: p.face, atk: p.atk, age: 0, track, duration,
        span: Math.max(duration, ...track.fx.map((f: any) => f.t + f.len), i === 12 ? (up ? 2.75 : 2.15) : 0, i === 11 ? 1.45 : 0, i === 10 ? 1.24 : 0),
        manaBeats:new Set<string>(), beat:"contact", travel, lastTip: 0, hit: new Set<string>(), liveFx: [], chains: [[], []], segments: [], stars: [], bursted: false, round: 0 };
    g.casts.push(cast);
    p.activeCast = cast;
    p.castPose = { pose: track.keys.find((k: any) => k.t >= 0)?.p || 0, flip: 1 };
    p.swing = p.swingTime = duration;
    p.rest = duration + (slot === 3 && p.style === 0 ? 0 : .07);
    p.restSince = g.time + duration;
}
function limits(g: any, p: any, x: number) {
    const others = g.players.filter((q: any) => q !== p && !q.dead);
    let a = g.lock?.a ?? 0, b = g.lock?.b ?? (g.awaitExit ? 4350 : [140, 1140, 2160, 3220][g.stage] + 90);
    for (const q of g.lock ? others : []) {
        a = Math.max(a, q.x - 540);
        b = Math.min(b, q.x + 540);
    }
    return clamp(x, a, b);
}
function pose(g: any, c: any) {
    const p = c.p, keys = c.track.keys;
    let a = keys[0], b = keys[keys.length - 1];
    for (const k of keys) {
        if (k.t <= c.age)
            a = k;
        else {
            b = k;
            break;
        }
    }
    const u = smooth((c.age - a.t) / (b.t - a.t || 1)), x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u;
    p.castPose = { pose: a.p, flip: a.dir, time: c.age };
    // Committed travel stops at the same arena and co-op limits as normal walking.
    const body = p.zone.body;
    if (c.i === 0 || c.i === 1 || c.i === 4 || c.i === 5 || c.i === 10 || c.i>=13) {
        const lift = (c.i === 0 || c.i===14) && c.up ? Math.max(0, z) * scale : 0;
        g.setPos(p, limits(g, p, c.x + c.dir * x * scale), c.y - lift);
        body.setVelocity(0, 0);
    }
}
function displace(g: any, c: any, e: any, dx = 0, up = 0, root = 0, landing = 0) {
    const light = !["boss", "mini", "lost"].includes(e.kind);
    if (dx && light) {
        e.shove = (e.shove || 0) + dx * B;
        e.shoveTime = .20;
    }
    if (up && light) {
        e.airborne = { from: e.y, height: up * B, start: g.time, end: g.time + .46, landing };
    }
    if (root)
        e.stagger = Math.max(e.stagger || 0, root);
}
export function interruptEnemy(g: any, e: any) {
    if (e.hp <= 0)
        return;
    if (e.state === "warn" || e.state === "active") {
        g.hazards = g.hazards.filter((h: any) => h.source !== e || h.delay <= 0);
        e.state = "rest";
        e.timer = .38;
        e.hit.clear();
    }
    e.stagger = Math.max(e.stagger || 0, .23);
}
export function wound(g: any, e: any) {
    if (!(e.woundUntil > g.time))
        e.woundCount = 0;
    e.woundUntil = g.time + 5;
}
function strike(g: any, c: any, e: any, m: number, beat=c.beat) {
    const before = e.hp;
    g.hitEnemy(c.p, e, c.atk * m);
    if(e.hp<before && !c.manaBeats.has(beat)){
        c.manaBeats.add(beat);
        rewardHit(c.p);
    }
    if (c.lastSound === undefined || g.time - c.lastSound >= .065) {
        g.sound(m >= 1.8 ? "heavyHit" : "hit");
        c.lastSound = g.time;
    }
    if ((c.i < 9 || c.i>=13) && m > 0) {
        g.freezeFrames = Math.max(g.freezeFrames, m >= 2 ? 3 : 1);
        g.shake = Math.max(g.shake, m >= 2 ? .10 : .04);
    }
    return Math.max(0, before - Math.max(0, e.hp));
}
function near(g: any, x: number, y: number, r: number) { return g.enemies.filter((e: any) => active(e) && Math.hypot(e.x - x, e.y - y) <= r); }
function box(g: any, c: any, from: number, to: number, y: number, high = 1.75) {
    const a = Math.min(from, to) * B - 4, b = Math.max(from, to) * B + 4;
    return g.enemies.filter((e: any) => { const d = (e.x - c.x) * c.dir; return active(e) && d >= a && d <= b && Math.abs(e.y - y) <= high * B; });
}
function local(c: any, e: any) { return { x: c.track.origin + (e.x - c.x) * c.dir / scale, y: 308 + (e.y - c.y) / scale }; }
function fx(c: any, k: string, len: number, args: any) { c.liveFx.push({ k, t: c.age, len, ...args }); }
function ignite(g: any, c: any, e: any) {
    if (e.hp <= 0)
        return;
    const old = e.burn;
    e.burn = { p: c.p, atk: c.atk, m: c.up ? .45 : .35, until: g.time + (c.up ? 4 : 3), next: old && old.until > g.time ? old.next : g.time + 1 };
}
function intersect(a: any, b: any, c: any, d: any) {
    const rx = b.x - a.x, ry = b.y - a.y, sx = d.x - c.x, sy = d.y - c.y, det = rx * sy - ry * sx;
    if (Math.abs(det) < .001) {
        if (Math.abs((c.x - a.x) * ry - (c.y - a.y) * rx) > 1 || !Math.hypot(rx, ry))
            return;
        const den = rx * rx + ry * ry, t = ((c.x - a.x) * rx + (c.y - a.y) * ry) / den, u = ((d.x - a.x) * rx + (d.y - a.y) * ry) / den;
        const lo = Math.max(0, Math.min(t, u)), hi = Math.min(1, Math.max(t, u));
        if (hi - lo < .06)
            return;
        return { x: a.x + rx * (lo + hi) / 2, y: a.y + ry * (lo + hi) / 2 };
    }
    const u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / det, t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / det;
    if (t > .02 && t < .98 && u > .02 && u < .98)
        return { x: a.x + rx * t, y: a.y + ry * t };
}
function lightning(g: any, c: any, stream: number, step: number) {
    const chain = c.chains[stream];
    if (chain.length !== step)
        return;
    const a = step ? chain[step - 1] : { x: c.x, y: c.y };
    const candidates = g.enemies.filter((e: any) => active(e) && !chain.includes(e) && (step || (e.x - a.x) * c.dir >= 0) && distance(e, a) <= B * (step ? 2 : 7)).sort((x: any, y: any) => distance(x, a) - distance(y, a));
    const e = candidates[stream && step === 1 && candidates.length > 1 ? 1 : 0];
    if (!e)
        return;
    chain.push(e);
    const b = { x: e.x, y: e.y }, start = { x: a.x, y: a.y };
    fx(c, "lightning", .19, { start: local(c, start), endPoint: local(c, b), stream });
    strike(g, c, e, 1.5);
    displace(g, c, e, 0, 0, .5);
    if (!c.bursted) {
        for (const s of c.segments) {
            if (s.stream === stream || c.age - s.t > .19)
                continue;
            const cross = intersect(start, b, s.a, s.b);
            if (cross) {
                c.bursted = true;
                fx(c, "cloud", .64, { x: local(c, cross).x, r: 3 * 58 });
                for (const v of near(g, cross.x, cross.y, 3 * B)) {
                    strike(g, c, v, 3.25,"cloud");
                    displace(g, c, v, 0, 0, 1);
                }
                break;
            }
        }
    }
    c.segments.push({ stream, t: c.age, a: start, b });
}
function updateCast(g: any, c: any, dt: number) {
    const p = c.p, prev = c.age;
    c.age += dt;
    // Crossing tests with an event key keep an impact unique even on exact 60 Hz boundaries.
    const at = (key: string, t: number, run: () => void) => { if (c.age + 1e-9 >= t && !c.hit.has(key)) {
        c.hit.add(key);
        c.beat=key;
        run();
    } };
    const front = (a: number, b: number) => box(g, c, a, b, c.y);
    const multi = (list: any[], m: number, dx = 0, dy = 0, stun = 0) => { for (const e of list) {
        strike(g, c, e, m);
        displace(g, c, e, dx * c.dir, dy, stun);
    } };
    if (p.activeCast === c) {
        pose(g, c);
        if (c.age >= c.duration) {
            p.activeCast = null;
            p.castPose = null;
            p.swing = 0;
            if (c.i === 1)
                p.face = -c.dir;
        }
    }
    const u = c.up;
    switch (c.i) {
        case 0:
            if (c.age >= .19 && prev <= .44) {
                const reach = 3 * (.2 + .8 * smooth((c.age - .15) / (.44 * .58)));
                for (const e of front(0, reach)) {
                    const key = "moon" + e.id;
                    if (c.hit.has(key))
                        continue;
                    c.hit.add(key);
                    multi([e], 1.95, u ? .65 : .35, u ? .70 : .30);
                }
            }
            if (u)
                at("down", .79, () => multi(front(1, 4.35), 1.60, 1.50, .30, .65));
            break;
        case 1: {
            const actual = (p.x - c.x) * c.dir / B;
            if (c.age >= .18 && prev <= .49)
                for (const e of front(Math.max(0, c.lastTip - .35), Math.min(c.travel, Math.max(0, actual + .35)))) {
                    const k = "pierce" + e.id;
                    if (c.hit.has(k))
                        continue;
                    c.hit.add(k);
                    strike(g, c, e, 1.75);
                    displace(g, c, e, c.dir * (u ? .55 : .25));
                    if (u)
                        e.vulnerableUntil = g.time + 3;
                }
            c.lastTip = actual;
            at("return", .72, () => { for (const e of front(actual * .6, actual)) {
                strike(g, c, e, 2);
                interruptEnemy(g, e);
            } });
            break;
        }
        case 2:
            [.18, .35, .52, .70, ...(u ? [.91] : [])].forEach((t, j) => at("stab" + j, t, () => { for (const e of front(0, u ? 2.3 : 1.7)) {
                strike(g, c, e, [1.4, 1.65, 1.85, 2, 2.5][j]);
                if (j === 3)
                    wound(g, e);
            } }));
            break;
        case 3:
            for (let j = 0; j < 9; j++)
                at("arc" + j, .18 + j * .095, () => multi(near(g, c.x, c.y, 2.2 * B), 2.4));
            at("scatter", 1.12, () => { for (const e of near(g, c.x, c.y, 3 * B))
                displace(g, c, e, (Math.sign(e.x - c.x) || c.dir) * 3.25, .45); });
            if (u)
                at("sword", 2.23, () => { multi(front(0, 5.85), 4.5, .25, 0, 1); p.toughUntil = g.time + 7.5; });
            break;
        case 4:
            for (let j = 0; j < (u ? 5 : 3); j++)
                at("turn" + j, .27 + j * .28, () => multi(near(g, p.x, p.y, B * (u ? 2.15 : 1.65)), 1.8));
            break;
        case 5:
            if (c.age >= .25 && prev <= .77)
                for (const e of near(g, p.x, p.y, 1 * B)) {
                    const k = "rush" + e.id;
                    if (c.hit.has(k))
                        continue;
                    c.hit.add(k);
                    strike(g, c, e, 1.45);
                    displace(g, c, e, c.dir * 2, .22);
                }
            if (u)
                at("tough", .77, () => p.toughUntil = g.time + 4);
            break;
        case 6:
            (u ? [1.55, 1.75, 1.95, 2.3] : [1.55, 1.55, 2]).forEach((m, j) => at("ridge" + j, .33 + j * .13, () => { for (const e of front(.86 + j * 1.2, 2.14 + j * 1.2)) {
                strike(g, c, e, m);
                interruptEnemy(g, e);
                displace(g, c, e, c.dir * .20, .86 + j * .10, 0, u ? .75 : 0);
            } }));
            break;
        case 7:
            at("tough", .30, () => p.toughUntil = g.time + 5);
            (u ? [.32, .97] : [.32]).forEach((t, j) => {
                for (let k = 0; k < 4; k++)
                    at("wave" + j + "-" + k, t + .03 + (u ? k * .058 : 0), () => {
                        for (const e of front(-4, 4)) {
                            const n = Math.min(3, Math.floor(Math.abs(e.x - c.x) / B));
                            const key = "wave" + j + "e" + e.id;
                            if (n !== k || c.hit.has(key))
                                continue;
                            c.hit.add(key);
                            strike(g, c, e, 2.4,"earthWave"+j);
                            displace(g, c, e, (Math.sign(e.x - c.x) || 1) * .07, u ? 1.3 : .9, 1);
                        }
                    });
            });
            for (const [j, t] of (u ? [.32, .97] : [.32]).entries()) {
                const f = (c.age - t - .06) / .72;
                if (f < .5 || f > 1)
                    continue;
                const n = u ? 20 : 10;
                for (let i = 0; i < n; i++) {
                    const x = c.x + c.dir * (((i + .5) / n * 2 - 1) * 4 * B + Math.sin(i * 3) * 23 * scale * f);
                    const y = c.y - (10 + (50 + 50 * (Math.sin(i * 4) * .5 + .5)) * Math.sin(Math.PI * f)) * scale;
                    for (const e of near(g, x, y + 18, 13)) {
                        const key = "wave" + j + "e" + e.id;
                        if (c.hit.has(key))
                            continue;
                        c.hit.add(key);
                        strike(g, c, e, 2.4,"earthWave"+j);
                        displace(g, c, e, 0, .16, 1);
                    }
                }
            }
            if (u)
                at("mountain", 2.44, () => { for (const e of front(.8, 3.85)) {
                    strike(g, c, e, 5);
                    displace(g, c, e, c.dir * .3, .5, 1.5);
                    wound(g, e);
                } });
            break;
        case 13:case 14:case 15:case 16:
            for(const [j,beat] of c.track.beats.entries())at("martial"+j,beat.t,()=>{
                const move=beat.move;
                const offset=(p.x-c.x)*c.dir/B;
                const both=move==="sweep"||move==="driveSweep"||move==="flurry";
                const reach=move==="flurry"?1.85:move==="follow"?1.9:move==="hammer"?2:move==="giant"?1.5:1.65;
                const elevated=move==="hammer"||move==="side"?3.3:1.8;
                const victims=box(g,c,offset+(both?-reach:move==="hammer"?-.85:0),offset+reach,c.y,elevated);
                fx(c,move==="giant"?"giantFist":"martialHit",move==="giant"?.29:.18,
                    {x:local(c,p).x,y:local(c,p).y,move,j,dir:p.castPose?.flip??1});
                for(const e of victims){
                    strike(g,c,e,beat.power);
                    const outward=Math.sign(e.x-p.x)||c.dir;
                    if(move==="sweep")displace(g,c,e,outward*.22,.48);
                    if(move==="upper")displace(g,c,e,c.dir*.18,.80);
                    if(move==="side")displace(g,c,e,c.dir*1.12,1.62,0,.50);
                    if(move==="hammer"){
                        if(e.airborne){e.airborne=null;e.shove=0;e.shoveTime=0;e.y=g.ground}
                        displace(g,c,e,0,0,1.5);
                    }
                    if(move==="whip"||move==="driveSweep")displace(g,c,e,c.dir*.50);
                    if(move==="pushKick")displace(g,c,e,c.dir*3.5,.84,2);
                    if(move==="giant")displace(g,c,e,0,0,2.5);
                }
            });
            break;
        case 8:
            at("staff", .19, () => { multi(front(0, 1.45), .25, .25); g.bolts.push({ p, x: p.x + p.face * 13, y: p.y - 26, dx: p.face, remaining: 235, fire: false, atk: c.atk }); });
            break;
        case 9: {
            if(c.fireDone || c.age<.19)break;
            const d=5*clamp((c.age-.19)/.62,0,1);
            const contacts=front(c.lastTip,d).sort((a,b)=>(a.x-b.x)*c.dir || a.id-b.id);
            let stopX=c.x+c.dir*5*B;
            for(const e of contacts){
                if(c.firstFire===e.id)continue;
                if(c.firstFire===undefined){
                    c.firstFire=e.id;
                    strike(g,c,e,1,"pass");
                    if(u)ignite(g,c,e);
                }else{
                    stopX=e.x;c.fireDone=true;break;
                }
            }
            c.lastTip=d;
            if(c.fireDone || d>=5){
                c.fireDone=true;
                fx(c,"fireboom",.40,{x:local(c,{x:stopX,y:c.y}).x,r:116});
                for(const e of near(g,stopX,c.y,2*B)){
                    strike(g,c,e,1.35,"explosion");
                    ignite(g,c,e);
                }
            }
            break;
        }
        case 10:
            at("prism", .87, () => {
                for (const e of near(g, c.x, c.y, (u ? 2 : 1.5) * B)) {
                    const burning = e.burn?.until >= g.time;
                    strike(g, c, e, u ? 1.9 : 1.7);
                    if (burning) {
                        delete e.burn;
                        e.chillUntil = 0;
                        strike(g, c, e, 6);
                        fx(c, "reaction", .36, { x: local(c, e).x });
                    }
                    else
                        e.chillUntil = g.time + 5;
                }
            });
            break;
        case 11:
            for (let s = 0; s < (u ? 2 : 1); s++)
                for (let n = 0; n < 5; n++)
                    at("chain" + s + "-" + n, .24 + .12 * (s + n), () => lightning(g, c, s, n));
            break;
        case 12: {
            const lampX = c.x + c.dir * 3.92 * B;
            for (let j = 0; j < (u ? 20 : 14); j++)
                at("star" + j, .38 + .1 * (j + 1), () => {
                    const foes = g.enemies.filter(active).filter((e: any) => Math.abs(e.x - lampX) <= 7 * B && Math.abs(e.y - c.y) < 5 * B).sort((a: any, b: any) => a.id - b.id);
                    const e = foes.length ? foes[c.round++ % foes.length] : null, pos = e ?? { x: lampX, y: c.y };
                    const f = { k: "fallstar", t: c.age, len: .23, x: c.track.origin + 3.92 * 58, endPoint: local(c, pos), j };
                    c.liveFx.push(f);
                    c.stars.push({ e, pos: { x: pos.x, y: pos.y }, f, done: false });
                });
            for (const star of c.stars) {
                if (star.done)
                    continue;
                if (star.e && active(star.e))
                    star.pos = { x: star.e.x, y: star.e.y };
                star.f.endPoint = local(c, star.pos);
                if (c.age - star.f.t + .00001 < .23)
                    continue;
                star.done = true;
                for (const e of near(g, star.pos.x, star.pos.y, .25 * B)) {
                    const damage = strike(g, c, e, 1.4,"fallstar"+star.f.j);
                    displace(g, c, e, 0, 0, .5);
                    if (u) {
                        p.hp = Math.min(p.maxHp, p.hp + damage * .4);
                        p.mp = Math.min(p.maxMp, p.mp + damage * .1);
                    }
                }
            }
            break;
        }
    }
}
export function techniquesTick(g: any, dt: number) {
    for (const c of g.casts)
        if (!c.p.dead && !c.cancelled)
            updateCast(g, c, dt);
    g.casts = g.casts.filter((c: any) => !c.p.dead && !c.cancelled && c.age < c.span + .15);
    for (const e of g.enemies) {
        const b = e.burn;
        if (!b)
            continue;
        if (b.p.dead || e.hp <= 0) {
            delete e.burn;
            continue;
        }
        if (g.time + 1e-8 >= b.next && b.next <= b.until + 1e-8) {
            g.hitEnemy(b.p, e, b.atk * b.m);
            b.next += 1;
        }
        if (g.time >= b.until)
            delete e.burn;
    }
}
export function controlEnemy(g: any, e: any, dt: number) {
    if (e.shoveTime > 0) {
        const f = Math.min(1, dt / e.shoveTime), step = e.shove * f;
        e.x = clamp(e.x + step, g.lock?.a ?? 0, g.lock?.b ?? 4350);
        e.shove -= step;
        e.shoveTime -= dt;
    }
    if (!e.airborne)
        return false;
    const a = e.airborne, t = clamp((g.time - a.start) / (a.end - a.start), 0, 1);
    e.y = a.from + (g.ground - a.from) * t - a.height * 4 * t * (1 - t);
    if (t >= 1) {
        e.airborne = null;
        e.stagger = Math.max(e.stagger || 0, a.landing);
        return false;
    }
    e.stagger = Math.max(0, (e.stagger || 0) - dt);
    e.flash = Math.max(0, e.flash - dt);
    return true;
}
export function cancelCast(p: any) {
    if (p.activeCast) {
        p.activeCast.cancelled = true;
        p.activeCast = null;
        p.castPose = null;
        p.swing = 0;
    }
}
