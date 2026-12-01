'use strict';
// v2.4.5.0: 棋类对弈 — gomoku, go and reversi rules, take-backs, counting, missed moves and the computer players.
const test = require('node:test'), assert = require('node:assert/strict');
process.env.GARYHUB_GO_TIME_SCALE = '0.1';
const S = require('../play-stones');

function room(input) {
  let finished = null, timer = null;
  const ctx = (extra = {}) => ({now: Date.now(), rng: Math.random, setTimer: ms => { timer = ms; }, clearTimer: () => { timer = null; }, finish: r => { finished = r; }, away: () => 0, ...extra});
  const config = S.settings(input), state = S.setup(config, 2, ctx());
  const act = (seat, action, data = {}, extra) => S.act(state, seat, action, data, config, ctx(extra));
  return {state, config, act, ctx, get finished() { return finished; }, get timer() { return timer; }};
}
const at = (x, y, n) => y * n + x;

test('settings: three games, go sizes, limits and who plays black', () => {
  assert.deepEqual(S.settings({}), {variant: 'gomoku', size: 15, limit: 30, black: 2});
  assert.deepEqual(S.settings({variant: 'go', size: 13, limit: 0, black: 1}), {variant: 'go', size: 13, limit: 0, black: 1});
  assert.equal(S.settings({variant: 'reversi', size: 19}).size, 8);
  for (const bad of [{variant: 'chess'}, {variant: 'go', size: 11}, {limit: 45}, {black: 3}]) assert.throws(() => S.settings(bad), {status: 400});
});

test('gomoku: turns, occupied points, five in a row (or more) wins, the timer restarts each move', () => {
  const r = room({variant: 'gomoku', black: 0, limit: 30});
  assert.deepEqual([r.state.colors, r.timer], [['b', 'w'], 30000]);
  assert.throws(() => r.act(1, 'move', {p: 0}), {status: 409});
  r.act(0, 'move', {p: at(7, 7, 15)});
  assert.throws(() => r.act(1, 'move', {p: at(7, 7, 15)}), {status: 400});
  assert.throws(() => r.act(1, 'move', {pass: true}), {status: 400}, 'only go passes');
  for (const x of [8, 9, 10]) { r.act(1, 'move', {p: at(x, 0, 15)}); r.act(0, 'move', {p: at(x, 7, 15)}); }
  r.act(1, 'move', {p: at(0, 0, 15)});
  // An overline (six) also wins: leave a gap and fill it.
  r.act(0, 'move', {p: at(12, 7, 15)}); r.act(1, 'move', {p: at(1, 0, 15)});
  r.act(0, 'move', {p: at(11, 7, 15)});
  assert.deepEqual([r.finished.winner, r.finished.reason], [0, 'five']);
  assert.equal(r.state.win.length, 6);
  assert.throws(() => r.act(1, 'move', {p: 5}), {status: 409});
});

test('go: a take-back replays the moves, so a capture is undone too', () => {
  const r = room({variant: 'go', size: 9, black: 0, limit: 0}), n = 9;
  r.act(0, 'move', {p: at(1, 0, n)}); r.act(1, 'move', {p: at(0, 0, n)}); r.act(0, 'move', {p: at(0, 1, n)});
  assert.deepEqual([r.state.board[at(0, 0, n)], r.state.captures.b], ['.', 1], 'the corner stone is captured');
  r.act(0, 'undo'); r.act(1, 'undoAnswer', {accept: true});
  assert.deepEqual([r.state.board[at(0, 0, n)], r.state.board[at(0, 1, n)], r.state.captures.b, r.state.turn], ['w', '.', 0, 'b']);
});

test('go: no suicide, simple ko, two passes start counting, marks and acceptance end it', () => {
  const r = room({variant: 'go', size: 9, black: 0, limit: 0}), n = 9;
  // A ko shape: black (1,0),(0,1),(2,1),(1,2); white (2,0),(3,1),(2,2) and white plays (1,1) capturing nothing yet…
  const play = (seat, x, y) => r.act(seat, 'move', {p: at(x, y, n)});
  play(0, 1, 0); play(1, 2, 0); play(0, 0, 1); play(1, 3, 1); play(0, 1, 2); play(1, 2, 2);
  // White cannot play (0,0) — a point surrounded by black with no liberty and no capture.
  play(0, 5, 5);
  assert.throws(() => play(1, 0, 0), {status: 400}, 'suicide');
  play(1, 1, 1);  // white in the middle of black's three stones; black's (2,1) then captures it
  play(0, 2, 1);
  assert.equal(r.state.board[at(1, 1, n)], '.');
  assert.equal(r.state.ko, at(1, 1, n));
  assert.throws(() => play(1, 1, 1), {status: 400}, 'ko');
  play(1, 7, 7); play(0, 7, 6);
  play(1, 1, 1);  // now white may retake
  assert.equal(r.state.board[at(2, 1, n)], '.');
  // Both pass: counting with a suggestion, which either side may change, then both accept.
  r.act(0, 'move', {pass: true}); r.act(1, 'move', {pass: true});
  assert.equal(r.state.phase, 'score');
  assert.ok(r.state.score && typeof r.state.score.b === 'number' && r.state.score.w % 1 === 0.5, 'area score with 7.5 komi');
  assert.equal(r.timer, 120000, 'counting has its own clock');
  assert.throws(() => r.act(0, 'mark', {p: at(8, 8, n)}), {status: 400}, 'an empty point');
  const before = r.state.dead.length;
  r.act(0, 'mark', {p: at(7, 7, n)});
  assert.notEqual(r.state.dead.length, before);
  r.act(0, 'accept');
  assert.deepEqual(r.state.agree, [true, false]);
  r.act(1, 'mark', {p: at(7, 7, n)});
  assert.deepEqual(r.state.agree, [false, false], 'a change cancels acceptance');
  r.act(1, 'resume');
  assert.deepEqual([r.state.phase, r.state.passes, r.state.dead], ['play', 0, []]);
  r.act(0, 'move', {pass: true}); r.act(1, 'move', {pass: true}); r.act(0, 'accept'); r.act(1, 'accept');
  assert.equal(r.finished.reason, 'score');
  assert.equal(r.finished.winner, r.state.colors.indexOf(r.state.score.winner));
});

test('area scoring counts stones and surrounded points; dead stones become the other side’s', () => {
  const n = 9, cells = Array(81).fill('.');
  for (let y = 0; y < 9; y++) cells[at(4, y, n)] = 'b';
  for (let y = 0; y < 9; y++) cells[at(5, y, n)] = 'w';
  let s = S.goScore(cells, n);
  assert.deepEqual([s.b, s.w], [45, 36 + 7.5]);
  cells[at(7, 4, n)] = 'b';  // a lone black stone in white's area, dead
  s = S.goScore(cells, n);
  assert.equal(s.w, 9 + 7.5, 'the region touching both colours counts for nobody');
  s = S.goScore(cells, n, [at(7, 4, n)]);
  assert.deepEqual([s.b, s.w], [45, 36 + 7.5]);
});

test('take-back by consent rewinds to before the asker’s last move; refusing keeps the board', () => {
  const r = room({variant: 'gomoku', black: 0, limit: 0});
  r.act(0, 'move', {p: 10}); r.act(1, 'move', {p: 20}); r.act(0, 'move', {p: 30});
  r.act(1, 'undo');
  assert.throws(() => r.act(1, 'undo'), {status: 409});
  assert.throws(() => r.act(1, 'undoAnswer', {accept: true}), {status: 409}, 'not by the asker');
  assert.throws(() => r.act(0, 'move', {p: 40}), {status: 409}, 'answer first');
  r.act(0, 'undoAnswer', {accept: false});
  assert.equal(r.state.moves.length, 3);
  r.act(1, 'undo'); r.act(0, 'undoAnswer', {accept: true});
  assert.deepEqual([r.state.moves.map(m => m.p), r.state.turn, r.state.undos], [[10], 'w', [0, 1]]);
  for (const [w, b] of [[21, 31], [22, 32]]) { r.act(1, 'move', {p: w}); r.act(0, 'move', {p: b}); r.act(1, 'undo'); r.act(0, 'undoAnswer', {accept: true}); }
  assert.deepEqual(r.state.undos, [0, 3]);
  r.act(1, 'move', {p: 23}); r.act(0, 'move', {p: 33});
  assert.throws(() => r.act(1, 'undo'), {status: 409}, 'three per game');
});

test('reversi: legal moves only, flips, automatic pass and the disc count', () => {
  const r = room({variant: 'reversi', black: 0, limit: 0});
  assert.deepEqual(S.reversiMoves([...r.state.board], 8, 'b').sort((a, b) => a - b), [19, 26, 37, 44]);
  assert.throws(() => r.act(0, 'move', {p: 0}), {status: 400});
  r.act(0, 'move', {p: 19});
  assert.deepEqual(S.view(r.state, 0).discs, {b: 4, w: 1});
  // The last square: black takes it, turning the last white disc; nobody can move, so the discs are counted.
  r.state.board = 'b'.repeat(62) + 'w.';
  r.state.turn = 'b';
  r.act(0, 'move', {p: 63});
  assert.equal(r.finished.reason, 'discs');
  assert.deepEqual(r.finished.discs, {b: 64, w: 0});
  assert.equal(r.finished.winner, 0);
});

test('missed moves: the computer plays (go passes); three in a row lose', () => {
  const r = room({variant: 'gomoku', black: 0, limit: 30});
  S.timeout(r.state, r.config, r.ctx());
  assert.deepEqual([r.state.moves.length, r.state.moves[0].timeout, r.state.streak], [1, true, [1, 0]]);
  r.act(1, 'move', {p: 0});
  S.timeout(r.state, r.config, r.ctx());
  assert.equal(r.state.streak[0], 2);
  r.act(1, 'move', {p: 1});
  S.timeout(r.state, r.config, r.ctx());
  assert.deepEqual([r.finished.winner, r.finished.reason], [1, 'timeouts']);
  const g = room({variant: 'go', size: 9, black: 0, limit: 30});
  S.timeout(g.state, g.config, g.ctx());
  assert.equal(g.state.moves[0].p, -1);
});

test('resign, leave and the claim after two minutes away', () => {
  let r = room({variant: 'reversi', black: 0, limit: 0});
  r.act(1, 'resign');
  assert.deepEqual([r.finished.winner, r.finished.reason], [0, 'resign']);
  r = room({variant: 'gomoku', black: 0, limit: 0});
  assert.throws(() => r.act(0, 'claim', {}, {away: () => 60_000}), {status: 409});
  r.act(0, 'claim', {}, {away: () => 121_000});
  assert.deepEqual([r.finished.winner, r.finished.reason], [0, 'away']);
  r = room({variant: 'go', size: 9, black: 0, limit: 0});
  S.leave(r.state, 0, r.config, r.ctx());
  assert.deepEqual([r.finished.winner, r.finished.reason], [1, 'left']);
});

// v2.4.5.1: the move is asked for again when it is due (ctx.fire); the go network may answer {wait} until its worker
// thread is done.
test('computer players: the first ask plans, the ask when due answers with a legal move', async () => {
  for (const variant of ['gomoku', 'go', 'reversi']) {
    for (const level of ['easy', 'normal', 'smart']) {
      const r = room({variant, size: 9, black: 1, limit: 0});
      assert.equal(S.bot(r.state, 0, level, Math.random), null, 'not its turn: seat 0 plays white');
      const first = S.bot(r.state, 1, level, Math.random);
      assert.deepEqual([first.action, first.data], ['move', {}], 'the first ask only plans');
      let plan = S.bot(r.state, 1, level, Math.random, {fire: true});
      for (let i = 0; plan.wait && i < 200; i++) { await new Promise(done => setTimeout(done, plan.wait)); plan = S.bot(r.state, 1, level, Math.random, {fire: true}); }
      r.act(1, plan.action, plan.data, {bot: true});
      assert.equal(r.state.moves.length >= 1, true, variant + ' ' + level);
      if (variant === 'go' && level !== 'easy') assert.equal(r.state.moves.at(-1).ai, 'net', 'go ' + level + ' plays with the network');
    }
  }
});

test('the smart gomoku computer takes a five and blocks an open four', () => {
  const r = room({variant: 'gomoku', black: 0, limit: 0}), n = 15;
  for (const [b, w] of [[at(3, 3, n), at(10, 10, n)], [at(4, 3, n), at(10, 11, n)], [at(5, 3, n), at(10, 12, n)], [at(6, 3, n), at(10, 13, n)]]) { r.act(0, 'move', {p: b}); r.act(1, 'move', {p: w}); }
  // Black to move with four in a row: it finishes.
  S.bot(r.state, 0, 'smart', Math.random);
  const win = S.bot(r.state, 0, 'smart', Math.random);
  assert.ok([at(2, 3, n), at(7, 3, n)].includes(win.data.p));
  const r2 = room({variant: 'gomoku', black: 0, limit: 0});
  for (const [b, w] of [[at(3, 3, n), at(10, 10, n)], [at(4, 3, n), at(0, 14, n)], [at(5, 3, n), at(14, 0, n)]]) { r2.act(0, 'move', {p: b}); r2.act(1, 'move', {p: w}); }
  r2.act(0, 'move', {p: at(6, 3, n)});  // black now threatens an open four
  S.bot(r2.state, 1, 'normal', Math.random);
  const block = S.bot(r2.state, 1, 'normal', Math.random);
  assert.ok([at(2, 3, n), at(7, 3, n)].includes(block.data.p), 'white blocks one end');
});

test('counting: the computer holds to the suggestion, then accepts', () => {
  const r = room({variant: 'go', size: 9, black: 0, limit: 0}), n = 9;
  r.act(0, 'move', {p: at(2, 2, n)}); r.act(1, 'move', {p: at(6, 6, n)});
  r.act(0, 'move', {pass: true}); r.act(1, 'move', {pass: true});
  const suggestion = r.state.suggested.slice();
  r.act(0, 'mark', {p: at(6, 6, n)});
  const plan = S.bot(r.state, 1, 'normal', Math.random);
  assert.deepEqual([plan.action, plan.data], ['mark', {p: at(6, 6, n)}], 'it marks the changed group back');
  r.act(1, plan.action, plan.data, {bot: true});
  assert.deepEqual(r.state.dead, suggestion);
  assert.equal(S.bot(r.state, 1, 'normal', Math.random).action, 'accept');
});
