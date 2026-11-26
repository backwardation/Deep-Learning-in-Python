const load = require('./load'); const E = load('jenga').engine;
let s = E.initial(); console.log('initial margin', E.margin(s.layers).toFixed(3)); if (E.margin(s.layers) <= 0) process.exit(1);
// removing two side blocks from the same side of one layer must topple; middle block is safe
let L = E.initial().layers; const without = (ls, i, slots) => ls.map((ly, k) => k === i ? { blocks: ly.blocks.filter((b) => !slots.includes(b.slot)) } : ly);
console.log('remove middle', E.margin(without(L, 5, [1])).toFixed(3), '| two on one side', E.margin(without(L, 5, [0, 1])).toFixed(3), '| only a side left', E.margin(without(L, 5, [1, 2])).toFixed(3), '| only middle left', E.margin(without(L, 5, [0, 2])).toFixed(3));
if (E.margin(without(L, 5, [1])) <= 0 || E.margin(without(L, 5, [0, 1])) > 0 || E.margin(without(L, 5, [0, 2])) <= 0) process.exit(1);
for (const lv of ['easy', 'normal', 'hard']) { const lens = [];
  for (let g = 0; g < 40; g++) { let ly = E.initial().layers, n = 0;
    while (n < 300) { const p = E.aiPick(ly, lv); if (!p) break; if (Math.random() < E.riskOf(ly, p.L, p.slot)) break; ly = E.pull(ly, p.L, p.slot); n++; if (E.margin(ly) <= 0) break; }
    lens.push(n); }
  console.log('jenga', lv, 'avg safe pulls before collapse', (lens.reduce((a, b) => a + b, 0) / lens.length).toFixed(1)); }
