'use strict';
// GaryHub v2.4.5.1: the Go computer's "smart" and "normal" levels. A small residual network trained by KataGo — the open
// AlphaGo Zero-style Go program — reads the position and suggests moves and who is winning; "smart" adds a short
// tree search (PUCT, as in AlphaGo Zero) on top. Everything here is plain JavaScript on the CPU, run in a worker thread
// (go-think.js) so the server never waits on it.
//
// The network is g170-b6c96-s175395328-d26788732 (6 blocks, 96 channels), from KataGo's g170 run, released under CC0
// (see go-net/README.md). The file format, input features (KataGo input version 7) and forward pass follow KataGo's
// published design (KataGo is MIT licensed, © David J Wu); this is a fresh implementation of the parts a model of
// version 8 needs, for the rules played here: area scoring, simple ko, no suicide, 7.5 komi.
const fs = require('fs');
const zlib = require('zlib');

const EMPTY = 0, BLACK = 1, WHITE = 2;
const opp = c => 3 - c;
const SPATIAL = 22, GLOBAL = 19;

// ---- Model file ----------------------------------------------------------------------------------------------------
// Text header tokens separated by white space; every block of weights is "@BIN@" followed by little-endian float32s.
function parse(buffer) {
  let at = 0;
  const space = c => c === 32 || c === 10 || c === 13 || c === 9;
  const skip = () => { while (at < buffer.length && space(buffer[at])) at++; };
  function token() {
    skip();
    const start = at;
    while (at < buffer.length && !space(buffer[at])) at++;
    if (start === at) throw Error('model: unexpected end of file');
    return buffer.toString('latin1', start, at);
  }
  const int = () => { const v = Number(token()); if (!Number.isInteger(v)) throw Error('model: expected an integer'); return v; };
  const num = () => { const v = Number(token()); if (!Number.isFinite(v)) throw Error('model: expected a number'); return v; };
  function floats(count) {
    skip();
    if (buffer.toString('latin1', at, at + 5) !== '@BIN@') throw Error('model: expected @BIN@ at byte ' + at);
    at += 5;
    if (at + count * 4 > buffer.length) throw Error('model: weights cut short');
    const out = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const v = buffer.readFloatLE(at + i * 4);
      if (!Number.isFinite(v)) throw Error('model: weight is not finite');
      out[i] = Math.abs(v) < 1e-30 ? 0 : v;
    }
    at += count * 4;
    return out;
  }
  // Convolution weights stay in the file's order: [ky][kx][in][out].
  function conv() {
    const name = token(), ky = int(), kx = int(), ic = int(), oc = int(), dy = int(), dx = int();
    if (ky !== kx || ky % 2 !== 1 || dy !== 1 || dx !== 1 || ic < 1 || oc < 1) throw Error('model: unsupported convolution ' + name);
    return {name, k: ky, ic, oc, w: floats(ky * kx * ic * oc)};
  }
  // Batch norm folded into one scale and one bias per channel.
  function norm() {
    const name = token(), c = int(), eps = num(), hasScale = int(), hasBias = int();
    const mean = floats(c), variance = floats(c), scale = hasScale ? floats(c) : null, bias = hasBias ? floats(c) : null;
    const s = new Float32Array(c), b = new Float32Array(c);
    for (let i = 0; i < c; i++) { s[i] = (scale ? scale[i] : 1) / Math.sqrt(variance[i] + eps); b[i] = (bias ? bias[i] : 0) - s[i] * mean[i]; }
    return {name, c, s, b};
  }
  const activation = () => token();
  function matmul() { const name = token(), ic = int(), oc = int(); return {name, ic, oc, w: floats(ic * oc)}; }
  function matbias() { const name = token(), c = int(); return {name, c, w: floats(c)}; }

  const name = token(), version = int(), inputs = int(), globals = int();
  if (version !== 8 || inputs !== SPATIAL || globals !== GLOBAL) throw Error('model: only version 8 networks with 22/19 inputs are supported');
  token();
  const blockCount = int(), channels = int(), midChannels = int(), regularChannels = int(), dilatedChannels = int(), gpoolChannels = int();
  const trunk = {channels, midChannels, regularChannels, dilatedChannels, gpoolChannels, initialConv: conv(), initialMatMul: matmul(), blocks: []};
  for (let i = 0; i < blockCount; i++) {
    const kind = token();
    if (kind === 'ordinary_block') trunk.blocks.push({kind, name: token(), preBN: norm(), preAct: activation(), regularConv: conv(), midBN: norm(), midAct: activation(), finalConv: conv()});
    else if (kind === 'gpool_block') trunk.blocks.push({kind, name: token(), preBN: norm(), preAct: activation(), regularConv: conv(), gpoolConv: conv(), gpoolBN: norm(), gpoolAct: activation(),
      gpoolToBiasMul: matmul(), midBN: norm(), midAct: activation(), finalConv: conv()});
    else throw Error('model: unsupported block ' + kind);
  }
  trunk.tipBN = norm(); trunk.tipAct = activation();
  const policy = {name: token(), p1Conv: conv(), g1Conv: conv(), g1BN: norm(), g1Act: activation(), gpoolToBiasMul: matmul(), p1BN: norm(), p1Act: activation(), p2Conv: conv(), gpoolToPassMul: matmul()};
  const value = {name: token(), v1Conv: conv(), v1BN: norm(), v1Act: activation(), v2Mul: matmul(), v2Bias: matbias(), v2Act: activation(), v3Mul: matmul(), v3Bias: matbias(), sv3Mul: matmul(), sv3Bias: matbias(), ownConv: conv()};
  skip();
  if (at !== buffer.length) throw Error('model: unexpected data after the value head');
  if (value.v3Mul.oc !== 3 || value.sv3Mul.oc < 3 || value.ownConv.oc !== 1 || policy.gpoolToPassMul.oc < 1) throw Error('model: unexpected head shapes');
  return {name, version, trunk, policy, value};
}
function load(file) { return new Net(parse(zlib.gunzipSync(fs.readFileSync(file)))); }

// ---- Forward pass (positions × channels, row-major) ------------------------------------------------------------------
// conv: out[p][o] (+)= Σ in[q][i] · w[k][i][o] over the k×k window around p (zero outside the board). Inputs after
// ReLU are often zero and are skipped; with a multiple of 8 output channels the inner loop is unrolled (about twice as
// fast on Node 20).
function convolve(input, n, layer, out, accumulate) {
  const {k, ic, oc, w} = layer, r = (k - 1) >> 1, wide = oc % 8 === 0;
  if (!accumulate) out.fill(0, 0, n * n * oc);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const ob = (y * n + x) * oc;
      for (let ky = 0; ky < k; ky++) {
        const yy = y + ky - r;
        if (yy < 0 || yy >= n) continue;
        for (let kx = 0; kx < k; kx++) {
          const xx = x + kx - r;
          if (xx < 0 || xx >= n) continue;
          const ib = (yy * n + xx) * ic, wb = (ky * k + kx) * ic * oc;
          for (let i = 0; i < ic; i++) {
            const v = input[ib + i];
            if (v === 0) continue;
            let wo = wb + i * oc;
            if (wide) {
              for (let o = ob, end = ob + oc; o < end; o += 8, wo += 8) {
                out[o] += v * w[wo]; out[o + 1] += v * w[wo + 1]; out[o + 2] += v * w[wo + 2]; out[o + 3] += v * w[wo + 3];
                out[o + 4] += v * w[wo + 4]; out[o + 5] += v * w[wo + 5]; out[o + 6] += v * w[wo + 6]; out[o + 7] += v * w[wo + 7];
              }
            } else for (let o = 0; o < oc; o++) out[ob + o] += v * w[wo + o];
          }
        }
      }
    }
  }
}
// Folded batch norm, then ReLU (version 8 uses ReLU throughout).
function normRelu(input, count, bn, out) {
  const c = bn.c, s = bn.s, b = bn.b;
  for (let p = 0; p < count; p++) {
    const base = p * c;
    for (let i = 0; i < c; i++) { const v = input[base + i] * s[i] + b[i]; out[base + i] = v > 0 ? v : 0; }
  }
}
// Global pooling: mean, mean scaled by board size, and max (trunk and policy); the value head uses a second size term.
function pool(input, count, c, valueHead) {
  const out = new Float32Array(3 * c), root = Math.sqrt(count), scale = (root - 14) * 0.1, scale2 = (root - 14) * (root - 14) * 0.01 - 0.1;
  for (let i = 0; i < c; i++) {
    let sum = 0, max = -1;
    for (let p = 0; p < count; p++) { const v = input[p * c + i]; sum += v; if (v > max) max = v; }
    const mean = sum / count;
    out[i] = mean; out[c + i] = mean * scale; out[2 * c + i] = valueHead ? mean * scale2 : max;
  }
  return out;
}
function multiply(input, layer, bias) {
  const {ic, oc, w} = layer, out = new Float32Array(oc);
  for (let i = 0; i < ic; i++) { const v = input[i]; if (v === 0) continue; const base = i * oc; for (let o = 0; o < oc; o++) out[o] += v * w[base + o]; }
  if (bias) for (let o = 0; o < oc; o++) out[o] += bias.w[o];
  return out;
}
function addBias(map, count, bias) { const c = bias.length; for (let p = 0; p < count; p++) for (let i = 0; i < c; i++) map[p * c + i] += bias[i]; }

// The eight symmetries of a square board: where point p goes under symmetry s.
const symCache = new Map();
function symmetries(n) {
  if (!symCache.has(n)) {
    const all = [];
    for (let s = 0; s < 8; s++) {
      const map = new Int16Array(n * n);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        let a = s & 1 ? n - 1 - x : x, b = s & 2 ? n - 1 - y : y;
        if (s & 4) [a, b] = [b, a];
        map[y * n + x] = b * n + a;
      }
      all.push(map);
    }
    symCache.set(n, all);
  }
  return symCache.get(n);
}

class Net {
  constructor(model) { this.model = model; this.scratch = new Map(); this.evals = 0; }
  buffers(n) {
    if (!this.scratch.has(n)) {
      const N = n * n, t = this.model.trunk, c = Math.max(t.channels, t.midChannels, t.regularChannels, 96);
      this.scratch.set(n, {input: new Float32Array(N * SPATIAL), trunk: new Float32Array(N * t.channels), x: new Float32Array(N * c), mid: new Float32Array(N * c),
        g: new Float32Array(N * c), p1: new Float32Array(N * c), g1: new Float32Array(N * c), v1: new Float32Array(N * c),
        pol: new Float32Array(N * this.model.policy.p2Conv.oc), own: new Float32Array(N)});
    }
    return this.scratch.get(n);
  }
  // spatial: N×22 features, global: 19 features, both in board coordinates; s: symmetry used for this evaluation.
  // Returns raw logits: policy (N + 1, pass last), value [win, loss, no result] and score values, ownership — all from
  // the point of view of the side to move, back in board coordinates.
  run(spatial, global, n, s = 0) {
    const N = n * n, m = this.model, t = m.trunk, buf = this.buffers(n), map = symmetries(n)[s];
    for (let p = 0; p < N; p++) buf.input.set(spatial.subarray(p * SPATIAL, p * SPATIAL + SPATIAL), map[p] * SPATIAL);
    const trunk = buf.trunk, C = t.channels;
    convolve(buf.input, n, t.initialConv, trunk, false);
    addBias(trunk, N, multiply(global, t.initialMatMul));
    for (const block of t.blocks) {
      normRelu(trunk, N, block.preBN, buf.x);
      if (block.kind === 'ordinary_block') {
        convolve(buf.x, n, block.regularConv, buf.mid, false);
        normRelu(buf.mid, N, block.midBN, buf.mid);
        convolve(buf.mid, n, block.finalConv, trunk, true);
      } else {
        convolve(buf.x, n, block.regularConv, buf.mid, false);
        convolve(buf.x, n, block.gpoolConv, buf.g, false);
        normRelu(buf.g, N, block.gpoolBN, buf.g);
        addBias(buf.mid, N, multiply(pool(buf.g, N, block.gpoolConv.oc, false), block.gpoolToBiasMul));
        normRelu(buf.mid, N, block.midBN, buf.mid);
        convolve(buf.mid, n, block.finalConv, trunk, true);
      }
    }
    normRelu(trunk, N, t.tipBN, buf.x);
    const P = m.policy, V = m.value;
    convolve(buf.x, n, P.p1Conv, buf.p1, false);
    convolve(buf.x, n, P.g1Conv, buf.g1, false);
    normRelu(buf.g1, N, P.g1BN, buf.g1);
    const gp = pool(buf.g1, N, P.g1Conv.oc, false);
    addBias(buf.p1, N, multiply(gp, P.gpoolToBiasMul));
    normRelu(buf.p1, N, P.p1BN, buf.p1);
    convolve(buf.p1, n, P.p2Conv, buf.pol, false);
    const pass = multiply(gp, P.gpoolToPassMul)[0];
    convolve(buf.x, n, V.v1Conv, buf.v1, false);
    normRelu(buf.v1, N, V.v1BN, buf.v1);
    const v2 = multiply(pool(buf.v1, N, V.v1Conv.oc, true), V.v2Mul, V.v2Bias);
    for (let i = 0; i < v2.length; i++) if (v2[i] < 0) v2[i] = 0;
    const value = multiply(v2, V.v3Mul, V.v3Bias), score = multiply(v2, V.sv3Mul, V.sv3Bias);
    convolve(buf.v1, n, V.ownConv, buf.own, false);
    const policy = new Float32Array(N + 1), own = new Float32Array(N), pc = P.p2Conv.oc;
    for (let p = 0; p < N; p++) { policy[p] = buf.pol[map[p] * pc]; own[p] = buf.own[map[p]]; }
    policy[N] = pass;
    this.evals++;
    return {policy, value, score, own};
  }
}

// ---- Boards ----------------------------------------------------------------------------------------------------------
const nbCache = new Map();
function nbs(n) {
  if (!nbCache.has(n)) {
    const list = [];
    for (let p = 0; p < n * n; p++) { const x = p % n, y = (p - x) / n, out = []; if (x > 0) out.push(p - 1); if (x < n - 1) out.push(p + 1); if (y > 0) out.push(p - n); if (y < n - 1) out.push(p + n); list.push(out); }
    nbCache.set(n, list);
  }
  return nbCache.get(n);
}
// The chain through p: its stones and its liberties.
function chainAt(cells, n, p) {
  const color = cells[p], nb = nbs(n), stones = [p], seen = new Uint8Array(n * n), libs = [];
  seen[p] = 1;
  for (let i = 0; i < stones.length; i++) {
    for (const q of nb[stones[i]]) {
      if (seen[q]) continue;
      if (cells[q] === EMPTY) { seen[q] = 1; libs.push(q); }
      else if (cells[q] === color) { seen[q] = 1; stones.push(q); }
    }
  }
  return {stones, libs};
}
// Every chain on the board, labelled, with its liberty count.
function chains(cells, n) {
  const N = n * n, id = new Int16Array(N).fill(-1), list = [];
  for (let p = 0; p < N; p++) {
    if (cells[p] === EMPTY || id[p] >= 0) continue;
    const c = chainAt(cells, n, p);
    for (const s of c.stones) id[s] = list.length;
    list.push({color: cells[p], stones: c.stones, libs: c.libs});
  }
  return {id, list};
}
// Plays color at p; null when illegal (occupied, the ko point, suicide).
function play(cells, n, p, color, ko) {
  if (cells[p] !== EMPTY || p === ko) return null;
  const next = cells.slice(), nb = nbs(n), foe = opp(color);
  next[p] = color;
  let captured = 0, capturedAt = -1;
  for (const q of nb[p]) {
    if (next[q] !== foe) continue;
    const c = chainAt(next, n, q);
    if (c.libs.length) continue;
    for (const s of c.stones) next[s] = EMPTY;
    captured += c.stones.length; capturedAt = q;
  }
  const mine = chainAt(next, n, p);
  if (!mine.libs.length) return null;
  return {cells: next, captured, ko: captured === 1 && mine.stones.length === 1 && mine.libs.length === 1 ? capturedAt : -1};
}
function legal(cells, n, p, color, ko) {
  if (cells[p] !== EMPTY || p === ko) return false;
  const nb = nbs(n)[p];
  for (const q of nb) if (cells[q] === EMPTY) return true;
  return play(cells, n, p, color, ko) !== null;
}

// ---- Ladders (input features 14–17) ----------------------------------------------------------------------------------
// Whether the chain at loc, with one liberty and its owner to move, is caught in a ladder. The defender may extend or
// capture an attacker chain in atari; with three or more liberties it is out, with two the attacker tries both.
// A search that runs too long counts as "not captured".
const LADDER_NODES = 600;
function ladderCaptured(cells, n, loc, ko, budget) {
  if (--budget.left < 0) { budget.out = true; return false; }
  const defender = cells[loc], attacker = opp(defender), mine = chainAt(cells, n, loc), nb = nbs(n);
  if (mine.libs.length !== 1) return mine.libs.length === 0;
  const tries = [];
  for (const s of mine.stones) for (const q of nb[s]) {
    if (cells[q] !== attacker) continue;
    const c = chainAt(cells, n, q);
    if (c.libs.length === 1 && !tries.includes(c.libs[0])) tries.push(c.libs[0]);
  }
  if (!tries.includes(mine.libs[0])) tries.push(mine.libs[0]);
  for (const move of tries) {
    const after = play(cells, n, move, defender, ko);
    if (!after) continue;
    const libs = chainAt(after.cells, n, loc).libs;
    if (libs.length >= 3) return false;
    if (libs.length === 2 && !ladderAttack(after.cells, n, loc, libs, after.ko, budget)) return false;
    if (budget.out) return false;
  }
  return true;
}
// The chain at loc has two liberties and the attacker moves: does either liberty catch it?
function ladderAttack(cells, n, loc, libs, ko, budget, working) {
  const attacker = opp(cells[loc]);
  let caught = false;
  for (const move of libs) {
    const after = play(cells, n, move, attacker, ko);
    if (!after) continue;
    if (after.cells[loc] === EMPTY) { caught = true; if (working) working.push(move); else return true; continue; }
    if (ladderCaptured(after.cells, n, loc, after.ko, budget)) { caught = true; if (working) working.push(move); else return true; }
    if (budget.out) return false;
  }
  return caught;
}
// Calls found(stones, color, workingMoves) for every chain with one or two liberties that a ladder captures.
function ladders(cells, n, found, info = chains(cells, n)) {
  for (const c of info.list) {
    if (c.libs.length > 2) continue;
    const budget = {left: LADDER_NODES, out: false}, loc = c.stones[0];
    if (c.libs.length === 1) { if (ladderCaptured(cells, n, loc, -1, budget)) found(c.stones, c.color, null); }
    else {
      const working = [];
      if (ladderAttack(cells, n, loc, c.libs, -1, budget, working) && working.length) found(c.stones, c.color, working);
    }
  }
}

// Area: stones, and empty regions bordered by one colour only (a close stand-in for KataGo's area map).
function area(cells, n) {
  const N = n * n, owner = new Int8Array(N), seen = new Uint8Array(N), nb = nbs(n);
  for (let p = 0; p < N; p++) {
    if (cells[p] !== EMPTY) { owner[p] = cells[p]; continue; }
    if (seen[p]) continue;
    const region = [p];
    let borders = 0;
    seen[p] = 1;
    for (let i = 0; i < region.length; i++) for (const q of nb[region[i]]) {
      if (cells[q] === EMPTY) { if (!seen[q]) { seen[q] = 1; region.push(q); } } else borders |= cells[q];
    }
    if (borders === BLACK || borders === WHITE) for (const q of region) owner[q] = borders;
  }
  return owner;
}

// ---- Positions and features ------------------------------------------------------------------------------------------
// A position remembers the last five moves and the two boards before it (the network reads them).
function position(n, komi) { return {n, komi, cells: new Int8Array(n * n), pla: BLACK, ko: -1, moves: [], prev: [], passes: 0}; }
function advance(pos, p) {
  const n = pos.n, next = {n, komi: pos.komi, pla: opp(pos.pla), moves: [...pos.moves.slice(-4), {c: pos.pla, p}], prev: [pos.cells, ...pos.prev.slice(0, 1)], passes: 0};
  if (p < 0) return Object.assign(next, {cells: pos.cells, ko: -1, passes: pos.passes + 1});
  const after = play(pos.cells, n, p, pos.pla, pos.ko);
  if (!after) return null;
  return Object.assign(next, {cells: after.cells, ko: after.ko});
}
// Rebuilds a position from the game's moves ({c: 'b'|'w', p}); null if they do not replay.
function replay(n, komi, moves) {
  let pos = position(n, komi);
  for (const m of moves) {
    const c = m.c === 'w' ? WHITE : BLACK;
    if (c !== pos.pla) { pos = {...pos, pla: c, moves: [], prev: [], ko: -1}; }
    pos = advance(pos, m.p);
    if (!pos) return null;
  }
  return pos;
}

const ladderCache = new Map();
function laddersCached(cells, n, info) {
  const key = n + ':' + Buffer.from(cells.buffer, cells.byteOffset, cells.length).toString('latin1');
  let hit = ladderCache.get(key);
  if (!hit) {
    hit = [];
    ladders(cells, n, (stones, color, working) => hit.push({stones, color, working}), info);
    ladderCache.set(key, hit);
    if (ladderCache.size > 2000) ladderCache.delete(ladderCache.keys().next().value);
  }
  return hit;
}
function features(pos) {
  const {n, cells, pla, ko} = pos, N = n * n, F = SPATIAL, s = new Float32Array(N * F), g = new Float32Array(GLOBAL), foe = opp(pla);
  const info = chains(cells, n);
  for (let p = 0; p < N; p++) {
    const base = p * F, c = cells[p];
    s[base] = 1;
    if (c === EMPTY) continue;
    s[base + (c === pla ? 1 : 2)] = 1;
    const libs = info.list[info.id[p]].libs.length;
    if (libs >= 1 && libs <= 3) s[base + 2 + libs] = 1;
  }
  if (ko >= 0) s[ko * F + 6] = 1;
  // The last five moves, newest first, while they alternate as expected (passes go to the global features).
  let depth = 0;
  for (let k = 1; k <= 5; k++) {
    const m = pos.moves[pos.moves.length - k];
    if (!m || m.c !== (k % 2 ? foe : pla)) break;
    if (m.p < 0) g[k - 1] = 1; else s[m.p * F + 8 + k] = 1;
    depth = k;
  }
  for (const hit of laddersCached(cells, n, info)) {
    for (const st of hit.stones) s[st * F + 14] = 1;
    if (hit.color === foe && hit.working) for (const w of hit.working) s[w * F + 17] = 1;
  }
  const prev1 = depth < 1 ? cells : pos.prev[0] || cells, prev2 = depth < 2 ? prev1 : pos.prev[1] || prev1;
  for (const hit of laddersCached(prev1, n)) for (const st of hit.stones) s[st * F + 15] = 1;
  for (const hit of laddersCached(prev2, n)) for (const st of hit.stones) s[st * F + 16] = 1;
  const owner = area(cells, n);
  for (let p = 0; p < N; p++) if (owner[p] === pla) s[p * F + 18] = 1; else if (owner[p] === foe) s[p * F + 19] = 1;
  const selfKomi = pla === WHITE ? pos.komi : -pos.komi;
  g[5] = selfKomi / 20;
  // A pass now would end the game (the last move was a pass).
  g[14] = pos.moves.length && pos.moves[pos.moves.length - 1].p < 0 ? 1 : 0;
  // Komi parity wave (area scoring).
  const even = N % 2 === 0, floor = even ? Math.floor(selfKomi / 2) * 2 : Math.floor((selfKomi - 1) / 2) * 2 + 1;
  const delta = Math.min(2, Math.max(0, selfKomi - floor));
  g[18] = delta < 0.5 ? delta : delta < 1.5 ? 1 - delta : delta - 2;
  return {spatial: s, global: g};
}

// ---- Evaluation ------------------------------------------------------------------------------------------------------
// Probabilities over the legal moves (pass included), the value for the side to move and ownership (+1 black).
function evaluate(net, pos, rng = Math.random) {
  const {n, cells, pla, ko} = pos, N = n * n, {spatial, global} = features(pos);
  const out = net.run(spatial, global, n, Math.floor(rng() * 8));
  const moves = [], logits = [];
  for (let p = 0; p < N; p++) if (legal(cells, n, p, pla, ko)) { moves.push(p); logits.push(out.policy[p]); }
  moves.push(-1); logits.push(out.policy[N]);
  const max = Math.max(...logits), prior = new Float32Array(moves.length);
  let sum = 0;
  for (let i = 0; i < logits.length; i++) { prior[i] = Math.exp(logits[i] - max); sum += prior[i]; }
  for (let i = 0; i < prior.length; i++) prior[i] /= sum;
  const [wl, ll, nl] = out.value, vm = Math.max(wl, ll, nl), we = Math.exp(wl - vm), le = Math.exp(ll - vm), ne = Math.exp(nl - vm), total = we + le + ne;
  const win = we / total, loss = le / total, lead = out.score[2] * 20;
  const own = new Float32Array(N), sign = pla === BLACK ? 1 : -1;
  for (let p = 0; p < N; p++) own[p] = sign * Math.tanh(out.own[p]);
  return {moves, prior, win, loss, lead, own};
}
// Dead stones by ownership: a chain whose points mostly belong to the other side.
function deadStones(cells, n, own) {
  const info = chains(cells, n), dead = [];
  for (const c of info.list) {
    const sign = c.color === BLACK ? 1 : -1, avg = c.stones.reduce((sum, s) => sum + own[s] * sign, 0) / c.stones.length;
    if (avg < -0.3) dead.push(...c.stones);
  }
  return dead.sort((a, b) => a - b);
}
// Area count with the given dead stones removed: black minus white minus komi.
function areaScore(cells, n, komi, dead) {
  const board = cells.slice();
  for (const p of dead) board[p] = EMPTY;
  const owner = area(board, n);
  let diff = -komi;
  for (const o of owner) diff += o === BLACK ? 1 : o === WHITE ? -1 : 0;
  return diff;
}
// The same board with no history. After a pass the network is told that another pass ends the game, and then it judges
// the board as it stands (every stone counts); counting here removes dead stones by agreement instead, so ownership
// for counting is read as if play went on.
const continuing = pos => ({n: pos.n, komi: pos.komi, cells: pos.cells, pla: pos.pla, ko: -1, moves: [], prev: [], passes: 0});
// The search's view of a position for the side to move: win minus loss, nudged by the expected margin.
const utility = (win, loss, lead, n) => win - loss + 0.12 * Math.tanh(lead / (n * 0.6));

// ---- Search (PUCT, as in AlphaGo Zero) ---------------------------------------------------------------------------------
const CPUCT = 1.1, FPU = 0.25;
function node(pos) { return {pos, n: 0, w: 0, moves: null, prior: null, kids: null, own: null, end: false}; }
function expand(net, leaf, rng, counted) {
  const pos = leaf.pos;
  if (pos.passes >= 2) {
    // Two passes: the game is counted as it is here, dead stones removed by the network's view of play going on.
    leaf.end = true;
    const key = pos.pla + ':' + Buffer.from(pos.cells.buffer, pos.cells.byteOffset, pos.cells.length).toString('latin1');
    if (!counted.has(key)) counted.set(key, evaluate(net, continuing(pos), rng).own);
    const diff = areaScore(pos.cells, pos.n, pos.komi, deadStones(pos.cells, pos.n, counted.get(key)));
    const mine = pos.pla === BLACK ? diff : -diff;
    return (mine > 0 ? 1 : -1) + 0.12 * Math.tanh(mine / (pos.n * 0.6));
  }
  const e = evaluate(net, pos, rng);
  leaf.moves = e.moves; leaf.prior = e.prior; leaf.kids = new Array(e.moves.length).fill(null); leaf.own = e.own;
  leaf.win = e.win; leaf.lead = e.lead;
  return utility(e.win, e.loss, e.lead, pos.n);
}
// One playout: walk down by PUCT, evaluate the new leaf, and pass the value back up (each node keeps the value for
// the player who moved into it).
function simulate(net, root, rng, counted) {
  const path = [root];
  let cur = root;
  while (cur.kids && !cur.end) {
    const parentQ = cur.n ? -cur.w / cur.n : 0, sqrt = Math.sqrt(Math.max(1, cur.n));
    let best = -1, bestScore = -Infinity;
    for (let i = 0; i < cur.moves.length; i++) {
      const kid = cur.kids[i], q = kid && kid.n ? kid.w / kid.n : parentQ - FPU;
      const score = q + CPUCT * cur.prior[i] * sqrt / (1 + (kid ? kid.n : 0));
      if (score > bestScore) { bestScore = score; best = i; }
    }
    let kid = cur.kids[best];
    if (!kid) {
      const pos = advance(cur.pos, cur.moves[best]);
      if (!pos) { cur.prior[best] = 0; continue; }
      kid = cur.kids[best] = node(pos);
    }
    path.push(kid);
    cur = kid;
    if (!kid.n) break;
  }
  const leaf = path[path.length - 1];
  let value = leaf.end ? (leaf.n ? leaf.w / leaf.n : null) : null;
  // The value from the leaf's side to move; the node itself stores it for the player who moved into it.
  value = value == null ? -expand(net, leaf, rng, counted) : value;
  for (let i = path.length - 1; i >= 0; i--) { path[i].n++; path[i].w += value; value = -value; }
}

// job: {size, komi, moves, level: 'normal'|'smart', ms, visits, opening}. Returns {p, visits, win, own} for the side to move.
function think(net, job, rng = Math.random) {
  const n = job.size, pos = replay(n, job.komi, job.moves || []);
  if (!pos) throw Error('position does not replay');
  if (job.board && job.board !== [...pos.cells].map(c => '.bw'[c]).join('')) throw Error('position does not match the board');
  const root = node(pos), counted = new Map();
  expand(net, root, rng, counted);
  root.n = 1;
  // The root's ownership is only reported for counting when the last move was not a pass (see continuing()).
  const lastPass = pos.moves.length && pos.moves[pos.moves.length - 1].p < 0;
  const report = (p, extra = {}) => ({p, win: root.win, lead: root.lead, own: lastPass ? null : Array.from(root.own, v => Math.round(v * 1000) / 1000), evals: net.evals, ...extra});
  if (job.level !== 'smart') {
    // "normal": no search — a move drawn from the network's own preferences, a little sharpened.
    const top = Math.max(...root.prior), pool = [];
    root.moves.forEach((p, i) => { if (root.prior[i] >= top * 0.08) pool.push({p, w: Math.pow(root.prior[i], 1.4)}); });
    let r = rng() * pool.reduce((s, x) => s + x.w, 0);
    for (const x of pool) { r -= x.w; if (r <= 0) return report(x.p, {visits: 1}); }
    return report(pool[0].p, {visits: 1});
  }
  const until = Date.now() + job.ms;
  while (root.n < job.visits && Date.now() < until) simulate(net, root, rng, counted);
  // Most visited move; in the first moves of a game, sometimes another well-searched one for variety.
  const ranked = root.moves.map((p, i) => ({p, n: root.kids[i] ? root.kids[i].n : 0, q: root.kids[i] && root.kids[i].n ? root.kids[i].w / root.kids[i].n : -1})).sort((a, b) => b.n - a.n || b.q - a.q);
  let pick = ranked[0];
  if (job.opening && pos.moves.length < job.opening) {
    const close = ranked.filter(x => x.n >= ranked[0].n * 0.6 && x.q >= ranked[0].q - 0.05);
    pick = close[Math.floor(rng() * close.length)];
  }
  return report(pick.p, {visits: root.n, q: pick.q});
}
// Ownership of the position as the network sees it (for suggesting dead stones at counting).
function ownership(net, job, rng = Math.random) {
  const pos = replay(job.size, job.komi, job.moves || []);
  if (!pos) throw Error('position does not replay');
  const e = evaluate(net, continuing(pos), rng);
  return {own: Array.from(e.own, v => Math.round(v * 1000) / 1000), win: e.win, lead: e.lead};
}

module.exports = {load, parse, Net, think, ownership, evaluate, features, replay, advance, position, ladders, chains, play, legal, area, areaScore, deadStones, symmetries, EMPTY, BLACK, WHITE};
