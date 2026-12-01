/* Course deadlines (v2.4.5.0): add the calendar link of a course site; its deadlines become Calendar tasks that start a
   few days early, so the account's usual reminders cover them. The server keeps the link private and syncs it. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const TEXT = {
    zh: {eyebrow: 'DEADLINES, ON TIME', title: '课程截止日期', lede: '把课程网站的日历链接加进来，作业和考试会自动变成日历事项，并按你的提醒设置提前提醒。',
      sources: '个来源', addTitle: '添加日历来源', howTitle: '在哪里找到链接？',
      how: ['Canvas：打开左侧“日历”，在页面右下角点“日历订阅”（Calendar Feed），复制出现的链接。', '课程网站或 Google 日历：找“订阅”“ICS”或“iCal”链接（以 https:// 或 webcal:// 开头），复制它。',
        '只接受日历订阅链接，不需要账号密码。没有提供 ICS 链接的课程网站暂时无法导入。'],
      url: '日历订阅链接（ICS）', name: '名字', lead: '提前几天开始提醒', leadOption: n => n ? '提前 ' + n + ' 天' : '只在截止当天', filter: '导入哪些事件',
      deadlines: '只导入作业、测验和考试', all: '全部事件', exclude: '排除包含这些词的事件（用逗号或空格分隔）', category: '放进分类', noCategory: '不分类',
      remind: '提醒（沿用你的默认提醒时间）', once: '每天一次', twice: '每天两次', preview: '预览', save: '添加并导入', checking: '正在读取日历…', saving: '正在导入…',
      privacy: '链接是你的私人地址：只保存在服务器上用于读取日历，页面只显示网址的开头和结尾。服务器每 6 小时读取一次，也可以随时“立即同步”。',
      listTitle: '已添加的来源', empty: '还没有来源。粘贴一个课程日历链接，先预览再导入。', back: '返回 Calendar →',
      previewHead: (n, all) => '将导入 ' + n + ' 项（日历里共有 ' + all + ' 个事件，只看今天起 180 天内）', previewNone: '这段时间内没有符合条件的事件。可以改成“全部事件”再预览。',
      more: n => '……另有 ' + n + ' 项', due: '截止', starts: '从', synced: t => '上次同步 ' + t, never: '尚未同步', failed: m => '同步失败：' + m,
      imported: n => '已导入 ' + n + ' 项', dismissed: n => '（你删除的 ' + n + ' 项不会再导入）', upcoming: '接下来', none: '近期没有截止事项',
      sync: '立即同步', edit: '设置', remove: '删除', done: '完成', cancel: '取消', saveEdit: '保存设置', removeTitle: '删除来源',
      removeText: name => '删除“' + name + '”后不再同步。已导入的事项默认保留在日历里。', removeTasks: '同时删除它导入的未完成事项', removeOk: '删除',
      result: r => '新增 ' + r.created + ' 项，更新 ' + r.updated + ' 项' + (r.edited ? '，你改过的 ' + r.edited + ' 项保持不变' : '') + '。',
      added: '已添加。', removed: n => n ? '已删除来源和 ' + n + ' 个未完成事项。' : '已删除来源，导入的事项仍在日历里。', limit: n => '每个账号最多 ' + n + ' 个来源。',
      needUrl: '请先粘贴日历订阅链接', needPreview: '链接或范围改过了，请重新预览', loadFailed: '加载失败，请刷新页面重试。', changed: '登录账号已变化，请刷新页面。', zone: z => '按你的时区 ' + z + ' 计算日期'},
    en: {eyebrow: 'DEADLINES, ON TIME', title: 'Course deadlines', lede: 'Add the calendar link of a course site: assignments and exams become Calendar tasks and are reminded ahead, with your usual reminders.',
      sources: 'sources', addTitle: 'Add a calendar source', howTitle: 'Where is the link?',
      how: ['Canvas: open Calendar on the left, click "Calendar Feed" at the bottom right of the page and copy the link.', 'Course pages or Google Calendar: look for a "subscribe", "ICS" or "iCal" link (https:// or webcal://) and copy it.',
        'Only calendar subscription links work; no user name or password is needed. Course sites without an ICS link cannot be imported yet.'],
      url: 'Calendar subscription link (ICS)', name: 'Name', lead: 'Start reminding', leadOption: n => n ? n + ' day' + (n > 1 ? 's' : '') + ' before' : 'On the due day only', filter: 'Which events',
      deadlines: 'Assignments, quizzes and exams only', all: 'All events', exclude: 'Skip events containing these words (comma or space separated)', category: 'Category', noCategory: 'None',
      remind: 'Remind me (your default reminder times)', once: 'Once a day', twice: 'Twice a day', preview: 'Preview', save: 'Add and import', checking: 'Reading the calendar…', saving: 'Importing…',
      privacy: 'The link is private: it is kept on the server only to read the calendar, and pages show just its start and end. The server reads it every 6 hours, or any time you press Sync now.',
      listTitle: 'Your sources', empty: 'No sources yet. Paste a course calendar link, preview it, then import.', back: 'Back to Calendar →',
      previewHead: (n, all) => n + ' to import (of ' + all + ' events; only the next 180 days count)', previewNone: 'Nothing matches in that period. Try "All events" and preview again.',
      more: n => '… and ' + n + ' more', due: 'due', starts: 'from', synced: t => 'Synced ' + t, never: 'Not synced yet', failed: m => 'Sync failed: ' + m,
      imported: n => n + ' imported', dismissed: n => ' (' + n + ' you deleted stay deleted)', upcoming: 'Next up', none: 'Nothing due soon',
      sync: 'Sync now', edit: 'Settings', remove: 'Remove', done: 'Done', cancel: 'Cancel', saveEdit: 'Save settings', removeTitle: 'Remove source',
      removeText: name => 'After removing "' + name + '" it is no longer synced. Imported tasks stay in your calendar unless you choose otherwise.', removeTasks: 'Also delete its open imported tasks', removeOk: 'Remove',
      result: r => r.created + ' added, ' + r.updated + ' updated' + (r.edited ? ', ' + r.edited + ' you edited left as they are' : '') + '.',
      added: 'Added.', removed: n => n ? 'Source and ' + n + ' open tasks removed.' : 'Source removed; imported tasks stay in your calendar.', limit: n => 'At most ' + n + ' sources per account.',
      needUrl: 'Paste a calendar subscription link first', needPreview: 'The link or the range changed; preview again', loadFailed: 'Could not load; refresh the page.', changed: 'Your sign-in changed; refresh the page.', zone: z => 'Dates use your time zone ' + z}
  };
  const lang = () => window.GaryHubI18n?.language === 'en' ? 'en' : 'zh', t = () => TEXT[lang()];
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null && text !== '') n.textContent = text; return n; };
  let user = null, csrf = null, data = null, categories = [], previewed = null, editing = null, removing = null;

  async function api(path, method = 'GET', body) {
    const headers = {};
    if (method !== 'GET') {
      if (!csrf) { const r = await fetch('/api/csrf', {cache: 'no-store'}); csrf = (await r.json()).token; }
      headers['X-CSRF-Token'] = csrf; headers['Content-Type'] = 'application/json';
    }
    const r = await fetch(path, {method, headers, cache: 'no-store', body: body === undefined ? undefined : JSON.stringify({accountId: user?.id, ...body})});
    const d = await r.json().catch(() => ({}));
    if (r.status === 401) { location.replace('/login/?next=%2Fdeadlines%2F'); throw Error(''); }
    if (r.status === 403 && /校验/.test(d.message || '')) csrf = null;
    if (!r.ok) throw Object.assign(Error(d.message || t().loadFailed), {status: r.status});
    return d;
  }
  const say = (id, text, error = false) => { const n = $(id); n.textContent = text || ''; n.classList.toggle('error', !!error); };
  const pref = key => window.GaryHubPrefs?.get?.(key);
  const fmtDate = date => window.GaryHubPrefs?.formatDate?.(date) ?? date;
  const fmtTime = iso => { try { return new Intl.DateTimeFormat(lang() === 'en' ? 'en-US' : 'zh-CN', {month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'}).format(new Date(iso)); } catch { return iso; } };

  function staticText() {
    const x = t();
    for (const [id, key] of [['dl-eyebrow', 'eyebrow'], ['dl-title', 'title'], ['dl-lede', 'lede'], ['dl-count-label', 'sources'], ['dl-add-title', 'addTitle'], ['dl-how-title', 'howTitle'],
      ['dl-url-label', 'url'], ['dl-name-label', 'name'], ['dl-lead-label', 'lead'], ['dl-filter-label', 'filter'], ['dl-filter-deadlines', 'deadlines'], ['dl-filter-all', 'all'],
      ['dl-exclude-label', 'exclude'], ['dl-category-label', 'category'], ['dl-remind-label', 'remind'], ['dl-preview', 'preview'], ['dl-save', 'save'], ['dl-privacy', 'privacy'],
      ['dl-list-title', 'listTitle'], ['dl-back', 'back'], ['dl-remove-title', 'removeTitle'], ['dl-remove-tasks-label', 'removeTasks'], ['dl-remove-cancel', 'cancel'], ['dl-remove-ok', 'removeOk']])
      $(id).textContent = x[key];
    $('dl-how-list').replaceChildren(...x.how.map(line => el('li', '', line)));
    document.title = x.title + ' · GaryHub';
    fillSelects($('dl-lead'), $('dl-frequency'), $('dl-category'));
  }
  function fillSelects(lead, frequency, category, values = {}) {
    const x = t(), leadValue = values.leadDays ?? Number(lead.value || 3), freqValue = values.frequency ?? Number(frequency.value || 1), catValue = values.categoryId ?? category.value ?? '';
    lead.replaceChildren(...[0, 1, 2, 3, 5, 7, 10, 14].map(n => { const o = el('option', '', x.leadOption(n)); o.value = String(n); o.selected = n === leadValue; return o; }));
    frequency.replaceChildren(...[[1, x.once], [2, x.twice]].map(([v, label]) => { const o = el('option', '', label); o.value = String(v); o.selected = v === freqValue; return o; }));
    const none = el('option', '', x.noCategory); none.value = '';
    category.replaceChildren(none, ...categories.map(c => { const o = el('option', '', c.name); o.value = c.id; return o; }));
    category.value = categories.some(c => c.id === catValue) ? catValue : '';
  }
  // The add form starts from the account's default reminder (Settings → Notifications → new task reminder).
  function reminderDefaults() {
    const twice = pref('tasks.reminder') === 'twice';
    $('dl-remind').checked = true;
    $('dl-frequency').value = twice ? '2' : '1';
    $('dl-time1').value = pref('tasks.reminderTime1') || '09:00';
    $('dl-time2').value = pref('tasks.reminderTime2') || '18:00';
    syncTimes($('dl-remind'), $('dl-frequency'), $('dl-time1'), $('dl-time2'));
  }
  function syncTimes(check, frequency, time1, time2) {
    frequency.disabled = time1.disabled = time2.disabled = !check.checked;
    time2.hidden = frequency.value !== '2';
  }
  const reminderOf = (check, frequency, time1, time2) => check.checked ? {enabled: true, frequency: Number(frequency.value), time1: time1.value, time2: frequency.value === '2' ? time2.value : null} : {enabled: false};
  const formFilter = () => document.querySelector('input[name="dl-filter"]:checked')?.value || 'deadlines';
  const previewKey = () => [$('dl-url').value.trim(), formFilter(), $('dl-exclude').value.trim()].join('\n');

  function previewList(result) {
    const x = t(), box = $('dl-preview-box');
    box.hidden = false;
    box.replaceChildren(el('p', 'dl-preview-head', result.events.length ? x.previewHead(result.events.length + result.more, result.total) : x.previewNone), el('p', 'small', x.zone(result.timezone)));
    if (!result.events.length) return;
    const list = el('ol', 'dl-events');
    for (const ev of result.events) {
      const item = el('li');
      item.append(el('span', 'dl-date', fmtDate(ev.dueDate) + (ev.dueTime ? ' ' + ev.dueTime : '')), el('span', 'dl-name', ev.title));
      if (ev.startDate !== ev.dueDate) item.append(el('small', '', x.starts + ' ' + fmtDate(ev.startDate)));
      list.append(item);
    }
    box.append(list);
    if (result.more) box.append(el('p', 'small', x.more(result.more)));
  }
  async function preview() {
    const x = t(), url = $('dl-url').value.trim();
    if (!url) { say('dl-form-message', x.needUrl, true); return; }
    $('dl-preview').disabled = true; $('dl-save').disabled = true; say('dl-form-message', x.checking);
    try {
      const result = await api('/api/course-feeds/preview', 'POST', {url, filter: formFilter(), exclude: $('dl-exclude').value.trim(), leadDays: Number($('dl-lead').value)});
      previewed = previewKey();
      if (!$('dl-name').value.trim()) $('dl-name').value = (result.name || (() => { try { return new URL(url.replace(/^webcals?:/i, 'https:')).hostname.split('.')[0]; } catch { return ''; } })()).slice(0, 40);
      previewList(result);
      say('dl-form-message', '');
      $('dl-save').disabled = false;
    } catch (error) { previewed = null; $('dl-preview-box').hidden = true; say('dl-form-message', error.message, true); }
    finally { $('dl-preview').disabled = false; }
  }
  async function save(event) {
    event.preventDefault();
    const x = t();
    if (previewed !== previewKey()) { say('dl-form-message', x.needPreview, true); $('dl-save').disabled = true; return; }
    $('dl-save').disabled = true; say('dl-form-message', x.saving);
    try {
      const result = await api('/api/course-feeds', 'POST', {url: $('dl-url').value.trim(), name: $('dl-name').value.trim() || 'Calendar', filter: formFilter(), exclude: $('dl-exclude').value.trim(),
        leadDays: Number($('dl-lead').value), categoryId: $('dl-category').value || null, reminder: reminderOf($('dl-remind'), $('dl-frequency'), $('dl-time1'), $('dl-time2'))});
      say('dl-form-message', result.error ? x.failed(result.error) : x.added + ' ' + x.result(result.result), !!result.error);
      $('dl-url').value = ''; $('dl-name').value = ''; $('dl-exclude').value = ''; $('dl-preview-box').hidden = true; previewed = null;
      await load();
    } catch (error) { say('dl-form-message', error.message, true); $('dl-save').disabled = false; }
  }

  function feedCard(feed) {
    const x = t(), card = el('article', 'card dl-feed');
    const head = el('div', 'dl-feed-head'), title = el('div');
    title.append(el('h3', '', feed.name), el('p', 'small dl-source', feed.source));
    const state = el('p', 'small dl-state' + (feed.lastError ? ' error' : ''), feed.lastError ? x.failed(feed.lastError) : feed.lastSyncAt ? x.synced(fmtTime(feed.lastSyncAt)) : x.never);
    head.append(title, el('span', 'dl-badge', x.imported(feed.imported)));
    card.append(head, state);
    if (feed.dismissed) state.append(document.createTextNode(x.dismissed(feed.dismissed)));
    const next = el('div', 'dl-upcoming');
    next.append(el('span', 'small', x.upcoming));
    if (feed.upcoming.length) {
      const list = el('ul');
      for (const task of feed.upcoming) { const li = el('li', task.done ? 'done' : ''); li.append(el('span', 'dl-date', fmtDate(task.dueDate)), el('span', 'dl-name', task.title)); list.append(li); }
      next.append(list);
    } else next.append(el('p', 'small', x.none));
    card.append(next);
    const actions = el('div', 'btn-row'), message = el('p', 'message');
    message.setAttribute('role', 'status');
    const button = (label, cls, action) => { const b = el('button', cls + ' compact-button', label); b.type = 'button'; b.onclick = action; return b; };
    actions.append(button(x.sync, 'secondary', async event => {
      event.target.disabled = true; message.textContent = x.checking; message.classList.remove('error');
      try { const r = await api('/api/course-feeds/' + feed.id + '/sync', 'POST', {}); message.textContent = x.result(r.result); await load(true); }
      catch (error) { message.textContent = error.message; message.classList.add('error'); event.target.disabled = false; }
    }), button(x.edit, 'secondary', () => { editing = editing === feed.id ? null : feed.id; render(); }),
    button(x.remove, 'secondary danger', () => { removing = feed; $('dl-remove-text').textContent = x.removeText(feed.name); $('dl-remove-tasks').checked = false; $('dl-remove-dialog').showModal(); }));
    card.append(actions, message);
    if (editing === feed.id) card.append(editForm(feed));
    return card;
  }
  function editForm(feed) {
    const x = t(), form = el('form', 'dl-edit');
    const name = el('input'); name.maxLength = 40; name.value = feed.name;
    const lead = el('select'), frequency = el('select'), category = el('select'), exclude = el('input'), check = el('input'), time1 = el('input'), time2 = el('input');
    exclude.maxLength = 200; exclude.value = feed.exclude; check.type = 'checkbox'; check.checked = !!feed.reminder; time1.type = time2.type = 'time';
    time1.value = feed.reminder?.time1 || '09:00'; time2.value = feed.reminder?.time2 || '18:00';
    fillSelects(lead, frequency, category, {leadDays: feed.leadDays, frequency: feed.reminder?.frequency || 1, categoryId: feed.categoryId || ''});
    const filter = el('select');
    for (const [value, label] of [['deadlines', x.deadlines], ['all', x.all]]) { const o = el('option', '', label); o.value = value; o.selected = feed.filter === value; filter.append(o); }
    const field = (label, control) => { const f = el('label', 'field'); f.append(el('span', '', label), control); return f; };
    const remind = el('div', 'field dl-remind'), rl = el('label');
    rl.append(check, document.createTextNode(' ' + x.remind));
    const times = el('div', 'dl-times'); times.append(frequency, time1, time2); remind.append(rl, times);
    const update = () => syncTimes(check, frequency, time1, time2);
    check.onchange = update; frequency.onchange = update; update();
    const save = el('button', 'primary compact-button', x.saveEdit), cancel = el('button', 'secondary compact-button', x.cancel), message = el('p', 'message');
    save.type = 'submit'; cancel.type = 'button'; cancel.onclick = () => { editing = null; render(); };
    const row = el('div', 'btn-row'); row.append(save, cancel);
    form.append(field(x.name, name), field(x.filter, filter), field(x.exclude, exclude), el('div', 'inline-fields'), remind, row, message);
    form.querySelector('.inline-fields').append(field(x.lead, lead), field(x.category, category));
    form.onsubmit = async event => {
      event.preventDefault(); save.disabled = true;
      try {
        const r = await api('/api/course-feeds/' + feed.id, 'PUT', {name: name.value.trim(), filter: filter.value, exclude: exclude.value.trim(), leadDays: Number(lead.value),
          categoryId: category.value || null, reminder: reminderOf(check, frequency, time1, time2)});
        editing = null; await load(true);
        if (r.result) say('dl-status', x.result(r.result)); else if (r.error) say('dl-status', x.failed(r.error), true);
      } catch (error) { message.textContent = error.message; message.classList.add('error'); save.disabled = false; }
    };
    return form;
  }
  function render() {
    if (!data) return;
    const x = t(), box = $('dl-feeds');
    $('dl-count').textContent = String(data.feeds.length);
    box.replaceChildren(...(data.feeds.length ? data.feeds.map(feedCard) : [el('p', 'card empty-state', x.empty)]));
    const full = data.feeds.length >= data.limits.feeds;
    $('dl-preview').disabled = full;
    if (full) say('dl-form-message', x.limit(data.limits.feeds));
  }
  async function load(keepStatus) {
    const r = await fetch('/api/me', {cache: 'no-store'});
    if (!r.ok) { location.replace('/login/?next=%2Fdeadlines%2F'); return; }
    const me = (await r.json()).user;
    if (me.mustChangePassword) { location.replace('/change-password/'); return; }
    if (user && user.id !== me.id) { say('dl-status', t().changed, true); $('dl-app').hidden = true; return; }
    user = me; $('dl-user').textContent = user.username;
    const [feeds, cats] = await Promise.all([api('/api/course-feeds'), api('/api/categories').catch(() => [])]);
    if (feeds.accountId !== user.id) { say('dl-status', t().changed, true); return; }
    data = feeds; categories = Array.isArray(cats) ? cats : [];
    fillSelects($('dl-lead'), $('dl-frequency'), $('dl-category'));
    $('dl-app').hidden = false;
    if (!keepStatus) say('dl-status', '');
    render();
  }

  document.addEventListener('DOMContentLoaded', () => {
    staticText();
    $('dl-lead').value = '3';
    reminderDefaults();
    for (const id of ['dl-remind', 'dl-frequency']) $(id).addEventListener('change', () => syncTimes($('dl-remind'), $('dl-frequency'), $('dl-time1'), $('dl-time2')));
    $('dl-preview').onclick = preview;
    $('dl-form').addEventListener('submit', save);
    for (const id of ['dl-url', 'dl-exclude']) $(id).addEventListener('input', () => { if (previewed && previewed !== previewKey()) $('dl-save').disabled = true; });
    for (const radio of document.querySelectorAll('input[name="dl-filter"]')) radio.addEventListener('change', () => { if (previewed && previewed !== previewKey()) $('dl-save').disabled = true; });
    $('dl-url').addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); preview(); } });
    $('dl-remove-dialog').addEventListener('close', async () => {
      if ($('dl-remove-dialog').returnValue !== 'ok' || !removing) { removing = null; return; }
      const feed = removing; removing = null;
      try { const r = await api('/api/course-feeds/' + feed.id + '/remove', 'POST', {removeTasks: $('dl-remove-tasks').checked}); await load(true); say('dl-status', t().removed(r.removedTasks)); }
      catch (error) { say('dl-status', error.message, true); }
    });
    $('dl-logout').onclick = async () => { try { await api('/api/logout', 'POST', {}); } catch {} location.replace('/login/?next=%2Fdeadlines%2F'); };
    // The account's reminder defaults arrive with hub-prefs.js; apply them once they are known.
    document.addEventListener('garyhub:preferences', () => { if (!previewed) reminderDefaults(); }, {once: true});
    document.addEventListener('garyhub:language', () => { staticText(); render(); });
    load().catch(() => say('dl-status', t().loadFailed, true));
  });
})();
