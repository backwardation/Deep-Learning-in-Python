/* SCRABBLE: standard 15x15 board, 100-tile bag, premium squares, full dictionary check, word-finding AI. */
(function () {
  const { h, svg } = Games;
  const N = 15;
  const DIST = { A: 9, B: 2, C: 2, D: 4, E: 12, F: 2, G: 3, H: 2, I: 9, J: 1, K: 1, L: 4, M: 2, N: 6, O: 8, P: 2, Q: 1, R: 6, S: 4, T: 6, U: 4, V: 2, W: 2, X: 1, Y: 2, Z: 1, '?': 2 };
  const PTS = { A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1, J: 8, K: 5, L: 1, M: 3, N: 1, O: 1, P: 3, Q: 10, R: 1, S: 1, T: 1, U: 1, V: 4, W: 4, X: 8, Y: 4, Z: 10, '?': 0 };
  const PREM = {};
  const setP = (type, list) => list.forEach(([r, c]) => { PREM[r * N + c] = type; });
  setP('TW', [[0, 0], [0, 7], [0, 14], [7, 0], [7, 14], [14, 0], [14, 7], [14, 14]]);
  setP('DW', [[1, 1], [2, 2], [3, 3], [4, 4], [1, 13], [2, 12], [3, 11], [4, 10], [13, 1], [12, 2], [11, 3], [10, 4], [13, 13], [12, 12], [11, 11], [10, 10], [7, 7]]);
  setP('TL', [[1, 5], [1, 9], [5, 1], [5, 5], [5, 9], [5, 13], [9, 1], [9, 5], [9, 9], [9, 13], [13, 5], [13, 9]]);
  setP('DL', [[0, 3], [0, 11], [2, 6], [2, 8], [3, 0], [3, 7], [3, 14], [6, 2], [6, 6], [6, 8], [6, 12], [7, 3], [7, 11], [8, 2], [8, 6], [8, 8], [8, 12], [11, 0], [11, 7], [11, 14], [12, 6], [12, 8], [14, 3], [14, 11]]);
  const PREM_STYLE = { TW: ['#d9453b', 'TW'], DW: ['#f0a5a0', 'DW'], TL: ['#3a79c4', 'TL'], DL: ['#a9cdee', 'DL'] };

  // ---------- dictionary ----------
  function makeDict(list) {
    const words = list.slice().sort(), set = new Set(words);
    const lower = (p) => { let lo = 0, hi = words.length; while (lo < hi) { const m = (lo + hi) >> 1; if (words[m] < p) lo = m + 1; else hi = m; } return lo; };
    return { has: (w) => set.has(w), prefix: (p) => { const i = lower(p); return i < words.length && words[i].startsWith(p); }, size: words.length };
  }
  let dictPromise = null;
  function loadDict() {
    if (!dictPromise) dictPromise = fetch('data/words.txt').then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }).then((t) => makeDict(t.split('\n').filter(Boolean)));
    return dictPromise;
  }

  // ---------- rules ----------
  const newBag = () => Games.shuffle(Object.entries(DIST).flatMap(([l, n]) => Array(n).fill(l)));
  function initial(n) {
    const bag = newBag();
    return { board: new Array(N * N).fill(null), racks: Array.from({ length: n }, () => bag.splice(0, 7)), bag, scores: new Array(n).fill(0), turn: 0, passes: 0, over: false, last: [], log: [] };
  }
  /** placements: [{r,c,l (letter A-Z or '?' tile), as (assigned letter for blank)}] — tile.l is rack tile; ch = displayed letter */
  function evaluate(board, pl, dict) {
    if (!pl.length) return { ok: false, reason: 'Place at least one tile.' };
    const cellSet = new Set(); for (const p of pl) { const k = p.r * N + p.c; if (board[k] || cellSet.has(k)) return { ok: false, reason: 'That square is already taken.' }; cellSet.add(k); }
    const sameRow = pl.every((p) => p.r === pl[0].r), sameCol = pl.every((p) => p.c === pl[0].c);
    if (!sameRow && !sameCol) return { ok: false, reason: 'Tiles must be placed in a single row or column.' };
    const tmp = board.slice(); pl.forEach((p) => { tmp[p.r * N + p.c] = { ch: p.ch, blank: p.l === '?' }; });
    const first = board.every((x) => !x);
    if (pl.length > 1) { const a = pl.map((p) => (sameRow ? p.c : p.r)), lo = Math.min(...a), hi = Math.max(...a); for (let i = lo; i <= hi; i++) if (!tmp[sameRow ? pl[0].r * N + i : i * N + pl[0].c]) return { ok: false, reason: 'There can’t be gaps between your tiles.' }; }
    if (first && !cellSet.has(7 * N + 7)) return { ok: false, reason: 'The first word must cover the centre ★.' };
    if (!first && !pl.some((p) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dr, dc]) => { const r = p.r + dr, c = p.c + dc; return r >= 0 && r < N && c >= 0 && c < N && board[r * N + c]; }))) return { ok: false, reason: 'Your word must connect to the tiles already on the board.' };
    const words = [], seen = new Set();
    const wordAt = (r, c, dr, dc) => {
      let sr = r, sc = c; while (sr - dr >= 0 && sc - dc >= 0 && tmp[(sr - dr) * N + sc - dc]) { sr -= dr; sc -= dc; }
      let er = sr, ec = sc, w = ''; const cells = [];
      while (er < N && ec < N && tmp[er * N + ec]) { w += tmp[er * N + ec].ch; cells.push([er, ec]); er += dr; ec += dc; }
      return { w, cells };
    };
    for (const p of pl) for (const [dr, dc] of [[0, 1], [1, 0]]) {
      const { w, cells } = wordAt(p.r, p.c, dr, dc); if (w.length < 2) continue;
      const id = cells[0].join(',') + dr; if (seen.has(id)) continue; seen.add(id);
      let sum = 0, mult = 1;
      for (const [r, c] of cells) { const t = tmp[r * N + c], isNew = cellSet.has(r * N + c); let v = t.blank ? 0 : PTS[t.ch];
        if (isNew) { const pr = PREM[r * N + c]; if (pr === 'DL') v *= 2; else if (pr === 'TL') v *= 3; else if (pr === 'DW') mult *= 2; else if (pr === 'TW') mult *= 3; }
        sum += v; }
      words.push({ word: w.toLowerCase(), score: sum * mult });
    }
    if (!words.length) return { ok: false, reason: 'Words need at least two letters.' };
    const bad = words.filter((x) => !dict.has(x.word));
    if (bad.length) return { ok: false, reason: `Not in the dictionary: ${bad.map((b) => b.word.toUpperCase()).join(', ')}`, words };
    const bingo = pl.length === 7 ? 50 : 0;
    return { ok: true, words, score: words.reduce((a, x) => a + x.score, 0) + bingo, bingo };
  }

  /** Find all legal plays for a rack (used by the AI and the hint button). */
  function findPlays(board, rack, dict) {
    const plays = [], first = board.every((x) => !x), counts = {};
    rack.forEach((l) => { counts[l] = (counts[l] || 0) + 1; });
    const letters = Object.keys(counts);
    const at = (r, c) => (r >= 0 && r < N && c >= 0 && c < N ? board[r * N + c] : null);
    for (const dir of [0, 1]) { // 0 across, 1 down; work in "line coordinates" (line index i, position j)
      const get = (i, j) => (dir ? at(j, i) : at(i, j)), cellRC = (i, j) => (dir ? [j, i] : [i, j]);
      for (let i = 0; i < N; i++) {
        const conn = new Array(N).fill(false);
        for (let j = 0; j < N; j++) {
          if (get(i, j)) { conn[j] = true; continue; }
          if (first) { const [r, c] = cellRC(i, j); conn[j] = r === 7 && c === 7; }
          else conn[j] = !!(get(i, j - 1) || get(i, j + 1) || (dir ? at(j, i - 1) || at(j, i + 1) : at(i - 1, j) || at(i + 1, j)));
        }
        const nextConn = new Array(N + 1).fill(99); for (let j = N - 1; j >= 0; j--) nextConn[j] = conn[j] ? j : nextConn[j + 1];
        const crossOk = (j, ch) => { // perpendicular word through (i,j) with ch
          const [r, c] = cellRC(i, j), dr = dir ? 0 : 1, dc = dir ? 1 : 0;
          let a = '', b = '', rr = r - dr, cc = c - dc; while (at(rr, cc)) { a = at(rr, cc).ch + a; rr -= dr; cc -= dc; }
          rr = r + dr; cc = c + dc; while (at(rr, cc)) { b += at(rr, cc).ch; rr += dr; cc += dc; }
          return !(a || b) || dict.has((a + ch + b).toLowerCase());
        };
        const crossAdj = (j) => { const [r, c] = cellRC(i, j), dr = dir ? 0 : 1, dc = dir ? 1 : 0; return !!(at(r - dr, c - dc) || at(r + dr, c + dc)); };
        for (let st = 0; st < N; st++) {
          if (st > 0 && get(i, st - 1)) continue;
          const rec = (j, prefix, placed, hasConn, left) => {
            const occupied = j < N && get(i, j);
            // can the word end before j?
            if (j > st && (j >= N || !occupied) && placed.length && hasConn && prefix.length >= 2 && dict.has(prefix.toLowerCase())) {
              const pl = placed.map((p) => { const [r, c] = cellRC(i, p.j); return { r, c, l: p.l, ch: p.ch }; });
              const ev = evaluate(board, pl, dict); if (ev.ok) plays.push({ placements: pl, score: ev.score, words: ev.words });
            }
            if (j >= N) return;
            if (occupied) { const ch = get(i, j).ch, np = prefix + ch; if (dict.prefix(np.toLowerCase())) rec(j + 1, np, placed, true, left); return; }
            if (left === 0) return;
            if (!hasConn && nextConn[j] - j > left) return;
            for (const l of letters) {
              if (!counts[l]) continue;
              const opts = l === '?' ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('') : [l];
              counts[l]--;
              for (const ch of opts) {
                const np = prefix + ch; if (!dict.prefix(np.toLowerCase())) continue;
                if (crossAdj(j) && !crossOk(j, ch)) continue;
                rec(j + 1, np, [...placed, { j, l, ch }], hasConn || conn[j], left - 1);
              }
              counts[l]++;
            }
          };
          rec(st, '', [], false, rack.length);
        }
      }
    }
    // single-tile plays are found twice (across/down); dedupe
    const uniq = new Map(); plays.forEach((p) => { const k = p.placements.map((x) => `${x.r},${x.c},${x.ch}`).sort().join('|'); if (!uniq.has(k) || uniq.get(k).score < p.score) uniq.set(k, p); });
    return [...uniq.values()].sort((a, b) => b.score - a.score);
  }
  function aiChoose(plays, level) {
    if (!plays.length) return null;
    if (level === 'hard') return plays[0];
    if (level === 'normal') return plays[Math.min(plays.length - 1, Games.rand(Math.min(6, plays.length)))];
    const pool = plays.slice(Math.floor(plays.length / 2)); // gentle: plays from the weaker half
    return Games.pick(pool.slice(0, Math.max(1, Math.min(pool.length, 40))));
  }
  function applyPlay(st, placements, score, wordsText) {
    const board = st.board.slice(), racks = st.racks.map((x) => x.slice()), bag = st.bag.slice(), scores = st.scores.slice();
    placements.forEach((p) => { board[p.r * N + p.c] = { ch: p.ch, blank: p.l === '?' }; const i = racks[st.turn].indexOf(p.l); racks[st.turn].splice(i, 1); });
    racks[st.turn].push(...bag.splice(0, Math.min(placements.length, bag.length)));
    scores[st.turn] += score; let over = false;
    if (!racks[st.turn].length) { over = true; racks.forEach((rk, i) => { if (i !== st.turn) { const pen = rk.reduce((a, l) => a + PTS[l], 0); scores[i] -= pen; scores[st.turn] += pen; } }); }
    return { ...st, board, racks, bag, scores, turn: (st.turn + 1) % st.scores.length, passes: 0, over, last: placements.map((p) => [p.r, p.c]), log: [...st.log, wordsText] };
  }
  function exchange(st, tiles) {
    const racks = st.racks.map((x) => x.slice()); let bag = st.bag.slice();
    tiles.forEach((l) => racks[st.turn].splice(racks[st.turn].indexOf(l), 1)); racks[st.turn].push(...bag.splice(0, tiles.length)); bag = Games.shuffle([...bag, ...tiles]);
    return { ...st, racks, bag, turn: (st.turn + 1) % st.scores.length, passes: st.passes + 1, last: [] };
  }
  const passTurn = (st) => ({ ...st, turn: (st.turn + 1) % st.scores.length, passes: st.passes + 1, last: [] });
  const finishedByPasses = (st) => st.passes >= st.scores.length * 2;

  // ---------- UI ----------
  function mount(el, cfg, ctx) {
    const n = cfg.players; let st = null, dict = null, tentative = [], selTile = -1, swapMode = false, swapSel = new Set(), busy = true, dead = false, note = '', hintPlay = null, blankPicker = null;
    const msg = h('div', { class: 'msg' }, 'Loading the dictionary…'), dot = h('div', { class: 'dot', style: { background: '#e8743b' } }), banner = h('div'), coach = h('div', { class: 'coach' });
    const scoresEl = h('div', { class: 'scores' }), logEl = h('div', { class: 'small', style: { margin: '6px 0' } });
    const C = 34, board = svg('svg', { viewBox: `0 0 ${N * C} ${N * C}`, class: 'noselect', style: 'width:min(100%,640px);height:auto;touch-action:manipulation;border-radius:8px', role: 'grid', 'aria-label': 'Scrabble board' });
    const rackEl = svg('svg', { viewBox: '0 0 330 52', class: 'noselect', style: 'width:min(100%,420px);height:auto', role: 'group', 'aria-label': 'Your rack' });
    const picker = h('div', { class: 'toolbar', style: { display: 'none' } });
    const B = {};
    const mk = (id, t, f, cls = 'btn') => (B[id] = h('button', { class: cls, onclick: f }, t));
    el.append(h('div', { class: 'status' }, dot, msg), scoresEl, h('div', { class: 'boardwrap' }, board), logEl, picker, h('div', { class: 'boardwrap' }, rackEl),
      h('div', { class: 'toolbar' }, mk('play', 'Play word', submit, 'btn primary'), mk('recall', 'Take back', () => { tentative = []; note = ''; refresh(); }), mk('shuffle', 'Shuffle', () => { st.racks[st.turn] = Games.shuffle(st.racks[st.turn]); tentative = []; refresh(); }), mk('swap', 'Swap tiles', toggleSwap), mk('pass', 'Pass', () => apply(passTurn(st), 'You passed.')), mk('hint', '💡 Hint', hint)), coach, banner);
    const humanTurn = () => st && !Games.isAI(cfg, st.turn);
    const rackNow = () => { const r = st.racks[st.turn].slice(); tentative.forEach((p) => r.splice(r.indexOf(p.l), 1)); return r; };
    const colour = ['#e8743b', '#3b7be8', '#2e9e6a', '#8e24aa'];

    function tileEl(g, x, y, size, ch, pts, extra) {
      g.append(svg('rect', { x: x + 1, y: y + 1, width: size - 2, height: size - 2, rx: 4, fill: '#f3d9a0', stroke: extra && extra.stroke || '#8a6a2c', 'stroke-width': extra && extra.sw || 1.2 }));
      g.append(svg('text', { x: x + size / 2 - (pts ? 1 : 0), y: y + size * .66, 'text-anchor': 'middle', 'font-size': size * .55, 'font-weight': 800, fill: extra && extra.blank ? '#b5651d' : '#2b1a05', 'pointer-events': 'none' }, ch === '?' ? '' : ch));
      if (pts) g.append(svg('text', { x: x + size - 4, y: y + size - 4, 'text-anchor': 'end', 'font-size': size * .26, fill: '#2b1a05', 'pointer-events': 'none' }, pts));
    }
    function drawBoard() {
      board.replaceChildren(); const last = new Set((st.last || []).map(([r, c]) => r * N + c)), hint = new Map((hintPlay ? hintPlay.placements : []).map((p) => [p.r * N + p.c, p.ch]));
      const canPlace = humanTurn() && !busy && selTile >= 0 && !swapMode;
      for (let i = 0; i < N * N; i++) {
        const r = Math.floor(i / N), c = i % N, x = c * C, y = r * C, t = st.board[i], tt = tentative.find((p) => p.r === r && p.c === c);
        if (t) { const g = svg('g'); tileEl(g, x, y, C, t.ch, t.blank ? 0 : PTS[t.ch], { stroke: last.has(i) ? '#e8743b' : null, sw: last.has(i) ? 3 : 1.2, blank: t.blank }); board.append(g); continue; }
        if (tt) { const g = svg('g', { style: 'cursor:pointer', onclick: () => { tentative = tentative.filter((p) => p !== tt); refresh(); } }); tileEl(g, x, y, C, tt.ch, tt.l === '?' ? 0 : PTS[tt.l], { stroke: '#e8743b', sw: 3, blank: tt.l === '?' }); board.append(g); continue; }
        const pr = PREM[i], [fill, label] = pr ? PREM_STYLE[pr] : ['#e7dfc9', ''];
        board.append(svg('rect', { x: x + 1, y: y + 1, width: C - 2, height: C - 2, rx: 3, fill: hint.has(i) ? '#ffd23f' : fill, style: canPlace ? 'cursor:pointer' : '', stroke: canPlace ? 'rgba(0,0,0,.25)' : 'none', onclick: () => place(r, c), role: 'gridcell', 'aria-label': `Row ${r + 1}, column ${c + 1}${label ? ', ' + label : ''}` }));
        if (hint.has(i)) board.append(svg('text', { x: x + C / 2, y: y + C * .65, 'text-anchor': 'middle', 'font-size': 17, 'font-weight': 800, fill: '#333', 'pointer-events': 'none' }, hint.get(i)));
        else if (i === 112) board.append(svg('text', { x: x + C / 2, y: y + C * .68, 'text-anchor': 'middle', 'font-size': 20, fill: '#d9453b', 'pointer-events': 'none' }, '★'));
        else if (label) board.append(svg('text', { x: x + C / 2, y: y + C * .62, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 800, fill: pr === 'TW' || pr === 'TL' ? '#fff' : '#5a2a28', 'pointer-events': 'none' }, label));
      }
    }
    function drawRack() {
      rackEl.replaceChildren();
      if (!humanTurn()) { rackEl.append(svg('text', { x: 165, y: 30, 'text-anchor': 'middle', fill: '#667', 'font-size': 14 }, busy ? 'Please wait…' : 'Waiting for the computer…')); return; }
      rackNow().forEach((l, i) => { const sel = swapMode ? swapSel.has(i) : i === selTile; const g = svg('g', { style: 'cursor:pointer', role: 'button', 'aria-label': l === '?' ? 'Blank tile' : `Letter ${l}`, onclick: () => { if (swapMode) { swapSel.has(i) ? swapSel.delete(i) : swapSel.add(i); } else selTile = selTile === i ? -1 : i; refresh(); } }); tileEl(g, i * 46 + 4, sel ? 0 : 6, 42, l, PTS[l] || 0, { stroke: sel ? '#e8743b' : null, sw: sel ? 3.5 : 1.2 }); rackEl.append(g); });
    }
    function refresh() {
      if (!st) return;
      const over = st.over || finishedByPasses(st);
      scoresEl.replaceChildren(...st.scores.map((sc, i) => h('div', { class: 'score' + (i === st.turn && !over ? ' turn' : '') }, h('span', { class: 'dot', style: { background: colour[i] } }), (i < cfg.humans ? (cfg.humans === 1 ? 'You' : `Player ${i + 1}`) : `Computer ${i - cfg.humans + 1}`) + ': ' + sc)), h('small', { class: 'hint' }, `Tiles in bag: ${st.bag.length}`));
      dot.style.background = colour[st.turn];
      logEl.textContent = st.log.length ? 'Last: ' + st.log[st.log.length - 1] : '';
      if (over) {
        const best = Math.max(...st.scores), w = st.scores.map((x, i) => (x === best ? i : -1)).filter((i) => i >= 0);
        const t = w.length > 1 ? 'It’s a tie!' : `${w[0] < cfg.humans ? (cfg.humans === 1 ? 'You win' : `Player ${w[0] + 1} wins`) : `Computer ${w[0] - cfg.humans + 1} wins`} with ${best} points!`;
        msg.textContent = t; banner.replaceChildren(h('div', { class: 'banner' }, t, h('br'), h('button', { class: 'btn', onclick: ctx.restart }, 'Play again'))); ctx.finish(w.length === 1 && w[0] < cfg.humans);
      } else if (!humanTurn()) msg.textContent = `Computer ${st.turn - cfg.humans + 1} is looking for a word…`;
      else msg.textContent = note || (swapMode ? 'Tap the tiles to swap, then press “Confirm swap”.' : `${cfg.humans > 1 ? `Player ${st.turn + 1}: ` : ''}tap a tile, then tap a square. ${st.board.every((x) => !x) ? 'Cover the ★ with your first word.' : ''}`);
      const my = humanTurn() && !busy && !over;
      B.play.disabled = !my || !tentative.length || swapMode; B.recall.disabled = !my || !tentative.length; B.shuffle.disabled = !my || swapMode;
      B.swap.disabled = !my || st.bag.length < 7 || !!tentative.length; B.swap.textContent = swapMode ? (swapSel.size ? 'Confirm swap' : 'Cancel swap') : 'Swap tiles'; B.pass.disabled = !my || !!tentative.length || swapMode; B.hint.disabled = !my || swapMode;
      if (my && tentative.length && dict) {
        const ev = evaluate(st.board, tentative, dict);
        if (ev.ok) coach.innerHTML = `<span class="preview">✓ ${ev.words.map((w) => `${w.word.toUpperCase()} (${w.score})`).join(' + ')}${ev.bingo ? ' + 50 bingo!' : ''} = ${ev.score} points.</span> Could a bonus square make it worth more?`;
        else coach.innerHTML = `<span class="preview bad">✗ Not yet:</span> ${ev.reason}`;
      } else coach.innerHTML = my ? '<b>Think first:</b> how can you use the letters you have to make the best possible word? Look for the coloured bonus squares!' : '&nbsp;';
      drawBoard(); drawRack();
    }
    function place(r, c) {
      if (!humanTurn() || busy || selTile < 0 || swapMode) return;
      const l = rackNow()[selTile];
      if (l === '?') { picker.style.display = 'flex'; picker.replaceChildren(h('span', { class: 'hint' }, 'Blank tile — choose a letter:'), ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((ch) => h('button', { class: 'btn sm', onclick: () => { picker.style.display = 'none'; tentative.push({ r, c, l: '?', ch }); selTile = -1; refresh(); } }, ch))); return; }
      tentative.push({ r, c, l, ch: l }); Games.sound('select'); selTile = -1; hintPlay = null; note = ''; refresh();
    }
    function submit() {
      const ev = evaluate(st.board, tentative, dict);
      if (!ev.ok) { note = '⚠ ' + ev.reason + ' — adjust your tiles and try again.'; Games.sound('error'); refresh(); return; }
      apply(applyPlay(st, tentative, ev.score, `${cfg.humans > 1 ? `Player ${st.turn + 1}` : 'You'}: ${ev.words.map((w) => `${w.word.toUpperCase()} (${w.score})`).join(', ')}${ev.bingo ? ' + 50 bingo bonus!' : ''} = ${ev.score}`), `+${ev.score} points!`); tentative = [];
    }
    function apply(next, text) { Games.sound(next.last && next.last.length ? (next.last.length >= 5 ? 'good' : 'move') : 'select'); st = next; tentative = []; selTile = -1; hintPlay = null; swapMode = false; swapSel.clear(); picker.style.display = 'none'; note = text || ''; busy = false; refresh(); setTimeout(aiTurn, 50); }
    function toggleSwap() {
      if (!swapMode) { swapMode = true; swapSel.clear(); refresh(); return; }
      if (swapSel.size) { const rk = rackNow(); apply(exchange(st, [...swapSel].map((i) => rk[i])), 'You swapped tiles.'); } else { swapMode = false; refresh(); }
    }
    function hint() { busy = true; note = 'Looking for a good word…'; refresh(); setTimeout(() => { const p = aiChoose(findPlays(st.board, st.racks[st.turn], dict), 'hard'); busy = false; hintPlay = p; note = p ? `Idea: ${p.words[0].word.toUpperCase()} for ${p.score} points (shown in yellow). Can you find an even better one?` : 'No word found — try swapping tiles or passing.'; refresh(); }, 30); }
    function aiTurn() {
      if (dead || !st || st.over || finishedByPasses(st) || humanTurn()) return;
      busy = true; refresh();
      setTimeout(() => {
        if (dead) return;
        const rack = st.racks[st.turn], p = aiChoose(findPlays(st.board, rack, dict), cfg.level), who = `Computer ${st.turn - cfg.humans + 1}`;
        if (p) apply(applyPlay(st, p.placements, p.score, `${who}: ${p.words.map((w) => `${w.word.toUpperCase()} (${w.score})`).join(', ')} = ${p.score}`), `${who} played ${p.words[0].word.toUpperCase()} for ${p.score}.`);
        else if (st.bag.length >= 7) apply(exchange(st, rack.slice(0, Math.min(rack.length, 4))), `${who} swapped tiles.`);
        else apply(passTurn(st), `${who} passed.`);
      }, 600);
    }
    loadDict().then((d) => { if (dead) return; dict = d; st = initial(n); busy = false; refresh(); aiTurn(); }).catch(() => {
      msg.textContent = 'Could not load the word list. If you opened this file directly, serve the folder with a web server (e.g. `npx serve` or `python3 -m http.server`).';
    });
    return () => { dead = true; };
  }

  Games.register({
    id: 'scrabble', title: 'Scrabble', emoji: '🔤', color: '#f3e7c9', age: 10, players: [2, 4], playersLabel: '2–4 players',
    tagline: 'Build words, grab bonus squares, and grow your vocabulary.',
    about: 'Scrabble challenges children to build words using available letter tiles while maximising their scores. It encourages vocabulary development, spelling, creative thinking and strategic placement.',
    tags: ['Language', 'Strategy'], develops: ['Language skills', 'Vocabulary', 'Pattern recognition', 'Strategic thinking'],
    ask: 'How can you use the letters available to create the best possible word?',
    rules: ['You hold seven letter tiles. Tap a tile, then tap a square. Place tiles in one row or column to make a word.', 'The first word must cover the centre ★; later words must connect to tiles on the board, and any new words you form must be real words.', 'Coloured squares multiply a letter (TL/DL) or the whole word (TW/DW). Using all seven tiles earns a 50-point bonus.', 'Stuck? Swap tiles or pass. Unknown word? The game tells you — nothing is lost, just try again!'],
    engine: { makeDict, initial, evaluate, findPlays, aiChoose, applyPlay, exchange, passTurn, PTS },
    mount,
  });
})();
