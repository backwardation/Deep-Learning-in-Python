const load = require('./load'); const E = load('ayo').engine;
let tot = 0;
for (let g = 0; g < 30; g++) {
  let s = E.initial(), n = 0;
  while (!E.status(s).over && n < 400) { const lv = ['easy', 'normal', 'hard'][g % 3]; const m = n % 2 ? E.bestMove(s, lv) : E.legalMoves(s)[Math.floor(Math.random() * E.legalMoves(s).length)]; s = E.sow(s, m).state; n++;
    const sum = s.pits.reduce((a, b) => a + b, 0) + s.store[0] + s.store[1]; if (sum !== 48) { console.log('SEED LEAK', sum); process.exit(1); } }
  const st = E.status(s); if (!st.over) { console.log('not over'); process.exit(1); }
  const f = st.state; if (f.store[0] + f.store[1] + f.pits.reduce((a, b) => a + b, 0) !== 48) { console.log('final sum', f.store); process.exit(1); }
  tot += n;
}
console.log('ayo ok, avg plies', tot / 30);
