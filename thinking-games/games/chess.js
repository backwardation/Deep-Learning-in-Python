/* CHESS — full rules (castling, en passant, promotion, check/mate/stalemate, draws) + alpha-beta AI. */
(function () {
  const { h, svg } = Games;
  const FILES = 'abcdefgh';
  const VAL = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 0 };
  const sqName = (i) => FILES[i & 7] + (8 - (i >> 3));

  function initial() {
    const b = new Array(64).fill('');
    const back = 'RNBQKBNR';
    for (let c = 0; c < 8; c++) { b[c] = 'b' + back[c]; b[8 + c] = 'bP'; b[48 + c] = 'wP'; b[56 + c] = 'w' + back[c]; }
    return { b, turn: 'w', castle: { wK: 1, wQ: 1, bK: 1, bQ: 1 }, ep: -1, half: 0, last: null };
  }

  const KN = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  const KG = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  const DG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const ST = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  function attacked(b, sq, by) {
    const r = sq >> 3, c = sq & 7;
    const at = (rr, cc) => (rr < 0 || rr > 7 || cc < 0 || cc > 7 ? '' : b[rr * 8 + cc]);
    const pr = by === 'w' ? r + 1 : r - 1;
    if (at(pr, c - 1) === by + 'P' || at(pr, c + 1) === by + 'P') return true;
    for (const [dr, dc] of KN) if (at(r + dr, c + dc) === by + 'N') return true;
    for (const [dr, dc] of KG) if (at(r + dr, c + dc) === by + 'K') return true;
    for (const [dirs, kinds] of [[DG, 'BQ'], [ST, 'RQ']]) {
      for (const [dr, dc] of dirs) {
        let rr = r + dr, cc = c + dc;
        while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
          const p = b[rr * 8 + cc];
          if (p) { if (p[0] === by && kinds.includes(p[1])) return true; break; }
          rr += dr; cc += dc;
        }
      }
    }
    return false;
  }
  const findKing = (b, col) => b.indexOf(col + 'K');
  const inCheck = (s, col = s.turn) => attacked(s.b, findKing(s.b, col), col === 'w' ? 'b' : 'w');

  function pseudo(s) {
    const { b, turn, castle, ep } = s, out = [], opp = turn === 'w' ? 'b' : 'w';
    for (let i = 0; i < 64; i++) {
      const p = b[i];
      if (!p || p[0] !== turn) continue;
      const r = i >> 3, c = i & 7, t = p[1];
      const add = (to, extra) => out.push({ from: i, to, cap: b[to] || (extra && extra.ep ? opp + 'P' : ''), ...extra });
      if (t === 'P') {
        const dir = turn === 'w' ? -1 : 1, start = turn === 'w' ? 6 : 1, last = turn === 'w' ? 0 : 7;
        const f = (r + dir) * 8 + c;
        if (r + dir >= 0 && r + dir < 8 && !b[f]) {
          add(f, r + dir === last ? { promo: 'Q' } : null);
          if (r === start && !b[f + dir * 8]) add(f + dir * 8, { dbl: true });
        }
        for (const dc of [-1, 1]) {
          const cc = c + dc; if (cc < 0 || cc > 7 || r + dir < 0 || r + dir > 7) continue;
          const to = (r + dir) * 8 + cc;
          if (b[to] && b[to][0] === opp) add(to, r + dir === last ? { promo: 'Q' } : null);
          else if (to === ep) add(to, { ep: true });
        }
      } else if (t === 'N' || t === 'K') {
        for (const [dr, dc] of t === 'N' ? KN : KG) {
          const rr = r + dr, cc = c + dc; if (rr < 0 || rr > 7 || cc < 0 || cc > 7) continue;
          const to = rr * 8 + cc; if (!b[to] || b[to][0] === opp) add(to);
        }
        if (t === 'K') {
          const row = turn === 'w' ? 56 : 0;
          if (i === row + 4 && !attacked(b, i, opp)) {
            if (castle[turn + 'K'] && !b[row + 5] && !b[row + 6] && b[row + 7] === turn + 'R' && !attacked(b, row + 5, opp) && !attacked(b, row + 6, opp)) add(row + 6, { castle: 'K' });
            if (castle[turn + 'Q'] && !b[row + 3] && !b[row + 2] && !b[row + 1] && b[row] === turn + 'R' && !attacked(b, row + 3, opp) && !attacked(b, row + 2, opp)) add(row + 2, { castle: 'Q' });
          }
        }
      } else {
        const dirs = t === 'B' ? DG : t === 'R' ? ST : DG.concat(ST);
        for (const [dr, dc] of dirs) {
          let rr = r + dr, cc = c + dc;
          while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
            const to = rr * 8 + cc;
            if (b[to]) { if (b[to][0] === opp) add(to); break; }
            add(to); rr += dr; cc += dc;
          }
        }
      }
    }
    return out;
  }

  function apply(s, m) {
    const b = s.b.slice(), p = b[m.from], turn = s.turn, opp = turn === 'w' ? 'b' : 'w';
    b[m.from] = ''; b[m.to] = m.promo ? turn + m.promo : p;
    if (m.ep) b[m.to + (turn === 'w' ? 8 : -8)] = '';
    if (m.castle) {
      const row = turn === 'w' ? 56 : 0;
      if (m.castle === 'K') { b[row + 5] = b[row + 7]; b[row + 7] = ''; } else { b[row + 3] = b[row]; b[row] = ''; }
    }
    const castle = { ...s.castle };
    if (p[1] === 'K') { castle[turn + 'K'] = 0; castle[turn + 'Q'] = 0; }
    for (const [sq, key] of [[56, 'wQ'], [63, 'wK'], [0, 'bQ'], [7, 'bK']]) if (m.from === sq || m.to === sq) castle[key] = 0;
    return { b, turn: opp, castle, ep: m.dbl ? (m.from + m.to) / 2 : -1, half: p[1] === 'P' || m.cap ? 0 : s.half + 1, last: m };
  }

  function legal(s) {
    return pseudo(s).filter((m) => { const n = apply(s, m); return !attacked(n.b, findKing(n.b, s.turn), n.turn); });
  }

  function status(s, seen) {
    const moves = legal(s);
    if (!moves.length) return inCheck(s) ? { over: true, mate: true, winner: s.turn === 'w' ? 'b' : 'w' } : { over: true, draw: 'stalemate' };
    if (s.half >= 100) return { over: true, draw: 'the 50-move rule' };
    const pcs = s.b.filter((x) => x && x[1] !== 'K');
    if (!pcs.length || (pcs.length === 1 && 'NB'.includes(pcs[0][1]))) return { over: true, draw: 'not enough pieces to checkmate' };
    if (seen && seen[key(s)] >= 3) return { over: true, draw: 'repeating the same position three times' };
    return { over: false, check: inCheck(s), moves };
  }
  const key = (s) => s.b.join(',') + s.turn + Object.values(s.castle).join('') + s.ep;

  // ----- AI -----
  const PST_P = [0, 0, 0, 0, 0, 0, 0, 0, 5, 5, 5, 5, 5, 5, 5, 5, 4, 4, 6, 8, 8, 6, 4, 4, 2, 3, 5, 10, 10, 5, 3, 2, 0, 0, 0, 12, 12, 0, 0, 0, 2, -2, -4, 2, 2, -4, -2, 2, 2, 4, 4, -10, -10, 4, 4, 2, 0, 0, 0, 0, 0, 0, 0, 0];
  const centre = (i) => { const r = i >> 3, c = i & 7; return 6 - (Math.abs(r - 3.5) + Math.abs(c - 3.5)); };
  function evaluate(s) { // from white's point of view
    let v = 0;
    for (let i = 0; i < 64; i++) {
      const p = s.b[i]; if (!p) continue;
      const w = p[0] === 'w', t = p[1];
      let x = VAL[t];
      if (t === 'P') x += PST_P[w ? i : 63 - i];
      else if (t === 'N' || t === 'B') x += centre(i) * 4;
      else if (t === 'Q') x += centre(i);
      else if (t === 'K') { const r = i >> 3; x += (w ? r : 7 - r) * 4 - (centre(i)); }
      v += w ? x : -x;
    }
    return v;
  }
  const order = (ms) => ms.sort((a, b) => (VAL[(b.cap || ' ')[1]] || 0) * 10 - (VAL[(a.cap || ' ')[1]] || 0) * 10 + ((b.promo ? 800 : 0) - (a.promo ? 800 : 0)));
  function quiesce(s, a, b, depth) { // keep resolving captures so the AI doesn't stop mid-exchange
    const stand = (s.turn === 'w' ? 1 : -1) * evaluate(s);
    if (depth === 0) return stand;
    if (stand >= b) return stand;
    if (stand > a) a = stand;
    const caps = order(pseudo(s).filter((m) => m.cap || m.promo));
    for (const m of caps) {
      const n = apply(s, m);
      if (attacked(n.b, findKing(n.b, s.turn), n.turn)) continue;
      const v = -quiesce(n, -b, -a, depth - 1);
      if (v >= b) return v;
      if (v > a) a = v;
    }
    return a;
  }
  function negamax(s, d, a, b) {
    const ms = legal(s);
    if (!ms.length) return inCheck(s) ? -100000 - d : 0;
    if (d === 0) return quiesce(s, a, b, 4);
    let best = -Infinity;
    for (const m of order(ms)) {
      const v = -negamax(apply(s, m), d - 1, -b, -a);
      if (v > best) best = v;
      if (best > a) a = best;
      if (a >= b) break;
    }
    return best;
  }
  function bestMove(s, level) {
    const ms = legal(s); if (!ms.length) return null;
    if (level === 'easy' && Math.random() < 0.4) return Games.pick(ms);
    const depth = level === 'hard' ? 3 : level === 'easy' ? 1 : 2;
    let best = [], bv = -Infinity;
    for (const m of order(ms)) {
      const v = -negamax(apply(s, m), depth - 1, -Infinity, Infinity) + Math.random() * 6;
      if (v > bv + 0.0001) { bv = v; best = [m]; } else if (Math.abs(v - bv) < 0.0001) best.push(m);
    }
    return Games.pick(best);
  }

  // ----- UI -----
  const GLYPH = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' };
  const NAMES = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn' };

  function mount(el, cfg, ctx) {
    let s = initial(), hist = [], sel = -1, targets = [], over = false, busy = false, dead = false, hint = null, anim = null, lastText = '';
    let showDanger = localStorage.getItem('tg.chess.danger') !== '0';
    const seen = {}; seen[key(s)] = 1;
    const msg = h('div', { class: 'msg' }), dot = h('div', { class: 'dot' });
    const cap = h('div', { class: 'small' });
    const coach = h('div', { class: 'coach' });
    const board = svg('svg', { viewBox: '0 0 360 360', class: 'noselect', style: 'width:min(100%,560px);height:auto;touch-action:manipulation', role: 'grid', 'aria-label': 'Chess board' });
    const banner = h('div');
    const undoBtn = h('button', { class: 'btn sm', onclick: undo }, '↶ Take back');
    const hintBtn = h('button', { class: 'btn sm', onclick: showHint }, '💡 Hint');
    const dangerBox = h('input', { type: 'checkbox', onchange: () => { showDanger = dangerBox.checked; localStorage.setItem('tg.chess.danger', showDanger ? '1' : '0'); draw(); } });
    dangerBox.checked = showDanger;
    const lastEl = h('div', { class: 'small', 'aria-live': 'polite' });
    el.append(h('div', { class: 'status' }, dot, msg), h('div', { class: 'boardwrap' }, board), lastEl, cap,
      h('div', { class: 'toolbar' }, undoBtn, hintBtn, h('label', { class: 'toggle', title: 'Red ring: your piece can be captured for free. Orange ring: attacked but protected.' }, dangerBox, 'Show danger')), coach, banner);
    const humanTurn = () => Games.isAI(cfg, s.turn === 'w' ? 0 : 1) === false;

    function draw() {
      board.replaceChildren();
      const kingSq = inCheck(s) ? findKing(s.b, s.turn) : -1;
      for (let i = 0; i < 64; i++) {
        const r = i >> 3, c = i & 7, light = (r + c) % 2 === 0;
        let fill = light ? '#f0d9b5' : '#b58863';
        if (s.last && (i === s.last.from || i === s.last.to)) fill = light ? '#f7ec7a' : '#d9c24a';
        if (i === kingSq) fill = '#ff7b6b';
        if (i === sel) fill = '#7fd1a0';
        if (hint && (i === hint.from || i === hint.to)) fill = '#8ec5ff';
        board.append(svg('rect', { x: c * 45, y: r * 45, width: 45, height: 45, fill, onclick: () => click(i), role: 'gridcell', 'aria-label': sqName(i) + (s.b[i] ? ' ' + NAMES[s.b[i][1]] : '') }));
        if (c === 0) board.append(svg('text', { x: 2, y: r * 45 + 10, 'font-size': 9, fill: light ? '#b58863' : '#f0d9b5', 'pointer-events': 'none' }, 8 - r));
        if (r === 7) board.append(svg('text', { x: c * 45 + 36, y: 355, 'font-size': 9, fill: light ? '#b58863' : '#f0d9b5', 'pointer-events': 'none' }, FILES[c]));
      }
      const me = s.turn, opp = me === 'w' ? 'b' : 'w', dangerOn = showDanger && humanTurn() && !over;
      if (dangerOn) for (let i = 0; i < 64; i++) {
        const p = s.b[i]; if (!p || p[0] !== me || p[1] === 'K' || !attacked(s.b, i, opp)) continue;
        const hanging = !attacked(s.b, i, me);
        board.append(svg('circle', { cx: (i & 7) * 45 + 22.5, cy: (i >> 3) * 45 + 22.5, r: 19, fill: hanging ? 'rgba(209,73,63,.28)' : 'none', stroke: hanging ? '#d1493f' : '#e8a03b', 'stroke-width': 3, 'stroke-dasharray': hanging ? '' : '5 4', 'pointer-events': 'none' }));
      }
      for (let i = 0; i < 64; i++) {
        const p = s.b[i]; if (!p) continue;
        const w = p[0] === 'w';
        board.append(svg('text', { x: (i & 7) * 45 + 22.5, y: (i >> 3) * 45 + 36, 'text-anchor': 'middle', 'font-size': 36, fill: w ? '#fff' : '#1b1b1b', stroke: w ? '#222' : '#000', 'stroke-width': w ? 1.2 : 0.4, 'pointer-events': 'none', 'data-sq': i, style: 'font-family:"Segoe UI Symbol","DejaVu Sans","Noto Sans Symbols 2",sans-serif' }, GLYPH[p[1]] + '︎'));
      }
      for (const m of targets) {
        const x = (m.to & 7) * 45 + 22.5, y = (m.to >> 3) * 45 + 22.5;
        let unsafe = false;
        if (dangerOn) { const n = apply(s, m); unsafe = attacked(n.b, m.to, opp) && !attacked(n.b, m.to, me); }
        const col = unsafe ? 'rgba(209,73,63,.8)' : 'rgba(30,120,70,.65)';
        board.append(svg('circle', { cx: x, cy: y, r: s.b[m.to] || m.ep ? 20 : 7, fill: s.b[m.to] || m.ep ? 'none' : col, stroke: col, 'stroke-width': 4, 'pointer-events': 'none' }));
      }
      if (anim) {
        const el2 = board.querySelector(`text[data-sq="${anim.to}"]`);
        if (el2 && el2.animate) el2.animate([{ transform: `translate(${((anim.from & 7) - (anim.to & 7)) * 45}px,${((anim.from >> 3) - (anim.to >> 3)) * 45}px)` }, { transform: 'none' }], { duration: 220, easing: 'ease-out' });
        anim = null;
      }
    }
    function describe(prev, m) {
      const p = prev.b[m.from], who = p[0] === 'w' ? 'White' : 'Black';
      if (m.castle) return `${who} castled ${m.castle === 'K' ? 'kingside' : 'queenside'}.`;
      return `${who} moved ${NAMES[p[1]]} ${sqName(m.from)} → ${sqName(m.to)}` + (m.cap ? ` and captured a ${NAMES[m.cap[1]]}` : '') + (m.promo ? ', promoting to a queen' : '') + '.';
    }
    function lost(col) {
      const start = { P: 8, N: 2, B: 2, R: 2, Q: 1 }, have = {};
      s.b.forEach((p) => { if (p && p[0] === col) have[p[1]] = (have[p[1]] || 0) + 1; });
      return Object.keys(start).filter((t) => (have[t] || 0) < start[t]).map((t) => GLYPH[t].repeat(start[t] - (have[t] || 0))).join('');
    }
    function refresh() {
      const st = status(s, seen); over = st.over;
      dot.style.background = s.turn === 'w' ? '#fff' : '#222';
      const who = s.turn === 'w' ? 'White' : 'Black';
      if (st.over) {
        const text = st.mate ? `Checkmate! ${st.winner === 'w' ? 'White' : 'Black'} wins.` : `Draw by ${st.draw}.`;
        msg.textContent = text; banner.replaceChildren(h('div', { class: 'banner' }, text, h('br'), h('button', { class: 'btn', onclick: ctx.restart }, 'Play again')));
        const humans = cfg.humans; ctx.finish(st.mate ? (humans === 2 || st.winner === 'w') : false);
      } else msg.textContent = (st.check ? `${who} is in check! ` : '') + `${who} to move` + (humanTurn() ? '' : ' — thinking…');
      lastEl.textContent = lastText ? 'Last move: ' + lastText : '';
      cap.textContent = `Captured — by White: ${lost('b') || '–'}   by Black: ${lost('w') || '–'}`;
      coach.innerHTML = humanTurn() && !over ? '<b>Think first:</b> what might your opponent do after your next move?' : '&nbsp;';
      undoBtn.disabled = !hist.length || busy;
      hintBtn.disabled = over || !humanTurn() || busy;
      draw();
    }
    function play(m) {
      lastText = describe(s, m); anim = m;
      hist.push(s); s = apply(s, m); sel = -1; targets = []; hint = null;
      Games.sound(m.cap ? 'capture' : 'move'); if (inCheck(s)) setTimeout(() => Games.sound('error'), 120);
      const k = key(s); seen[k] = (seen[k] || 0) + 1;
      refresh(); maybeAI();
    }
    function click(i) {
      if (over || busy || !humanTurn()) return;
      const m = targets.find((t) => t.to === i);
      if (m) return play(m);
      const p = s.b[i];
      if (p && p[0] === s.turn) { sel = i; targets = legal(s).filter((x) => x.from === i); Games.sound('select'); } else { sel = -1; targets = []; }
      draw();
    }
    function maybeAI() {
      if (over || humanTurn() || dead) return;
      busy = true; refresh();
      setTimeout(() => {
        if (dead) return;
        const m = bestMove(s, cfg.level); busy = false;
        if (m) play(m);
      }, 350);
    }
    function undo() {
      if (!hist.length || busy) return;
      do { const k = key(s); seen[k]--; s = hist.pop(); } while (hist.length && !humanTurn() && cfg.humans < 2);
      sel = -1; targets = []; hint = null; lastText = ''; banner.replaceChildren(); refresh();
    }
    function showHint() {
      if (over || !humanTurn()) return;
      hint = bestMove(s, 'normal'); draw();
      coach.innerHTML = '<b>Hint:</b> look at the blue squares — but ask yourself <i>why</i> that move might be good.';
    }
    refresh(); maybeAI();
    return () => { dead = true; };
  }

  Games.register({
    id: 'chess', title: 'Chess', emoji: '♞', color: '#dfe7f5', age: 6, players: [2, 2], playersLabel: '2 players',
    tagline: 'Plan ahead, weigh each move, and adapt to your opponent.',
    about: 'Chess teaches children to think ahead, anticipate consequences and consider several possible outcomes before making a move. Every move creates new possibilities and challenges.',
    tags: ['Strategy', 'Planning'], develops: ['Strategic thinking', 'Concentration', 'Planning', 'Patience', 'Decision-making'],
    ask: 'What do you think your opponent might do after your next move?',
    rules: ['Tap a piece to see where it can go, then tap a square to move. You play White.', 'Capture by moving onto an opponent’s piece. Protect your king — if it can’t escape attack, you lose (checkmate).', 'Special moves (castling, en passant, promotion to queen) are built in.', '“Show danger” rings pieces that can be captured (red = unprotected) and turns unsafe destination dots red. Use “Take back” to learn from a mistake, and “Hint” when stuck.'],
    engine: { initial, legal, apply, status, bestMove, key },
    mount,
  });
})();
