'use strict';
// v2.4.4.4: 骰子抢宝箱 — walks the player picks (and the server's own walk round spikes while carrying), the item
// that does not fit (swap or pass, by hand, on a timeout and by the computer), and robbing someone on your tile before
// or after rolling with one attack a turn. Old rooms (no map) only gain the picked walk.
const test = require('node:test'), assert = require('node:assert/strict');
const T = require('../play-treasure'), M = require('../play-treasure-maps');
const queue = values => { const list = values.slice(); return () => list.length ? list.shift() : 0.5; };
function ctx(rng = queue([])) { const c = {rng, timer: null, result: null}; Object.assign(c, {setTimer: ms => { c.timer = ms; }, clearTimer: () => { c.timer = null; }, finish: r => { c.result = r; }, auto: s => c.autos.push(s), autos: []}); return c; }
const die = n => (n - 0.5) / 6;
const rejects = (fn, status, pattern) => assert.throws(fn, e => e.status === status && (!pattern || pattern.test(e.message)));
const canyon = (r, c) => r * 11 + c, jungle = (r, c) => r * 13 + c, isles = (r, c) => r * 15 + c;
const item = (id, uses = M.ITEMS[id].uses) => ({id, uses});
const ids = p => p.items.map(i => i.id);
function room(map, players) {
  const config = T.settings(map ? {map, players, limit: 20} : {players, limit: 20}), c = ctx();
  const s = T.setup(config, players, c);
  s.chests = [];
  return {config, c, s};
}
function turn(s, seat, phase = 'move', steps = 1) { Object.assign(s, {turn: seat, phase, steps, boots: false, attacked: false, scooter: false}); }

test('treasure walks: the server goes round spikes with a chest; a picked walk is checked', () => {
  const I = T.geometry('isles'), spikes = walk => walk.filter(p => I.kind(p) === 'x').length;
  // From the volcano's centre the short way north crosses spikes; five steps go round them over the hill.
  assert.deepEqual(T.pathOn(I, isles(7, 7), isles(5, 7), 5), [isles(7, 7), isles(6, 7), isles(5, 7)]);
  const round = T.routeOn(I, isles(7, 7), isles(5, 7), 5, true);
  assert.deepEqual([round.length, spikes(round), round[0], round.at(-1)], [5, 0, isles(7, 7), isles(5, 7)]);
  assert.ok(T.checkWalk(I, isles(7, 7), round, 5), 'the server walk is a valid walk');
  assert.deepEqual(T.routeOn(I, isles(7, 7), isles(5, 7), 4, true), [isles(7, 7), isles(6, 7), isles(5, 7)], 'too far round: the fewest spikes that fit');
  assert.deepEqual(T.routeOn(I, isles(7, 7), isles(5, 7), 5, false), T.pathOn(I, isles(7, 7), isles(5, 7), 5));
  // Picked walks: start where you stand, one tile at a time, hills cost two, no tile twice, quicksand ends it, portals.
  const C = T.geometry('canyon'), J = T.geometry('jungle');
  assert.ok(T.checkWalk(C, canyon(0, 1), [canyon(0, 1)], 1), 'staying');
  assert.ok(T.checkWalk(C, canyon(0, 1), [canyon(0, 1), canyon(0, 2), canyon(1, 2)], 2));
  for (const [walk, steps, why] of [
    [[canyon(0, 2), canyon(0, 1)], 3, 'not from where you stand'], [[canyon(0, 1), canyon(0, 3)], 3, 'a jump'],
    [[canyon(0, 1), canyon(0, 2), canyon(0, 1)], 3, 'back onto a tile'], [[canyon(0, 1), canyon(0, 2), canyon(0, 3)], 2, 'the hill costs two'],
    [[canyon(0, 1), canyon(1, 1)], 3, 'rock'], [[canyon(0, 1), 'x'], 3, 'not a tile'], [[canyon(0, 1), canyon(0, 2), canyon(1, 2), canyon(2, 2)], 2, 'too long'],
    [[], 3, 'empty'], ['1,2', 3, 'not a list']
  ]) assert.equal(T.checkWalk(C, canyon(0, 1), walk, steps), null, why);
  assert.ok(T.checkWalk(C, canyon(0, 2), [canyon(0, 2), canyon(0, 3)], 2), 'a hill with two steps');
  assert.equal(T.checkWalk(J, jungle(2, 3), [jungle(2, 3), jungle(2, 4), jungle(2, 5)], 3), null, 'quicksand ends the walk');
  assert.ok(T.checkWalk(J, jungle(2, 4), [jungle(2, 4), jungle(2, 3)], 3), 'but you may leave the quicksand you stand on');
  assert.ok(T.checkWalk(J, jungle(4, 4), [jungle(4, 4), jungle(4, 3), jungle(8, 9)], 1), 'into a portal, out of its pair');
  assert.equal(T.checkWalk(J, jungle(4, 4), [jungle(4, 4), jungle(4, 3)], 1), null, 'nobody stops inside a portal');
  assert.equal(T.checkWalk(J, jungle(4, 4), [jungle(4, 4), jungle(4, 3), jungle(4, 2)], 3), null, 'a portal leads to its pair only');
});

test('treasure walks: moves with and without a picked walk, on a map and in an old room', () => {
  let {config, c, s} = room('isles', 2);
  const me = s.players[0];
  // No walk named, carrying: round the spikes.
  me.pos = isles(7, 7); me.carry = {type: 'silver', value: 5}; turn(s, 0, 'move', 5);
  T.act(s, 0, 'move', {to: isles(5, 7)}, config, c);
  assert.deepEqual([me.pos, me.carry?.type, s.last.path.some(p => T.geometry('isles').kind(p) === 'x')], [isles(5, 7), 'silver', false]);
  // The player's own walk over the spikes: the chest falls there.
  me.pos = isles(7, 7); turn(s, 0, 'move', 5);
  T.act(s, 0, 'move', {path: [isles(7, 7), isles(6, 7), isles(5, 7)]}, config, c);
  assert.deepEqual([me.pos, me.carry, s.last.path], [isles(5, 7), null, [isles(7, 7), isles(6, 7), isles(5, 7)]]);
  assert.ok(s.chests.some(ch => ch.pos === isles(6, 7) && ch.type === 'silver'));
  turn(s, 0, 'move', 2);
  rejects(() => T.act(s, 0, 'move', {path: [isles(5, 7), isles(6, 7), isles(7, 7), isles(7, 6)]}, config, c), 400, /路线/);
  rejects(() => T.act(s, 0, 'move', {path: [isles(5, 6)]}, config, c), 400, /路线/);
  assert.equal(s.turn, 0, 'a refused walk changes nothing');
  // A walk ending on someone starts a duel; a walk of one tile (staying) does not.
  const rival = s.players[1]; rival.pos = isles(5, 6); c.rng = queue([die(6), die(1)]);
  T.act(s, 0, 'move', {path: [isles(5, 7), isles(5, 6)]}, config, c);
  assert.equal(s.last.duel.won, true);
  // An old room (no map) takes a picked walk too, with the old ground.
  ({config, c, s} = room(null, 2));
  s.players[0].pos = 1; turn(s, 0, 'move', 2);
  T.act(s, 0, 'move', {path: [1, 2, 9]}, config, c);
  assert.deepEqual([s.players[0].pos, s.last.path, s.turn], [9, [1, 2, 9], 1]);
  turn(s, 0, 'move', 2); s.players[0].pos = 1;
  rejects(() => T.act(s, 0, 'move', {path: [1, 8]}, config, c), 400, /路线/);
});

test('treasure offers: an item that does not fit, swapped, passed, timed out, chosen by the computer', () => {
  const {config, c, s} = room('canyon', 3);
  const me = s.players[0];
  me.items = [item('backpack'), item('scooter'), item('buckler')]; me.pos = canyon(0, 5); turn(s, 0); c.rng = queue([0.5]);
  T.act(s, 0, 'move', {to: canyon(0, 6)}, config, c);
  assert.deepEqual([s.phase, s.turn, s.offer, s.log.at(-1).kind], ['offer', 0, {seat: 0, id: 'knife', uses: 2}, 'offer']);
  assert.ok(s.cooldown[canyon(0, 6)] != null, 'the tile is empty either way');
  assert.deepEqual([T.view(s, 0).offer, T.view(s, 1).offer], [{id: 'knife', uses: 2}, null]);
  assert.ok(!JSON.stringify(T.view(s, 1)).includes('knife'), 'others do not see what it is');
  for (const action of ['roll', 'move', 'discard']) rejects(() => T.act(s, 0, action, {to: me.pos, item: 'scooter'}, config, c), 409);
  rejects(() => T.act(s, 1, 'pass', {}, config, c), 409, /轮到/);
  rejects(() => T.act(s, 0, 'swap', {drop: [0]}, config, c), 400, /背包/);
  rejects(() => T.act(s, 0, 'swap', {}, config, c), 400, /不够/);
  for (const drop of [[7], [1, 1], 'x', [-1], [1.5]]) rejects(() => T.act(s, 0, 'swap', {drop}, config, c), 400, /不对/);
  T.act(s, 0, 'swap', {drop: [2]}, config, c);
  assert.deepEqual([ids(me), me.items[2].uses, s.turn, s.phase, s.offer, s.log.at(-1)], [['backpack', 'scooter', 'knife'], 2, 1, 'roll', null, {seq: s.seq - 1, kind: 'swap', seat: 0, dropped: 1}]);
  rejects(() => T.act(s, 1, 'swap', {drop: []}, config, c), 409, /待选/);
  // Leaving it.
  me.items = [item('backpack'), item('scooter'), item('buckler')]; me.pos = canyon(0, 5); delete s.cooldown[canyon(0, 4)]; turn(s, 0); c.rng = queue([0.5]);
  T.act(s, 0, 'move', {to: canyon(0, 4)}, config, c);
  T.act(s, 0, 'pass', {}, config, c);
  assert.deepEqual([ids(me), s.turn, s.log.at(-1).kind], [['backpack', 'scooter', 'buckler'], 1, 'pass']);
  assert.ok(s.cooldown[canyon(0, 4)] != null);
  // Time runs out: the computer decides (a knife is worth less than the buckler it would cost).
  s.cooldown = {}; me.pos = canyon(0, 5); turn(s, 0); c.rng = queue([0.5]);
  T.act(s, 0, 'move', {to: canyon(0, 4)}, config, c); assert.equal(s.phase, 'offer');
  T.timeout(s, config, c);
  assert.deepEqual([s.turn, s.log.at(-1).kind, me.missed, ids(me)], [1, 'pass', 1, ['backpack', 'scooter', 'buckler']]);
  // A sword is worth the buckler; the easy computer never swaps.
  s.offer = {seat: 0, id: 'sword', uses: 3}; turn(s, 0, 'offer');
  assert.deepEqual(T.bot(s, 0, 'normal', () => 0.5).action, 'swap'); assert.deepEqual(T.bot(s, 0, 'normal', () => 0.5).data, {drop: [2]});
  assert.equal(T.bot(s, 0, 'easy', () => 0.5).action, 'pass');
  // Leaving the room while choosing ends the turn and the offer.
  T.leave(s, 0, config, c);
  assert.deepEqual([s.offer, s.turn, s.phase], [null, 1, 'roll']);
  // The starter map offers its own four items only.
  const st = room('starter', 2), p = st.s.players[0];
  p.items = [item('boots'), item('trap'), item('shield')]; p.pos = 2; turn(st.s, 0); st.c.rng = queue([0.99]);
  T.act(st.s, 0, 'move', {to: 3}, st.config, st.c);
  assert.deepEqual([st.s.phase, st.s.offer.id], ['offer', 'recall']);
  T.act(st.s, 0, 'swap', {drop: [0]}, st.config, st.c);
  assert.deepEqual(ids(p), ['trap', 'shield', 'recall']);
});

test('treasure robbery on one tile: before or after rolling, one attack a turn', () => {
  const {config, c, s} = room('canyon', 3);
  const [a, b, d] = s.players;
  a.pos = b.pos = canyon(0, 2); b.carry = {type: 'gold', value: 8}; d.pos = canyon(0, 1); turn(s, 0, 'roll');
  const view = T.view(s, 0);
  assert.deepEqual([view.rob, T.view(s, 1).rob, Object.keys(view.targets)], [[1], [], ['sword', 'bow']], 'older checks compare targets whole');
  rejects(() => T.act(s, 0, 'attack', {with: 'hand', seat: 2}, config, c), 400, /同一格/);
  rejects(() => T.act(s, 0, 'attack', {with: 'hand', seat: 9}, config, c), 400);
  c.rng = queue([die(5), die(2)]);
  T.act(s, 0, 'attack', {with: 'hand', seat: 1}, config, c);
  assert.deepEqual([s.last.duel.won, s.last.duel.grab, a.carry?.type, b.carry, s.phase, s.attacked, T.view(s, 0).rob], [true, false, 'gold', null, 'roll', true, []]);
  rejects(() => T.act(s, 0, 'attack', {with: 'hand', seat: 1}, config, c), 409, /攻击过/);
  // Then rolling and ending the move on someone else: no second robbery.
  c.rng = queue([die(2)]); T.act(s, 0, 'roll', {}, config, c);
  const duels = s.log.filter(e => e.kind === 'duel').length;
  T.act(s, 0, 'move', {to: canyon(0, 1)}, config, c);
  assert.deepEqual([a.pos, d.pos, s.log.filter(e => e.kind === 'duel').length, s.turn], [canyon(0, 1), canyon(0, 1), duels, 1]);
  // After rolling: rob, then still walk. A lost robbery costs a gold coin.
  a.carry = null; a.gold = 3; b.pos = a.pos = canyon(5, 4); turn(s, 0, 'roll'); c.rng = queue([die(3)]);
  T.act(s, 0, 'roll', {}, config, c);
  assert.deepEqual(T.view(s, 0).rob, [1]);
  c.rng = queue([die(1), die(6)]); T.act(s, 0, 'attack', {with: 'hand', seat: 1}, config, c);
  assert.deepEqual([s.last.duel.won, a.gold, s.phase, s.steps], [false, 2, 'move', 3]);
  T.act(s, 0, 'move', {to: canyon(5, 5)}, config, c); assert.equal(s.turn, 1);
  // Weapons still count in the duel: a knife adds two.
  a.pos = b.pos = canyon(5, 4); a.items = [item('knife')]; b.carry = {type: 'wood', value: 2}; turn(s, 0, 'roll'); c.rng = queue([die(2), die(3)]);
  T.act(s, 0, 'attack', {with: 'hand', seat: 1}, config, c);
  assert.deepEqual([s.last.duel.ab, s.last.duel.won, a.carry?.type, a.items[0].uses], [2, true, 'wood', 1]);
  // A bow shot is this turn's attack too.
  a.items = [item('bow')]; a.carry = null; a.pos = canyon(5, 4); b.pos = canyon(5, 6); d.pos = canyon(5, 5); turn(s, 0, 'roll'); c.rng = queue([die(6), die(2)]);
  T.act(s, 0, 'attack', {with: 'bow', seat: 1}, config, c);
  assert.deepEqual([s.last.shot.hit, s.attacked], [false, true]);
  T.act(s, 0, 'roll', {}, config, c);
  const before = s.log.filter(e => e.kind === 'duel').length;
  T.act(s, 0, 'move', {to: canyon(5, 5)}, config, c);
  assert.deepEqual([a.pos, s.log.filter(e => e.kind === 'duel').length, s.turn], [canyon(5, 5), before, 1], 'no robbery after the shot');
  // Not in the item offer, not in old rooms.
  a.pos = b.pos = canyon(5, 4); turn(s, 0, 'offer'); s.offer = {seat: 0, id: 'sword', uses: 3};
  rejects(() => T.act(s, 0, 'attack', {with: 'hand', seat: 1}, config, c), 409);
  const old = room(null, 2); old.s.players[1].pos = old.s.players[0].pos; turn(old.s, 0, 'roll');
  rejects(() => T.act(old.s, 0, 'attack', {with: 'hand', seat: 1}, old.config, old.c), 400, /未知/);
  // The computer robs a chest carrier on its tile before rolling.
  s.offer = null; a.items = []; a.carry = null; b.carry = {type: 'gold', value: 8}; turn(s, 0, 'roll');
  assert.deepEqual(T.bot(s, 0, 'normal', () => 0.5), {action: 'attack', data: {with: 'hand', seat: 1}, delay: T.bot(s, 0, 'normal', () => 0.5).delay});
});
