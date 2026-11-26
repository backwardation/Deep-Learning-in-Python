/* BLOKUS: 20x20 board, 21 polyomino pieces per player, corner-touching rule, 2–4 players. */
(function () {
  const { h, svg } = Games;
  const S = 20;
  const COLORS = ['#2f6fd6', '#f2c200', '#d1493f', '#2e9e6a'];
  const NAMES = ['Blue', 'Yellow', 'Red', 'Green'];
  const STARTS = [[0, 0], [S - 1, 0], [S - 1, S - 1], [0, S - 1]];
  const CORNERS = { 2: [0, 2], 3: [0, 1, 2], 4: [0, 1, 2, 3] };

  const SHAPES = {
    I1: 'X', I2: 'XX', I3: 'XXX', V3: 'X./XX', I4: 'XXXX', L4: 'X./X./XX', T4: 'XXX/.X.', O4: 'XX/XX', S4: '.XX/XX.',
    F: '.XX/XX./.X.', I5: 'XXXXX', L5: 'X./X./X./XX', N: '.X/.X/XX/X.', P: 'XX/XX/X.', T5: 'XXX/.X./.X.', U: 'X.X/XXX',
    V5: 'X../X../XXX', W: 'X../XX./.XX', X: '.X./XXX/.X.', Y: '.X/XX/.X/.X', Z: 'XX./.X./.XX',
  };
  const norm = (cells) => { const mr = Math.min(...cells.map((c) => c[0])), mc = Math.min(...cells.map((c) => c[1])); return cells.map(([r, c]) => [r - mr, c - mc]).sort((a, b) => a[0] - b[0] || a[1] - b[1]); };
  const rot = (cells) => norm(cells.map(([r, c]) => [c, -r]));
  const flip = (cells) => norm(cells.map(([r, c]) => [r, -c]));
  const PIECES = Object.entries(SHAPES).map(([id, str]) => {
    const base = []; str.split('/').forEach((row, r) => [...row].forEach((ch, c) => { if (ch === 'X') base.push([r, c]); }));
    const seen = new Set(), orients = [];
    let cur = norm(base);
    for (const f of [0, 1]) { for (let k = 0; k < 4; k++) { const key = JSON.stringify(cur); if (!seen.has(key)) { seen.add(key); orients.push(cur); } cur = rot(cur); } cur = flip(cur); }
    return { id, size: base.length, orients };
  });

  function initial(n) {
    return { n, corner: CORNERS[n], board: new Array(S * S).fill(-1), left: Array.from({ length: n }, () => PIECES.map((_, i) => i)), turn: 0, passed: new Array(n).fill(false), placed: new Array(n).fill(0), lastOne: new Array(n).fill(false), last: [] };
  }
  const inB = (r, c) => r >= 0 && r < S && c >= 0 && c < S;
  const EDGE = [[1, 0], [-1, 0], [0, 1], [0, -1]], DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

  function legalAt(s, seat, cells) {
    const first = s.placed[seat] === 0, [sr, sc] = [STARTS[s.corner[seat]][1], STARTS[s.corner[seat]][0]];
    let corner = false;
    for (const [r, c] of cells) {
      if (!inB(r, c) || s.board[r * S + c] !== -1) return false;
      for (const [dr, dc] of EDGE) if (inB(r + dr, c + dc) && s.board[(r + dr) * S + c + dc] === seat) return false;
      if (first) { if (r === sr && c === sc) corner = true; }
      else for (const [dr, dc] of DIAG) if (inB(r + dr, c + dc) && s.board[(r + dr) * S + c + dc] === seat) corner = true;
    }
    return corner;
  }
  function anchors(s, seat) { // empty cells where this colour could attach
    const out = [];
    if (s.placed[seat] === 0) { const [x, y] = STARTS[s.corner[seat]]; return s.board[y * S + x] === -1 ? [[y, x]] : []; }
    for (let r = 0; r < S; r++) for (let c = 0; c < S; c++) {
      if (s.board[r * S + c] !== -1) continue;
      let ok = false, bad = false;
      for (const [dr, dc] of EDGE) if (inB(r + dr, c + dc) && s.board[(r + dr) * S + c + dc] === seat) bad = true;
      if (bad) continue;
      for (const [dr, dc] of DIAG) if (inB(r + dr, c + dc) && s.board[(r + dr) * S + c + dc] === seat) ok = true;
      if (ok) out.push([r, c]);
    }
    return out;
  }
  function legalMoves(s, seat, limitPieces) {
    const an = anchors(s, seat), out = [], seen = new Set();
    for (const pi of s.left[seat]) {
      if (limitPieces && !limitPieces.includes(pi)) continue;
      PIECES[pi].orients.forEach((cells, oi) => {
        for (const [ar, ac] of an) for (const [pr, pc] of cells) {
          const placed = cells.map(([r, c]) => [r - pr + ar, c - pc + ac]);
          const k = pi + ':' + oi + ':' + placed[0];
          if (seen.has(k)) continue; seen.add(k);
          if (legalAt(s, seat, placed)) out.push({ pi, oi, cells: placed });
        }
      });
    }
    return out;
  }
  function place(s, seat, mv) {
    const board = s.board.slice(); mv.cells.forEach(([r, c]) => { board[r * S + c] = seat; });
    const left = s.left.map((a) => a.slice()); left[seat] = left[seat].filter((i) => i !== mv.pi);
    const placed = s.placed.slice(); placed[seat]++;
    const lastOne = s.lastOne.slice(); lastOne[seat] = PIECES[mv.pi].size === 1;
    return { ...s, board, left, placed, lastOne, turn: nextTurn({ ...s, left }, seat), last: mv.cells };
  }
  function nextTurn(s, seat) { for (let k = 1; k <= s.n; k++) { const t = (seat + k) % s.n; if (!s.passed[t]) return t; } return seat; }
  const squaresLeft = (s, seat) => s.left[seat].reduce((a, i) => a + PIECES[i].size, 0);
  const scoreOf = (s, seat) => -squaresLeft(s, seat) + (s.left[seat].length === 0 ? 15 + (s.lastOne[seat] ? 5 : 0) : 0);
  const gameOver = (s) => s.passed.every(Boolean);

  function aiMove(s, level) {
    const seat = s.turn, all = legalMoves(s, seat); if (!all.length) return null;
    if (level === 'easy') { const big = all.filter((m) => PIECES[m.pi].size >= 3); return Games.pick(big.length && Math.random() < 0.5 ? big : all); }
    // pre-rank cheaply, then evaluate the best candidates more deeply
    const centre = (m) => m.cells.reduce((a, [r, c]) => a + Math.abs(r - 9.5) + Math.abs(c - 9.5), 0) / m.cells.length;
    const early = s.placed[seat] < 6;
    const cheap = (m) => PIECES[m.pi].size * 4 - (early ? centre(m) * 0.6 : 0) + Math.random() * 1.5;
    all.sort((a, b) => cheap(b) - cheap(a));
    const cand = all.slice(0, level === 'hard' ? 60 : 25);
    const before = anchors(s, seat).length, oppBefore = s.passed.map((p, o) => (o === seat || p ? 0 : anchors(s, o).length));
    let best = null, bv = -Infinity;
    for (const m of cand) {
      const ns = place(s, seat, m); const mine = anchors(ns, seat).length - before;
      let opp = 0; if (level === 'hard') s.passed.forEach((p, o) => { if (o !== seat && !p) opp += oppBefore[o] - anchors(ns, o).length; });
      const v = PIECES[m.pi].size * 3 + mine * 1.2 + opp * 1.6 - (early ? centre(m) * 0.5 : 0) + Math.random();
      if (v > bv) { bv = v; best = m; }
    }
    return best;
  }

  function pieceSvg(cells, size, color, extra) {
    const w = Math.max(...cells.map((c) => c[1])) + 1, hh = Math.max(...cells.map((c) => c[0])) + 1;
    const g = svg('svg', { viewBox: `0 0 ${w * 10} ${hh * 10}`, width: w * size, height: hh * size, ...(extra || {}) });
    cells.forEach(([r, c]) => g.append(svg('rect', { x: c * 10 + .5, y: r * 10 + .5, width: 9, height: 9, rx: 1.5, fill: color, stroke: 'rgba(0,0,0,.35)', 'stroke-width': .6 })));
    return g;
  }

  function mount(el, cfg, ctx) {
    const n = cfg.players; let s = initial(n), selPi = -1, oi = 0, ghost = null, over = false, busy = false, dead = false, hintMv = null, note = '';
    const msg = h('div', { class: 'msg' }), dot = h('div', { class: 'dot' }), banner = h('div'), coach = h('div', { class: 'coach' });
    const scoresEl = h('div', { class: 'scores' });
    const C = 22;
    const board = svg('svg', { viewBox: `0 0 ${S * C} ${S * C}`, class: 'noselect', style: 'width:min(100%,600px);height:auto;touch-action:manipulation;border-radius:10px', role: 'grid', 'aria-label': 'Blokus board' });
    const tray = h('div', { class: 'tray', style: { display: 'flex', flexWrap: 'wrap', gap: '8px', padding: '10px', background: '#fff', borderRadius: '12px', border: '1px solid var(--line)', maxHeight: '260px', overflow: 'auto' } });
    const btn = (t, f) => h('button', { class: 'btn sm', onclick: f }, t);
    const rotB = btn('⟳ Rotate', () => { oi = (oi + 1) % PIECES[selPi].orients.length; refresh(); }), flipB = btn('⇋ Flip', flip2), passB = btn('Pass', () => doPass()), hintB = btn('💡 Hint', hint);
    el.append(h('div', { class: 'status' }, dot, msg), scoresEl, h('div', { class: 'boardwrap' }, board), h('div', { class: 'toolbar' }, rotB, flipB, hintB, passB), tray, coach, banner);
    const humanTurn = () => !Games.isAI(cfg, s.turn);
    const orient = () => PIECES[selPi].orients[oi];
    function flip2() { // jump to the next orientation that is a mirror image
      const cur = JSON.stringify(orient()), fl = JSON.stringify(flip(orient())); const idx = PIECES[selPi].orients.findIndex((o) => JSON.stringify(o) === fl); if (idx >= 0 && fl !== cur) oi = idx; refresh();
    }
    const centreCell = (cells) => { const mr = cells.reduce((a, c) => a + c[0], 0) / cells.length, mc = cells.reduce((a, c) => a + c[1], 0) / cells.length; return cells.reduce((b, c) => (Math.hypot(c[0] - mr, c[1] - mc) < Math.hypot(b[0] - mr, b[1] - mc) ? c : b)); };
    const ghostCells = () => { if (!ghost || selPi < 0) return null; const cells = orient(), [pr, pc] = centreCell(cells); return cells.map(([r, c]) => [r - pr + ghost[0], c - pc + ghost[1]]); };

    function drawBoard() {
      board.replaceChildren(svg('rect', { width: S * C, height: S * C, fill: '#1e2a44', rx: 8 }));
      const gc = ghostCells(), ok = gc && humanTurn() && legalAt(s, s.turn, gc), gset = new Set((gc || []).map((c) => c[0] * S + c[1])), lastSet = new Set(s.last.map(([r, c]) => r * S + c));
      const hset = new Set(hintMv ? hintMv.cells.map(([r, c]) => r * S + c) : []);
      for (let i = 0; i < S * S; i++) {
        const r = Math.floor(i / S), c = i % S, v = s.board[i];
        let fill = '#2a3858';
        if (v >= 0) fill = COLORS[s.corner[v]];
        board.append(svg('rect', { x: c * C + 1, y: r * C + 1, width: C - 2, height: C - 2, rx: 3, fill, stroke: lastSet.has(i) ? '#fff' : 'none', 'stroke-width': 2, onclick: () => cellClick(r, c), onmouseenter: () => { if (selPi >= 0 && humanTurn() && !busy && !(ghost && ghost[0] === r && ghost[1] === c)) { ghost = [r, c]; drawBoard(); } } }));
        if (v < 0 && hset.has(i)) board.append(svg('rect', { x: c * C + 2, y: r * C + 2, width: C - 4, height: C - 4, rx: 3, fill: 'rgba(255,255,255,.55)', 'pointer-events': 'none' }));
      }
      STARTS.forEach(([x, y], k) => { if (s.corner.includes(k) && s.board[y * S + x] === -1) board.append(svg('text', { x: x * C + C / 2, y: y * C + C / 2 + 5, 'text-anchor': 'middle', 'font-size': 14, fill: COLORS[k], 'pointer-events': 'none' }, '★')); });
      if (humanTurn() && !over && !busy) anchors(s, s.turn).forEach(([r, c]) => board.append(svg('circle', { cx: c * C + C / 2, cy: r * C + C / 2, r: 2.6, fill: '#fff', opacity: .55, 'pointer-events': 'none' })));
      if (gc) gc.forEach(([r, c]) => { if (inB(r, c)) board.append(svg('rect', { x: c * C + 1, y: r * C + 1, width: C - 2, height: C - 2, rx: 3, fill: ok ? COLORS[s.corner[s.turn]] : '#ff4d4d', opacity: .7, 'pointer-events': 'none', stroke: '#fff', 'stroke-width': 1.5 })); });
    }
    function drawTray() {
      tray.replaceChildren();
      const fits = humanTurn() && !over ? new Set(legalMoves(s, s.turn).map((m) => m.pi)) : new Set();
      if (!humanTurn() || over) { tray.append(h('span', { class: 'hint' }, over ? 'Game over.' : 'Waiting for the computer…')); return; }
      s.left[s.turn].forEach((pi) => {
        const b = h('button', { class: 'piece', style: { border: pi === selPi ? '3px solid #111' : '2px solid transparent', background: pi === selPi ? '#fff6d6' : '#f4f1e8', borderRadius: '10px', padding: '6px', cursor: 'pointer', opacity: fits.has(pi) ? 1 : 0.35 }, title: fits.has(pi) ? '' : 'This piece doesn’t fit anywhere right now', 'aria-label': `Piece ${PIECES[pi].id}, ${PIECES[pi].size} squares${fits.has(pi) ? '' : ', no room for it now'}`, onclick: () => { selPi = pi; oi = 0; note = ''; Games.sound('select'); refresh(); } }, pieceSvg(PIECES[pi].orients[pi === selPi ? oi : 0], 8, COLORS[s.corner[s.turn]]));
        tray.append(b);
      });
    }
    function refresh() {
      over = gameOver(s);
      scoresEl.replaceChildren(...Array.from({ length: n }, (_, i) => h('div', { class: 'score' + (i === s.turn && !over ? ' turn' : '') }, h('span', { class: 'dot', style: { background: COLORS[s.corner[i]] } }), `${i < cfg.humans ? (cfg.humans === 1 ? 'You' : NAMES[s.corner[i]]) : NAMES[s.corner[i]] + ' (CPU)'}: ${squaresLeft(s, i)} squares left`)));
      dot.style.background = COLORS[s.corner[s.turn]];
      if (over) {
        const sc = Array.from({ length: n }, (_, i) => scoreOf(s, i)), best = Math.max(...sc), w = sc.map((x, i) => (x === best ? i : -1)).filter((i) => i >= 0);
        const t = w.length > 1 ? 'A tie!' : `${NAMES[s.corner[w[0]]]} wins with ${squaresLeft(s, w[0])} squares left!`;
        msg.textContent = t; banner.replaceChildren(h('div', { class: 'banner' }, t, h('br'), h('button', { class: 'btn', onclick: ctx.restart }, 'Play again'))); ctx.finish(w.length === 1 && w[0] < cfg.humans);
      } else msg.textContent = note || (humanTurn() ? `${NAMES[s.corner[s.turn]]}: pick a piece, then tap the board. ${s.placed[s.turn] === 0 ? 'Your first piece must cover the ★ corner.' : 'New pieces must touch your own by a corner — never by an edge.'}` : `${NAMES[s.corner[s.turn]]} (computer) is thinking…`);
      const my = humanTurn() && !over && !busy;
      rotB.disabled = flipB.disabled = !my || selPi < 0; hintB.disabled = !my; passB.disabled = !my;
      coach.innerHTML = my ? '<b>Think first:</b> if you place that piece there, what options will remain for you later?' : '&nbsp;';
      drawBoard(); drawTray();
    }
    function cellClick(r, c) {
      if (!humanTurn() || over || busy || selPi < 0) return;
      if (!ghost || ghost[0] !== r || ghost[1] !== c) { ghost = [r, c]; drawBoard(); return; } // touch: first tap previews
      const gc = ghostCells();
      if (!legalAt(s, s.turn, gc)) { note = '⚠ That doesn’t fit: it must touch your own piece at a corner only, and stay on empty squares.'; Games.sound('error'); refresh(); return; }
      apply(place(s, s.turn, { pi: selPi, oi, cells: gc }));
    }
    function apply(ns) { Games.sound('move'); s = ns; selPi = -1; ghost = null; hintMv = null; note = ''; refresh(); aiTurn(); }
    function doPass() { if (!legalMoves(s, s.turn).length || confirm('You still have moves. Pass anyway? (You will be out for the rest of the game.)')) { s.passed = s.passed.slice(); s.passed[s.turn] = true; s = { ...s, turn: nextTurn(s, s.turn) }; selPi = -1; ghost = null; refresh(); aiTurn(); } }
    function hint() { const m = aiMove({ ...s }, 'normal'); if (!m) { note = 'You have no legal moves — press Pass.'; } else { hintMv = m; selPi = m.pi; oi = m.oi; ghost = null; note = 'The white squares show one good spot.'; } refresh(); }
    function aiTurn() {
      if (dead || over) return;
      if (s.passed[s.turn]) { s = { ...s, turn: nextTurn(s, s.turn) }; return refresh(); }
      if (humanTurn()) { if (!legalMoves(s, s.turn).length) { note = 'You have no legal moves left.'; s.passed = s.passed.slice(); s.passed[s.turn] = true; s = { ...s, turn: nextTurn(s, s.turn) }; refresh(); return setTimeout(aiTurn, 900); } return; }
      busy = true; refresh();
      setTimeout(() => {
        if (dead) return; busy = false;
        const m = aiMove(s, cfg.level);
        if (m) apply(place(s, s.turn, m)); else { s.passed = s.passed.slice(); s.passed[s.turn] = true; s = { ...s, turn: nextTurn(s, s.turn) }; refresh(); aiTurn(); }
      }, 500);
    }
    refresh(); aiTurn();
    const onKey = (e) => {
      if (selPi < 0 || !humanTurn() || busy || over || /input|textarea/i.test(e.target.tagName)) return;
      if (e.key === 'r' || e.key === 'R') { oi = (oi + 1) % PIECES[selPi].orients.length; refresh(); }
      else if (e.key === 'f' || e.key === 'F') flip2();
      else if (e.key === 'Escape') { selPi = -1; ghost = null; refresh(); }
    };
    document.addEventListener('keydown', onKey);
    return () => { dead = true; document.removeEventListener('keydown', onKey); };
  }

  Games.register({
    id: 'blokus', title: 'Blokus', emoji: '🟦', color: '#dbe8fb', age: 7, players: [2, 4], playersLabel: '2–4 players',
    tagline: 'Fit odd-shaped pieces together while fighting for space.',
    about: 'Blokus challenges children to fit differently shaped pieces onto a shared board while competing for space. They must think spatially, plan their placements and anticipate how other players may block their options.',
    tags: ['Spatial', 'Strategy', 'Planning'], develops: ['Spatial reasoning', 'Planning', 'Adaptability', 'Strategic thinking'],
    ask: 'If you place that piece there, what options will remain for you later?',
    rules: ['Your first piece must cover your ★ corner.', 'Every new piece must touch one of your own pieces at a corner only — never along an edge. (White dots show where you can attach.)', 'You may touch other colours any way you like. Tap a piece, rotate (R) or flip (F) it, then tap the board (tap twice on a touch screen). Faded pieces have no room left.', 'When nobody can move, the player with the fewest squares left wins. Using all 21 pieces earns bonus points.'],
    engine: { initial, legalMoves, legalAt, place, aiMove, scoreOf, gameOver, PIECES },
    mount,
  });
})();
