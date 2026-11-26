/* Core registry + small helpers shared by every game. No dependencies. */
(function (root) {
  const list = [];
  const Games = {
    list,
    register(g) { list.push(g); return g; },
    byId(id) { return list.find((g) => g.id === id); },

    /** Tiny DOM builder: h('div', {class:'x', onclick:fn}, child, 'text') */
    h(tag, attrs, ...kids) {
      const el = document.createElement(tag);
      for (const [k, v] of Object.entries(attrs || {})) {
        if (v == null || v === false) continue;
        if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (k === 'class') el.className = v;
        else if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) { if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv; } }
        else if (k === 'html') el.innerHTML = v;
        else el.setAttribute(k, v === true ? '' : v);
      }
      for (const kid of kids.flat()) {
        if (kid == null || kid === false) continue;
        el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
      }
      return el;
    },
    svg(tag, attrs, ...kids) {
      const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
      for (const [k, v] of Object.entries(attrs || {})) {
        if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (v != null) el.setAttribute(k, v);
      }
      for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
      return el;
    },
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    rand: (n) => Math.floor(Math.random() * n),
    pick: (a) => a[Math.floor(Math.random() * a.length)],
    shuffle(a) {
      a = a.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    },
    // ---------- sound (synthesised with Web Audio; no files) ----------
    muted: (() => { try { return localStorage.getItem('thinkahead.muted') === '1'; } catch { return false; } })(),
    setMuted(m) { Games.muted = m; try { localStorage.setItem('thinkahead.muted', m ? '1' : '0'); } catch {} },
    sound(name) {
      if (Games.muted || typeof window === 'undefined' || !window.AudioContext && !window.webkitAudioContext) return;
      try {
        const ac = Games._ac || (Games._ac = new (window.AudioContext || window.webkitAudioContext)());
        if (ac.state === 'suspended') ac.resume();
        const SEQ = { move: [[520, .05, 'triangle']], tick: [[880, .03, 'sine', .08]], capture: [[330, .07, 'square', .08], [220, .09, 'square', .08]],
          select: [[700, .03, 'sine', .1]], error: [[180, .14, 'sawtooth', .07]], dice: [[300, .02, 'square', .05], [420, .02, 'square', .05], [360, .02, 'square', .05]],
          win: [[523, .12, 'triangle'], [659, .12, 'triangle'], [784, .12, 'triangle'], [1047, .3, 'triangle']], lose: [[392, .18, 'sine'], [330, .18, 'sine'], [262, .35, 'sine']],
          crash: [[120, .25, 'sawtooth', .12], [80, .35, 'sawtooth', .12]], good: [[660, .08, 'triangle'], [880, .14, 'triangle']] }[name] || [[440, .05, 'sine']];
        let t = ac.currentTime;
        for (const [f, d, type, vol = .15] of SEQ) {
          const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f;
          g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
          o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d + .02); t += d * 0.9;
        }
      } catch {}
    },
    /** Celebration burst (skipped for people who prefer reduced motion). */
    confetti() {
      if (typeof document === 'undefined' || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
      const box = document.createElement('div'); box.className = 'confetti'; document.body.append(box);
      const cols = ['#e8743b', '#2f6fd6', '#2e9e6a', '#f2c200', '#d1493f', '#8e24aa'];
      for (let i = 0; i < 90; i++) {
        const p = document.createElement('i'); p.style.left = Math.random() * 100 + 'vw'; p.style.background = cols[i % cols.length];
        p.style.animationDelay = Math.random() * .5 + 's'; p.style.animationDuration = 1.6 + Math.random() * 1.4 + 's';
        p.style.setProperty('--x', (Math.random() - .5) * 200 + 'px'); p.style.setProperty('--r', Math.random() * 720 + 'deg'); box.append(p);
      }
      setTimeout(() => box.remove(), 3600);
    },
    /** Which seats are computer-controlled given a setup config. Human seats come first. */
    isAI: (cfg, seat) => seat >= cfg.humans,
  };
  root.Games = Games;
  if (typeof module !== 'undefined') module.exports = Games;
})(typeof window !== 'undefined' ? window : globalThis);
