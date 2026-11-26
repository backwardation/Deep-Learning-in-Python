const load = require('./load'); const E = load('draughts').engine;
const perft = (s, d) => d === 0 ? 1 : E.movesFor(s).reduce((n, m) => n + perft(E.apply(s, m), d - 1), 0);
const exp = [1, 7, 49, 302, 1469, 7361, 36768, 179740];
for (let d = 1; d <= 7; d++) { const n = perft(E.initial(), d); console.log('perft', d, n, n === exp[d] ? 'OK' : 'FAIL ' + exp[d]); if (n !== exp[d]) process.exit(1); }
let s = E.initial(), n = 0, t = Date.now();
while (!E.status(s).over && n < 200) { s = E.apply(s, E.bestMove(s, n % 2 ? 'hard' : 'normal')); n++; }
console.log('selfplay plies', n, E.status(s).over, 'ms', Date.now() - t);
