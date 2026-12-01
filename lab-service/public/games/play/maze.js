/* GaryHub Games (v2.4.5.0): 双人迷宫 / Maze Duo in a live room. The guide sees the whole maze and talks; the runner
   moves with the arrow keys (or the pad) and only sees a few cells around them — the server sends each role only what
   it may see. The runner's page remembers the cells it has passed. Quick calls, short messages and up to three beacons. */
(() => {
  'use strict';
  const G = window.Games, {t, el} = G;
  const CALL_TEXT = {up: ['↑ 往上', '↑ Up'], down: ['↓ 往下', '↓ Down'], left: ['← 往左', '← Left'], right: ['→ 往右', '→ Right'], stop: ['停！', 'Stop!'], back: ['回头', 'Go back'],
    go: ['走！', 'Go!'], wait: ['等一下', 'Wait'], danger: ['小心影子', 'Shadow!'], nice: ['漂亮', 'Nice'], where: ['我在哪？', 'Where am I?'], ok: ['收到', 'OK']};
  const GUIDE_CALLS = ['up', 'down', 'left', 'right', 'stop', 'back', 'go', 'wait', 'danger', 'nice'], RUNNER_CALLS = ['where', 'ok', 'wait', 'stop'];
  const KEYS = {ArrowUp: 'n', ArrowDown: 's', ArrowLeft: 'w', ArrowRight: 'e', w: 'n', s: 's', a: 'w', d: 'e', W: 'n', S: 's', A: 'w', D: 'e'};
  let frame = null, view = null, api = null, canvas = null, seen = new Map(), seenKey = '', raf = 0, shown = null, bubbles = [], held = [], tap = 0, q = 0, lastSent = '', lastPx = 360;

  const fmt = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const callText = c => CALL_TEXT[c] ? t(...CALL_TEXT[c]) : c;
  function summary(result) {
    if (!result) return '';
    if (result.result === 'clear') return t('第 ' + result.level + ' 关 ' + '★'.repeat(result.stars), 'Level ' + result.level + ' ' + '★'.repeat(result.stars));
    return t('第 ' + result.level + ' 关未完成', 'Level ' + result.level + ' not cleared');
  }
  const role = v => v.state?.role;

  // ---- Input (runner) ------------------------------------------------------------------------------------------
  function send() {
    if (!api || role(view) !== 'runner') return;
    const dir = held.length ? held[held.length - 1] : null, key = dir + ':' + tap;
    if (key === lastSent) return;
    lastSent = key;
    api.input({dir, tap, last: held.length ? null : lastDir}, ++q);
  }
  let lastDir = null;
  function press(dir) { if (!held.includes(dir)) { held.push(dir); lastDir = dir; tap++; send(); } }
  function release(dir) { held = held.filter(d => d !== dir); send(); }
  document.addEventListener('keydown', event => {
    if (!view || view.game !== 'maze' || role(view) !== 'runner' || view.status !== 'playing' || event.repeat) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) return;
    const dir = KEYS[event.key];
    if (!dir) return;
    event.preventDefault(); press(dir);
  });
  document.addEventListener('keyup', event => { const dir = KEYS[event.key]; if (dir && held.includes(dir)) release(dir); });
  addEventListener('blur', () => { if (held.length) { held = []; send(); } });
  function pad() {
    const box = el('div', {class: 'mz-pad', 'aria-label': t('方向键', 'Direction pad')});
    for (const [dir, label, area] of [['n', '▲', 'u'], ['w', '◀', 'l'], ['e', '▶', 'r'], ['s', '▼', 'd']]) {
      const b = el('button', {class: 'mz-key ' + area, type: 'button', text: label, 'aria-label': {n: t('上', 'Up'), s: t('下', 'Down'), w: t('左', 'Left'), e: t('右', 'Right')}[dir]});
      b.addEventListener('pointerdown', event => { event.preventDefault(); b.setPointerCapture?.(event.pointerId); press(dir); });
      for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(name, () => release(dir));
      box.append(b);
    }
    return box;
  }

  // ---- Drawing ---------------------------------------------------------------------------------------------------
  const COLORS = () => {
    const dark = document.documentElement.dataset.ghTheme !== 'light';
    return dark ? {floor: '#1b1440', fog: '#0c0920', memory: '#241c52', wall: '#a98bff', runner: '#f6c86e', guard: '#ff6b8b', exit: '#7fe3c4', key: '#f6c86e', mark: '#36d6e7', text: '#fff8e6'}
      : {floor: '#f4efe2', fog: '#d9d2c2', memory: '#ebe3d0', wall: '#5b44c4', runner: '#d99a2b', guard: '#d94b6a', exit: '#2f9e7d', key: '#c98a1c', mark: '#1f9fb0', text: '#2b1a00'};
  };
  function drawCell(ctx, mask, x, y, size, color) {
    ctx.beginPath();
    if (!(mask & 1)) { ctx.moveTo(x, y); ctx.lineTo(x + size, y); }
    if (!(mask & 2)) { ctx.moveTo(x + size, y); ctx.lineTo(x + size, y + size); }
    if (!(mask & 4)) { ctx.moveTo(x, y + size); ctx.lineTo(x + size, y + size); }
    if (!(mask & 8)) { ctx.moveTo(x, y); ctx.lineTo(x, y + size); }
    ctx.strokeStyle = color; ctx.stroke();
  }
  function icon(ctx, kind, cx, cy, size, c, now) {
    ctx.save();
    if (kind === 'exit') {
      ctx.fillStyle = c.exit; ctx.globalAlpha = 0.9;
      ctx.fillRect(cx - size * 0.28, cy - size * 0.34, size * 0.56, size * 0.68);
      ctx.fillStyle = c.floor; ctx.beginPath(); ctx.arc(cx + size * 0.14, cy, size * 0.05, 0, 7); ctx.fill();
      if (view.state.needsKey && !frame?.k) { ctx.strokeStyle = c.guard; ctx.lineWidth = size * 0.08; ctx.beginPath(); ctx.moveTo(cx - size * 0.3, cy - size * 0.3); ctx.lineTo(cx + size * 0.3, cy + size * 0.3); ctx.stroke(); }
    } else if (kind === 'key') {
      ctx.strokeStyle = c.key; ctx.lineWidth = size * 0.09;
      ctx.beginPath(); ctx.arc(cx - size * 0.12, cy, size * 0.14, 0, 7); ctx.moveTo(cx + 0.02 * size, cy); ctx.lineTo(cx + size * 0.32, cy); ctx.lineTo(cx + size * 0.32, cy + size * 0.12); ctx.stroke();
    } else if (kind === 'guard') {
      const wobble = Math.sin(now / 180 + cx) * size * 0.04;
      ctx.fillStyle = c.guard; ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.arc(cx, cy - size * 0.05 + wobble, size * 0.3, Math.PI, 0); ctx.lineTo(cx + size * 0.3, cy + size * 0.28); ctx.lineTo(cx - size * 0.3, cy + size * 0.28); ctx.fill();
      ctx.fillStyle = c.floor; ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(cx - size * 0.1, cy - size * 0.06 + wobble, size * 0.05, 0, 7); ctx.arc(cx + size * 0.1, cy - size * 0.06 + wobble, size * 0.05, 0, 7); ctx.fill();
    } else if (kind === 'mark') {
      const pulse = (now % 1400) / 1400;
      ctx.strokeStyle = c.mark; ctx.lineWidth = size * 0.07; ctx.globalAlpha = 1 - pulse * 0.7;
      ctx.beginPath(); ctx.arc(cx, cy, size * (0.18 + pulse * 0.28), 0, 7); ctx.stroke();
    }
    ctx.restore();
  }
  function runnerDot(ctx, cx, cy, size, c, now) {
    ctx.save();
    const blink = frame?.inv && Math.floor(now / 120) % 2;
    ctx.globalAlpha = blink ? 0.35 : 1;
    ctx.shadowColor = c.runner; ctx.shadowBlur = size * 0.5;
    ctx.fillStyle = c.runner; ctx.beginPath(); ctx.arc(cx, cy, size * 0.27, 0, 7); ctx.fill();
    ctx.restore();
  }
  function draw(now) {
    raf = 0;
    if (!canvas || !canvas.isConnected || !view || view.game !== 'maze' || !view.state) return;
    raf = requestAnimationFrame(draw);
    const s = view.state, f = frame || s.frame, c = COLORS(), ctx = canvas.getContext('2d'), W = canvas.width, w = s.w, h = s.h;
    if (!f) return;
    const target = {x: f.x % w, y: Math.floor(f.x / w)};
    if (!shown || Math.abs(shown.x - target.x) + Math.abs(shown.y - target.y) > 2) shown = {...target};
    shown.x += (target.x - shown.x) * 0.35; shown.y += (target.y - shown.y) * 0.35;
    ctx.clearRect(0, 0, W, W);
    if (s.role === 'guide') {
      const size = W / Math.max(w, h), ox = (W - size * w) / 2, oy = (W - size * h) / 2;
      ctx.fillStyle = c.floor; ctx.fillRect(ox, oy, size * w, size * h);
      ctx.lineWidth = Math.max(2, size * 0.09); ctx.lineCap = 'round';
      for (let cell = 0; cell < w * h; cell++) drawCell(ctx, parseInt(s.maze[cell], 16), ox + (cell % w) * size, oy + Math.floor(cell / w) * size, size, c.wall);
      const centre = cell => [ox + (cell % w + 0.5) * size, oy + (Math.floor(cell / w) + 0.5) * size];
      icon(ctx, 'exit', ...centre(s.exit), size, c, now);
      if (s.key >= 0 && !f.k) icon(ctx, 'key', ...centre(s.key), size, c, now);
      for (const m of f.mk || []) icon(ctx, 'mark', ...centre(m), size, c, now);
      for (const g of f.g || []) icon(ctx, 'guard', ...centre(g), size, c, now);
      runnerDot(ctx, ox + (shown.x + 0.5) * size, oy + (shown.y + 0.5) * size, size, c, now);
      canvas.dataset.cell = JSON.stringify({ox, oy, size});
      return;
    }
    // Runner: the remembered cells dimly, the cells in sight brightly, centred on the runner.
    const R = s.vision, span = R * 2 + 3, size = W / span, cx = W / 2, cy = W / 2;
    const key = view.code + ':' + view.matches;
    if (seenKey !== key) { seen = new Map(); seenKey = key; }
    const x0 = f.x % w, y0 = Math.floor(f.x / w), sight = new Set();
    if (f.v) {
      let i = 0;
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++, i++) {
        const ch = f.v[i];
        if (ch === '#') continue;
        const cell = (y0 + dy) * w + x0 + dx;
        seen.set(cell, parseInt(ch, 16)); sight.add(cell);
      }
    }
    ctx.fillStyle = c.fog; ctx.fillRect(0, 0, W, W);
    ctx.lineWidth = Math.max(2, size * 0.09); ctx.lineCap = 'round';
    const pos = cell => [cx + ((cell % w) - shown.x - 0.5) * size, cy + (Math.floor(cell / w) - shown.y - 0.5) * size];
    for (const [cell, m] of seen) {
      const [x, y] = pos(cell);
      if (x < -size || y < -size || x > W || y > W) continue;
      ctx.fillStyle = sight.has(cell) ? c.floor : c.memory; ctx.fillRect(x, y, size + 0.5, size + 0.5);
      ctx.globalAlpha = sight.has(cell) ? 1 : 0.45; drawCell(ctx, m, x, y, size, c.wall); ctx.globalAlpha = 1;
    }
    const middle = cell => { const [x, y] = pos(cell); return [x + size / 2, y + size / 2]; };
    if (f.it?.exit != null) icon(ctx, 'exit', ...middle(f.it.exit), size, c, now);
    if (f.it?.key != null) icon(ctx, 'key', ...middle(f.it.key), size, c, now);
    for (const g of f.g || []) icon(ctx, 'guard', ...middle(g), size, c, now);
    // Beacons: drawn where they are when close, otherwise an arrow at the edge points the way.
    for (const m of f.mk || []) {
      const [mx, my] = middle(m);
      if (mx > size * 0.5 && my > size * 0.5 && mx < W - size * 0.5 && my < W - size * 0.5) icon(ctx, 'mark', mx, my, size, c, now);
      else {
        const angle = Math.atan2(my - cy, mx - cx), r = W / 2 - size * 0.45;
        ctx.save(); ctx.translate(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r); ctx.rotate(angle);
        ctx.fillStyle = c.mark; ctx.beginPath(); ctx.moveTo(size * 0.3, 0); ctx.lineTo(-size * 0.15, -size * 0.2); ctx.lineTo(-size * 0.15, size * 0.2); ctx.fill(); ctx.restore();
      }
    }
    runnerDot(ctx, cx, cy, size, c, now);
  }
  function startDrawing() { if (!raf) raf = requestAnimationFrame(draw); }

  // ---- Panels ------------------------------------------------------------------------------------------------------
  function hud(s, f) {
    const box = el('div', {class: 'mz-hud'});
    box.append(el('span', {class: 'mz-hearts', 'aria-label': t('剩余生命 ', 'Hearts ') + f.hp, text: '♥'.repeat(Math.max(0, f.hp)) + '♡'.repeat(Math.max(0, 3 - f.hp))}),
      el('span', {class: 'mz-time', dataset: {mzTime: '1'}, text: fmt(f.t)}));
    if (s.needsKey) box.append(el('span', {class: 'pill ' + (f.k ? 'done' : 'off'), text: f.k ? t('已拿到钥匙', 'Key taken') : t('先找钥匙', 'Find the key')}));
    if (s.role === 'guide') box.append(el('span', {class: 'pill', text: t('信标 ' + f.ml, 'Beacons ' + f.ml)}));
    return box;
  }
  function chatPanel(s, v) {
    const box = el('div', {class: 'mz-chat'}), log = el('ol', {class: 'mz-log', 'aria-live': 'polite'});
    for (const line of s.chat.slice(-8)) log.append(el('li', {class: line.s === v.you ? 'me' : ''}, el('b', {text: (line.s === s.guideSeat ? t('导航', 'Guide') : t('探路', 'Runner')) + '：'}), line.text));
    const input = el('input', {class: 'input', maxlength: '60', placeholder: t('说点什么（回车发送）', 'Say something (Enter)'), dataset: {keep: 'mzchat'}, autocomplete: 'off'});
    const form = el('form', {class: 'mz-say', novalidate: true}, input, el('button', {class: 'btn btn-violet btn-sm', type: 'submit', text: t('发送', 'Send')}));
    form.addEventListener('submit', event => { event.preventDefault(); const text = input.value.trim(); if (!text) return; api.act('chat', {text}).then(() => { input.value = ''; input.focus(); }).catch(() => {}); });
    const calls = el('div', {class: 'mz-calls'});
    for (const c of s.role === 'guide' ? GUIDE_CALLS : RUNNER_CALLS) calls.append(el('button', {class: 'chip-btn', type: 'button', text: callText(c), onclick: () => api.say(c)}));
    box.append(calls, log, form);
    return box;
  }
  function bubbleBox() {
    const box = el('div', {class: 'mz-bubbles', 'aria-live': 'assertive'});
    const now = Date.now();
    bubbles = bubbles.filter(b => now - b.at < 3500);
    for (const b of bubbles) box.append(el('span', {class: 'mz-bubble' + (b.mine ? ' mine' : ''), text: b.text}));
    return box;
  }
  function outcome(s, v) {
    const o = s.outcome, clear = o.result === 'clear';
    const reasons = {exit: t('走出了迷宫', 'Out of the maze'), time: t('时间到了', 'Time ran out'), hearts: t('被影子抓住三次', 'Caught by the shadows three times'), left: t('有人离开了房间', 'Someone left the room')};
    const box = el('div', {class: 'result ' + (clear ? 'win' : 'lose')},
      el('div', {class: 'result-emoji', 'aria-hidden': 'true', text: clear ? '🏁' : '🌫️'}),
      el('h2', {text: clear ? t('通关！', 'Cleared!') : t('没能走出去', 'Not this time')}),
      el('p', {class: 'stars', text: clear ? '★'.repeat(o.stars) + '☆'.repeat(3 - o.stars) : ''}),
      el('p', {class: 'hint', text: reasons[o.reason] || ''}),
      el('p', {class: 'hint', text: t('用时 ' + fmt(o.ms) + ' · 走了 ' + o.steps + ' 步（最短 ' + o.route + ' 步） · 剩 ' + o.hearts + ' 颗心',
        'Time ' + fmt(o.ms) + ' · ' + o.steps + ' steps (shortest ' + o.route + ') · ' + o.hearts + ' hearts left')}));
    if (clear) box.append(el('p', {class: 'hint', text: t('★ 走出去　★ 在 ' + fmt(s.par) + ' 内　★ 一颗心都没丢', '★ get out   ★ within ' + fmt(s.par) + '   ★ lose no heart')}));
    if (v.tally?.best) box.append(el('p', {class: 'hint', text: [1, 2, 3].map(l => v.tally.best[l] ? t('第 ' + l + ' 关 ', 'L' + l + ' ') + '★'.repeat(v.tally.best[l].stars) + ' ' + fmt(v.tally.best[l].ms) : null).filter(Boolean).join(' · ')}));
    const actions = el('div', {class: 'actions'});
    if (v.isHost) {
      const again = settings => api.act('rematch', {start: true, settings}).catch(() => {});
      actions.append(el('button', {class: 'btn btn-gold', type: 'button', text: t('再来一次（新迷宫）', 'Again (new maze)'), onclick: () => again({...v.settings})}));
      if (clear && v.settings.level < 3) actions.append(el('button', {class: 'btn btn-violet', type: 'button', text: t('下一关', 'Next level'), onclick: () => again({...v.settings, level: v.settings.level + 1})}));
      actions.append(el('button', {class: 'btn btn-ghost', type: 'button', text: t('交换角色', 'Swap roles'), onclick: () => again({...v.settings, guide: 1 - v.settings.guide})}),
        el('button', {class: 'btn btn-ghost', type: 'button', text: t('回到大厅', 'Back to the lobby'), onclick: () => api.act('rematch').catch(() => {})}));
    } else actions.append(el('span', {class: 'hint', text: t('等房主选择下一局', 'Waiting for the host to choose the next game')}));
    box.append(actions);
    return box;
  }

  function render(stage, v, a) {
    api = a; view = v;
    const s = v.state;
    if (!s || v.you == null) return;
    const f = frame && frame.matchKey === v.code + ':' + v.matches ? frame : s.frame;
    if (s.phase === 'finished' || v.status === 'finished') { stage.append(outcome(s, v)); return; }
    const guide = s.role === 'guide';
    const title = f.p === 'countdown' ? t('准备…', 'Get ready…') : guide ? t('你是导航员：只有你看得到全图', 'You are the guide: only you see the whole maze') : t('你是探路者：只看得到身边几格', 'You are the runner: you only see a few cells around you');
    stage.append(el('div', {class: 'stage-head'},
      el('div', {}, el('p', {class: 'eyebrow', text: t('第 ' + s.level + ' 关', 'Level ' + s.level) + (s.needsKey ? t(' · 需要钥匙', ' · key needed') : '')}), el('h2', {text: title})),
      el('div', {class: 'head-side'}, hud(s, f))));
    const wrap = el('div', {class: 'mz-wrap'}), holder = el('div', {class: 'mz-canvas'});
    canvas = el('canvas', {class: 'mz-board', role: 'img', 'aria-label': guide ? t('迷宫全图', 'The whole maze') : t('你身边的迷宫', 'The maze around you')});
    holder.append(canvas, bubbleBox());
    if (f.p === 'countdown') holder.append(el('div', {class: 'mz-count', text: String(Math.max(1, Math.ceil(f.cd / 1000)))}));
    wrap.append(holder);
    const side = el('div', {class: 'mz-side'});
    if (guide) side.append(el('p', {class: 'hint', text: t('点迷宫里的格子放一个信标（还剩 ' + f.ml + ' 个），探路者会看到指向它的箭头。', 'Tap a cell to drop a beacon (' + f.ml + ' left); the runner sees an arrow pointing to it.')}));
    else side.append(pad(), el('p', {class: 'hint', text: t('方向键 / WASD 移动，按住一直走。', 'Arrow keys / WASD to move; hold to keep going.')}));
    side.append(chatPanel(s, v));
    wrap.append(side);
    stage.append(wrap);
    // Size the canvas to its box (sharp on high-density screens); the last size is used until the box is measured.
    const ratio = Math.min(2, devicePixelRatio || 1), size = px => { canvas.width = canvas.height = Math.round(px * ratio); canvas.style.width = canvas.style.height = px + 'px'; };
    size(lastPx);
    requestAnimationFrame(() => {
      if (!canvas.isConnected) return;
      const px = Math.min(holder.clientWidth || lastPx, 560);
      if (px !== lastPx) { lastPx = px; size(px); }
    });
    if (guide) canvas.addEventListener('click', event => {
      const box = canvas.getBoundingClientRect(), info = JSON.parse(canvas.dataset.cell || 'null');
      if (!info) return;
      const scale = canvas.width / box.width, x = Math.floor(((event.clientX - box.left) * scale - info.ox) / info.size), y = Math.floor(((event.clientY - box.top) * scale - info.oy) / info.size);
      if (x < 0 || y < 0 || x >= s.w || y >= s.h) return;
      api.act('mark', {c: y * s.w + x}).catch(() => {});
    });
    startDrawing();
  }
  // Frames: the latest is drawn; the clock and the hearts follow it without redrawing the page.
  function onFrame(m, a) {
    api = a;
    const v = a.view;
    if (!v || v.game !== 'maze') return;
    const before = frame;
    frame = {...m.d, matchKey: v.code + ':' + v.matches};
    const time = document.querySelector('[data-mz-time]');
    if (time) time.textContent = fmt(frame.t);
    // Phase, hearts, key or beacons changed: redraw the panels once.
    if (!before || before.p !== frame.p || before.hp !== frame.hp || before.k !== frame.k || before.ml !== frame.ml || (frame.p === 'countdown' && Math.ceil(before.cd / 1000) !== Math.ceil(frame.cd / 1000))) a.redraw();
    startDrawing();
  }
  function said(m, a) {
    const v = a.view;
    if (!v || v.game !== 'maze') return;
    const who = m.seat === v.state?.guideSeat ? t('导航', 'Guide') : t('探路', 'Runner');
    bubbles.push({text: who + '：' + callText(m.c), at: Date.now(), mine: m.seat === v.you});
    const box = document.querySelector('.mz-bubbles');
    if (box) box.replaceWith(bubbleBox());
    setTimeout(() => { const node = document.querySelector('.mz-bubbles'); if (node) node.replaceWith(bubbleBox()); }, 3600);
  }

  window.Play.register('maze', {
    render, summary, frame: onFrame, said, ownFooter: true,
    intro: ['两人一组：导航员看得到整张迷宫但不能动，探路者能走却只看得到身边几格。靠快捷提示和聊天走出去。', 'Two players: the guide sees the whole maze but cannot move; the runner moves but only sees a few cells around. Talk your way out.'],
    leaveWarning: () => ['离开会结束这一局。确定离开吗？', 'Leaving ends this run. Leave?'],
    settings: [
      {name: 'level', label: ['关卡', 'Level'], options: [[1, '1 · 小迷宫', '1 · Small maze'], [2, '2 · 钥匙与影子', '2 · Key and a shadow'], [3, '3 · 大迷宫与三个影子', '3 · Big maze, three shadows']]},
      {name: 'guide', label: ['谁来导航', 'Who guides'], options: [[0, '我（房主）', 'Me (the host)'], [1, '另一位', 'The other player']]},
      {name: 'vision', label: ['探路者视野', 'Runner sight'], options: [[2, '标准（5×5）', 'Standard (5×5)'], [3, '宽松（7×7）', 'Easy (7×7)']]}
    ],
    rules: () => [
      ['导航员看得到全图：墙、出口、钥匙和巡逻的影子，但不能移动。', 'The guide sees everything — walls, the exit, the key and the patrolling shadows — but cannot move.'],
      ['探路者用方向键或屏幕上的方向键移动，只看得到身边几格，走过的地方会留在自己的小地图上。', 'The runner moves with the arrow keys or the on-screen pad and only sees a few cells around; places passed stay on their own map.'],
      ['第 2、3 关要先拿到钥匙，出口才会打开。被影子碰到会掉一颗心，并回到起点（拿到钥匙后回到钥匙处）。', 'On levels 2 and 3 the exit opens only with the key. A shadow costs a heart and sends the runner back to the start (or to the key once taken).'],
      ['导航员可以放 3 个信标，探路者会看到指向信标的箭头。', 'The guide may drop three beacons; the runner sees arrows pointing to them.'],
      ['三颗心、限时；星级：走出去、在参考时间内、一颗心都不丢。每次都是新迷宫。', 'Three hearts and a time limit; stars for getting out, beating the par time and losing no heart. Every run is a new maze.'],
      ['有人掉线时暂停，回来后倒数 3 秒继续。', 'If someone drops out the game pauses, and continues after a three-second countdown.']
    ]
  });
})();
