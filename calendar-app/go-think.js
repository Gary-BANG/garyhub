'use strict';
// GaryHub v2.4.5.1: the Go network (go-net.js) runs in one worker thread, so a computer move never holds up the
// server. Jobs wait their turn; with too many waiting, or when the worker fails, callers fall back to the older engine
// in play-stones.js. The worker starts on first use and stops after ten quiet minutes.
const fs = require('fs');
const path = require('path');
const {Worker, isMainThread, parentPort, workerData} = require('worker_threads');

const MODEL = path.join(__dirname, 'go-net', 'g170-b6c96-s175395328-d26788732.bin.gz');

if (!isMainThread && workerData && workerData.goNet) {
  const go = require('./go-net');
  let net = null;
  parentPort.on('message', job => {
    try {
      if (!net) net = go.load(workerData.model);
      const result = job.kind === 'own' ? go.ownership(net, job) : go.think(net, job);
      parentPort.postMessage({id: job.id, ok: true, result});
    } catch (error) {
      parentPort.postMessage({id: job.id, ok: false, error: String(error && error.message || error)});
    }
  });
} else {
  const MAX_WAITING = 6, IDLE = 10 * 60_000, LIMIT = 60_000, REST = 60_000;
  let worker = null, seq = 0, idleTimer = null, brokenUntil = 0, present = null;
  const waiting = new Map();
  const stats = {jobs: 0, failed: 0, busy: 0};

  const available = () => {
    if (present == null) present = fs.existsSync(MODEL);
    return present && Date.now() >= brokenUntil;
  };
  function settle(id, error, result) {
    const job = waiting.get(id);
    if (!job) return;
    waiting.delete(id);
    clearTimeout(job.timer);
    if (error) { stats.failed++; job.reject(error); } else job.resolve(result);
  }
  // Something went wrong with the worker itself: every waiting job fails and the network rests for a minute.
  function broken(error) {
    const old = worker;
    worker = null;
    for (const id of [...waiting.keys()]) settle(id, error);
    brokenUntil = Date.now() + REST;
    if (old) old.terminate().catch(() => {});
  }
  function spawn() {
    const me = new Worker(__filename, {workerData: {goNet: true, model: MODEL}, resourceLimits: {maxOldGenerationSizeMb: 256}});
    me.on('message', msg => { if (worker === me) { settle(msg.id, msg.ok ? null : Error(msg.error), msg.result); rest(); } });
    me.on('error', error => { if (worker === me) broken(error); });
    me.on('exit', () => { if (worker === me) broken(Error('the Go worker stopped')); });
    // After the listeners: adding a 'message' listener would hold the process open again.
    me.unref();
    worker = me;
  }
  // The worker holds the process open only while it has work (a waiting answer); idle, it never keeps Node alive.
  function rest() {
    clearTimeout(idleTimer);
    if (waiting.size || !worker) return;
    worker.unref();
    idleTimer = setTimeout(() => { if (!waiting.size && worker) { const old = worker; worker = null; old.terminate().catch(() => {}); } }, IDLE);
    idleTimer.unref?.();
  }
  function run(job) {
    if (!available()) return Promise.reject(Error('the Go network is not available'));
    if (waiting.size >= MAX_WAITING) { stats.busy++; return Promise.reject(Error('the Go network is busy')); }
    if (!worker) spawn();
    clearTimeout(idleTimer);
    worker.ref();
    const id = ++seq;
    stats.jobs++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => broken(Error('the Go worker took too long')), LIMIT);
      timer.unref?.();
      waiting.set(id, {resolve, reject, timer});
      worker.postMessage({...job, id});
    });
  }
  // Search budgets for the computer, by board size (the visits cap first, then time).
  const BUDGET = {9: {ms: 2200, visits: 220, opening: 4}, 13: {ms: 2600, visits: 140, opening: 6}, 19: {ms: 3000, visits: 70, opening: 8}};
  const scale = Math.max(0.05, Number(process.env.GARYHUB_GO_TIME_SCALE) || 1);
  function move(position, level) {
    const b = BUDGET[position.size] || BUDGET[19];
    return run({kind: 'move', level, ms: Math.round(b.ms * scale), visits: b.visits, opening: b.opening, ...position});
  }
  const ownership = position => run({kind: 'own', ...position});
  module.exports = {available, move, ownership, stats, MODEL, close: () => { if (worker) { const old = worker; worker = null; return old.terminate(); } }};
}
