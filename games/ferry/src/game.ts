import {startTechnique,techniquesTick,controlEnemy,cancelCast,wound} from "./techniques";
import {progress,levelStart} from "./growth";
import {
  routes,
  jobs,
  techniques,
  encounterWave,
  expandWave,
  enemyStats,
} from "./route";
import { combatTick, boltTick } from "./combat";
import {
  createSpirit,
  spiritTick,
  grow,
  killSpirit,
  provoke,
  hurtSpirit,
} from "./spirit";
import { capacity, gearChance, saleValue, unequipped } from "./gear";
import {
  templates,
  rollItem,
  total,
  restoreInventory,
  type Item,
  type Stat,
} from "./gear";
import { cooldowns, manaCost } from "./skills";
import Phaser from "phaser";
import { ground, routeDecks } from "./art";

export const keys = [
  {
    left: "KeyA",
    right: "KeyD",
    up: "KeyW",
    down: "KeyS",
    jump: "KeyK",
    hit: "KeyJ",
    skills: ["KeyL", "KeyU", "KeyI", "KeyO"],
  },
  {
    left: "ArrowLeft",
    right: "ArrowRight",
    up: "ArrowUp",
    down: "ArrowDown",
    jump: "Numpad2",
    hit: "Numpad1",
    skills: ["Numpad3", "Numpad4", "Numpad5", "Numpad6"],
  },
];
const stages = [
  { name: "木桩坡", a: 140, b: 960 },
  { name: "晾网台", a: 1140, b: 2010 },
  { name: "翻船舱", a: 2160, b: 3020 },
  { name: "旧码头", a: 3220, b: 4200 },
];
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
export function levelOf(xp: number) {
  return progress(xp).level;
}
export function profile(id: number) {
  try {
    const raw = JSON.parse(
      localStorage.getItem("wudeng.ferry.v1." + id) || "{}",
    );
    return {
      xp: Math.max(0, Number(raw.xp) || 0),
      ...restoreInventory(raw),
      wins: Number(raw.wins) || 0,
      gold: Math.max(0, Math.floor(Number(raw.gold) || 0)),
      cleared: Math.max(0, Math.min(3, raw.cleared ?? (raw.wins > 0 ? 1 : 0))),
      petXp: typeof raw.petXp === "number" ? Math.max(0, raw.petXp) : null,
      style: [0, 1, 2, 3].includes(raw.style) ? raw.style : 0,
    };
  } catch {
    return {
      xp: 0,
      bag: [],
      reserve: [],
      gear: {},
      wins: 0,
      gold: 0,
      cleared: 0,
      petXp: null,
      style: 0,
    };
  }
}
export class Ferry {
  chapter = 0;
  selected = 0;
  styles = [0, 0];
  bring = [true, true];
  deployed = [false, false];
  wildWave = -1;
  wildDefeated = false;
  ground = ground;
  bolts: any[] = [];
  casts:any[]=[];
  bursts: any[] = [];
  get route() {
    return routes[this.chapter];
  }
  players: any[] = [];
  enemies: any[] = [];
  hazards: any[] = [];
  drops: any[] = [];
  effects: any[] = [];
  held = new Set<string>();
  pressed = new Set<string>();
  lastTap = new Map<string, number>();
  runKey = new Set<string>();
  state = "title";
  menu = true;
  practice = false;
  trialLevel=50;
  trialPet=false;
  stage = 0;
  wave = 0;
  lock: any = null;
  queue: string[] = [];
  spawnWait = 0;
  spawnId = 0;
  claimedGear = new Set<string>();
  waveSpawn = 0;
  cam = 0;
  time = 0;
  freezeFrames = 0;
  impacts: {
    x: number;
    y: number;
    dir: number;
    heavy: boolean;
    age: number;
  }[] = [];
  remnants: { actor: any; age: number; dir: number }[] = [];
  shake = 0;
  notice = "";
  noticeTime = 0;
  checkpoint = false;
  bossDead = false;
  awaitExit = false;
  onUI: () => void = () => {};
  sound: (type: string) => void = () => {};
  scene: Phaser.Scene;
  saveFailed = false;
  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }
  say(text: string) {
    this.notice = text;
    this.noticeTime = 2.5;
  }
  save(p: any) {
    try {
      localStorage.setItem(
        "wudeng.ferry.v1." + p.id,
        JSON.stringify({
          xp: p.base,
          bag: p.bag,
          reserve: p.reserve,
          gear: p.gear,
          wins: p.wins,
          cleared: p.cleared,
          gold: p.gold,
          petXp: p.petXp,
          style: p.style,
        }),
      );
    } catch {
      this.saveFailed = true;
    }
  }
  readProfile = profile;
  start(
    count: number,
    practice: boolean,
    chapter = this.selected,
    retry = false,
  ) {
    for (const p of this.players) p.zone.destroy();
    this.players = [];
    this.chapter = practice ? 0 : Math.min(chapter, 2, this.readProfile(0).cleared);
    if (!retry) {
      this.wildWave = encounterWave(this.chapter);
      this.wildDefeated = false;
    }
    this.casts=[];
    this.bolts = [];
    this.bursts = [];
    this.freezeFrames = 0;
    this.shake = 0;
    this.impacts = [];
    this.remnants = [];
    this.enemies = [];
    this.hazards = [];
    this.drops = [];
    this.effects = [];
    this.queue = [];
    this.lock = null;
    this.menu = false;
    this.claimedGear.clear();
    this.stage = 0;
    this.wave = 0;
    this.spawnId = 0;
    this.checkpoint = false;
    this.awaitExit = false;
    this.bossDead = false;
    this.cam = 0;
    this.practice = practice;
    this.saveFailed = false;
    this.clearKeys();
    for (let id = 0; id < count; id++) {
      const data = this.readProfile(id),
        x = 55 + id * 31;
      const zone = this.scene.add.zone(x, ground - 19, 17, 38);
      this.scene.physics.add.existing(zone);
      const p: any = {
        id,
        zone,
        x,
        y: ground,
        face: 1,
        style: this.styles[id],
        job: jobs[this.styles[id]],
        gold: practice ? 0 : data.gold,
        cleared: data.cleared,
        petXp: practice&&this.trialPet ? data.petXp??0 : data.petXp,
        shield: 0,
        shieldTime: 0,
        stride: 0,
        climbDistance: 0,
        base: practice ? levelStart(this.trialLevel) : data.xp,
        earned: 0,
        kills: 0,
        level: 1,
        gear: {...data.gear},
        bag: practice ? [...data.bag.slice().sort((a,b)=>Number(Object.values(data.gear).includes(b.id))-Number(Object.values(data.gear).includes(a.id))).slice(0,55),...Object.keys(templates).map((name,i)=>({id:"sample-"+i,name,q:2,tier:"低级",roll:0,origin:0}))] : data.bag,
        wins: data.wins,
        reserve: practice ? [] : data.reserve,
        walk: false,
        dead: false,
        swing: 0,
        swingTime: 0.3,
        combo: 0,
        rest: 0,
        skill: 0,
        cd: [0, 0, 0, 0],
        inv: 0,
        guard: 0,
        rescue: 0,
        jumps: 0,
        climb: false,
        hitIds: new Set(),
      };
      const weapon = p.bag.find((it: Item) => it.id === p.gear.weapon);
      if (
        weapon &&
        (templates[weapon.name].job !== p.job ||
          (p.job === "剑士" && Number(weapon.name === "压舱重剑") !== p.style))
      )
        delete p.gear.weapon;
      if (!retry) this.deployed[id] = p.petXp !== null && (this.bring[id] || practice&&this.trialPet);
      if (this.deployed[id]) p.pet = createSpirit(p);
      this.players.push(p);
      this.restat(p);
      p.hp = p.maxHp;
      p.mp = p.maxMp;
    }
    this.state = "play";
    this.say(practice ? this.trialLevel+"级试招 · B 换装，向右遇敌" : this.route.name + " · 向右进入" + this.route.zones[0]);
    this.onUI();
  }
  restat(p: any) {
    p.level = levelOf(p.base + p.earned);
    const equipped = p.bag.filter(
      (it: Item) => p.gear[templates[it.name].slot] === it.id,
    );
    const sum = (stat: Stat) =>
      equipped.reduce((v: number, it: Item) => v + total(it, p.job, stat), 0);
    p.maxHp =
      [120, 120, 100, 132][p.style] +
      [5, 5, 4, 6][p.style] * (p.level - 1) +
      sum("hp");
    p.maxMp =
      [60, 60, 90, 54][p.style] +
      [2, 2, 3, 2][p.style] * (p.level - 1) +
      sum("mp");
    p.hpRegen=sum("hpRegen");
    p.mpRegen=sum("mpRegen");
    p.atk = [20, 26, 20, 16][p.style] + 2 * (p.level - 1) + sum("atk");
    p.armor =
      [8, 8, 5, 10][p.style] + Math.floor((p.level - 1) / 4) + sum("armor");
  }
  equip(p: any, n: string) {
    const item = p.bag.find((it: Item) => it.id === n);
    if (
      p.dead ||
      !item ||
      (templates[item.name].slot === "weapon" &&
        templates[item.name].job !== p.job)
    )
      return;
    let ratio = p.hp / p.maxHp;
    if (templates[item.name].slot === "weapon") {
      cancelCast(p);
      p.swing = 0;
      p.guard = 0;
      p.buffer = 0;
    }
    p.gear[templates[item.name].slot] = item.id;
    if (templates[item.name].slot === "weapon" && p.job === "剑士")
      p.style = Number(item.name === "压舱重剑");
    this.styles[p.id] = p.style;
    this.restat(p);
    p.hp = p.maxHp * ratio;
    p.mp = Math.min(p.mp, p.maxMp);
    if (!this.practice) this.save(p);
    this.onUI();
  }
  stance(p: any) {
    if (p.dead || p.job !== "剑士") return;
    cancelCast(p);p.swing = 0;
    p.guard = 0;
    p.buffer = 0;
    delete p.gear.weapon;
    p.style = 1 - p.style;
    this.styles[p.id] = p.style;
    this.restat(p);
    p.hp = Math.min(p.hp, p.maxHp);
    p.mp = Math.min(p.mp, p.maxMp);
    if (!this.practice) this.save(p);
    this.onUI();
  }
  sell(p: any, ids: string[]) {
    if (this.state !== "bag" || !p) return;
    const wanted = new Set(ids),
      items = unequipped(p).filter((it) => wanted.has(it.id));
    const sold = new Set(items.map((it) => it.id));
    p.bag = p.bag.filter((it: Item) => !sold.has(it.id));
    p.bag.push(...p.reserve.splice(0, Math.max(0, capacity - p.bag.length)));
    p.gold += items.reduce((n, it) => n + saleValue(it), 0);
    if (items.length && !this.practice) this.save(p);
    this.onUI();
  }
  clearKeys() {
    this.held.clear();
    this.pressed.clear();
    this.runKey.clear();
    this.lastTap.clear();
  }
  key(code: string, down: boolean) {
    if (!down) {
      this.held.delete(code);
      this.runKey.delete(code);
      return;
    }
    if (this.held.has(code)) return;
    this.held.add(code);
    this.pressed.add(code);
    if (this.time - (this.lastTap.get(code) ?? -1) < 0.24)
      this.runKey.add(code);
    this.lastTap.set(code, this.time);
  }
  show(s: string) {
    this.state = s;
    this.clearKeys();
    this.onUI();
  }
  zoneName() {
    return this.route.zones[Math.min(this.stage, 3)];
  }
  objective() {
    if (this.awaitExit)
      return this.practice ? "走到路牌结束练习" : "拾取战利品，前往右侧邮铃";
    if (!this.lock)
      return this.players.some(
        (p) => !p.dead && p.x >= stages[this.stage].a && p.x <= stages[this.stage].b,
      )
        ? "等待队友到达入口"
        : "向右前进  ›";
    return "战斗中　" + (this.enemies.length + this.queue.length) + " 敌";
  }
  give(p: any, xp: number) {
    if (p.dead) return;
    const lv = p.level;
    p.earned += xp;
    this.restat(p);
    if (lv < p.level) {
      this.say(
        p.id +
          1 +
          "P 升至 " +
          p.level +
          " 级" +
          ({
            2: " · 双击方向奔跑",
            4: " · 二段跳",
            5: " · " + techniques[p.style][0],
            10: " · " + techniques[p.style][1],
            20: " · " + techniques[p.style][2],
            50: " · " + techniques[p.style][3],
          }[p.level] || ""),
      );
      this.sound("level");
    }
  }
  setPos(p: any, x: number, y: number) {
    const b = p.zone.body;
    const vx = b.velocity.x,
      vy = b.velocity.y;
    b.reset(x, y - 19);
    b.setVelocity(vx, vy);
    p.x = x;
    p.y = y;
  }
  beginWave(index: number) {
    this.wave = index;
    this.waveSpawn = 0;
    this.queue = expandWave(this.route.waves[index]);
    if (index === this.wildWave && !this.wildDefeated)
      this.queue.splice(1, 0, "lost");
    this.spawnWait = 0;
    this.say(
      index >= 3
        ? this.route.chiefs[index - 3]
        : this.zoneName() + " · " + (index === 2 ? "第二波" : "第一波"),
    );
  }
  spawn() {
    const kind = this.queue.shift()!,
      id = ++this.spawnId,
      st =
        enemyStats[this.chapter][
          this.chapter === 0 && this.wave === 0 ? "weak" : kind
        ];
    const x =
      id % 2
        ? this.lock.b - 45 - (id % 4) * 18
        : this.lock.a + 35 + (id % 4) * 18;
    this.enemies.push({
      id,
      chapter: this.chapter,
      spawnKey: kind === "lost" ? "wild" : this.wave + "-" + this.waveSpawn++,
      kind,
      x,
      y: ground,
      hp: Math.round(
        st[0] *
          (this.players.length === 2
            ? kind === "boss"
              ? 1.6
              : kind === "mini"
                ? 1.4
                : kind === "lost"
                  ? 1.35
                  : 1.25
            : 1),
      ),
      armor: st[2],
      xp: st[3],
      dmg: st[1],
      dir: -1,
      state: "arrive",
      timer: 0.6,
      turn: 0,
      flash: 0,
      hit: new Set(),
    });
    const e = this.enemies.at(-1);
    if(this.practice)e.hp=Math.max(e.hp,6000);
    e.max = e.hp;
  }
  attack(p: any, skill: number) {
    if (p.swing > 0 || p.rest > 0 || p.climb) return;
    const unlock = [0, 5, 10, 20, 50];
    if (skill && p.level < unlock[skill]) {
      this.say("技能 " + skill + " 在 " + unlock[skill] + " 级解锁");
      return;
    }
    const cost = manaCost(p.style,skill,p.level);
    if (skill && p.cd[skill - 1] > 0) return;
    if (skill && p.mp < cost) {
      this.say((p.id + 1) + "P · " + techniques[p.style][skill-1] + "需要 " + cost + " 点法力，当前 " + Math.floor(p.mp));
      return;
    }
    if (skill) {
      p.mp -= cost;
      p.cd[skill - 1] = cooldowns[skill - 1];
    }
    p.skill = skill;
    if (skill>0||p.style===2){
      p.buffer=0;this.sound("swing");startTechnique(this,p,skill);return;
    }
    p.combo =
      p.restSince !== undefined && this.time - p.restSince < 0.85
        ? (p.combo + 1) % (p.style === 3 ? 4 : 3)
        : p.style===3 ? 0 : 1;
    p.swingTime = p.style===3 ? .29
      : p.style===1 ? .58 : [.44,.30,.34][p.combo];
    const speed=p.style===3 && p.ironUntil>this.time ? 1.3 : 1;
    p.swingTime/=speed;
    p.restSince = this.time + p.swingTime;
    p.swing = p.swingTime;

    p.hitIds.clear();
    p.rest = p.swingTime + .14/speed;
  }
  weak(e: any) {
    return (
      e.kind === "boss" &&
      e.state === "rest" &&
      ["dash", "press", "tail"].includes(e.move)
    );
  }
  burst(
    x: number,
    y: number,
    r: number,
    color: string,
    kind: string,
    endY = 0,
    dir = 1,
  ) {
    this.bursts.push({ x, y, r, color, kind, endY, dir, life: 0.23 });
  }
  hitEnemy(p: any, e: any, power: number, pet = false) {
    if (e.hp <= 0 || p.dead || e.state === "arrive") return;
    if (!pet) provoke(p, e);
    if(!pet && p.style===3 && p.ironUntil>this.time){
      power*=1.2;
      if(p.ironCounters && e.stagger>0){
        const n=(p.ironCounters.get(e.id)??0)+1;
        p.ironCounters.set(e.id,n);
        power*=n<=5?2.35:n<=8?3.85:1;
      }
    }
    const armor = Math.max(0, e.armor);
    const facingShield =
      e.kind === "beetle" && e.state === "warn" && (p.x - e.x) * e.dir >= 0;
    const wounded=e.woundUntil>this.time;
    if(wounded){e.woundCount=(e.woundCount||0)+1;power*=1.4**e.woundCount;}
    if(e.vulnerableUntil>this.time && Math.random()<.5)wound(this,e);
    const damage = Math.max(
      1,
      Math.round(
        ((power * 100) / (100 + armor)) *
          (e.kind === "boss"
            ? this.weak(e)
              ? 1.45
              : 0.8
            : facingShield
              ? 0.55
              : 1),
      ),
    );
    e.hp -= damage;
    e.recoil = p.face;
    e.flash = 0.12;
    this.float(e.x, e.y - 37, String(damage), pet ? "#b8e991" : "#ffe3a9");
    this.impacts.push({
      x: e.x,
      y: e.y - 23,
      dir: p.face,
      heavy: !!p.skill && !pet,
      age: 0,
    });
    if (
      e.kind === "boss" &&
      this.chapter &&
      e.hp <= e.max * 0.65 &&
      !e.called &&
      e.hp <= 0
    ) {
      e.called = true;
      this.queue.push(...expandWave(this.route.reinforcements));
      this.spawnWait = 0;
    }
    if (e.hp > 0) return;
    this.remnants.push({ actor: { ...e }, dir: p.face, age: 0 });
    if (pet) grow(p.pet, e.xp);
    else {
      p.kills++;
      this.give(p, e.xp);
    }
    for (const q of this.players)
      if (q.pet && !q.pet.dead && e.assists?.has(q.id) && !(pet && q === p))
        grow(q.pet, Math.floor(e.xp * 0.3));
    if (e.kind === "lost") {
      this.wildDefeated = true;
      const results: string[] = [];
      for (const q of this.players)
        if (q.petXp === null) {
          const success = Math.random() < 0.6;
          if (success) {
            q.petXp = 0;
            if (!this.practice) this.save(q);
          }
          results.push(q.id + 1 + "P " + (success ? "捕获成功" : "未能捕获"));
        }
      this.say("迷失苔甲龟 · " + (results.join(" ／ ") || "已收录"));
      return;
    }
    this.loot(e);
    if (e.kind === "boss") {
      this.bossDead = true;
      this.sound("level");
    }
  }
  float(x: number, y: number, text: string, color: string) {
    this.effects.push({ x, y, text, color, life: 0.65 });
  }
  loot(e: any) {
    const big = e.kind === "boss",
      mini = e.kind === "mini";
    const items: any[] = [];
    const gem = (v: number) => ({ type: "gem", v: v + 10 * this.chapter });
    const bottle = (type: string, v: number) => ({ type, v });
    const gear = () => ({
      type: "gear",
      v: rollItem(
        this.chapter === 2 ? "中级" : "低级",
        this.chapter === 2 ? 4 : 2,
        big ? "boss" : mini ? "mini" : "mob",false,undefined,this.chapter,
      ),
    });
    if (big || mini) {
      for (let i = 0; i < (big ? 6 : 4); i++) items.push(gem(i < 3 ? 10 : 20));
      if (big) {
        items.push(
          bottle("hp", [0.3, 0.5, 0.8][Math.floor(Math.random() * 3)]),
          bottle("mp", [0.3, 0.5, 0.8][Math.floor(Math.random() * 3)]),
        );
        if (Math.random() < gearChance.boss) {
          const first = gear();
          first.v.q = this.chapter === 2 ? 4 : 2;
          items.push(first, gear());
        }
      } else {
        items.push(
          bottle(
            Math.random() < 0.5 ? "hp" : "mp",
            Math.random() < 0.5 ? 0.15 : 0.3,
          ),
        );
        if (Math.random() < gearChance.mini) items.push(gear());
      }
    } else {
      if (Math.random() < 0.25) items.push(gem(Math.random() < 0.75 ? 10 : 20));
      for (const [k, pr] of [
        ["hp", 0.08],
        ["mp", 0.06],
      ] as const)
        if (Math.random() < pr) {
          const roll = Math.random();
          items.push(
            bottle(
              k,
              roll < 0.7 ? 0.15 : roll < 0.93 ? 0.3 : roll < 0.99 ? 0.5 : 0.8,
            ),
          );
        }
      if (Math.random() < gearChance.mob) items.push(gear());
    }
    const alive = this.players.filter((p) => !p.dead);
    let gearIndex = 0;
    items.forEach((it, i) => {
      if (it.type === "gear") {
        it.key = e.spawnKey + "-" + gearIndex;
        if (this.claimedGear.has(it.key)) {
          gearIndex++;
          return;
        }
      }
      if (big && it.type === "gear")
        it.owner = alive[gearIndex++ % alive.length]?.id;
      if (!big && it.type === "gear") gearIndex++;
      this.drops.push({
        ...it,
        x: clamp(
          e.x + (i - (items.length - 1) / 2) * 13,
          this.lock.a + 9,
          this.lock.b - 9,
        ),
        y: ground - 1,
      });
    });
  }
  pickup(p: any) {
    if (p.dead) return false;
    let full = false;
    let best: any,
      dist = 30;
    for (const d of this.drops) {
      let dd = Math.hypot(d.x - p.x, d.y - p.y);
      if (
        dd > dist ||
        (d.owner !== undefined &&
          d.owner !== p.id &&
          this.players.some((q) => q.id === d.owner && !q.dead)) ||
        (d.type === "hp" && p.hp >= p.maxHp) ||
        (d.type === "mp" && p.mp >= p.maxMp)
      )
        continue;
      if (d.type === "gear" && p.bag.length >= capacity) {
        full = true;
        continue;
      }
      best = d;
      dist = dd;
    }
    if (!best) {
      if (full) this.say("装备已满 · B 打开背包出售");
      return false;
    }
    this.drops.splice(this.drops.indexOf(best), 1);
    let msg = "";
    if (best.type === "gem") {
      this.give(p, best.v);
      msg = "经验 +" + best.v;
    } else if (best.type === "gear") {
      this.claimedGear.add(best.key);
      p.bag.push(best.v);
      if (!this.practice) this.save(p);
      msg = best.v.name + " · B 装备";
    } else {
      const hp = best.type === "hp",
        k = hp ? "hp" : "mp",
        max = hp ? p.maxHp : p.maxMp;
      p[k] = Math.min(max, p[k] + Math.ceil(max * best.v));
      msg = hp ? "恢复生命" : "恢复法力";
    }
    this.float(p.x, p.y - 45, msg, "#a2e0ba");
    this.sound("pick");
    return true;
  }
  hurt(p: any, raw: number, sourceX: number, source?: any) {
    if (p.dead || p.inv > 0) return;
    provoke(p, source);
    let dmg = Math.round(raw * Math.max(0.3, 100 / (100 + p.armor)));
    const charge=p.activeCast?.i===5 && p.activeCast.age>=.25 && p.activeCast.age<.77;
    const tough=p.toughUntil>this.time || p.ironUntil>this.time;
    if(charge||tough)dmg=Math.round(dmg*(charge&&p.activeCast.up?.30:.50));
    if(source && source.kind && !charge && !(tough&&Math.random()<.5) && p.activeCast && ["mini","boss","lost"].includes(source.kind)){
      cancelCast(p);p.rest=.24;
    }
    if (p.shieldTime > 0) {
      const n = Math.min(dmg, p.shield);
      p.shield -= n;
      dmg -= n;
    }
    p.hp = Math.max(0, p.hp - dmg);
    p.inv = 1;
    p.rescue = 0;
    this.float(p.x, p.y - 55, "−" + dmg, "#ffac95");
    this.sound("hurt");
    if (p.hp === 0) {
      cancelCast(p);p.toughUntil=0;p.ironUntil=0;p.ironCounters=null;p.dead = true;
      killSpirit(p.pet);
      p.earned = 0;
      p.swing = 0;
      p.climb = false;
      this.restat(p);
      p.zone.body.setVelocity(0, 0);
      p.zone.body.allowGravity = false;
      this.setPos(p, p.x, ground);
      this.say("信差倒地 · 本关经验清零");
    }
  }
  hazard(
    e: any,
    type: string,
    x: number,
    w: number,
    h: number,
    delay: number,
    life: number,
    damage: number,
    vx = 0,
  ) {
    this.hazards.push({
      type,
      source: e,
      x,
      w,
      h,
      delay,
      life,
      damage,
      vx,
      hit: new Set(),
    });
  }
  enemyTick(e: any, dt: number) {
    if(e.hp<=0||controlEnemy(this,e,dt))return;
    if (e.stagger > 0) {
      e.stagger = Math.max(0, e.stagger - dt);
      e.flash = Math.max(0, e.flash - dt);
      return;
    }
    if (e.flash > 0.055 && (e.kind === "crab" || e.kind === "shell")) {
      e.flash = Math.max(0, e.flash - dt);
      return;
    }
    e.timer -= (e.chillUntil>this.time && ["warn","active","rest"].includes(e.state) ? .5 : 1)*dt;
    e.flash = Math.max(0, e.flash - dt);
    const alive = this.players.filter((p) => !p.dead);
    if (!alive.length || e.hp <= 0) return;
    let target = alive.reduce((a, b) =>
      Math.abs(a.x - e.x) < Math.abs(b.x - e.x) ? a : b,
    );
    const dx = target.x - e.x;
    const boss = e.kind === "boss",
      mini = e.kind === "mini";
    if (boss && this.chapter && !e.called && e.hp <= e.max * 0.65) {
      e.called = true;
      this.queue.push(...expandWave(this.route.reinforcements));
      this.spawnWait = 0;
      e.state = "rest";
      e.timer = 1.4;
      e.move = "summon";
      this.say(this.route.chiefs[1] + " · 援军进场");
    }
    if (e.state === "arrive" || e.state === "rest") {
      if (e.timer <= 0) {
        e.state = "approach";
        e.timer = 0.3;
      }
      return;
    }
    if (e.state === "approach") {
      e.dir = dx >= 0 ? 1 : -1;
      const range =
        e.kind === "moth"
          ? 172
          : boss
            ? this.chapter
              ? 113
              : 235
            : mini
              ? 90
              : e.kind === "shell"
                ? 68
                : 40;
      if (Math.abs(dx) > range) {
        e.gait = (e.gait ?? e.id * 0.71) + dt * (e.kind === "shell" ? 8.3 : 11);
        const lift = e.kind === "shell" ? Math.max(0, Math.sin(e.gait)) : 0;
        e.y = ground - 11 * lift;
        const pace =
          e.kind === "shell"
            ? 0.64 + 0.76 * lift
            : 0.84 + 0.3 * Math.abs(Math.sin(e.gait));
        e.x +=
          e.dir * (boss ? 83 : mini ? 63 : 42 + (e.id % 4) * 5) * dt * pace;
        return;
      }
      e.y = ground;
      if (e.timer > 0) return;
      e.state = "warn";
      e.timer = boss ? 0.92 : mini ? 0.7 : 0.55;
      e.hit.clear();
      let moves = boss
        ? e.hp < 0.35 * e.max
          ? ["fall", "dash", "claw", "wave"]
          : e.hp < 0.7 * e.max
            ? ["wave", "claw", "dash"]
            : ["dash", "claw"]
        : mini
          ? ["claw", "wave", "hook"]
          : [e.kind === "shell" ? "rush" : "claw"];
      if (this.chapter === 1 && boss) moves = ["claw", "fall", "rope", "press"];
      if (this.chapter === 2 && boss)
        moves = ["wave", "stomp", "stones", "tail"];
      if (this.chapter === 1 && mini) moves = ["claw", "fall", "dash"];
      if (this.chapter === 2 && mini) moves = ["rush", "stomp", "hook"];
      if (e.kind === "moth") moves = ["mist"];
      if (e.kind === "beetle") moves = ["rush"];
      if (e.kind === "lost") moves = ["rush", "stomp", "hook"];
      e.move = moves[e.turn++ % moves.length];
      e.aim = target.x;
      if (e.move === "fall") e.timer = 1.15;
      if (boss && e.move === "wave") e.timer = 0.85;
      if (e.move === "mist") e.timer = 0.65;
      if (["press", "stomp", "tail", "rope", "stones"].includes(e.move))
        e.timer = 1.05;
      e.windup = e.timer;
      if (e.move === "press" || e.move === "stomp") {
        const wide = e.move === "press" ? 95 : 56;
        this.hazard(
          e,
          "fall",
          e.x + e.dir * 34,
          wide,
          74,
          e.timer,
          0.2,
          boss ? (this.chapter === 1 ? 94 : 96) : 68,
        );
        if (e.move === "stomp")
          this.hazard(
            e,
            "fall",
            e.x - e.dir * 38,
            wide,
            66,
            e.timer + 0.27,
            0.2,
            boss ? 96 : 68,
          );
      }
      if (e.move === "rope") {
        const half = (this.lock.b - this.lock.a) / 2;
        for (let i = 0; i < 2; i++)
          this.hazard(
            e,
            "rope",
            this.lock.a + half * (i + 0.5),
            half - 22,
            19,
            e.timer + i * 0.55,
            0.2,
            72,
          );
      }
      if (e.move === "stones") {
        for (const shift of [-76, 0, 76])
          this.hazard(e, "fall", target.x + shift, 32, 93, e.timer, 0.2, 84);
      }
      if (e.move === "fall") {
        for (const [i, shift] of (this.chapter === 0
          ? [-34, 34]
          : boss && e.hp < e.max * 0.35
            ? [-35, 35]
            : [0]
        ).entries())
          this.hazard(
            e,
            "fall",
            target.x + shift,
            42,
            100,
            e.timer + (this.chapter ? i * 0.3 : 0),
            0.2,
            this.chapter ? (boss ? 82 : 53) : 70,
          );
      }
      if (e.move === "dash" || e.move === "rush")
        this.hazard(e, "warning", e.x + e.dir * 56, 112, 1, e.timer, 0, 0);
      return;
    }
    if (e.state === "warn") {
      if (e.timer > 0) return;
      e.state = "active";
      e.timer = e.move === "dash" ? 2 : e.move === "rush" ? 0.4 : 0.24;
      if (boss || mini) this.sound(e.move === "dash" ? "swing" : "heavyHit");
      if (e.move === "mist")
        this.hazard(
          e,
          "mist",
          e.x + e.dir * 15,
          18,
          30,
          0,
          2.15,
          e.dmg,
          e.dir * 117,
        );
      if (e.move === "tail")
        this.hazard(e, "claw", e.x - e.dir * 13, 132, 52, 0, 0.2, 116);
      if (
        this.chapter === 2 &&
        boss &&
        e.move === "wave" &&
        e.hp < e.max * 0.35
      )
        this.hazard(e, "wave", e.x, 29, 21, 0.9, 2.8, 78, e.dir * 210);
      if (e.move === "wave")
        this.hazard(
          e,
          "wave",
          e.x,
          26,
          19,
          0,
          2.8,
          this.chapter ? e.dmg : boss ? 48 : 42,
          e.dir * 210,
        );
      if (e.move === "claw" || e.move === "hook")
        this.hazard(
          e,
          "claw",
          e.x + e.dir * (e.move === "hook" ? -14 : 22),
          mini || boss ? 98 : 52,
          mini || boss ? 42 : 33,
          0,
          0.15,
          this.chapter
            ? e.dmg
            : boss
              ? 54
              : mini
                ? e.move === "hook"
                  ? 48
                  : 36
                : e.dmg,
        );
      return;
    }
    if (e.move === "dash" || e.move === "rush") {
      if (e.move === "rush")
        e.y = ground - 13 * Math.max(0, Math.sin((Math.PI * e.timer) / 0.4));
      e.x += e.dir * (boss ? 490 : 189) * dt;
      for (const p of alive) {
        const pet = p.pet,
          key = "pet" + p.id;
        if (
          pet &&
          !pet.dead &&
          !e.hit.has(key) &&
          Math.abs(pet.x - e.x) < 27 &&
          pet.y > ground - 35
        ) {
          hurtSpirit(p, e, e.dmg);
          e.hit.add(key);
        }
      }
      for (const p of alive)
        if (
          !e.hit.has(p.id) &&
          Math.abs(p.x - e.x) < (boss ? 32 : 21) &&
          p.y > ground - (boss ? 36 : 24)
        ) {
          this.hurt(p, boss && this.chapter === 0 ? 62 : e.dmg, e.x, e);
          e.hit.add(p.id);
        }
      if (e.x <= this.lock.a + 24 || e.x >= this.lock.b - 24) {
        e.x = clamp(e.x, this.lock.a + 24, this.lock.b - 24);
        e.timer = 0;
      }
    }
    if (e.timer <= 0) {
      e.y = ground;
      e.state = "rest";
      e.timer =
        e.move === "press"
          ? 3.6
          : e.move === "tail"
            ? 4
            : e.move === "mist"
              ? 1.2
              : boss && e.move === "dash"
                ? 3.8
                : mini && e.move === "hook"
                  ? 1.8
                  : boss
                    ? 0.9
                    : 0.68;
    }
  }
  tick(dt: number) {
    if (this.state !== "play") return;
    if (this.freezeFrames > 0) {
      this.freezeFrames--;
      return;
    }
    this.shake = Math.max(0, this.shake - dt);
    this.impacts.forEach((v) => (v.age += dt));
    this.impacts = this.impacts.filter((v) => v.age < 0.16);
    this.remnants.forEach((v) => (v.age += dt));
    this.remnants = this.remnants.filter((v) => v.age < 0.18);
    this.time += dt;
    this.noticeTime -= dt;
    let living = this.players.filter((p) => !p.dead);
    if (!living.length) {
      this.show("defeat");
      return;
    }
    if (
      !this.lock &&
      !this.awaitExit &&
      living.every((p) => p.x >= stages[this.stage].a && p.x <= stages[this.stage].b)
    ) {
      this.lock = this.practice
        ? { ...stages[0], b: stages[0].a + 640 }
        : stages[this.stage];
      this.beginWave([0, 1, 3, 4][this.stage]);
      for (const p of this.players)
        if (p.dead) this.setPos(p, this.lock.a + 12, ground);
    }
    if (this.lock && this.queue.length) {
      this.spawnWait -= dt;
      if (this.spawnWait <= 0) {
        this.spawn();
        this.spawnWait = this.waveSpawn >= 10 ? 0.45 : 0.06;
      }
    }
    for (const p of living) {
      const k = keys[p.id],
        b = p.zone.body;
      const dir =
        Number(this.held.has(k.right)) - Number(this.held.has(k.left));
      p.shieldTime = Math.max(0, p.shieldTime - dt);
      if (!p.shieldTime) p.shield = 0;
      p.inv = Math.max(0, p.inv - dt);
      p.guard = Math.max(0, p.guard - dt);
      p.rest = Math.max(0, p.rest - dt);
      p.cd = p.cd.map((v: number) => Math.max(0, v - dt));
      if(p.hpRegen>0)p.hp=Math.min(p.maxHp,p.hp+dt*p.hpRegen);
      if(p.mpRegen>0)p.mp=Math.min(p.maxMp,p.mp+dt*p.mpRegen);
      const ladder = routeDecks(this.chapter).find(
        ([a, _b, y, bottom]) =>
          Math.abs(p.x - a - 12) < 13 && p.y >= y - 2 && p.y <= bottom + 1,
      );
      const down = this.pressed.has(k.down),
        took = down && this.pickup(p);
      if (took) p.blockDown = true;
      if (!this.held.has(k.down)) p.blockDown = false;
      if (
        ladder && !p.activeCast &&
        ((this.held.has(k.down) && !p.blockDown) || this.held.has(k.up))
      )
        p.climb = true;
      if (!ladder || dir) p.climb = false;
      if (p.climb) p.ladder = ladder;
      if (
        p.climb &&
        ((p.y <= ladder[2] && this.held.has(k.up)) ||
          (p.y >= ladder[3] && this.held.has(k.down)))
      )
        p.climb = false;
      if (
        this.pressed.has(k.jump) && !p.activeCast &&
        (p.climb || p.jumps < (p.level >= 4 ? 2 : 1))
      ) {
        p.climb = false;
        b.setVelocityY(-302);
        p.jumps++;
        this.sound("jump");
      }
      b.allowGravity = !p.climb;
      if (p.climb) {
        const vertical =
          Number(this.held.has(k.down) && !p.blockDown) -
          Number(this.held.has(k.up));
        b.setVelocityY(vertical * 105);
      }
      const running =
        p.level >= 2 && this.runKey.has(dir === 1 ? k.right : k.left);
      b.setVelocityX(
        dir *
          (running ? 202 : 160) *
          (p.swing > 0 && p.y >= ground - 1 ? 0.55 : 1),
      );
      p.walk = !!dir;
      if (dir && p.swing <= 0) p.face = dir;
      for (let i = 0; i < 4; i++)
        if (this.pressed.has(k.skills[i])) {
          p.buffer = i + 1;
          p.bufferUntil = this.time + 0.36;
        }
      if (
        p.buffer &&
        this.time <= p.bufferUntil &&
        p.rest <= 0 &&
        p.swing <= 0
      ) {
        this.attack(p, p.buffer);
        p.buffer = 0;
      }
      if ((this.held.has(k.hit) || this.pressed.has(k.hit)) && !p.guard)
        this.attack(p, 0);
      if (p.swing > 0) {
        p.swing = Math.max(0, p.swing - dt);
        if(!p.activeCast)combatTick(this, p);else {b.setVelocityX(0);p.walk=false;}
      }
      p.oldY = p.y;
    }
    this.scene.physics.world.update(this.time * 1000, dt * 1000);
    this.scene.physics.world.postUpdate();
    for (const p of living) {
      const b = p.zone.body;
      let x = b.center.x,
        y = b.bottom;
      const low = this.lock ? this.lock.a : 0,
        high = this.lock
          ? this.lock.b
          : this.awaitExit
            ? this.practice
              ? 1100
              : 4350
            : stages[this.stage].b;
      x = clamp(x, low, high);
      if (this.lock && living.length === 2) {
        const other = living.find((q) => q !== p);
        x = clamp(x, other.x - 540, other.x + 540);
      }
      if (p.climb) {
        const d = p.ladder;
        if (d) {
          if (y <= d[2]) {
            y = d[2];
            b.setVelocityY(0);
            p.jumps = 0;
          }
          if (y >= d[3]) {
            y = d[3];
            b.setVelocityY(0);
            p.jumps = 0;
          }
        }
      } else if (b.velocity.y >= 0) {
        let floor = ground;
        for (const [a, z, h] of routeDecks(this.chapter))
          if (x >= a && x <= z && p.oldY <= h + 1 && y >= h)
            floor = Math.min(floor, h);
        if (y >= floor) {
          y = floor;
          b.setVelocityY(0);
          p.jumps = 0;
        }
      }
      if (p.climb) p.climbDistance += Math.abs(y - p.y);
      else if (p.walk) p.stride += Math.abs(x - p.x);
      if (x !== b.center.x || y !== b.bottom) this.setPos(p, x, y);
      else {
        p.x = x;
        p.y = y;
      }
    }
    techniquesTick(this,dt);
    boltTick(this, dt);
    for (const p of living) spiritTick(this, p, dt);
    this.bursts = this.bursts.filter((v) => (v.life -= dt) > 0);
    this.enemies = this.enemies.filter((e) => e.hp > 0);
    for (const e of this.enemies) this.enemyTick(e, dt);
    for (const h of this.hazards) {
      h.delay -= dt;
      if (h.delay > 0) continue;
      h.life -= dt;
      h.x += h.vx * dt;
      for (const p of living) {
        const pet = p.pet,
          key = "pet" + p.id;
        if (
          h.damage &&
          pet &&
          !pet.dead &&
          !h.hit.has(key) &&
          Math.abs(pet.x - h.x) < h.w / 2 + 6 &&
          pet.y > ground - h.h
        ) {
          hurtSpirit(p, h.source, h.damage);
          h.hit.add(key);
        }
      }
      if (h.damage > 0)
        for (const p of living)
          if (
            !h.hit.has(p.id) &&
            Math.abs(p.x - h.x) < h.w / 2 + 6 &&
            p.y > ground - h.h
          ) {
            this.hurt(p, h.damage, h.x, h.source);
            h.hit.add(p.id);
          }
    }
    this.hazards = this.hazards.filter((h) => h.life > 0 || h.delay > 0);
    for (const p of this.players)
      if (p.dead && !this.bossDead) {
        const friend = this.players.find(
          (q) =>
            !q.dead &&
            q !== p &&
            Math.hypot(q.x - p.x, q.y - p.y) < 25 &&
            q.inv < 0.1 &&
            !q.walk,
        );
        p.rescue = friend ? p.rescue + dt : 0;
        if (p.rescue >= 2) {
          p.dead = false;
          p.hp = p.maxHp * 0.4;
          p.inv = 2;
          p.rescue = 0;
          this.say("队友已扶起");
        }
      }
    if (this.lock && !this.enemies.length && !this.queue.length) {
      if (this.wave === 1) this.beginWave(2);
      else {
        this.lock = null;
        if (this.practice || this.stage === 3) {
          this.awaitExit = true;
          this.say(
            this.practice
              ? "木桩坡已清场 · 向右到路牌"
              : this.route.name + "已清场 · 拾取战利品后向右离场",
          );
        } else {
          this.stage++;
          if (this.stage === 3) {
            this.checkpoint = true;
            this.say("信标已点亮 · 向右继续");
          } else this.say("闸门升起 · 向右继续");
        }
      }
    }
    living = this.players.filter((p) => !p.dead);
    if (
      this.awaitExit &&
      living.length &&
      living.every((p) => p.x > (this.practice ? 980 : 4240))
    ) {
      if (!this.practice)
        for (const p of this.players) {
          p.cleared = Math.max(p.cleared, this.chapter + 1);
          if (p.dead) this.save(p);
        }
      if (!this.practice)
        for (const p of living) {
          p.base += p.earned;
          p.wins++;
          p.cleared = Math.max(p.cleared, this.chapter + 1);
          if (p.pet && !p.pet.dead) p.petXp = p.pet.base + p.pet.earned;
          this.save(p);
        }
      this.sound("level");
      this.show("win");
    }
    if (living.length) {
      let target = clamp(
        living.reduce((s, p) => s + p.x, 0) / living.length - 300,
        0,
        3730,
      );
      if (this.lock)
        target = clamp(target, this.lock.a - 34, this.lock.b - 606);
      this.cam += (target - this.cam) * Math.min(1, dt * 7);
    }
    for (const f of this.effects) {
      f.y -= dt * 19;
      f.life -= dt;
    }
    this.effects = this.effects.filter((f) => f.life > 0);
    this.pressed.clear();
  }
  retry() {
    if (!this.checkpoint) {
      const claimed = new Set(this.claimedGear);
      this.start(this.players.length, this.practice, this.chapter, true);
      this.claimedGear = claimed;
      return;
    }
    this.freezeFrames = 0;
    this.shake = 0;
    this.impacts = [];
    this.remnants = [];
    this.enemies = [];
    this.drops = [];
    this.queue = [];
    this.hazards = [];
    this.effects = [];
    this.lock = null;
    this.stage = 3;
    this.casts=[];
    this.bolts = [];
    this.bursts = [];
    this.bossDead = false;
    this.awaitExit = false;
    this.players.forEach((p) => {
      cancelCast(p);p.toughUntil=0;p.ironUntil=0;p.ironCounters=null;
      p.dead = false;
      p.earned = 0;
      this.restat(p);
      p.hp = p.maxHp;
      p.mp = p.maxMp;
      p.inv = 1;
      p.swing = 0;
      p.rescue = 0;
      p.climb = false;
      p.jumps = 0;
      p.guard = 0;
      p.shield = 0;
      p.shieldTime = 0;
      p.buffer = 0;
      p.rest = 0;
      p.cd = [0, 0, 0, 0];
      p.zone.body.setVelocity(0, 0);
      this.setPos(p, 3155 + p.id * 25, ground);
      if (p.pet) p.pet = createSpirit(p);
    });
    this.show("play");
    this.say("从信标继续 · 向右迎战关底首领");
  }
}
