const load = require('./load'); const E = load('blokus').engine;
console.log('pieces', E.PIECES.length, 'total squares', E.PIECES.reduce((a, p) => a + p.size, 0), 'orientations', E.PIECES.reduce((a, p) => a + p.orients.length, 0));
if (E.PIECES.length !== 21 || E.PIECES.reduce((a, p) => a + p.size, 0) !== 89 || E.PIECES.reduce((a, p) => a + p.orients.length, 0) !== 91) process.exit(1);
for (const n of [2, 3, 4]) {
  const t0 = Date.now(); let s = E.initial(n), moves = 0, guard = 0;
  while (!E.gameOver(s) && guard++ < 400) {
    const m = E.aiMove(s, ['easy', 'normal', 'hard'][guard % 3]);
    if (!m) { s.passed = s.passed.slice(); s.passed[s.turn] = true; let t = s.turn; for (let k = 1; k <= n; k++) { t = (s.turn + k) % n; if (!s.passed[t]) break; } s = { ...s, turn: t }; continue; }
    if (!E.legalAt(s, s.turn, m.cells)) { console.log('illegal AI move'); process.exit(1); }
    s = E.place(s, s.turn, m); moves++;
  }
  console.log('blokus', n, 'players over', E.gameOver(s), 'moves', moves, 'left', s.left.map((a, i) => a.length), 'ms', Date.now() - t0);
  if (!E.gameOver(s)) process.exit(1);
}
