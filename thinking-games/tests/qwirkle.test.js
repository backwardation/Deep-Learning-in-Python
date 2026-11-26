const load = require('./load'); const E = load('qwirkle').engine;
const T = (c, s) => ({ c, s });
// rule unit tests
let b = {};
let r = E.evaluate(b, [{ x: 0, y: 0, tile: T(0, 0) }, { x: 1, y: 0, tile: T(0, 1) }, { x: 2, y: 0, tile: T(0, 2) }]); console.log('first line 3', r); if (!r.ok || r.score !== 3) process.exit(1);
r = E.evaluate(b, [{ x: 0, y: 0, tile: T(0, 0) }, { x: 1, y: 0, tile: T(1, 1) }]); if (r.ok) { console.log('mixed should fail'); process.exit(1); }
r = E.evaluate(b, [{ x: 0, y: 0, tile: T(0, 0) }, { x: 1, y: 0, tile: T(0, 0) }]); if (r.ok) { console.log('dupe should fail'); process.exit(1); }
r = E.evaluate(b, [{ x: 0, y: 0, tile: T(0, 0) }, { x: 2, y: 0, tile: T(0, 1) }]); if (r.ok) { console.log('gap should fail'); process.exit(1); }
b = { '0,0': T(0, 0), '1,0': T(0, 1), '2,0': T(0, 2), '3,0': T(0, 3), '4,0': T(0, 4) };
r = E.evaluate(b, [{ x: 5, y: 0, tile: T(0, 5) }]); console.log('qwirkle', r); if (!r.ok || r.score !== 12) process.exit(1);
r = E.evaluate(b, [{ x: 0, y: 1, tile: T(1, 0) }]); console.log('cross', r); if (!r.ok || r.score !== 2) process.exit(1);
r = E.evaluate(b, [{ x: 9, y: 9, tile: T(0, 5) }]); if (r.ok) { console.log('floating should fail'); process.exit(1); }
// self-play
for (const n of [2, 3, 4]) { let tot = 0;
  for (let g = 0; g < 6; g++) {
    let s = E.initial(n), turns = 0;
    while (!s.over && s.passes < n * 2 && turns < 400) {
      const p = E.aiPlay(s, ['easy', 'normal', 'hard'][g % 3]);
      if (p) { const v = E.evaluate(s.board, p.placements); if (!v.ok || v.score !== p.score) { console.log('inconsistent', v); process.exit(1); } s = E.commit(s, p.placements, p.score); }
      else if (s.bag.length) s = E.swap(s, s.hands[s.turn].slice(0, Math.min(6, s.bag.length))); else s = E.passTurn(s);
      turns++;
      const tiles = s.bag.length + s.hands.reduce((a, x) => a + x.length, 0) + Object.keys(s.board).length; if (tiles !== 108) { console.log('tile count', tiles); process.exit(1); } }
    tot += turns; }
  console.log('qwirkle', n, 'ok avg turns', tot / 6); }
