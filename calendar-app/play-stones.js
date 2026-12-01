'use strict';
// Game rooms (v2.4.5.0): "棋类对弈 / Classic Boards" — one room type, three games chosen in the settings:
//   gomoku  五子棋  15×15, black first, five or more in a row wins; a full board is a draw.
//   go      围棋    9×9, 13×13 or 19×19, area scoring with 7.5 komi, simple ko, no suicide. Two passes in a row
//                   lead to counting: the server suggests which stones are dead, either player may change that, and
//                   the game ends when both accept (or the counting clock runs out); either may go back to playing.
//   reversi 黑白棋  8×8, a move must turn over at least one disc; a player without a move passes automatically.
// A move may be taken back (悔棋) when the other side agrees; the computer always agrees. With a time limit per move,
// a missed move is made by the computer (in go: a pass) and three missed moves in a row lose. A player who drops out
// pauses the room; after two minutes away the other may take the win. Computer players (easy / normal / smart) only
// see the board, which is public anyway.
// v2.4.5.1: in go, "normal" and "smart" play with a KataGo network (go-net.js, in a worker thread via go-think.js) —
// normal from the network's own judgement, smart with a short search — and counting suggests dead stones from the
// network's view of the board when it has one. If the network is busy or unavailable the older engine below plays.
const goThink = require('./go-think');
const VARIANTS = ['gomoku', 'go', 'reversi'];
const GO_SIZES = [9, 13, 19], LIMITS = [0, 30, 60], BLACK = [0, 1, 2], KOMI = 7.5;
const MISSES = 3, AWAY = 120_000, COUNT_TIME = 120_000, UNDO_LIMIT = 3, BOT_MARKS = 12;
const LEVELS = ['easy', 'normal', 'smart'];
const fail = (status, message) => Object.assign(Error(message), {status});
const other = color => color === 'b' ? 'w' : 'b';
const sizeOf = config => config.variant === 'go' ? config.size : config.variant === 'gomoku' ? 15 : 8;

function settings(input = {}) {
  const variant = input.variant ?? 'gomoku', limit = input.limit ?? 30, black = input.black ?? 2;
  if (!VARIANTS.includes(variant)) throw fail(400, '请选择五子棋、围棋或黑白棋');
  if (!LIMITS.includes(limit)) throw fail(400, '每步限时只能是 30、60 秒或不限时');
  if (!BLACK.includes(black)) throw fail(400, '请选择谁执黑');
  const size = variant === 'go' ? (input.size ?? 9) : variant === 'gomoku' ? 15 : 8;
  if (variant === 'go' && !GO_SIZES.includes(size)) throw fail(400, '围棋棋盘只能是 9、13 或 19 路');
  return {variant, size, limit, black};
}

// ---- Boards ------------------------------------------------------------------------------------------------------
// A board is a string of n*n cells: '.' empty, 'b' black, 'w' white. Engines work on arrays.
const neighbourCache = new Map();
function neighbours(n) {
  if (!neighbourCache.has(n)) {
    const list = [];
    for (let p = 0; p < n * n; p++) {
      const x = p % n, y = (p - x) / n, out = [];
      if (x > 0) out.push(p - 1); if (x < n - 1) out.push(p + 1); if (y > 0) out.push(p - n); if (y < n - 1) out.push(p + n);
      list.push(out);
    }
    neighbourCache.set(n, list);
  }
  return neighbourCache.get(n);
}
function initial(variant, n) {
  const cells = Array(n * n).fill('.');
  if (variant === 'reversi') { const m = n / 2; cells[(m - 1) * n + m - 1] = 'w'; cells[(m - 1) * n + m] = 'b'; cells[m * n + m - 1] = 'b'; cells[m * n + m] = 'w'; }
  return cells.join('');
}

// ---- Gomoku ------------------------------------------------------------------------------------------------------
const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];
function fiveAt(cells, n, p) {
  const color = cells[p], x0 = p % n, y0 = (p - x0) / n;
  for (const [dx, dy] of DIRS) {
    const line = [p];
    for (const sign of [1, -1]) {
      let x = x0 + dx * sign, y = y0 + dy * sign;
      while (x >= 0 && y >= 0 && x < n && y < n && cells[y * n + x] === color) { line.push(y * n + x); x += dx * sign; y += dy * sign; }
    }
    if (line.length >= 5) return line.sort((a, b) => a - b);
  }
  return null;
}

// ---- Reversi -----------------------------------------------------------------------------------------------------
const ALL8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
function flips(cells, n, p, color) {
  if (cells[p] !== '.') return [];
  const x0 = p % n, y0 = (p - x0) / n, foe = other(color), out = [];
  for (const [dx, dy] of ALL8) {
    let x = x0 + dx, y = y0 + dy;
    const run = [];
    while (x >= 0 && y >= 0 && x < n && y < n && cells[y * n + x] === foe) { run.push(y * n + x); x += dx; y += dy; }
    if (run.length && x >= 0 && y >= 0 && x < n && y < n && cells[y * n + x] === color) out.push(...run);
  }
  return out;
}
function reversiMoves(cells, n, color) {
  const out = [];
  for (let p = 0; p < n * n; p++) if (cells[p] === '.' && flips(cells, n, p, color).length) out.push(p);
  return out;
}

// ---- Go ----------------------------------------------------------------------------------------------------------
// Group of the stone at p: its stones and its liberties.
function group(cells, n, p) {
  const color = cells[p], nb = neighbours(n), stones = [p], seen = new Set([p]), libs = new Set();
  for (let i = 0; i < stones.length; i++) {
    for (const q of nb[stones[i]]) {
      if (cells[q] === '.') libs.add(q);
      else if (cells[q] === color && !seen.has(q)) { seen.add(q); stones.push(q); }
    }
  }
  return {stones, libs};
}
// Plays color at p on a copy; null when illegal (occupied, ko point, suicide).
function goPlay(cells, n, p, color, ko) {
  if (cells[p] !== '.' || p === ko) return null;
  const next = cells.slice(), nb = neighbours(n), foe = other(color);
  next[p] = color;
  const captured = [];
  for (const q of nb[p]) {
    if (next[q] !== foe || captured.includes(q)) continue;
    const g = group(next, n, q);
    if (!g.libs.size) for (const s of g.stones) { next[s] = '.'; captured.push(s); }
  }
  const mine = group(next, n, p);
  if (!mine.libs.size) return null;
  const newKo = captured.length === 1 && mine.stones.length === 1 && mine.libs.size === 1 ? captured[0] : -1;
  return {cells: next, captured, ko: newKo};
}
// Area score with the given dead stones removed: stones + surrounded empty points; white adds komi.
function goScore(cells, n, dead = []) {
  const board = cells.slice(), deadSet = new Set(dead);
  for (const p of deadSet) board[p] = '.';
  const nb = neighbours(n), owner = Array(n * n).fill(null), seen = new Uint8Array(n * n);
  let b = 0, w = 0;
  for (let p = 0; p < n * n; p++) {
    if (board[p] === 'b') { b++; owner[p] = 'b'; continue; }
    if (board[p] === 'w') { w++; owner[p] = 'w'; continue; }
    if (seen[p]) continue;
    const region = [p], borders = new Set();
    seen[p] = 1;
    for (let i = 0; i < region.length; i++) for (const q of nb[region[i]]) {
      if (board[q] === '.') { if (!seen[q]) { seen[q] = 1; region.push(q); } } else borders.add(board[q]);
    }
    if (borders.size === 1) { const c = [...borders][0]; for (const q of region) owner[q] = c; if (c === 'b') b += region.length; else w += region.length; }
  }
  return {b, w: w + KOMI, komi: KOMI, owner: owner.map(c => c || '.').join(''), winner: b > w + KOMI ? 'b' : 'w'};
}

// ---- Game state --------------------------------------------------------------------------------------------------
function setup(config, seats, ctx) {
  const n = sizeOf(config), first = config.black === 2 ? (ctx.rng() < 0.5 ? 0 : 1) : config.black;
  const state = {variant: config.variant, size: n, board: initial(config.variant, n), colors: first === 0 ? ['b', 'w'] : ['w', 'b'], turn: 'b', phase: 'play',
    moves: [], captures: {b: 0, w: 0}, ko: -1, passes: 0, win: null, streak: [0, 0], undo: null, undos: [0, 0], dead: [], agree: [false, false], botMarks: 0,
    score: null, outcome: null, last: null};
  if (config.limit) ctx.setTimer(config.limit * 1000);
  return state;
}
const seatOf = (state, color) => state.colors.indexOf(color);
function finish(state, ctx, winner, reason, extra = {}) {
  state.phase = 'finished'; state.undo = null;
  state.outcome = {winner, reason, moves: state.moves.filter(m => m.p >= 0).length, ...extra};
  ctx.clearTimer();
  ctx.finish({winner, reason, variant: state.variant, size: state.size, ...extra});
}
function clockOn(state, config, ctx) {
  if (state.phase === 'score') ctx.setTimer(COUNT_TIME);
  else if (config.limit && state.phase === 'play') ctx.setTimer(config.limit * 1000);
  else ctx.clearTimer();
}
function count(cells, color) { let k = 0; for (const c of cells) if (c === color) k++; return k; }

// Applies one move for the side to play (p = -1 passes, go only); used by players, the computer and replays.
function place(state, p, ctx) {
  const n = state.size, color = state.turn, cells = [...state.board];
  if (state.variant === 'gomoku') {
    if (!Number.isSafeInteger(p) || p < 0 || p >= n * n || cells[p] !== '.') throw fail(400, '这里不能下');
    cells[p] = color;
    state.board = cells.join(''); state.moves.push({c: color, p}); state.last = p; state.turn = other(color);
    const line = fiveAt(cells, n, p);
    if (line) { state.win = line; return {end: 'five', winner: color}; }
    if (!cells.includes('.')) return {end: 'full', winner: null};
    return {};
  }
  if (state.variant === 'reversi') {
    if (!Number.isSafeInteger(p) || p < 0 || p >= n * n) throw fail(400, '这里不能下');
    const turned = flips(cells, n, p, color);
    if (!turned.length) throw fail(400, '这一步翻不了任何棋子');
    cells[p] = color; for (const q of turned) cells[q] = color;
    state.moves.push({c: color, p, f: turned.length}); state.last = p;
    let next = other(color);
    // A side without a move passes by itself; when neither can move the game is over.
    if (!reversiMoves(cells, n, next).length) {
      if (!reversiMoves(cells, n, color).length) { state.board = cells.join(''); state.turn = next; return {end: 'reversi'}; }
      state.moves.push({c: next, p: -1, auto: true}); next = color;
    }
    state.board = cells.join(''); state.turn = next;
    return {};
  }
  // go
  if (p === -1) {
    state.moves.push({c: color, p: -1}); state.passes++; state.ko = -1; state.last = null; state.turn = other(color);
    if (state.passes >= 2) return {count: true};
    return {};
  }
  if (!Number.isSafeInteger(p) || p < 0 || p >= n * n) throw fail(400, '这里不能下');
  if (cells[p] !== '.') throw fail(400, '这里已经有棋子了');
  const result = goPlay(cells, n, p, color, state.ko);
  if (!result) throw fail(400, p === state.ko ? '打劫：这一手要先在别处下一步才能提回' : '不能自杀（下了以后自己没有气）');
  state.board = result.cells.join(''); state.captures[color] += result.captured.length; state.ko = result.ko; state.passes = 0;
  state.moves.push({c: color, p, x: result.captured.length}); state.last = p; state.turn = other(color);
  return {};
}
function conclude(state, outcome, ctx) {
  if (outcome.end === 'five') return finish(state, ctx, seatOf(state, outcome.winner), 'five');
  if (outcome.end === 'full') return finish(state, ctx, null, 'full');
  if (outcome.end === 'reversi') {
    const b = count(state.board, 'b'), w = count(state.board, 'w');
    return finish(state, ctx, b === w ? null : seatOf(state, b > w ? 'b' : 'w'), 'discs', {discs: {b, w}});
  }
  if (outcome.count) startCounting(state);
}
function startCounting(state) {
  // The suggestion is kept: a computer player holds to it when the marks are changed.
  const own = netOwnership.get(state.size + ':' + state.board);
  state.phase = 'score'; state.dead = own ? deadByOwnership(state, own) : estimateDead(state, 'normal'); state.suggested = state.dead.slice(); state.agree = [false, false]; state.botMarks = 0;
  state.score = goScore([...state.board], state.size, state.dead);
}
// Rebuilds the board from the moves (after taking moves back).
function replay(state, moves) {
  const fresh = {...state, board: initial(state.variant, state.size), turn: 'b', moves: [], captures: {b: 0, w: 0}, ko: -1, passes: 0, win: null, last: null};
  for (const m of moves) { if (m.auto) continue; fresh.turn = m.c; place(fresh, m.p, null); }
  Object.assign(state, {board: fresh.board, turn: fresh.turn, moves: fresh.moves, captures: fresh.captures, ko: fresh.ko, passes: fresh.passes, win: null, last: fresh.last});
}

const ACTIONS = {
  move(state, seat, data, config, ctx) {
    if (state.phase !== 'play') throw fail(409, state.phase === 'score' ? '正在数子，可以选择继续对局' : '这一局已经结束');
    if (state.colors[seat] !== state.turn) throw fail(409, '还没轮到你');
    if (state.undo) throw fail(409, '请先回应悔棋请求');
    const p = data.pass === true ? -1 : data.p;
    if (p === -1 && state.variant !== 'go') throw fail(400, '只有围棋可以停一手');
    const outcome = place(state, p, ctx);
    if (!ctx.bot) state.streak[seat] = 0;
    // v2.4.5.1: a computer move says which engine chose it.
    if (ctx.bot && state.variant === 'go' && (data.ai === 'net' || data.ai === 'mc')) state.moves[state.moves.length - 1].ai = data.ai;
    // After a first pass, the network looks at the board so a count can start from its view of the dead stones.
    if (state.variant === 'go' && p === -1 && state.passes === 1) prefetchOwnership(state);
    conclude(state, outcome, ctx);
    if (state.phase !== 'finished') clockOn(state, config, ctx);
  },
  undo(state, seat, data, config, ctx) {
    if (state.phase !== 'play') throw fail(409, '现在不能悔棋');
    if (state.undo) throw fail(409, '已经有一个悔棋请求');
    if (state.undos[seat] >= UNDO_LIMIT) throw fail(409, '每局最多悔棋 ' + UNDO_LIMIT + ' 次');
    if (!state.moves.some(m => m.c === state.colors[seat] && !m.auto)) throw fail(409, '你还没有下过棋');
    state.undo = {by: seat};
  },
  undoAnswer(state, seat, data, config, ctx) {
    if (!state.undo || state.undo.by === seat) throw fail(409, '没有需要回应的悔棋请求');
    const by = state.undo.by;
    state.undo = null;
    if (data.accept !== true) { state.lastUndo = {by, accepted: false}; return; }
    // Back to just before the requester's last move (with the reply after it).
    const color = state.colors[by], moves = state.moves.slice();
    let at = moves.length - 1;
    while (at >= 0 && (moves[at].c !== color || moves[at].auto)) at--;
    if (at < 0) return;
    replay(state, moves.slice(0, at));
    state.turn = color; state.undos[by]++; state.lastUndo = {by, accepted: true};
    clockOn(state, config, ctx);
  },
  // Counting (go): mark a group dead or alive again; either change cancels both acceptances.
  mark(state, seat, data, config, ctx) {
    if (state.phase !== 'score') throw fail(409, '现在不是数子阶段');
    if (ctx.bot) state.botMarks++;
    const p = data.p;
    if (!Number.isSafeInteger(p) || p < 0 || p >= state.size ** 2 || state.board[p] === '.') throw fail(400, '请点一块棋');
    const stones = group([...state.board], state.size, p).stones, dead = new Set(state.dead), on = !dead.has(p);
    for (const s of stones) if (on) dead.add(s); else dead.delete(s);
    state.dead = [...dead].sort((a, b) => a - b); state.agree = [false, false];
    state.score = goScore([...state.board], state.size, state.dead);
  },
  accept(state, seat, data, config, ctx) {
    if (state.phase !== 'score') throw fail(409, '现在不是数子阶段');
    state.agree[seat] = true;
    if (state.agree.every(Boolean)) endCount(state, ctx);
  },
  resume(state, seat, data, config, ctx) {
    if (state.phase !== 'score') throw fail(409, '现在不是数子阶段');
    state.phase = 'play'; state.passes = 0; state.dead = []; state.agree = [false, false]; state.score = null;
    clockOn(state, config, ctx);
  },
  resign(state, seat, data, config, ctx) {
    if (state.phase === 'finished') throw fail(409, '这一局已经结束');
    finish(state, ctx, 1 - seat, 'resign');
  },
  claim(state, seat, data, config, ctx) {
    if (state.phase === 'finished') throw fail(409, '这一局已经结束');
    if (ctx.away(1 - seat) < AWAY) throw fail(409, '对方离开不到 2 分钟');
    finish(state, ctx, seat, 'away');
  }
};
function endCount(state, ctx) {
  const score = goScore([...state.board], state.size, state.dead);
  state.score = score;
  finish(state, ctx, seatOf(state, score.winner), 'score', {score: {b: score.b, w: score.w, komi: KOMI}});
}
function act(state, seat, action, data, config, ctx) {
  const rule = ACTIONS[action];
  if (!rule) throw fail(400, '未知操作');
  rule(state, seat, data || {}, config, ctx);
}

// The clock ran out: counting ends with the marks as they are; a missed move is made by the computer (a pass in go).
function timeout(state, config, ctx) {
  if (state.phase === 'score') return endCount(state, ctx);
  if (state.phase !== 'play') return;
  if (state.undo) { state.undo = null; state.lastUndo = {by: -1, accepted: false}; }
  const seat = seatOf(state, state.turn);
  state.streak[seat]++;
  if (state.streak[seat] >= MISSES) return finish(state, ctx, 1 - seat, 'timeouts');
  const p = state.variant === 'go' ? -1 : choose(state, 'normal', ctx.rng);
  const outcome = place(state, p, ctx);
  state.moves[state.moves.length - 1].timeout = true;
  conclude(state, outcome, ctx);
  if (state.phase !== 'finished') clockOn(state, config, ctx);
}
function leave(state, seat, config, ctx) {
  if (state.phase !== 'finished') finish(state, ctx, 1 - seat, 'left');
}

function view(state, seat) {
  const n = state.size, cells = [...state.board];
  return {variant: state.variant, size: n, board: state.board, colors: state.colors.slice(), turn: state.turn, phase: state.phase, you: seat == null ? null : state.colors[seat],
    moves: state.moves.length, placed: state.moves.filter(m => m.p >= 0).length, last: state.last, lastMove: state.moves.at(-1) || null,
    captures: {...state.captures}, ko: state.ko, passes: state.passes, win: state.win, streak: state.streak.slice(), undo: state.undo, undos: state.undos.slice(), undoLimit: UNDO_LIMIT,
    lastUndo: state.lastUndo || null, dead: state.dead.slice(), agree: state.agree.slice(), score: state.score, outcome: state.outcome,
    legal: state.variant === 'reversi' && state.phase === 'play' ? reversiMoves(cells, n, state.turn) : null,
    discs: state.variant === 'reversi' ? {b: count(cells, 'b'), w: count(cells, 'w')} : null};
}

// ---- Computer players ------------------------------------------------------------------------------------------
// Gomoku: for a point and a colour, each of the four lines through it (four cells either side) is read as a pattern —
// five, open four, four, open three, three, open two, two — and the patterns are scored, with extra weight for double
// threats (two fours, a four and an open three, two open threes). Attack and defence are added; "smart" first looks
// for a win by a chain of fours (VCF) and then weighs each candidate against the best reply.
const PATTERNS = [
  ['five', 10_000_000, /xxxxx/], ['open4', 100_000, /\.xxxx\./], ['four', 10_000, /xxxx\.|\.xxxx|x\.xxx|xxx\.x|xx\.xx/],
  ['open3', 5_000, /\.\.xxx\.|\.xxx\.\.|\.x\.xx\.|\.xx\.x\./], ['three', 400, /xxx\.\.|\.\.xxx|x\.xx\.|\.xx\.x|xx\.x\.|\.x\.xx|x\.\.xx|xx\.\.x|x\.x\.x|\.xxx\./],
  ['open2', 150, /\.\.xx\.\.|\.\.xx\.|\.xx\.\.|\.x\.x\.|\.x\.\.x\./], ['two', 15, /xx\.\.\.|\.\.\.xx|x\.x\.\.|\.\.x\.x|x\.\.x\.|\.x\.\.x|\.xx\.\.|\.\.xx\./], ['one', 1, /x/]];
function lineAt(cells, n, p, dx, dy, color) {
  const x0 = p % n, y0 = (p - x0) / n;
  let line = '';
  for (let i = -4; i <= 4; i++) {
    const x = x0 + dx * i, y = y0 + dy * i;
    line += i === 0 ? 'x' : x < 0 || y < 0 || x >= n || y >= n ? 'o' : cells[y * n + x] === color ? 'x' : cells[y * n + x] === '.' ? '.' : 'o';
  }
  return line;
}
function shapes(cells, n, p, color) {
  const found = [];
  for (const [dx, dy] of DIRS) {
    const line = lineAt(cells, n, p, dx, dy, color);
    const hit = PATTERNS.find(([, , re]) => re.test(line));
    found.push(hit ? hit[0] : 'none');
  }
  return found;
}
function gomokuPoint(cells, n, p, color) {
  const found = shapes(cells, n, p, color);
  let score = 0;
  for (const name of found) { const hit = PATTERNS.find(x => x[0] === name); if (hit) score += hit[1]; }
  const fours = found.filter(x => x === 'four' || x === 'open4').length, threes = found.filter(x => x === 'open3').length;
  if (fours >= 2 || (fours && threes)) score += 90_000;
  else if (threes >= 2) score += 40_000;
  return score;
}
// Points where color would make a four (or five) right now.
function fourMoves(cells, n, color) {
  const out = [];
  for (const p of gomokuCandidates(cells, n)) { const s = shapes(cells, n, p, color); if (s.some(x => x === 'four' || x === 'open4' || x === 'five')) out.push(p); }
  return out;
}
// Victory by continuous fours: each four forces the one reply that blocks it.
function vcf(cells, n, color, depth, until) {
  if (depth <= 0 || Date.now() > until) return null;
  for (const p of fourMoves(cells, n, color)) {
    cells[p] = color;
    if (fiveAt(cells, n, p)) { cells[p] = '.'; return p; }
    // The forced reply: the point that would complete our five.
    const blocks = gomokuCandidates(cells, n).filter(q => { cells[q] = color; const win = fiveAt(cells, n, q); cells[q] = '.'; return win; });
    let ok = false;
    if (blocks.length >= 2) ok = true;
    else if (blocks.length === 1) {
      const q = blocks[0];
      cells[q] = other(color);
      // Our chain fails if the reply makes a four (or five) of theirs: then we would have to answer it.
      if (!shapes(cells, n, q, other(color)).some(x => x === 'five' || x === 'four' || x === 'open4')) ok = vcf(cells, n, color, depth - 1, until) != null;
      cells[q] = '.';
    }
    cells[p] = '.';
    if (ok) return p;
  }
  return null;
}
function gomokuCandidates(cells, n) {
  const out = [], near = new Uint8Array(n * n);
  let any = false;
  for (let p = 0; p < n * n; p++) {
    if (cells[p] === '.') continue;
    any = true;
    const x0 = p % n, y0 = (p - x0) / n;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const x = x0 + dx, y = y0 + dy;
      if (x >= 0 && y >= 0 && x < n && y < n && cells[y * n + x] === '.') near[y * n + x] = 1;
    }
  }
  if (!any) return [Math.floor(n / 2) * n + Math.floor(n / 2)];
  for (let p = 0; p < n * n; p++) if (near[p]) out.push(p);
  return out;
}
function gomokuRank(cells, n, color, defence = 0.92) {
  return gomokuCandidates(cells, n).map(p => ({p, s: gomokuPoint(cells, n, p, color) + defence * gomokuPoint(cells, n, p, other(color))})).sort((a, b) => b.s - a.s);
}
function gomokuMove(state, level, rng) {
  const n = state.size, cells = [...state.board], color = state.turn, foe = other(color);
  // Easy defends less; 0.9 measured best for the others (smart beat easy in 16 of 20 games, 2 drawn).
  const ranked = gomokuRank(cells, n, color, level === 'easy' ? 0.55 : 0.9);
  // Always finish a five; above easy, always stop the other side's five.
  for (const {p} of ranked) { cells[p] = color; const win = fiveAt(cells, n, p); cells[p] = '.'; if (win) return p; }
  if (level !== 'easy' || rng() < 0.7) for (const {p} of ranked) { cells[p] = foe; const win = fiveAt(cells, n, p); cells[p] = '.'; if (win) return p; }
  if (level === 'easy') { const top = ranked.slice(0, 5); return (rng() < 0.5 ? top[0] : top[Math.floor(rng() * top.length)]).p; }
  if (level === 'normal') { const best = ranked[0].s, close = ranked.filter(r => r.s >= best * 0.85).slice(0, 3); return close[Math.floor(rng() * close.length)].p; }
  // smart: a little variety in its first move only, among equally good points.
  if (state.moves.length < 2) { const top = ranked.filter(r => r.s >= ranked[0].s * 0.95).slice(0, 4); return top[Math.floor(rng() * top.length)].p; }
  // Then a forced win by fours if there is one; otherwise weigh the best candidates against the best reply.
  const until = Date.now() + 200, win = vcf(cells, n, color, 8, until);
  if (win != null) return win;
  // Each of the best candidates is weighed against the other side's best answer, and loses outright if that answer
  // starts a chain of fours that wins for them.
  let best = ranked[0].p, bestValue = -Infinity;
  for (const {p, s} of ranked.slice(0, 10)) {
    cells[p] = color;
    const reply = gomokuRank(cells, n, foe, 0.9)[0];
    const lost = Date.now() < until + 150 && vcf(cells, n, foe, 5, until + 150) != null;
    cells[p] = '.';
    const value = s - 0.75 * (reply ? reply.s : 0) - (lost ? 1_000_000 : 0);
    if (value > bestValue) { bestValue = value; best = p; }
  }
  return best;
}

// Reversi: corners are gold, the squares next to them dangerous; "smart" searches a few moves ahead (and solves the end).
const WEIGHTS = [120, -20, 20, 5, 5, 20, -20, 120, -20, -40, -5, -5, -5, -5, -40, -20, 20, -5, 15, 3, 3, 15, -5, 20, 5, -5, 3, 3, 3, 3, -5, 5,
  5, -5, 3, 3, 3, 3, -5, 5, 20, -5, 15, 3, 3, 15, -5, 20, -20, -40, -5, -5, -5, -5, -40, -20, 120, -20, 20, 5, 5, 20, -20, 120];
function reversiEval(cells, color) {
  let score = 0, mine = 0, theirs = 0;
  for (let p = 0; p < 64; p++) { if (cells[p] === color) { score += WEIGHTS[p]; mine++; } else if (cells[p] === other(color)) { score -= WEIGHTS[p]; theirs++; } }
  const mobility = reversiMoves(cells, 8, color).length - reversiMoves(cells, 8, other(color)).length;
  return score + mobility * 8 + (mine + theirs > 54 ? (mine - theirs) * 6 : 0);
}
function reversiApply(cells, p, color) {
  const next = cells.slice(), turned = flips(cells, 8, p, color);
  next[p] = color; for (const q of turned) next[q] = color;
  return next;
}
function reversiSearch(cells, color, depth, alpha, beta, budget) {
  if (Date.now() > budget.until) budget.out = true;
  // A full board is counted exactly (disc difference), so the end of the game is judged by what wins it.
  if (!cells.includes('.')) return (count(cells, color) - count(cells, other(color))) * 1000;
  const moves = reversiMoves(cells, 8, color);
  if (!depth || budget.out) return reversiEval(cells, color);
  if (!moves.length) {
    if (!reversiMoves(cells, 8, other(color)).length) { const diff = count(cells, color) - count(cells, other(color)); return diff * 1000; }
    return -reversiSearch(cells, other(color), depth - 1, -beta, -alpha, budget);
  }
  moves.sort((a, b) => WEIGHTS[b] - WEIGHTS[a]);
  for (const p of moves) {
    const value = -reversiSearch(reversiApply(cells, p, color), other(color), depth - 1, -beta, -alpha, budget);
    if (value > alpha) alpha = value;
    if (alpha >= beta) break;
  }
  return alpha;
}
function reversiMove(state, level, rng) {
  const cells = [...state.board], color = state.turn, moves = reversiMoves(cells, 8, color);
  if (!moves.length) return null;
  if (level === 'easy') {
    const scored = moves.map(p => ({p, s: flips(cells, 8, p, color).length + (WEIGHTS[p] > 100 ? 6 : 0) + rng() * 4})).sort((a, b) => b.s - a.s);
    return scored[0].p;
  }
  if (level === 'normal') {
    const scored = moves.map(p => ({p, s: reversiEval(reversiApply(cells, p, color), color) + rng() * 6})).sort((a, b) => b.s - a.s);
    return scored[0].p;
  }
  const empties = count(cells, '.'), budget = {until: Date.now() + 250, out: false};
  const depth = empties <= 9 ? empties + 2 : 5;
  let best = moves[0], bestValue = -Infinity;
  for (const p of moves.slice().sort((a, b) => WEIGHTS[b] - WEIGHTS[a])) {
    // No random noise here: a move cut off by the search returns a bound, not its value, and must never win on noise.
    const value = -reversiSearch(reversiApply(cells, p, color), other(color), depth - 1, -Infinity, -bestValue, budget);
    if (value > bestValue) { bestValue = value; best = p; }
  }
  return best;
}

// Go: legal moves that do not fill one's own eye; "normal" scores captures, escapes, ataris and shape; "smart" adds
// random playouts (Monte Carlo) for the best candidates. Counting uses playouts too, to suggest the dead stones.
function eye(cells, n, p, color) {
  if (cells[p] !== '.') return false;
  const nb = neighbours(n)[p];
  if (nb.some(q => cells[q] !== color)) return false;
  const x = p % n, y = (p - x) / n;
  let bad = 0, edge = false;
  for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const xx = x + dx, yy = y + dy;
    if (xx < 0 || yy < 0 || xx >= n || yy >= n) { edge = true; continue; }
    if (cells[yy * n + xx] === other(color)) bad++;
  }
  return edge ? bad === 0 : bad <= 1;
}
function goHeuristic(cells, n, p, color, ko, last) {
  const played = goPlay(cells, n, p, color, ko);
  if (!played) return null;
  const nb = neighbours(n), x = p % n, y = (p - x) / n, line = Math.min(x, y, n - 1 - x, n - 1 - y), stones = cells.length - count(cells, '.');
  let score = played.captured.length * 12;
  const mine = group(played.cells, n, p);
  if (mine.libs.size === 1) score -= 14 + mine.stones.length * 3;
  else if (mine.libs.size === 2) score -= 2;
  for (const q of nb[p]) {
    if (cells[q] === color) { const g = group(cells, n, q); if (g.libs.size === 1 && mine.libs.size > 1) score += 8 + g.stones.length * 3; }
    else if (cells[q] === other(color)) { const g = group(played.cells, n, q); if (g.libs.size === 1) score += 4 + g.stones.length; }
  }
  if (stones < n * n / 4) score += line === 2 || line === 3 ? 3 : line === 0 ? -4 : line === 1 ? -1 : 0;
  else if (line === 0) score -= 1;
  if (last != null && last >= 0) { const lx = last % n, ly = (last - lx) / n; if (Math.abs(lx - x) + Math.abs(ly - y) <= 2) score += 1.5; }
  return {score, cells: played.cells, ko: played.ko};
}
function goCandidates(state) {
  const n = state.size, cells = [...state.board], color = state.turn, out = [];
  for (let p = 0; p < n * n; p++) {
    if (cells[p] !== '.' || eye(cells, n, p, color)) continue;
    const h = goHeuristic(cells, n, p, color, state.ko, state.last);
    if (h) out.push({p, ...h});
  }
  return out.sort((a, b) => b.score - a.score);
}
// One random game to the end (no eye filling, captures first, a move cap); returns the final board.
function playout(cells, n, color, ko, rng, cap) {
  let board = cells.slice(), turn = color, k = ko, passes = 0;
  const nb = neighbours(n);
  for (let move = 0; move < cap && passes < 2; move++) {
    const empties = [];
    for (let p = 0; p < n * n; p++) if (board[p] === '.' && p !== k) empties.push(p);
    let played = null;
    // Capture an opponent group in atari now and then (light, cheap guidance).
    if (rng() < 0.5) for (let tries = 0; tries < 6 && !played && empties.length; tries++) {
      const p = empties[Math.floor(rng() * empties.length)];
      if (nb[p].some(q => board[q] === other(turn) && group(board, n, q).libs.size === 1)) played = goPlay(board, n, p, turn, k) ? {p} : null;
    }
    let tries = 0;
    while (!played && empties.length && tries < 40) {
      tries++;
      const i = Math.floor(rng() * empties.length), p = empties[i];
      empties[i] = empties[empties.length - 1]; empties.pop();
      if (eye(board, n, p, turn)) continue;
      const result = goPlay(board, n, p, turn, k);
      if (result) played = {p, result};
    }
    if (played) {
      const result = played.result || goPlay(board, n, played.p, turn, k);
      board = result.cells; k = result.ko; passes = 0;
    } else { passes++; k = -1; }
    turn = other(turn);
  }
  return board;
}
function ownership(state, playouts, ms, rng) {
  const n = state.size, cells = [...state.board], total = new Float32Array(n * n), until = Date.now() + ms;
  let done = 0;
  for (; done < playouts && (done < 8 || Date.now() < until); done++) {
    const end = playout(cells, n, state.turn, state.ko, rng, n * n * 2);
    const owner = goScore(end, n).owner;
    for (let p = 0; p < n * n; p++) total[p] += owner[p] === 'b' ? 1 : owner[p] === 'w' ? -1 : 0;
  }
  return {own: total.map(v => v / Math.max(1, done)), done};
}
// The stones most playouts lose are suggested as dead (whole groups at a time).
function estimateDead(state, level = 'normal', rng = Math.random) {
  const n = state.size, cells = [...state.board], {own} = ownership(state, n === 9 ? 80 : n === 13 ? 40 : 24, 350, rng), dead = new Set();
  const seen = new Set();
  for (let p = 0; p < n * n; p++) {
    if (cells[p] === '.' || seen.has(p)) continue;
    const g = group(cells, n, p);
    for (const s of g.stones) seen.add(s);
    const sign = cells[p] === 'b' ? 1 : -1, avg = g.stones.reduce((sum, s) => sum + own[s] * sign, 0) / g.stones.length;
    if (avg < -0.4) for (const s of g.stones) dead.add(s);
  }
  return [...dead].sort((a, b) => a - b);
}
function goMove(state, level, rng) {
  const candidates = goCandidates(state);
  if (!candidates.length) return -1;
  const n = state.size, color = state.turn, lastPassed = state.moves.at(-1)?.p === -1;
  // After the other side passes, pass too when the count already favours this side.
  if (lastPassed && level !== 'easy') {
    const score = goScore(playout([...state.board], n, color, state.ko, rng, 0), n, estimateDead(state, level, rng));
    if (score.winner === color) return -1;
  }
  if (level === 'easy') {
    const ok = candidates.filter(c => c.score > -10);
    if (!ok.length) return -1;
    return (rng() < 0.4 ? ok[0] : ok[Math.floor(rng() * Math.min(ok.length, 12))]).p;
  }
  const useful = candidates.filter(c => c.score > -10);
  if (!useful.length) return -1;
  if (level === 'normal') { const best = useful[0].score, close = useful.filter(c => c.score >= best - 1.5).slice(0, 4); return close[Math.floor(rng() * close.length)].p; }
  // smart: playouts from each of the best candidates; the most wins (by area count) is played.
  const top = useful.slice(0, n === 9 ? 10 : 8), until = Date.now() + (n === 9 ? 300 : n === 13 ? 260 : 220), wins = top.map(() => 0), runs = top.map(() => 0);
  for (let round = 0; Date.now() < until || round < 2; round++) {
    top.forEach((c, i) => {
      const end = playout(c.cells, n, other(color), c.ko, rng, n * n * 2), s = goScore(end, n);
      runs[i]++; if (s.winner === color) wins[i]++;
    });
    if (round > 400) break;
  }
  let best = 0, bestRate = -1;
  top.forEach((c, i) => { const rate = wins[i] / runs[i] + c.score * 0.004; if (rate > bestRate) { bestRate = rate; best = i; } });
  return top[best].p;
}

// ---- Go with the network (v2.4.5.1) ----------------------------------------------------------------------------------
// What the network made of a board (ownership, +1 black / −1 white), kept for counting.
const netOwnership = new Map();
function rememberOwnership(size, board, own) {
  if (!Array.isArray(own) || own.length !== size * size) return;
  netOwnership.set(size + ':' + board, own);
  if (netOwnership.size > 64) netOwnership.delete(netOwnership.keys().next().value);
}
const netPosition = state => ({size: state.size, komi: KOMI, board: state.board, moves: state.moves.filter(m => !m.auto).map(m => ({c: m.c, p: m.p}))});
function prefetchOwnership(state) {
  const size = state.size, board = state.board;
  if (!goThink.available() || netOwnership.has(size + ':' + board)) return;
  goThink.ownership(netPosition(state)).then(r => rememberOwnership(size, board, r.own)).catch(() => {});
}
// A group the network gives mostly to the other side is suggested as dead.
function deadByOwnership(state, own) {
  const n = state.size, cells = [...state.board], dead = [], seen = new Uint8Array(n * n);
  for (let p = 0; p < n * n; p++) {
    if (cells[p] === '.' || seen[p]) continue;
    const g = group(cells, n, p), sign = cells[p] === 'b' ? 1 : -1;
    for (const s of g.stones) seen[s] = 1;
    if (g.stones.reduce((sum, s) => sum + own[s] * sign, 0) / g.stones.length < -0.3) dead.push(...g.stones);
  }
  return dead.sort((a, b) => a - b);
}
// The move is worked out in the worker as soon as it is planned; when it is due (ctx.fire) and still coming, the room
// waits a little longer. A failed or refused job falls back to the older engine.
const netJobs = new Map();
function netMove(state, level, rng, ctx) {
  const key = [state.size, state.moves.length, state.board, state.turn, state.ko, level].join('|');
  let job = netJobs.get(key);
  if (!job) {
    job = {done: false, failed: false, p: null};
    netJobs.set(key, job);
    if (netJobs.size > 32) netJobs.delete(netJobs.keys().next().value);
    const size = state.size, board = state.board;
    goThink.move(netPosition(state), level).then(r => { job.p = r.p; job.done = true; rememberOwnership(size, board, r.own); }).catch(() => { job.failed = true; job.done = true; });
  }
  if (!ctx || !ctx.fire) return {action: 'move', data: {}, delay: level === 'smart' ? 400 : 600 + rng() * 600};
  if (!job.done) return {wait: 150};
  netJobs.delete(key);
  const p = job.failed ? goMove(state, level, rng) : job.p, ai = job.failed ? 'mc' : 'net';
  return {action: 'move', data: p === -1 ? {pass: true, ai} : {p, ai}, delay: 0};
}

// The move for the side to play (also used for a missed move).
function choose(state, level, rng) {
  if (state.variant === 'gomoku') return gomokuMove(state, level, rng);
  if (state.variant === 'reversi') return reversiMove(state, level, rng);
  return goMove(state, level, rng);
}
// The planned move is worked out when it is played, not when it is planned (the room asks twice); the answer is kept
// for the position so the second question costs nothing.
const thought = new Map();
function bot(state, seat, level, rng, ctx) {
  const color = state.colors[seat];
  if (state.phase === 'play' && state.undo && state.undo.by !== seat) return {action: 'undoAnswer', data: {accept: true}, delay: 900};
  if (state.phase === 'score') {
    if (state.agree[seat]) return null;
    // Where the marks differ from its own estimate (a group marked dead that it thinks lives, or the reverse), it
    // changes them back, a limited number of times; then it accepts. The estimate is kept for the position.
    if (state.botMarks < BOT_MARKS) {
      const mine = new Set(state.suggested || []), marked = new Set(state.dead);
      let wrong = null;
      for (let p = 0; p < state.board.length && wrong == null; p++) if (state.board[p] !== '.' && mine.has(p) !== marked.has(p)) wrong = p;
      if (wrong != null) return {action: 'mark', data: {p: wrong}, delay: 1100};
    }
    return {action: 'accept', data: {}, delay: 1400};
  }
  if (state.phase !== 'play' || state.turn !== color || state.undo) return null;
  if (state.variant === 'go' && level !== 'easy' && goThink.available()) return netMove(state, level, rng, ctx);
  const key = [state.variant, state.size, state.moves.length, state.board, level].join('|');
  if (!thought.has(key) && !(ctx && ctx.fire)) { thought.set(key, null); if (thought.size > 64) thought.delete(thought.keys().next().value); return {action: 'move', data: {}, delay: 500 + rng() * 700}; }
  let p = thought.get(key);
  if (p == null) { p = choose(state, level, rng); thought.set(key, p); }
  return {action: 'move', data: p === -1 ? {pass: true} : {p}, delay: 400};
}
const botKey = (state, seat, plan) => state.phase + ':' + state.moves.length + ':' + (state.undo ? 'u' : '') + ':' + state.dead.length + ':' + state.agree.join() + ':' + plan.action;

function tally(previous, result) {
  const t = previous || {wins: [0, 0], draws: 0};
  return result.winner == null ? {wins: t.wins.slice(), draws: t.draws + 1} : {wins: t.wins.map((n, i) => n + (i === result.winner ? 1 : 0)), draws: t.draws};
}

module.exports = {id: 'stones', seats: 2, bots: LEVELS, pausedActions: ['resign', 'claim'], settings, setup, act, timeout, leave, view, bot, botKey, tally,
  // exported for tests
  fiveAt, flips, reversiMoves, reversiSearch, reversiEval, reversiApply, _gomokuRank: gomokuRank, _vcf: vcf, goPlay, goScore, group, estimateDead, choose, place, initial, sizeOf, VARIANTS, GO_SIZES, KOMI, UNDO_LIMIT, MISSES, AWAY,
  _deadByOwnership: deadByOwnership, _netOwnership: netOwnership, _netPosition: netPosition};
