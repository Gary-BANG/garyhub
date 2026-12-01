/* GaryHub Games (v2.4.5.0): 棋类对弈 / Classic Boards in a live room — gomoku, go and reversi on one board component.
   The server checks every move; the page draws the board, the last move, reversi's legal squares, gomoku's winning line,
   and go's counting (dead stones and territory). On touch screens with big boards a first tap previews, a second plays. */
(() => {
  'use strict';
  const G = window.Games, {t, el} = G;
  const NS = 'http://www.w3.org/2000/svg';
  const AWAY = 120_000;
  const VARIANT = {gomoku: ['五子棋', 'Gomoku'], go: ['围棋', 'Go'], reversi: ['黑白棋', 'Reversi']};
  const COLOR = {b: ['黑', 'Black'], w: ['白', 'White']};
  const LETTERS = 'ABCDEFGHJKLMNOPQRST';
  let preview = null, previewKey = '', lastBoard = '', lastKey = '', claimTimer = 0;
  const svg = (tag, attrs = {}) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v); return n; };
  const coarse = matchMedia('(pointer: coarse)');
  const colorName = c => t(...COLOR[c]);
  const variantName = v => t(...(VARIANT[v] || VARIANT.gomoku));

  function stars(n) {
    if (n === 9) return [[2, 2], [6, 2], [2, 6], [6, 6], [4, 4]];
    if (n === 13) return [[3, 3], [9, 3], [3, 9], [9, 9], [6, 6]];
    if (n === 15) return [[3, 3], [11, 3], [3, 11], [11, 11], [7, 7]];
    if (n === 19) return [3, 9, 15].flatMap(x => [3, 9, 15].map(y => [x, y]));
    return [];
  }
  function summary(result, view) {
    if (!result) return '';
    const name = variantName(result.variant);
    if (result.winner == null) return name + ' · ' + t('平局', 'Draw');
    const mine = view && view.you != null && result.winner === view.you;
    return name + ' · ' + (mine ? t('你赢了', 'You won') : t('对方赢了', 'The other side won'));
  }

  // ---- The board -------------------------------------------------------------------------------------------------
  function board(s, v, api) {
    const n = s.size, reversi = s.variant === 'reversi', go = s.variant === 'go', cell = 40, pad = reversi ? 10 : go ? 34 : 26, size = cell * (reversi ? n : n - 1) + pad * 2;
    const root = svg('svg', {viewBox: '0 0 ' + size + ' ' + size, class: 'st-board st-' + s.variant, role: 'grid', 'aria-label': variantName(s.variant)});
    const at = p => { const x = p % n, y = (p - x) / n; return reversi ? [pad + x * cell + cell / 2, pad + y * cell + cell / 2] : [pad + x * cell, pad + y * cell]; };
    root.append(svg('rect', {x: 0, y: 0, width: size, height: size, rx: 14, class: 'st-wood'}));
    if (reversi) {
      for (let i = 0; i <= n; i++) {
        root.append(svg('line', {x1: pad, y1: pad + i * cell, x2: pad + n * cell, y2: pad + i * cell, class: 'st-line'}), svg('line', {x1: pad + i * cell, y1: pad, x2: pad + i * cell, y2: pad + n * cell, class: 'st-line'}));
      }
      for (const [x, y] of [[2, 2], [6, 2], [2, 6], [6, 6]]) root.append(svg('circle', {cx: pad + x * cell, cy: pad + y * cell, r: 3.5, class: 'st-star'}));
    } else {
      for (let i = 0; i < n; i++) {
        root.append(svg('line', {x1: pad, y1: pad + i * cell, x2: pad + (n - 1) * cell, y2: pad + i * cell, class: 'st-line'}), svg('line', {x1: pad + i * cell, y1: pad, x2: pad + i * cell, y2: pad + (n - 1) * cell, class: 'st-line'}));
      }
      for (const [x, y] of stars(n)) root.append(svg('circle', {cx: pad + x * cell, cy: pad + y * cell, r: 4, class: 'st-star'}));
      if (go) for (let i = 0; i < n; i++) {
        const top = svg('text', {x: pad + i * cell, y: 16, class: 'st-coord'}), left = svg('text', {x: 12, y: pad + i * cell + 4, class: 'st-coord'});
        top.textContent = LETTERS[i]; left.textContent = String(n - i);
        root.append(top, left);
      }
    }
    // Territory (go, while counting and at the end).
    if (go && s.score && (s.phase === 'score' || s.phase === 'finished')) {
      const dead = new Set(s.dead);
      for (let p = 0; p < n * n; p++) {
        const owner = s.score.owner[p];
        if (owner === '.' || (s.board[p] !== '.' && !dead.has(p))) continue;
        const [x, y] = at(p);
        root.append(svg('rect', {x: x - 7, y: y - 7, width: 14, height: 14, rx: 2, class: 'st-terr ' + owner}));
      }
    }
    const fresh = lastKey === v.code + ':' + v.matches ? lastBoard : '';
    const dead = new Set(s.dead || []), win = new Set(s.win || []);
    for (let p = 0; p < n * n; p++) {
      const c = s.board[p];
      if (c === '.') continue;
      const [x, y] = at(p);
      const flipped = reversi && fresh && fresh[p] !== '.' && fresh[p] !== c, placed = p === s.last;
      const g = svg('g', {class: 'st-stone ' + c + (dead.has(p) ? ' dead' : '') + (win.has(p) ? ' win' : '') + (placed && fresh !== s.board ? ' placed' : '') + (flipped ? ' flip' : '')});
      g.append(svg('circle', {cx: x, cy: y, r: reversi ? 16 : 17.5, class: 'st-disc'}));
      if (placed) g.append(svg('circle', {cx: x, cy: y, r: 5, class: 'st-last'}));
      if (dead.has(p)) g.append(svg('path', {d: 'M' + (x - 6) + ' ' + (y - 6) + 'l12 12m0-12l-12 12', class: 'st-x'}));
      root.append(g);
    }
    lastBoard = s.board; lastKey = v.code + ':' + v.matches;
    const mine = s.phase === 'play' && s.you === s.turn && !s.undo;
    if (reversi && mine && s.legal) for (const p of s.legal) { const [x, y] = at(p); root.append(svg('circle', {cx: x, cy: y, r: 6, class: 'st-hint'})); }
    // The preview stone (touch, big boards) and the hover ghost.
    const ghost = svg('circle', {r: reversi ? 16 : 17.5, class: 'st-ghost ' + (s.you || 'b'), visibility: 'hidden'});
    root.append(ghost);
    if (preview != null && previewKey === v.code + ':' + s.moves && mine) { const [x, y] = at(preview); ghost.setAttribute('cx', x); ghost.setAttribute('cy', y); ghost.setAttribute('visibility', 'visible'); ghost.classList.add('held'); }
    // One transparent target per point.
    const confirmTap = coarse.matches && n >= 13;
    for (let p = 0; p < n * n; p++) {
      const [x, y] = at(p), hit = svg('rect', {x: x - cell / 2, y: y - cell / 2, width: cell, height: cell, class: 'st-hit', 'data-p': p});
      const canPlay = mine && s.board[p] === '.' && (!reversi || s.legal?.includes(p));
      const canMark = s.phase === 'score' && s.board[p] !== '.' && v.you != null;
      if (canPlay || canMark) hit.classList.add('on');
      hit.addEventListener('pointerenter', () => { if (!canPlay || confirmTap) return; ghost.setAttribute('cx', x); ghost.setAttribute('cy', y); ghost.setAttribute('visibility', 'visible'); });
      hit.addEventListener('pointerleave', () => { if (!ghost.classList.contains('held')) ghost.setAttribute('visibility', 'hidden'); });
      hit.addEventListener('click', () => {
        if (canMark) { api.act('mark', {p}).catch(() => {}); return; }
        if (!canPlay) return;
        if (confirmTap && preview !== p) { preview = p; previewKey = v.code + ':' + s.moves; api.redraw(); return; }
        preview = null;
        api.act('move', {p}).catch(() => {});
      });
      root.append(hit);
    }
    return root;
  }

  // ---- Panels ------------------------------------------------------------------------------------------------------
  function players(s, v, api) {
    const row = el('div', {class: 'st-players'});
    for (const seat of [0, 1]) {
      const c = s.colors[seat], turn = s.phase === 'play' && s.turn === c;
      const extra = s.variant === 'go' ? t('提子 ', 'captured ') + s.captures[c] : s.variant === 'reversi' ? s.discs[c] + t(' 子', ' discs') : '';
      row.append(el('div', {class: 'st-player' + (turn ? ' turn' : '') + (seat === v.you ? ' me' : '')},
        el('span', {class: 'st-dot ' + c, 'aria-hidden': 'true'}),
        el('span', {class: 'st-name', text: api.seatName(seat) + (seat === v.you ? t('（你）', ' (you)') : '')}),
        el('small', {text: colorName(c) + (extra ? ' · ' + extra : '')})));
    }
    return row;
  }
  function outcomeBox(s, v, api) {
    const o = s.outcome, draw = o.winner == null, win = o.winner === v.you, winner = draw ? null : api.seatName(o.winner), loser = draw ? null : api.seatName(1 - o.winner);
    const reasons = {
      five: t(winner + ' 连成五子', winner + ' made five in a row'), full: t('棋盘下满了', 'The board is full'),
      discs: o.discs ? t('黑 ' + o.discs.b + ' : 白 ' + o.discs.w, 'Black ' + o.discs.b + ' : White ' + o.discs.w) : '',
      score: o.score ? t('黑 ' + o.score.b + ' 目，白 ' + o.score.w + ' 目（含贴目 ' + o.score.komi + '）', 'Black ' + o.score.b + ', White ' + o.score.w + ' (komi ' + o.score.komi + ')') : '',
      resign: t(loser + ' 认输了', loser + ' resigned'), timeouts: t(loser + ' 连续 3 步超时', loser + ' ran out of time three moves in a row'),
      away: t(loser + ' 离开超过 2 分钟', loser + ' left for over two minutes'), left: t(loser + ' 离开了房间', loser + ' left the room')};
    const box = el('div', {class: 'result ' + (draw ? 'neutral' : win ? 'win' : 'lose')},
      el('div', {class: 'result-emoji', 'aria-hidden': 'true', text: draw ? '🤝' : win ? '🏆' : '🌙'}),
      el('h2', {text: draw ? t('平局', 'A draw') : win ? t('你赢了！', 'You won!') : t(winner + ' 赢了', winner + ' won')}),
      el('p', {class: 'hint', text: reasons[o.reason] || ''}),
      el('p', {class: 'hint', text: t('共 ' + o.moves + ' 手', o.moves + ' moves')}));
    if (v.tally) box.append(el('p', {class: 'hint', text: t('这个房间：你 ' + v.tally.wins[v.you] + ' : ' + v.tally.wins[1 - v.you] + ' ' + api.seatName(1 - v.you) + (v.tally.draws ? '，平局 ' + v.tally.draws : ''),
      'This room: you ' + v.tally.wins[v.you] + ' : ' + v.tally.wins[1 - v.you] + ' ' + api.seatName(1 - v.you) + (v.tally.draws ? ', ' + v.tally.draws + ' drawn' : ''))}));
    return box;
  }
  function status(s, v, api) {
    if (s.phase === 'score') return t('数子：点一块棋标记死活', 'Counting: tap a group to mark it dead or alive');
    if (s.undo) return s.undo.by === v.you ? t('等对方回应悔棋…', 'Waiting for an answer to your take-back…') : t(api.seatName(s.undo.by) + ' 想悔棋', api.seatName(s.undo.by) + ' asks to take back a move');
    if (s.you === s.turn) return t('轮到你（' + colorName(s.turn) + '）', 'Your move (' + colorName(s.turn) + ')');
    const other = s.colors.indexOf(s.turn), bot = !!v.seats[other]?.bot;
    return bot ? t('电脑思考中…', 'The computer is thinking…') : t('等 ' + api.seatName(other) + ' 下…', 'Waiting for ' + api.seatName(other) + '…');
  }
  function controls(s, v, api) {
    const box = el('div', {class: 'actions st-actions'}), me = v.you;
    const button = (cls, text, run, disabled) => el('button', {class: 'btn ' + cls, type: 'button', text, disabled, onclick: run});
    if (s.phase === 'score') {
      const agreed = s.agree[me];
      box.append(button('btn-gold', agreed ? t('已确认，等对方', 'Accepted, waiting') : t('确认结果', 'Accept the count'), () => api.act('accept').catch(() => {}), agreed),
        button('btn-ghost', t('继续对局', 'Back to playing'), () => api.act('resume').catch(() => {})));
      return box;
    }
    if (s.undo && s.undo.by !== me) {
      box.append(button('btn-gold', t('同意悔棋', 'Allow'), () => api.act('undoAnswer', {accept: true}).catch(() => {})), button('btn-ghost', t('不同意', 'Refuse'), () => api.act('undoAnswer', {accept: false}).catch(() => {})));
      return box;
    }
    if (s.variant === 'go') box.append(button('btn-ghost', t('停一手', 'Pass'), () => { if (confirm(t('确定停一手？双方连续停一手后开始数子。', 'Pass? Two passes in a row start the count.'))) api.act('move', {pass: true}).catch(() => {}); }, s.you !== s.turn || !!s.undo));
    const left = s.undoLimit - s.undos[me];
    box.append(button('btn-ghost', t('悔棋', 'Take back') + (left < s.undoLimit ? ' (' + left + ')' : ''), () => api.act('undo').catch(() => {}), !!s.undo || left <= 0 || !s.placed));
    box.append(button('btn-danger btn-sm', t('认输', 'Resign'), () => { if (confirm(t('确定认输吗？', 'Resign this game?'))) api.act('resign').catch(() => {}); }));
    return box;
  }

  function render(stage, v, api) {
    const s = v.state;
    if (v.you == null || !s) return;
    if (previewKey !== v.code + ':' + s.moves) preview = null;
    if (s.phase === 'finished') {
      stage.append(outcomeBox(s, v, api), el('div', {class: 'st-wrap'}, board(s, v, api)), players(s, v, api));
      return;
    }
    const head = el('div', {class: 'stage-head'},
      el('div', {}, el('p', {class: 'eyebrow', text: variantName(s.variant) + (s.variant === 'go' ? ' · ' + s.size + t(' 路', '×' + s.size) : '') + ' · ' + t('第 ' + (s.placed + 1) + ' 手', 'move ' + (s.placed + 1))}),
        el('h2', {text: status(s, v, api)})),
      el('div', {class: 'head-side'}, api.clock()));
    stage.append(head, players(s, v, api));
    if (s.lastUndo && s.lastUndo.accepted === false && s.lastUndo.by === v.you) stage.append(el('p', {class: 'hint', text: t('对方没有同意悔棋。', 'The take-back was refused.')}));
    if (s.lastMove && s.lastMove.timeout) stage.append(el('p', {class: 'grace', text: t('上一步超时，由电脑代下。', 'The last move timed out and was made by the computer.')}));
    if (s.streak[v.you]) stage.append(el('p', {class: 'grace', text: t('你已连续 ' + s.streak[v.you] + ' 步超时，连续 3 步判负。', 'You timed out ' + s.streak[v.you] + ' in a row; three in a row lose.')}));
    if (s.variant === 'go' && s.lastMove && s.lastMove.p === -1 && s.phase === 'play') stage.append(el('p', {class: 'hint', text: t(colorName(s.lastMove.c) + '方停了一手。', colorName(s.lastMove.c) + ' passed.')}));
    if (s.phase === 'score' && s.score) {
      stage.append(el('p', {class: 'st-score', text: t('黑 ' + s.score.b + ' 目 · 白 ' + s.score.w + ' 目（含贴目 ' + s.score.komi + '）', 'Black ' + s.score.b + ' · White ' + s.score.w + ' (komi ' + s.score.komi + ')') +
        (s.agree.some(Boolean) ? ' · ' + t('已确认：', 'accepted: ') + s.agree.map((a, i) => a ? api.seatName(i) : null).filter(Boolean).join('、') : '')}));
    }
    stage.append(el('div', {class: 'st-wrap'}, board(s, v, api)));
    if (coarse.matches && s.size >= 13 && s.phase === 'play') stage.append(el('p', {class: 'hint st-tip', text: t('点一下预览，再点同一处落子。', 'Tap to preview, tap the same point again to play.')}));
    stage.append(controls(s, v, api));
  }
  // While paused because the other player is away: after two minutes the one still here may take the win.
  function paused(node, v, api) {
    if (v.you == null || !v.away) return;
    const since = v.away[1 - v.you];
    if (!since) return;
    const wait = since + AWAY - api.serverNow();
    clearTimeout(claimTimer);
    if (wait > 0) { claimTimer = setTimeout(() => api.redraw(), wait + 300); node.append(' · ', t('离开满 2 分钟后可判你获胜', 'after two minutes away you may take the win')); return; }
    node.append(' ', el('button', {class: 'btn btn-gold btn-sm', type: 'button', text: t('判我获胜', 'Take the win'), onclick: () => api.act('claim').catch(() => {})}));
  }

  window.Play.register('stones', {
    render, summary, paused,
    intro: ['五子棋、围棋、黑白棋三选一，可以和朋友下，也可以加电脑对手。', 'Gomoku, go or reversi — against a friend or a computer player.'],
    leaveWarning: () => ['离开会判你认输。确定离开吗？', 'Leaving counts as resigning. Leave?'],
    settings: [
      {name: 'variant', label: ['棋类', 'Game'], options: [['gomoku', '五子棋', 'Gomoku'], ['go', '围棋', 'Go'], ['reversi', '黑白棋', 'Reversi']]},
      {name: 'size', label: ['围棋棋盘', 'Go board'], show: s => s.variant === 'go', fallback: 9, options: [[9, '9 路', '9×9'], [13, '13 路', '13×13'], [19, '19 路', '19×19']]},
      {name: 'limit', label: ['每步限时', 'Time per move'], options: [[30, '30 秒', '30 s'], [60, '60 秒', '60 s'], [0, '不限时', 'No limit']]},
      {name: 'black', label: ['谁执黑（先下）', 'Who plays black (first)'], options: [[2, '随机', 'Random'], [0, '房主', 'The host'], [1, '另一位', 'The other player']]}
    ],
    rules: s => {
      const common = [['可以悔棋：对方同意后退回你上一步（每局 3 次；电脑总会同意）。', 'Take-backs: with the other side\'s consent your last move is undone (3 per game; the computer always agrees).'],
        ['有每步限时时，超时由电脑代下一步（围棋为停一手），连续 3 步超时判负。对方掉线时计时暂停，离开满 2 分钟可以判你获胜。', 'With a time limit, a missed move is made by the computer (a pass in go); three in a row lose. If the other side drops out the clock pauses; after two minutes you may take the win.']];
      if (s.variant === 'go') return [['黑先白后，轮流把棋子下在交叉点上。一块棋周围的空点叫“气”，没有气的棋被提走。', 'Black first; place stones on the points. Empty points next to a group are its liberties; a group without liberties is captured.'],
        ['不能下没有气的子（自杀），也不能立刻提回刚被提的一子（打劫）。', 'No suicide, and a single stone just captured cannot be retaken at once (ko).'],
        ['双方连续停一手后数子：服务器先标出死子，双方都可以点一块棋改它的死活，两人都确认后按数子法计算（白贴 7.5 目），也可以“继续对局”。', 'After two passes in a row the count begins: the server suggests dead stones, either player may change them, and when both accept the area count decides (white gets 7.5); you may also go back to playing.'],
        ['电脑对手：新手只看简单的棋形；普通和精明由开源围棋程序 KataGo 的神经网络下棋（像 AlphaGo Zero 一样靠自我对弈训练），精明每步还会往后推演几十到上百种变化，约需 2～3 秒。', 'Computer players: easy follows simple shape rules; normal and smart play with a neural network from the open-source Go program KataGo (trained by self-play, like AlphaGo Zero), and smart also reads ahead through dozens of variations each move, taking about 2–3 seconds.'],
        ...common];
      if (s.variant === 'reversi') return [['黑先。落子必须夹住对方至少一枚棋子，被夹住的棋子都翻成你的颜色。', 'Black first. A move must trap at least one disc of the other colour, and every trapped disc turns over.'],
        ['没有地方可下时自动停一手；双方都不能下时结束，棋子多的一方获胜。', 'With no move you pass automatically; when neither can move, the most discs wins.'],
        ['浅色小点是你现在能下的位置。', 'Small light dots show where you can play.'], ...common];
      return [['15×15 棋盘，黑先，轮流下一子。', '15×15 board, black first, one stone each turn.'],
        ['横、竖、斜任意方向先连成五子（或更多）的一方获胜；棋盘下满算平局。', 'Five or more in a row in any direction wins; a full board is a draw.'], ...common];
    }
  });
})();
