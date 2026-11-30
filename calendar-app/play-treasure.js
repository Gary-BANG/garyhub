'use strict';
// Game rooms (v2.4.3.2): "骰子抢宝箱 / Treasure Dash" for 2–4 players (computer players allowed).
// A 7×7 map with a base in each corner. On your turn roll one die and walk up to that many steps (up, down, left,
// right; walls block, quicksand stops you). Walk onto a chest to pick it up (one at a time; carrying it costs one step
// each roll) and bring it to your own base: only then is it opened and its gold counted. Ending your move on another
// player starts a duel (both roll; the defender wins ties and gets +1 on their own base): win and you take their chest,
// or two gold. Spikes knock a carried chest off; '?' tiles give an item (boots +3 steps, a hidden trap, a shield, a
// recall home). First to the goal (12 gold with two players, 15 with more) wins; otherwise the most gold after the last round.
//
// v2.4.4.3: a room made with a map (settings.map) plays the new rules; rooms without one keep the rules above.
// - Maps (play-treasure-maps.js, shared with the page): the 7×7 starter map and three larger ones with water, bridges,
//   hills (two steps), grass (out of arrow reach) and portals (in one, out of the one opposite through the centre).
// - Items take slots: three, six with a backpack. Each has a number of uses and is gone when they run out. Boots +5
//   steps (two uses, used by hand after rolling); a scooter adds 3 steps to every roll by itself; a knife or a sword adds
//   2 to your die in a duel (the better one counts; it loses a use); before rolling, a sword robs a player on your tile or
//   next to it, and a bow shoots at one up to 5 tiles away (they roll: under 5 they drop the chest, or else lose an
//   item). A buckler stops a duel lost to a weapon and an arrow; a shield stops one robbery, trap, arrow or spike.
// - No round limit: the first to the goal (15 on the starter map, 25 on the others) takes first place and leaves the
//   board; the others play on for the next places until one of the last two gets there.
//
// v2.4.4.4:
// - A move may name its walk (`path`), so a player can go round spikes; any room. Without one the server walks the
//   fewest steps, and on a map while carrying a chest the fewest spikes first.
// - A '?' tile hands out any item; one that does not fit waits for the player (phase 'offer'): drop items to make
//   room and take it ('swap'), or leave it ('pass').
// - Two players on one tile: the player whose turn it is may rob the other before or after rolling ('attack' with
//   'hand'). One attack a turn of any kind (sword, bow, this robbery, or ending a move on someone).
//
// Hidden from the other players: what a chest holds (until it is opened at a base), traps (only their owner sees
// them) and which items a player holds (others see how many).

const {MAPS, ITEMS: SPEC, POOLS, CAPACITY} = require('./play-treasure-maps');

const fail = (status, message) => Object.assign(Error(message), {status});
const LEGACY = 'legacy';
const ITEMS = ['boots', 'trap', 'shield', 'recall'];
const CHESTS = {wood: [2, 4], silver: [4, 6], gold: [7, 9]};
const WORTH = {wood: 3, silver: 5, gold: 8};
const LIMITS = [0, 20, 40], ITEM_COOLDOWN = 3, MISSES = 2;
const die = rng => 1 + Math.floor(rng() * 6);

// ---- Geometry -----------------------------------------------------------------------------------------------------
// One per map, built once. The legacy rules use the starter map's tiles with the old movement (no new terrain).
const GEO = new Map();
function geometry(id) {
  if (GEO.has(id)) return GEO.get(id);
  const v2 = id !== LEGACY, rows = (v2 ? MAPS[id] : MAPS.starter).rows, size = rows.length, cells = size * size;
  const kind = pos => rows[Math.floor(pos / size)][pos % size];
  const blocked = v2 ? new Set(['#', '~']) : new Set(['#']);
  const adjacent = pos => {
    const r = Math.floor(pos / size), c = pos % size;
    return [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].filter(([y, x]) => y >= 0 && y < size && x >= 0 && x < size).map(([y, x]) => y * size + x).filter(p => !blocked.has(kind(p)));
  };
  const all = [...Array(cells).keys()];
  const g = {id, v2, rows, size, cells, kind, adjacent,
    // Walking into a portal comes out of the one opposite it through the centre; climbing a hill takes two steps.
    land: p => v2 && kind(p) === 'o' ? cells - 1 - p : p,
    cost: p => v2 && kind(p) === '^' ? 2 : 1,
    bases: [0, cells - 1, size - 1, cells - size],  // corners in seat order: two players sit opposite each other
    spawns: all.filter(p => kind(p) === 'c' || kind(p) === 'C'), itemTiles: all.filter(p => kind(p) === '?'), far: new Map()};
  GEO.set(id, g);
  return g;
}
const geo = state => geometry(state.map || LEGACY);
const OLD = geometry(LEGACY);
const SIZE = OLD.size, MAP = OLD.rows, BASES = OLD.bases;
const manhattan = (g, a, b) => Math.abs(Math.floor(a / g.size) - Math.floor(b / g.size)) + Math.abs(a % g.size - b % g.size);

// Steps away from pos, as far as `steps` allows: quicksand ends a walk (but you may leave the one you stand on).
function reachOn(g, pos, steps) {
  const dist = {[pos]: 0}, open = [pos];
  while (open.length) {
    open.sort((a, b) => dist[a] - dist[b]);
    const p = open.shift();
    if (p !== pos && g.kind(p) === 'q') continue;
    for (const n of g.adjacent(p)) {
      const t = g.land(n), d = dist[p] + g.cost(n);
      if (d <= steps && (dist[t] == null || d < dist[t])) { dist[t] = d; open.push(t); }
    }
  }
  return dist;
}
// Distance on the map ignoring quicksand (for planning); the map never changes, so each table is kept.
function distancesOn(g, from) {
  if (g.far.has(from)) return g.far.get(from);
  const dist = {[from]: 0}, open = [from];
  while (open.length) {
    open.sort((a, b) => dist[a] - dist[b]);
    const p = open.shift();
    for (const n of g.adjacent(p)) { const t = g.land(n), d = dist[p] + g.cost(n); if (dist[t] == null || d < dist[t]) { dist[t] = d; open.push(t); } }
  }
  g.far.set(from, dist);
  return dist;
}
// The walk to `to`: fewest steps, and among those the fewest spikes (they matter while carrying). A portal shows in the
// walk as the tile stepped into followed by the one it comes out of.
function pathOn(g, from, to, steps) {
  const best = {[from]: [0, 0]}, prev = {}, open = [[0, 0, from]];
  while (open.length) {
    open.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const [d, s, p] = open.shift();
    if (p === to) break;
    if (p !== from && g.kind(p) === 'q') continue;
    for (const n of g.adjacent(p)) {
      const t = g.land(n), cost = [d + g.cost(n), s + (g.kind(n) === 'x' ? 1 : 0)];
      if (cost[0] > steps) continue;
      if (!best[t] || cost[0] < best[t][0] || (cost[0] === best[t][0] && cost[1] < best[t][1])) { best[t] = cost; prev[t] = [p, n]; open.push([...cost, t]); }
    }
  }
  if (!best[to]) return null;
  const out = [to];
  while (out[0] !== from) { const [p, n] = prev[out[0]]; if (n !== out[0]) out.unshift(n); out.unshift(p); }
  return out;
}
// v2.4.4.4: the server's own walk to `to`. `avoid` (carrying a chest on a map) puts the fewest spikes first and the
// fewest steps second. Each (tile, steps used) keeps its fewest spikes, so a longer way round is found when it fits.
function routeOn(g, from, to, steps, avoid) {
  if (!avoid) return pathOn(g, from, to, steps);
  const layers = Array.from({length: steps + 1}, () => new Map());
  layers[0].set(from, {spikes: 0, back: null});
  for (let used = 0; used <= steps; used++) {
    for (const [p, here] of layers[used]) {
      if (p !== from && g.kind(p) === 'q') continue;
      for (const n of g.adjacent(p)) {
        const t = g.land(n), next = used + g.cost(n), spikes = here.spikes + (g.kind(n) === 'x' ? 1 : 0);
        if (next > steps) continue;
        const was = layers[next].get(t);
        if (!was || spikes < was.spikes) layers[next].set(t, {spikes, back: [p, used, n]});
      }
    }
  }
  let end = null;
  for (let used = 0; used <= steps; used++) { const at = layers[used].get(to); if (at && (!end || at.spikes < end.at.spikes)) end = {used, at}; }
  if (!end) return null;
  const out = [to];
  for (let at = end.at; at.back; ) { const [p, used, n] = at.back; if (n !== out[0]) out.unshift(n); out.unshift(p); at = layers[used].get(p); }
  return out;
}
// v2.4.4.4: a walk the player picked: from where they stand, one tile at a time (a portal is followed by the tile it
// leads to), never back onto a tile already on the walk, no further once on quicksand, within the steps. Null if not.
function checkWalk(g, from, walk, steps) {
  if (!Array.isArray(walk) || !walk.length || walk.length > 2 * steps + 1 || walk[0] !== from) return null;
  if (!walk.every(p => Number.isSafeInteger(p) && p >= 0 && p < g.cells)) return null;
  const seen = new Set([from]);
  let at = from, used = 0;
  for (let i = 1; i < walk.length; i++) {
    const n = walk[i];
    if ((at !== from && g.kind(at) === 'q') || !g.adjacent(at).includes(n)) return null;
    used += g.cost(n);
    const t = g.land(n);
    if (t !== n) { if (walk[i + 1] !== t) return null; i++; }
    if (used > steps || seen.has(t)) return null;
    seen.add(t); at = t;
  }
  return walk;
}
// The 7×7 helpers as they were (tests and the legacy rules use them).
const kind = pos => OLD.kind(pos);
const neighbours = pos => OLD.adjacent(pos);
const reach = (pos, steps) => reachOn(OLD, pos, steps);
const distances = from => distancesOn(OLD, from);
const path = (from, to, steps) => pathOn(OLD, from, to, steps);

function settings(input = {}) {
  const players = input.players ?? 2, limit = input.limit ?? 20;
  if (![2, 3, 4].includes(players)) throw fail(400, '玩家人数须为 2–4');
  if (!LIMITS.includes(limit)) throw fail(400, '每步限时只能是 20、40 秒或不限时');
  // v2.4.4.3: choosing a map turns on the new rules (no rounds). Without a map the room keeps the 7×7 rules with rounds.
  if (input.map != null) {
    if (typeof input.map !== 'string' || !Object.hasOwn(MAPS, input.map)) throw fail(400, '没有这张地图');
    return {players, limit, map: input.map};
  }
  const rounds = input.rounds ?? 12;
  if (![8, 12, 16].includes(rounds)) throw fail(400, '回合数只能是 8、12 或 16');
  return {players, limit, rounds};
}
const seatCount = config => config.players;

function chest(rng, g, pos) {
  const roll = rng(), type = g.kind(pos) === 'C' ? (roll < 0.5 ? 'gold' : 'silver') : roll < 0.6 ? 'wood' : roll < 0.9 ? 'silver' : 'gold';
  const [lo, hi] = CHESTS[type];
  return {pos, type, value: lo + Math.floor(rng() * (hi - lo + 1))};
}
function spawn(state, rng) {
  const g = geo(state);
  const taken = new Set([...state.chests.map(c => c.pos), ...active(state).map(p => p.pos)]);
  const free = g.spawns.filter(p => !taken.has(p));
  if (free.length) state.chests.push(chest(rng, g, free[Math.floor(rng() * free.length)]));
}

function setup(config, seats, ctx) {
  const g = geometry(config.map || LEGACY), v2 = !!config.map;
  const state = {phase: 'roll', turn: 0, round: 1, maxRounds: v2 ? null : config.rounds, goal: v2 ? MAPS[config.map].goal : seats === 2 ? 12 : 15, roll: null, steps: 0, boots: false,
    players: Array.from({length: seats}, (_, seat) => ({seat, pos: g.bases[seat], base: g.bases[seat], gold: 0, banked: 0, carry: null, items: [], out: false, missed: 0})),
    chests: [], cooldown: {}, traps: [], seq: 0, last: null, log: [], outcome: null};
  if (v2) {
    // The new rules keep their own fields beside the old ones.
    Object.assign(state, {map: config.map, attacked: false, scooter: false, placed: 0});
    for (const p of state.players) p.place = null;
  }
  const count = v2 ? MAPS[config.map].chests[seats] : seats === 2 ? 2 : 3;
  for (let i = 0; i < count; i++) spawn(state, ctx.rng);
  if (config.limit) ctx.setTimer(config.limit * 1000);
  return state;
}

function note(state, entry) { state.log.push({seq: state.seq, ...entry}); if (state.log.length > 40) state.log.shift(); }
// Still on the board: not gone, and (new rules) not finished in a place.
function active(state) { return state.players.filter(p => !p.out && p.place == null); }
function finish(state, ctx, reason) {
  if (state.map) {
    // Places first (1st, 2nd…), then anyone still playing by gold, then those who left.
    const order = p => p.place != null ? p.place : p.out ? 1000 : 100;
    const ranking = state.players.map(p => ({seat: p.seat, gold: p.gold, banked: p.banked, out: p.out, place: p.place}))
      .sort((a, b) => order(a) - order(b) || b.gold - a.gold || b.banked - a.banked);
    state.phase = 'finished'; state.roll = null;
    state.outcome = {winner: ranking[0].place === 1 ? ranking[0].seat : null, reason, rounds: state.round, ranking};
    ctx.clearTimer();
    return ctx.finish({...state.outcome});
  }
  const ranking = state.players.filter(p => !p.out || reason !== 'left').map(p => ({seat: p.seat, gold: p.gold, banked: p.banked, out: p.out}))
    .sort((a, b) => (a.out - b.out) || b.gold - a.gold || b.banked - a.banked);
  const top = ranking[0], tie = ranking[1] && !ranking[1].out && ranking[1].gold === top.gold && ranking[1].banked === top.banked;
  state.phase = 'finished'; state.roll = null;
  state.outcome = {winner: tie ? null : top.seat, reason, rounds: state.round, ranking};
  ctx.clearTimer();
  ctx.finish({...state.outcome});
}
function endTurn(state, config, ctx) {
  if (state.phase === 'finished') return;
  const order = state.players.map(p => p.seat), gone = p => p.out || p.place != null;
  let next = state.turn;
  do { next = (next + 1) % order.length; } while (gone(state.players[next]) && next !== state.turn);
  // A round is over when the turn comes back to the first player still in the game.
  if (next <= state.turn) state.round++;
  if (state.maxRounds && state.round > state.maxRounds) { state.round = state.maxRounds; return finish(state, ctx, 'rounds'); }
  state.turn = next; state.phase = 'roll'; state.roll = null; state.steps = 0; state.boots = false;
  if (state.map) { state.attacked = false; state.scooter = false; state.offer = null; }
  for (const [pos, ready] of Object.entries(state.cooldown)) if (ready <= state.round) delete state.cooldown[pos];
  if (config.limit) ctx.setTimer(config.limit * 1000);
}
function bank(state, me, ctx) {
  if (!me.carry || me.pos !== me.base) return false;
  me.gold += me.carry.value; me.banked++;
  note(state, {kind: 'bank', seat: me.seat, type: me.carry.type, value: me.carry.value});
  me.carry = null;
  spawn(state, ctx.rng);
  return me.gold >= state.goal;
}
function drop(state, me, pos) {
  if (!me.carry) return;
  state.chests.push({...me.carry, pos});
  me.carry = null;
}
// New rules: reaching the goal takes the next place and leaves the board; the game ends when one player is left.
function placeOrFinish(state, me, config, ctx) {
  me.place = ++state.placed;
  state.traps = state.traps.filter(t => t.owner !== me.seat); me.items = [];
  note(state, {kind: 'place', seat: me.seat, place: me.place, gold: me.gold});
  const left = active(state);
  if (left.length <= 1) { for (const p of left) p.place = ++state.placed; return finish(state, ctx, 'goal'); }
  endTurn(state, config, ctx);
}

// ---- Items (new rules) --------------------------------------------------------------------------------------------
const find = (me, id) => me.items.findIndex(it => it.id === id);
const slotsUsed = me => me.items.reduce((sum, it) => sum + SPEC[it.id].slots, 0);
const capacity = me => find(me, 'backpack') >= 0 ? SPEC.backpack.capacity : CAPACITY;
// One use of the item at `index`; it is gone after the last.
function wear(me, index) { const it = me.items[index]; if (--it.uses <= 0) me.items.splice(index, 1); }
// The weapon that counts in a duel: the first of `kinds` the player holds.
function weapon(me, kinds) { for (const id of kinds) if (find(me, id) >= 0) return id; return null; }
// A '?' tile: one item of the map's pool by weight (never a second backpack). v2.4.4.4: whether it fits or not; one
// that does not fit is offered to the player (swap / pass).
const fits = (me, id) => SPEC[id].slots <= capacity(me) - slotsUsed(me);
function draw(state, me, rng) {
  const pool = POOLS[MAPS[state.map].pool].filter(id => !(id === 'backpack' && find(me, 'backpack') >= 0));
  let roll = rng() * pool.reduce((sum, id) => sum + SPEC[id].weight, 0);
  for (const id of pool) { roll -= SPEC[id].weight; if (roll < 0) return id; }
  return pool[pool.length - 1];
}
// A free tile next to `pos` (for a chest knocked off by an arrow); the tile itself if there is none.
function beside(state, pos, rng) {
  const g = geo(state), busy = new Set([...state.chests.map(c => c.pos), ...active(state).map(p => p.pos)]);
  const free = g.adjacent(pos).filter(p => !['B', 'o'].includes(g.kind(p)) && !busy.has(p));
  return free.length ? free[Math.floor(rng() * free.length)] : pos;
}

// A duel: both roll. New rules add a weapon each (+2, it loses a use), and a buckler or shield can stop a lost one.
function duel(state, me, rival, ctx, grab) {
  const v2 = !!state.map;
  const a = die(ctx.rng), d = die(ctx.rng), bonus = rival.pos === rival.base ? 1 : 0;
  const aw = v2 ? weapon(me, grab ? ['sword'] : ['knife', 'sword']) : null, dw = v2 ? weapon(rival, ['knife', 'sword']) : null;
  const ab = aw ? SPEC[aw].bonus : 0, db = dw ? SPEC[dw].bonus : 0;
  if (aw) wear(me, find(me, aw));
  if (dw) wear(rival, find(rival, dw));
  const won = a + ab > d + db + bonus;
  const entry = {kind: 'duel', seat: me.seat, rival: rival.seat, a, d, bonus, won, took: null};
  if (v2) Object.assign(entry, {ab, db, grab: !!grab});
  if (won) {
    const buckler = v2 && ab ? find(rival, 'buckler') : -1, shield = v2 ? find(rival, 'shield') : rival.items.indexOf('shield');
    if (buckler >= 0) { wear(rival, buckler); entry.took = 'buckler'; }
    else if (shield >= 0) { if (v2) wear(rival, shield); else rival.items.splice(shield, 1); entry.took = 'shield'; }
    else if (rival.carry) { if (me.carry) drop(state, rival, rival.pos); else { me.carry = rival.carry; rival.carry = null; } entry.took = 'chest'; }
    else { const n = Math.min(2, rival.gold); rival.gold -= n; me.gold += n; entry.took = n; }
  } else { const n = Math.min(1, me.gold); me.gold -= n; rival.gold += n; entry.took = -n; }
  note(state, entry);
  state.last.duel = {a, d, bonus, won, rival: rival.seat, ...(v2 ? {ab, db, grab: !!grab, took: entry.took} : {})};
}

// Arrival: a duel with a player standing here, else a chest to pick up, an item tile, your base.
// New rules: a chest the spikes just knocked off stays there even when the walk ends on those spikes.
// v2.4.4.4: on a map no duel when this turn already had an attack; an item that does not fit waits in state.offer.
function arrive(state, me, ctx, stayed, dropped = null) {
  const g = geo(state);
  const others = active(state).filter(p => p.seat !== me.seat && p.pos === me.pos);
  if (others.length && !stayed && !(state.map && state.attacked)) {
    if (state.map) state.attacked = true;
    return duel(state, me, others.find(p => p.carry) || others[0], ctx, false);
  }
  const here = state.chests.findIndex(c => c.pos === me.pos);
  if (here >= 0 && !me.carry && dropped !== me.pos) { me.carry = state.chests.splice(here, 1)[0]; note(state, {kind: 'pick', seat: me.seat, type: me.carry.type}); }
  if (g.kind(me.pos) !== '?' || state.cooldown[me.pos] != null) return;
  if (!state.map) {
    if (me.items.length >= 2) return;
    me.items.push(ITEMS[Math.floor(ctx.rng() * ITEMS.length)]);
  } else {
    const id = draw(state, me, ctx.rng);
    state.cooldown[me.pos] = state.round + ITEM_COOLDOWN;
    if (!fits(me, id)) { state.offer = {seat: me.seat, id, uses: SPEC[id].uses}; return note(state, {kind: 'offer', seat: me.seat}); }
    me.items.push({id, uses: SPEC[id].uses});
  }
  state.cooldown[me.pos] = state.round + ITEM_COOLDOWN;
  note(state, {kind: 'item', seat: me.seat});
}
// Where a trap may go: a free floor tile next to you (not a base, a portal, rock or water).
function trapSpots(state, me) {
  const g = geo(state);
  return g.adjacent(me.pos).filter(p => !['B', 'o'].includes(g.kind(p)) && !state.traps.some(t => t.pos === p) && !active(state).some(o => o.pos === p));
}
// Players the current player may attack before rolling: sword on the same tile or next to it; bow up to 5 tiles away
// (not in grass, not on their own base). v2.4.4.4: `hand`, anyone on your tile (before or after rolling).
function targets(state, me) {
  const g = geo(state), rivals = active(state).filter(p => p.seat !== me.seat);
  return {
    sword: find(me, 'sword') >= 0 ? rivals.filter(p => manhattan(g, me.pos, p.pos) <= SPEC.sword.reach).map(p => p.seat) : [],
    bow: find(me, 'bow') >= 0 ? rivals.filter(p => manhattan(g, me.pos, p.pos) <= SPEC.bow.range && g.kind(p.pos) !== 'g' && p.pos !== p.base).map(p => p.seat) : [],
    hand: rivals.filter(p => p.pos === me.pos).map(p => p.seat)
  };
}

const ACTIONS = {
  roll(state, me, d, config, ctx) {
    if (state.phase !== 'roll') throw fail(409, '现在不能掷骰子');
    const roll = die(ctx.rng);
    let steps = roll;
    // New rules: a scooter rides along on every roll by itself.
    const scooter = state.map ? find(me, 'scooter') : -1;
    if (scooter >= 0) { steps += SPEC.scooter.steps; wear(me, scooter); state.scooter = true; }
    state.roll = roll; state.steps = me.carry ? Math.max(1, steps - 1) : steps; state.phase = 'move';
    // v2.4.4.4: the log says why the steps differ from the die (the page shows it too).
    note(state, {kind: 'roll', seat: me.seat, roll, steps: state.steps, ...(scooter >= 0 ? {scooter: true} : {}), ...(state.map && me.carry ? {carry: true} : {})});
  },
  move(state, me, d, config, ctx) {
    if (state.phase !== 'move') throw fail(409, '请先掷骰子');
    const g = geo(state);
    let walk;
    if (d.path != null) {
      // v2.4.4.4: the walk the player picked.
      walk = checkWalk(g, me.pos, d.path, state.steps);
      if (!walk) throw fail(400, '走不了这条路线');
    } else {
      const to = d.to;
      if (!Number.isSafeInteger(to) || reachOn(g, me.pos, state.steps)[to] == null) throw fail(400, '走不到那一格');
      walk = routeOn(g, me.pos, to, state.steps, !!(state.map && me.carry));
    }
    const to = walk[walk.length - 1];
    const trail = [walk[0]];
    let stopped = null, dropped = null;
    for (const p of walk.slice(1)) {
      trail.push(p);
      if (g.kind(p) === 'x' && me.carry) {
        // New rules: a shield keeps the chest on the spikes.
        const shield = state.map ? find(me, 'shield') : -1;
        if (shield >= 0) { wear(me, shield); note(state, {kind: 'spike', seat: me.seat, blocked: true}); }
        else { drop(state, me, p); note(state, {kind: 'spike', seat: me.seat}); if (state.map) dropped = p; }
      }
      const trap = state.traps.findIndex(t => t.pos === p && t.owner !== me.seat);
      if (trap >= 0) {
        const t = state.traps.splice(trap, 1)[0], owner = state.players[t.owner];
        const shield = state.map ? find(me, 'shield') : me.items.indexOf('shield');
        if (shield >= 0) { if (state.map) wear(me, shield); else me.items.splice(shield, 1); note(state, {kind: 'trap', seat: me.seat, owner: t.owner, blocked: true}); continue; }
        drop(state, me, p);
        const n = Math.min(2, me.gold); me.gold -= n; owner.gold += n;
        note(state, {kind: 'trap', seat: me.seat, owner: t.owner, paid: n});
        stopped = p; break;
      }
    }
    me.pos = stopped ?? to;
    state.last = {seq: state.seq + 1, seat: me.seat, roll: state.roll, path: trail, trapped: stopped != null};
    if (stopped == null) arrive(state, me, ctx, walk.length === 1, dropped);
    if (bank(state, me, ctx)) return state.map ? placeOrFinish(state, me, config, ctx) : finish(state, ctx, 'goal');
    // v2.4.4.4: an item that did not fit: the turn waits for the player's choice.
    if (state.offer) { state.phase = 'offer'; return; }
    endTurn(state, config, ctx);
  },
  item(state, me, d, config, ctx) {
    if (state.map) return useItem(state, me, d, config, ctx);
    const item = d.item;
    if (!me.items.includes(item)) throw fail(400, '你没有这个道具');
    if (item === 'shield') throw fail(400, '护盾会在被抢或踩到暗夹时自动生效');
    if (item === 'recall') {
      if (state.phase !== 'roll') throw fail(409, '回城卷轴要在掷骰子前使用');
      me.items.splice(me.items.indexOf(item), 1);
      state.last = {seq: state.seq + 1, seat: me.seat, path: [me.pos, me.base], teleport: true};
      me.pos = me.base;
      note(state, {kind: 'use', seat: me.seat, item});
      if (bank(state, me, ctx)) return finish(state, ctx, 'goal');
      return endTurn(state, config, ctx);
    }
    if (item === 'boots') {
      if (state.phase !== 'move' || state.boots) throw fail(409, '疾风靴要在掷骰子后、移动前使用，每回合一次');
      me.items.splice(me.items.indexOf(item), 1);
      state.steps += 3; state.boots = true;
      return note(state, {kind: 'use', seat: me.seat, item});
    }
    // A trap goes on a free tile next to you; only you will see it.
    const at = d.at;
    if (!Number.isSafeInteger(at) || !neighbours(me.pos).includes(at) || ['B', '#'].includes(kind(at)) || state.traps.some(t => t.pos === at) || state.players.some(p => !p.out && p.pos === at))
      throw fail(400, '暗夹只能放在你旁边的空地上');
    if (!['roll', 'move'].includes(state.phase)) throw fail(409, '现在不能放暗夹');
    me.items.splice(me.items.indexOf(item), 1);
    state.traps.push({pos: at, owner: me.seat});
    note(state, {kind: 'use', seat: me.seat, item: 'trap'});
  },
  // New rules: before rolling, once a turn, rob with a sword or shoot with a bow. v2.4.4.4: or rob someone on your
  // tile ('hand'), before or after rolling; still one attack a turn.
  attack(state, me, d, config, ctx) {
    if (!state.map) throw fail(400, '未知操作');
    const arm = d.with, hand = arm === 'hand';
    if (hand ? !['roll', 'move'].includes(state.phase) : state.phase !== 'roll') throw fail(409, hand ? '现在不能抢夺' : '武器要在掷骰子前使用');
    if (state.attacked) throw fail(409, '这一回合已经攻击过了');
    const rival = state.players[d.seat];
    if (!hand && (!['sword', 'bow'].includes(arm) || find(me, arm) < 0)) throw fail(400, '你没有这件武器');
    if (!Number.isSafeInteger(d.seat) || !rival || !targets(state, me)[arm].includes(rival.seat))
      throw fail(400, hand ? '只能抢和你在同一格的人' : arm === 'sword' ? '宝剑只能抢同一格或旁边一格的人' : '弓箭只能射 5 格内、不在草丛和对方基地里的人');
    state.attacked = true;
    state.last = {seq: state.seq + 1, seat: me.seat, path: [me.pos]};
    if (hand) return duel(state, me, rival, ctx, false);
    if (arm === 'sword') return duel(state, me, rival, ctx, true);
    wear(me, find(me, 'bow'));
    const roll = die(ctx.rng), hit = roll < SPEC.bow.hit, shot = {kind: 'shot', seat: me.seat, rival: rival.seat, roll, hit, lost: null};
    if (hit) {
      const buckler = find(rival, 'buckler'), shield = find(rival, 'shield');
      if (buckler >= 0) { wear(rival, buckler); shot.lost = 'buckler'; }
      else if (shield >= 0) { wear(rival, shield); shot.lost = 'shield'; }
      else if (rival.carry) { const at = beside(state, rival.pos, ctx.rng); drop(state, rival, at); shot.lost = 'chest'; shot.at = at; }
      else {
        const loose = rival.items.map((it, i) => i).filter(i => rival.items[i].id !== 'backpack');
        if (loose.length) { rival.items.splice(loose[Math.floor(ctx.rng() * loose.length)], 1); shot.lost = 'item'; } else shot.lost = 'nothing';
      }
    }
    note(state, shot);
    state.last.shot = {rival: rival.seat, roll, hit, lost: shot.lost, at: shot.at ?? null};
  },
  // New rules: throw an item away to make room (the backpack stays).
  discard(state, me, d) {
    if (!state.map) throw fail(400, '未知操作');
    if (!['roll', 'move'].includes(state.phase)) throw fail(409, '现在不能丢道具');
    const index = find(me, d.item);
    if (index < 0) throw fail(400, '你没有这个道具');
    if (d.item === 'backpack') throw fail(400, '背包不能丢');
    me.items.splice(index, 1);
    note(state, {kind: 'discard', seat: me.seat});
  },
  // v2.4.4.4: the item that did not fit. `drop` lists items by their place in your list; what is left must make room.
  swap(state, me, d, config, ctx) {
    if (!state.map) throw fail(400, '未知操作');
    if (state.phase !== 'offer' || !state.offer) throw fail(409, '现在没有待选的道具');
    const drop = d.drop ?? [];
    if (!Array.isArray(drop) || new Set(drop).size !== drop.length || !drop.every(i => Number.isSafeInteger(i) && i >= 0 && i < me.items.length))
      throw fail(400, '要丢的道具不对');
    if (drop.some(i => me.items[i].id === 'backpack')) throw fail(400, '背包不能丢');
    const offer = state.offer, keep = me.items.filter((it, i) => !drop.includes(i));
    if (keep.reduce((sum, it) => sum + SPEC[it.id].slots, 0) + SPEC[offer.id].slots > capacity(me)) throw fail(400, '腾出的道具格还不够');
    me.items = keep;
    me.items.push({id: offer.id, uses: offer.uses});
    note(state, {kind: 'swap', seat: me.seat, dropped: drop.length});
    endTurn(state, config, ctx);
  },
  pass(state, me, d, config, ctx) {
    if (!state.map) throw fail(400, '未知操作');
    if (state.phase !== 'offer' || !state.offer) throw fail(409, '现在没有待选的道具');
    note(state, {kind: 'pass', seat: me.seat});
    endTurn(state, config, ctx);
  }
};
function useItem(state, me, d, config, ctx) {
  const item = d.item, index = find(me, item);
  if (index < 0) throw fail(400, '你没有这个道具');
  if (item === 'recall') {
    if (state.phase !== 'roll') throw fail(409, '回城卷轴要在掷骰子前使用');
    wear(me, index);
    state.last = {seq: state.seq + 1, seat: me.seat, path: [me.pos, me.base], teleport: true};
    me.pos = me.base;
    note(state, {kind: 'use', seat: me.seat, item});
    if (bank(state, me, ctx)) return placeOrFinish(state, me, config, ctx);
    return endTurn(state, config, ctx);
  }
  if (item === 'boots') {
    if (state.phase !== 'move' || state.boots) throw fail(409, '疾风靴要在掷骰子后、移动前使用，每回合一次');
    wear(me, index);
    state.steps += SPEC.boots.steps; state.boots = true;
    return note(state, {kind: 'use', seat: me.seat, item});
  }
  if (item === 'sword' || item === 'bow') throw fail(400, '武器请用攻击');
  if (item !== 'trap') throw fail(400, '这个道具会自动生效');
  const at = d.at;
  if (!Number.isSafeInteger(at) || !trapSpots(state, me).includes(at)) throw fail(400, '暗夹只能放在你旁边的空地上');
  if (!['roll', 'move'].includes(state.phase)) throw fail(409, '现在不能放暗夹');
  wear(me, index);
  state.traps.push({pos: at, owner: me.seat});
  note(state, {kind: 'use', seat: me.seat, item: 'trap'});
}

function act(state, seat, action, data, config, ctx) {
  const rule = Object.hasOwn(ACTIONS, action) ? ACTIONS[action] : null;
  if (!rule) throw fail(400, '未知操作');
  if (state.phase === 'finished') throw fail(409, '这一局已经结束');
  if (seat !== state.turn) throw fail(409, '还没轮到你');
  const me = state.players[seat];
  rule(state, me, data || {}, config, ctx);
  me.missed = 0;
  state.seq++;
  // The same player goes on (rolled, used an item): a fresh clock for the next step.
  if (state.phase !== 'finished' && state.turn === seat && config.limit) ctx.setTimer(config.limit * 1000);
}

// Time is up: the computer makes the move for that player; two missed in a row hand the seat to the computer (托管).
function timeout(state, config, ctx) {
  if (state.phase === 'finished') return;
  const seat = state.turn, me = state.players[seat];
  const plan = bot(state, seat, 'normal', ctx.rng);
  if (plan) { ACTIONS[plan.action](state, me, plan.data, config, ctx); state.seq++; }
  me.missed++;
  if (me.missed >= MISSES) ctx.auto(seat);
  if (state.phase !== 'finished' && state.turn === seat && config.limit) ctx.setTimer(config.limit * 1000);
}
function leave(state, seat, config, ctx) {
  const me = state.players[seat];
  // Someone who already took a place has nothing left on the board.
  if (!me || me.out || me.place != null || state.phase === 'finished') return;
  drop(state, me, me.pos);
  me.out = true;
  state.traps = state.traps.filter(t => t.owner !== seat);
  note(state, {kind: 'left', seat});
  if (active(state).length < 2) {
    if (state.map) for (const p of active(state)) p.place = ++state.placed;
    return finish(state, ctx, 'left');
  }
  if (state.turn === seat) endTurn(state, config, ctx);
  state.seq++;
}

function view(state, seat) {
  const g = geo(state), me = seat == null ? null : state.players[seat], mine = me && state.turn === seat && state.phase !== 'finished';
  const out = {
    map: g.rows, size: g.size, phase: state.phase, turn: state.turn, round: state.round, maxRounds: state.maxRounds, goal: state.goal,
    roll: state.roll, steps: state.steps, boots: state.boots,
    reach: state.phase === 'move' ? Object.keys(reachOn(g, state.players[state.turn].pos, state.steps)).map(Number) : null,
    players: state.players.map(p => ({seat: p.seat, pos: p.pos, base: p.base, gold: p.gold, banked: p.banked, carry: p.carry ? p.carry.type : null, out: p.out,
      items: p.seat === seat ? p.items.map(it => typeof it === 'string' ? it : {id: it.id, uses: it.uses}) : p.items.length, missed: p.missed, ...(state.map ? {place: p.place} : {})})),
    // What a chest holds stays secret until it is opened at a base.
    chests: state.chests.map(c => ({pos: c.pos, type: c.type})),
    items: g.itemTiles.filter(p => state.cooldown[p] == null),
    traps: state.traps.filter(t => t.owner === seat).map(t => t.pos),
    last: state.last, log: state.log.slice(-12), seq: state.seq, outcome: state.outcome
  };
  if (state.map) {
    Object.assign(out, {mapId: state.map, attacked: state.attacked, scooter: state.scooter,
      slots: me ? [slotsUsed(me), capacity(me)] : null,
      spots: mine && me.place == null ? trapSpots(state, me) : [],
      targets: mine && state.phase === 'roll' && !state.attacked ? (({sword, bow}) => ({sword, bow}))(targets(state, me)) : {sword: [], bow: []},
      // v2.4.4.4 (own fields: older checks compare `targets` whole): who you may rob on your tile, and your item offer.
      rob: mine && ['roll', 'move'].includes(state.phase) && !state.attacked ? targets(state, me).hand : [],
      offer: state.offer && state.offer.seat === seat ? {id: state.offer.id, uses: state.offer.uses} : null});
  }
  return out;
}

// ---- Computer player ---------------------------------------------------------------------------------------------
const LEVELS = {easy: {wander: 0.3, items: false}, normal: {wander: 0, items: true}, smart: {wander: 0, items: true, careful: true}};
function bot(state, seat, level, rng) {
  if (state.phase === 'finished' || state.turn !== seat) return null;
  if (state.map) return botV2(state, seat, level, rng);
  const me = state.players[seat], cfg = LEVELS[level] || LEVELS.normal, home = distances(me.base);
  const delay = 700 + rng() * 700;
  if (state.phase === 'roll') {
    if (cfg.items && me.carry && me.items.includes('recall') && home[me.pos] > 4) return {action: 'item', data: {item: 'recall'}, delay};
    if (cfg.items && me.items.includes('trap')) {
      const rivals = active(state).filter(p => p.seat !== seat), mine = distances(me.pos);
      const near = rivals.filter(p => mine[p.pos] <= 4).sort((a, b) => mine[a.pos] - mine[b.pos])[0];
      if (near) {
        const theirs = distances(near.pos);
        const spot = neighbours(me.pos).filter(p => !['B', '#'].includes(kind(p)) && !state.traps.some(t => t.pos === p) && !state.players.some(o => !o.out && o.pos === p))
          .sort((a, b) => theirs[a] - theirs[b])[0];
        if (spot != null) return {action: 'item', data: {item: 'trap', at: spot}, delay};
      }
    }
    return {action: 'roll', data: {}, delay};
  }
  const options = reach(me.pos, state.steps), tiles = Object.keys(options).map(Number);
  // Boots when three more steps reach home with a chest, or reach a chest.
  if (cfg.items && !state.boots && me.items.includes('boots')) {
    const more = reach(me.pos, state.steps + 3);
    const useful = me.carry ? more[me.base] != null && options[me.base] == null : state.chests.some(c => more[c.pos] != null && options[c.pos] == null);
    if (useful) return {action: 'item', data: {item: 'boots'}, delay};
  }
  if (rng() < cfg.wander) return {action: 'move', data: {to: tiles[Math.floor(rng() * tiles.length)]}, delay};
  const rivals = active(state).filter(p => p.seat !== seat);
  const score = to => {
    let s = 0;
    if (me.carry) {
      if (to === me.base) return 1000;
      s -= home[to] * 10;
      if (cfg.careful) for (const r of rivals) if (!r.carry && distances(r.pos)[to] <= 4) s -= 6;
    } else {
      const there = state.chests.find(c => c.pos === to);
      if (there) s += 100 + WORTH[there.type] * 10;
      else for (const c of state.chests) s = Math.max(s, WORTH[c.type] * 6 - distances(to)[c.pos] * 4);
      const target = rivals.find(r => r.pos === to);
      if (target) s += target.carry ? 60 * (target.pos === target.base ? 0.28 : 0.42) * WORTH[target.carry.type] / 3 : target.gold >= 2 ? 15 : -10;
    }
    if (kind(to) === '?' && state.cooldown[to] == null && me.items.length < 2) s += 12;
    if (kind(to) === 'q') s -= 4;
    if (me.carry && path(me.pos, to, state.steps)?.some(p => kind(p) === 'x')) s -= 40;
    if (state.traps.some(t => t.pos === to && t.owner === seat)) s -= 50;
    return s;
  };
  const best = tiles.sort((a, b) => score(b) - score(a) || a - b)[0];
  return {action: 'move', data: {to: best}, delay};
}

// The new rules' computer: the same habits on any map, plus the new items. It sees only what the page shows: its own
// items, everyone's gold, carried chest types and item counts.
// Chance that a die with `mine` added beats one with `theirs` added (ties lose).
function odds(mine, theirs) { let w = 0; for (let a = 1; a <= 6; a++) for (let d = 1; d <= 6; d++) if (a + mine > d + theirs) w++; return w / 36; }
function botV2(state, seat, level, rng) {
  const g = geo(state), me = state.players[seat], cfg = LEVELS[level] || LEVELS.normal, home = distancesOn(g, me.base);
  // Wait for the page to finish showing the last move before acting.
  const last = state.last, shown = last && last.seq === state.seq ? Math.min(3000, ((last.path?.length || 1) - 1) * 170 + (last.duel || last.shot ? 1500 : 0)) : 0;
  const delay = 700 + rng() * 700 + shown;
  const rivals = active(state).filter(p => p.seat !== seat), has = id => find(me, id) >= 0;
  const armed = has('knife') || has('sword') ? 2 : 0;
  // v2.4.4.4: an item that did not fit: take it when it is worth more than the cheapest items that make room.
  if (state.phase === 'offer') {
    const drop = cfg.items && state.offer ? makeRoom(me, state.offer) : null;
    return drop ? {action: 'swap', data: {drop}, delay} : {action: 'pass', data: {}, delay};
  }
  if (state.phase === 'roll') {
    if (cfg.items && me.carry && has('recall') && home[me.pos] > 6) return {action: 'item', data: {item: 'recall'}, delay};
    if (cfg.items && !state.attacked) {
      const aim = targets(state, me), worth = p => p.carry ? WORTH[p.carry.type] : 0;
      // v2.4.4.4: someone on this tile: rob a carrier, or one with gold when the odds are good.
      const mate = aim.hand.map(s => state.players[s]).sort((a, b) => worth(b) - worth(a) || b.gold - a.gold)[0];
      if (mate) {
        const p = odds(armed, mate.pos === mate.base ? 1 : 0);
        if (mate.carry ? p > 0.25 : mate.gold >= 2 && p > 0.6) return {action: 'attack', data: {with: 'hand', seat: mate.seat}, delay};
      }
      // A sword when someone next to you carries a chest, or (not the easy one) has gold to take.
      const near = aim.sword.map(s => state.players[s]).sort((a, b) => worth(b) - worth(a) || b.gold - a.gold)[0];
      if (near && (near.carry || (near.gold >= 2 && odds(2, near.pos === near.base ? 1 : 0) > 0.6))) return {action: 'attack', data: {with: 'sword', seat: near.seat}, delay};
      // A bow at a chest carrier (the one closest to home first); the careful one also shoots at items.
      const far = aim.bow.map(s => state.players[s]).filter(p => p.carry || (cfg.careful && p.items.length > 0))
        .sort((a, b) => worth(b) - worth(a) || distancesOn(g, a.base)[a.pos] - distancesOn(g, b.base)[b.pos])[0];
      if (far) return {action: 'attack', data: {with: 'bow', seat: far.seat}, delay};
    }
    if (cfg.items && has('trap')) {
      const mine = distancesOn(g, me.pos);
      const near = rivals.filter(p => mine[p.pos] <= 4).sort((a, b) => mine[a.pos] - mine[b.pos])[0];
      if (near) {
        const theirs = distancesOn(g, near.pos), spot = trapSpots(state, me).sort((a, b) => theirs[a] - theirs[b])[0];
        if (spot != null) return {action: 'item', data: {item: 'trap', at: spot}, delay};
      }
    }
    return {action: 'roll', data: {}, delay};
  }
  const options = reachOn(g, me.pos, state.steps), tiles = Object.keys(options).map(Number);
  // Boots when five more steps reach home with a chest, or reach a chest.
  if (cfg.items && !state.boots && has('boots')) {
    const more = reachOn(g, me.pos, state.steps + SPEC.boots.steps);
    const useful = me.carry ? more[me.base] != null && options[me.base] == null : state.chests.some(c => more[c.pos] != null && options[c.pos] == null);
    if (useful) return {action: 'item', data: {item: 'boots'}, delay};
  }
  if (rng() < cfg.wander) return {action: 'move', data: {to: tiles[Math.floor(rng() * tiles.length)]}, delay};
  const room = capacity(me) - slotsUsed(me), shielded = has('shield');
  const score = to => {
    let s = 0;
    if (me.carry) {
      if (to === me.base) return 1000;
      s -= home[to] * 10;
      if (cfg.careful) for (const r of rivals) if (!r.carry && distancesOn(g, r.pos)[to] <= 4) s -= 6;
    } else {
      // On the larger maps chests are often far away: the pull keeps falling with distance (no floor), and a rival
      // carrying a chest pulls too, so the computer always heads somewhere.
      const there = state.chests.find(c => c.pos === to), far = distancesOn(g, to);
      if (there) s += 100 + WORTH[there.type] * 10;
      else {
        let pull = -Infinity;
        for (const c of state.chests) pull = Math.max(pull, WORTH[c.type] * 6 - far[c.pos] * 4);
        for (const r of rivals) if (r.carry && r.pos !== r.base) pull = Math.max(pull, odds(armed, 0) * WORTH[r.carry.type] * 6 - far[r.pos] * 4);
        if (pull > -Infinity) s += pull;
      }
      // Staying put never starts a duel, nor does a move after this turn's attack (v2.4.4.4).
      const target = to !== me.pos && !state.attacked && rivals.find(r => r.pos === to);
      if (target) {
        const p = odds(armed, target.pos === target.base ? 1 : 0);
        s += target.carry ? 140 * p * WORTH[target.carry.type] / 3 - 30 : target.gold >= 2 ? 36 * p - 10 : -10;
      }
    }
    if (g.kind(to) === '?' && state.cooldown[to] == null && room > 0) s += 12;
    // Quicksand costs less than the step it saves (or the walk past it would never start); idling costs a little.
    if (g.kind(to) === 'q') s -= 2;
    if (to === me.pos) s -= 1;
    // The walk the server takes (round the spikes when it can).
    if (me.carry && !shielded && routeOn(g, me.pos, to, state.steps, true)?.some(p => g.kind(p) === 'x')) s -= 40;
    if (state.traps.some(t => t.pos === to && t.owner === seat)) s -= 50;
    return s;
  };
  const best = tiles.sort((a, b) => score(b) - score(a) || a - b)[0];
  return {action: 'move', data: {to: best}, delay};
}
// What an item is worth to the computer, per use left (a backpack for good).
const KEEP = {boots: 2.5, trap: 2, shield: 3, recall: 3, knife: 2, sword: 2, bow: 2, scooter: 1.2, buckler: 1.5};
const keepWorth = it => it.id === 'backpack' ? 10 : KEEP[it.id] * it.uses;
// The cheapest items to drop so `offer` fits, or null when the offer is not worth more than them.
function makeRoom(me, offer) {
  const loose = me.items.map((it, i) => i).filter(i => me.items[i].id !== 'backpack'), need = SPEC[offer.id].slots, cap = capacity(me);
  let best = null;
  for (let mask = 0; mask < 1 << loose.length; mask++) {
    const drop = loose.filter((i, k) => mask >> k & 1);
    const left = me.items.reduce((sum, it, i) => sum + (drop.includes(i) ? 0 : SPEC[it.id].slots), 0);
    if (left + need > cap) continue;
    const cost = drop.reduce((sum, i) => sum + keepWorth(me.items[i]), 0);
    if (!best || cost < best.cost) best = {drop, cost};
  }
  return best && keepWorth(offer) > best.cost ? best.drop : null;
}
const botKey = (state, seat, plan) => state.seq + ':' + plan.action;

function tally(previous, result) {
  const t = previous || {wins: {}, draws: 0, games: 0};
  const next = {wins: {...t.wins}, draws: t.draws, games: t.games + 1};
  if (result.winner == null) next.draws++; else next.wins[result.winner] = (next.wins[result.winner] || 0) + 1;
  return next;
}

module.exports = {id: 'treasure', seats: 2, seatCount, bots: ['easy', 'normal', 'smart'], away: 'autoplay', pausedActions: [], settings, setup, act, timeout, leave, view, bot, botKey, tally,
  reach, path, distances, MAP, SIZE, BASES, ITEMS, kind, LIMITS, MAPS, geometry, reachOn, pathOn, distancesOn, routeOn, checkWalk};
