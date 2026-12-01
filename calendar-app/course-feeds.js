'use strict';
// Course deadlines (v2.4.5.0): an account adds the private calendar address of a course site (Canvas, a course page,
// Google Calendar — any iCalendar/ICS link) and its deadlines become Calendar tasks. Each task runs from a few days
// before the deadline until the deadline day, so the existing daily reminders (in-app, push, e-mail) cover it.
//
// The address is fetched by the server every six hours and on request. It must be https on port 443 and may not point
// at this site or at a private network: every address a name resolves to is checked when the connection is made, and
// each redirect is checked again. The address is a private link, so pages only ever see its host and last characters.
//
// A later sync updates a task only while the account has not edited it (title and dates still as written); a task the
// account deleted is not created again. Done tasks are never touched. No foreign key to users or tasks, like the other
// tables added since v2.2.0.0; account deletion clears both tables (account-admin.js).
const crypto = require('node:crypto');
const dns = require('node:dns');
const https = require('node:https');
const net = require('node:net');
const {localParts, isValidTimeZone} = require('./reminder-utils');
const {rateLimit} = require('./rate-limit');

const MAX_FEEDS = 5, MAX_EVENTS = 200, PREVIEW_EVENTS = 60, MAX_BYTES = 2 * 1024 * 1024, TIMEOUT = 15_000, REDIRECTS = 3;
const AHEAD_DAYS = 180, SYNC_EVERY = 6 * 3600_000, RETRY_AFTER = 2 * 3600_000, TICK = 10 * 60_000;
const FILTERS = ['deadlines', 'all'];
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const fail = (status, message) => Object.assign(Error(message), {status});
const route = fn => (req, res, next) => Promise.resolve(fn(req, res)).catch(error => {
  if (!error.status) return next(error);
  res.status(error.status).json({message: error.message});
});

async function migrate(db) {
  await db.run(`CREATE TABLE IF NOT EXISTS course_feeds(id TEXT PRIMARY KEY,user_id INTEGER NOT NULL,name TEXT NOT NULL,url TEXT NOT NULL,
    filter TEXT NOT NULL DEFAULT 'deadlines',exclude TEXT NOT NULL DEFAULT '',lead_days INTEGER NOT NULL DEFAULT 3,category_id TEXT,reminder TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_sync_at TEXT,last_ok_at TEXT,last_error TEXT,last_count INTEGER,next_sync_at TEXT)`);
  await db.run('CREATE INDEX IF NOT EXISTS idx_course_feeds_user ON course_feeds(user_id)');
  await db.run(`CREATE TABLE IF NOT EXISTS course_feed_items(feed_id TEXT NOT NULL,uid TEXT NOT NULL,user_id INTEGER NOT NULL,task_id TEXT,
    source_hash TEXT NOT NULL,written TEXT NOT NULL,dismissed INTEGER NOT NULL DEFAULT 0,due_date TEXT,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(feed_id,uid))`);
  await db.run('CREATE INDEX IF NOT EXISTS idx_course_feed_items_user ON course_feed_items(user_id)');
}

// ---- iCalendar (RFC 5545) ------------------------------------------------------------------------------------------
const unescapeText = value => String(value).replace(/\\([\\;,nN])/g, (_, c) => c === 'n' || c === 'N' ? '\n' : c);
function unfold(text) {
  return String(text).replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
}
// One content line: NAME;PARAM=VALUE;PARAM="VALUE":value (a colon inside quotes belongs to the parameter).
function contentLine(line) {
  let quoted = false, at = -1;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') quoted = !quoted;
    else if (line[i] === ':' && !quoted) { at = i; break; }
  }
  if (at < 1) return null;
  const head = line.slice(0, at).split(';'), params = {};
  for (const part of head.slice(1)) {
    const eq = part.indexOf('=');
    if (eq > 0) params[part.slice(0, eq).toUpperCase()] = part.slice(eq + 1).replace(/^"|"$/g, '');
  }
  return {name: head[0].toUpperCase(), params, value: line.slice(at + 1)};
}
function parseCalendar(text) {
  const lines = unfold(text);
  if (!lines.some(line => /^BEGIN:VCALENDAR\s*$/i.test(line))) throw fail(422, '这不是日历文件（ICS）。请复制课程网站上的“日历订阅”链接。');
  const events = [];
  let name = '', event = null, depth = 0;
  for (const raw of lines) {
    const line = contentLine(raw.trim());
    if (!line) continue;
    if (line.name === 'BEGIN') {
      if (line.value.toUpperCase() === 'VEVENT' && !event) { event = {props: {}}; depth = 0; }
      else if (event) depth++;
      continue;
    }
    if (line.name === 'END') {
      if (event && depth) depth--;
      else if (event && line.value.toUpperCase() === 'VEVENT') { events.push(event); event = null; }
      continue;
    }
    if (!event) { if (line.name === 'X-WR-CALNAME' && !name) name = unescapeText(line.value).trim(); continue; }
    if (depth) continue;  // VALARM and other nested parts
    if (!event.props[line.name]) event.props[line.name] = line;
  }
  return {name: name.slice(0, 60), events: events.map(toEvent).filter(Boolean)};
}
function stamp(prop) {
  if (!prop) return null;
  const value = prop.value.trim();
  let m = /^(\d{4})(\d{2})(\d{2})$/.exec(value);
  if (m || prop.params.VALUE === 'DATE') {
    m = m || /^(\d{4})(\d{2})(\d{2})/.exec(value);
    if (!m) return null;
    const date = m[1] + '-' + m[2] + '-' + m[3];
    return validDate(date) ? {allDay: true, date} : null;
  }
  m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z?)$/.exec(value);
  if (!m) return null;
  const parts = m.slice(1, 7).map(n => Number(n || 0));
  if (m[7] === 'Z') return {allDay: false, utc: Date.UTC(parts[0], parts[1] - 1, parts[2], parts[3], parts[4], parts[5])};
  // A wall-clock time in its own zone (TZID), or floating (no zone: the account's own zone is used later).
  return {allDay: false, wall: parts, tz: prop.params.TZID && isValidTimeZone(prop.params.TZID) ? prop.params.TZID : null};
}
function toEvent(event) {
  const p = event.props;
  const start = stamp(p.DTSTART);
  if (!start) return null;
  if (p.STATUS && /^CANCELLED$/i.test(p.STATUS.value.trim())) return null;
  return {uid: p.UID ? p.UID.value.trim().slice(0, 300) : null, summary: p.SUMMARY ? unescapeText(p.SUMMARY.value).trim() : '',
    description: p.DESCRIPTION ? unescapeText(p.DESCRIPTION.value).trim() : '', url: p.URL ? p.URL.value.trim() : '',
    start, end: stamp(p.DTEND), recurring: !!p.RRULE};
}

// ---- Dates in the account's zone -------------------------------------------------------------------------------------
function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}
const addDays = (date, days) => new Date(Date.parse(date + 'T00:00:00Z') + days * 86400000).toISOString().slice(0, 10);
// Wall-clock parts in zone → the instant (two rounds settle daylight-saving edges).
function zoned(parts, zone) {
  const [y, mo, d, h, mi, s] = parts, want = Date.UTC(y, mo - 1, d, h, mi, s);
  let guess = want;
  for (let i = 0; i < 2; i++) {
    const local = localParts(new Date(guess), zone), [ly, lm, ld] = local.date.split('-').map(Number), [lh, lmi] = local.time.split(':').map(Number);
    guess += want - Date.UTC(ly, lm - 1, ld, lh, lmi, new Date(guess).getUTCSeconds());
  }
  return guess;
}
function instant(at, zone) {
  if (at.utc != null) return at.utc;
  return zoned(at.wall, at.tz || zone);
}
// The task's due day (in the account's zone) and the time shown in its note.
function due(event, zone) {
  if (event.start.allDay) {
    let date = event.start.date;
    if (event.end?.allDay && event.end.date > event.start.date) date = addDays(event.end.date, -1);
    return {date, time: null};
  }
  const start = localParts(new Date(instant(event.start, zone)), zone);
  const endAt = event.end && !event.end.allDay ? instant(event.end, zone) : null;
  const last = endAt && endAt > instant(event.start, zone) ? localParts(new Date(endAt), zone) : start;
  return {date: last.date, time: start.time};
}

// ---- Which events become tasks ---------------------------------------------------------------------------------------
const DEADLINE = /assignment|quiz|exam|midterm|final|homework|\bhw\s?\d|\bmp\s?\d|\blab\s?\d|project|due|deadline|submission|作业|测验|考试|截止|期中|期末|实验|报告|提交/i;
function looksLikeDeadline(event) {
  return DEADLINE.test(event.uid || '') || DEADLINE.test(event.summary) || /\/(assignments|quizzes|discussion_topics|assessments)\b/i.test(event.url);
}
function excludeWords(text) {
  return String(text || '').split(/[,，;；\s]+/).map(word => word.trim().toLocaleLowerCase()).filter(Boolean).slice(0, 10);
}
const clip = (text, max) => text.length > max ? text.slice(0, max - 1) + '…' : text;
// Every event to import, with the task it becomes; uid falls back to a digest of the event when the feed has none.
function plan(events, feed, zone, today) {
  const words = excludeWords(feed.exclude), last = addDays(today, AHEAD_DAYS), out = [], seen = new Set();
  let matched = 0, skipped = 0;
  for (const event of events) {
    if (feed.filter !== 'all' && !looksLikeDeadline(event)) { skipped++; continue; }
    const summary = event.summary.toLocaleLowerCase();
    if (words.some(word => summary.includes(word))) { skipped++; continue; }
    let when;
    try { when = due(event, zone); } catch { skipped++; continue; }
    if (when.date < addDays(today, -1) || when.date > last) continue;
    matched++;
    const uid = event.uid || 'h:' + crypto.createHash('sha256').update(event.summary + '|' + JSON.stringify(event.start)).digest('hex').slice(0, 32);
    if (seen.has(uid) || out.length >= MAX_EVENTS) continue;
    seen.add(uid);
    const title = clip(event.summary || '（无标题）', 160);
    const lead = Math.max(0, Math.min(14, feed.lead_days ?? feed.leadDays ?? 3));
    const start = addDays(when.date, -lead) < today ? (when.date < today ? when.date : today) : addDays(when.date, -lead);
    const lines = [(when.time ? '截止时间：' + when.date + ' ' + when.time : '截止日期：' + when.date) + '（' + zone + '）', '来源：' + feed.name];
    if (/^https:\/\//i.test(event.url)) lines.push('链接：' + clip(event.url, 500));
    if (event.recurring) lines.push('（重复事件，只导入了第一次）');
    if (event.description) lines.push('', clip(event.description.replace(/\n{3,}/g, '\n\n'), 1200));
    const note = clip(lines.join('\n'), 4000);
    const hash = crypto.createHash('sha256').update([title, when.date, when.time || '', note, lead].join('\u0001')).digest('hex');
    out.push({uid, title, dueDate: when.date, dueTime: when.time, startDate: start, endDate: when.date, note, hash, deadline: looksLikeDeadline(event)});
  }
  out.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title));
  return {items: out, matched, skipped};
}

// ---- Fetching an address safely -------------------------------------------------------------------------------------
const blocked = new net.BlockList();
for (const [address, prefix] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]])
  blocked.addSubnet(address, prefix, 'ipv4');
for (const [address, prefix] of [['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8], ['64:ff9b::', 96], ['2001:db8::', 32]])
  blocked.addSubnet(address, prefix, 'ipv6');
function privateAddress(address) {
  const type = net.isIP(address);
  if (!type) return true;
  if (type === 6) {
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
    if (mapped) return blocked.check(mapped[1], 'ipv4');
    return blocked.check(address, 'ipv6');
  }
  return blocked.check(address, 'ipv4');
}
const OWN = /(^|\.)(garyhub\.uk|localhost|local|internal|lan|home\.arpa)$/i;
// The address as the account typed it → a checked https URL (webcal:// is the same link for calendar apps).
function checkedUrl(input) {
  const text = String(input || '').trim().replace(/^webcals?:\/\//i, 'https://');
  if (!text || text.length > 1000) throw fail(400, '请粘贴课程网站的日历订阅链接（最多 1000 个字符）');
  let url;
  try { url = new URL(text); } catch { throw fail(400, '链接格式不对，请复制完整的 https:// 或 webcal:// 地址'); }
  if (url.protocol !== 'https:') throw fail(400, '只支持 https:// 或 webcal:// 开头的地址');
  if (url.username || url.password) throw fail(400, '链接里不能带用户名或密码');
  if (url.port && url.port !== '443') throw fail(400, '只支持标准 https 端口');
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!host || OWN.test(host) || (net.isIP(host) && privateAddress(host)) || !host.includes('.')) throw fail(400, '这个地址不能作为日历来源');
  url.hash = '';
  return url;
}
// Every address the name resolves to must be public; the connection uses only those addresses.
function lookup(hostname, options, callback) {
  dns.lookup(hostname, {...options, all: true}, (error, list) => {
    if (error) return callback(error);
    if (!list.length || list.some(entry => privateAddress(entry.address))) return callback(Object.assign(Error('blocked address'), {code: 'EBLOCKED'}));
    if (options && options.all) return callback(null, list);
    callback(null, list[0].address, list[0].family);
  });
}
function getOnce(url) {
  return new Promise((resolve, reject) => {
    const host = url.hostname.replace(/^\[|\]$/g, '');
    const request = https.get(url, {lookup, timeout: TIMEOUT, headers: {'User-Agent': 'GaryHub-Calendar/2.4.5.0 (course deadlines)', Accept: 'text/calendar, text/plain;q=0.8, */*;q=0.1'},
      ...(net.isIP(host) ? {} : {servername: host})}, response => {
      if ([301, 302, 303, 307, 308].includes(response.statusCode)) { response.resume(); return resolve({redirect: response.headers.location}); }
      if (response.statusCode !== 200) { response.resume(); return reject(fail(502, '课程网站返回了 ' + response.statusCode + '，请确认链接仍然有效')); }
      const chunks = []; let size = 0;
      response.on('data', chunk => { size += chunk.length; if (size > MAX_BYTES) { request.destroy(); reject(fail(413, '日历文件超过 2 MB')); } else chunks.push(chunk); });
      response.on('end', () => resolve({text: Buffer.concat(chunks).toString('utf8')}));
      response.on('error', reject);
    });
    // An idle socket times out after 15 s, and the whole download may not take longer than 30 s.
    const overall = setTimeout(() => request.destroy(fail(504, '课程网站响应太慢，请稍后再试')), TIMEOUT * 2);
    request.on('close', () => clearTimeout(overall));
    request.on('timeout', () => request.destroy(fail(504, '课程网站响应太慢，请稍后再试')));
    request.on('error', error => reject(error.status ? error : fail(502, error.code === 'EBLOCKED' ? '这个地址不能作为日历来源' : '无法读取这个链接，请稍后再试')));
  });
}
async function fetchCalendar(input) {
  let url = checkedUrl(input);
  for (let hop = 0; hop <= REDIRECTS; hop++) {
    const result = await getOnce(url);
    if (result.text != null) return result.text;
    if (!result.redirect || hop === REDIRECTS) throw fail(502, '链接跳转次数过多');
    url = checkedUrl(new URL(result.redirect, url).href);
  }
  throw fail(502, '无法读取这个链接');
}

// ---- Feeds and their settings -------------------------------------------------------------------------------------
function masked(url) {
  try { const u = new URL(url); const tail = (u.pathname + u.search).replace(/\/+$/, ''); return u.hostname + '/…' + tail.slice(-6); } catch { return '…'; }
}
function cleanSettings(input, {forCreate}) {
  const out = {};
  const name = typeof input.name === 'string' ? input.name.replace(/[\u0000-\u001f\u007f]/g, '').trim() : '';
  if (forCreate || input.name !== undefined) { if (!name || name.length > 40) throw fail(400, '请给这个来源起一个 1–40 字的名字'); out.name = name; }
  if (forCreate || input.filter !== undefined) { if (!FILTERS.includes(input.filter ?? 'deadlines')) throw fail(400, '导入范围无效'); out.filter = input.filter ?? 'deadlines'; }
  if (forCreate || input.exclude !== undefined) { const text = typeof input.exclude === 'string' ? input.exclude.trim() : ''; if (text.length > 200) throw fail(400, '排除词最多 200 个字符'); out.exclude = text; }
  if (forCreate || input.leadDays !== undefined) { const lead = input.leadDays ?? 3; if (!Number.isSafeInteger(lead) || lead < 0 || lead > 14) throw fail(400, '提前天数为 0–14'); out.lead_days = lead; }
  if (forCreate || input.categoryId !== undefined) { const id = input.categoryId || null; if (id !== null && (typeof id !== 'string' || id.length > 80)) throw fail(400, '分类无效'); out.category_id = id; }
  if (forCreate || input.reminder !== undefined) {
    const r = input.reminder;
    if (!r || r.enabled === false) out.reminder = null;
    else {
      const frequency = Number(r.frequency), time1 = r.time1, time2 = frequency === 2 ? r.time2 : null;
      if (![1, 2].includes(frequency) || !TIME.test(time1 || '') || (frequency === 2 && (!TIME.test(time2 || '') || time1 === time2))) throw fail(400, '请选择每天一次或两次，以及不同的有效提醒时间');
      out.reminder = JSON.stringify({frequency, time1, time2});
    }
  }
  return out;
}
const reminderOf = row => { try { return row.reminder ? JSON.parse(row.reminder) : null; } catch { return null; } };
async function publicFeed(db, row, today) {
  const counts = await db.get(`SELECT COUNT(*) AS n,SUM(CASE WHEN dismissed=1 THEN 1 ELSE 0 END) AS gone FROM course_feed_items WHERE feed_id=?`, [row.id]);
  const upcoming = await db.all(`SELECT t.id,t.title,t.end_date,t.status FROM course_feed_items i JOIN tasks t ON t.id=i.task_id AND t.user_id=i.user_id
    WHERE i.feed_id=? AND t.end_date>=? ORDER BY t.end_date,t.title LIMIT 5`, [row.id, today]);
  return {id: row.id, name: row.name, source: masked(row.url), filter: row.filter, exclude: row.exclude, leadDays: row.lead_days, categoryId: row.category_id,
    reminder: reminderOf(row), lastSyncAt: row.last_sync_at, lastOkAt: row.last_ok_at, lastError: row.last_error, lastCount: row.last_count,
    imported: counts.n - (counts.gone || 0), dismissed: counts.gone || 0, upcoming: upcoming.map(t => ({id: t.id, title: t.title, dueDate: t.end_date, done: t.status === 'done'}))};
}
async function accountZone(db, userId) {
  const row = await db.get('SELECT timezone FROM users WHERE id=?', [userId]);
  return row && isValidTimeZone(row.timezone) ? row.timezone : 'Etc/UTC';
}

// ---- Sync -----------------------------------------------------------------------------------------------------------
const running = new Set();
async function insertTask(db, userId, item, feed) {
  const id = crypto.randomUUID(), reminder = reminderOf(feed);
  let category = feed.category_id || null;
  if (category && !await db.get('SELECT id FROM categories WHERE id=? AND user_id=?', [category, userId])) category = null;
  await db.run(`INSERT INTO tasks(id,user_id,title,start_date,end_date,category_id,status,completed_at,reminder_enabled,note) VALUES(?,?,?,?,?,?,'todo',NULL,?,?)`,
    [id, userId, item.title, item.startDate, item.endDate, category, reminder ? 1 : 0, item.note]);
  if (reminder) await db.run('INSERT INTO reminder_settings(task_id,frequency,time_1,time_2) VALUES(?,?,?,?)', [id, reminder.frequency, reminder.time1, reminder.time2]);
  return id;
}
async function syncFeed(db, feed, {fetcher = fetchCalendar, now = new Date()} = {}) {
  if (running.has(feed.id)) throw fail(409, '正在同步，请稍候');
  running.add(feed.id);
  const at = now.toISOString();
  try {
    let text;
    try { text = await fetcher(feed.url); }
    catch (error) {
      const message = error.status ? error.message : '无法读取这个链接，请稍后再试';
      await db.run('UPDATE course_feeds SET last_sync_at=?,last_error=?,next_sync_at=? WHERE id=?', [at, message, new Date(now.getTime() + RETRY_AFTER).toISOString(), feed.id]);
      throw fail(error.status || 502, message);
    }
    let calendar;
    try { calendar = parseCalendar(text); }
    catch (error) {
      await db.run('UPDATE course_feeds SET last_sync_at=?,last_error=?,next_sync_at=? WHERE id=?', [at, error.message, new Date(now.getTime() + SYNC_EVERY).toISOString(), feed.id]);
      throw error;
    }
    const zone = await accountZone(db, feed.user_id), today = localParts(now, zone).date;
    const {items} = plan(calendar.events, feed, zone, today);
    const known = new Map((await db.all('SELECT * FROM course_feed_items WHERE feed_id=?', [feed.id])).map(row => [row.uid, row]));
    const result = {created: 0, updated: 0, unchanged: 0, edited: 0, deleted: 0};
    for (const item of items) {
      const old = known.get(item.uid), written = JSON.stringify({title: item.title, start: item.startDate, end: item.endDate, note: item.note});
      if (!old) {
        const taskId = await insertTask(db, feed.user_id, item, feed);
        await db.run(`INSERT OR IGNORE INTO course_feed_items(feed_id,uid,user_id,task_id,source_hash,written,due_date) VALUES(?,?,?,?,?,?,?)`,
          [feed.id, item.uid, feed.user_id, taskId, item.hash, written, item.dueDate]);
        result.created++;
        continue;
      }
      if (old.dismissed) { result.deleted++; continue; }
      const task = old.task_id && await db.get('SELECT id,title,start_date,end_date,note,status FROM tasks WHERE id=? AND user_id=?', [old.task_id, feed.user_id]);
      if (!task) {
        await db.run('UPDATE course_feed_items SET dismissed=1,task_id=NULL,updated_at=CURRENT_TIMESTAMP WHERE feed_id=? AND uid=?', [feed.id, item.uid]);
        result.deleted++;
        continue;
      }
      if (old.source_hash === item.hash) { result.unchanged++; continue; }
      let before = {};
      try { before = JSON.parse(old.written); } catch {}
      const untouched = task.status !== 'done' && task.title === before.title && task.start_date === before.start && task.end_date === before.end && task.note === before.note;
      if (untouched) {
        await db.run('UPDATE tasks SET title=?,start_date=?,end_date=?,note=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND user_id=?',
          [item.title, item.startDate, item.endDate, item.note, task.id, feed.user_id]);
        await db.run('UPDATE course_feed_items SET source_hash=?,written=?,due_date=?,updated_at=CURRENT_TIMESTAMP WHERE feed_id=? AND uid=?', [item.hash, written, item.dueDate, feed.id, item.uid]);
        result.updated++;
      } else {
        await db.run('UPDATE course_feed_items SET source_hash=?,due_date=?,updated_at=CURRENT_TIMESTAMP WHERE feed_id=? AND uid=?', [item.hash, item.dueDate, feed.id, item.uid]);
        result.edited++;
      }
    }
    await db.run('UPDATE course_feeds SET last_sync_at=?,last_ok_at=?,last_error=NULL,last_count=?,next_sync_at=? WHERE id=?',
      [at, at, items.length, new Date(now.getTime() + SYNC_EVERY).toISOString(), feed.id]);
    return result;
  } finally { running.delete(feed.id); }
}

// ---- HTTP -----------------------------------------------------------------------------------------------------------
function register(app, {db, requireLogin, fetcher = fetchCalendar}) {
  const same = req => { if (req.body?.accountId !== req.session.user.id) throw fail(409, '登录账号已变化，请刷新页面'); return req.session.user.id; };
  const owned = async (req, userId) => {
    const row = await db.get('SELECT * FROM course_feeds WHERE id=? AND user_id=?', [String(req.params.id || '').slice(0, 40), userId]);
    if (!row) throw fail(404, '找不到这个来源');
    return row;
  };
  const today = async userId => localParts(new Date(), await accountZone(db, userId)).date;
  app.get('/api/course-feeds', requireLogin, route(async (req, res) => {
    const userId = req.session.user.id, rows = await db.all('SELECT * FROM course_feeds WHERE user_id=? ORDER BY created_at,id', [userId]), date = await today(userId);
    const feeds = [];
    for (const row of rows) feeds.push(await publicFeed(db, row, date));
    res.json({accountId: userId, timezone: await accountZone(db, userId), feeds, limits: {feeds: MAX_FEEDS, leadDays: 14, aheadDays: AHEAD_DAYS}});
  }));
  app.post('/api/course-feeds/preview', requireLogin, rateLimit(20, 10 * 60_000), route(async (req, res) => {
    const userId = same(req), url = checkedUrl(req.body.url).href;
    const settings = cleanSettings({name: 'x', filter: req.body.filter, exclude: req.body.exclude, leadDays: req.body.leadDays}, {forCreate: true});
    const calendar = parseCalendar(await fetcher(url)), zone = await accountZone(db, userId);
    const result = plan(calendar.events, {...settings, name: calendar.name || '课程日历'}, zone, localParts(new Date(), zone).date);
    res.json({accountId: userId, name: calendar.name, timezone: zone, total: calendar.events.length, matched: result.matched, skipped: result.skipped,
      events: result.items.slice(0, PREVIEW_EVENTS).map(item => ({title: item.title, dueDate: item.dueDate, dueTime: item.dueTime, startDate: item.startDate})), more: Math.max(0, result.items.length - PREVIEW_EVENTS)});
  }));
  app.post('/api/course-feeds', requireLogin, rateLimit(20, 60 * 60_000), route(async (req, res) => {
    const userId = same(req), url = checkedUrl(req.body.url).href, settings = cleanSettings(req.body, {forCreate: true});
    if ((await db.get('SELECT COUNT(*) AS n FROM course_feeds WHERE user_id=?', [userId])).n >= MAX_FEEDS) throw fail(409, '每个账号最多 ' + MAX_FEEDS + ' 个日历来源');
    if (settings.category_id && !await db.get('SELECT id FROM categories WHERE id=? AND user_id=?', [settings.category_id, userId])) throw fail(400, '所选分类不存在');
    if ((await db.all('SELECT url FROM course_feeds WHERE user_id=?', [userId])).some(row => row.url === url)) throw fail(409, '这个链接已经添加过了');
    const id = crypto.randomUUID();
    await db.run(`INSERT INTO course_feeds(id,user_id,name,url,filter,exclude,lead_days,category_id,reminder) VALUES(?,?,?,?,?,?,?,?,?)`,
      [id, userId, settings.name, url, settings.filter, settings.exclude, settings.lead_days, settings.category_id, settings.reminder]);
    let result = null, error = null;
    try { result = await syncFeed(db, await db.get('SELECT * FROM course_feeds WHERE id=?', [id]), {fetcher}); } catch (e) { error = e.status ? e.message : '同步失败，稍后会自动重试'; }
    res.status(201).json({accountId: userId, feed: await publicFeed(db, await db.get('SELECT * FROM course_feeds WHERE id=?', [id]), await today(userId)), result, error});
  }));
  app.put('/api/course-feeds/:id', requireLogin, route(async (req, res) => {
    const userId = same(req), row = await owned(req, userId), settings = cleanSettings(req.body, {forCreate: false});
    if (settings.category_id && !await db.get('SELECT id FROM categories WHERE id=? AND user_id=?', [settings.category_id, userId])) throw fail(400, '所选分类不存在');
    const keys = Object.keys(settings);
    if (keys.length) await db.run(`UPDATE course_feeds SET ${keys.map(k => k + '=?').join(',')},updated_at=CURRENT_TIMESTAMP WHERE id=? AND user_id=?`, [...keys.map(k => settings[k]), row.id, userId]);
    // New filters or lead days apply at once to the tasks the account has not edited.
    let result = null, error = null;
    if (['filter', 'exclude', 'lead_days', 'name'].some(k => k in settings && settings[k] !== row[k])) {
      try { result = await syncFeed(db, await db.get('SELECT * FROM course_feeds WHERE id=?', [row.id]), {fetcher}); } catch (e) { error = e.status ? e.message : '同步失败，稍后会自动重试'; }
    }
    res.json({accountId: userId, feed: await publicFeed(db, await db.get('SELECT * FROM course_feeds WHERE id=?', [row.id]), await today(userId)), result, error});
  }));
  app.post('/api/course-feeds/:id/sync', requireLogin, rateLimit(12, 10 * 60_000), route(async (req, res) => {
    const userId = same(req), row = await owned(req, userId);
    const result = await syncFeed(db, row, {fetcher});
    res.json({accountId: userId, feed: await publicFeed(db, await db.get('SELECT * FROM course_feeds WHERE id=?', [row.id]), await today(userId)), result});
  }));
  app.post('/api/course-feeds/:id/remove', requireLogin, route(async (req, res) => {
    const userId = same(req), row = await owned(req, userId);
    let removed = 0;
    if (req.body.removeTasks === true) {
      const tasks = await db.all(`SELECT t.id FROM course_feed_items i JOIN tasks t ON t.id=i.task_id AND t.user_id=i.user_id WHERE i.feed_id=? AND t.status<>'done'`, [row.id]);
      for (const task of tasks) removed += (await db.run('DELETE FROM tasks WHERE id=? AND user_id=?', [task.id, userId])).changes || 0;
    }
    await db.run('DELETE FROM course_feed_items WHERE feed_id=?', [row.id]);
    await db.run('DELETE FROM course_feeds WHERE id=? AND user_id=?', [row.id, userId]);
    res.json({accountId: userId, removedTasks: removed});
  }));
}

// Every ten minutes: feeds whose time has come, one at a time, for enabled accounts only.
function start(db, {fetcher = fetchCalendar} = {}) {
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      const now = new Date().toISOString();
      const rows = await db.all(`SELECT f.* FROM course_feeds f JOIN users u ON u.id=f.user_id WHERE u.enabled=1 AND COALESCE(u.deletion_pending,0)=0
        AND (f.next_sync_at IS NULL OR f.next_sync_at<=?) ORDER BY f.next_sync_at LIMIT 20`, [now]);
      for (const row of rows) { try { await syncFeed(db, row, {fetcher}); } catch {} }
      // Rows of feeds that no longer exist (a rollback, or a removal cut short).
      await db.run('DELETE FROM course_feed_items WHERE feed_id NOT IN (SELECT id FROM course_feeds)');
    } catch (error) { console.error('Course feed sync failed:', error.code || error.name || 'error'); }
    finally { busy = false; }
  };
  const first = setTimeout(tick, 60_000), timer = setInterval(tick, TICK);
  first.unref?.(); timer.unref?.();
  return [first, timer];
}

module.exports = {migrate, register, start, parseCalendar, plan, due, looksLikeDeadline, checkedUrl, privateAddress, syncFeed, fetchCalendar, masked, lookup,
  MAX_FEEDS, AHEAD_DAYS};
