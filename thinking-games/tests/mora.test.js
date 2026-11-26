const load = require('./load'); const E = load('morabaraba').engine;
console.log('mills', E.MILLS.length, 'adj edges', E.ADJ.reduce((a, x) => a + x.length, 0) / 2);
if (E.MILLS.length !== 20) process.exit(1);
let t = Date.now(), res = { '-1': 0, 0: 0, 1: 0 };
for (let g = 0; g < 20; g++) {
  let s = E.initial(), n = 0;
  while (!E.status(s).over && n < 300) {
    const a = n % 2 ? E.bestMove(s, ['easy', 'normal', 'hard'][g % 3]) : (E.actions(s)[Math.floor(Math.random() * E.actions(s).length)]);
    s = E.apply(s, a); n++;
    const cows = s.b.filter(Boolean).length + s.hand[0] + s.hand[1]; if (cows > 24) { console.log('too many cows'); process.exit(1); }
  }
  res[E.status(s).winner]++;
  if (!E.status(s).over) { console.log('game not finished', n); process.exit(1); }
}
console.log('mora ok', res, 'ms', Date.now() - t);
