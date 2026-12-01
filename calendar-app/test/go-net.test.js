'use strict';
// v2.4.5.1: the Go network — the model file, the forward pass on empty boards, ladder features, the input planes,
// tactics with search, dead stones by ownership, the worker thread, and counting from the network's view.
const test = require('node:test'), assert = require('node:assert/strict');
const crypto = require('node:crypto'), fs = require('node:fs'), path = require('node:path');
process.env.GARYHUB_GO_TIME_SCALE = '0.1';
const go = require('../go-net');
const think = require('../go-think');
const S = require('../play-stones');

const FILE = path.join(__dirname, '..', 'go-net', 'g170-b6c96-s175395328-d26788732.bin.gz');
const net = go.load(FILE);
const at = (x, y, n) => y * n + x;
const best = e => { let b = 0; e.prior.forEach((v, i) => { if (v > e.prior[b]) b = i; }); return e.moves[b]; };
// Moves alternate black, white, …; null is a pass.
const moves = list => list.map((p, i) => ({c: i % 2 ? 'w' : 'b', p: p == null ? -1 : p}));

test('the model file is the released g170 b6c96 network and parses to the end', () => {
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(FILE)).digest('hex'), 'f57fddf4672364d385d6ab177364ab819810d1123e229cb2649c4f337a2160b1');
  const m = net.model;
  assert.deepEqual([m.name, m.version, m.trunk.channels, m.trunk.blocks.length], ['g170-b6c96-s175395328-d26788732', 8, 96, 6]);
  assert.deepEqual(m.trunk.blocks.map(b => b.kind), ['ordinary_block', 'ordinary_block', 'gpool_block', 'ordinary_block', 'gpool_block', 'ordinary_block']);
  assert.throws(() => go.parse(Buffer.from('broken 7 22 19')), /version 8/);
});

test('empty boards: sensible openings and an even game at 7.5 komi', () => {
  for (const n of [9, 13, 19]) {
    const e = go.evaluate(net, go.position(n, 7.5), () => 0), p = best(e), x = p % n, y = Math.floor(p / n), line = Math.min(x, y, n - 1 - x, n - 1 - y);
    assert.ok(n === 9 ? line >= 2 : line === 2 || line === 3, n + 'x' + n + ' opens on line ' + line);
    assert.ok(e.win > 0.3 && e.win < 0.7, 'black wins ' + e.win);
    assert.ok(Math.abs(e.lead) < 5, 'lead ' + e.lead);
    assert.equal(e.moves.at(-1), -1, 'pass is a choice');
    assert.ok(Math.abs(e.prior.reduce((s, v) => s + v, 0) - 1) < 1e-4);
  }
});

test('symmetry maps are permutations, and each symmetry gives nearly the same view', () => {
  for (const n of [9, 13, 19]) for (const map of go.symmetries(n)) assert.equal(new Set(map).size, n * n);
  const wins = [];
  for (let s = 0; s < 8; s++) wins.push(go.evaluate(net, go.position(9, 7.5), () => s / 8 + 0.01).win);
  assert.ok(Math.max(...wins) - Math.min(...wins) < 0.1, wins.join(' '));
});

test('ladders: a white stone in a ladder is found with the move that starts it; a breaker cancels it', () => {
  const n = 9, cells = new Int8Array(81);
  cells[at(2, 4, n)] = go.WHITE; cells[at(1, 4, n)] = go.BLACK; cells[at(2, 5, n)] = go.BLACK; cells[at(3, 5, n)] = go.BLACK;
  const found = [];
  go.ladders(cells, n, (stones, color, working) => found.push({stones, color, working}));
  assert.deepEqual(found, [{stones: [at(2, 4, n)], color: go.WHITE, working: [at(2, 3, n)]}]);
  cells[at(5, 1, n)] = go.WHITE;
  const none = [];
  go.ladders(cells, n, stones => none.push(stones));
  assert.deepEqual(none, []);
});

test('input planes: stones, liberties, ko, the last moves and passes, komi', () => {
  const n = 9, pos = go.replay(n, 7.5, moves([at(4, 4, n), at(3, 4, n), null]));
  const {spatial: s, global: g} = go.features(pos), F = 22, plane = k => [...Array(81).keys()].filter(p => s[p * F + k]);
  assert.equal(pos.pla, go.WHITE);
  assert.equal(plane(0).length, 81, 'on board everywhere');
  assert.deepEqual([plane(1), plane(2)], [[at(3, 4, n)], [at(4, 4, n)]], 'own (white) and other stones');
  assert.deepEqual(plane(5), [at(3, 4, n), at(4, 4, n)], 'three liberties each');
  assert.deepEqual([g[0], plane(10), plane(11)], [1, [at(3, 4, n)], [at(4, 4, n)]], 'black passed; before that white, then black');
  assert.equal(g[14], 1, 'a pass now ends the game');
  assert.equal(g[5], 7.5 / 20, 'white receives komi');
  assert.ok(Math.abs(g[18] - 0.5) < 1e-6, 'komi wave');
  assert.throws(() => go.think(net, {size: n, komi: 7.5, moves: moves([at(4, 4, n)]), board: '.'.repeat(81), level: 'normal'}), /does not match/);
});

// Two three-stone chains side by side, each in atari: black, to move, must capture first (at E4) or lose its own.
test('a capturing race: black captures first, with and without search', () => {
  const n = 9;
  const list = moves([at(3, 2, n), at(4, 2, n), at(3, 3, n), at(4, 3, n), at(3, 4, n), at(4, 4, n), at(5, 2, n), at(2, 2, n), at(5, 3, n), at(2, 3, n), at(5, 4, n), at(2, 4, n), at(4, 1, n), at(3, 5, n)]);
  assert.equal(best(go.evaluate(net, go.replay(n, 7.5, list))), at(4, 5, n), 'the network\'s first choice');
  const r = go.think(net, {size: n, komi: 7.5, moves: list, level: 'smart', ms: 1500, visits: 60});
  assert.equal(r.p, at(4, 5, n));
  assert.ok(r.visits >= 2);
});

test('dead stones by ownership: a lone stone inside the other side\'s area', () => {
  const n = 9, list = [];
  for (let y = 0; y < n; y++) list.push(at(4, y, n), at(5, y, n));
  list.push(null, at(1, 1, n));
  const own = go.ownership(net, {size: n, komi: 7.5, moves: moves(list)}).own, pos = go.replay(n, 7.5, moves(list));
  assert.deepEqual(go.deadStones(pos.cells, n, own), [at(1, 1, n)]);
  assert.ok(own[at(0, 0, n)] > 0.5 && own[at(8, 8, n)] < -0.5, 'left is black, right is white');
  const diff = go.areaScore(pos.cells, n, 7.5, [at(1, 1, n)]);
  assert.equal(diff, 45 - 36 - 7.5);
});

test('the worker thread answers moves and ownership', async () => {
  assert.equal(think.available(), true);
  const n = 9, r = await think.move({size: n, komi: 7.5, moves: moves([at(4, 4, n)])}, 'smart');
  assert.ok(Number.isInteger(r.p) && r.p !== at(4, 4, n) && r.p >= -1 && r.p < 81);
  assert.equal(r.own.length, 81);
  const o = await think.ownership({size: 13, komi: 7.5, moves: []});
  assert.equal(o.own.length, 169);
  await assert.rejects(think.move({size: n, komi: 7.5, moves: moves([at(4, 4, n), at(4, 4, n)])}, 'normal'), /replay/);
});

test('counting starts from the network\'s view once it has looked at the board', async () => {
  let finished = null;
  const ctx = () => ({now: Date.now(), rng: Math.random, setTimer() {}, clearTimer() {}, finish: r => { finished = r; }, away: () => 0});
  const config = S.settings({variant: 'go', size: 9, limit: 0, black: 0}), state = S.setup(config, 2, ctx()), n = 9;
  const list = [];
  for (let y = 0; y < n; y++) list.push(at(4, y, n), at(5, y, n));
  list.forEach((p, i) => S.act(state, i % 2, 'move', {p}, config, ctx()));
  S.act(state, 0, 'move', {pass: true}, config, ctx());
  S.act(state, 1, 'move', {p: at(1, 1, n)}, config, ctx());
  S.act(state, 0, 'move', {pass: true}, config, ctx());
  for (let i = 0; i < 100 && !S._netOwnership.has('9:' + state.board); i++) await new Promise(done => setTimeout(done, 50));
  assert.ok(S._netOwnership.has('9:' + state.board), 'the first pass had the network look at the board');
  S.act(state, 1, 'move', {pass: true}, config, ctx());
  assert.deepEqual([state.phase, state.suggested], ['score', [at(1, 1, n)]]);
  assert.equal(finished, null);
  await think.close();
});
