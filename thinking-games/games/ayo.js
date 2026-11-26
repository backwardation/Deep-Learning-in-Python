/* AYO / OWARE (Abapa rules): sowing, captures of 2–3, grand-slam rule, feeding rule, minimax AI. */
(function () {
  const { h, svg } = Games;
  const side = (p) => (p === 0 ? [0, 5] : [6, 11]);
  const ownerOf = (i) => (i < 6 ? 0 : 1);

  function initial() { return { pits: new Array(12).fill(4), store: [0, 0], turn: 0, quiet: 0 }; }

  function rawMoves(s) {
    const [a, b] = side(s.turn), out = [];
    for (let i = a; i <= b; i++) if (s.pits[i] > 0) out.push(i);
    return out;
  }
  /** Sow from pit i. Returns {state, path, captured} (turn already passed to opponent). */
  function sow(s, i) {
    const pits = s.pits.slice(), store = s.store.slice(), path = [];
    let n = pits[i], at = i; pits[i] = 0;
    while (n > 0) { at = (at + 1) % 12; if (at === i) continue; pits[at]++; path.push(at); n--; }
    let captured = [];
    if (ownerOf(at) !== s.turn && (pits[at] === 2 || pits[at] === 3)) {
      let k = at; const take = [];
      while (ownerOf(k) !== s.turn && (pits[k] === 2 || pits[k] === 3)) { take.push(k); k = (k + 11) % 12; if (ownerOf(k) === s.turn) break; }
      const [oa, ob] = side(1 - s.turn);
      let left = 0; for (let j = oa; j <= ob; j++) if (!take.includes(j)) left += pits[j];
      if (left > 0) { // grand slam: capture nothing
        captured = take;
        for (const j of take) { store[s.turn] += pits[j]; pits[j] = 0; }
      }
    }
    return { state: { pits, store, turn: 1 - s.turn, quiet: captured.length ? 0 : s.quiet + 1 }, path, captured, from: i };
  }
  function opponentEmpty(s) { const [a, b] = side(1 - s.turn); for (let i = a; i <= b; i++) if (s.pits[i]) return false; return true; }
  function legalMoves(s) {
    const ms = rawMoves(s);
    if (!opponentEmpty(s)) return ms;
    return ms.filter((i) => { const [oa, ob] = side(1 - s.turn); const r = sow(s, i).state; for (let j = oa; j <= ob; j++) if (r.pits[j]) return true; return false; });
  }
  function finalize(s) { // collect remaining seeds when play can't continue
    const store = s.store.slice();
    for (let i = 0; i < 12; i++) store[ownerOf(i)] += s.pits[i];
    return { ...s, pits: new Array(12).fill(0), store };
  }
  function status(s) {
    if (s.store[0] >= 25) return { over: true, winner: 0, state: s };
    if (s.store[1] >= 25) return { over: true, winner: 1, state: s };
    if (!legalMoves(s).length || s.quiet >= 80) {
      const f = finalize(s);
      return { over: true, winner: f.store[0] === f.store[1] ? -1 : f.store[0] > f.store[1] ? 0 : 1, state: f };
    }
    return { over: false };
  }

  function evalFor(s, p) {
    const f = status(s);
    if (f.over) { const d = f.state.store[p] - f.state.store[1 - p]; return d > 0 ? 1000 + d : d < 0 ? -1000 + d : 0; }
    const mine = s.pits.slice(...side(p).map((x, k) => x + k)).reduce((a, b) => a + b, 0), theirs = s.pits.slice(...side(1 - p).map((x, k) => x + k)).reduce((a, b) => a + b, 0);
    const vuln = s.pits.slice(...side(p).map((x, k) => x + k)).filter((x) => x === 1 || x === 2).length;
    return (s.store[p] - s.store[1 - p]) * 10 + (mine - theirs) * 0.5 - vuln * 2;
  }
  function search(s, d, p, a, b) {
    const f = status(s); if (f.over || d === 0) return evalFor(s, p);
    const ms = legalMoves(s);
    if (s.turn === p) { let v = -Infinity; for (const m of ms) { v = Math.max(v, search(sow(s, m).state, d - 1, p, a, b)); a = Math.max(a, v); if (a >= b) break; } return v; }
    let v = Infinity; for (const m of ms) { v = Math.min(v, search(sow(s, m).state, d - 1, p, a, b)); b = Math.min(b, v); if (a >= b) break; } return v;
  }
  function bestMove(s, level) {
    const ms = legalMoves(s); if (!ms.length) return null;
    if (level === 'easy' && Math.random() < 0.45) return Games.pick(ms);
    const depth = level === 'hard' ? 9 : level === 'easy' ? 2 : 5;
    let best = [], bv = -Infinity;
    for (const m of ms) { const v = search(sow(s, m).state, depth - 1, s.turn, -Infinity, Infinity) + Math.random() * 0.5; if (v > bv) { bv = v; best = [m]; } }
    return best[0];
  }

  function mount(el, cfg, ctx) {
    let preview = -1; let s = initial(), over = false, busy = false, dead = false, shown = s.pits.slice(), hand = 0, hl = new Set(), hist = [];
    const msg = h('div', { class: 'msg' }), dot = h('div', { class: 'dot' }), banner = h('div'), coach = h('div', { class: 'coach' });
    const scoreEls = [h('span', {}, '0'), h('span', {}, '0')];
    const scores = h('div', { class: 'scores' },
      h('div', { class: 'score' }, h('span', { class: 'dot', style: { background: '#e8743b' } }), 'Bottom (you): ', scoreEls[0]),
      h('div', { class: 'score' }, h('span', { class: 'dot', style: { background: '#3b7be8' } }), 'Top: ', scoreEls[1]), h('small', { class: 'hint' }, 'First to capture 25 seeds wins.'));
    const board = svg('svg', { viewBox: '0 0 400 190', class: 'noselect', style: 'width:min(100%,640px);height:auto', role: 'group', 'aria-label': 'Ayo board' });
    const undoBtn = h('button', { class: 'btn sm', onclick: undo }, '↶ Take back');
    el.append(h('div', { class: 'status' }, dot, msg), scores, h('div', { class: 'boardwrap' }, board), h('div', { class: 'toolbar' }, undoBtn), coach, banner);
    const humanTurn = () => !Games.isAI(cfg, s.turn);
    const pos = (i) => i < 6 ? { x: 40 + i * 64, y: 135 } : { x: 40 + (11 - i) * 64, y: 55 };

    function seedsAt(i, n) {
      const { x, y } = pos(i), out = [];
      const k = Math.min(n, 18);
      for (let j = 0; j < k; j++) {
        const ang = (j * 2.4) + i, rad = 4 + Math.sqrt(j) * 5.2;
        out.push(svg('circle', { cx: x + Math.cos(ang) * rad, cy: y - 6 + Math.sin(ang) * rad * 0.8, r: 4.2, fill: ['#7a4a21', '#a8662b', '#5b3416'][(j + i) % 3], stroke: '#2b1708', 'stroke-width': .6, 'pointer-events': 'none' }));
      }
      return out;
    }
    function draw() {
      board.replaceChildren(svg('rect', { x: 2, y: 8, width: 396, height: 174, rx: 26, fill: '#8b5a2b' }), svg('rect', { x: 8, y: 14, width: 384, height: 162, rx: 22, fill: '#a9743c' }));
      const canMove = humanTurn() && !over && !busy ? new Set(legalMoves(s)) : new Set();
      const pv = preview >= 0 && !busy ? sow(s, preview) : null;
      for (let i = 0; i < 12; i++) {
        const { x, y } = pos(i), top = i >= 6;
        board.append(svg('ellipse', { cx: x, cy: y, rx: 28, ry: 30, fill: hl.has(i) ? '#ffe08a' : canMove.has(i) ? '#6b4423' : '#4f3118', stroke: canMove.has(i) ? '#ffd23f' : '#2b1708', 'stroke-width': canMove.has(i) ? 3 : 2, style: canMove.has(i) ? 'cursor:pointer' : '', onclick: () => click(i), role: 'button', 'aria-label': `Pit ${i + 1}, ${shown[i]} seeds` }));
        board.append(...seedsAt(i, shown[i]));
        if (pv) {
          if (i === preview) board.append(svg('ellipse', { cx: x, cy: y, rx: 31, ry: 33, fill: 'none', stroke: '#2e9e6a', 'stroke-width': 4, 'pointer-events': 'none' }));
          if (pv.captured.includes(i)) board.append(svg('ellipse', { cx: x, cy: y, rx: 31, ry: 33, fill: 'rgba(209,73,63,.25)', stroke: '#d1493f', 'stroke-width': 4, 'pointer-events': 'none' }));
          else if (i === pv.path[pv.path.length - 1]) board.append(svg('ellipse', { cx: x, cy: y, rx: 31, ry: 33, fill: 'none', stroke: '#fff', 'stroke-width': 3, 'stroke-dasharray': '6 4', 'pointer-events': 'none' }));
          const adds = pv.path.filter((q) => q === i).length;
          if (adds) board.append(svg('text', { x: x + 20, y: top ? y + 26 : y - 18, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 800, fill: '#ffe08a', 'pointer-events': 'none' }, '+' + adds));
        }
        board.append(svg('text', { x, y: top ? y - 34 : y + 46, 'text-anchor': 'middle', 'font-size': 15, 'font-weight': 800, fill: '#fff', 'pointer-events': 'none' }, shown[i]));
      }
      if (hand > 0) board.append(svg('text', { x: 200, y: 98, 'text-anchor': 'middle', 'font-size': 16, 'font-weight': 800, fill: '#fff' }, `In hand: ${hand}`));
      scoreEls[0].textContent = s.store[0]; scoreEls[1].textContent = s.store[1];
    }
    function refresh() {
      const st = status(s); over = st.over; dot.style.background = s.turn === 0 ? '#e8743b' : '#3b7be8';
      if (st.over) {
        const f = st.state, t = st.winner < 0 ? 'A draw — what a balanced game!' : `${st.winner === 0 ? 'Bottom' : 'Top'} wins ${f.store[st.winner]} to ${f.store[1 - st.winner]}!`;
        if (f !== s) { s = f; shown = s.pits.slice(); }
        msg.textContent = t; banner.replaceChildren(h('div', { class: 'banner' }, t, h('br'), h('button', { class: 'btn', onclick: ctx.restart }, 'Play again')));
        ctx.finish(st.winner === 0 || (cfg.humans === 2 && st.winner >= 0));
      } else msg.textContent = `${s.turn === 0 ? 'Bottom' : 'Top'} player: choose a pit` + (humanTurn() ? '' : ' — thinking…') + (opponentEmpty(s) && humanTurn() ? ' (you must give them seeds!)' : '');
      if (preview >= 0 && humanTurn() && !over) {
        const r = sow(s, preview), last = r.path[r.path.length - 1], got = r.state.store[s.turn] - s.store[s.turn];
        let worst = 0; if (!status(r.state).over) for (const m of legalMoves(r.state)) { const rr = sow(r.state, m); worst = Math.max(worst, rr.state.store[r.state.turn] - r.state.store[r.state.turn]); }
        coach.innerHTML = `<b>Preview:</b> ${s.pits[preview]} seeds → your last seed lands in ${last < 6 ? 'your' : 'their'} pit (dashed). ` +
          (got ? `<span class="preview">You capture ${got} seeds!</span> ` : 'No capture. ') + (worst ? `<span class="preview bad">Then they could capture up to ${worst}.</span>` : 'They can’t capture anything straight after.') +
          ' <b>Tap the pit again to sow</b>, or pick another.';
      } else coach.innerHTML = humanTurn() && !over ? '<b>Think first:</b> what happens if you make this move? What opportunities will it create for your opponent? <i>(Tap a pit once to preview it.)</i>' : '&nbsp;';
      undoBtn.disabled = !hist.length || busy; draw();
    }
    async function animate(i) {
      busy = true; undoBtn.disabled = true;
      const r = sow(s, i); hist.push(s);
      shown = s.pits.slice(); hand = shown[i]; shown[i] = 0; hl = new Set([i]); draw();
      for (const p of r.path) { await Games.sleep(230); if (dead) return; shown[p]++; hand--; hl = new Set([p]); Games.sound('tick'); draw(); }
      if (r.captured.length) { hl = new Set(r.captured); Games.sound('capture'); draw(); await Games.sleep(600); if (dead) return; }
      hl = new Set(); hand = 0; s = r.state; shown = s.pits.slice(); busy = false;
      refresh(); maybeAI();
    }
    function click(i) {
      if (over || busy || !humanTurn() || !legalMoves(s).includes(i)) return;
      if (preview === i) { preview = -1; return animate(i); }
      preview = i; Games.sound('select'); refresh();
    }
    function maybeAI() {
      if (over || humanTurn() || dead) return;
      busy = true; refresh();
      setTimeout(() => { if (dead) return; busy = false; const m = bestMove(s, cfg.level); if (m != null) animate(m); }, 500);
    }
    function undo() {
      if (!hist.length || busy) return;
      preview = -1; do { s = hist.pop(); } while (hist.length && !humanTurn() && cfg.humans < 2);
      shown = s.pits.slice(); banner.replaceChildren(); refresh();
    }
    refresh(); maybeAI();
    return () => { dead = true; };
  }

  Games.register({
    id: 'ayo', title: 'Ayo', region: 'Oware · West Africa', emoji: '🌱', color: '#e9f0d4', age: 8, players: [2, 2], playersLabel: '2 players',
    tagline: 'Sow seeds, count carefully, and capture your opponent’s store.',
    about: 'Ayo, also known as Oware, is a traditional West African seed-sowing strategy game. Children must count carefully, anticipate moves, plan their strategy and consider the consequences of each decision.',
    tags: ['Strategy', 'Numbers', 'Traditional'], develops: ['Strategic thinking', 'Numerical reasoning', 'Planning', 'Concentration'],
    ask: 'What happens if you make this move? What opportunities will it create for your opponent?',
    rules: ['Each side has six pits with four seeds. You own the bottom row; seeds travel anticlockwise (right along your row, then left along theirs).', 'Tap a pit once to preview the move (where the last seed lands, what you capture, what they could capture back), then tap it again to sow.', 'If your last seed makes an opponent pit hold exactly 2 or 3, capture it — and keep capturing backwards while pits hold 2 or 3.', 'If your opponent has no seeds, you must play a move that gives them some. Capture 25 seeds to win. (A capture that would take all their seeds is not allowed.)'],
    engine: { initial, legalMoves, sow, status, bestMove },
    mount,
  });
})();
