/* Study Hub (v2.4.5.0): this week's focus time from the focus timer (tools.garyhub.uk/focus/), per course, under the
   save bar of the Study Hub. Each course opens the timer with that course chosen. Read-only; hidden for guests and
   on the Grade Planner. */
(() => {
  'use strict';
  const TEXT = {
    zh: {title: '本周专注', today: m => '今天 ' + m + ' 分钟', none: '这周还没有专注记录。开一个番茄钟，学习时长会按课程记在这里。', open: '开始专注 →', focus: '专注',
      hm: (h, m) => (h ? h + ' 小时 ' : '') + m + ' 分', other: '其他'},
    en: {title: 'Focus this week', today: m => m + ' min today', none: 'No focus recorded this week. Start a timer and the time is kept here by course.', open: 'Start focusing →', focus: 'Focus',
      hm: (h, m) => (h ? h + ' h ' : '') + m + ' min', other: 'Other'}
  };
  const lang = () => window.GaryHubI18n?.language === 'en' ? 'en' : 'zh', t = () => TEXT[lang()];
  const studyPage = () => /^\/(study|academic)\/?/.test(location.pathname) && !/^\/grades/.test(location.pathname);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null && text !== '') n.textContent = text; return n; };
  let data = null, box = null, loadedAt = 0;

  function style() {
    if (document.getElementById('fw-style')) return;
    const s = document.createElement('style');
    s.id = 'fw-style';
    s.textContent = '.fw{margin:14px 4% 0;padding:14px 18px;border:1px solid var(--line);border-radius:14px;background:var(--paper);display:grid;gap:10px}' +
      '.fw-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 14px}.fw-head h2{margin:0;font-size:15px}.fw-total{font-size:20px;font-weight:300;font-variant-numeric:tabular-nums}' +
      '.fw-head small,.fw-empty{color:var(--muted);font-size:12px}.fw-head a{margin-left:auto;font-size:13px}.fw-list{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px 18px}' +
      '.fw-list a{display:grid;grid-template-columns:1fr auto;gap:3px 8px;font-size:13px;color:var(--ink)}.fw-list a:hover{text-decoration:none}.fw-list a:hover span:first-child{color:var(--accent)}' +
      '.fw-list span:nth-child(2){color:var(--muted)}.fw-bar{grid-column:1/-1;height:4px;border-radius:4px;background:var(--soft);overflow:hidden}.fw-bar i{display:block;height:100%;background:var(--accent);border-radius:4px}';
    document.head.append(s);
  }
  const hm = seconds => { const m = Math.round(seconds / 60); return t().hm(Math.floor(m / 60), m % 60); };
  function render() {
    if (!studyPage() || !data) { if (box) box.hidden = true; return; }
    style();
    if (!box) {
      box = el('section', 'fw');
      box.dataset.i18nIgnore = '';
      box.setAttribute('aria-label', t().title);
      const bar = document.getElementById('savebar');
      (bar?.parentNode || document.body).insertBefore(box, bar ? bar.nextSibling : document.body.firstChild);
    }
    box.hidden = false;
    const x = t(), head = el('div', 'fw-head'), link = el('a', '', x.open);
    link.href = '/focus/';
    head.append(el('h2', '', x.title), el('span', 'fw-total', hm(data.week.seconds)), el('small', '', x.today(Math.round(data.today.seconds / 60))), link);
    const courses = new Map((data.courses || []).map(c => [c.id, c.name]));
    const rows = data.week.targets.filter(row => row.kind === 'course');
    const rest = data.week.targets.filter(row => row.kind !== 'course').reduce((sum, row) => sum + row.seconds, 0);
    const most = Math.max(1, ...rows.map(r => r.seconds), rest);
    const list = el('ul', 'fw-list');
    for (const row of rows.slice(0, 8)) {
      const a = el('a'), bar = el('span', 'fw-bar'), fill = el('i');
      a.href = '/focus/?course=' + encodeURIComponent(row.key);
      fill.style.width = Math.round(row.seconds / most * 100) + '%'; bar.append(fill);
      a.append(el('span', '', courses.get(row.key) || row.label || x.focus), el('span', '', hm(row.seconds)), bar);
      const li = el('li'); li.append(a); list.append(li);
    }
    if (rest) {
      const a = el('a'), bar = el('span', 'fw-bar'), fill = el('i');
      a.href = '/focus/'; fill.style.width = Math.round(rest / most * 100) + '%'; bar.append(fill);
      a.append(el('span', '', x.other), el('span', '', hm(rest)), bar);
      const li = el('li'); li.append(a); list.append(li);
    }
    box.replaceChildren(head, data.week.seconds ? list : el('p', 'fw-empty', x.none));
  }
  async function load() {
    if (!studyPage() || Date.now() - loadedAt < 60_000) return render();
    loadedAt = Date.now();
    try {
      const r = await fetch('/api/hub/focus', {cache: 'no-store', credentials: 'same-origin'});
      data = r.ok ? await r.json() : null;
    } catch { data = null; }
    render();
  }
  document.addEventListener('garyhub:language', () => { if (box) box.setAttribute('aria-label', t().title); render(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
  // Study Hub switches between Study and Grades without reloading.
  addEventListener('popstate', () => setTimeout(load, 0));
  document.addEventListener('click', event => { if (event.target.closest?.('a[data-view]')) setTimeout(load, 50); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', load); else load();
})();
