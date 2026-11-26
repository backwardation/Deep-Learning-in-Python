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
    /** Which seats are computer-controlled given a setup config. Human seats come first. */
    isAI: (cfg, seat) => seat >= cfg.humans,
  };
  root.Games = Games;
  if (typeof module !== 'undefined') module.exports = Games;
})(typeof window !== 'undefined' ? window : globalThis);
