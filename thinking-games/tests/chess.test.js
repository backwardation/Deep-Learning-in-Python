const load = require('./load'); const g = load('chess'); const E = g.engine;
const perft = (s, d) => d === 0 ? 1 : E.legal(s).reduce((n, m) => n + perft(E.apply(s, m), d - 1), 0);
const s0 = E.initial();
const exp = [1, 20, 400, 8902, 197281];
for (let d = 1; d <= 4; d++) { const n = perft(s0, d); console.log('perft', d, n, n === exp[d] ? 'OK' : 'FAIL ' + exp[d]); if (n !== exp[d]) process.exit(1); }
// Kiwipete (castling/ep/promo heavy) depth 2 = 2039, depth 3 = 97862  (our promo = queen only, so use depth 2 w/o promo)
function fen(f) { const [pos, t, c, ep] = f.split(' '); const b = []; for (const ch of pos) { if (ch === '/') continue; if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) b.push(''); else b.push((ch === ch.toUpperCase() ? 'w' : 'b') + ch.toUpperCase()); } return { b, turn: t, castle: { wK: +c.includes('K'), wQ: +c.includes('Q'), bK: +c.includes('k'), bQ: +c.includes('q') }, ep: -1, half: 0 }; }
const k = fen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1');
console.log('kiwipete d1', perft(k, 1), 'expect 48'); console.log('kiwipete d2', perft(k, 2), 'expect 2039');
if (perft(k, 1) !== 48 || perft(k, 2) !== 2039) process.exit(1);
// AI self-play terminates w/o throwing
let s = s0, n = 0; const t = Date.now();
while (!E.status(s).over && n < 120) { const m = E.bestMove(s, n % 2 ? 'hard' : 'normal'); s = E.apply(s, m); n++; }
console.log('selfplay plies', n, 'ms', Date.now() - t);
