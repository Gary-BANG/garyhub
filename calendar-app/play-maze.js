'use strict';
// Game rooms (v2.4.5.0): "双人迷宫 / Maze Duo" — real-time co-op with unequal information. The guide sees the whole maze
// (walls, the exit, the key, the patrolling shadows) but cannot move; the runner moves but sees only the few cells
// around them. They talk through quick calls and short messages, and the guide may drop up to three beacons.
//
// A new maze is drawn for every run. Level 1 is a small maze; level 2 adds a key that opens the exit and one shadow;
// level 3 is larger with three shadows. A shadow that touches the runner costs a heart and sends them back to the last
// checkpoint (the start, or the key once it is taken). Three hearts and a time limit; one to three stars: finishing,
// beating the par time, losing no heart. Like the co-op car, the server runs everything and each player receives only
// what their role may see: the runner's frames carry only the cells inside their sight.
const fail = (status, message) => Object.assign(Error(message), {status});
const N = 1, E = 2, S = 4, W = 8;
const DIRS = {n: [N, 0, -1, S], e: [E, 1, 0, W], s: [S, 0, 1, N], w: [W, -1, 0, E]};
const LEVELS = {
  1: {w: 8, h: 8, loops: 0.06, key: false, guards: 0, time: 150_000},
  2: {w: 11, h: 11, loops: 0.08, key: true, guards: 1, time: 240_000},
  3: {w: 14, h: 14, loops: 0.1, key: true, guards: 3, time: 330_000}
};
const MOVE = 150, GUARD = 430, COUNTDOWN = 3000, HEARTS = 3, INVULN = 2000, MARKS = 3, MARK_LIFE = 25_000, CHAT_GAP = 700, CHAT_KEEP = 30;
const CALLS = ['up', 'down', 'left', 'right', 'stop', 'back', 'go', 'wait', 'danger', 'nice', 'where', 'ok'];

function settings(input = {}) {
  const level = input.level ?? 1, guide = input.guide ?? 0, vision = input.vision ?? 2;
  if (!LEVELS[level]) throw fail(400, '没有这一关');
  if (guide !== 0 && guide !== 1) throw fail(400, '请选择谁来导航');
  if (vision !== 2 && vision !== 3) throw fail(400, '视野只能是标准或宽松');
  return {level, guide, vision};
}

// ---- The maze ------------------------------------------------------------------------------------------------------
// A cell's value lists its open sides (N E S W bits); the maze is stored as one hex digit per cell.
function generate(w, h, loops, rng) {
  const cells = new Array(w * h).fill(0), seen = new Uint8Array(w * h), stack = [0];
  seen[0] = 1;
  while (stack.length) {
    const c = stack[stack.length - 1], x = c % w, y = (c - x) / w;
    const options = Object.values(DIRS).filter(([, dx, dy]) => { const xx = x + dx, yy = y + dy; return xx >= 0 && yy >= 0 && xx < w && yy < h && !seen[yy * w + xx]; });
    if (!options.length) { stack.pop(); continue; }
    const [bit, dx, dy, back] = options[Math.floor(rng() * options.length)], next = (y + dy) * w + x + dx;
    cells[c] |= bit; cells[next] |= back; seen[next] = 1; stack.push(next);
  }
  // A few extra openings, so there is more than one way round.
  const extra = Math.round(w * h * loops);
  for (let k = 0, tries = 0; k < extra && tries < extra * 20; tries++) {
    const c = Math.floor(rng() * w * h), x = c % w, y = (c - x) / w, [bit, dx, dy, back] = Object.values(DIRS)[Math.floor(rng() * 4)];
    const xx = x + dx, yy = y + dy;
    if (xx < 0 || yy < 0 || xx >= w || yy >= h || cells[c] & bit) continue;
    cells[c] |= bit; cells[yy * w + xx] |= back; k++;
  }
  return cells;
}
function step(cell, dir, w, h) {
  const [, dx, dy] = DIRS[dir], x = cell % w, y = (cell - x) / w;
  return (y + dy) * w + x + dx;
}
function distances(cells, w, h, from) {
  const dist = new Array(w * h).fill(-1), queue = [from];
  dist[from] = 0;
  for (let i = 0; i < queue.length; i++) {
    const c = queue[i];
    for (const [dir, [bit]] of Object.entries(DIRS)) if (cells[c] & bit) { const nx = step(c, dir, w, h); if (dist[nx] < 0) { dist[nx] = dist[c] + 1; queue.push(nx); } }
  }
  return dist;
}
const openSides = mask => (mask & 1) + (mask >> 1 & 1) + (mask >> 2 & 1) + (mask >> 3 & 1);
function build(level, rng) {
  const L = LEVELS[level], {w, h} = L, cells = generate(w, h, L.loops, rng), start = 0;
  const fromStart = distances(cells, w, h, start);
  const ends = cells.map((m, c) => c).filter(c => c !== start && openSides(cells[c]) === 1);
  // The exit is the dead end farthest from the start (or the farthest cell).
  const pool = ends.length ? ends : cells.map((m, c) => c).filter(c => c !== start);
  const exit = pool.reduce((best, c) => fromStart[c] > fromStart[best] ? c : best, pool[0]);
  let key = -1;
  if (L.key) {
    const fromExit = distances(cells, w, h, exit);
    const choices = (ends.length > 2 ? ends : pool).filter(c => c !== exit);
    key = choices.reduce((best, c) => Math.min(fromStart[c], fromExit[c]) > Math.min(fromStart[best], fromExit[best]) ? c : best, choices[0]);
  }
  const route = key >= 0 ? fromStart[key] + distances(cells, w, h, key)[exit] : fromStart[exit];
  const guards = [];
  for (let g = 0, tries = 0; g < L.guards && tries < 200; tries++) {
    const c = Math.floor(rng() * w * h);
    if (fromStart[c] < 5 || c === exit || c === key || guards.some(x => x.path.includes(c))) continue;
    const path = [c];
    for (let k = 0; k < 7; k++) {
      const here = path[path.length - 1], next = Object.entries(DIRS).filter(([, [bit]]) => cells[here] & bit).map(([dir]) => step(here, dir, w, h)).filter(nx => !path.includes(nx) && fromStart[nx] >= 3);
      if (!next.length) break;
      path.push(next[Math.floor(rng() * next.length)]);
    }
    if (path.length < 3) continue;
    guards.push({path, i: 0, d: 1, cool: GUARD + g * 140});
    g++;
  }
  return {w, h, maze: cells.map(m => m.toString(16)).join(''), start, exit, key, route, guards, time: L.time, par: Math.round(route * MOVE * 3 + 12_000)};
}
const mask = (state, c) => parseInt(state.maze[c], 16);

// ---- Game ----------------------------------------------------------------------------------------------------------
function setup(config, seats, ctx) {
  const built = build(config.level, ctx.rng);
  return {level: config.level, guideSeat: config.guide, vision: config.vision, ...built, phase: 'countdown', countdown: COUNTDOWN, timeLeft: built.time, run: 0,
    hearts: HEARTS, invuln: 0, pos: built.start, cp: built.start, hasKey: built.key < 0, dir: null, pend: null, lastTap: 0, cool: 0, steps: 0, hits: 0,
    marks: [], marksLeft: MARKS, chat: [], chatAt: [0, 0], outcome: null, said: 0};
}
const runnerSeat = state => 1 - state.guideSeat;
function input(state, seat, k) {
  if (!state || state.phase === 'finished' || seat !== runnerSeat(state) || !k || typeof k !== 'object') return;
  const dir = ['n', 'e', 's', 'w'].includes(k.dir) ? k.dir : null;
  state.dir = dir;
  // A quick tap (pressed and released between two steps) still moves one cell.
  if (Number.isSafeInteger(k.tap) && k.tap > state.lastTap && k.tap < state.lastTap + 1000) { state.lastTap = k.tap; if (dir || ['n', 'e', 's', 'w'].includes(k.last)) state.pend = dir || k.last; }
}
function drop(state, seat) { if (state && seat === runnerSeat(state)) { state.dir = null; state.pend = null; } }
function end(state, ctx, result, reason) {
  state.phase = 'finished'; state.dir = null; state.pend = null;
  const stars = result === 'clear' ? 1 + (state.run <= state.par ? 1 : 0) + (state.hearts === HEARTS ? 1 : 0) : 0;
  state.outcome = {result, reason, level: state.level, ms: Math.round(state.run), hearts: state.hearts, steps: state.steps, route: state.route, stars};
  ctx.finish({...state.outcome});
}
function guardCells(state) { return state.guards.map(g => g.path[g.i]); }
function tick(state, dt, ctx) {
  if (state.phase === 'countdown') {
    state.countdown -= dt;
    if (state.countdown <= 0) { state.countdown = 0; state.phase = 'running'; ctx.save(); }
    return;
  }
  if (state.phase !== 'running') return;
  state.run += dt; state.timeLeft -= dt; state.invuln = Math.max(0, state.invuln - dt);
  if (state.timeLeft <= 0) { state.timeLeft = 0; return end(state, ctx, 'fail', 'time'); }
  const before = state.pos, guardsBefore = guardCells(state);
  state.cool -= dt;
  if (state.cool <= 0) {
    const dir = state.pend || state.dir;
    state.pend = null;
    if (dir && mask(state, state.pos) & DIRS[dir][0]) {
      state.pos = step(state.pos, dir, state.w, state.h); state.steps++; state.cool = MOVE;
      if (!state.hasKey && state.pos === state.key) { state.hasKey = true; state.cp = state.key; ctx.save(); }
      if (state.pos === state.exit && state.hasKey) return end(state, ctx, 'clear', 'exit');
    } else state.cool = 0;
  }
  for (const g of state.guards) {
    g.cool -= dt;
    while (g.cool <= 0) {
      if (g.i + g.d < 0 || g.i + g.d >= g.path.length) g.d = -g.d;
      g.i += g.d; g.cool += GUARD;
    }
  }
  const now = guardCells(state);
  // Caught: on the same cell, or the two swapped cells in this step.
  const caught = now.some((c, i) => c === state.pos || (c === before && guardsBefore[i] === state.pos));
  if (caught && state.invuln <= 0) {
    state.hearts--; state.hits++; state.invuln = INVULN; state.pos = state.cp; state.cool = 400; state.dir = null; state.pend = null;
    if (state.hearts <= 0) return end(state, ctx, 'fail', 'hearts');
    ctx.save();
  }
  if (state.marks.length && state.marks.some(m => m.until <= state.run)) { state.marks = state.marks.filter(m => m.until > state.run); ctx.save(); }
}
function resume(state) {
  if (!state || state.phase === 'finished') return;
  state.phase = 'countdown'; state.countdown = COUNTDOWN; state.dir = null; state.pend = null;
}

// What each role sees, sent many times a second: the guide gets the shadows everywhere; the runner gets the walls,
// shadows and items inside their sight only, plus the beacons the guide dropped.
function frame(state, seat) {
  const base = {p: state.phase, cd: Math.max(0, Math.round(state.countdown)), t: Math.max(0, Math.round(state.timeLeft)), r: Math.round(state.run),
    x: state.pos, hp: state.hearts, inv: state.invuln > 0 ? 1 : 0, k: state.hasKey ? 1 : 0, mk: state.marks.map(m => m.c), ml: state.marksLeft};
  if (seat === state.guideSeat) return {...base, g: guardCells(state)};
  const R = state.vision, {w, h} = state, x0 = state.pos % w, y0 = (state.pos - x0) / w, inside = c => { const x = c % w, y = (c - x) / w; return Math.abs(x - x0) <= R && Math.abs(y - y0) <= R; };
  let v = '';
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const x = x0 + dx, y = y0 + dy;
    v += x < 0 || y < 0 || x >= w || y >= h ? '#' : state.maze[y * w + x];
  }
  const items = {};
  if (inside(state.exit)) items.exit = state.exit;
  if (!state.hasKey && state.key >= 0 && inside(state.key)) items.key = state.key;
  return {...base, v, g: guardCells(state).filter(inside), it: items};
}
function view(state, seat) {
  if (!state) return null;
  const guide = seat === state.guideSeat;
  return {phase: state.phase, level: state.level, w: state.w, h: state.h, vision: state.vision, guideSeat: state.guideSeat, role: seat == null ? null : guide ? 'guide' : 'runner',
    maze: guide ? state.maze : null, start: state.start, exit: guide ? state.exit : null, key: guide ? state.key : null, needsKey: state.key >= 0, hasKey: state.hasKey,
    hearts: state.hearts, marksLeft: state.marksLeft, time: state.time, par: state.par, chat: state.chat.slice(), outcome: state.outcome, steps: state.steps, frame: frame(state, seat)};
}

const clean = (value, max) => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max) : '';
function act(state, seat, action, data, config, ctx) {
  if (action === 'mark') {
    if (seat !== state.guideSeat) throw fail(403, '只有导航员可以放信标');
    if (state.phase === 'finished') throw fail(409, '这一局已经结束');
    if (state.marksLeft <= 0) throw fail(409, '信标已经用完了');
    const c = data.c;
    if (!Number.isSafeInteger(c) || c < 0 || c >= state.w * state.h) throw fail(400, '请点迷宫里的一个格子');
    state.marks = state.marks.filter(m => m.c !== c);
    state.marks.push({c, until: state.run + MARK_LIFE}); state.marksLeft--;
    return {marksLeft: state.marksLeft};
  }
  if (action === 'chat') {
    const text = clean(data.text, 60);
    if (!text) throw fail(400, '请输入要说的话');
    if (ctx.now - (state.chatAt[seat] || 0) < CHAT_GAP) throw fail(429, '说慢一点');
    state.chatAt[seat] = ctx.now;
    state.chat.push({s: seat, text, at: ctx.now});
    if (state.chat.length > CHAT_KEEP) state.chat.splice(0, state.chat.length - CHAT_KEEP);
    return null;
  }
  throw fail(400, '未知操作');
}
function timeout() {}
function leave(state, seat, config, ctx) {
  if (state.phase === 'finished') return;
  state.phase = 'finished';
  state.outcome = {result: 'aborted', reason: 'left', level: state.level, ms: Math.round(state.run), hearts: state.hearts, steps: state.steps, route: state.route, stars: 0};
  ctx.finish({...state.outcome});
}
function tally(previous, result) {
  const t = previous ? {runs: previous.runs, clears: previous.clears, best: {...previous.best}} : {runs: 0, clears: 0, best: {}};
  if (result.result === 'aborted') return t;
  t.runs++;
  if (result.result === 'clear') {
    t.clears++;
    const old = t.best[result.level];
    if (!old || result.stars > old.stars || (result.stars === old.stars && result.ms < old.ms)) t.best[result.level] = {stars: result.stars, ms: result.ms};
  }
  return t;
}

module.exports = {id: 'maze', seats: 2, bots: [], pausedActions: ['chat'], calls: CALLS, grace: 3000, instantRematch: true,
  // perSeat: each player gets their own frame (the runner only what they can see).
  realtime: {hz: 20, send: 20, perSeat: true}, settings, setup, act, timeout, leave, view, tally, input, drop, step: tick, resume, frame,
  generate, build, distances, LEVELS, MOVE, GUARD, MARKS, HEARTS, CALLS};
