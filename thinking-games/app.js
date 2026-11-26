/* App shell: home screen, setup screen, game screen, local stats. */
(function () {
  const { h, list } = Games;
  const app = document.getElementById('app');
  let cleanup = null;

  // ---------- stats (stored only on this device) ----------
  const STATS_KEY = 'thinkahead.stats.v1';
  const loadStats = () => { try { return JSON.parse(localStorage.getItem(STATS_KEY)) || {}; } catch { return {}; } };
  function record(id, won) {
    const s = loadStats();
    const e = (s[id] = s[id] || { played: 0, won: 0 });
    e.played++; if (won) e.won++;
    try { localStorage.setItem(STATS_KEY, JSON.stringify(s)); } catch {}
  }

  // ---------- routing ----------
  function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }
  window.addEventListener('hashchange', render);

  function render() {
    if (cleanup) { try { cleanup(); } catch {} cleanup = null; }
    app.replaceChildren();
    window.scrollTo(0, 0);
    const [, route, id] = location.hash.split('/');
    const g = id && Games.byId(id);
    if (route === 'play' && g) return playScreen(g);
    if (route === 'game' && g) return setupScreen(g);
    homeScreen();
  }

  // ---------- home ----------
  let filter = 'All';
  function homeScreen() {
    document.title = 'Think Ahead — Board Games That Grow Young Minds';
    const skills = ['All', ...new Set(list.flatMap((g) => g.tags))];
    const stats = loadStats();
    const grid = h('div', { class: 'grid' });
    const draw = () => {
      grid.replaceChildren(...list.filter((g) => filter === 'All' || g.tags.includes(filter)).map((g) => {
        const st = stats[g.id];
        return h('button', { class: 'card', style: { '--c': g.color }, onclick: () => go(`#/game/${g.id}`), 'aria-label': `${g.title}, ages ${g.age} plus` },
          h('div', { class: 'card-art' }, g.emoji),
          h('div', { class: 'card-body' },
            h('h2', {}, g.title, g.region ? h('small', {}, ` · ${g.region}`) : null),
            h('div', { class: 'meta' }, h('span', {}, `Ages ${g.age}+`), h('span', {}, g.playersLabel)),
            h('p', {}, g.tagline),
            h('div', { class: 'chips' }, g.tags.map((t) => h('span', { class: 'chip' }, t))),
            st ? h('div', { class: 'played' }, `Played ${st.played}× · won ${st.won}`) : null));
      }));
    };
    const chips = h('div', { class: 'filters', role: 'group', 'aria-label': 'Filter by skill' });
    const drawChips = () => chips.replaceChildren(...skills.map((s) => h('button', { class: 'filter' + (s === filter ? ' on' : ''), onclick: () => { filter = s; drawChips(); draw(); } }, s)));
    drawChips(); draw();
    app.append(
      h('header', { class: 'hero' },
        h('div', { class: 'hero-in' },
          h('div', { class: 'logo' }, '♞ ◼ 🚗 ◆ 🌱 🎲'),
          h('h1', {}, 'Think Ahead'),
          h('p', {}, 'Ten classic and traditional board games that quietly build planning, logic and focus — each with a question to start a conversation.'))),
      h('main', { class: 'wrap' }, chips, grid,
        h('footer', { class: 'foot' },
          h('p', {}, 'Made for families, classrooms and clubs. Everything runs in your browser — no accounts, no tracking, and your scores stay on this device.'),
          h('p', {}, 'Tip: the best learning happens after the game. Use the “Ask your child” question on each game page.'))));
  }

  // ---------- setup ----------
  function setupScreen(g) {
    document.title = `${g.title} — Think Ahead`;
    const [minP, maxP] = g.players;
    const cfg = { players: minP, humans: Math.min(g.solo ? 1 : 1, minP), level: 'normal' };
    const box = h('div', { class: 'setup-opts' });
    const drawOpts = () => {
      box.replaceChildren();
      const seg = (label, opts, get, set) => h('div', { class: 'opt' }, h('div', { class: 'opt-l' }, label),
        h('div', { class: 'seg' }, opts.map(([v, t]) => h('button', { class: 'seg-b' + (get() === v ? ' on' : ''), onclick: () => { set(v); drawOpts(); } }, t))));
      if (!g.solo) {
        if (maxP > minP) box.append(seg('Players', range(minP, maxP).map((n) => [n, String(n)]), () => cfg.players, (v) => { cfg.players = v; cfg.humans = Math.min(cfg.humans, v); }));
        box.append(seg('Humans', range(g.noAI ? cfg.players : 1, cfg.players).map((n) => [n, String(n)]), () => cfg.humans, (v) => { cfg.humans = v; }));
        if (cfg.humans < cfg.players) box.append(seg('Computer level', [['easy', 'Gentle'], ['normal', 'Medium'], ['hard', 'Tough']], () => cfg.level, (v) => { cfg.level = v; }));
        else box.append(h('p', { class: 'hint' }, 'Pass-and-play: take turns on this device.'));
      }
      if (g.setupExtra) box.append(...g.setupExtra(cfg, drawOpts));
    };
    if (g.noAI) cfg.humans = minP;
    drawOpts();
    app.append(
      topbar(g.title, () => go('#/')),
      h('main', { class: 'wrap narrow' },
        h('div', { class: 'info', style: { '--c': g.color } },
          h('div', { class: 'info-art' }, g.emoji),
          h('div', {},
            h('div', { class: 'meta' }, h('span', {}, `Ages ${g.age}+`), h('span', {}, g.playersLabel)),
            h('p', { class: 'lead' }, g.about))),
        h('section', { class: 'panel' }, h('h3', {}, 'What it develops'), h('div', { class: 'chips' }, g.develops.map((t) => h('span', { class: 'chip big' }, t)))),
        h('section', { class: 'panel ask' }, h('h3', {}, 'Ask your child'), h('p', { class: 'q' }, `“${g.ask}”`)),
        h('section', { class: 'panel' }, h('h3', {}, 'How to play'), h('ul', { class: 'rules' }, g.rules.map((r) => h('li', {}, r)))),
        h('section', { class: 'panel' }, h('h3', {}, 'Set up your game'), box,
          h('button', { class: 'btn primary big', onclick: () => { sessionStorage.setItem('tg.cfg', JSON.stringify(cfg)); go(`#/play/${g.id}`); } }, 'Start playing'))));
  }
  const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

  function topbar(title, onBack, extra) {
    return h('div', { class: 'topbar' },
      h('button', { class: 'btn ghost', onclick: onBack, 'aria-label': 'Back' }, '← Back'),
      h('div', { class: 'tb-title' }, title), h('div', { class: 'tb-extra' }, extra));
  }

  function muteBtn() {
    const b = h('button', { class: 'btn ghost', 'aria-label': 'Sound on or off', title: 'Sound on/off' });
    const draw = () => { b.textContent = Games.muted ? '🔇' : '🔊'; b.setAttribute('aria-pressed', String(!Games.muted)); };
    b.addEventListener('click', () => { Games.setMuted(!Games.muted); draw(); Games.sound('select'); }); draw(); return b;
  }

  // Questions to talk through after a game ends.
  const REFLECT = {
    chess: ['Which move are you proudest of? What made it good?', 'Was there a moment you saw your opponent’s plan coming? What gave it away?', 'If you played this game again, what would you do differently in the opening?'],
    blokus: ['When did you start running out of space? Could you have seen it coming?', 'Which big piece was hardest to fit, and why?', 'Did you block someone on purpose? How did it change the game?'],
    rushhour: ['Which car did you have to move first? How did you work that out?', 'Did you get stuck in a dead end? What did you learn from it?', 'Could you solve it again in fewer moves?'],
    qwirkle: ['What was your best-scoring move? Why did it score so well?', 'Did you ever keep a tile back to use later? Was that a good plan?', 'Which pattern was easier to spot — colours or shapes?'],
    ayo: ['Which move captured the most seeds? How did you count it out?', 'Did your opponent ever capture seeds you left unprotected?', 'When is it smart to keep lots of seeds in one pit?'],
    ludo: ['Which choice of piece was the hardest? What did you decide and why?', 'When did luck help you, and when did good decisions help you?', 'How did you feel when a token was sent home — and what did you do next?'],
    draughts: ['Did you ever give away a piece by accident? What would have protected it?', 'How did you make your first king?', 'Was there a move that forced your opponent into a trap?'],
    scrabble: ['Which word are you proudest of? Did you learn a new word today?', 'When did a bonus square make a big difference?', 'Were there letters that were hard to use? How could you plan for them?'],
    jenga: ['Which blocks felt safest to pull? What did you look for?', 'When did the tower start to wobble? What changed?', 'If you played again, how would you choose differently?'],
    morabaraba: ['When did you make your first mill? How did you set it up?', 'Did you block a mill just in time? What did you notice?', 'Is it better to place cows on the outer or inner square? Why?'],
  };

  // ---------- play ----------
  function playScreen(g) {
    document.title = `${g.title} — Think Ahead`;
    let cfg;
    try { cfg = JSON.parse(sessionStorage.getItem('tg.cfg')); } catch {}
    if (!cfg) cfg = { players: g.players[0], humans: 1, level: 'normal' };
    const stage = h('div', { class: 'stage' });
    const tipBox = h('details', { class: 'side-tip' }, h('summary', {}, 'Parent / teacher corner'),
      h('p', { class: 'q' }, `Ask: “${g.ask}”`), h('p', { class: 'small' }, g.develops.join(' · ')));
    const rulesBox = h('details', { class: 'side-tip' }, h('summary', {}, 'Rules reminder'), h('ul', { class: 'rules' }, g.rules.map((r) => h('li', {}, r))));
    let stop;
    const start = () => {
      if (stop) try { stop(); } catch {}
      stage.replaceChildren();
      let done = false;
      const ctx = {
        restart: start,
        newRound: () => { done = false; stage.querySelectorAll('.reflect').forEach((x) => x.remove()); },
        finish: (won) => {
          if (done) return; done = true; // a game may re-render its end state; count it once
          record(g.id, won);
          Games.sound(won ? 'win' : 'lose'); if (won) Games.confetti();
          const qs = REFLECT[g.id] || [];
          if (qs.length) stage.append(h('div', { class: 'reflect' }, h('h3', {}, '💬 Talk about it'), h('ol', {}, qs.map((q) => h('li', {}, q)))));
        },
      };
      stop = g.mount(stage, cfg, ctx);
    };
    cleanup = () => stop && stop();
    app.append(
      topbar(g.title, () => go(`#/game/${g.id}`), h('span', {}, muteBtn(), h('button', { class: 'btn ghost', onclick: start }, '↻ New game'))),
      h('main', { class: 'wrap play' }, stage, h('aside', { class: 'side' }, tipBox, rulesBox)));
    start();
  }

  render();
})();
