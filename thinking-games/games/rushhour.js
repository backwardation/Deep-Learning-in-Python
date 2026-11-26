/* RUSH HOUR: sliding-block logic puzzle, 1 player. Includes a BFS solver (for par + hints). */
(function () {
  const { h, svg } = Games;
  const N = 6, EXIT_ROW = 2;
  const PALETTE = ['#4aa3df', '#8bc34a', '#ffb74d', '#ba68c8', '#4db6ac', '#f06292', '#a1887f', '#7986cb', '#dce775', '#90a4ae', '#ff8a65', '#9ccc65', '#26c6da', '#fdd835'];

  /** 36-char string, '.' empty, X = red car; same letter = same car. */
  function parse(str) {
    const map = {};
    for (let i = 0; i < 36; i++) { const ch = str[i]; if (ch === '.') continue; (map[ch] = map[ch] || []).push(i); }
    return Object.entries(map).map(([id, cells]) => {
      const horiz = cells.length > 1 && cells[1] === cells[0] + 1;
      return { id, r: Math.floor(cells[0] / N), c: cells[0] % N, len: cells.length, horiz };
    }).sort((a, b) => (a.id === 'X' ? -1 : b.id === 'X' ? 1 : a.id < b.id ? -1 : 1));
  }
  const keyOf = (cars) => cars.map((c) => (c.horiz ? c.c : c.r)).join('');
  function grid(cars) {
    const g = new Array(36).fill(-1);
    cars.forEach((car, i) => { for (let k = 0; k < car.len; k++) g[car.horiz ? car.r * N + car.c + k : (car.r + k) * N + car.c] = i; });
    return g;
  }
  /** all single slides: {i, d} (d = signed cells) */
  function slides(cars) {
    const g = grid(cars), out = [];
    cars.forEach((car, i) => {
      for (const dir of [-1, 1]) {
        for (let k = 1; k < N; k++) {
          const pos = car.horiz ? car.c : car.r;
          const edge = dir < 0 ? pos - k : pos + car.len - 1 + k;
          if (edge < 0 || edge >= N) break;
          const cell = car.horiz ? car.r * N + edge : edge * N + car.c;
          if (g[cell] !== -1) break;
          out.push({ i, d: dir * k });
        }
      }
    });
    return out;
  }
  const shift = (cars, m) => cars.map((c, i) => (i !== m.i ? c : c.horiz ? { ...c, c: c.c + m.d } : { ...c, r: c.r + m.d }));
  const solved = (cars) => cars[0].c === N - cars[0].len;
  function solve(cars, limit = 400000) {
    const start = keyOf(cars), prev = new Map([[start, null]]), q = [cars];
    for (let h0 = 0; h0 < q.length && prev.size < limit; h0++) {
      const cur = q[h0], ck = keyOf(cur);
      if (solved(cur)) { const path = []; let k = ck; while (prev.get(k)) { const p = prev.get(k); path.push(p.m); k = p.from; } return path.reverse(); }
      for (const m of slides(cur)) { const nx = shift(cur, m), nk = keyOf(nx); if (!prev.has(nk)) { prev.set(nk, { from: ck, m }); q.push(nx); } }
    }
    return null;
  }

  // Puzzles live in data/rushhour-puzzles.js (generated + verified by tools/gen-rushhour.js).
  const LEVELS = [{ name: 'Warm-up' }, { name: 'Easy' }, { name: 'Medium' }, { name: 'Hard' }];

  function mount(el, cfg, ctx) {
    const PZ = (window.RUSH_PUZZLES || []).slice();
    let idx = 0, cars, moves = 0, won = false, hintMove = null, history = [];
    const done = new Set(JSON.parse(localStorage.getItem('tg.rh.done') || '[]'));
    const msg = h('div', { class: 'msg' }), banner = h('div'), coach = h('div', { class: 'coach' });
    const picker = h('div', { class: 'filters' });
    const board = svg('svg', { viewBox: '0 0 380 380', class: 'noselect', style: 'width:min(100%,520px);height:auto;touch-action:none', role: 'group', 'aria-label': 'Rush Hour board' });
    const undoBtn = h('button', { class: 'btn sm', onclick: undo }, '↶ Undo'), resetBtn = h('button', { class: 'btn sm', onclick: () => load(idx) }, '⟲ Restart puzzle'), hintBtn = h('button', { class: 'btn sm', onclick: hint }, '💡 Hint');
    el.append(h('div', { class: 'status' }, msg), picker, h('div', { class: 'boardwrap' }, board), h('div', { class: 'toolbar' }, undoBtn, resetBtn, hintBtn), coach, banner);
    const C = 55, OX = 25, OY = 25;
    let drag = null;

    function drawPicker() {
      picker.replaceChildren(...PZ.map((p, i) => h('button', { class: 'filter' + (i === idx ? ' on' : ''), onclick: () => load(i), title: `${LEVELS[p.level].name}, par ${p.par}` }, `${i + 1}${done.has(i) ? ' ✓' : ''}`)));
    }
    function draw() {
      board.replaceChildren(svg('rect', { x: 0, y: 0, width: 380, height: 380, rx: 16, fill: '#7a5a3a' }), svg('rect', { x: OX - 4, y: OY - 4, width: C * N + 8, height: C * N + 8, rx: 8, fill: '#d8d2c2' }));
      for (let i = 0; i < 36; i++) board.append(svg('rect', { x: OX + (i % N) * C + 1, y: OY + Math.floor(i / N) * C + 1, width: C - 2, height: C - 2, rx: 4, fill: '#ece7d8' }));
      board.append(svg('rect', { x: OX + C * N + 2, y: OY + EXIT_ROW * C + 8, width: 22, height: C - 16, fill: '#ece7d8' }), svg('text', { x: OX + C * N + 12, y: OY + EXIT_ROW * C + C / 2 + 5, 'text-anchor': 'middle', 'font-size': 16, fill: '#2e9e6a', 'font-weight': 900 }, '▶'));
      cars.forEach((car, i) => {
        const off = drag && drag.i === i ? drag.off : 0;
        const x = OX + (car.horiz ? car.c * C + off : car.c * C), y = OY + (car.horiz ? car.r * C : car.r * C + off);
        const w = car.horiz ? car.len * C : C, hh = car.horiz ? C : car.len * C;
        const color = car.id === 'X' ? '#d1493f' : PALETTE[(car.id.charCodeAt(0) * 7) % PALETTE.length];
        const g = svg('g', { style: 'cursor:grab', onpointerdown: (e) => down(e, i), role: 'button', 'aria-label': (car.id === 'X' ? 'Red car' : 'Car') + (car.horiz ? ', slides sideways' : ', slides up and down') });
        g.append(svg('rect', { x: x + 4, y: y + 4, width: w - 8, height: hh - 8, rx: 12, fill: color, stroke: hintMove && hintMove.i === i ? '#ffd23f' : 'rgba(0,0,0,.35)', 'stroke-width': hintMove && hintMove.i === i ? 5 : 2 }));
        g.append(svg('rect', { x: x + (car.horiz ? 14 : 12), y: y + (car.horiz ? 12 : 14), width: w - (car.horiz ? 28 : 24), height: hh - (car.horiz ? 24 : 28), rx: 8, fill: 'rgba(255,255,255,.28)', 'pointer-events': 'none' }));
        if (car.id === 'X') g.append(svg('text', { x: x + w / 2, y: y + hh / 2 + 6, 'text-anchor': 'middle', 'font-size': 20, fill: '#fff', 'font-weight': 900, 'pointer-events': 'none' }, '🚗'));
        board.append(g);
      });
      if (hintMove) { const c = cars[hintMove.i], arrow = c.horiz ? (hintMove.d > 0 ? '→' : '←') : (hintMove.d > 0 ? '↓' : '↑'); board.append(svg('text', { x: OX + (c.horiz ? c.c * C + c.len * C / 2 : c.c * C + C / 2), y: OY + (c.horiz ? c.r * C + C / 2 + 8 : c.r * C + c.len * C / 2 + 8), 'text-anchor': 'middle', 'font-size': 26, 'font-weight': 900, fill: '#fff', stroke: '#222', 'stroke-width': .8, 'pointer-events': 'none' }, `${arrow}${Math.abs(hintMove.d)}`)); }
    }
    function range(i) { // free cells in each direction
      const car = cars[i], g = grid(cars), pos = car.horiz ? car.c : car.r; let lo = 0, hi = 0;
      while (true) { const e = pos - lo - 1; if (e < 0) break; const cell = car.horiz ? car.r * N + e : e * N + car.c; if (g[cell] !== -1) break; lo++; }
      while (true) { const e = pos + car.len + hi; if (e >= N) break; const cell = car.horiz ? car.r * N + e : e * N + car.c; if (g[cell] !== -1) break; hi++; }
      return { lo, hi };
    }
    function down(e, i) {
      if (won) return; e.preventDefault();
      const rect = board.getBoundingClientRect(), scale = 380 / rect.width, car = cars[i], r = range(i);
      drag = { i, start: (car.horiz ? e.clientX : e.clientY) * scale, off: 0, lo: r.lo, hi: r.hi, scale, pos: car.horiz ? car.c : car.r };
      hintMove = null; board.setPointerCapture && board.setPointerCapture(e.pointerId);
      board.onpointermove = (ev) => { const cur = (car.horiz ? ev.clientX : ev.clientY) * drag.scale; drag.off = Math.max(-drag.lo * C, Math.min(drag.hi * C, cur - drag.start)); draw(); };
      board.onpointerup = board.onpointercancel = () => {
        const d = Math.round(drag.off / C); drag.off = 0; const mv = { i, d }; drag = null; board.onpointermove = board.onpointerup = board.onpointercancel = null;
        if (d) { history.push(cars); cars = shift(cars, mv); moves++; Games.sound('move'); check(); } draw(); status();
      };
    }
    function status() { msg.textContent = won ? `Solved in ${moves} moves!` : `Puzzle ${idx + 1} of ${PZ.length} · ${LEVELS[PZ[idx].level].name} · moves: ${moves} · best possible: ${PZ[idx].par}`; undoBtn.disabled = !history.length || won; hintBtn.disabled = won; }
    function check() {
      if (!solved(cars)) return;
      won = true; done.add(idx); localStorage.setItem('tg.rh.done', JSON.stringify([...done])); ctx.finish(true);
      const par = PZ[idx].par, stars = moves <= par ? '⭐⭐⭐ Perfect!' : moves <= par + 3 ? '⭐⭐ Great!' : '⭐ Solved!';
      banner.replaceChildren(h('div', { class: 'banner' }, `${stars} ${moves} moves (best possible ${par}).`, h('br'), h('button', { class: 'btn', onclick: () => load(Math.min(idx + 1, PZ.length - 1)) }, idx + 1 < PZ.length ? 'Next puzzle →' : 'Play again'), ' ', h('button', { class: 'btn', onclick: () => load(idx) }, 'Try for fewer moves')));
      drawPicker();
    }
    function undo() { if (history.length && !won) { cars = history.pop(); moves = Math.max(0, moves - 1); hintMove = null; draw(); status(); } }
    function hint() {
      const sol = solve(cars); if (!sol || !sol.length) return;
      hintMove = sol[0]; draw();
      const c = cars[hintMove.i];
      coach.innerHTML = c.id === 'X' ? '<b>Hint:</b> the red car can slide now!' : '<b>Hint:</b> try the highlighted car. Ask: <i>why does moving it help the cars behind it?</i>';
    }
    function load(i) {
      idx = i; ctx.newRound(); cars = parse(PZ[i].s); moves = 0; won = false; hintMove = null; history = []; banner.replaceChildren();
      coach.innerHTML = '<b>Think first:</b> which obstacle must you move first to create a path?'; drawPicker(); draw(); status();
    }
    load(0);
    return () => { board.onpointermove = null; };
  }

  Games.register({
    id: 'rushhour', title: 'Rush Hour', emoji: '🚗', color: '#fde7c8', age: 8, players: [1, 1], playersLabel: '1 player', solo: true,
    tagline: 'Slide the traffic out of the way to free the red car.',
    about: 'Rush Hour is a logic and problem-solving puzzle in which children move vehicles around a grid to free a blocked car. The challenge is working out which vehicles must move first and how each move affects the next.',
    tags: ['Logic', 'Planning', 'Spatial'], develops: ['Logical reasoning', 'Sequencing', 'Patience', 'Planning ahead'],
    ask: 'Which obstacle must you move first to create a path?',
    rules: ['Drag a car forwards or backwards along its lane — cars cannot turn or jump.', 'Get the red car to the exit on the right edge.', 'Fewer moves is better: every puzzle shows the best possible number.', 'Stuck? Use “Hint”, or “Undo” to back out of a dead end.'],
    engine: { parse, slides, shift, solve, solved, keyOf, grid },
    mount,
  });
})();
