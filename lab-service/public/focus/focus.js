/* GaryHub focus timer (v2.4.5.0). A pomodoro that runs in this page on wall-clock time (so a sleeping tab or a reload
   loses nothing), with calm background sounds (sound.js). Signed in, each focus period is saved with what it was for —
   a Study Hub course, a Calendar task, a to-do, or free focus — through /api/hub/focus/sessions; unsent records wait in
   this browser and are sent again later (the page's own id makes a resend harmless). Guests can use the timer only.
   v2.4.5.1: focus and break lengths are set right under the dial (a running period can be lengthened by 5 minutes),
   and white noise sits beside the controls — a sound picked plays at once. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const Sound = window.FocusSound;
  const STORE = 'garyhub.focus.v1', QUEUE = 'garyhub.focus.queue.v1', MINUTE = 60_000;
  const TEXT = {
    zh: {title: '专注', focus: '专注', short: '短休息', long: '长休息', free: '自由专注', freeAs: label => '自由专注 · ' + label,
      start: '开始', pause: '暂停', resume: '继续', reset: '结束这一段', skip: '跳到下一段', immerse: '沉浸', durations: '更多设置', exit: '退出沉浸',
      round: (n, of) => '第 ' + n + ' 轮 · 共 ' + of + ' 轮一组', sound: '白噪声 · 背景声', off: '关', rain: '雨声', waves: '海浪', fire: '篝火', white: '白噪声', pink: '粉噪声', brown: '棕噪声',
      lenFocus: '专注', lenBreak: '休息', lenLong: '长休息', unit: '分钟', less: m => '少 ' + m + ' 分钟', more: m => '多 ' + m + ' 分钟', extend: '+5 分钟', extended: '这一段多加了 5 分钟。',
      soundHint: '点一下就开始播放；计时开始后随专注播放，休息时默认停下。', soundPlaying: kind => '正在播放：' + kind + '。',
      breakSound: '休息时也播放', volume: '音量', stats: '专注记录', today: '今天（分钟）', week: '本周（小时）', streak: '连续天数', recent: '最近的记录',
      weekOf: date => date + ' 起的一周', none: '这周还没有专注记录。', guest: '登录后会记录每段专注的时长，学习中心和今日面板会显示本周学了多久。', signIn: '登录',
      sheet: '这次专注做什么？', course: '课程', task: '日程', todo: '待办', freeTab: '自由', noCourse: '学习中心里还没有课程。', noTask: '近两周没有未完成的日程。', noTodo: '没有未完成的待办。',
      freeText: '自由专注，可以写一句在做什么（可不填）', use: '用这个', due: date => '截止 ' + date,
      settings: '时长', focusMin: '专注（分钟）', shortMin: '短休息', longMin: '长休息', every: '每几轮长休息', autoBreak: '专注结束后自动开始休息', autoFocus: '休息结束后自动开始下一轮',
      notify: '结束时发系统通知', save: '保存', cancel: '取消', preset: (f, b) => f + ' / ' + b,
      saved: m => '已记录 ' + m + ' 分钟。', partial: m => '提前结束，已记录 ' + m + ' 分钟。', tooShort: '不到 1 分钟，不记录。', queued: '暂时连不上服务器，记录已留在这台设备，稍后自动补上。',
      focusDone: '专注结束，休息一下。', breakDone: '休息结束，准备下一轮。', keys: '空格 开始 / 暂停 · F 沉浸', removeAsk: '删除这条专注记录？', min: m => m + ' 分钟',
      hm: (h, m) => (h ? h + ' 小时 ' : '') + m + ' 分', kinds: {course: '课程', task: '日程', todo: '待办', free: '自由'}, days: ['日', '一', '二', '三', '四', '五', '六'], noAudio: '这个浏览器不支持背景声。'},
    en: {title: 'Focus', focus: 'Focus', short: 'Short break', long: 'Long break', free: 'Free focus', freeAs: label => 'Free focus · ' + label,
      start: 'Start', pause: 'Pause', resume: 'Resume', reset: 'End this period', skip: 'Skip to next', immerse: 'Immerse', durations: 'More settings', exit: 'Leave immersion',
      round: (n, of) => 'Round ' + n + ' of ' + of, sound: 'White noise · sounds', off: 'Off', rain: 'Rain', waves: 'Waves', fire: 'Campfire', white: 'White noise', pink: 'Pink noise', brown: 'Brown noise',
      lenFocus: 'Focus', lenBreak: 'Break', lenLong: 'Long break', unit: 'min', less: m => m + ' min less', more: m => m + ' min more', extend: '+5 min', extended: '5 more minutes added to this period.',
      soundHint: 'Tap to play now; once the timer runs it plays with focus and pauses for breaks.', soundPlaying: kind => 'Playing: ' + kind + '.',
      breakSound: 'Keep playing in breaks', volume: 'Volume', stats: 'Focus record', today: 'Today (min)', week: 'This week (h)', streak: 'Day streak', recent: 'Recent periods',
      weekOf: date => 'Week of ' + date, none: 'No focus recorded this week yet.', guest: 'Sign in to record each focus period; Study Hub and Today then show your week.', signIn: 'Sign in',
      sheet: 'What is this focus for?', course: 'Courses', task: 'Calendar', todo: 'To-dos', freeTab: 'Free', noCourse: 'No courses in Study Hub yet.', noTask: 'No open tasks in the next two weeks.', noTodo: 'No open to-dos.',
      freeText: 'Free focus — a few words on what you are doing (optional)', use: 'Use this', due: date => 'due ' + date,
      settings: 'Durations', focusMin: 'Focus (min)', shortMin: 'Short break', longMin: 'Long break', every: 'Long break every', autoBreak: 'Start the break automatically', autoFocus: 'Start the next round after a break',
      notify: 'System notification at the end', save: 'Save', cancel: 'Cancel', preset: (f, b) => f + ' / ' + b,
      saved: m => m + ' min recorded.', partial: m => 'Ended early; ' + m + ' min recorded.', tooShort: 'Under a minute; not recorded.', queued: 'Cannot reach the server; the record waits on this device and is sent later.',
      focusDone: 'Focus done — take a break.', breakDone: 'Break over — ready for the next round.', keys: 'Space start / pause · F immerse', removeAsk: 'Delete this focus record?', min: m => m + ' min',
      hm: (h, m) => (h ? h + ' h ' : '') + m + ' min', kinds: {course: 'Course', task: 'Calendar', todo: 'To-do', free: 'Free'}, days: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], noAudio: 'This browser cannot play the sounds.'}
  };
  const lang = () => window.GaryHubI18n?.language === 'en' ? 'en' : 'zh', t = () => TEXT[lang()];
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (v == null || v === false) continue; if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n[k] = v; else n.setAttribute(k, v === true ? '' : v); }
    for (const kid of kids.flat()) if (kid != null) n.append(kid);
    return n;
  };
  const uuid = () => crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });
  const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
  const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };

  // ---- Settings and the running period ---------------------------------------------------------------------------
  const DEFAULTS = {focus: 25, short: 5, long: 15, every: 4, autoBreak: true, autoFocus: false, notify: false, sound: 'off', volume: 50, breakSound: false};
  const PRESETS = [[25, 5], [50, 10], [45, 15], [90, 20]];
  const saved = read(STORE, {});
  const settings = {...DEFAULTS, ...(saved.settings || {})};
  let run = saved.run && typeof saved.run === 'object' ? saved.run : null;
  const fresh = (phase = 'focus', round = 1, target = run?.target || {kind: 'free', key: '', label: ''}) =>
    ({phase, running: false, endsAt: null, left: minutes(phase) * MINUTE, total: minutes(phase) * MINUTE, round, id: null, started: null, active: 0, resumedAt: null, target});
  function minutes(phase) { return phase === 'focus' ? settings.focus : phase === 'short' ? settings.short : settings.long; }
  if (!run || !['focus', 'short', 'long'].includes(run.phase)) run = fresh();
  const persist = () => write(STORE, {settings, run});

  // listening: a sound picked while the timer is stopped plays at once, until the timer starts or pauses.
  let user = null, data = null, csrf = null, tab = 'course', wakeLock = null, noteTimer = 0, listening = false;
  // v2.4.5.1: lengths can be changed right under the dial (and in "more settings").
  const LIMITS = {focus: [1, 180], short: [1, 60], long: [1, 90], every: [2, 8]};
  const clamp = (key, value, fallback) => { const v = Math.round(Number(value)); return Number.isFinite(v) && String(value).trim() !== '' ? Math.max(LIMITS[key][0], Math.min(LIMITS[key][1], v)) : fallback; };
  const untouched = () => !run.running && !run.started && run.left >= run.total;
  const left = () => run.running ? Math.max(0, run.endsAt - Date.now()) : run.left;
  const fmt = ms => { const s = Math.ceil(ms / 1000); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };

  // ---- Server ----------------------------------------------------------------------------------------------------
  async function api(path, body) {
    const headers = {};
    if (body) {
      if (!csrf) csrf = (await (await fetch('/api/csrf', {cache: 'no-store', credentials: 'same-origin'})).json()).token;
      headers['Content-Type'] = 'application/json'; headers['X-CSRF-Token'] = csrf;
    }
    const r = await fetch(path, {method: body ? 'POST' : 'GET', headers, cache: 'no-store', credentials: 'same-origin', body: body ? JSON.stringify({accountId: user?.id, ...body}) : undefined});
    const d = await r.json().catch(() => ({}));
    if (r.status === 403 && body) csrf = null;
    if (!r.ok) throw Object.assign(Error(d.message || 'request failed'), {status: r.status});
    return d;
  }
  async function loadSummary() {
    try {
      const d = await api('/api/hub/focus');
      if (user && d.accountId !== user.id) return;
      data = d;
      user = user || {id: d.accountId};
      pickFromUrl();
      flush();
    } catch (error) { if (error.status === 401) { user = null; data = null; } }
    renderStats(); renderTarget();
  }
  // Records wait here until the server has them; 4xx answers (other than sign-in) drop the record.
  async function flush() {
    if (!user) return;
    const queue = read(QUEUE, []).filter(item => item && item.accountId === user.id);
    if (!queue.length) return;
    const kept = [];
    for (const item of queue) {
      try { const d = await api('/api/hub/focus/sessions', item.record); data = {...data, ...d}; }
      catch (error) { if (!error.status || error.status >= 500 || error.status === 401 || error.status === 429) kept.push(item); }
    }
    write(QUEUE, [...kept, ...read(QUEUE, []).filter(item => item && item.accountId !== user.id)]);
    renderStats();
  }
  function record(completed) {
    const seconds = Math.round(run.active / 1000);
    if (seconds < 60) { if (!completed) note(t().tooShort); return; }
    const minutesDone = Math.round(seconds / 60);
    note(completed ? t().saved(minutesDone) : t().partial(minutesDone));
    if (!user) return;
    const target = run.target?.kind && run.target.kind !== 'free' ? run.target : {kind: 'free', key: '', label: run.target?.label || ''};
    const item = {accountId: user.id, record: {id: run.id || uuid(), startedAt: new Date(run.started || Date.now() - seconds * 1000).toISOString(), seconds: Math.min(seconds, 4 * 3600), completed, target}};
    write(QUEUE, [...read(QUEUE, []), item]);
    flush().then(() => { if (read(QUEUE, []).some(q => q.record.id === item.record.id)) note(t().queued); });
  }

  // ---- The timer ---------------------------------------------------------------------------------------------------
  function start() {
    if (run.running) return;
    const now = Date.now();
    if (run.phase === 'focus' && !run.started) { run.started = now; run.id = uuid(); run.active = 0; }
    run.running = true; run.resumedAt = now; run.endsAt = now + run.left; listening = false;
    persist(); applySound(); lock(); render();
  }
  function pause() {
    if (!run.running) return;
    const now = Date.now();
    if (run.phase === 'focus') run.active += now - run.resumedAt;
    run.left = Math.max(0, run.endsAt - now); run.running = false; run.endsAt = null; run.resumedAt = null; listening = false;
    persist(); applySound(); unlock(); render();
  }
  // A length changed under the dial; a period that has not started yet takes it at once.
  function setLength(key, value) {
    settings[key] = clamp(key, value, settings[key]);
    if (untouched() && (key === 'focus' ? run.phase === 'focus' : run.phase === key)) run = fresh(run.phase, run.round);
    persist(); render();
  }
  // Five more minutes for the period under way (a focus period stays within four hours).
  function extend() {
    if (untouched() || run.total + 5 * MINUTE > 4 * 60 * MINUTE) return;
    if (run.running) run.endsAt += 5 * MINUTE; else run.left += 5 * MINUTE;
    run.total += 5 * MINUTE;
    persist(); render(); note(t().extended);
  }
  function moveTo(phase, round, autostart) {
    run = fresh(phase, round);
    persist();
    if (autostart) start(); else { applySound(); unlock(); render(); }
  }
  // A period found finished long after its end (the page was closed) does not start the next one by itself.
  function finish() {
    const s = t(), late = Date.now() - run.endsAt > MINUTE;
    if (run.phase === 'focus') {
      run.active += Math.max(0, Math.min(run.endsAt, Date.now()) - run.resumedAt);
      record(true);
      const next = run.round % settings.every === 0 ? 'long' : 'short';
      if (!late) { Sound?.chime('focus'); alertDone(s.focusDone); }
      moveTo(next, run.round, settings.autoBreak && !late);
    } else {
      if (!late) { Sound?.chime('break'); alertDone(s.breakDone); }
      moveTo('focus', run.phase === 'long' ? 1 : run.round + 1, settings.autoFocus && !late);
    }
  }
  // Ends the current period: a focus period of a minute or more is recorded as ended early.
  function endPeriod() {
    if (run.phase === 'focus') {
      if (run.running) run.active += Date.now() - run.resumedAt;
      if (run.started) record(false);
      moveTo('focus', run.round, false);
    } else moveTo('focus', run.phase === 'long' ? 1 : run.round + 1, false);
  }
  function skip() {
    if (run.phase === 'focus') {
      if (run.running) run.active += Date.now() - run.resumedAt;
      if (run.started) record(false);
      moveTo(run.round % settings.every === 0 ? 'long' : 'short', run.round, false);
    } else moveTo('focus', run.phase === 'long' ? 1 : run.round + 1, false);
  }
  function alertDone(text) {
    note(text);
    if (settings.notify && 'Notification' in window && Notification.permission === 'granted' && document.hidden) {
      try { new Notification('GaryHub · ' + t().title, {body: text, icon: '/icons/icon-192.png', tag: 'garyhub-focus'}); } catch {}
    }
  }
  function note(text) { clearTimeout(noteTimer); $('fx-note').textContent = text || ''; if (text) noteTimer = setTimeout(() => { $('fx-note').textContent = ''; }, 9000); }
  // The screen stays on while a period runs (where the browser allows it).
  async function lock() { try { if (!wakeLock && navigator.wakeLock && run.running) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch {} }
  function unlock() { try { wakeLock?.release(); } catch {} wakeLock = null; }
  function applySound() {
    if (!Sound) return;
    const want = settings.sound !== 'off' && (run.running ? run.phase === 'focus' || settings.breakSound : listening);
    if (want) Sound.start(settings.sound); else Sound.stop();
    renderSound();
  }
  function renderSound() {
    const s = t(), playing = Sound?.playing;
    for (const chip of $('fx-sounds').children) chip.classList.toggle('live', chip.dataset.kind === playing);
    $('fx-sound-hint').textContent = playing ? s.soundPlaying(s[playing]) + ' ' + s.soundHint : s.soundHint;
  }

  // ---- Drawing -----------------------------------------------------------------------------------------------------
  function render() {
    const s = t(), ms = left();
    document.body.dataset.phase = run.phase;
    document.body.toggleAttribute('data-running', run.running);
    $('fx-phase').textContent = s[run.phase];
    $('fx-time').textContent = fmt(ms);
    const cycle = ((run.round - 1) % settings.every) + 1;
    $('fx-round').textContent = run.phase === 'focus' ? '●'.repeat(cycle - 1) + '◉' + '○'.repeat(Math.max(0, settings.every - cycle)) : '●'.repeat(Math.min(settings.every, cycle)) + '○'.repeat(Math.max(0, settings.every - cycle));
    $('fx-round').setAttribute('aria-label', s.round(cycle, settings.every));
    $('fx-ring').style.strokeDashoffset = String(Math.round(1000 * (1 - ms / Math.max(1, run.total))));
    const icon = $('fx-start-icon');
    icon.innerHTML = run.running ? '<path d="M7.5 5.5h3v13h-3zM13.5 5.5h3v13h-3z"/>' : '<path d="M8 5.5v13l10.5-6.5z"/>';
    $('fx-start').setAttribute('aria-label', run.running ? s.pause : run.started || run.left < run.total ? s.resume : s.start);
    $('fx-reset').setAttribute('aria-label', s.reset); $('fx-reset').title = s.reset;
    $('fx-skip').setAttribute('aria-label', s.skip); $('fx-skip').title = s.skip;
    $('fx-reset').disabled = !run.running && run.left >= run.total && !run.started;
    document.title = (run.running || run.left < run.total ? fmt(ms) + ' · ' + s[run.phase] : s.title) + ' · GaryHub';
    // Lengths can be set before a period starts; once it runs, it can only be lengthened.
    const idle = untouched(), breakKey = run.phase === 'long' ? 'long' : 'short';
    $('fx-lengths').hidden = !idle;
    $('fx-extend').hidden = idle;
    $('fx-len-break-label').textContent = breakKey === 'long' ? s.lenLong : s.lenBreak;
    for (const [input, key] of [['fx-len-focus', 'focus'], ['fx-len-break', breakKey]]) {
      const field = $(input);
      field.max = String(LIMITS[key][1]);
      field.value = String(settings[key]);
    }
  }
  function tick() {
    if (run.running && Date.now() >= run.endsAt) finish();
    else if (!document.hidden) { $('fx-time').textContent = fmt(left()); $('fx-ring').style.strokeDashoffset = String(Math.round(1000 * (1 - left() / Math.max(1, run.total)))); if (run.running) document.title = fmt(left()) + ' · ' + t()[run.phase] + ' · GaryHub'; }
  }
  function targetLabel(target) {
    const s = t();
    if (!target || target.kind === 'free') return target?.label ? s.freeAs(target.label) : s.free;
    return target.label || s.free;
  }
  function renderTarget() { $('fx-target-text').textContent = targetLabel(run.target); }
  function staticText() {
    const s = t();
    for (const [id, key] of [['fx-immerse', 'immerse'], ['fx-settings-open', 'durations'], ['fx-exit', 'exit'], ['fx-sound-title', 'sound'], ['fx-break-sound-label', 'breakSound'],
      ['fx-stats-title', 'stats'], ['fx-today-label', 'today'], ['fx-week-total-label', 'week'], ['fx-streak-label', 'streak'], ['fx-recent-title', 'recent'], ['fx-sheet-title', 'sheet'],
      ['fx-free-text', 'freeText'], ['fx-free-ok', 'use'], ['fx-settings-title', 'settings'], ['fx-l-focus', 'focusMin'], ['fx-l-short', 'shortMin'], ['fx-l-long', 'longMin'], ['fx-l-every', 'every'],
      ['fx-l-autobreak', 'autoBreak'], ['fx-l-autofocus', 'autoFocus'], ['fx-l-notify', 'notify'], ['fx-settings-save', 'save'], ['fx-settings-cancel', 'cancel']]) $(id).textContent = s[key];
    $('fx-volume').setAttribute('aria-label', s.volume);
    for (const [id, key] of [['fx-len-focus-label', 'lenFocus'], ['fx-unit-focus', 'unit'], ['fx-unit-break', 'unit'], ['fx-extend', 'extend']]) $(id).textContent = s[key];
    for (const [id, text] of [['fx-focus-less', s.less(5)], ['fx-focus-more', s.more(5)], ['fx-break-less', s.less(1)], ['fx-break-more', s.more(1)]]) { $(id).setAttribute('aria-label', text); $(id).title = text; }
    // White noise first: it is what most people reach for. Picking a sound plays it now.
    const sounds = $('fx-sounds');
    sounds.replaceChildren(...['off', 'white', 'pink', 'brown', 'rain', 'waves', 'fire'].map(kind => el('button', {type: 'button', class: 'fx-chip', role: 'radio', 'data-kind': kind, 'aria-checked': String(settings.sound === kind),
      text: s[kind], onclick: () => {
        settings.sound = kind; listening = kind !== 'off'; persist();
        if (kind !== 'off' && !Sound?.supported) note(s.noAudio);
        for (const chip of sounds.children) chip.setAttribute('aria-checked', String(chip.dataset.kind === kind));
        applySound();
      }})));
    renderTarget(); render(); renderStats(); renderSound();
  }
  const hm = seconds => { const m = Math.round(seconds / 60); return t().hm(Math.floor(m / 60), m % 60); };
  function renderStats() {
    const s = t(), guest = $('fx-guest');
    if (!user || !data) {
      $('fx-today').textContent = '—'; $('fx-week').textContent = '—'; $('fx-streak').textContent = '—';
      $('fx-bars').replaceChildren(); $('fx-targets').replaceChildren(); $('fx-recent').replaceChildren(); $('fx-week-label').textContent = '';
      guest.hidden = false;
      guest.replaceChildren(s.guest + ' ', el('a', {href: '/login?next=' + encodeURIComponent('/focus/'), text: s.signIn + ' →'}));
      $('fx-who').replaceChildren(el('a', {href: '/login?next=' + encodeURIComponent('/focus/'), text: s.signIn}));
      return;
    }
    guest.hidden = true;
    $('fx-today').textContent = String(Math.round(data.today.seconds / 60));
    $('fx-week').textContent = (data.week.seconds / 3600).toFixed(data.week.seconds >= 36000 ? 0 : 1);
    $('fx-streak').textContent = String(data.streak || 0);
    $('fx-week-label').textContent = s.weekOf(window.GaryHubPrefs?.formatDate?.(data.weekStart) ?? data.weekStart);
    const max = Math.max(1, ...data.week.days.map(d => d.seconds));
    $('fx-bars').replaceChildren(...data.week.days.map(d => el('div', {class: 'fx-bar' + (d.date === data.date ? ' today' : ''), title: d.date + ' · ' + hm(d.seconds)},
      (() => { const i = el('i'); i.style.height = Math.max(3, Math.round(d.seconds / max * 72)) + 'px'; return i; })(), el('span', {text: s.days[new Date(d.date + 'T00:00:00Z').getUTCDay()]}))));
    const top = data.week.targets.slice(0, 6), most = Math.max(1, ...top.map(x => x.seconds));
    $('fx-targets').replaceChildren(...(top.length ? top.map(x => el('li', {}, el('span', {}, el('span', {class: 'fx-kind', text: s.kinds[x.kind] || ''}), x.label || s.free), el('span', {class: 'fx-muted', text: hm(x.seconds)}),
      (() => { const bar = el('span', {class: 'fx-meter'}), fill = el('i'); fill.style.width = Math.round(x.seconds / most * 100) + '%'; bar.append(fill); return bar; })())) : [el('li', {class: 'fx-muted', text: s.none})]));
    $('fx-recent').replaceChildren(...data.recent.map(r => el('li', {}, el('span', {class: 'fx-muted', text: new Intl.DateTimeFormat(lang() === 'en' ? 'en-US' : 'zh-CN', {month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit'}).format(new Date(r.startedAt))}),
      el('span', {text: (r.label || s.kinds[r.kind]) + ' · ' + s.min(Math.round(r.seconds / 60))}),
      el('button', {type: 'button', 'aria-label': '×', text: '×', onclick: async () => { if (!confirm(s.removeAsk)) return; try { data = {...data, ...await api('/api/hub/focus/sessions/' + r.id + '/remove', {})}; renderStats(); } catch (error) { note(error.message); } }}))));
  }

  // ---- Choosing a target -------------------------------------------------------------------------------------------
  function options() {
    const s = t(), box = $('fx-options'), list = [];
    $('fx-free').hidden = tab !== 'free';
    if (tab === 'course') for (const c of data?.courses || []) list.push({kind: 'course', key: c.id, label: c.name, side: ''});
    if (tab === 'task') for (const x of data?.choices?.tasks || []) list.push({kind: 'task', key: x.id, label: x.title, side: s.due(window.GaryHubPrefs?.formatDate?.(x.dueDate) ?? x.dueDate)});
    if (tab === 'todo') for (const x of data?.choices?.todos || []) list.push({kind: 'todo', key: x.id, label: x.title, side: ''});
    if (tab === 'free') { box.replaceChildren(); $('fx-free-label').value = run.target?.kind === 'free' ? run.target.label || '' : ''; return; }
    if (!user) { box.replaceChildren(el('p', {text: s.guest})); return; }
    box.replaceChildren(...(list.length ? list.map(item => el('button', {type: 'button', class: run.target?.kind === item.kind && run.target.key === item.key ? 'on' : '',
      onclick: () => choose({kind: item.kind, key: item.key, label: item.label.slice(0, 80)})}, el('span', {text: item.label}), item.side ? el('small', {text: item.side}) : null))
      : [el('p', {text: {course: s.noCourse, task: s.noTask, todo: s.noTodo}[tab]})]));
  }
  function tabs() {
    const s = t();
    $('fx-tabs').replaceChildren(...[['course', s.course], ['task', s.task], ['todo', s.todo], ['free', s.freeTab]].map(([id, label]) => el('button', {type: 'button', class: 'fx-chip', role: 'tab', 'aria-selected': String(tab === id), 'aria-pressed': String(tab === id), text: label,
      onclick: () => { tab = id; tabs(); options(); }})));
  }
  function choose(target) {
    run.target = target; persist(); renderTarget();
    if ($('fx-target-sheet').open) $('fx-target-sheet').close();
  }
  function pickFromUrl() {
    const want = new URLSearchParams(location.search).get('course');
    if (!want || run.started) return;
    const course = data?.courses?.find(c => c.id === want);
    if (course) choose({kind: 'course', key: course.id, label: course.name});
    history.replaceState(null, '', location.pathname);
  }

  // ---- Settings sheet ----------------------------------------------------------------------------------------------
  function openSettings() {
    const s = t();
    $('fx-s-focus').value = settings.focus; $('fx-s-short').value = settings.short; $('fx-s-long').value = settings.long; $('fx-s-every').value = settings.every;
    $('fx-s-autobreak').checked = settings.autoBreak; $('fx-s-autofocus').checked = settings.autoFocus; $('fx-s-notify').checked = settings.notify;
    $('fx-presets').replaceChildren(...PRESETS.map(([f, b]) => el('button', {type: 'button', class: 'fx-chip', text: s.preset(f, b), onclick: () => { $('fx-s-focus').value = f; $('fx-s-short').value = b; }})));
    $('fx-settings').showModal();
  }
  function saveSettings() {
    Object.assign(settings, {focus: clamp('focus', $('fx-s-focus').value, settings.focus), short: clamp('short', $('fx-s-short').value, settings.short), long: clamp('long', $('fx-s-long').value, settings.long),
      every: clamp('every', $('fx-s-every').value, settings.every), autoBreak: $('fx-s-autobreak').checked, autoFocus: $('fx-s-autofocus').checked, notify: $('fx-s-notify').checked});
    if (settings.notify && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
    // A period that has not started yet takes the new length at once.
    if (!run.running && !run.started && run.left >= run.total) { run = fresh(run.phase, run.round); }
    persist(); render();
  }

  // ---- Immersion -------------------------------------------------------------------------------------------------
  let movedTimer = 0;
  function immerse(on) {
    document.body.classList.toggle('fx-immersive', on);
    $('fx-exit').hidden = !on;
    if (on) { document.documentElement.requestFullscreen?.().catch(() => {}); moved(); }
    else if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  }
  function moved() {
    if (!document.body.classList.contains('fx-immersive')) return;
    document.body.classList.add('fx-moved');
    clearTimeout(movedTimer);
    movedTimer = setTimeout(() => document.body.classList.remove('fx-moved'), 2500);
  }

  // ---- Wiring ------------------------------------------------------------------------------------------------------
  function boot() {
    $('fx-start').onclick = () => (run.running ? pause() : start());
    $('fx-reset').onclick = endPeriod;
    $('fx-skip').onclick = skip;
    $('fx-target').onclick = () => { tab = run.target?.kind && run.target.kind !== 'free' ? run.target.kind : (data?.courses?.length ? 'course' : 'free'); tabs(); options(); $('fx-target-sheet').showModal(); };
    $('fx-free-ok').onclick = () => choose({kind: 'free', key: '', label: $('fx-free-label').value.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 40)});
    $('fx-free-label').addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); $('fx-free-ok').click(); } });
    $('fx-settings-open').onclick = openSettings;
    const breakKey = () => (run.phase === 'long' ? 'long' : 'short');
    $('fx-focus-less').onclick = () => setLength('focus', settings.focus > 5 ? Math.ceil(settings.focus / 5) * 5 - 5 : settings.focus - 1);
    $('fx-focus-more').onclick = () => setLength('focus', settings.focus < 5 ? settings.focus + 1 : Math.floor(settings.focus / 5) * 5 + 5);
    $('fx-break-less').onclick = () => setLength(breakKey(), settings[breakKey()] - 1);
    $('fx-break-more').onclick = () => setLength(breakKey(), settings[breakKey()] + 1);
    $('fx-len-focus').addEventListener('change', () => setLength('focus', $('fx-len-focus').value));
    $('fx-len-break').addEventListener('change', () => setLength(breakKey(), $('fx-len-break').value));
    for (const id of ['fx-len-focus', 'fx-len-break']) $(id).addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); $(id).blur(); } });
    $('fx-extend').onclick = extend;
    // Tapping the time before a period starts goes to its length.
    $('fx-time').addEventListener('click', () => { if (untouched()) { const field = run.phase === 'focus' ? $('fx-len-focus') : $('fx-len-break'); field.focus(); field.select?.(); } });
    $('fx-settings').addEventListener('close', () => { if ($('fx-settings').returnValue === 'ok') saveSettings(); });
    $('fx-immerse').onclick = () => immerse(true);
    $('fx-exit').onclick = () => immerse(false);
    $('fx-theme').onclick = () => window.GaryHubTheme?.toggle();
    $('fx-volume').value = String(settings.volume);
    Sound?.setVolume(settings.volume / 100);
    $('fx-volume').addEventListener('input', () => { settings.volume = Number($('fx-volume').value); Sound?.setVolume(settings.volume / 100); persist(); });
    $('fx-break-sound').checked = settings.breakSound;
    $('fx-break-sound').onchange = () => { settings.breakSound = $('fx-break-sound').checked; persist(); applySound(); };
    for (const name of ['mousemove', 'touchstart', 'keydown']) addEventListener(name, moved, {passive: true});
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && document.body.classList.contains('fx-immersive')) immerse(false); });
    document.addEventListener('keydown', event => {
      const field = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
      if (event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]') || (field && event.key !== 'Escape') || (document.activeElement?.tagName === 'BUTTON' && event.key === ' ')) return;
      if (event.key === ' ') { event.preventDefault(); run.running ? pause() : start(); }
      else if (event.key === 'f' || event.key === 'F') immerse(!document.body.classList.contains('fx-immersive'));
      else if (event.key === 'Escape' && document.body.classList.contains('fx-immersive')) immerse(false);
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); render(); if (run.running) lock(); loadSummary(); } });
    addEventListener('online', flush);
    document.addEventListener('garyhub:language', staticText);
    addEventListener('storage', event => { if (event.key === STORE && !run.running) { const next = read(STORE, {}); if (next.run) { run = next.run; Object.assign(settings, next.settings || {}); staticText(); } } });
    // A period that ran out while the page was closed ends now (and is recorded) as it would have.
    if (run.running && Date.now() >= run.endsAt) finish();
    staticText();
    setInterval(tick, 250);
    if (run.running) lock();
    if (!matchMedia('(pointer: coarse)').matches) note(t().keys);
    fetch('/api/me', {cache: 'no-store', credentials: 'same-origin'}).then(r => r.ok ? r.json() : null).then(d => {
      user = d?.user ? {id: d.user.id, username: d.user.username} : null;
      if (user) $('fx-who').textContent = user.username;
      loadSummary();
    }).catch(() => { user = null; renderStats(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
