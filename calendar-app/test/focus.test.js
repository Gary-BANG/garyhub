'use strict';
// v2.4.5.0: focus timer records — validation, idempotent saving, the account's day and week start, the weekly
// summary by target, the streak, choices, the homepage brief, and the HTTP gates.
const test = require('node:test'), assert = require('node:assert/strict'), express = require('express'), crypto = require('node:crypto');
const {createSqliteAdapter} = require('./helpers/sqlite-adapter');
const focus = require('../focus-api'), todayApi = require('../today-api');

async function fixture() {
  const db = createSqliteAdapter();
  await db.exec(`CREATE TABLE users(id INTEGER PRIMARY KEY,username TEXT,enabled INTEGER DEFAULT 1,timezone TEXT DEFAULT 'America/Chicago');
    INSERT INTO users(id,username) VALUES(1,'alice'),(2,'bob');
    CREATE TABLE user_preferences(user_id INTEGER PRIMARY KEY,prefs TEXT NOT NULL DEFAULT '{}',revision INTEGER DEFAULT 0);
    CREATE TABLE tasks(id TEXT PRIMARY KEY,user_id INTEGER,title TEXT,start_date TEXT,end_date TEXT,category_id TEXT,status TEXT DEFAULT 'todo',
      completed_at TEXT,reminder_enabled INTEGER DEFAULT 0,note TEXT DEFAULT '',created_at TEXT DEFAULT CURRENT_TIMESTAMP,updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE todo_lists(user_id INTEGER PRIMARY KEY,revision INTEGER DEFAULT 0,state TEXT DEFAULT '[]');`);
  await focus.migrate(db);
  return db;
}
const record = (startedAt, seconds, target = {kind: 'course', key: 'ece470', label: 'ECE 470'}) => ({id: crypto.randomUUID(), startedAt, seconds, completed: true, target});

test('saving checks the record and counts each id once', async () => {
  const db = await fixture(), now = Date.parse('2026-12-02T20:00:00Z');
  const ok = record('2026-12-02T19:00:00Z', 1500);
  assert.deepEqual(await focus.save(db, 1, ok, now), {saved: true, repeat: false});
  assert.deepEqual(await focus.save(db, 1, ok, now), {saved: false, repeat: true});
  await assert.rejects(focus.save(db, 2, ok, now), {status: 409}, 'another account');
  for (const bad of [{seconds: 59}, {seconds: 4 * 3600 + 1}, {seconds: 1.5}, {startedAt: '2026-11-30T00:00:00Z'}, {startedAt: '2026-12-02T19:50:00Z'}, {id: 'x'}, {target: {kind: 'task', key: ''}}])
    await assert.rejects(focus.save(db, 1, {...record('2026-12-02T19:00:00Z', 1500), ...bad}, now), {status: 400}, JSON.stringify(bad));
  // Unknown kinds become free focus without a key; labels are trimmed and cleaned.
  await focus.save(db, 1, {...record('2026-12-02T18:00:00Z', 600), target: {kind: 'weird', key: 'k', label: ' Reading\u0007 '}}, now);
  const row = await db.get(`SELECT kind,target_key,label,local_date FROM focus_sessions WHERE seconds=600`);
  assert.deepEqual({...row}, {kind: 'free', target_key: '', label: 'Reading', local_date: '2026-12-02'});
});

test('days and weeks follow the account zone and week start', async () => {
  const db = await fixture(), now = Date.parse('2026-12-07T03:00:00Z');  // Sunday 6 December, 21:00 in Chicago
  await focus.save(db, 1, record('2026-12-07T02:00:00Z', 1800), now);                                      // Sunday 20:00 local
  await focus.save(db, 1, record('2026-12-05T15:00:00Z', 1200, {kind: 'task', key: 't1', label: 'HW 7'}), now); // Saturday
  await focus.save(db, 1, record('2026-12-06T16:00:00Z', 600, {kind: 'free', key: '', label: ''}), now);  // Sunday
  let s = await focus.summary(db, 1, new Date(now));
  assert.deepEqual([s.date, s.weekStart, s.weekStartsOn, s.today.seconds, s.week.seconds], ['2026-12-06', '2026-11-30', 'monday', 2400, 3600]);
  assert.deepEqual(s.week.targets.map(t => [t.kind, t.key, t.seconds]), [['course', 'ece470', 1800], ['task', 't1', 1200], ['free', '', 600]]);
  assert.deepEqual(s.week.days.map(d => d.seconds), [0, 0, 0, 0, 0, 1200, 2400]);
  assert.equal(s.streak, 2);
  await db.run(`INSERT INTO user_preferences(user_id,prefs) VALUES(1,?)`, [JSON.stringify({'region.weekStart': 'sunday'})]);
  s = await focus.summary(db, 1, new Date(now));
  assert.deepEqual([s.weekStart, s.weekStartsOn, s.week.seconds], ['2026-12-06', 'sunday', 2400]);
  assert.deepEqual(await focus.brief(db, 1, '2026-12-06'), {today: 2400, week: 2400, sessions: 2, weekStart: '2026-12-06'});
  assert.equal((await focus.summary(db, 2, new Date(now))).week.seconds, 0, 'per account');
});

test('choices are the account’s open tasks around today and open to-dos', async () => {
  const db = await fixture();
  await db.exec(`INSERT INTO tasks(id,user_id,title,start_date,end_date,status) VALUES('a',1,'Soon','2026-12-01','2026-12-08','todo'),('b',1,'Done','2026-12-01','2026-12-08','done'),
    ('c',1,'Later','2027-02-01','2027-02-02','todo'),('d',2,'Bob','2026-12-01','2026-12-08','todo');
    INSERT INTO todo_lists(user_id,state) VALUES(1,'[{"id":"x","title":"Read paper","done":false},{"id":"y","title":"Old","done":true}]');`);
  const c = await focus.choices(db, 1, '2026-12-02');
  assert.deepEqual(c, {tasks: [{id: 'a', title: 'Soon', dueDate: '2026-12-08'}], todos: [{id: 'x', title: 'Read paper'}]});
});

test('the homepage summary carries the focus brief, and tolerates a missing table', async () => {
  const db = await fixture();
  await db.exec(`CREATE TABLE categories(id TEXT,user_id INTEGER,name TEXT,color TEXT);
    CREATE TABLE notifications(id INTEGER PRIMARY KEY,user_id INTEGER,type TEXT,title TEXT,body TEXT,action_url TEXT,dedupe_key TEXT,scope TEXT,read_at TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP);`);
  await focus.save(db, 1, record(new Date(Date.now() - 3600_000).toISOString(), 900), Date.now());
  const t = await todayApi.today(db, 1);
  assert.equal(t.focus.today >= 0 && t.focus.week >= 900, true);
  await db.exec('DROP TABLE focus_sessions');
  assert.equal((await todayApi.today(db, 1)).focus, null);
});

test('HTTP: login, account check, save, summary with choices and removal by owner only', async () => {
  const db = await fixture();
  const app = express(); app.use(express.json());
  app.use((req, res, next) => { const id = Number(req.get('x-user')); req.session = {user: id ? {id} : null}; next(); });
  focus.register(app, {db, requireLogin: (req, res, next) => req.session.user ? next() : res.status(401).json({message: '未登录'})});
  app.use((e, req, res, next) => res.status(e.status || 500).json({message: e.message}));
  const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  const base = 'http://127.0.0.1:' + server.address().port;
  const call = async (path, user, body) => { const r = await fetch(base + path, {method: body ? 'POST' : 'GET', headers: {'x-user': String(user), 'content-type': 'application/json'}, body: body ? JSON.stringify(body) : undefined}); return {status: r.status, data: await r.json()}; };
  try {
    assert.equal((await call('/api/hub/focus', 0)).status, 401);
    const item = record(new Date(Date.now() - 30 * 60_000).toISOString(), 25 * 60);
    assert.equal((await call('/api/hub/focus/sessions', 1, {...item, accountId: 2})).status, 409);
    let r = await call('/api/hub/focus/sessions', 1, {...item, accountId: 1});
    assert.equal(r.status, 201);
    assert.equal(r.data.week.seconds, 1500);
    assert.equal((await call('/api/hub/focus/sessions', 1, {...item, accountId: 1})).status, 200);
    r = await call('/api/hub/focus', 1);
    assert.deepEqual([r.data.accountId, r.data.recent.length, Array.isArray(r.data.choices.tasks)], [1, 1, true]);
    assert.equal((await call('/api/hub/focus/sessions/' + item.id + '/remove', 2, {accountId: 2})).status, 404);
    r = await call('/api/hub/focus/sessions/' + item.id + '/remove', 1, {accountId: 1});
    assert.deepEqual([r.status, r.data.week.seconds], [200, 0]);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
