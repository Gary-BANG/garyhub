'use strict';
// v2.4.5.0: 双人迷宫 — mazes are connected, roles see different things, the runner moves through open sides only,
// the key opens the exit, shadows cost hearts, beacons and messages, and the room platform sends per-seat frames.
const test = require('node:test'), assert = require('node:assert/strict');
const M = require('../play-maze');

function game(settings = {}, seed = 7) {
  let s = seed;
  const rng = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  let finished = null, saves = 0;
  const config = M.settings(settings), state = M.setup(config, 2, {rng});
  const step = ms => { for (let t = 0; t < ms; t += 50) M.step(state, 50, {now: 0, rng, save: () => { saves++; }, finish: r => { finished = r; }}); };
  return {state, config, step, get finished() { return finished; }, get saves() { return saves; }};
}
const open = (state, cell) => parseInt(state.maze[cell], 16);
const DIRS = {n: [1, 0, -1], e: [2, 1, 0], s: [4, 0, 1], w: [8, -1, 0]};
// The shortest walk from the runner to a cell, as directions (breadth-first over open sides).
function route(state, to) {
  const {w, h} = state, prev = new Map([[state.pos, null]]), queue = [state.pos];
  while (queue.length) {
    const c = queue.shift();
    if (c === to) break;
    for (const [dir, [bit, dx, dy]] of Object.entries(DIRS)) if (open(state, c) & bit) { const n = c + dx + dy * w; if (!prev.has(n)) { prev.set(n, [c, dir]); queue.push(n); } }
  }
  const out = [];
  for (let c = to; prev.get(c); c = prev.get(c)[0]) out.unshift(prev.get(c)[1]);
  return out;
}

test('settings and every maze is connected, with the key and the exit reachable', () => {
  assert.deepEqual(M.settings({}), {level: 1, guide: 0, vision: 2});
  for (const bad of [{level: 0}, {guide: 2}, {vision: 4}]) assert.throws(() => M.settings(bad), {status: 400});
  for (let seed = 1; seed < 120; seed++) for (const level of [1, 2, 3]) {
    let s = seed; const rng = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
    const b = M.build(level, rng), cells = [...b.maze].map(c => parseInt(c, 16)), d = M.distances(cells, b.w, b.h, b.start);
    assert.ok(d.every(x => x >= 0), 'all cells connected');
    assert.equal(b.key >= 0, level > 1);
    assert.equal(b.guards.length, M.LEVELS[level].guards);
    for (const g of b.guards) for (let i = 1; i < g.path.length; i++) assert.ok(M.distances(cells, b.w, b.h, g.path[i - 1])[g.path[i]] === 1, 'a patrol walks open sides');
  }
});

test('each role sees only its own share', () => {
  const g = game({level: 3, guide: 1, vision: 2});
  const guide = M.view(g.state, 1), runner = M.view(g.state, 0);
  assert.equal(guide.role, 'guide'); assert.equal(runner.role, 'runner');
  assert.equal(guide.maze.length, g.state.w * g.state.h);
  assert.deepEqual([runner.maze, runner.exit, runner.key], [null, null, null]);
  assert.equal(runner.frame.v.length, 25);
  assert.equal(M.frame(g.state, 1).v, undefined);
  assert.equal(M.frame(g.state, 1).g.length, 3);
  // The runner's window holds the start cell's real walls at its centre.
  assert.equal(parseInt(runner.frame.v[12], 16), open(g.state, g.state.pos));
  assert.equal(M.view(game({vision: 3}).state, 1).frame.v.length, 49);
});

test('the runner moves only through open sides, only after the countdown; taps move one cell', () => {
  const g = game({level: 1});
  const blocked = Object.keys(DIRS).find(d => !(open(g.state, g.state.pos) & DIRS[d][0]));
  const free = Object.keys(DIRS).find(d => open(g.state, g.state.pos) & DIRS[d][0]);
  M.input(g.state, 1, {dir: free, tap: 1});
  M.input(g.state, 0, {dir: free, tap: 2});  // the guide's keys are ignored
  g.step(1000);
  assert.equal(g.state.pos, 0, 'still counting down');
  M.input(g.state, 1, {dir: blocked, tap: 2});
  g.step(3000);
  assert.equal(g.state.phase, 'running');
  assert.equal(g.state.pos, 0, 'a wall stops him');
  M.input(g.state, 1, {dir: null, tap: 3, last: free});
  g.step(400);
  assert.equal(g.state.steps, 1, 'a tap is one cell');
  M.drop(g.state, 1);
  assert.equal(g.state.dir, null);
});

test('the key opens the exit; reaching it ends the run with stars', () => {
  const g = game({level: 2});
  g.step(3100);
  const walk = dirs => { for (const dir of dirs) { M.input(g.state, 1, {dir, tap: g.state.lastTap + 1}); M.input(g.state, 1, {dir: null, tap: g.state.lastTap}); g.step(200); if (g.finished) return; } };
  g.state.guards = [];  // no shadows for this walk
  walk(route(g.state, g.state.exit));
  assert.equal(g.finished, null, 'the exit stays shut without the key');
  walk(route(g.state, g.state.key));
  assert.equal(g.state.hasKey, true);
  assert.equal(g.state.cp, g.state.key, 'the key is the new checkpoint');
  walk(route(g.state, g.state.exit));
  assert.equal(g.finished.result, 'clear');
  assert.ok(g.finished.stars >= 2, 'no heart lost');
});

test('a shadow costs a heart and sends the runner back; three hearts lost fail the run', () => {
  const g = game({level: 3});
  g.step(3100);
  const guard = g.state.guards[0];
  g.state.pos = guard.path[guard.i];
  g.step(50);
  assert.deepEqual([g.state.hearts, g.state.pos, g.state.invuln > 0], [2, g.state.cp, true]);
  for (let i = 0; i < 2; i++) { g.state.invuln = 0; g.state.pos = g.state.guards[0].path[g.state.guards[0].i]; g.step(50); }
  assert.equal(g.finished.reason, 'hearts');
});

test('time runs out', () => {
  const g = game({level: 1});
  g.step(3100);
  g.state.timeLeft = 120;
  g.step(200);
  assert.deepEqual([g.finished.result, g.finished.reason], ['fail', 'time']);
});

test('beacons belong to the guide; messages are short, slowed and kept', () => {
  const g = game({level: 1, guide: 0});
  const ctx = now => ({now});
  assert.throws(() => M.act(g.state, 1, 'mark', {c: 3}, g.config, ctx(0)), {status: 403});
  for (let i = 0; i < 3; i++) M.act(g.state, 0, 'mark', {c: i + 1}, g.config, ctx(0));
  assert.throws(() => M.act(g.state, 0, 'mark', {c: 9}, g.config, ctx(0)), {status: 409});
  assert.deepEqual(M.frame(g.state, 1).mk, [1, 2, 3], 'the runner sees the beacons');
  M.act(g.state, 1, 'chat', {text: '  往哪走？\u0007 '}, g.config, ctx(1000));
  assert.throws(() => M.act(g.state, 1, 'chat', {text: 'again'}, g.config, ctx(1200)), {status: 429});
  assert.throws(() => M.act(g.state, 0, 'chat', {text: '   '}, g.config, ctx(5000)), {status: 400});
  M.act(g.state, 0, 'chat', {text: 'x'.repeat(100)}, g.config, ctx(5000));
  assert.deepEqual(g.state.chat.map(c => [c.s, c.text.length]), [[1, 4], [0, 60]]);
});

test('the room platform sends each seat its own frame', () => {
  const rooms = require('../play-rooms');
  assert.equal(rooms.GAMES.maze.realtime.perSeat, true);
  assert.equal(rooms.GAMES.stones.seats, 2);
  assert.deepEqual(rooms.GAMES.stones.bots, ['easy', 'normal', 'smart']);
});
