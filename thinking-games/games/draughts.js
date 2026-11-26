/* DRAUGHTS (English / American checkers): forced captures, multi-jumps, kings, alpha-beta AI. */
(function () {
  const { h, svg } = Games;

  function initial() {
    const b = new Array(64).fill('');
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if ((r + c) % 2 === 1) { if (r < 3) b[r * 8 + c] = 'b'; else if (r > 4) b[r * 8 + c] = 'w'; }
    return { b, turn: 'w', quiet: 0, last: null };
  }
  const colOf = (p) => p.toLowerCase();
  const isKing = (p) => p === 'W' || p === 'B';

  function movesFor(s) {
    const { b, turn } = s, opp = turn === 'w' ? 'b' : 'w', jumps = [], steps = [];
    for (let i = 0; i < 64; i++) {
      const p = b[i]; if (!p || colOf(p) !== turn) continue;
      const king = isKing(p), fwd = turn === 'w' ? -1 : 1, lastRow = turn === 'w' ? 0 : 7;
      const dirs = [];
      for (const dc of [-1, 1]) { dirs.push([fwd, dc]); if (king) dirs.push([-fwd, dc]); }
      // simple steps
      for (const [dr, dc] of dirs) {
        const r = (i >> 3) + dr, c = (i & 7) + dc;
        if (r < 0 || r > 7 || c < 0 || c > 7) continue;
        if (!b[r * 8 + c]) steps.push({ path: [i, r * 8 + c], caps: [] });
      }
      // jumps (DFS)
      const dfs = (at, wasKing, path, caps) => {
        let any = false;
        const ds = [];
        for (const dc of [-1, 1]) { ds.push([fwd, dc]); if (wasKing) ds.push([-fwd, dc]); }
        for (const [dr, dc] of ds) {
          const r1 = (at >> 3) + dr, c1 = (at & 7) + dc, r2 = r1 + dr, c2 = c1 + dc;
          if (r2 < 0 || r2 > 7 || c2 < 0 || c2 > 7) continue;
          const over = r1 * 8 + c1, land = r2 * 8 + c2;
          if (b[over] && colOf(b[over]) === opp && !caps.includes(over) && (!b[land] || land === i)) {
            any = true;
            const promoted = !wasKing && r2 === lastRow;
            if (promoted) jumps.push({ path: [...path, land], caps: [...caps, over] });
            else dfs(land, wasKing, [...path, land], [...caps, over]);
          }
        }
        if (!any && caps.length) jumps.push({ path, caps });
      };
      dfs(i, king, [i], []);
    }
    return jumps.length ? jumps : steps;
  }

  function apply(s, m) {
    const b = s.b.slice(), from = m.path[0], to = m.path[m.path.length - 1];
    let p = b[from]; b[from] = '';
    for (const c of m.caps) b[c] = '';
    if (!isKing(p) && (to >> 3) === (s.turn === 'w' ? 0 : 7)) p = p.toUpperCase();
    b[to] = p;
    return { b, turn: s.turn === 'w' ? 'b' : 'w', quiet: m.caps.length || !isKing(s.b[from]) ? 0 : s.quiet + 1, last: m };
  }
  function status(s) {
    const ms = movesFor(s);
    if (!ms.length) return { over: true, winner: s.turn === 'w' ? 'b' : 'w' };
    if (s.quiet >= 80) return { over: true, draw: true };
    return { over: false, moves: ms };
  }

  function evaluate(s) { // white's perspective
    let v = 0;
    for (let i = 0; i < 64; i++) {
      const p = s.b[i]; if (!p) continue;
      const w = colOf(p) === 'w', r = i >> 3, c = i & 7;
      let x = isKing(p) ? 170 : 100 + (w ? 7 - r : r) * 4;
      if (!isKing(p) && ((w && r === 7) || (!w && r === 0))) x += 6; // back-rank guard
      if (c === 0 || c === 7) x -= 2; else x += 1;
      v += w ? x : -x;
    }
    return v;
  }
  function negamax(s, d, a, b) {
    const ms = movesFor(s);
    if (!ms.length) return -10000 - d;
    if (d === 0) return (s.turn === 'w' ? 1 : -1) * evaluate(s);
    let best = -Infinity;
    ms.sort((x, y) => y.caps.length - x.caps.length);
    for (const m of ms) {
      const v = -negamax(apply(s, m), d - 1, -b, -a);
      if (v > best) best = v; if (best > a) a = best; if (a >= b) break;
    }
    return best;
  }
  function bestMove(s, level) {
    const ms = movesFor(s); if (!ms.length) return null;
    if (level === 'easy' && Math.random() < 0.35) return Games.pick(ms);
    const depth = level === 'hard' ? 7 : level === 'easy' ? 2 : 4;
    let best = [], bv = -Infinity;
    for (const m of ms) {
      const v = -negamax(apply(s, m), depth - 1, -Infinity, Infinity) + Math.random() * 3;
      if (v > bv) { bv = v; best = [m]; }
    }
    return best[0];
  }

  function mount(el, cfg, ctx) {
    let s = initial(), hist = [], cur = [], over = false, busy = false, dead = false;
    let showDanger = localStorage.getItem('tg.draughts.danger') !== '0';
    const msg = h('div', { class: 'msg' }), dot = h('div', { class: 'dot' }), banner = h('div');
    const coach = h('div', { class: 'coach' });
    const board = svg('svg', { viewBox: '0 0 360 360', class: 'noselect', style: 'width:min(100%,560px);height:auto;touch-action:manipulation', role: 'grid', 'aria-label': 'Draughts board' });
    const undoBtn = h('button', { class: 'btn sm', onclick: undo }, '↶ Take back');
    const dangerBox = h('input', { type: 'checkbox', onchange: () => { showDanger = dangerBox.checked; localStorage.setItem('tg.draughts.danger', showDanger ? '1' : '0'); draw(); } }); dangerBox.checked = showDanger;
    el.append(h('div', { class: 'status' }, dot, msg), h('div', { class: 'boardwrap' }, board), h('div', { class: 'toolbar' }, undoBtn, h('label', { class: 'toggle', title: 'Red rings mark pieces your opponent could jump next turn.' }, dangerBox, 'Show danger')), coach, banner);
    const threatened = (state) => { const flip = { ...state, turn: state.turn === 'w' ? 'b' : 'w' }; const ms = movesFor(flip); return new Set(ms.length && ms[0].caps.length ? ms.flatMap((m) => m.caps) : []); };
    const humanTurn = () => !Games.isAI(cfg, s.turn === 'w' ? 0 : 1);
    let legalNow = movesFor(s);
    const candidates = () => legalNow.filter((m) => cur.every((sq, k) => m.path[k] === sq));
    const nextSquares = () => cur.length ? [...new Set(candidates().filter((m) => m.path.length > cur.length).map((m) => m.path[cur.length]))] : [];
    const startSquares = () => new Set(legalNow.map((m) => m.path[0]));

    function unsafeAt(n) { // would the piece be jumpable after a move ending on n?
      const done = candidates().filter((m) => m.path[m.path.length - 1] === n && m.path.length === cur.length + 1);
      return done.length > 0 && done.every((m) => threatened({ ...apply(s, m), turn: s.turn }).has(n)); // threatened() looks at the opponent's replies
    }
    function draw() {
      board.replaceChildren();
      const nexts = nextSquares(), starts = startSquares();
      for (let i = 0; i < 64; i++) {
        const r = i >> 3, c = i & 7, dark = (r + c) % 2 === 1;
        let fill = dark ? '#8a5a3b' : '#f1deb8';
        if (dark && s.last && (s.last.path[0] === i || s.last.path[s.last.path.length - 1] === i)) fill = '#a6803e';
        board.append(svg('rect', { x: c * 45, y: r * 45, width: 45, height: 45, fill, onclick: () => click(i) }));
      }
      for (let i = 0; i < 64; i++) {
        const p = s.b[i]; if (!p) continue;
        const w = colOf(p) === 'w', x = (i & 7) * 45 + 22.5, y = (i >> 3) * 45 + 22.5;
        const sel = cur[0] === i, can = humanTurn() && !over && !busy && starts.has(i) && !cur.length;
        board.append(svg('circle', { cx: x, cy: y + 2, r: 17, fill: 'rgba(0,0,0,.3)', 'pointer-events': 'none' }));
        board.append(svg('circle', { cx: x, cy: y, r: 17, fill: w ? '#fafafa' : '#b3262a', stroke: sel ? '#2e9e6a' : can ? '#ffd23f' : w ? '#999' : '#6b0d10', 'stroke-width': sel || can ? 4 : 2, onclick: () => click(i) }));
        board.append(svg('circle', { cx: x, cy: y, r: 11, fill: 'none', stroke: w ? '#ccc' : '#e0605f', 'stroke-width': 1.5, 'pointer-events': 'none' }));
        if (isKing(p)) board.append(svg('text', { x, y: y + 6, 'text-anchor': 'middle', 'font-size': 17, fill: w ? '#c8861a' : '#ffd23f', 'pointer-events': 'none' }, '♛︎'));
      }
      if (showDanger && humanTurn() && !over) threatened(s).forEach((i) => board.append(svg('circle', { cx: (i & 7) * 45 + 22.5, cy: (i >> 3) * 45 + 22.5, r: 21, fill: 'none', stroke: '#d1493f', 'stroke-width': 3.5, 'pointer-events': 'none' })));
      for (const n of nexts) board.append(svg('circle', { cx: (n & 7) * 45 + 22.5, cy: (n >> 3) * 45 + 22.5, r: 9, fill: showDanger && unsafeAt(n) ? 'rgba(209,73,63,.95)' : 'rgba(255,210,63,.9)', stroke: '#6b4b00', 'stroke-width': 2, 'pointer-events': 'none' }));
    }
    function refresh() {
      legalNow = movesFor(s);
      const st = status(s); over = st.over;
      dot.style.background = s.turn === 'w' ? '#fafafa' : '#b3262a';
      const who = s.turn === 'w' ? 'White' : 'Red';
      if (st.over) {
        const t = st.draw ? 'Draw — neither side can make progress.' : `${st.winner === 'w' ? 'White' : 'Red'} wins!`;
        msg.textContent = t; banner.replaceChildren(h('div', { class: 'banner' }, t, h('br'), h('button', { class: 'btn', onclick: ctx.restart }, 'Play again')));
        ctx.finish(!st.draw && (cfg.humans === 2 || st.winner === 'w'));
      } else {
        const forced = legalNow[0].caps.length > 0;
        msg.textContent = `${who} to move` + (forced ? ' — you must capture!' : '') + (humanTurn() ? '' : ' — thinking…');
      }
      coach.innerHTML = humanTurn() && !over ? '<b>Think first:</b> what might happen if your opponent moves that piece?' : '&nbsp;';
      undoBtn.disabled = !hist.length || busy; draw();
    }
    function play(m) { Games.sound(m.caps.length ? 'capture' : 'move'); const crowned = !/[WB]/.test(s.b[m.path[0]]) && /[WB]/.test(apply(s, m).b[m.path[m.path.length - 1]]); hist.push(s); s = apply(s, m); cur = []; if (crowned) setTimeout(() => Games.sound('good'), 150); refresh(); maybeAI(); }
    function click(i) {
      if (over || busy || !humanTurn()) return;
      if (!cur.length) { if (startSquares().has(i)) { cur = [i]; Games.sound('select'); draw(); } return; }
      if (nextSquares().includes(i)) {
        cur.push(i);
        const done = candidates().find((m) => m.path.length === cur.length);
        if (done) return play(done);
        return draw();
      }
      cur = startSquares().has(i) && i !== cur[0] ? [i] : []; draw();
    }
    function maybeAI() {
      if (over || humanTurn() || dead) return;
      busy = true; refresh();
      setTimeout(() => { if (dead) return; const m = bestMove(s, cfg.level); busy = false; if (m) play(m); }, 400);
    }
    function undo() {
      if (!hist.length || busy) return;
      do { s = hist.pop(); } while (hist.length && !humanTurn() && cfg.humans < 2);
      cur = []; banner.replaceChildren(); refresh();
    }
    refresh(); maybeAI();
    return () => { dead = true; };
  }

  Games.register({
    id: 'draughts', title: 'Draughts', region: 'Checkers', emoji: '⛀', color: '#f5e1cf', age: 6, players: [2, 2], playersLabel: '2 players',
    tagline: 'Jump, capture and crown your pieces — a friendly start in strategy.',
    about: 'Draughts teaches children to anticipate their opponent’s movements, recognise opportunities and plan their next steps. It is an accessible introduction to strategy.',
    tags: ['Strategy', 'Logic'], develops: ['Logical reasoning', 'Planning', 'Patience', 'Anticipation'],
    ask: 'What might happen if your opponent moves that piece?',
    rules: ['Pieces move one step diagonally forward onto empty dark squares. You play White (bottom).', 'Jump over an opponent’s piece to capture it. If a capture is possible, you must take it — keep tapping the yellow dots to chain jumps.', 'Reach the far row to be crowned a king: kings move and capture backwards too. “Show danger” rings pieces that can be jumped and turns risky landing dots red.', 'Win by capturing every opposing piece or leaving them with no legal move.'],
    engine: { initial, movesFor, apply, status, bestMove },
    mount,
  });
})();
