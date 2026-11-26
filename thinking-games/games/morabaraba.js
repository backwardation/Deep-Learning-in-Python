/* MORABARABA (Southern Africa): 12 cows each, placing → moving → flying, mills remove cows. */
(function () {
  const { h, svg } = Games;
  // point index = ring*8 + p ; p: 0 TL,1 T,2 TR,3 R,4 BR,5 B,6 BL,7 L ; ring 0 outer .. 2 inner
  const D = [150, 100, 50];
  const XY = (i) => {
    const r = i >> 3, p = i & 7, d = D[r];
    const dx = [-1, 0, 1, 1, 1, 0, -1, -1][p], dy = [-1, -1, -1, 0, 1, 1, 1, 0][p];
    return { x: 200 + dx * d, y: 200 + dy * d };
  };
  const ADJ = Array.from({ length: 24 }, (_, i) => {
    const r = i >> 3, p = i & 7, a = [r * 8 + ((p + 1) & 7), r * 8 + ((p + 7) & 7)];
    if (r > 0) a.push((r - 1) * 8 + p); if (r < 2) a.push((r + 1) * 8 + p);
    return a;
  });
  const MILLS = [];
  for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) MILLS.push([r * 8 + 2 * k, r * 8 + ((2 * k + 1) & 7), r * 8 + ((2 * k + 2) & 7)]);
  for (let p = 0; p < 8; p++) MILLS.push([p, 8 + p, 16 + p]);
  const MILLS_AT = Array.from({ length: 24 }, (_, i) => MILLS.filter((m) => m.includes(i)));

  const initial = () => ({ b: new Array(24).fill(0), hand: [12, 12], turn: 0, last: null, quiet: 0 });
  const inMill = (b, i) => MILLS_AT[i].some((m) => m.every((x) => b[x] === b[i]));
  const total = (s, p) => s.hand[p] + s.b.filter((x) => x === p + 1).length;

  function removable(b, opp) {
    const mine = []; b.forEach((x, i) => { if (x === opp + 1) mine.push(i); });
    const free = mine.filter((i) => !inMill(b, i));
    return free.length ? free : mine;
  }
  /** Base moves (no capture choice yet): {from:-1|i, to} */
  function baseMoves(s) {
    const p = s.turn, v = p + 1, out = [];
    if (s.hand[p] > 0) { s.b.forEach((x, i) => { if (!x) out.push({ from: -1, to: i }); }); return out; }
    const fly = total(s, p) === 3;
    s.b.forEach((x, i) => { if (x !== v) return; (fly ? s.b.map((_, j) => j) : ADJ[i]).forEach((j) => { if (!s.b[j]) out.push({ from: i, to: j }); }); });
    return out;
  }
  function place(s, m, take = -1) {
    const b = s.b.slice(), p = s.turn, hand = s.hand.slice();
    if (m.from < 0) hand[p]--; else b[m.from] = 0;
    b[m.to] = p + 1;
    if (take >= 0) b[take] = 0;
    return { b, hand, turn: 1 - p, last: { ...m, take }, quiet: take >= 0 || m.from < 0 ? 0 : s.quiet + 1 };
  }
  const formsMill = (s, m) => { const n = place(s, m); return inMill(n.b, m.to); };
  /** Full actions with capture choices expanded. */
  function actions(s) {
    const out = [];
    for (const m of baseMoves(s)) {
      const n = place(s, m);
      if (inMill(n.b, m.to)) for (const t of removable(n.b, 1 - s.turn)) out.push({ ...m, take: t }); else out.push({ ...m, take: -1 });
    }
    return out;
  }
  function status(s) {
    for (const p of [0, 1]) if (s.hand[p] === 0 && total(s, p) <= 2) return { over: true, winner: 1 - p, why: 'only two cows left' };
    if (!baseMoves(s).length) {
      if (s.hand[0] + s.hand[1] === 0 && !s.b.includes(0)) return { over: true, winner: -1 };
      return { over: true, winner: 1 - s.turn, why: 'no legal move' };
    }
    if (s.quiet >= 60) return { over: true, winner: -1 };
    return { over: false };
  }
  const apply = (s, a) => place(s, a, a.take);

  function evaluate(s, p) { // for player p
    const st = status(s);
    if (st.over) return st.winner < 0 ? 0 : st.winner === p ? 10000 : -10000;
    const q = 1 - p, cows = (x) => total(s, x);
    let v = (cows(p) - cows(q)) * 30;
    const mills = (x) => MILLS.filter((m) => m.every((i) => s.b[i] === x + 1)).length;
    const open = (x) => MILLS.filter((m) => m.filter((i) => s.b[i] === x + 1).length === 2 && m.some((i) => !s.b[i])).length;
    v += (mills(p) - mills(q)) * 8 + (open(p) - open(q)) * 6;
    const mob = (x) => { let c = 0; s.b.forEach((o, i) => { if (o === x + 1) ADJ[i].forEach((j) => { if (!s.b[j]) c++; }); }); return c; };
    v += (mob(p) - mob(q)) * 1.2;
    return v;
  }
  function search(s, d, p, a, b) {
    const st = status(s); if (st.over || d === 0) return evaluate(s, p) + (st.over ? (st.winner === p ? d : -d) : 0);
    const acts = actions(s);
    if (s.turn === p) { let v = -Infinity; for (const m of acts) { v = Math.max(v, search(apply(s, m), d - 1, p, a, b)); a = Math.max(a, v); if (a >= b) break; } return v; }
    let v = Infinity; for (const m of acts) { v = Math.min(v, search(apply(s, m), d - 1, p, a, b)); b = Math.min(b, v); if (a >= b) break; } return v;
  }
  function bestMove(s, level) {
    const acts = actions(s); if (!acts.length) return null;
    if (level === 'easy' && Math.random() < 0.5) return Games.pick(acts);
    const depth = level === 'hard' ? 5 : level === 'easy' ? 1 : 3;
    let best = [], bv = -Infinity;
    for (const m of Games.shuffle(acts)) { const v = search(apply(s, m), depth - 1, s.turn, -Infinity, Infinity); if (v > bv) { bv = v; best = [m]; } }
    return best[0];
  }

  function mount(el, cfg, ctx) {
    let showThreats = localStorage.getItem('tg.mora.threats') !== '0';
    let s = initial(), sel = -1, pendingMove = null, preview = null, takeOpts = [], over = false, busy = false, dead = false, hist = [];
    const msg = h('div', { class: 'msg' }), dot = h('div', { class: 'dot' }), banner = h('div'), coach = h('div', { class: 'coach' });
    const cnt = [h('span'), h('span')];
    const scores = h('div', { class: 'scores' },
      h('div', { class: 'score' }, h('span', { class: 'dot', style: { background: '#e8743b' } }), 'Orange: ', cnt[0]),
      h('div', { class: 'score' }, h('span', { class: 'dot', style: { background: '#2b2f3a' } }), 'Dark: ', cnt[1]));
    const board = svg('svg', { viewBox: '0 0 400 400', class: 'noselect', style: 'width:min(100%,520px);height:auto;touch-action:manipulation', role: 'group', 'aria-label': 'Morabaraba board' });
    const undoBtn = h('button', { class: 'btn sm', onclick: undo }, '↶ Take back');
    const thrBox = h('input', { type: 'checkbox', onchange: () => { showThreats = thrBox.checked; localStorage.setItem('tg.mora.threats', showThreats ? '1' : '0'); draw(); } }); thrBox.checked = showThreats;
    el.append(h('div', { class: 'status' }, dot, msg), scores, h('div', { class: 'boardwrap' }, board), h('div', { class: 'toolbar' }, undoBtn, h('label', { class: 'toggle', title: 'Green ring: you can finish a mill here now. Red “!”: your opponent could finish a mill here next turn.' }, thrBox, 'Show mill chances')), coach, banner);
    const millPoints = (state) => new Set(baseMoves(state).filter((m) => formsMill(state, m)).map((m) => m.to));
    const humanTurn = () => !Games.isAI(cfg, s.turn);
    const col = ['#e8743b', '#2b2f3a'];

    function legalTargets() {
      if (pendingMove || over || busy || !humanTurn()) return new Set();
      const bm = baseMoves(s);
      return new Set(sel < 0 ? (s.hand[s.turn] > 0 ? bm.map((m) => m.to) : bm.map((m) => m.from)) : bm.filter((m) => m.from === sel).map((m) => m.to));
    }
    function draw() {
      board.replaceChildren(svg('rect', { x: 0, y: 0, width: 400, height: 400, rx: 20, fill: '#e9d3a6' }));
      const line = (a, b) => { const p = XY(a), q = XY(b); board.append(svg('line', { x1: p.x, y1: p.y, x2: q.x, y2: q.y, stroke: '#6b4b22', 'stroke-width': 4, 'stroke-linecap': 'round' })); };
      for (let i = 0; i < 24; i++) for (const j of ADJ[i]) if (j > i) line(i, j);
      const V = preview || s, targets = legalTargets(), tk = new Set(takeOpts);
      for (let i = 0; i < 24; i++) {
        const { x, y } = XY(i), v = V.b[i];
        const canPick = targets.has(i), last = s.last && !preview && (s.last.to === i || s.last.from === i);
        board.append(svg('circle', { cx: x, cy: y, r: v ? 16 : 8, fill: v ? col[v - 1] : canPick ? '#ffd23f' : '#6b4b22', stroke: tk.has(i) ? '#d1493f' : i === sel ? '#2e9e6a' : canPick && v ? '#ffd23f' : last ? '#fff' : '#1b1b1b', 'stroke-width': tk.has(i) || i === sel ? 5 : canPick && v ? 4 : 2, style: canPick || tk.has(i) ? 'cursor:pointer' : '', onclick: () => click(i), role: 'button', 'aria-label': `Point ${i + 1}` }));
        if (!v && canPick) board.append(svg('circle', { cx: x, cy: y, r: 14, fill: 'rgba(255,210,63,.35)', 'pointer-events': 'none' }));
        if (v && inMill(V.b, i)) board.append(svg('circle', { cx: x, cy: y, r: 5, fill: '#ffd23f', 'pointer-events': 'none' }));
      }
      if (showThreats && humanTurn() && !over && !pendingMove) {
        const mine = millPoints(s), theirs = millPoints({ ...s, turn: 1 - s.turn });
        for (const i of mine) { const { x, y } = XY(i); board.append(svg('circle', { cx: x, cy: y, r: 19, fill: 'none', stroke: '#2e9e6a', 'stroke-width': 4, 'pointer-events': 'none' })); }
        for (const i of theirs) { if (s.b[i]) continue; const { x, y } = XY(i); board.append(svg('circle', { cx: x + 13, cy: y - 13, r: 8, fill: '#d1493f', 'pointer-events': 'none' }), svg('text', { x: x + 13, y: y - 9, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 900, fill: '#fff', 'pointer-events': 'none' }, '!')); }
      }
    }
    function refresh() {
      const st = status(s); over = st.over;
      dot.style.background = col[s.turn];
      cnt[0].textContent = `${s.b.filter((x) => x === 1).length} on board, ${s.hand[0]} to place`;
      cnt[1].textContent = `${s.b.filter((x) => x === 2).length} on board, ${s.hand[1]} to place`;
      const nm = s.turn ? 'Dark' : 'Orange';
      if (st.over) {
        const t = st.winner < 0 ? 'A draw!' : `${st.winner ? 'Dark' : 'Orange'} wins (${st.why})!`;
        msg.textContent = t; banner.replaceChildren(h('div', { class: 'banner' }, t, h('br'), h('button', { class: 'btn', onclick: ctx.restart }, 'Play again')));
        ctx.finish(st.winner === 0 || (cfg.humans === 2 && st.winner >= 0));
      } else if (pendingMove) msg.textContent = `${nm} made a mill! Tap a red-ringed enemy cow to remove it.`;
      else {
        const flying = s.hand[s.turn] === 0 && total(s, s.turn) === 3;
        msg.textContent = `${nm}: ` + (!humanTurn() ? 'thinking…' : s.hand[s.turn] > 0 ? 'place a cow on any empty point' : flying ? 'you can FLY — move a cow anywhere!' : sel < 0 ? 'pick a cow to move' : 'now pick where it goes');
      }
      coach.innerHTML = humanTurn() && !over ? '<b>Think first:</b> which move makes a line of three for you — or stops your opponent from making one?' : '&nbsp;';
      undoBtn.disabled = !hist.length || busy; draw();
    }
    function finish(m, take) { Games.sound(take >= 0 ? 'capture' : 'move'); hist.push(s); s = place(s, m, take); sel = -1; pendingMove = null; preview = null; takeOpts = []; refresh(); maybeAI(); }
    function click(i) {
      if (over || busy || !humanTurn()) return;
      if (pendingMove) { if (takeOpts.includes(i)) finish(pendingMove, i); return; }
      const bm = baseMoves(s);
      if (s.hand[s.turn] > 0) { const m = bm.find((x) => x.to === i); if (m) commit(m); return; }
      if (sel >= 0) { const m = bm.find((x) => x.from === sel && x.to === i); if (m) return commit(m); }
      sel = bm.some((m) => m.from === i) ? i : -1; draw();
    }
    function commit(m) {
      const n = place(s, m);
      if (inMill(n.b, m.to)) { Games.sound('good'); pendingMove = m; preview = n; takeOpts = removable(n.b, 1 - s.turn); sel = -1; refresh(); return; }
      finish(m, -1);
    }
    function maybeAI() {
      if (over || humanTurn() || dead) return;
      busy = true; refresh();
      setTimeout(() => { if (dead) return; busy = false; const a = bestMove(s, cfg.level); if (a) { Games.sound(a.take >= 0 ? 'capture' : 'move'); hist.push(s); s = apply(s, a); refresh(); maybeAI(); } }, 550);
    }
    function undo() {
      if (!hist.length || busy) return;
      do { s = hist.pop(); } while (hist.length && !humanTurn() && cfg.humans < 2);
      sel = -1; pendingMove = null; preview = null; takeOpts = []; banner.replaceChildren(); refresh();
    }
    refresh(); maybeAI();
    return () => { dead = true; };
  }

  Games.register({
    id: 'morabaraba', title: 'Morabaraba', region: 'Southern Africa', emoji: '🐄', color: '#f6e2c8', age: 8, players: [2, 2], playersLabel: '2 players',
    tagline: 'Line up three cows to capture — and block your rival’s plans.',
    about: 'Morabaraba is a traditional strategy game popular in parts of Southern Africa. Players position and move pieces (cows) to form lines, while trying to prevent their opponents from doing the same. It asks children to recognise opportunities before they disappear.',
    tags: ['Strategy', 'Spatial', 'Traditional'], develops: ['Strategic reasoning', 'Planning', 'Anticipation', 'Spatial awareness'],
    ask: 'What is your opponent trying to build — and how can you stop it?',
    rules: ['Each player has 12 cows. Take turns placing them on the points (where lines meet). You are Orange.', 'Make a “mill” — three of your cows in a straight line — and you remove one enemy cow (not one in a mill, if you can avoid it).', 'Once all cows are placed, slide a cow along a line to a neighbouring empty point. Diagonal lines count!', 'With only three cows left you may FLY to any empty point. You lose with two cows left or no legal move.', '“Show mill chances”: green rings = you can finish a mill now; red ! = your opponent could next turn.'],
    engine: { initial, baseMoves, actions, apply, status, bestMove, MILLS, ADJ },
    mount,
  });
})();
