'use strict';
// v2.4.4.3: 骰子抢宝箱 with maps — the shared map file, terrain (water, hills, portals, grass), item slots and uses,
// boots and scooter, knife and sword in duels, sword robberies and arrows, buckler and shield, places with no round
// limit, what each player sees, and computer games on every map.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const T = require('../play-treasure'), M = require('../play-treasure-maps');
const queue = values => { const list = values.slice(); return () => list.length ? list.shift() : 0.5; };
function ctx(rng = queue([])) { const c = {rng, timer: null, result: null}; Object.assign(c, {setTimer: ms => { c.timer = ms; }, clearTimer: () => { c.timer = null; }, finish: r => { c.result = r; }, auto: s => c.autos.push(s), autos: []}); return c; }
const die = n => (n - 0.5) / 6;  // the rng value that rolls n
const rejects = (fn, status, pattern) => assert.throws(fn, e => e.status === status && (!pattern || pattern.test(e.message)));
const canyon = (r, c) => r * 11 + c, jungle = (r, c) => r * 13 + c;
const item = (id, uses = M.ITEMS[id].uses) => ({id, uses});
const ids = p => p.items.map(i => i.id);
function room(map, players) {
  const config = T.settings({map, players, limit: 20}), c = ctx();
  const s = T.setup(config, players, c);
  s.chests = [];
  return {config, c, s};
}
// Make it `seat`'s turn in `phase` with `steps` to walk.
function turn(s, seat, phase = 'move', steps = 1) { Object.assign(s, {turn: seat, phase, steps, boots: false, attacked: false, scooter: false}); }

test('treasure maps: one shared file, mirrored maps, every open tile reachable', () => {
  const page = path.join(__dirname, '../../lab-service/public/games/play/treasure-maps.js');
  assert.ok(fs.readFileSync(page).equals(fs.readFileSync(path.join(__dirname, '../play-treasure-maps.js'))), 'the page copy is byte-identical');
  assert.deepEqual(M.ORDER, Object.keys(M.MAPS));
  assert.deepEqual(M.MAPS.starter.rows, T.MAP, 'the starter map is the old 7×7 map');
  assert.deepEqual(M.ORDER.map(id => [M.MAPS[id].rows.length, M.MAPS[id].goal]), [[7, 15], [11, 25], [13, 25], [15, 25]]);
  for (const id of M.ORDER) {
    const g = T.geometry(id), rows = g.rows, n = rows.length;
    assert.ok(rows.every((row, r) => row.length === n && /^[B.#~=^gqxo?cC]+$/.test(row) && row === [...row].reverse().join('') && row === rows[n - 1 - r]), id + ' is mirrored');
    assert.deepEqual(g.bases.map(p => g.kind(p)), ['B', 'B', 'B', 'B']);
    assert.equal(rows.join('').split('C').length - 1, 1, id + ' has one centre spot');
    const far = T.distancesOn(g, g.bases[0]);
    for (let p = 0; p < g.cells; p++) {
      if ('#~'.includes(g.kind(p))) continue;
      if (g.kind(p) === 'o') assert.equal(g.kind(g.land(p)), 'o', 'portals come in pairs');
      else assert.ok(far[p] != null, id + ': tile ' + p + ' can be reached');
    }
    for (const seats of [2, 3, 4]) assert.ok(M.MAPS[id].chests[seats] <= g.spawns.length);
  }
  for (const [id, spec] of Object.entries(M.ITEMS)) assert.ok(spec.slots <= M.CAPACITY && spec.uses >= 1 && spec.weight > 0, id);
  assert.deepEqual(M.POOLS.basic, T.ITEMS, 'the starter map hands out the old four items');
});

test('treasure maps: settings, hills, water, portals', () => {
  assert.deepEqual(T.settings({map: 'isles', players: 3}), {players: 3, limit: 20, map: 'isles'});
  assert.deepEqual(T.settings({map: 'canyon', rounds: 8, limit: 0}), {players: 2, limit: 0, map: 'canyon'}, 'no rounds with a map');
  assert.deepEqual(T.settings({}), {players: 2, limit: 20, rounds: 12}, 'no map: the old rules');
  for (const bad of [{map: 'moon'}, {map: 'toString'}, {map: 3}, {map: 'canyon', players: 5}]) rejects(() => T.settings(bad), 400);
  const C = T.geometry('canyon');
  assert.equal(T.reachOn(C, canyon(0, 0), 3)[canyon(0, 2)], 2);
  assert.equal(T.reachOn(C, canyon(0, 0), 3)[canyon(0, 3)], undefined, 'climbing a hill takes two steps');
  assert.equal(T.reachOn(C, canyon(0, 0), 4)[canyon(0, 3)], 4);
  assert.equal(T.reachOn(C, canyon(2, 5), 6)[canyon(3, 4)], undefined, 'water cannot be crossed');
  assert.equal(T.reachOn(C, canyon(2, 5), 1)[canyon(3, 5)], 1, 'bridges can');
  const J = T.geometry('jungle'), r = T.reachOn(J, jungle(4, 4), 1);
  assert.equal(r[jungle(8, 9)], 1, 'into a portal, out of the opposite one');
  assert.equal(r[jungle(4, 3)], undefined, 'nobody stops inside the portal they step into');
  assert.deepEqual(T.pathOn(J, jungle(4, 4), jungle(8, 9), 1), [jungle(4, 4), jungle(4, 3), jungle(8, 9)], 'the walk shows the jump');
  assert.equal(T.reachOn(J, jungle(2, 3), 3)[jungle(2, 4)], 1, 'into the quicksand');
  assert.equal(T.reachOn(J, jungle(2, 3), 3)[jungle(2, 5)], undefined, 'and it stops the walk');
});

test('treasure maps: setup, item slots, backpack, discarding, boots, scooter, shield on spikes', () => {
  const {config, c, s} = room('canyon', 3);
  assert.deepEqual([s.map, s.goal, s.maxRounds, s.placed], ['canyon', 25, null, 0]);
  assert.equal(T.setup(config, 3, ctx()).chests.length, 4);
  assert.equal(T.setup(T.settings({map: 'isles', players: 4}), 4, ctx()).chests.length, 6);
  assert.deepEqual(s.players.map(p => p.place), [null, null, null]);
  const me = s.players[0];
  // Three slots full: a backpack (no slot) still goes in; then there are six.
  me.items = [item('sword'), item('knife')]; me.pos = canyon(0, 5); turn(s, 0); c.rng = queue([0.99]);
  T.act(s, 0, 'move', {to: canyon(0, 4)}, config, c);
  assert.deepEqual(ids(me), ['sword', 'knife', 'backpack']); assert.ok(s.cooldown[canyon(0, 4)] != null);
  assert.deepEqual(T.view(s, 0).slots, [3, 6]); assert.equal(T.view(s, 1).slots[1], 3);
  // v2.4.4.4: an item that does not fit is offered (treasure-moves.test.js); leaving it empties the tile.
  me.items = [item('backpack'), item('scooter'), item('buckler')]; me.pos = canyon(0, 5); turn(s, 0); c.rng = queue([]);
  T.act(s, 0, 'move', {to: canyon(0, 6)}, config, c);
  assert.deepEqual([me.items.length, s.phase, s.offer.id], [3, 'offer', 'knife']); assert.ok(s.cooldown[canyon(0, 6)] != null);
  T.act(s, 0, 'pass', {}, config, c); assert.deepEqual([s.log.at(-1).kind, s.turn, s.offer], ['pass', 1, null]);
  turn(s, 0, 'roll');
  rejects(() => T.act(s, 0, 'discard', {item: 'backpack'}, config, c), 400, /背包/);
  rejects(() => T.act(s, 0, 'discard', {item: 'bow'}, config, c), 400);
  T.act(s, 0, 'discard', {item: 'buckler'}, config, c); assert.deepEqual(ids(me), ['backpack', 'scooter']);
  rejects(() => T.act(s, 0, 'item', {item: 'scooter'}, config, c), 400, /自动/);
  // The scooter rides along: +3 on the roll and one use each time; a chest still costs a step.
  me.items = [item('scooter', 2)]; me.carry = {type: 'wood', value: 3}; c.rng = queue([die(2)]);
  T.act(s, 0, 'roll', {}, config, c);
  assert.deepEqual([s.roll, s.steps, s.scooter, me.items[0].uses], [2, 4, true, 1]);
  me.carry = null; turn(s, 0, 'roll'); c.rng = queue([die(2)]);
  T.act(s, 0, 'roll', {}, config, c); assert.equal(s.steps, 5); assert.deepEqual(me.items, [], 'used up');
  // Boots: by hand after rolling, +5, once a turn, two uses.
  me.items = [item('boots')]; me.pos = canyon(0, 1); turn(s, 0, 'roll');
  rejects(() => T.act(s, 0, 'item', {item: 'boots'}, config, c), 409);
  c.rng = queue([die(1)]); T.act(s, 0, 'roll', {}, config, c);
  T.act(s, 0, 'item', {item: 'boots'}, config, c); assert.deepEqual([s.steps, me.items[0].uses], [6, 1]);
  rejects(() => T.act(s, 0, 'item', {item: 'boots'}, config, c), 409);
  T.act(s, 0, 'move', {to: me.pos}, config, c); assert.equal(s.turn, 1);
  turn(s, 0); T.act(s, 0, 'item', {item: 'boots'}, config, c); assert.deepEqual(me.items, []);
  // A shield keeps the chest on spikes; without one it falls there and stays even if you stop on the spikes.
  me.pos = canyon(4, 5); me.carry = {type: 'silver', value: 5}; me.items = [item('shield')]; turn(s, 0);
  T.act(s, 0, 'move', {to: canyon(4, 4)}, config, c);
  assert.equal(me.carry.type, 'silver'); assert.deepEqual(me.items, []); assert.deepEqual([s.log.at(-1).kind, s.log.at(-1).blocked], ['spike', true]);
  me.pos = canyon(4, 5); turn(s, 0);
  T.act(s, 0, 'move', {to: canyon(4, 4)}, config, c);
  assert.equal(me.carry, null); assert.ok(s.chests.some(ch => ch.pos === canyon(4, 4) && ch.type === 'silver'));
});

test('treasure maps: knife and sword in duels, sword robbery, arrows, buckler and shield, traps', () => {
  const {config, c, s} = room('canyon', 3);
  const [a, b, d] = s.players;
  // Knife: +2 to the attacker's die (1 + 2 beats 2) and one use gone.
  a.pos = canyon(0, 1); a.items = [item('knife')]; b.pos = canyon(0, 2); b.carry = {type: 'gold', value: 8}; turn(s, 0); c.rng = queue([die(1), die(2)]);
  T.act(s, 0, 'move', {to: canyon(0, 2)}, config, c);
  assert.deepEqual([s.last.duel.ab, s.last.duel.won, a.carry?.type, a.items[0].uses], [2, true, 'gold', 1]);
  // Both armed: 3 + 2 beats 2 + 2; the attacker's knife is used up, the defender's loses a use.
  a.carry = null; a.pos = canyon(0, 1); b.carry = {type: 'wood', value: 3}; b.items = [item('knife')]; turn(s, 0); c.rng = queue([die(3), die(2)]);
  T.act(s, 0, 'move', {to: canyon(0, 2)}, config, c);
  assert.deepEqual([s.last.duel.db, s.last.duel.won, a.items.length, b.items[0].uses], [2, true, 0, 1]);
  // A buckler stops a duel lost to a weapon, but not a plain one.
  a.carry = null; a.pos = canyon(0, 1); a.items = [item('knife')]; b.carry = {type: 'wood', value: 3}; b.items = [item('buckler')]; turn(s, 0); c.rng = queue([die(6), die(1)]);
  T.act(s, 0, 'move', {to: canyon(0, 2)}, config, c);
  assert.deepEqual([s.last.duel.took, b.carry?.type, b.items[0].uses, a.carry], ['buckler', 'wood', 2, null]);
  a.pos = canyon(0, 1); a.items = []; turn(s, 0); c.rng = queue([die(6), die(1)]);
  T.act(s, 0, 'move', {to: canyon(0, 2)}, config, c);
  assert.deepEqual([s.last.duel.took, a.carry?.type], ['chest', 'wood']);
  // Sword: before rolling, rob someone on your tile or next to it (+2), once a turn.
  a.carry = null; a.pos = canyon(0, 1); a.items = [item('sword')]; b.pos = canyon(1, 2); b.carry = {type: 'silver', value: 5}; b.items = []; turn(s, 0, 'roll');
  assert.deepEqual(T.view(s, 0).targets.sword, []);
  rejects(() => T.act(s, 0, 'attack', {with: 'sword', seat: 1}, config, c), 400, /宝剑/);
  rejects(() => T.act(s, 0, 'attack', {with: 'bow', seat: 1}, config, c), 400, /没有/);
  a.pos = canyon(0, 2);
  assert.deepEqual(T.view(s, 0).targets.sword, [1]); assert.deepEqual(T.view(s, 1).targets.sword, [], 'only the player whose turn it is');
  c.rng = queue([die(3), die(4)]); T.act(s, 0, 'attack', {with: 'sword', seat: 1}, config, c);
  assert.deepEqual([s.last.duel.grab, s.last.duel.won, a.carry?.type, a.items[0].uses, s.phase, s.attacked], [true, true, 'silver', 2, 'roll', true]);
  rejects(() => T.act(s, 0, 'attack', {with: 'sword', seat: 1}, config, c), 409);
  T.act(s, 0, 'roll', {}, config, c); rejects(() => T.act(s, 0, 'attack', {with: 'sword', seat: 1}, config, c), 409);
  // Bow: up to 5 tiles; the target rolls, under 5 drops the chest next to them.
  a.carry = null; a.items = [item('bow')]; d.pos = canyon(3, 1); d.carry = {type: 'wood', value: 3}; turn(s, 0, 'roll');
  assert.deepEqual(T.view(s, 0).targets.bow, [1, 2]);
  c.rng = queue([die(3), 0]); T.act(s, 0, 'attack', {with: 'bow', seat: 2}, config, c);
  assert.deepEqual([s.last.shot.hit, s.last.shot.lost, d.carry, a.items[0].uses], [true, 'chest', null, 2]);
  assert.ok(s.chests.some(ch => ch.pos === canyon(2, 1) && ch.type === 'wood'), 'knocked next to them');
  d.carry = {type: 'wood', value: 3}; turn(s, 0, 'roll'); c.rng = queue([die(5)]);
  T.act(s, 0, 'attack', {with: 'bow', seat: 2}, config, c);
  assert.deepEqual([s.last.shot.hit, d.carry.type], [false, 'wood']);
  // Grass and their own base are out of reach; out of range too.
  a.items = [item('bow')]; d.pos = canyon(1, 3); turn(s, 0, 'roll'); assert.ok(!T.view(s, 0).targets.bow.includes(2), 'grass');
  a.pos = canyon(0, 6); d.pos = d.base; assert.ok(!T.view(s, 0).targets.bow.includes(2), 'base');
  a.pos = canyon(0, 2); d.pos = canyon(5, 1); assert.ok(!T.view(s, 0).targets.bow.includes(2), 'six tiles away');
  // A hit with no chest costs an item (never the backpack); buckler first, then shield, stop it.
  d.pos = canyon(3, 1); d.carry = null; d.items = [item('knife'), item('backpack')]; turn(s, 0, 'roll'); c.rng = queue([die(1), 0]);
  T.act(s, 0, 'attack', {with: 'bow', seat: 2}, config, c); assert.deepEqual([s.last.shot.lost, ids(d)], ['item', ['backpack']]);
  d.items = [item('shield'), item('buckler')]; d.carry = {type: 'gold', value: 7}; turn(s, 0, 'roll'); a.items = [item('bow')]; c.rng = queue([die(1)]);
  T.act(s, 0, 'attack', {with: 'bow', seat: 2}, config, c); assert.deepEqual([s.last.shot.lost, d.items[1].uses, d.carry.type], ['buckler', 2, 'gold']);
  d.items = [item('shield')]; turn(s, 0, 'roll'); c.rng = queue([die(1)]);
  T.act(s, 0, 'attack', {with: 'bow', seat: 2}, config, c); assert.deepEqual([s.last.shot.lost, d.items, d.carry.type], ['shield', [], 'gold']);
  // A buckler does not stop a trap; a shield does.
  a.pos = canyon(5, 4); a.items = [item('trap')]; turn(s, 0, 'roll');
  assert.ok(T.view(s, 0).spots.includes(canyon(5, 3)), 'a bridge is a fine spot');
  rejects(() => T.act(s, 0, 'item', {item: 'trap', at: canyon(4, 3)}, config, c), 400, /暗夹/);
  T.act(s, 0, 'item', {item: 'trap', at: canyon(5, 3)}, config, c);
  b.pos = canyon(5, 2); b.items = [item('buckler')]; b.carry = {type: 'wood', value: 2}; b.gold = 4; a.gold = 0; turn(s, 1, 'move', 2);
  T.act(s, 1, 'move', {to: canyon(5, 4)}, config, c);
  assert.deepEqual([b.pos, b.carry, b.gold, a.gold, b.items[0].uses], [canyon(5, 3), null, 2, 2, 3]);
});

test('treasure maps: places instead of rounds, leaving, what each player sees', () => {
  let {config, c, s} = room('canyon', 3);
  const [a, b, d] = s.players;
  a.items = [item('trap')]; s.traps = [{pos: canyon(5, 3), owner: 0}];
  a.gold = 24; a.carry = {type: 'wood', value: 3}; a.pos = canyon(0, 1); turn(s, 0);
  T.act(s, 0, 'move', {to: a.base}, config, c);
  assert.deepEqual([a.place, a.items, s.traps, s.turn, c.result], [1, [], [], 1, null], 'first place leaves the board');
  assert.equal(s.log.at(-1).kind, 'place');
  T.act(s, 1, 'roll', {}, config, c); T.act(s, 1, 'move', {to: b.pos}, config, c); assert.equal(s.turn, 2);
  T.act(s, 2, 'roll', {}, config, c); T.act(s, 2, 'move', {to: d.pos}, config, c);
  assert.deepEqual([s.turn, s.round], [1, 2], 'seat 0 is skipped');
  b.gold = 22; b.carry = {type: 'silver', value: 4}; b.pos = canyon(10, 9); turn(s, 1);
  T.act(s, 1, 'move', {to: b.base}, config, c);
  assert.deepEqual([b.place, d.place, s.phase, c.result.winner, c.result.reason], [2, 3, 'finished', 0, 'goal']);
  assert.deepEqual(c.result.ranking.map(r => [r.seat, r.place]), [[0, 1], [1, 2], [2, 3]]);
  assert.equal(T.bot(s, s.turn, 'normal', Math.random), null);
  // Two players: the first one there ends it.
  ({config, c, s} = room('isles', 2));
  s.players[1].gold = 30; s.players[0].gold = 24; s.players[0].carry = {type: 'wood', value: 2}; s.players[0].pos = 1; turn(s, 0);
  T.act(s, 0, 'move', {to: 0}, config, c);
  assert.deepEqual([c.result.winner, c.result.ranking.map(r => r.place)], [0, [1, 2]]);
  // Someone leaves after the first place: the last one takes the next place.
  ({config, c, s} = room('jungle', 3));
  s.players[0].gold = 25; s.players[0].carry = {type: 'wood', value: 2}; s.players[0].pos = 1; turn(s, 0);
  T.act(s, 0, 'move', {to: 0}, config, c);
  T.leave(s, 0, config, c); assert.equal(s.players[0].out, false, 'a placed player leaving changes nothing');
  s.players[1].carry = {type: 'gold', value: 8};
  T.leave(s, 1, config, c);
  assert.deepEqual([c.result.winner, c.result.reason, c.result.ranking.map(r => [r.seat, r.place, r.out])], [0, 'left', [[0, 1, false], [2, 2, false], [1, null, true]]]);
  assert.ok(s.chests.some(ch => ch.type === 'gold'), 'the leaver drops the chest');
  // The view: own items with uses; others only a count; the map and places.
  ({config, c, s} = room('isles', 3));
  s.players[1].items = [item('bow', 2), item('backpack')];
  const mine = T.view(s, 1), theirs = T.view(s, 0);
  assert.deepEqual(mine.players[1].items, [{id: 'bow', uses: 2}, {id: 'backpack', uses: 1}]); assert.equal(theirs.players[1].items, 2);
  assert.deepEqual([theirs.mapId, theirs.size, theirs.map.length, theirs.maxRounds, theirs.goal, theirs.players[0].place], ['isles', 15, 15, null, 25, null]);
  assert.deepEqual([theirs.spots.length > 0, mine.spots], [true, []], 'trap spots only for the player whose turn it is');
  assert.ok(!JSON.stringify(theirs).includes('"value"'), 'chest contents stay hidden');
  // A timed-out turn is played by the computer, as before.
  T.timeout(s, config, c); assert.equal(s.phase, 'move'); T.timeout(s, config, c); assert.deepEqual([s.turn, c.autos], [1, [0]]);
});

test('treasure maps: computer games finish on every map', t => {
  let seed = 11; const rng = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
  const levels = ['normal', 'smart', 'easy', 'normal'], report = [];
  for (const map of M.ORDER) for (const players of [2, 3, 4]) {
    const config = T.settings({map, players, limit: 0}), c = ctx(rng), s = T.setup(config, players, c), start = s.chests.length;
    let moves = 0;
    for (; moves < 40000 && !c.result; moves++) {
      const plan = T.bot(s, s.turn, levels[s.turn], rng);
      assert.ok(plan && plan.delay > 0);
      T.act(s, s.turn, plan.action, plan.data, config, c);
      for (const p of s.players) {
        assert.ok(p.gold >= 0);
        assert.ok(p.items.reduce((n, it) => n + M.ITEMS[it.id].slots, 0) <= (p.items.some(it => it.id === 'backpack') ? 6 : 3));
        if (M.MAPS[map].pool === 'basic') assert.ok(p.items.every(it => M.POOLS.basic.includes(it.id)));
      }
      assert.ok(s.chests.length + s.players.filter(p => p.carry).length >= start);
    }
    assert.ok(c.result, map + ' with ' + players + ' players finishes');
    assert.deepEqual(c.result.ranking.map(r => r.place).sort(), Array.from({length: players}, (_, i) => i + 1));
    report.push(map + '/' + players + ': ' + c.result.rounds + ' rounds');
  }
  t.diagnostic(report.join(', '));
});
