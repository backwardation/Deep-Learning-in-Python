/* QWIRKLE: 108 tiles, build lines of one colour or one shape; 2–4 players with computer opponents. */
(function () {
  const { h, svg } = Games;
  const COLORS = ['#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#8e24aa'];
  const CNAMES = ['red', 'orange', 'yellow', 'green', 'blue', 'purple'];
  const SNAMES = ['circle', 'square', 'diamond', 'triangle', 'star', 'cross'];
  const key = (x, y) => x + ',' + y;
  const parseKey = (k) => k.split(',').map(Number);

  function newBag() { const t = []; for (let c = 0; c < 6; c++) for (let s = 0; s < 6; s++) for (let k = 0; k < 3; k++) t.push({ c, s }); return Games.shuffle(t); }
  function initial(n) {
    const bag = newBag(), hands = Array.from({ length: n }, () => bag.splice(0, 6));
    return { board: {}, hands, bag, scores: new Array(n).fill(0), turn: 0, passes: 0, first: true, over: false, last: [] };
  }

  /** Validate and score a play: placements [{x,y,tile}]. board is a plain object key->tile. */
  function evaluate(board, pl) {
    if (!pl.length) return { ok: false, reason: 'Place at least one tile.' };
    const cells = new Set();
    for (const p of pl) { const k = key(p.x, p.y); if (board[k] || cells.has(k)) return { ok: false, reason: 'That square is taken.' }; cells.add(k); }
    const sameRow = pl.every((p) => p.y === pl[0].y), sameCol = pl.every((p) => p.x === pl[0].x);
    if (!sameRow && !sameCol) return { ok: false, reason: 'All tiles in one turn must be in one row or one column.' };
    const tmp = { ...board }; pl.forEach((p) => { tmp[key(p.x, p.y)] = p.tile; });
    const seg = (x, y, dx, dy) => { // maximal contiguous segment through (x,y)
      let sx = x, sy = y; while (tmp[key(sx - dx, sy - dy)]) { sx -= dx; sy -= dy; }
      const out = []; let cx = sx, cy = sy; while (tmp[key(cx, cy)]) { out.push(tmp[key(cx, cy)]); cx += dx; cy += dy; }
      return { tiles: out, start: [sx, sy] };
    };
    const valid = (tiles) => {
      if (tiles.length > 6) return false;
      const sameC = tiles.every((t) => t.c === tiles[0].c), sameS = tiles.every((t) => t.s === tiles[0].s);
      if (!sameC && !sameS) return false;
      const seen = new Set(tiles.map((t) => (sameC ? t.s : t.c)));
      return seen.size === tiles.length;
    };
    // contiguity along the main axis
    const dx = sameRow && pl.length > 1 ? 1 : (pl.length === 1 ? 1 : 0), dy = sameRow && pl.length > 1 ? 0 : (pl.length === 1 ? 0 : 1);
    if (pl.length > 1) {
      const a = pl.map((p) => (dx ? p.x : p.y)), lo = Math.min(...a), hi = Math.max(...a);
      for (let i = lo; i <= hi; i++) if (!tmp[dx ? key(i, pl[0].y) : key(pl[0].x, i)]) return { ok: false, reason: 'Tiles must sit side by side with no gaps.' };
    }
    let score = 0, touches = false;
    const counted = new Set();
    const addSeg = (x, y, ddx, ddy) => {
      const s = seg(x, y, ddx, ddy); if (s.tiles.length < 2) return true;
      if (!valid(s.tiles)) return false;
      const id = `${s.start}|${ddx}`; if (counted.has(id)) return true; counted.add(id);
      score += s.tiles.length + (s.tiles.length === 6 ? 6 : 0); return true;
    };
    for (const p of pl) {
      if (!addSeg(p.x, p.y, 1, 0) || !addSeg(p.x, p.y, 0, 1)) return { ok: false, reason: 'Each line must share ONE colour (all different shapes) or ONE shape (all different colours), with no repeats.' };
      for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (board[key(p.x + ax, p.y + ay)]) touches = true;
    }
    if (Object.keys(board).length === 0) { if (score === 0) score = pl.length; touches = true; }
    else if (!touches) return { ok: false, reason: 'Your tiles must touch tiles already on the board.' };
    if (score === 0) score = pl.length; // single tile with no neighbours can't occur when touching, safety
    return { ok: true, score };
  }

  /** All plays for a hand (DFS from frontier cells in four directions). */
  function allPlays(board, hand) {
    const plays = [], keys = Object.keys(board);
    let starts;
    if (!keys.length) starts = [[0, 0]];
    else { const set = new Set(); keys.forEach((k) => { const [x, y] = parseKey(k); for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!board[key(x + ax, y + ay)]) set.add(key(x + ax, y + ay)); }); starts = [...set].map(parseKey); }
    const seenPlay = new Set();
    for (const [sx, sy] of starts) for (const [dx, dy] of (keys.length ? [[1, 0], [-1, 0], [0, 1], [0, -1]] : [[1, 0], [0, 1]])) {
      const dfs = (x, y, used, pl) => {
        for (let i = 0; i < hand.length; i++) {
          if (used & (1 << i)) continue;
          const np = [...pl, { x, y, tile: hand[i] }], r = evaluate(board, np);
          if (!r.ok && np.length >= 1 && /Each line|taken/.test(r.reason)) continue; // dead branch
          if (r.ok) { const id = np.map((p) => `${p.x},${p.y}:${p.tile.c}${p.tile.s}`).sort().join('|'); if (!seenPlay.has(id)) { seenPlay.add(id); plays.push({ placements: np, score: r.score }); } }
          // next empty cell along direction (skip over placed tiles)
          let nx = x + dx, ny = y + dy; while (board[key(nx, ny)]) { nx += dx; ny += dy; }
          if (np.length < 6) dfs(nx, ny, used | (1 << i), np);
        }
      };
      if (!board[key(sx, sy)]) dfs(sx, sy, 0, []);
    }
    return plays;
  }
  function aiPlay(state, level) {
    const hand = state.hands[state.turn], plays = allPlays(state.board, hand);
    if (!plays.length) return null;
    plays.sort((a, b) => b.score - a.score);
    if (level === 'easy') return Games.pick(plays.slice(Math.max(0, plays.length - Math.ceil(plays.length / 2)))) ;
    if (level === 'normal') return plays[Math.min(plays.length - 1, Games.rand(3))];
    return plays[0];
  }
  const sameTile = (a, b) => a.c === b.c && a.s === b.s;
  function removeTiles(hand, placements) { const h2 = hand.slice(); for (const p of placements) h2.splice(h2.findIndex((t) => sameTile(t, p.tile)), 1); return h2; }
  function commit(state, placements, score) {
    const board = { ...state.board }; placements.forEach((p) => { board[key(p.x, p.y)] = p.tile; });
    const hands = state.hands.map((x) => x.slice()), bag = state.bag.slice();
    hands[state.turn] = removeTiles(hands[state.turn], placements);
    hands[state.turn].push(...bag.splice(0, Math.min(placements.length, bag.length)));
    const scores = state.scores.slice(); scores[state.turn] += score;
    let over = false;
    if (!hands[state.turn].length) { scores[state.turn] += 6; over = true; }
    return { ...state, board, hands, bag, scores, turn: (state.turn + 1) % state.scores.length, passes: 0, over, last: placements, first: false };
  }
  function swap(state, tiles) {
    const hands = state.hands.map((x) => x.slice()); let bag = state.bag.slice();
    hands[state.turn] = removeTiles(hands[state.turn], tiles.map((t) => ({ tile: t })));
    hands[state.turn].push(...bag.splice(0, tiles.length)); bag = Games.shuffle([...bag, ...tiles]);
    return { ...state, hands, bag, turn: (state.turn + 1) % state.scores.length, last: [] };
  }
  const passTurn = (state) => ({ ...state, turn: (state.turn + 1) % state.scores.length, passes: state.passes + 1, last: [] });

  // ---------- tile drawing ----------
  function shapePath(s, cx, cy, r) {
    switch (s) {
      case 0: return svg('circle', { cx, cy, r });
      case 1: return svg('rect', { x: cx - r * .9, y: cy - r * .9, width: r * 1.8, height: r * 1.8, rx: 2 });
      case 2: return svg('polygon', { points: `${cx},${cy - r * 1.15} ${cx + r * 1.1},${cy} ${cx},${cy + r * 1.15} ${cx - r * 1.1},${cy}` });
      case 3: return svg('polygon', { points: `${cx},${cy - r * 1.05} ${cx + r * 1.1},${cy + r * .85} ${cx - r * 1.1},${cy + r * .85}` });
      case 4: { const pts = []; for (let i = 0; i < 8; i++) { const a = (Math.PI / 4) * i - Math.PI / 2, rr = i % 2 ? r * .5 : r * 1.2; pts.push(`${cx + Math.cos(a) * rr},${cy + Math.sin(a) * rr}`); } return svg('polygon', { points: pts.join(' ') }); }
      default: { const t = r * .42, o = r * 1.1; return svg('polygon', { points: `${cx - t},${cy - o} ${cx + t},${cy - o} ${cx + t},${cy - t} ${cx + o},${cy - t} ${cx + o},${cy + t} ${cx + t},${cy + t} ${cx + t},${cy + o} ${cx - t},${cy + o} ${cx - t},${cy + t} ${cx - o},${cy + t} ${cx - o},${cy - t} ${cx - t},${cy - t}` }); }
    }
  }
  function tileG(t, x, y, size, opts = {}) {
    const g = svg('g', opts.attrs || {});
    g.append(svg('rect', { x: x + 1, y: y + 1, width: size - 2, height: size - 2, rx: size * .14, fill: '#1c2331', stroke: opts.stroke || '#000', 'stroke-width': opts.sw || 1 }));
    const sh = shapePath(t.s, x + size / 2, y + size / 2, size * .3); sh.setAttribute('fill', COLORS[t.c]); sh.setAttribute('stroke', 'rgba(255,255,255,.55)'); sh.setAttribute('stroke-width', 1); sh.setAttribute('pointer-events', 'none');
    g.append(sh); return g;
  }

  function mount(el, cfg, ctx) {
    const n = cfg.players; let st = initial(n), tentative = [], selTile = -1, swapMode = false, swapSel = new Set(), over = false, busy = false, dead = false, hintPlay = null, note = '';
    const msg = h('div', { class: 'msg' }), dot = h('div', { class: 'dot' }), banner = h('div'), coach = h('div', { class: 'coach' });
    const scoresEl = h('div', { class: 'scores' });
    const board = svg('svg', { class: 'noselect', style: 'width:100%;height:min(60vh,520px);background:#2b3347;border-radius:14px;touch-action:manipulation', role: 'group', 'aria-label': 'Qwirkle board' });
    const handEl = svg('svg', { viewBox: '0 0 330 56', class: 'noselect', style: 'width:min(100%,420px);height:auto', role: 'group', 'aria-label': 'Your tiles' });
    const btns = {
      play: h('button', { class: 'btn primary', onclick: submit }, 'Play tiles'),
      recall: h('button', { class: 'btn', onclick: () => { tentative = []; note = ''; refresh(); } }, 'Take back'),
      swap: h('button', { class: 'btn', onclick: toggleSwap }, 'Swap tiles'),
      hint: h('button', { class: 'btn', onclick: hint }, '💡 Hint'),
      pass: h('button', { class: 'btn', onclick: () => apply(passTurn(st), 'You passed.') }, 'Pass'),
    };
    el.append(h('div', { class: 'status' }, dot, msg), scoresEl, board, h('div', { class: 'small', style: { margin: '8px 0 2px' } }, 'Your tiles — tap one, then tap a square on the board:'),
      h('div', { class: 'boardwrap' }, handEl), h('div', { class: 'toolbar' }, btns.play, btns.recall, btns.swap, btns.hint, btns.pass), coach, banner);
    const humanTurn = () => !Games.isAI(cfg, st.turn);
    const handNow = () => { let hh = st.hands[st.turn].slice(); tentative.forEach((p) => hh.splice(hh.findIndex((t) => sameTile(t, p.tile)), 1)); return hh; };

    function drawBoard() {
      const all = { ...st.board }; tentative.forEach((p) => { all[key(p.x, p.y)] = p.tile; });
      const keys = Object.keys(all).map(parseKey); const xs = keys.map((k) => k[0]), ys = keys.map((k) => k[1]);
      const minX = Math.min(0, ...xs) - 2, maxX = Math.max(0, ...xs) + 2, minY = Math.min(0, ...ys) - 2, maxY = Math.max(0, ...ys) + 2;
      const C = 36; board.setAttribute('viewBox', `0 0 ${(maxX - minX + 1) * C} ${(maxY - minY + 1) * C}`);
      board.replaceChildren();
      const canPlace = humanTurn() && !over && !busy && selTile >= 0 && !swapMode;
      const lastSet = new Set(st.last.map((p) => key(p.x, p.y))), hintSet = new Map((hintPlay ? hintPlay.placements : []).map((p) => [key(p.x, p.y), p.tile]));
      for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
        const k = key(x, y), px = (x - minX) * C, py = (y - minY) * C, t = all[k];
        if (t) { const isT = tentative.some((p) => key(p.x, p.y) === k);
          board.append(tileG(t, px, py, C, { stroke: isT ? '#ffd23f' : lastSet.has(k) ? '#fff' : '#000', sw: isT ? 3 : lastSet.has(k) ? 2.5 : 1, attrs: isT ? { style: 'cursor:pointer', onclick: () => { tentative = tentative.filter((p) => key(p.x, p.y) !== k); refresh(); } } : {} })); }
        else {
          board.append(svg('rect', { x: px + 1, y: py + 1, width: C - 2, height: C - 2, rx: 5, fill: hintSet.has(k) ? 'rgba(255,210,63,.55)' : 'rgba(255,255,255,.06)', stroke: canPlace ? 'rgba(255,255,255,.25)' : 'none', style: canPlace ? 'cursor:pointer' : '', onclick: () => place(x, y), role: 'button', 'aria-label': `Empty square ${x},${y}` }));
          if (hintSet.has(k)) board.append(svg('text', { x: px + C / 2, y: py + C / 2 + 4, 'text-anchor': 'middle', fill: '#fff', 'font-size': 11, 'pointer-events': 'none' }, `${CNAMES[hintSet.get(k).c][0].toUpperCase()}${SNAMES[hintSet.get(k).s][0]}`));
        }
      }
    }
    function drawHand() {
      handEl.replaceChildren(); const hh = handNow();
      if (!humanTurn()) { handEl.append(svg('text', { x: 165, y: 32, 'text-anchor': 'middle', fill: '#667', 'font-size': 14 }, 'Waiting for the computer…')); return; }
      hh.forEach((t, i) => { const sel = swapMode ? swapSel.has(i) : i === selTile;
        handEl.append(tileG(t, i * 55 + 2, sel ? 0 : 6, 48, { stroke: sel ? '#ffd23f' : '#000', sw: sel ? 3.5 : 1, attrs: { style: 'cursor:pointer', onclick: () => { if (swapMode) { swapSel.has(i) ? swapSel.delete(i) : swapSel.add(i); } else selTile = selTile === i ? -1 : i; refresh(); }, role: 'button', 'aria-label': `${CNAMES[t.c]} ${SNAMES[t.s]}` } })); });
    }
    function refresh() {
      over = st.over || st.passes >= n * 2;
      scoresEl.replaceChildren(...st.scores.map((sc, i) => h('div', { class: 'score' + (i === st.turn && !over ? ' turn' : '') }, h('span', { class: 'dot', style: { background: ['#e8743b', '#3b7be8', '#2e9e6a', '#8e24aa'][i] } }), (i < cfg.humans ? (cfg.humans === 1 ? 'You' : `Player ${i + 1}`) : `Computer ${i - cfg.humans + 1}`) + ': ', String(sc))), h('small', { class: 'hint' }, `Bag: ${st.bag.length} tiles`));
      dot.style.background = ['#e8743b', '#3b7be8', '#2e9e6a', '#8e24aa'][st.turn];
      if (over) {
        const best = Math.max(...st.scores), winners = st.scores.map((s, i) => (s === best ? i : -1)).filter((i) => i >= 0);
        const t = winners.length > 1 ? 'It’s a tie!' : `${winners[0] < cfg.humans ? (cfg.humans === 1 ? 'You win' : `Player ${winners[0] + 1} wins`) : `Computer ${winners[0] - cfg.humans + 1} wins`} with ${best} points!`;
        msg.textContent = t; banner.replaceChildren(h('div', { class: 'banner' }, t, h('br'), h('button', { class: 'btn', onclick: ctx.restart }, 'Play again'))); ctx.finish(winners.length === 1 && winners[0] < cfg.humans);
      } else if (!humanTurn()) msg.textContent = `Computer ${st.turn - cfg.humans + 1} is thinking…`;
      else msg.textContent = note || (swapMode ? 'Tap the tiles you want to swap, then press “Confirm swap”.' : `${cfg.humans > 1 ? `Player ${st.turn + 1}: ` : ''}build a line of one colour or one shape.`);
      const myTurn = humanTurn() && !over && !busy;
      btns.play.disabled = !myTurn || !tentative.length || swapMode; btns.recall.disabled = !myTurn || !tentative.length;
      btns.swap.disabled = !myTurn || (st.bag.length === 0) || !!tentative.length; btns.swap.textContent = swapMode ? (swapSel.size ? 'Confirm swap' : 'Cancel swap') : 'Swap tiles';
      btns.hint.disabled = !myTurn || swapMode; btns.pass.disabled = !myTurn || st.bag.length > 0 || !!tentative.length; btns.pass.title = 'You can pass when the bag is empty and you have no play.';
      if (myTurn && tentative.length) { const ev = evaluate(st.board, tentative); coach.innerHTML = ev.ok ? `<span class="preview">✓ This play scores ${ev.score} point${ev.score === 1 ? '' : 's'}.</span> Can you add another tile to score more?` : `<span class="preview bad">✗ Not yet:</span> ${ev.reason}`; }
      else coach.innerHTML = myTurn ? '<b>Think first:</b> which placement gives you the best opportunity for your next move?' : '&nbsp;';
      drawBoard(); drawHand();
    }
    function place(x, y) {
      if (!humanTurn() || over || busy || selTile < 0 || swapMode) return;
      const tile = handNow()[selTile]; tentative.push({ x, y, tile }); Games.sound('select'); selTile = -1; hintPlay = null; note = ''; refresh();
    }
    function submit() {
      const r = evaluate(st.board, tentative);
      if (!r.ok) { note = '⚠ ' + r.reason; Games.sound('error'); refresh(); return; }
      note = ''; apply(commit(st, tentative, r.score), `+${r.score} points`); tentative = [];
    }
    function apply(next, text) { Games.sound(next.last && next.last.length ? (next.last.length >= 3 ? 'good' : 'move') : 'select'); st = next; hintPlay = null; selTile = -1; swapMode = false; swapSel.clear(); note = text || ''; refresh(); if (!(st.over || st.passes >= n * 2)) setTimeout(aiTurn, 50); else refresh(); }
    function toggleSwap() {
      if (!swapMode) { swapMode = true; swapSel.clear(); selTile = -1; refresh(); return; }
      if (swapSel.size) { const hh = handNow(), tiles = [...swapSel].map((i) => hh[i]); apply(swap(st, tiles), 'You swapped tiles.'); } else { swapMode = false; refresh(); }
    }
    function hint() { const p = aiPlay(st, 'hard'); if (!p) { note = 'No play available — try swapping tiles.'; } else { hintPlay = p; note = `A play worth ${p.score} points is highlighted in yellow (letters: colour + shape).`; } refresh(); }
    function aiTurn() {
      if (dead || over || humanTurn()) return;
      busy = true; refresh();
      setTimeout(() => {
        if (dead) return; busy = false;
        const p = aiPlay(st, cfg.level);
        if (p) apply(commit(st, p.placements, p.score), `Computer ${st.turn - cfg.humans + 1} played ${p.placements.length} tile${p.placements.length > 1 ? 's' : ''} for ${p.score}.`);
        else if (st.bag.length) { const hh = st.hands[st.turn]; apply(swap(st, hh.slice(0, Math.min(hh.length, st.bag.length))), 'The computer swapped tiles.'); }
        else apply(passTurn(st), 'The computer passed.');
      }, 700);
    }
    refresh(); aiTurn();
    return () => { dead = true; };
  }

  Games.register({
    id: 'qwirkle', title: 'Qwirkle', emoji: '🔷', color: '#e5e1f7', age: 6, players: [2, 4], playersLabel: '2–4 players',
    tagline: 'Match colours or shapes to build lines and spot patterns.',
    about: 'Qwirkle uses colourful tiles with different shapes. Players build lines by matching either colours or shapes without repeating the same combination within a line. Children recognise patterns, evaluate possible placements and think about how their choices affect future turns.',
    tags: ['Logic', 'Strategy'], develops: ['Pattern recognition', 'Logical thinking', 'Planning', 'Decision-making'],
    ask: 'Which placement gives you the best opportunity for your next move?',
    rules: ['You hold six tiles. Tap a tile, then tap a board square to place it. You may place several tiles per turn — all in the same row or column.', 'Every line must be ONE colour with all different shapes, or ONE shape with all different colours. No line can repeat a tile.', 'Score 1 point per tile in every line you touch. Completing a line of six is a “Qwirkle”: +6 bonus!', 'Can’t play? Swap tiles. The game ends when the bag is empty and someone uses their last tile (+6).'],
    engine: { initial, evaluate, allPlays, aiPlay, commit, swap, passTurn },
    mount,
  });
})();
