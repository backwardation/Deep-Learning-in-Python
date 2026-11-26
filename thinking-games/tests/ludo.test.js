const load = require('./load'); const E = load('ludo').engine;
if (!E.initial) process.exit(1);
for (const n of [2, 3, 4]) { let tot = 0;
  for (let g = 0; g < 200; g++) {
    let s = E.initial(n), turns = 0;
    while (E.winner(s) < 0 && turns < 20000) {
      const roll = 1 + Math.floor(Math.random() * 6);
      if (s.sixes >= 2 && roll === 6) { s = { ...E.pass(s, 0), sixes: 0 }; turns++; continue; }
      const t = E.choose(s, roll, ['easy', 'normal', 'hard'][g % 3]);
      s = t == null ? E.pass(s, roll) : E.move(s, t, roll).state; turns++;
      // invariants
      s.pos.forEach((ps) => ps.forEach((p) => { if (p < -1 || p > 56) { console.log('bad pos', p); process.exit(1); } }));
    }
    if (E.winner(s) < 0) { console.log('no winner', n); process.exit(1); } tot += turns; }
  console.log('ludo', n, 'players ok, avg turns', tot / 200); }
