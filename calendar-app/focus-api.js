'use strict';
// Focus timer records (v2.4.5.0). The timer itself runs in the page (tools.garyhub.uk/focus/); when a focus period ends,
// the page saves how long it lasted and what it was for: a Study Hub course, a Calendar task, a to-do, or free focus.
// The summary gives today, this week (by the account's week start) and the week per target, which the Study Hub and
// the homepage "today" panel show. Saving is idempotent by the page's own id, so a retry never counts twice.
// No foreign key to users (like the other tables since v2.2.0.0); account deletion clears the table (account-admin.js).
const {localParts, isValidTimeZone} = require('./reminder-utils');
const {rateLimit} = require('./rate-limit');

const KINDS = ['course', 'task', 'todo', 'free'];
const MIN_SECONDS = 60, MAX_SECONDS = 4 * 3600, MAX_AGE = 36 * 3600_000, SKEW = 5 * 60_000, DAY_LIMIT = 200;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const fail = (status, message) => Object.assign(Error(message), {status});
const route = fn => (req, res, next) => Promise.resolve(fn(req, res)).catch(error => {
  if (!error.status) return next(error);
  res.status(error.status).json({message: error.message});
});
const clean = (value, max) => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max) : '';
const addDays = (date, days) => new Date(Date.parse(date + 'T00:00:00Z') + days * 86400000).toISOString().slice(0, 10);
const weekday = date => new Date(date + 'T00:00:00Z').getUTCDay();

async function migrate(db) {
  await db.run(`CREATE TABLE IF NOT EXISTS focus_sessions(id TEXT PRIMARY KEY,user_id INTEGER NOT NULL,started_at TEXT NOT NULL,seconds INTEGER NOT NULL,
    local_date TEXT NOT NULL,kind TEXT NOT NULL,target_key TEXT NOT NULL DEFAULT '',label TEXT NOT NULL DEFAULT '',completed INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
  await db.run('CREATE INDEX IF NOT EXISTS idx_focus_sessions_user_date ON focus_sessions(user_id,local_date)');
}

async function account(db, userId) {
  const row = await db.get('SELECT u.timezone,p.prefs FROM users u LEFT JOIN user_preferences p ON p.user_id=u.id WHERE u.id=?', [userId]);
  let prefs = {};
  try { prefs = JSON.parse(row?.prefs || '{}') || {}; } catch {}
  return {zone: row && isValidTimeZone(row.timezone) ? row.timezone : 'Etc/UTC', sunday: prefs['region.weekStart'] === 'sunday'};
}
function weekOf(date, sunday) {
  const back = sunday ? weekday(date) : (weekday(date) + 6) % 7;
  return addDays(date, -back);
}

// The short version for the homepage "today" panel (today-api.js); null while the table does not exist yet.
async function brief(db, userId, date) {
  try {
    let sunday = false;
    try { sunday = (await account(db, userId)).sunday; } catch {}
    const start = weekOf(date, sunday);
    const today = await db.get('SELECT COALESCE(SUM(seconds),0) AS s FROM focus_sessions WHERE user_id=? AND local_date=?', [userId, date]);
    const week = await db.get('SELECT COALESCE(SUM(seconds),0) AS s,COUNT(*) AS n FROM focus_sessions WHERE user_id=? AND local_date BETWEEN ? AND ?', [userId, start, addDays(start, 6)]);
    return {today: today.s, week: week.s, sessions: week.n, weekStart: start};
  } catch { return null; }
}

async function summary(db, userId, now = new Date()) {
  const {zone, sunday} = await account(db, userId), date = localParts(now, zone).date, start = weekOf(date, sunday), end = addDays(start, 6);
  const rows = await db.all('SELECT local_date,seconds,kind,target_key,label,started_at FROM focus_sessions WHERE user_id=? AND local_date BETWEEN ? AND ? ORDER BY started_at', [userId, start, end]);
  const days = Array.from({length: 7}, (_, i) => ({date: addDays(start, i), seconds: 0}));
  const targets = new Map();
  let todaySeconds = 0, todaySessions = 0, total = 0;
  for (const row of rows) {
    const day = days.find(d => d.date === row.local_date);
    if (day) day.seconds += row.seconds;
    if (row.local_date === date) { todaySeconds += row.seconds; todaySessions++; }
    total += row.seconds;
    const key = row.kind + ':' + row.target_key;
    const entry = targets.get(key) || {kind: row.kind, key: row.target_key, label: row.label, seconds: 0, sessions: 0};
    entry.seconds += row.seconds; entry.sessions++; entry.label = row.label || entry.label;
    targets.set(key, entry);
  }
  // Days in a row (ending today, or yesterday when nothing yet today) with at least one focus period.
  const recentDays = new Set((await db.all('SELECT DISTINCT local_date FROM focus_sessions WHERE user_id=? AND local_date>=? ', [userId, addDays(date, -400)])).map(r => r.local_date));
  let streak = 0, cursor = recentDays.has(date) ? date : addDays(date, -1);
  while (recentDays.has(cursor) && streak < 400) { streak++; cursor = addDays(cursor, -1); }
  const recent = await db.all('SELECT id,started_at,seconds,kind,target_key,label,completed FROM focus_sessions WHERE user_id=? ORDER BY started_at DESC LIMIT 8', [userId]);
  return {accountId: userId, timezone: zone, date, weekStart: start, weekStartsOn: sunday ? 'sunday' : 'monday',
    today: {seconds: todaySeconds, sessions: todaySessions},
    week: {seconds: total, sessions: rows.length, days, targets: [...targets.values()].sort((a, b) => b.seconds - a.seconds).slice(0, 20)},
    streak,
    recent: recent.map(r => ({id: r.id, startedAt: r.started_at, seconds: r.seconds, kind: r.kind, key: r.target_key, label: r.label, completed: !!r.completed}))};
}

// What the timer can be pointed at, besides the Study Hub courses (added by Tools/Lab): open tasks around today, open to-dos.
async function choices(db, userId, date) {
  const tasks = await db.all(`SELECT id,title,end_date FROM tasks WHERE user_id=? AND status<>'done' AND end_date>=? AND start_date<=?
    ORDER BY end_date,start_date,title LIMIT 40`, [userId, date, addDays(date, 14)]);
  const list = await db.get('SELECT state FROM todo_lists WHERE user_id=?', [userId]).catch(() => null);
  let todos = [];
  try { todos = JSON.parse(list?.state || '[]'); } catch {}
  return {tasks: tasks.map(t => ({id: t.id, title: t.title, dueDate: t.end_date})),
    todos: (Array.isArray(todos) ? todos : []).filter(t => t && t.done === false && typeof t.title === 'string' && typeof t.id === 'string').slice(0, 40).map(t => ({id: t.id.slice(0, 80), title: t.title.slice(0, 160)}))};
}

async function save(db, userId, input, now = Date.now()) {
  const id = typeof input.id === 'string' ? input.id.toLowerCase() : '';
  if (!ID.test(id)) throw fail(400, '记录编号无效');
  const started = Date.parse(input.startedAt), seconds = input.seconds;
  if (!Number.isSafeInteger(seconds) || seconds < MIN_SECONDS || seconds > MAX_SECONDS) throw fail(400, '专注时长应在 1 分钟到 4 小时之间');
  if (!Number.isFinite(started) || started < now - MAX_AGE || started + seconds * 1000 > now + SKEW) throw fail(400, '开始时间无效');
  const target = input.target && typeof input.target === 'object' ? input.target : {};
  const kind = KINDS.includes(target.kind) ? target.kind : 'free';
  const key = kind === 'free' ? '' : clean(target.key, 80), label = clean(target.label, 80);
  if (kind !== 'free' && !key) throw fail(400, '请选择专注的课程、事项或待办');
  const existing = await db.get('SELECT user_id FROM focus_sessions WHERE id=?', [id]);
  if (existing) { if (existing.user_id !== userId) throw fail(409, '记录编号冲突，请重试'); return {saved: false, repeat: true}; }
  const {zone} = await account(db, userId), date = localParts(new Date(started), zone).date;
  if ((await db.get('SELECT COUNT(*) AS n FROM focus_sessions WHERE user_id=? AND local_date=?', [userId, date])).n >= DAY_LIMIT) throw fail(429, '今天的专注记录已经很多了');
  await db.run(`INSERT OR IGNORE INTO focus_sessions(id,user_id,started_at,seconds,local_date,kind,target_key,label,completed) VALUES(?,?,?,?,?,?,?,?,?)`,
    [id, userId, new Date(started).toISOString(), seconds, date, kind, key, label, input.completed === false ? 0 : 1]);
  return {saved: true, repeat: false};
}

function register(app, {db, requireLogin}) {
  const same = req => { if (req.body?.accountId !== req.session.user.id) throw fail(409, '登录账号已变化，请刷新页面'); return req.session.user.id; };
  app.get('/api/hub/focus', requireLogin, route(async (req, res) => {
    const data = await summary(db, req.session.user.id);
    res.json({...data, choices: await choices(db, req.session.user.id, data.date)});
  }));
  app.post('/api/hub/focus/sessions', requireLogin, rateLimit(120, 60 * 60_000), route(async (req, res) => {
    const userId = same(req), result = await save(db, userId, req.body);
    res.status(result.repeat ? 200 : 201).json({...result, ...await summary(db, userId)});
  }));
  app.post('/api/hub/focus/sessions/:id/remove', requireLogin, route(async (req, res) => {
    const userId = same(req);
    const result = await db.run('DELETE FROM focus_sessions WHERE id=? AND user_id=?', [String(req.params.id).toLowerCase().slice(0, 40), userId]);
    if (!result.changes) throw fail(404, '找不到这条记录');
    res.json({removed: true, ...await summary(db, userId)});
  }));
}

module.exports = {migrate, register, summary, brief, save, choices, weekOf, KINDS, MIN_SECONDS, MAX_SECONDS};
