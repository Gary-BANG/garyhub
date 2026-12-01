'use strict';
// v2.4.5.0: course deadlines from calendar links — parsing, the due day in the account's zone, which events count,
// refused addresses, and syncing into tasks (created with reminders, updated only while untouched, deleted ones stay
// deleted, done ones never change), plus the HTTP gates.
const test = require('node:test'), assert = require('node:assert/strict'), express = require('express');
const {createSqliteAdapter} = require('./helpers/sqlite-adapter');
const feeds = require('../course-feeds');

const ICS = ({due = '20261205T055900Z', title = 'HW 7 [CS 374 AL1]', extra = ''} = {}) => [
  'BEGIN:VCALENDAR', 'VERSION:2.0', 'X-WR-CALNAME:Canvas Calendar', 'BEGIN:VTIMEZONE', 'TZID:America/Chicago', 'END:VTIMEZONE',
  'BEGIN:VEVENT', 'UID:event-assignment-1001', 'DTSTART:' + due, 'DTEND:' + due, 'SUMMARY:' + title,
  'DESCRIPTION:Submit on Gradescope\\, please.\\nNo late days.', 'URL;VALUE=URI:https://canvas.example.edu/courses/9/assignments/1001',
  'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:ignored', 'END:VALARM', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:event-calendar-event-55', 'DTSTART;TZID=America/Chicago:20261203T093000', 'DTEND;TZID=America/Chicago:20261203T105000', 'SUMMARY:Lecture 25', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:event-assignment-1002', 'DTSTART;VALUE=DATE:20261210', 'DTEND;VALUE=DATE:20261211', 'SUMMARY:Final project report', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:event-assignment-1003', 'DTSTART:20261208T180000Z', 'SUMMARY:Quiz 9 (cancelled)', 'STATUS:CANCELLED', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:event-assignment-old', 'DTSTART:20250101T120000Z', 'SUMMARY:Old homework', 'END:VEVENT',
  extra, 'END:VCALENDAR'].filter(Boolean).join('\r\n');

async function fixture() {
  const db = createSqliteAdapter();
  await db.exec(`CREATE TABLE users(id INTEGER PRIMARY KEY,username TEXT,enabled INTEGER DEFAULT 1,deletion_pending INTEGER DEFAULT 0,timezone TEXT DEFAULT 'America/Chicago');
    INSERT INTO users(id,username) VALUES(1,'alice'),(2,'bob');
    CREATE TABLE categories(id TEXT PRIMARY KEY,user_id INTEGER,name TEXT,color TEXT);
    INSERT INTO categories VALUES('c1',1,'Courses','#336699'),('c2',2,'Bob','#000000');
    CREATE TABLE tasks(id TEXT PRIMARY KEY,user_id INTEGER,title TEXT,start_date TEXT,end_date TEXT,category_id TEXT,status TEXT DEFAULT 'todo',
      completed_at TEXT,reminder_enabled INTEGER DEFAULT 0,note TEXT DEFAULT '',created_at TEXT DEFAULT CURRENT_TIMESTAMP,updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE reminder_settings(task_id TEXT PRIMARY KEY,frequency INTEGER,time_1 TEXT,time_2 TEXT);`);
  await feeds.migrate(db);
  return db;
}

test('parses events, unfolds lines, skips alarms and cancelled events', () => {
  const text = ICS().replace('SUMMARY:HW 7 [CS 374 AL1]', 'SUMMARY:HW 7 [CS 374\r\n  AL1]');
  const cal = feeds.parseCalendar(text);
  assert.equal(cal.name, 'Canvas Calendar');
  assert.deepEqual(cal.events.map(e => e.uid), ['event-assignment-1001', 'event-calendar-event-55', 'event-assignment-1002', 'event-assignment-old']);
  assert.equal(cal.events[0].summary, 'HW 7 [CS 374 AL1]');
  assert.equal(cal.events[0].description, 'Submit on Gradescope, please.\nNo late days.');
  assert.throws(() => feeds.parseCalendar('<html>login</html>'), /ICS/);
});

test('the due day is the account’s own local day; all-day ends are exclusive', () => {
  const cal = feeds.parseCalendar(ICS());
  // 05:59 UTC on 5 December is 23:59 on 4 December in Chicago, but already the 5th in Shanghai.
  assert.deepEqual(feeds.due(cal.events[0], 'America/Chicago'), {date: '2026-12-04', time: '23:59'});
  assert.deepEqual(feeds.due(cal.events[0], 'Asia/Shanghai'), {date: '2026-12-05', time: '13:59'});
  assert.deepEqual(feeds.due(cal.events[1], 'America/Chicago'), {date: '2026-12-03', time: '09:30'});
  assert.deepEqual(feeds.due(cal.events[2], 'Asia/Tokyo'), {date: '2026-12-10', time: null});
});

test('only deadline-like events by default, within the window, with lead days and exclusions', () => {
  const cal = feeds.parseCalendar(ICS());
  let result = feeds.plan(cal.events, {name: 'Canvas', filter: 'deadlines', exclude: '', lead_days: 3}, 'America/Chicago', '2026-12-01');
  assert.deepEqual(result.items.map(i => [i.title, i.startDate, i.endDate]), [['HW 7 [CS 374 AL1]', '2026-12-01', '2026-12-04'], ['Final project report', '2026-12-07', '2026-12-10']]);
  assert.match(result.items[0].note, /截止时间：2026-12-04 23:59（America\/Chicago）/);
  assert.match(result.items[0].note, /链接：https:\/\/canvas\.example\.edu\/courses\/9\/assignments\/1001/);
  result = feeds.plan(cal.events, {name: 'Canvas', filter: 'all', exclude: 'report', lead_days: 0}, 'America/Chicago', '2026-12-01');
  assert.deepEqual(result.items.map(i => i.title), ['Lecture 25', 'HW 7 [CS 374 AL1]']);
  result = feeds.plan(cal.events, {name: 'Canvas', filter: 'all', exclude: 'LECTURE，report', lead_days: 0}, 'America/Chicago', '2026-12-01');
  assert.deepEqual(result.items.map(i => i.title), ['HW 7 [CS 374 AL1]'], 'case-insensitive, full-width commas too');
  assert.equal(result.items[0].startDate, result.items[0].endDate);
});

test('addresses that are never fetched', () => {
  for (const url of ['http://canvas.example.edu/a.ics', 'https://127.0.0.1/a.ics', 'https://10.0.0.8/a.ics', 'https://172.20.1.1/a', 'https://192.168.0.2/a', 'https://169.254.169.254/latest',
    'https://[::1]/a', 'https://[fe80::1]/a', 'https://localhost/a', 'https://calendar.garyhub.uk/feed/x.ics', 'https://box.local/a', 'https://user:pw@canvas.example.edu/a',
    'https://canvas.example.edu:444/a', 'ftp://canvas.example.edu/a', 'not a url', '', 'https://' + 'a'.repeat(1000) + '.edu/'])
    assert.throws(() => feeds.checkedUrl(url), {status: 400}, url);
  assert.equal(feeds.checkedUrl('webcal://canvas.example.edu/feeds/calendars/user_1.ics#x').href, 'https://canvas.example.edu/feeds/calendars/user_1.ics');
  for (const address of ['10.1.1.1', '::ffff:127.0.0.1', '100.64.3.4', '0.0.0.0', 'fd00::1', '224.0.0.1']) assert.equal(feeds.privateAddress(address), true, address);
  for (const address of ['8.8.8.8', '2606:4700::1111', '130.126.1.1']) assert.equal(feeds.privateAddress(address), false, address);
  assert.equal(feeds.masked('https://canvas.example.edu/feeds/calendars/user_abcdef123456.ics'), 'canvas.example.edu/…56.ics');
});

test('the lookup refuses a name that resolves to a private address', async () => {
  const error = await new Promise(resolve => feeds.lookup('localhost', {}, e => resolve(e)));
  assert.equal(error.code, 'EBLOCKED');
});

test('sync creates tasks with reminders, follows changes only while untouched, and remembers deletions', async () => {
  const db = await fixture();
  let text = ICS();
  const fetcher = async () => text, now = new Date('2026-12-01T15:00:00Z');
  await db.run(`INSERT INTO course_feeds(id,user_id,name,url,filter,exclude,lead_days,category_id,reminder) VALUES('f1',1,'Canvas','https://canvas.example.edu/f.ics','deadlines','',3,'c1',?)`,
    [JSON.stringify({frequency: 2, time1: '09:00', time2: '20:00'})]);
  const feed = () => db.get(`SELECT * FROM course_feeds WHERE id='f1'`);
  let result = await feeds.syncFeed(db, await feed(), {fetcher, now});
  assert.deepEqual(result, {created: 2, updated: 0, unchanged: 0, edited: 0, deleted: 0});
  const tasks = await db.all('SELECT t.*,r.frequency,r.time_1,r.time_2 FROM tasks t LEFT JOIN reminder_settings r ON r.task_id=t.id ORDER BY end_date');
  assert.deepEqual(tasks.map(t => [t.title, t.start_date, t.end_date, t.category_id, t.reminder_enabled, t.frequency, t.time_1, t.time_2]),
    [['HW 7 [CS 374 AL1]', '2026-12-01', '2026-12-04', 'c1', 1, 2, '09:00', '20:00'], ['Final project report', '2026-12-07', '2026-12-10', 'c1', 1, 2, '09:00', '20:00']]);
  // Running again changes nothing.
  assert.deepEqual(await feeds.syncFeed(db, await feed(), {fetcher, now}), {created: 0, updated: 0, unchanged: 2, edited: 0, deleted: 0});
  // The account edits one task and deletes the other; the source then moves both deadlines.
  const [hw, report] = tasks;
  await db.run(`UPDATE tasks SET title='HW 7 (start early!)' WHERE id=?`, [hw.id]);
  await db.run('DELETE FROM tasks WHERE id=?', [report.id]);
  text = ICS({due: '20261206T055900Z'}).replace('20261210', '20261212').replace('20261211', '20261213');
  result = await feeds.syncFeed(db, await feed(), {fetcher, now});
  assert.deepEqual(result, {created: 0, updated: 0, unchanged: 0, edited: 1, deleted: 1});
  assert.equal((await db.get('SELECT title,end_date FROM tasks WHERE id=?', [hw.id])).end_date, '2026-12-04', 'an edited task keeps its dates');
  assert.equal((await db.get('SELECT COUNT(*) AS n FROM tasks')).n, 1, 'a deleted task is not created again');
  // An untouched task follows the source; a done task never changes.
  await db.run(`UPDATE tasks SET title='HW 7 [CS 374 AL1]' WHERE id=?`, [hw.id]);
  await db.run(`UPDATE course_feed_items SET written=? WHERE task_id=?`, [JSON.stringify({title: 'HW 7 [CS 374 AL1]', start: '2026-12-01', end: '2026-12-04', note: hw.note}), hw.id]);
  await db.run(`UPDATE course_feed_items SET source_hash='old' WHERE task_id=?`, [hw.id]);
  result = await feeds.syncFeed(db, await feed(), {fetcher, now});
  assert.equal(result.updated, 1);
  assert.equal((await db.get('SELECT end_date FROM tasks WHERE id=?', [hw.id])).end_date, '2026-12-05');
  await db.run(`UPDATE tasks SET status='done' WHERE id=?`, [hw.id]);
  await db.run(`UPDATE course_feed_items SET source_hash='old' WHERE task_id=?`, [hw.id]);
  text = ICS({due: '20261209T055900Z'});
  result = await feeds.syncFeed(db, await feed(), {fetcher, now});
  assert.equal(result.edited, 1);
  assert.equal((await db.get('SELECT end_date FROM tasks WHERE id=?', [hw.id])).end_date, '2026-12-05');
  // A broken source is recorded on the feed and retried later.
  text = 'nonsense';
  await assert.rejects(feeds.syncFeed(db, await feed(), {fetcher, now}), {status: 422});
  assert.match((await feed()).last_error, /ICS/);
});

async function serve(db, fetcher) {
  const app = express(); app.use(express.json());
  app.use((req, res, next) => { const id = Number(req.get('x-user')); req.session = {user: id ? {id} : null}; next(); });
  const requireLogin = (req, res, next) => req.session.user ? next() : res.status(401).json({message: '未登录'});
  feeds.register(app, {db, requireLogin, fetcher});
  app.use((e, req, res, next) => res.status(e.status || 500).json({message: e.message}));
  const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  const base = 'http://127.0.0.1:' + server.address().port;
  const call = async (path, user = 1, method = 'GET', data) => {
    const r = await fetch(base + path, {method, headers: {'x-user': String(user), 'content-type': 'application/json'}, body: data ? JSON.stringify(data) : undefined});
    return {status: r.status, data: await r.json()};
  };
  return {call, close: () => new Promise(resolve => server.close(resolve))};
}

test('HTTP: preview, add, settings, sync, account isolation and removal', async () => {
  const db = await fixture(), seen = [];
  // Deadlines 10 and 20 days from now (the window is the next 180 days).
  const day = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10), compact = n => day(n).replace(/-/g, '');
  const http = await serve(db, async url => { seen.push(url); return ICS({due: compact(10) + 'T180000Z'}).replace('20261210', compact(20)).replace('20261211', compact(21)); });
  try {
    assert.equal((await http.call('/api/course-feeds', 0)).status, 401);
    let r = await http.call('/api/course-feeds/preview', 1, 'POST', {accountId: 2, url: 'https://canvas.example.edu/f.ics'});
    assert.equal(r.status, 409);
    r = await http.call('/api/course-feeds/preview', 1, 'POST', {accountId: 1, url: 'https://10.0.0.1/f.ics'});
    assert.equal(r.status, 400);
    assert.equal(seen.length, 0, 'a refused address is never fetched');
    r = await http.call('/api/course-feeds/preview', 1, 'POST', {accountId: 1, url: 'webcal://canvas.example.edu/f.ics'});
    assert.equal(r.status, 200);
    assert.equal(r.data.name, 'Canvas Calendar');
    assert.deepEqual(seen, ['https://canvas.example.edu/f.ics']);
    r = await http.call('/api/course-feeds', 1, 'POST', {accountId: 1, url: 'https://canvas.example.edu/f.ics', name: 'Canvas', categoryId: 'c2', reminder: {enabled: false}});
    assert.equal(r.status, 400, 'another account’s category');
    r = await http.call('/api/course-feeds', 1, 'POST', {accountId: 1, url: 'https://canvas.example.edu/f.ics', name: 'Canvas', leadDays: 2, reminder: {enabled: true, frequency: 1, time1: '08:30'}});
    assert.equal(r.status, 201);
    assert.equal(r.data.result.created, 2);
    assert.equal(r.data.feed.source.startsWith('canvas.example.edu/…'), true);
    assert.equal(JSON.stringify(r.data).includes('https://canvas.example.edu/f.ics'), false, 'the full address is never shown');
    assert.equal(JSON.stringify((await http.call('/api/course-feeds')).data).includes('https://canvas.example.edu/f.ics'), false);
    const id = r.data.feed.id;
    assert.equal((await http.call('/api/course-feeds', 1, 'POST', {accountId: 1, url: 'https://canvas.example.edu/f.ics', name: 'Again'})).status, 409, 'same address twice');
    assert.equal((await http.call('/api/course-feeds/' + id + '/sync', 2, 'POST', {accountId: 2})).status, 404, 'not Bob’s');
    assert.deepEqual((await http.call('/api/course-feeds', 2)).data.feeds, []);
    r = await http.call('/api/course-feeds/' + id, 1, 'PUT', {accountId: 1, leadDays: 5});
    assert.equal(r.status, 200);
    assert.equal(r.data.result.updated, 2, 'new lead days reach untouched tasks');
    assert.equal((await db.get(`SELECT start_date FROM tasks WHERE title='Final project report'`)).start_date, day(15));
    assert.equal((await http.call('/api/course-feeds/' + id, 1, 'PUT', {accountId: 1, leadDays: 20})).status, 400);
    r = await http.call('/api/course-feeds/' + id + '/remove', 1, 'POST', {accountId: 1, removeTasks: true});
    assert.deepEqual([r.status, r.data.removedTasks], [200, 2]);
    assert.equal((await db.get('SELECT COUNT(*) AS n FROM course_feed_items')).n, 0);
  } finally { await http.close(); }
});
