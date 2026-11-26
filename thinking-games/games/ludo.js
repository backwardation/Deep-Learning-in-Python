/* LUDO: 2–4 players, dice, captures, safe squares, exact finish. */
(function () {
  const { h, svg } = Games;
  const COLORS = ['#d1493f', '#2e9e6a', '#e0a915', '#2f6fd6'];
  const NAMES = ['Red', 'Green', 'Yellow', 'Blue'];

  // 52-square clockwise loop on a 15x15 grid as [col,row]
  const LOOP = [];
  const seg = (c0, r0, dc, dr, n) => { for (let i = 0; i < n; i++) LOOP.push([c0 + dc * i, r0 + dr * i]); };
  seg(1, 6, 1, 0, 5); seg(6, 5, 0, -1, 6); seg(7, 0, 1, 0, 2); seg(8, 1, 0, 1, 5); seg(9, 6, 1, 0, 6); seg(14, 7, 0, 1, 2);
  seg(13, 8, -1, 0, 5); seg(8, 9, 0, 1, 6); seg(7, 14, -1, 0, 2); seg(6, 13, 0, -1, 5); seg(5, 8, -1, 0, 6); seg(0, 7, 0, -1, 2);
  const HOME = [ // 5 home-column cells per corner
    [1, 2, 3, 4, 5].map((c) => [c, 7]), [1, 2, 3, 4, 5].map((r) => [7, r]),
    [13, 12, 11, 10, 9].map((c) => [c, 7]), [13, 12, 11, 10, 9].map((r) => [7, r])];
  const BASE_ORIGIN = [[0, 0], [9, 0], [9, 9], [0, 9]];
  const BASE_SLOT = [[1.7, 1.7], [3.8, 1.7], [1.7, 3.8], [3.8, 3.8]];
  const FIN = 56;
  const CORNERS = { 2: [0, 2], 3: [0, 1, 2], 4: [0, 1, 2, 3] };
  const isSafe = (a) => a % 13 === 0 || a % 13 === 8;

  const initial = (n) => ({ n, corner: CORNERS[n], pos: Array.from({ length: n }, () => [-1, -1, -1, -1]), turn: 0, sixes: 0, roll: null });
  const absOf = (s, seat, p) => (s.corner[seat] * 13 + p) % 52;

  function movable(s, roll) {
    const out = [];
    s.pos[s.turn].forEach((p, t) => {
      if (p === FIN) return;
      if (p < 0) { if (roll === 6) out.push(t); return; }
      if (p + roll <= FIN) out.push(t);
    });
    return out;
  }
  function move(s, t, roll) {
    const pos = s.pos.map((x) => x.slice()), me = s.turn, from = pos[me][t];
    const to = from < 0 ? 0 : from + roll; pos[me][t] = to;
    const captured = [];
    if (to <= 50) {
      const a = absOf(s, me, to);
      if (!isSafe(a)) s.pos.forEach((_, o) => { if (o !== me) pos[o].forEach((p, k) => { if (p >= 0 && p <= 50 && absOf(s, o, p) === a) { pos[o][k] = -1; captured.push([o, k]); } }); });
    }
    const extra = roll === 6 && s.sixes < 2;
    return { state: { ...s, pos, sixes: roll === 6 ? s.sixes + 1 : 0, turn: extra ? me : (me + 1) % s.n, roll: null }, captured, from, to, finished: to === FIN };
  }
  function pass(s, roll) {
    const extra = roll === 6 && s.sixes < 2;
    return { ...s, sixes: roll === 6 ? s.sixes + 1 : 0, turn: extra ? s.turn : (s.turn + 1) % s.n, roll: null };
  }
  const winner = (s) => s.pos.findIndex((p) => p.every((x) => x === FIN));

  function danger(s, seat, a) { // can some opponent hit square a next turn?
    let d = 0;
    s.pos.forEach((ps, o) => { if (o === seat) return; ps.forEach((p) => { if (p >= 0 && p <= 50) { const dist = (a - absOf(s, o, p) + 52) % 52; if (dist >= 1 && dist <= 6) d++; } }); });
    return d;
  }
  function choose(s, roll, level) {
    const opts = movable(s, roll); if (!opts.length) return null;
    if (level === 'easy' && Math.random() < 0.6) return Games.pick(opts);
    let best = -Infinity, pick = opts[0];
    for (const t of opts) {
      const r = move(s, t, roll), p0 = s.pos[s.turn][t];
      let sc = Math.random() * 3 + (r.to) * 0.4;
      if (r.finished) sc += 100;
      sc += r.captured.length * 70 + (r.captured.length ? r.captured.reduce((a, [o, k]) => a + s.pos[o][k], 0) * 0.5 : 0);
      if (p0 < 0) sc += 45;
      if (r.to > 50 && r.to < FIN) sc += 25;
      if (r.to <= 50 && isSafe(absOf(s, s.turn, r.to))) sc += 18;
      if (level === 'hard') {
        if (p0 >= 0 && p0 <= 50 && !isSafe(absOf(s, s.turn, p0))) sc += danger(s, s.turn, absOf(s, s.turn, p0)) * 14;
        if (r.to <= 50 && !isSafe(absOf(s, s.turn, r.to))) sc -= danger(r.state, s.turn, absOf(s, s.turn, r.to)) * 16;
      }
      if (sc > best) { best = sc; pick = t; }
    }
    return pick;
  }

  function mount(el, cfg, ctx) {
    let s = initial(cfg.players), over = false, busy = false, dead = false, rolled = null, canPick = [], shown = null, diceFace = 0;
    const msg = h('div', { class: 'msg' }), dot = h('div', { class: 'dot' }), banner = h('div'), coach = h('div', { class: 'coach' });
    const board = svg('svg', { viewBox: '0 0 360 360', class: 'noselect', style: 'width:min(100%,540px);height:auto;touch-action:manipulation', role: 'group', 'aria-label': 'Ludo board' });
    const diceEl = h('div', { style: { fontSize: '54px', lineHeight: 1, minWidth: '60px', textAlign: 'center' }, 'aria-live': 'polite' }, '🎲');
    const rollBtn = h('button', { class: 'btn primary', onclick: humanRoll }, 'Roll the dice');
    el.append(h('div', { class: 'status' }, dot, msg), h('div', { class: 'boardwrap' }, board), h('div', { class: 'toolbar' }, diceEl, rollBtn), coach, banner);
    const humanTurn = () => !Games.isAI(cfg, s.turn);
    const C = 24, cell = ([c, r]) => ({ x: c * C + C / 2, y: r * C + C / 2 });

    function tokenXY(seat, t, forceP) {
      const p = forceP != null ? forceP : (shown && shown.seat === seat && shown.t === t) ? shown.p : s.pos[seat][t], corner = s.corner[seat];
      if (p < 0) { const [ox, oy] = BASE_ORIGIN[corner], [sx, sy] = BASE_SLOT[t]; return { x: (ox + sx) * C, y: (oy + sy) * C }; }
      if (p <= 50) return cell(LOOP[(corner * 13 + p) % 52]);
      if (p < FIN) return cell(HOME[corner][p - 51]);
      const q = [[-.6, -.6], [.6, -.6], [-.6, .6], [.6, .6]][t]; return { x: 7.5 * C + q[0] * C * .45 + [-.8, .8, .8, -.8][corner] * 0, y: 7.5 * C + q[1] * C * .45 };
    }
    function draw() {
      board.replaceChildren(svg('rect', { width: 360, height: 360, fill: '#fffaf0', rx: 12 }));
      for (let k = 0; k < 4; k++) { const [ox, oy] = BASE_ORIGIN[k]; const used = s.corner.includes(k);
        board.append(svg('rect', { x: ox * C, y: oy * C, width: 6 * C, height: 6 * C, fill: COLORS[k], opacity: used ? 1 : .25, rx: 10 }), svg('rect', { x: (ox + 1) * C, y: (oy + 1) * C, width: 4 * C, height: 4 * C, fill: '#fffaf0', rx: 14, opacity: .9 }));
        board.append(...BASE_SLOT.map(([sx, sy]) => svg('circle', { cx: (ox + sx) * C, cy: (oy + sy) * C, r: 9, fill: COLORS[k], opacity: .25 }))); }
      LOOP.forEach((c, i) => { const { x, y } = cell(c); const entry = i % 13 === 0 && s.corner.includes(i / 13);
        board.append(svg('rect', { x: x - C / 2 + 1, y: y - C / 2 + 1, width: C - 2, height: C - 2, rx: 4, fill: entry ? COLORS[i / 13] : '#fff', stroke: '#c9c0aa' }));
        if (isSafe(i)) board.append(svg('text', { x, y: y + 5, 'text-anchor': 'middle', 'font-size': 14, fill: entry ? '#fff' : '#9a8f73', 'pointer-events': 'none' }, '★')); });
      HOME.forEach((cells, k) => cells.forEach((c) => { const { x, y } = cell(c); board.append(svg('rect', { x: x - C / 2 + 1, y: y - C / 2 + 1, width: C - 2, height: C - 2, rx: 4, fill: COLORS[k], opacity: s.corner.includes(k) ? .8 : .2 })); }));
      board.append(svg('polygon', { points: `${6 * C},${6 * C} ${9 * C},${6 * C} ${7.5 * C},${7.5 * C}`, fill: COLORS[1] }), svg('polygon', { points: `${9 * C},${6 * C} ${9 * C},${9 * C} ${7.5 * C},${7.5 * C}`, fill: COLORS[2] }),
        svg('polygon', { points: `${6 * C},${9 * C} ${9 * C},${9 * C} ${7.5 * C},${7.5 * C}`, fill: COLORS[3] }), svg('polygon', { points: `${6 * C},${6 * C} ${6 * C},${9 * C} ${7.5 * C},${7.5 * C}`, fill: COLORS[0] }));
      // tokens (offset when stacked)
      const spots = {};
      s.pos.forEach((ps, seat) => ps.forEach((p, t) => { const { x, y } = tokenXY(seat, t); const k = `${Math.round(x)},${Math.round(y)}`; (spots[k] = spots[k] || []).push({ seat, t, x, y, p }); }));
      Object.values(spots).forEach((arr) => arr.forEach((o, i) => {
        const off = arr.length > 1 && o.p >= 0 ? [[-5, -5], [5, -5], [-5, 5], [5, 5]][i % 4] : [0, 0], pickable = canPick.includes(o.t) && o.seat === s.turn;
        board.append(svg('circle', { cx: o.x + off[0], cy: o.y + off[1], r: arr.length > 1 && o.p >= 0 ? 7.5 : 9.5, fill: COLORS[o.seat], stroke: pickable ? '#111' : '#fff', 'stroke-width': pickable ? 3.5 : 2, style: pickable ? 'cursor:pointer' : '', onclick: () => pick(o.t), role: 'button', 'aria-label': `${NAMES[o.seat]} token ${o.t + 1}` }));
        if (pickable) board.append(svg('circle', { cx: o.x + off[0], cy: o.y + off[1], r: 14, fill: 'none', stroke: '#111', 'stroke-width': 2, 'stroke-dasharray': '4 3', 'pointer-events': 'none' }));
        if (o.seat === s.turn && humanTurn() && canPick.length) board.append(svg('text', { x: o.x + off[0], y: o.y + off[1] + 4, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 900, fill: '#fff', 'pointer-events': 'none' }, o.t + 1));
      }));
      if (humanTurn() && canPick.length && !busy) for (const t of canPick) {
        const oc = outcome(t), { x, y } = tokenXY(s.turn, t, oc.r.to), col = { capture: '#2e9e6a', finish: '#2e9e6a', safe: '#2f6fd6', danger: '#d1493f', ok: '#555' }[oc.kind];
        board.append(svg('circle', { cx: x, cy: y, r: 11, fill: 'rgba(255,255,255,.85)', stroke: col, 'stroke-width': 2.5, 'stroke-dasharray': '3 2', style: 'cursor:pointer', onclick: () => pick(t) }),
          svg('text', { x, y: y + 4, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 900, fill: col, 'pointer-events': 'none' }, t + 1));
      }
    }
    /** What happens if token t moves with the current roll? */
    function outcome(t) {
      const r = move(s, t, rolled), seat = s.turn, a = r.to <= 50 ? absOf(s, seat, r.to) : -1;
      const from = s.pos[seat][t];
      if (r.finished) return { r, kind: 'finish', icon: '🏁', text: 'reaches home!' };
      if (r.captured.length) return { r, kind: 'capture', icon: '💥', text: `captures ${r.captured.map(([o]) => NAMES[s.corner[o]]).join(' & ')}!` };
      if (r.to > 50) return { r, kind: 'safe', icon: '🏠', text: 'moves into the home path (safe)' };
      if (isSafe(a)) return { r, kind: 'safe', icon: '★', text: from < 0 ? 'comes out onto your start square (safe)' : 'lands on a safe ★ square' };
      const d = danger(r.state, seat, a);
      return d ? { r, kind: 'danger', icon: '⚠', text: `lands where ${d} enemy token${d > 1 ? 's' : ''} could hit it` } : { r, kind: 'ok', icon: '✓', text: 'lands out of reach of enemies' };
    }
    const FACES = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
    function refresh() {
      const w = winner(s); over = w >= 0; dot.style.background = COLORS[s.corner[s.turn]];
      const nm = NAMES[s.corner[s.turn]];
      if (over) {
        const t = `${NAMES[s.corner[w]]} gets all four home and wins!`; msg.textContent = t;
        banner.replaceChildren(h('div', { class: 'banner' }, t, h('br'), h('button', { class: 'btn', onclick: ctx.restart }, 'Play again'))); ctx.finish(w < cfg.humans);
      } else msg.textContent = `${nm}'s turn — ` + (!humanTurn() ? 'thinking…' : canPick.length ? 'tap a glowing token to move it' : 'roll the dice');
      rollBtn.disabled = over || busy || !humanTurn() || canPick.length > 0;
      if (humanTurn() && canPick.length && !over) coach.innerHTML = '<b>Your choices</b> (dashed circles show where each token would land):<br>' + canPick.map((t) => { const oc = outcome(t); return `${oc.icon} Token ${t + 1} ${oc.text}`; }).join('<br>') + '<br><i>Which piece should you move, and why?</i>';
      else coach.innerHTML = humanTurn() && !over ? '<b>Think first:</b> which piece should you move, and why? Is it safer to advance, to capture, or to bring a new piece out?' : '&nbsp;';
      draw();
    }
    async function doRoll() {
      busy = true; refresh();
      for (let i = 0; i < 7; i++) { diceEl.textContent = FACES[Games.rand(6)]; await Games.sleep(70); if (dead) return; }
      Games.sound('dice'); rolled = 1 + Games.rand(6); diceEl.textContent = FACES[rolled - 1]; diceEl.title = String(rolled);
      const opts = movable(s, rolled);
      if (s.sixes >= 2 && rolled === 6) { // third six in a row: turn is lost
        msg.textContent = 'Three sixes in a row — turn lost!'; await Games.sleep(900); if (dead) return;
        s = { ...pass(s, 0), sixes: 0 }; return next();
      }
      if (!opts.length) { msg.textContent = `Rolled ${rolled} — no legal move.`; await Games.sleep(900); if (dead) return; s = pass(s, rolled); return next(); }
      if (humanTurn()) { canPick = opts; busy = false; msg.textContent = `You rolled ${rolled}! Tap a glowing token.`; refresh(); msg.textContent = `You rolled ${rolled}! Tap a glowing token.`; if (opts.length === 1) { await Games.sleep(900); if (!dead && canPick.length) pick(opts[0]); } return; }
      await Games.sleep(450); if (dead) return;
      return doMove(choose(s, rolled, cfg.level));
    }
    async function doMove(t) {
      busy = true; canPick = []; const seat = s.turn, from = s.pos[seat][t], r = move(s, t, rolled);
      const steps = from < 0 ? [0] : Array.from({ length: rolled }, (_, i) => from + i + 1);
      for (const p of steps) { shown = { seat, t, p }; Games.sound('tick'); draw(); await Games.sleep(150); if (dead) return; }
      shown = null; s = r.state;
      if (r.finished) Games.sound('good');
      if (r.captured.length) { Games.sound('capture'); msg.textContent = `Captured ${r.captured.length} token${r.captured.length > 1 ? 's' : ''}! They go back to base.`; refresh(); await Games.sleep(700); if (dead) return; }
      next();
    }
    function pick(t) { if (over || !humanTurn() || !canPick.includes(t)) return; doMove(t); }
    function next() { busy = false; canPick = []; refresh(); if (!over && !humanTurn()) setTimeout(() => !dead && doRoll(), 450); }
    function humanRoll() { if (!busy && humanTurn() && !over) doRoll(); }
    refresh(); if (!humanTurn()) setTimeout(() => !dead && doRoll(), 500);
    return () => { dead = true; };
  }

  Games.register({
    id: 'ludo', title: 'Ludo', emoji: '🎲', color: '#fbe3dd', age: 6, players: [2, 4], playersLabel: '2–4 players',
    tagline: 'Roll, race and take smart risks to bring all four tokens home.',
    about: 'Ludo is played in many countries and introduces children to counting, probability, turn-taking and decision-making. Chance plays an important role, but children still choose which pieces to move and when to take calculated risks.',
    tags: ['Numbers', 'Strategy'], develops: ['Number skills', 'Decision-making', 'Patience', 'Managing unexpected outcomes'],
    ask: 'Which piece should you move, and why?',
    rules: ['Roll the dice. You need a 6 to bring a token out of your base onto your coloured start square.', 'Move a token forward by the number rolled. Landing on a single opponent token (not on a ★ safe square) sends it back to base.', 'Rolling a 6 gives another turn (three 6s in a row loses the turn).', 'Tokens turn into their coloured home path; you need the exact number to reach the centre. First to bring all four home wins.'],
    engine: { initial, movable, move, pass, winner, choose },
    mount,
  });
})();
