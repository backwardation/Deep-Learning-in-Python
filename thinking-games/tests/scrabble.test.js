const fs = require('fs'); const load = require('./load'); const E = load('scrabble').engine;
const dict = E.makeDict(fs.readFileSync(__dirname + '/../data/words.txt', 'utf8').split('\n').filter(Boolean));
console.log('dict', dict.size, dict.has('quiz'), dict.has('qzx'), dict.prefix('quiz'), dict.prefix('qzx'));
const mk = (word, r, c, dr, dc) => [...word].map((ch, i) => ({ r: r + dr * i, c: c + dc * i, l: ch, ch }));
let b = new Array(225).fill(null);
let r = E.evaluate(b, mk('HELLO', 7, 3, 0, 1), dict); console.log('HELLO centre', r.score, r.ok); // H4+E1+L1+L1... DW at (7,7)=L? cols3..7: H3 E4 L5 L6 O7 -> O on DW(7,7)? 7,7 is DW. TL? (7,3) DL -> H*2=8 ; sum 8+1+1+1+1=12 *2 = 24
if (!r.ok || r.score !== 24) process.exit(1);
r = E.evaluate(b, mk('HELLO', 0, 0, 0, 1), dict); if (r.ok) { console.log('must cover centre'); process.exit(1); }
r = E.evaluate(b, mk('XQZJV', 7, 3, 0, 1), dict); if (r.ok) { console.log('bad word accepted'); process.exit(1); }
// self-play
const t0 = Date.now(); let tot = 0, nmoves = 0;
for (const n of [2, 3]) {
  let s = E.initial(n), guard = 0;
  while (!s.over && s.passes < n * 2 && guard++ < 120) {
    const lvl = ['easy', 'normal', 'hard'][guard % 3], t1 = Date.now();
    const p = E.aiChoose(E.findPlays(s.board, s.racks[s.turn], dict), lvl); tot = Math.max(tot, Date.now() - t1);
    if (p) { const ev = E.evaluate(s.board, p.placements, dict); if (!ev.ok || ev.score !== p.score) { console.log('inconsistent', ev); process.exit(1); } s = E.applyPlay(s, p.placements, p.score, p.words[0].word); nmoves++; }
    else if (s.bag.length >= 7) s = E.exchange(s, s.racks[s.turn].slice(0, 4)); else s = E.passTurn(s);
    const tiles = s.bag.length + s.racks.reduce((a, x) => a + x.length, 0) + s.board.filter(Boolean).length; if (tiles !== 100) { console.log('tile count', tiles); process.exit(1); }
  }
  console.log('scrabble', n, 'players over', s.over || s.passes >= n * 2, 'scores', s.scores, 'turns', guard);
}
console.log('moves', nmoves, 'worst ai ms', tot, 'total ms', Date.now() - t0);
