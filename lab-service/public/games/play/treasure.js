/* GaryHub Games (v2.4.3.2): 骰子抢宝箱 / Treasure Dash in a live room. Draws the 7×7 map with Board (board.js): roll, then
   tap a highlighted tile; carry a chest home to open it. Chest contents and other players' traps never reach this page.
   v2.4.3.3: the animation speed control from board.js under the players.
   v2.4.4.3: rooms made with a map (treasure-maps.js) — map cards with thumbnails when creating a room and in the lobby,
   water, bridges, hills, grass and portals, item slots and uses, sword and bow attacks before rolling, discarding, and
   places instead of a round limit. Rooms made before keep the old 7×7 rules and texts.
   v2.4.4.4: picking the walk (tap a tile for a route — round the spikes while carrying — change it tile by tile, tap
   its end to go; any room), where the steps come from, a dialog for an item that does not fit (drop items for it or
   leave it), and robbing someone on your tile before or after rolling. */
(() => {
  'use strict';
  const G = window.Games, {t, el} = G, B = window.Board, TM = window.TreasureMaps, S = TM.ITEMS;
  // The old rules (rooms made without a map).
  const OLD = {boots: ['疾风靴', 'Boots', '👟', '掷骰后使用：这回合多走 3 步', 'After rolling: three more steps this turn'],
    trap: ['暗夹', 'Trap', '🪤', '放在身边一格，只有你看得见；踩到的人掉宝箱并赔你 2 金币', 'Set next to you, seen only by you; whoever steps on it drops their chest and pays you 2 gold'],
    shield: ['护盾', 'Shield', '🛡️', '自动生效：挡住一次抢夺或暗夹', 'Works by itself: stops one robbery or trap'],
    recall: ['回城卷轴', 'Recall', '🌀', '掷骰前使用：立刻回到自己的基地（带着宝箱就直接打开）', 'Before rolling: straight back to your base (a carried chest is opened)']};
  // The new rules: name, icon, how it works (the numbers come from treasure-maps.js).
  const NEW = {
    boots: ['疾风靴', 'Boots', '👟', '掷骰后点一下：这回合多走 ' + S.boots.steps + ' 步', 'After rolling: ' + S.boots.steps + ' more steps this turn'],
    trap: [...OLD.trap.slice(0, 5)],
    shield: ['护盾', 'Shield', '🛡️', '自动：挡一次抢夺、暗夹、射箭或地刺', 'By itself: stops one robbery, trap, arrow or spike'],
    recall: [...OLD.recall.slice(0, 5)],
    knife: ['小刀', 'Knife', '🔪', '自动：拼点时 +' + S.knife.bonus, 'By itself: +' + S.knife.bonus + ' in a duel'],
    sword: ['宝剑', 'Sword', '🗡️', '拼点时 +' + S.sword.bonus + '；掷骰前可抢同一格或旁边一格的人', '+' + S.sword.bonus + ' in a duel; before rolling, rob someone on your tile or next to it'],
    bow: ['弓箭', 'Bow', '🏹', '掷骰前射 ' + S.bow.range + ' 格内的人：对方掷出小于 ' + S.bow.hit + ' 就掉宝箱，没带宝箱就掉一件道具', 'Before rolling, shoot someone within ' + S.bow.range + ' tiles: under ' + S.bow.hit + ' they drop their chest, or else an item'],
    scooter: ['滑板车', 'Scooter', '🛴', '自动：每次掷骰多走 ' + S.scooter.steps + ' 步', 'By itself: ' + S.scooter.steps + ' more steps on every roll'],
    buckler: ['盾牌', 'Buckler', '🥏', '自动：挡住带武器的抢夺和射箭；挡不了暗夹和地刺', 'By itself: stops a robbery with a weapon and an arrow; not traps or spikes'],
    backpack: ['背包', 'Backpack', '🎒', '道具格扩到 ' + S.backpack.capacity + ' 格；不占格，不会被打掉', S.backpack.capacity + ' item slots; takes none and cannot be lost']};
  // Items without a button of their own: they work by themselves, or (sword, bow) through the attack buttons.
  const PASSIVE = new Set(['shield', 'knife', 'scooter', 'buckler', 'backpack', 'sword', 'bow']);
  const CHEST = {wood: ['木箱', 'wooden chest'], silver: ['银箱', 'silver chest'], gold: ['金箱', 'gold chest']};
  const TILE = {'#': 'wall', q: 'quick', x: 'spike', '?': 'itemspot', c: 'spawn', C: 'spawn centre', B: 'base', '.': 'floor', '~': 'water', '=': 'bridge', '^': 'hill', g: 'grass', o: 'portal'};
  const MARK = {q: '≋', x: '▲', '^': '⛰', o: '◎'};
  const GROUND = {'#': ['岩石', 'rock'], q: ['流沙', 'quicksand'], x: ['地刺', 'spikes'], '?': ['道具格', 'item tile'], B: ['基地', 'base'], '~': ['河水', 'water'], '=': ['桥', 'bridge'],
    '^': ['山地（2 步）', 'hill (2 steps)'], g: ['草丛（射不到）', 'grass (out of arrow reach)'], o: ['传送门', 'portal']};
  let ui = null;
  const name = (api, seat) => api.seatName(seat);
  const fresh = s => !!s.mapId;
  const texts = s => fresh(s) ? NEW : OLD;
  const norm = it => typeof it === 'string' ? {id: it, uses: 1} : it;
  const mapName = id => TM.MAPS[id] ? t(...TM.MAPS[id].name) : '';

  // A small picture of a map: one square per tile (for the room cards and the lobby).
  function thumb(id) {
    const rows = TM.MAPS[id].rows, box = el('div', {class: 'tmap-thumb', 'aria-hidden': 'true'});
    box.style.gridTemplateColumns = 'repeat(' + rows.length + ', 1fr)';
    for (const row of rows) for (const k of row) box.append(el('span', {class: 't-' + (TILE[k] || 'floor').split(' ')[0] + (k === 'C' ? ' t-centre' : '')}));
    return box;
  }
  function mapFacts(id) {
    const m = TM.MAPS[id], n = m.rows.length;
    return t(n + '×' + n + ' · 目标 ' + m.goal + ' 金币', n + '×' + n + ' · goal ' + m.goal + ' gold');
  }
  // The create-room form: one card per map, the starter map first and chosen.
  function picker() {
    const box = document.getElementById('tMapPicker');
    if (!box || box.childElementCount) return;
    TM.ORDER.forEach((id, i) => {
      const m = TM.MAPS[id];
      box.append(el('label', {class: 'tmap-card'}, el('input', {type: 'radio', name: 'tmap', value: id, checked: i === 0}), thumb(id),
        el('span', {class: 'tmap-text'}, el('strong', {text: t(...m.name)}), el('span', {class: 'hint', text: mapFacts(id)}), el('small', {text: t(...m.about)}))));
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', picker); else picker();

  function build(v, api) {
    const s = v.state, size = s.size;
    const board = B.grid(size, size, 'treasure-board' + (size > 7 ? ' big' : ''));
    board.root.style.setProperty('--cols', String(size));
    for (let i = 0; i < size * size; i++) {
      const k = s.map[Math.floor(i / size)][i % size], ground = GROUND[k] ? t(...GROUND[k]) : '';
      const cell = el('button', {class: 'tc ' + TILE[k], type: 'button', title: ground || null, 'aria-label': t('第 ', 'Row ') + (Math.floor(i / size) + 1) + t(' 行第 ', ', column ') + (i % size + 1) + t(' 列', '') + (ground ? ' · ' + ground : '')});
      cell.append(el('span', {class: 'tc-mark', text: MARK[k] || ''}), el('span', {class: 'tc-thing'}), el('span', {class: 'tc-step', 'aria-hidden': 'true'}));
      cell.addEventListener('click', () => tap(i));
      board.place(i, Math.floor(i / size), i % size, cell);
    }
    for (const p of s.players) { const base = board.cell(p.base); base.style.setProperty('--seat', B.color(p.seat)); base.classList.add('owned'); }
    const dice = B.dice(1), duel = el('div', {class: 'tr-duel', hidden: true});
    const offer = el('div', {class: 'tr-offer', hidden: true, role: 'dialog', 'aria-label': t('道具格放不下', 'No room for this item')});
    const side = el('div', {class: 'tr-side'});
    const root = el('div', {class: 'treasure' + (size > 7 ? ' wide' : '')}, el('div', {class: 'tr-board-wrap'}, board.root, duel, offer), side);
    return {root, board, dice, duel, offer, side, speed: B.speedControl(), key: '', animSeq: -1, rollSeq: -1, placing: false, api, view: null,
      walk: null, walkKey: '', drop: new Set(), dropKey: null};
  }

  // ---- v2.4.4.4: picking the walk ------------------------------------------------------------------------------------
  // The ground as the rules see it (the server checks the walk again): rock (and on a map water) blocks, a hill costs
  // two steps, a portal leads to the one opposite through the centre, quicksand ends a walk.
  function ground(s) {
    const size = s.size, cells = size * size, v2 = fresh(s), kind = p => s.map[Math.floor(p / size)][p % size];
    const open = p => kind(p) !== '#' && !(v2 && kind(p) === '~');
    return {kind, land: p => v2 && kind(p) === 'o' ? cells - 1 - p : p, cost: p => v2 && kind(p) === '^' ? 2 : 1,
      adjacent(p) { const r = Math.floor(p / size), c = p % size; return [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].filter(([y, x]) => y >= 0 && y < size && x >= 0 && x < size).map(([y, x]) => y * size + x).filter(open); }};
  }
  // Every tile `steps` can reach from `from` without landing on `seen`, each with its best walk: the fewest steps, or
  // with `avoid` (carrying) the fewest spikes first. `start` is where the whole walk began (quicksand may be left there).
  function routes(w, from, steps, avoid, seen, start) {
    const layers = Array.from({length: Math.max(0, steps) + 1}, () => new Map());
    layers[0].set(from, {spikes: 0, back: null});
    for (let used = 0; used < layers.length; used++) for (const [p, here] of layers[used]) {
      if (p !== start && w.kind(p) === 'q') continue;
      for (const n of w.adjacent(p)) {
        const t = w.land(n), next = used + w.cost(n), spikes = here.spikes + (w.kind(n) === 'x' ? 1 : 0);
        if (next >= layers.length || seen.has(t)) continue;
        const was = layers[next].get(t);
        if (!was || spikes < was.spikes) layers[next].set(t, {spikes, back: [p, used, n]});
      }
    }
    const best = new Map();
    for (let used = 0; used < layers.length; used++) for (const [p, at] of layers[used]) { const b = best.get(p); if (!b || (avoid && at.spikes < b.at.spikes)) best.set(p, {used, at}); }
    best.delete(from);
    const walk = to => {
      const b = best.get(to); if (!b) return null;
      const out = [to];
      for (let at = b.at; at.back; ) { const [p, used, n] = at.back; if (n !== out[0]) out.unshift(n); out.unshift(p); at = layers[used].get(p); }
      return out;
    };
    return {best, walk};
  }
  // The walk so far: steps used after each tile, spikes on it, the tiles stood on.
  function walkInfo(s, walk) {
    const w = ground(s), seen = new Set([walk[0]]), at = [0];
    let used = 0, spikes = 0;
    for (let i = 1; i < walk.length; i++) {
      const n = walk[i], t = w.land(n);
      used += w.cost(n); if (w.kind(n) === 'x') spikes++;
      at.push(used);
      if (t !== n) { at.push(used); i++; }
      seen.add(t);
    }
    return {w, used, spikes, seen, at, end: walk[walk.length - 1]};
  }
  // The walk being picked: it starts where you stand and starts over for every new move.
  function picking() {
    const v = ui.view, s = v.state, me = s.players[v.you], key = s.round + ':' + s.turn + ':' + me.pos + ':' + v.matches;
    if (ui.walkKey !== key || !ui.walk) { ui.walkKey = key; ui.walk = [me.pos]; }
    const info = walkInfo(s, ui.walk), next = routes(info.w, info.end, s.steps - info.used, !!me.carry, info.seen, ui.walk[0]);
    return {walk: ui.walk, info, next};
  }
  const go = walk => ui.api.act('move', {path: walk}).catch(() => {});

  function tap(i) {
    const v = ui.view, s = v?.state;
    if (!s || s.turn !== v.you || s.phase === 'finished') return;
    if (ui.placing) { ui.placing = false; ui.api.act('item', {item: 'trap', at: i}).catch(() => {}); return update(); }
    if (s.phase !== 'move') return;
    const {walk, info, next} = picking();
    // The end of the walk: go (your own tile with no walk yet: stay). A tile on the walk: back to it. Another: walk on.
    if (i === info.end) return go(walk);
    if (info.seen.has(i)) { ui.walk = walk.slice(0, walk.indexOf(i) + 1); return update(); }
    const more = next.walk(i);
    if (more) { ui.walk = walk.concat(more.slice(1)); update(); }
  }
  // Where a trap may go: the server lists the spots for new rooms; old rooms work it out here as before.
  function spots(s, pos) {
    if (fresh(s)) return s.spots || [];
    const r = Math.floor(pos / s.size), c = pos % s.size;
    return [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].filter(([y, x]) => y >= 0 && y < s.size && x >= 0 && x < s.size).map(([y, x]) => y * s.size + x)
      .filter(p => !['#', 'B'].includes(s.map[Math.floor(p / s.size)][p % s.size]) && !s.players.some(o => !o.out && o.pos === p));
  }
  const onBoard = p => !p.out && p.place == null;

  // Everything on the map: chests, items, my traps, highlights, then tokens (the walk of the last move first).
  function paint() {
    const v = ui.view, s = v.state, me = v.you, mine = s.turn === me && s.phase !== 'finished';
    const chests = new Map(s.chests.map(c => [c.pos, c.type])), items = new Set(s.items), traps = new Set(s.traps);
    // Moving: the walk so far (numbered by steps used) and the tiles it can go on to.
    const pick = !ui.placing && mine && s.phase === 'move' && s.players[me].place == null ? picking() : null;
    const onWalk = new Map(pick && pick.walk.length > 1 ? pick.walk.map((p, k) => [p, pick.info.at[k]]) : []);
    const targets = new Set(ui.placing ? spots(s, s.players[me].pos) : pick ? pick.next.best.keys() : []);
    for (const [i, cell] of ui.board.cells()) {
      const thing = cell.querySelector('.tc-thing'), chest = chests.get(i), step = cell.querySelector('.tc-step');
      thing.textContent = chest ? '🧰' : items.has(i) ? '❔' : traps.has(i) ? '🪤' : '';
      thing.className = 'tc-thing' + (chest ? ' chest ' + chest : items.has(i) ? ' item' : traps.has(i) ? ' trap' : '');
      cell.classList.toggle('target', targets.has(i));
      cell.classList.toggle('placing', ui.placing && targets.has(i));
      cell.classList.toggle('route', onWalk.has(i));
      cell.classList.toggle('route-end', !!pick && pick.walk.length > 1 && i === pick.info.end);
      if (step) step.textContent = onWalk.has(i) && onWalk.get(i) ? String(onWalk.get(i)) : '';
      // Your own tile and the walk's tiles stay tappable (stay, go, step back).
      cell.disabled = !(targets.has(i) || (pick && pick.info.seen.has(i)));
    }
    const here = new Map();
    for (const p of s.players) { if (!onBoard(p)) { ui.board.remove(p.seat); continue; } const list = here.get(p.pos) || []; list.push(p.seat); here.set(p.pos, list); }
    for (const p of s.players) {
      if (!onBoard(p)) continue;
      const token = ui.board.token(p.seat, String(p.seat + 1));
      token.classList.toggle('carry', !!p.carry); token.classList.toggle('turn', p.seat === s.turn && s.phase !== 'finished');
      token.title = name(ui.api, p.seat);
      if (!ui.board.busy(p.seat)) { const list = here.get(p.pos); ui.board.put(p.seat, p.pos, list.indexOf(p.seat), list.length); }
    }
  }
  function flash(...children) {
    ui.duel.hidden = false;
    ui.duel.replaceChildren(...children);
    clearTimeout(ui.flashTimer);
    ui.flashTimer = setTimeout(() => { ui.duel.hidden = true; }, 2600);
  }
  async function animate() {
    const s = ui.view.state, last = s.last;
    if (s.phase === 'move' && s.roll && ui.rollSeq !== s.seq) { ui.rollSeq = s.seq; ui.dice.roll([s.roll]); }
    if (!last || last.seq <= ui.animSeq) return;
    const first = ui.animSeq < 0;
    ui.animSeq = last.seq;
    if (first) return;
    if (last.roll) ui.dice.set([last.roll]);
    await ui.board.walk(last.seat, last.teleport ? [last.path[0], last.path.at(-1)] : last.path, last.teleport ? 300 : 170);
    if (last.duel) {
      const d = last.duel, plus = n => n ? ' +' + n : '';
      flash(el('strong', {text: d.grab ? t('宝剑抢夺！', 'Sword robbery!') : t('抢夺！', 'Robbery!')}),
        el('span', {text: name(ui.api, last.seat) + ' 🎲' + d.a + plus(d.ab) + '  vs  ' + name(ui.api, d.rival) + ' 🎲' + d.d + plus(d.db) + (d.bonus ? t('（基地 +1）', ' (base +1)') : '')}),
        el('span', {class: d.won && !['shield', 'buckler'].includes(d.took) ? 'win' : 'lose', text: !d.won ? t('抢夺失败', 'Failed') : d.took === 'buckler' ? t('被盾牌挡住', 'Stopped by a buckler') : d.took === 'shield' ? t('被护盾挡住', 'Stopped by a shield') : t('抢夺成功', 'Success')}));
    }
    if (last.shot) {
      const x = last.shot;
      flash(el('strong', {text: t('射箭！', 'Arrow!')}),
        el('span', {text: name(ui.api, x.rival) + t(' 掷出 ', ' rolled ') + x.roll + (x.hit ? t('：射中了', ': hit') : t('：没射中', ': missed'))}),
        el('span', {class: x.hit && ['chest', 'item'].includes(x.lost) ? 'win' : 'lose', text: shotText(x.lost) || t('躲开了', 'Dodged')}));
    }
    paint();
  }
  const shotText = lost => ({chest: t('宝箱掉到旁边', 'the chest fell next to them'), item: t('掉了一件道具', 'lost an item'), shield: t('被护盾挡住', 'stopped by a shield'),
    buckler: t('被盾牌挡住', 'stopped by a buckler'), nothing: t('身上没有可掉的东西', 'had nothing to drop')})[lost] || '';

  function line(api, s, e) {
    const who = name(api, e.seat), ITEMS = texts(s);
    switch (e.kind) {
      case 'roll': {
        const cut = e.carry && e.roll + (e.scooter ? 3 : 0) > e.steps;
        return t(who + ' 掷出 ' + e.roll + (e.scooter ? '（滑板车 +3）' : '') + (e.carry ? (cut ? '（带宝箱 −1）' : '（带宝箱，至少走 1 步）') : '') + '，可走 ' + e.steps + ' 步',
          who + ' rolled ' + e.roll + (e.scooter ? ' (scooter +3)' : '') + (e.carry ? (cut ? ' (chest −1)' : ' (chest, one step at least)') : '') + ': ' + e.steps + ' steps');
      }
      case 'offer': return t(who + ' 找到一个道具，但道具格放不下', who + ' found an item with no room for it');
      case 'swap': return t(who + ' 丢掉 ' + e.dropped + ' 件道具，换上了新道具', who + ' dropped ' + e.dropped + ' item' + (e.dropped === 1 ? '' : 's') + ' for the new one');
      case 'pass': return t(who + ' 没要这个道具', who + ' left the item');
      case 'pick': return t(who + ' 捡到' + CHEST[e.type][0], who + ' picked up a ' + CHEST[e.type][1]);
      case 'bank': return t(who + ' 打开' + CHEST[e.type][0] + '：+' + e.value + ' 金币', who + ' opened a ' + CHEST[e.type][1] + ': +' + e.value + ' gold');
      case 'duel': {
        const rival = name(api, e.rival), took = e.took === 'chest' ? t('抢到宝箱', 'took the chest') : e.took === 'shield' ? t('被护盾挡住', 'stopped by a shield') : e.took === 'buckler' ? t('被盾牌挡住', 'stopped by a buckler')
          : e.took > 0 ? t('抢到 ' + e.took + ' 金币', 'took ' + e.took + ' gold') : e.took < 0 ? t('失败，赔 1 金币', 'failed, paid 1 gold') : t('失败', 'failed');
        const a = e.a + (e.ab ? '+' + e.ab : ''), d = e.d + (e.db ? '+' + e.db : '') + (e.bonus ? '+1' : '');
        return t(who + (e.grab ? ' 用宝剑抢 ' : ' 抢 ') + rival + '：' + a + ' 对 ' + d + '，' + took, who + (e.grab ? ' robbed ' : ' robbed ') + rival + (e.grab ? ' with a sword' : '') + ': ' + a + ' vs ' + d + ', ' + took);
      }
      case 'spike': return e.blocked ? t(who + ' 的护盾挡住了地刺', who + "'s shield kept the chest on the spikes") : t(who + ' 踩到尖刺，宝箱掉了', who + ' hit the spikes and dropped the chest');
      case 'trap': return e.blocked ? t(who + ' 的护盾挡住了一个暗夹', who + "'s shield stopped a trap") : t(who + ' 踩到 ' + name(api, e.owner) + ' 的暗夹，赔 ' + e.paid + ' 金币', who + ' stepped on ' + name(api, e.owner) + "'s trap and paid " + e.paid + ' gold');
      case 'shot': return t(who + ' 向 ' + name(api, e.rival) + ' 射箭：' + e.roll + ' 点，' + (e.hit ? shotText(e.lost) : '没射中'), who + ' shot at ' + name(api, e.rival) + ': ' + e.roll + ', ' + (e.hit ? shotText(e.lost) : 'missed'));
      case 'item': return t(who + ' 得到一个道具', who + ' found an item');
      case 'full': return t(who + ' 的道具格满了，没拿到道具', who + "'s item slots are full: no item");
      case 'discard': return t(who + ' 丢掉了一个道具', who + ' threw an item away');
      case 'use': return e.item === 'trap' ? t(who + ' 悄悄放下一个暗夹', who + ' set a hidden trap') : t(who + ' 使用了' + ITEMS[e.item][0], who + ' used ' + ITEMS[e.item][1]);
      case 'place': return t(who + ' 拿到 ' + e.gold + ' 金币，获得第 ' + e.place + ' 名', who + ' reached ' + e.gold + ' gold: place ' + e.place);
      case 'left': return t(who + ' 离开了', who + ' left');
      default: return '';
    }
  }
  const placeText = n => t('第 ' + n + ' 名', ['1st', '2nd', '3rd', '4th'][n - 1] || n + 'th');
  // v2.4.4.4: where this move's steps come from (the latest roll of the player whose turn it is).
  function stepsText(s) {
    const e = s.log.slice().reverse().find(x => x.kind === 'roll' && x.seat === s.turn);
    if (!e || e.roll !== s.roll) return '';
    const scooter = e.scooter ? 3 : 0, cut = e.roll + scooter - e.steps, carry = e.carry || cut > 0;
    const zh = ['掷出 ' + e.roll], en = ['rolled ' + e.roll];
    if (scooter) { zh.push('滑板车 +3'); en.push('scooter +3'); }
    if (carry) { zh.push(cut > 0 ? '带宝箱 −1' : '带宝箱（至少走 1 步）'); en.push(cut > 0 ? 'chest −1' : 'chest (one step at least)'); }
    if (s.boots && fresh(s)) { zh.push('疾风靴 +' + S.boots.steps); en.push('boots +' + S.boots.steps); } else if (s.boots) { zh.push('疾风靴 +3'); en.push('boots +3'); }
    return t(zh.join(' · ') + ' → ' + s.steps + ' 步', en.join(' · ') + ' → ' + s.steps + ' steps');
  }

  // v2.4.4.4: the item that did not fit. Built once per offer; ticking items only updates the count and the button.
  function offerBox() {
    const v = ui.view, s = v.state, box = ui.offer, show = fresh(s) && s.phase === 'offer' && s.turn === v.you && !!s.offer;
    box.hidden = !show;
    if (!show) { ui.dropKey = null; box.replaceChildren(); return; }
    const player = s.players[v.you], items = player.items.map(norm), it = s.offer, spec = S[it.id], cap = s.slots[1], key = s.seq + ':' + it.id;
    const count = el('p', {class: 'tr-offer-count'}), take = el('button', {class: 'btn btn-gold btn-sm', type: 'button', text: t('丢掉勾选的，换上它', 'Drop the ticked ones and take it'),
      onclick: () => ui.api.act('swap', {drop: [...ui.drop].sort((a, b) => a - b)}).catch(() => {})});
    const refresh = () => {
      const used = items.reduce((n, x, i) => n + (ui.drop.has(i) ? 0 : S[x.id].slots), 0) + spec.slots, fits = used <= cap;
      count.textContent = t('换上后道具格 ' + used + ' / ' + cap + (fits ? '' : '，还要再腾 ' + (used - cap) + ' 格'), 'After the swap: ' + used + ' / ' + cap + ' slots' + (fits ? '' : ', ' + (used - cap) + ' more to free'));
      count.classList.toggle('short', !fits); take.disabled = !fits;
    };
    if (ui.dropKey === key) return;
    ui.dropKey = key; ui.drop = new Set();
    const [zh, en, icon, tipZh, tipEn] = NEW[it.id], list = el('div', {class: 'tr-offer-list'});
    items.forEach((x, i) => {
      const [xz, xe, xi] = NEW[x.id], locked = x.id === 'backpack';
      list.append(el('label', {class: 'tr-offer-item' + (locked ? ' locked' : '')},
        el('input', {type: 'checkbox', disabled: locked, onchange: e => { if (e.target.checked) ui.drop.add(i); else ui.drop.delete(i); refresh(); }}),
        el('span', {class: 'icon', 'aria-hidden': 'true', text: xi}),
        el('span', {text: t(xz, xe) + (S[x.id].uses > 1 ? t(' · 剩 ' + x.uses + ' 次', ' · ' + x.uses + ' uses') : '') + (S[x.id].slots ? t(' · 占 ' + S[x.id].slots + ' 格', ' · ' + S[x.id].slots + ' slots') : t(' · 不能丢', ' · stays'))})));
    });
    box.replaceChildren(
      el('strong', {class: 'tr-offer-title', text: t('道具格放不下了', 'No room for this item')}),
      el('div', {class: 'tr-offer-new'}, el('span', {class: 'icon', 'aria-hidden': 'true', text: icon}),
        el('div', {}, el('b', {text: t(zh, en)}), el('small', {text: t('占 ' + spec.slots + ' 格 · ' + it.uses + ' 次', spec.slots + ' slots · ' + it.uses + ' uses')}), el('small', {text: t(tipZh, tipEn)}))),
      el('p', {class: 'hint', text: t('勾选要丢掉的道具腾出位置换上它，或者不要这个道具。', 'Tick items to drop and take this one, or leave it.')}),
      list, count,
      el('div', {class: 'actions'}, take, el('button', {class: 'btn btn-ghost btn-sm', type: 'button', text: t('不要了', 'Leave it'), onclick: () => ui.api.act('pass').catch(() => {})})));
    refresh();
  }

  function itemButton(s, player, it, mine) {
    const ITEMS = texts(s), [zh, en, icon, tipZh, tipEn] = ITEMS[it.id], v2 = fresh(s);
    const usable = mine && ((it.id === 'recall' && s.phase === 'roll') || (it.id === 'boots' && s.phase === 'move' && !s.boots) || (it.id === 'trap' && spots(s, player.pos).length));
    const label = el('span', {text: t(zh, en)});
    if (v2 && S[it.id].uses > 1) label.append(el('span', {class: 'uses', title: t('剩余次数', 'Uses left'), text: ' ' + '●'.repeat(it.uses) + '○'.repeat(Math.max(0, S[it.id].uses - it.uses))}));
    if (v2) label.append(el('span', {class: 'slots', text: S[it.id].slots ? t(' · 占 ' + S[it.id].slots + ' 格', ' · ' + S[it.id].slots + ' slot' + (S[it.id].slots > 1 ? 's' : '')) : ''}));
    const button = el('button', {class: 'tr-item' + (PASSIVE.has(it.id) ? ' passive' : ''), type: 'button', disabled: !usable, title: t(tipZh, tipEn), onclick: () => {
      if (it.id === 'trap') { ui.placing = !ui.placing; return update(); }
      ui.api.act('item', {item: it.id}).catch(() => {});
    }}, el('span', {class: 'icon', text: icon}), label, el('small', {text: t(tipZh, tipEn)}));
    if (!v2 || !mine || it.id === 'backpack' || !['roll', 'move'].includes(s.phase)) return button;
    const toss = el('button', {class: 'chip-btn tr-toss', type: 'button', 'aria-label': t('丢掉' + zh, 'Throw away the ' + en), text: '✕',
      onclick: () => { if (confirm(t('丢掉' + zh + '？', 'Throw away the ' + en + '?'))) ui.api.act('discard', {item: it.id}).catch(() => {}); }});
    return el('div', {class: 'tr-item-row'}, button, toss);
  }

  function panel() {
    const v = ui.view, s = v.state, api = ui.api, me = v.you, player = s.players[me], mine = s.turn === me && s.phase !== 'finished', v2 = fresh(s);
    const side = ui.side;
    side.replaceChildren();
    if (s.phase === 'finished') side.append(result(v));
    else {
      const where = v2 ? mapName(s.mapId) + t(' · 第 ' + s.round + ' 回合 · 目标 ' + s.goal + ' 金币', ' · round ' + s.round + ' · goal ' + s.goal + ' gold')
        : t('第 ' + s.round + ' / ' + s.maxRounds + ' 回合 · 目标 ' + s.goal + ' 金币', 'Round ' + s.round + ' / ' + s.maxRounds + ' · goal ' + s.goal + ' gold');
      const title = player.place != null ? t('你获得' + placeText(player.place) + '！其他人还在争名次', 'You took ' + placeText(player.place) + '! The others play on')
        : s.phase === 'offer' ? (mine ? t('道具格放不下：换上还是不要？', 'No room: swap it in or leave it?') : t(name(api, s.turn) + ' 正在挑选道具', name(api, s.turn) + ' is choosing an item'))
        : mine ? (s.phase === 'roll' ? t('轮到你：掷骰子', 'Your turn: roll') : t('选路线（最多 ' + s.steps + ' 步）', 'Pick a walk (up to ' + s.steps + ' steps)')) : t('轮到 ' + name(api, s.turn), name(api, s.turn) + "'s turn");
      const head = el('div', {}, el('p', {class: 'eyebrow', text: where}), el('h2', {text: title}));
      if (s.phase === 'move') { const why = stepsText(s); if (why) head.append(el('p', {class: 'hint tr-why', text: why})); }
      side.append(el('div', {class: 'tr-head'}, head, api.clock()), el('div', {class: 'tr-dice'}, ui.dice.root));
      const actions = el('div', {class: 'actions'});
      if (mine && s.phase === 'roll') actions.append(el('button', {class: 'btn btn-gold', type: 'button', text: t('掷骰子', 'Roll'), onclick: () => api.act('roll').catch(() => {})}));
      if (mine && s.phase === 'move' && !ui.placing) {
        // The walk being picked: how far it goes, spikes on it while carrying, go / start over / stay.
        const {walk, info} = picking(), drawn = walk.length > 1;
        actions.append(el('button', {class: 'btn btn-gold btn-sm', type: 'button', disabled: !drawn, text: t('走这条路', 'Go this way'), onclick: () => go(walk)}));
        if (drawn) actions.append(el('button', {class: 'btn btn-ghost btn-sm', type: 'button', text: t('重选路线', 'Start over'), onclick: () => { ui.walk = [walk[0]]; update(); }}));
        actions.append(el('button', {class: 'btn btn-ghost btn-sm', type: 'button', text: t('原地不动', 'Stay here'), onclick: () => go([player.pos])}));
        side.append(el('p', {class: 'hint tr-walk', text: drawn
          ? t('路线已用 ' + info.used + ' / ' + s.steps + ' 步', 'Walk: ' + info.used + ' / ' + s.steps + ' steps') + (player.carry ? (info.spikes ? t(' · 会经过 ' + info.spikes + ' 个地刺', ' · crosses ' + info.spikes + ' spikes') : t(' · 不经过地刺', ' · no spikes')) : '') + t('。再点终点或“走这条路”出发，点路线上的格子可以退回。', '. Tap its end or “Go this way”; tap a tile on it to step back.')
          : t('点发光的格子画路线' + (player.carry ? '（带着宝箱会尽量绕开地刺）' : '') + '，可以接着点下一段来改路线。', 'Tap a glowing tile for a walk' + (player.carry ? ' (with a chest it goes round spikes when it can)' : '') + '; tap more tiles to change it.')}));
      }
      if (ui.placing) actions.append(el('span', {class: 'hint', text: t('点一个发光的格子放暗夹', 'Tap a glowing tile for the trap')}), el('button', {class: 'btn btn-ghost btn-sm', type: 'button', text: t('取消', 'Cancel'), onclick: () => { ui.placing = false; update(); }}));
      side.append(actions);
      // New rules: sword and bow targets before rolling; v2.4.4.4: someone on your tile, before or after rolling.
      const rob = v2 && mine ? s.rob || [] : [];
      if (v2 && mine && !s.attacked && (rob.length || (s.phase === 'roll' && (s.targets.sword.length || s.targets.bow.length)))) {
        const aim = el('div', {class: 'actions tr-aim'});
        for (const seat of rob) aim.append(el('button', {class: 'btn btn-violet btn-sm', type: 'button', text: '✊ ' + t('抢 ' + name(api, seat) + (s.players[seat].carry ? ' 的宝箱' : ''), 'Rob ' + name(api, seat)), onclick: () => api.act('attack', {with: 'hand', seat}).catch(() => {})}));
        if (s.phase === 'roll') {
          for (const seat of s.targets.sword) aim.append(el('button', {class: 'btn btn-violet btn-sm', type: 'button', text: '🗡️ ' + t('抢 ' + name(api, seat), 'Rob ' + name(api, seat)), onclick: () => api.act('attack', {with: 'sword', seat}).catch(() => {})}));
          for (const seat of s.targets.bow) aim.append(el('button', {class: 'btn btn-violet btn-sm', type: 'button', text: '🏹 ' + t('射 ' + name(api, seat), 'Shoot ' + name(api, seat)), onclick: () => api.act('attack', {with: 'bow', seat}).catch(() => {})}));
        }
        side.append(el('p', {class: 'hint', text: s.phase === 'roll' ? t('这回合可以攻击一次：', 'One attack this turn:') : t('走之前还可以抢同一格的人（这回合只能攻击一次）：', 'Before walking you may still rob someone on your tile (one attack a turn):')}), aim);
      }
      // My items.
      const items = Array.isArray(player.items) ? player.items.map(norm) : [];
      if (items.length || (v2 && player.place == null)) {
        const box = el('div', {class: 'tr-items'}, el('h3', {text: t('我的道具', 'My items') + (v2 && s.slots ? t('（道具格 ' + s.slots[0] + ' / ' + s.slots[1] + '）', ' (' + s.slots[0] + ' / ' + s.slots[1] + ' slots)') : '')}));
        if (!items.length) box.append(el('p', {class: 'hint', text: t('踩到“？”格可以拿道具。', 'Step on a “?” tile for an item.')}));
        for (const it of items) box.append(itemButton(s, player, it, mine));
        side.append(box);
      }
    }
    // Players.
    const list = el('ol', {class: 'tr-players'});
    for (const p of s.players) {
      const seat = v.seats[p.seat];
      list.append(el('li', {class: (p.seat === s.turn && s.phase !== 'finished' ? 'turn ' : '') + (p.out ? 'out' : '') + (p.place != null ? ' placed' : '')},
        el('span', {class: 'dot', 'aria-hidden': 'true'}), el('strong', {text: name(api, p.seat) + (p.seat === me ? t('（你）', ' (you)') : '')}),
        el('span', {class: 'gold', text: '🪙 ' + p.gold}), el('span', {class: 'hint', text: t('已开 ' + p.banked + ' 箱', p.banked + ' opened')}),
        p.place != null ? el('span', {class: 'pill me', text: '🏅 ' + placeText(p.place)}) : null,
        p.carry ? el('span', {class: 'pill me', text: '🧰 ' + t(CHEST[p.carry][0], CHEST[p.carry][1])}) : null,
        el('span', {class: 'hint', text: Array.isArray(p.items) ? p.items.map(i => texts(s)[norm(i).id][2]).join(' ') : p.items ? t(p.items + ' 个道具', p.items + ' items') : ''}),
        seat?.auto ? el('span', {class: 'pill off', text: t('托管', 'Auto')}) : null, p.out ? el('span', {class: 'pill off', text: t('已离开', 'Left')}) : null));
      list.lastChild.querySelector('.dot').style.setProperty('--seat', B.color(p.seat));
    }
    side.append(el('h3', {text: t('玩家', 'Players')}), list);
    if (v.rules.autoplay && s.phase !== 'finished' && player.place == null) {
      const auto = !!v.seats[me]?.auto;
      side.append(el('div', {class: 'actions quiet'}, el('span', {class: 'hint', text: auto ? t('电脑正在替你玩', 'The computer is playing for you') : t('暂时离开可以交给电脑', 'Stepping away? Let the computer play')}),
        el('button', {class: 'btn btn-ghost btn-sm', type: 'button', text: auto ? t('接管', 'Take over') : t('托管', 'Auto-play'), onclick: () => api.act('takeover', {auto: !auto}).catch(() => {})})));
    }
    side.append(ui.speed);
    const log = el('ol', {class: 'tr-log'});
    for (const e of s.log.slice().reverse()) { const text = line(api, s, e); if (text) log.append(el('li', {text})); }
    side.append(el('h3', {text: t('记录', 'Log')}), log);
  }
  function result(v) {
    const s = v.state, o = s.outcome, api = ui.api, me = v.you;
    const why = {goal: fresh(s) ? t('按到达 ' + s.goal + ' 金币的先后排名', 'ranked by who reached ' + s.goal + ' gold first') : t('先拿到 ' + s.goal + ' 金币', 'reached ' + s.goal + ' gold first'),
      rounds: t(o.rounds + ' 回合结束，金币最多', 'most gold after ' + o.rounds + ' rounds'), left: t('其他玩家都离开了', 'everyone else left')};
    const box = el('div', {class: 'result ' + (o.winner === me ? 'win' : o.winner == null ? 'neutral' : 'lose')},
      el('div', {class: 'result-emoji', 'aria-hidden': 'true', text: o.winner === me ? '🏆' : o.winner == null ? '🤝' : '🧰'}),
      el('h2', {text: o.winner == null ? t('平局', 'A draw') : o.winner === me ? t('你赢了！', 'You won!') : t(name(api, o.winner) + ' 赢了', name(api, o.winner) + ' won')}),
      el('p', {class: 'hint', text: why[o.reason] || ''}));
    const list = el('ol', {class: 'tr-rank'});
    for (const r of o.ranking) list.append(el('li', {text: (r.place != null ? placeText(r.place) + ' · ' : '') + name(api, r.seat) + ' · 🪙 ' + r.gold + ' · ' + t('开箱 ' + r.banked, r.banked + ' opened') + (r.out ? t('（离开）', ' (left)') : '')}));
    box.append(list);
    return box;
  }

  function update() { if (!ui?.view?.state) return; paint(); panel(); offerBox(); }
  function render(stage, v, api) {
    const s = v.state;
    if (!s || v.you == null) return;
    const key = v.code + ':' + v.matches + ':' + (s.mapId || '');
    if (!ui || ui.key !== key) { ui = build(v, api); ui.key = key; }
    ui.api = api; ui.view = v;
    if (s.phase !== 'move' || s.turn !== v.you) ui.placing = ui.placing && s.turn === v.you && s.phase !== 'finished';
    update();
    animate();
    stage.append(ui.root);
  }

  const OLD_RULES = [
    ['轮到你时掷一个骰子，最多走那么多步（上下左右，墙不能穿过，流沙会让你停下）。带着宝箱时每次少走 1 步。', 'On your turn roll one die and walk up to that many steps (no diagonals; walls block; quicksand stops you). Carrying a chest costs one step.'],
    ['走到宝箱上就捡起来（一次只能带一个），带回自己颜色的基地才打开计分：木箱 2–4、银箱 4–6、金箱 7–9 金币。中间的宝箱更值钱。', 'Walk onto a chest to pick it up (one at a time); bring it to your own base to open it: wood 2–4, silver 4–6, gold 7–9. The centre holds richer chests.'],
    ['停在别人所在的格子会抢夺：双方各掷一个骰子，点数高者胜，平局算防守方赢，防守方在自己基地 +1。赢了抢走对方的宝箱（没有就抢 2 金币），输了赔 1 金币。', 'Stopping on another player starts a robbery: both roll, higher wins, ties go to the defender (+1 on their own base). Win their chest (or 2 gold); lose and pay 1 gold.']];
  const ROUTE_RULE = ['掷骰后点一个格子会画出路线（带着宝箱时尽量绕开地刺），可以再点格子改路线，点终点或“走这条路”出发。', 'After rolling, tap a tile to draw a walk (with a chest it goes round spikes when it can); tap more tiles to change it, then tap its end or “Go this way”.'];
  window.Play.register('treasure', {
    render,
    summary: (r, view) => r.winner == null ? t('平局', 'Draw') : view && r.winner === view.you ? t('你赢了', 'You won') : t('其他玩家赢了', 'Someone else won'),
    intro: ['掷骰子在地图上走，捡宝箱运回自己的基地才算分；路上可能被抢。先到目标金币的人获胜。', 'Roll and move, pick up chests and carry them home to count them — others may rob you on the way. First to the goal wins.'],
    leaveWarning: () => ['离开后你会退出这一局，其他人继续。确定离开吗？', 'Leaving drops you out of this game; the others play on. Leave?'],
    settings: [
      {name: 'players', label: ['玩家人数', 'Players'], options: [[2, '2 人', '2'], [3, '3 人', '3'], [4, '4 人', '4']]},
      // Rooms made before v2.4.4.3 have rounds and no map; they keep that.
      {name: 'map', label: ['地图', 'Map'], show: s => s.map != null, options: TM.ORDER.map(id => [id, TM.MAPS[id].name[0], TM.MAPS[id].name[1]]),
        preview: id => TM.MAPS[id] ? el('span', {class: 'tmap-preview'}, thumb(id), el('small', {class: 'hint', text: mapFacts(id)})) : null},
      {name: 'rounds', label: ['回合数', 'Rounds'], show: s => s.map == null, options: [[8, '8 回合', '8'], [12, '12 回合', '12'], [16, '16 回合', '16']]},
      {name: 'limit', label: ['每步限时', 'Time per step'], options: [[20, '20 秒', '20 s'], [40, '40 秒', '40 s'], [0, '不限时', 'No limit']]}
    ],
    rules: (settings = {}) => settings.map == null ? [...OLD_RULES, ROUTE_RULE,
      ['带着宝箱经过尖刺会掉箱。“？”格给一个道具（最多 2 个）：疾风靴、暗夹、护盾、回城卷轴。', 'Spikes knock a carried chest off. A “?” tile gives an item (two at most): boots, trap, shield, recall.'],
      ['先拿到目标金币（2 人 12，3–4 人 15）获胜；否则回合结束时金币最多者获胜。超时由电脑代走，连续两次超时会转为托管，点“接管”收回。', 'Reach the goal (12 gold for two players, 15 for more) first; otherwise the most gold at the end wins. A timed-out step is played by the computer; two in a row hand your seat to it until you take over.']
    ] : [...OLD_RULES, ROUTE_RULE,
      ['地形：岩石和河水走不过去，桥可以；爬上山地要 2 步；流沙会让你停下；站在草丛里弓箭射不到；走进传送门会从穿过中心的对面那扇出来。带着宝箱经过地刺会掉箱。', 'Ground: rock and water block, bridges do not; climbing a hill takes 2 steps; quicksand stops you; arrows cannot reach you in grass; a portal sends you out of the one opposite it through the centre. Spikes knock a carried chest off.'],
      ['道具有 3 个格子（背包扩到 6 个）。宝剑、弓箭占 2 格，滑板车、盾牌占 3 格，其余占 1 格；用完次数就消失，可以随时丢掉腾地方。“？”格的道具放不下时会弹窗告诉你是什么：丢掉已有道具换上它，或者不要。新手草原只有疾风靴、暗夹、护盾、回城卷轴。', 'Items have 3 slots (6 with a backpack). Swords and bows take 2, scooters and bucklers 3, the rest 1; an item is gone when its uses run out, and you can throw one away for room. When a “?” item does not fit, a dialog shows what it is: drop items to take it, or leave it. The starter map has only boots, traps, shields and recall.'],
      ['疾风靴掷骰后点一下多走 5 步（2 次）；滑板车每次掷骰自动多走 3 步（5 次）。小刀（2 次）和宝剑（3 次）拼点时 +2，只算一件。', 'Boots: tap after rolling for 5 more steps (2 uses); a scooter adds 3 to every roll by itself (5 uses). A knife (2 uses) or sword (3 uses) adds 2 in a duel, one of them.'],
      ['每回合只能攻击一次：掷骰前用宝剑抢同一格或旁边一格的人，或用弓箭（3 次）射 5 格内的人（对方掷出 1–4 就掉宝箱或一件道具）；和别人在同一格时，掷骰前后都能直接抢他；走到别人的格子上也算一次抢夺，这回合攻击过就不再抢。', 'One attack a turn: before rolling, a sword robs someone on your tile or next to it, or a bow (3 uses) shoots someone up to 5 tiles away (on 1–4 they drop their chest or an item); sharing a tile, you may rob them before or after rolling; ending your walk on someone is a robbery too, unless you already attacked this turn.'],
      ['盾牌（3 次）挡住带武器的抢夺和射箭，挡不了暗夹和地刺；护盾（1 次）挡一次抢夺、暗夹、射箭或地刺。两样都有时先用盾牌。', 'A buckler (3 uses) stops a robbery with a weapon and an arrow, not traps or spikes; a shield (1 use) stops one robbery, trap, arrow or spike. With both, the buckler goes first.'],
      ['没有回合限制。先拿到目标金币（新手草原 15，其他地图 25）的人获得第一名并离场，其余人继续，直到最后两人中有一人到达。超时由电脑代走，连续两次超时会转为托管，点“接管”收回。', 'No round limit. The first to the goal (15 on the starter map, 25 elsewhere) takes first place and leaves the board; the rest play on until one of the last two gets there. A timed-out step is played by the computer; two in a row hand your seat to it until you take over.']
    ]
  });
})();
