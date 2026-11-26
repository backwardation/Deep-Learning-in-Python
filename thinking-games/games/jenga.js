/* JENGA: a tower of 54 blocks. Stability is computed from real statics:
   for every layer, the centre of mass of everything above must sit inside the convex hull of the blocks left in that layer. */
(function () {
  const { h, svg } = Games;
  const BL = 3, BW = 1, BH = 0.72; // block length / width / height (world units)

  function newBlock(layerIdx, slot) {
    return { slot, lat: (Math.random() - 0.5) * 0.07, lon: (Math.random() - 0.5) * 0.12, mass: 1 + (Math.random() - 0.5) * 0.12, hue: 28 + Math.random() * 12, light: 58 + Math.random() * 10 };
  }
  function initial(layers = 18) {
    return { layers: Array.from({ length: layers }, (_, i) => ({ blocks: [0, 1, 2].map((s) => newBlock(i, s)) })), turn: 0, over: false };
  }
  const orientOf = (i) => i % 2; // 0: blocks run along x, stacked along z; 1: run along z, stacked along x
  /** footprint rectangle centre + half sizes in (x,z) */
  function footprint(layerIdx, b) {
    const across = b.slot - 1 + b.lat, along = b.lon;
    return orientOf(layerIdx) === 0 ? { x: along, z: across, hx: BL / 2, hz: BW / 2 } : { x: across, z: along, hx: BW / 2, hz: BL / 2 };
  }
  const hull = (pts) => { // monotonic chain
    pts = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
    for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (const p of pts.slice().reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  };
  /** stability margin: >0 stable (distance of the tightest centre of mass from its support edge); <=0 topples */
  function margin(layers) {
    let worst = Infinity, mass = 0, mx = 0, mz = 0;
    for (let L = layers.length - 1; L >= 0; L--) {
      if (mass > 0) {
        const pts = []; layers[L].blocks.forEach((b) => { const f = footprint(L, b); pts.push([f.x - f.hx, f.z - f.hz], [f.x + f.hx, f.z - f.hz], [f.x + f.hx, f.z + f.hz], [f.x - f.hx, f.z + f.hz]); });
        if (!pts.length) return -1;
        const hp = hull(pts), cx = mx / mass, cz = mz / mass; let m = Infinity;
        for (let i = 0; i < hp.length; i++) { const a = hp[i], b = hp[(i + 1) % hp.length], ex = b[0] - a[0], ez = b[1] - a[1], len = Math.hypot(ex, ez) || 1; m = Math.min(m, (ex * (cz - a[1]) - ez * (cx - a[0])) / len); }
        worst = Math.min(worst, m);
      }
      layers[L].blocks.forEach((b) => { const f = footprint(L, b); mass += b.mass; mx += b.mass * f.x; mz += b.mass * f.z; });
    }
    return worst;
  }
  const topComplete = (layers) => { for (let i = layers.length - 1; i >= 0; i--) if (layers[i].blocks.length === 3) return i; return -1; };
  const removable = (layers, L, slot) => L < topComplete(layers) && layers[L].blocks.some((b) => b.slot === slot);
  function without(layers, L, slot) { return layers.map((ly, i) => (i === L ? { blocks: ly.blocks.filter((b) => b.slot !== slot) } : ly)); }
  /** Pull a block out and stack it on top. */
  function pull(layers, L, slot) {
    const out = without(layers, L, slot).map((ly) => ({ blocks: ly.blocks.slice() }));
    const top = out[out.length - 1];
    if (top.blocks.length < 3) { const used = new Set(top.blocks.map((b) => b.slot)); const s = [0, 1, 2].find((x) => !used.has(x)); top.blocks.push(newBlock(out.length - 1, s)); }
    else out.push({ blocks: [newBlock(out.length, 0)] });
    return out;
  }
  const options = (layers) => { const o = []; layers.forEach((ly, L) => ly.blocks.forEach((b) => { if (L < topComplete(layers)) o.push({ L, slot: b.slot }); })); return o; };
  /** chance that the tower falls when this block is pulled (certain if the physics say so) */
  function riskOf(layers, L, slot) {
    const m = margin(without(layers, L, slot)); if (m <= 0) return 1;
    return Math.max(0, 1 - m / 0.16) * 0.55;
  }
  function aiPick(layers, level) {
    const opts = options(layers); if (!opts.length) return null;
    const scored = opts.map((o) => ({ ...o, risk: riskOf(layers, o.L, o.slot) }));
    if (level === 'easy' && Math.random() < 0.35) return Games.pick(opts);
    if (level === 'normal' && Math.random() < 0.1) return Games.pick(opts);
    scored.sort((a, b) => a.risk - b.risk + (Math.random() - .5) * (level === 'hard' ? 0.001 : 0.08));
    return scored[0];
  }

  // ---------- rendering (isometric projection with painter's algorithm) ----------
  function mount(el, cfg, ctx) {
    let st = initial(), sel = null, angle = 0.6, over = false, busy = false, dead = false, coach = false, note = '';
    const W = 420, H = 520;
    const msg = h('div', { class: 'msg' }), dot = h('div', { class: 'dot' }), banner = h('div'), coachEl = h('div', { class: 'coach' });
    const board = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'noselect', style: 'width:min(100%,460px);height:auto;touch-action:none;background:linear-gradient(#e6f0f8,#fdf6e3);border-radius:14px', role: 'group', 'aria-label': '3D Jenga tower' });
    const btn = (t, f) => h('button', { class: 'btn', onclick: f }, t);
    const pullB = h('button', { class: 'btn primary', onclick: doPull }, 'Pull this block'), coachB = btn('Stability coach: off', () => { coach = !coach; coachB.textContent = `Stability coach: ${coach ? 'on' : 'off'}`; refresh(); });
    el.append(h('div', { class: 'status' }, dot, msg), h('div', { class: 'boardwrap' }, board),
      h('div', { class: 'toolbar' }, btn('⟲ Turn left', () => { angle -= 0.35; draw(); }), btn('⟳ Turn right', () => { angle += 0.35; draw(); }), pullB, coachB), coachEl, banner);
    const humanTurn = () => !Games.isAI(cfg, st.turn);

    function layout() {
      const n = st.layers.length, S = Math.min(40, 400 / (BL * 0.75 + n * BH * 0.87));
      const T = 0.5; // tilt
      const cx = W / 2, floorY = H - 70;
      const proj = (x, y, z) => { const ca = Math.cos(angle), sa = Math.sin(angle), xr = x * ca - z * sa, zr = x * sa + z * ca; return [cx + xr * S, floorY - y * S * Math.cos(T) + zr * S * Math.sin(T), zr]; };
      return { S, T, proj, floorY, ca: Math.cos(angle), sa: Math.sin(angle) };
    }
    function blockGroup(L, b, lay, opts) {
      const f = footprint(L, b), y0 = L * BH, y1 = y0 + BH * 0.97;
      const x0 = f.x - f.hx, x1 = f.x + f.hx, z0 = f.z - f.hz, z1 = f.z + f.hz, P = lay.proj;
      const c = (x, y, z) => P(x, y, z);
      const col = (dl) => `hsl(${b.hue},62%,${Math.max(25, Math.min(80, b.light + dl))}%)`;
      const isSel = sel && sel.L === L && sel.slot === b.slot, canTake = removable(st.layers, L, b.slot);
      const g = svg('g', { style: canTake && humanTurn() && !busy ? 'cursor:pointer' : '', onclick: () => pick(L, b.slot), 'data-layer': L, 'data-slot': b.slot, role: 'button', 'aria-label': `Layer ${L + 1}, block ${b.slot + 1}` });
      const poly = (pts, fill) => svg('polygon', { points: pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' '), fill: isSel ? '#ffd23f' : fill, stroke: isSel ? '#b8860b' : 'rgba(60,35,10,.55)', 'stroke-width': isSel ? 1.8 : 0.8, 'stroke-linejoin': 'round' });
      // side faces facing the camera: normals (±x, ±z) rotated; visible if rotated normal z > 0
      const faces = [];
      const nz = (nx, nz_) => nx * lay.sa + nz_ * lay.ca;
      if (nz(1, 0) > 0) faces.push([[c(x1, y0, z0), c(x1, y0, z1), c(x1, y1, z1), c(x1, y1, z0)], col(-10 + nz(1, 0) * -6)]);
      if (nz(-1, 0) > 0) faces.push([[c(x0, y0, z1), c(x0, y0, z0), c(x0, y1, z0), c(x0, y1, z1)], col(-10 + nz(-1, 0) * -6)]);
      if (nz(0, 1) > 0) faces.push([[c(x0, y0, z1), c(x1, y0, z1), c(x1, y1, z1), c(x0, y1, z1)], col(-4 - nz(0, 1) * 8)]);
      if (nz(0, -1) > 0) faces.push([[c(x1, y0, z0), c(x0, y0, z0), c(x0, y1, z0), c(x1, y1, z0)], col(-4 - nz(0, -1) * 8)]);
      faces.forEach(([pts, fill]) => g.append(poly(pts, fill)));
      g.append(poly([c(x0, y1, z0), c(x1, y1, z0), c(x1, y1, z1), c(x0, y1, z1)], col(8)));
      return { g, depth: P(f.x, y0, f.z)[2] };
    }
    function draw() {
      board.replaceChildren(); const lay = layout();
      const fl = [[-3.2, 0, -3.2], [3.2, 0, -3.2], [3.2, 0, 3.2], [-3.2, 0, 3.2]].map(([x, y, z]) => lay.proj(x, y, z));
      board.append(svg('polygon', { points: fl.map((p) => p[0] + ',' + p[1]).join(' '), fill: '#8d6e4b', stroke: '#5d4630', 'stroke-width': 2 }));
      const items = []; st.layers.forEach((ly, L) => ly.blocks.forEach((b) => items.push({ L, ...blockGroup(L, b, lay) })));
      items.sort((a, b) => a.L - b.L || a.depth - b.depth).forEach((it) => board.append(it.g));
      board.onpointerdown = (e) => { if (e.target.closest && e.target.closest('g[data-layer]')) return; board._drag = { x: e.clientX, a: angle }; board.setPointerCapture(e.pointerId); };
      board.onpointermove = (e) => { if (board._drag) { angle = board._drag.a + (e.clientX - board._drag.x) * 0.012; draw(); } };
      board.onpointerup = () => { board._drag = null; };
    }
    function pick(L, slot) {
      if (over || busy || !humanTurn()) return;
      if (!removable(st.layers, L, slot)) { note = 'You can’t take blocks from the top two levels — try a lower one.'; sel = null; return refresh(); }
      sel = { L, slot }; note = ''; refresh();
    }
    function refresh() {
      dot.style.background = st.turn === 0 ? '#e8743b' : '#3b7be8';
      const who = cfg.humans === 2 ? `Player ${st.turn + 1}` : st.turn === 0 ? 'You' : 'Computer';
      if (!over) msg.textContent = note || (humanTurn() ? `${who}: tap a block, then “Pull this block”. Choose carefully!` : 'The computer is studying the tower…');
      pullB.disabled = !sel || over || busy || !humanTurn();
      if (coach && sel && humanTurn() && !over) {
        const m = margin(without(st.layers, sel.L, sel.slot)), r = riskOf(st.layers, sel.L, sel.slot);
        coachEl.innerHTML = `<b>Coach:</b> ${m <= 0 ? 'Pulling this block would topple the tower — the weight above would no longer be supported.' : r > 0.3 ? 'Very risky: the weight above is almost off-balance.' : r > 0.05 ? 'A little wobbly — can you find a safer block?' : 'Looks safe: the blocks left still support the weight above.'}`;
      } else coachEl.innerHTML = !over && humanTurn() ? '<b>Think first:</b> which block appears safest to remove, and what could happen if you choose incorrectly?' : '&nbsp;';
      draw();
    }
    async function collapse(loserTurn) {
      Games.sound('crash');
      busy = true; over = true; sel = null; draw();
      board.querySelectorAll('g[data-layer]').forEach((g) => {
        const dx = (Math.random() - 0.5) * 260, dy = 60 + Math.random() * 120 + Number(g.dataset.layer) * 0, rot = (Math.random() - 0.5) * 220;
        g.style.transformBox = 'fill-box'; g.style.transformOrigin = 'center';
        g.animate([{ transform: 'translate(0,0) rotate(0)' }, { transform: `translate(${dx}px,${dy + (18 - Number(g.dataset.layer)) * 4}px) rotate(${rot}deg)` }], { duration: 900 + Math.random() * 700, easing: 'cubic-bezier(.4,0,1,.9)', fill: 'forwards', delay: Math.random() * 200 });
      });
      await Games.sleep(1900); if (dead) return;
      const loser = loserTurn, winner = 1 - loser;
      const t = cfg.humans === 2 ? `💥 Crash! Player ${loser + 1} toppled the tower — Player ${winner + 1} wins!` : loser === 0 ? '💥 Crash! The tower fell on your turn. Try again!' : '💥 The computer toppled it — you win!';
      msg.textContent = t; banner.replaceChildren(h('div', { class: 'banner' }, t, h('br'), h('button', { class: 'btn', onclick: ctx.restart }, 'Build a new tower')));
      coachEl.innerHTML = '&nbsp;'; ctx.finish(cfg.humans === 2 ? true : loser === 1); pullB.disabled = true;
    }
    async function attempt(L, slot) {
      const risk = riskOf(st.layers, L, slot);
      busy = true; sel = { L, slot }; refresh(); msg.textContent = 'Easing the block out…'; await Games.sleep(900); if (dead) return;
      if (Math.random() < risk) return collapse(st.turn);
      Games.sound('move'); st = { ...st, layers: pull(st.layers, L, slot), turn: 1 - st.turn }; sel = null; busy = false; note = humanTurn() && cfg.humans < 2 ? 'The tower held — your turn!' : ''; refresh();
      if (margin(st.layers) <= 0) return collapse(1 - st.turn); // safety net: top block placement made it unstable
      if (!humanTurn()) aiTurn(); else if (cfg.humans === 2) note = '';
    }
    function doPull() { if (sel && humanTurn() && !busy && !over) attempt(sel.L, sel.slot); }
    function aiTurn() {
      if (dead || over) return; busy = true; refresh();
      setTimeout(() => { if (dead) return; busy = false; const p = aiPick(st.layers, cfg.level); if (!p) return; sel = null; attempt(p.L, p.slot); }, 900);
    }
    refresh(); if (!humanTurn()) aiTurn();
    return () => { dead = true; };
  }

  Games.register({
    id: 'jenga', title: 'Jenga', emoji: '🧱', color: '#f6e4c4', age: 6, players: [2, 2], playersLabel: '2 players',
    tagline: 'Pull a block, keep the tower standing, and judge the risk.',
    about: 'Jenga requires players to remove wooden blocks from a tower without making it collapse. Children must assess stability, observe patterns, exercise patience and consider the consequences of each move.',
    tags: ['Spatial', 'Logic'], develops: ['Spatial reasoning', 'Observation', 'Concentration', 'Risk assessment'],
    ask: 'Which block appears safest to remove, and what could happen if you choose incorrectly?',
    rules: ['Tap a block and press “Pull this block”. It moves to the top of the tower. Drag the background (or use the turn buttons) to look from every side.', 'You can’t pull from the top two levels.', 'The tower is simulated with real balance rules: if the weight above a level is no longer supported by the blocks left in it, it falls.', 'Whoever makes the tower fall loses. Switch the Stability coach on to learn why a block is safe or risky.'],
    engine: { initial, margin, pull, options, riskOf, aiPick, removable, topComplete },
    mount,
  });
})();
