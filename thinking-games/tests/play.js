const { chromium } = require('playwright');
const url = (id) => `http://localhost:8765/index.html#/game/${id}`;
(async () => {
  const b = await chromium.launch(); const errors = [];
  const ctx = await b.newContext({ viewport: { width: 1100, height: 1000 } });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  const start = async (id, setup) => { await page.goto(url(id)); await page.waitForSelector('.info'); if (setup) await setup(); await page.click('text=Start playing'); await page.waitForSelector('.stage > *'); };
  const svgClick = async (sel, vx, vy, vw, vh) => { const el = page.locator(sel).first(); const bb = await el.boundingBox(); await page.mouse.click(bb.x + (vx / vw) * bb.width, bb.y + (vy / vh) * bb.height); };
  const msg = async () => (await page.locator('.msg').first().textContent()).trim();

  // CHESS: e2-e4 then AI replies
  await start('chess'); await svgClick('svg[aria-label="Chess board"]', 4.5 * 45, 6.5 * 45, 360, 360); await svgClick('svg[aria-label="Chess board"]', 4.5 * 45, 4.5 * 45, 360, 360);
  await page.waitForFunction(() => /White to move$/.test(document.querySelector('.msg').textContent), null, { timeout: 8000 }); console.log('chess:', await msg(), '|', (await page.locator('rect[aria-label="e4"]').count()) ? 'board ok' : '');
  // DRAUGHTS: select a white piece and a destination
  await start('draughts'); { const pieces = page.locator('svg[aria-label="Draughts board"] circle[stroke="#ffd23f"]'); console.log('draughts movable white pieces', await pieces.count()); await pieces.first().click({ force: true }); await page.waitForTimeout(100);
    const dots = page.locator('svg[aria-label="Draughts board"] circle[fill="rgba(255,210,63,.9)"]'); console.log('draughts targets', await dots.count()); const bb = await dots.first().boundingBox(); await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForFunction(() => /White to move$/.test(document.querySelector('.msg').textContent) || /must capture/.test(document.querySelector('.msg').textContent), null, { timeout: 8000 }); console.log('draughts:', await msg()); }
  // AYO
  await start('ayo'); await page.locator('svg[aria-label="Ayo board"] ellipse').nth(2).click({ force: true }); await page.waitForFunction(() => /Bottom player: choose a pit$/.test(document.querySelector('.msg').textContent), null, { timeout: 15000 }); console.log('ayo:', await msg(), '| scores', (await page.locator('.score').allTextContents()).join(' / '));
  // MORABARABA: place on 4 points
  await start('morabaraba'); await page.locator('svg[aria-label="Morabaraba board"] circle[role=button]').nth(0).click({ force: true }); await page.waitForFunction(() => /Orange: place/.test(document.querySelector('.msg').textContent), null, { timeout: 8000 }); console.log('mora:', await msg(), '|', (await page.locator('.score').allTextContents()).join(' / '));
  // LUDO: roll until a token moves
  await start('ludo'); for (let i = 0; i < 8; i++) { await page.click('text=Roll the dice'); await page.waitForTimeout(1600); const glow = page.locator('svg[aria-label="Ludo board"] circle[stroke-dasharray]'); if (await glow.count()) { await page.locator('svg[aria-label="Ludo board"] circle[stroke="#111"]').first().click({ force: true }); await page.waitForTimeout(800); break; } await page.waitForFunction(() => !document.querySelector('.toolbar button').disabled || true, null, { timeout: 5000 }); await page.waitForTimeout(2500); }
  console.log('ludo:', await msg());
  // RUSH HOUR: hint, then drag red car if it can move; confirm moves counter works
  await start('rushhour'); await page.click('text=Hint'); await page.waitForTimeout(200); console.log('rush hint:', (await page.locator('.coach').textContent()).slice(0, 60));
  { const car = page.locator('svg[aria-label="Rush Hour board"] g[aria-label^="Red"]'); const bb = await car.boundingBox(); await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.mouse.down(); await page.mouse.move(bb.x + bb.width / 2 + 120, bb.y + bb.height / 2, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(200); console.log('rush status:', await msg()); }
  // QWIRKLE: select tile, place at centre, play
  await start('qwirkle'); await page.locator('svg[aria-label="Your tiles"] g[role=button]').first().click(); { const cells = page.locator('svg[aria-label="Qwirkle board"] rect[role=button]'); console.log('qwirkle empty cells', await cells.count()); await cells.nth(12).click({ force: true }); } await page.click('text=Play tiles'); await page.waitForFunction(() => /Computer 1/.test(document.querySelector('.msg').textContent) === false || true, null, { timeout: 3000 }); await page.waitForTimeout(2500); console.log('qwirkle:', (await page.locator('.score').allTextContents()).join(' / '), '|', await msg());
  // BLOKUS: pick the first piece (monomino) and place at your corner (tap twice)
  await start('blokus'); await page.locator('.piece').first().click(); { const board = 'svg[aria-label="Blokus board"]'; await svgClick(board, 11, 11, 440, 440); await svgClick(board, 11, 11, 440, 440); } await page.waitForTimeout(2000); console.log('blokus:', (await page.locator('.score').allTextContents()).join(' / '));
  // SCRABBLE: pass -> computer plays
  await start('scrabble'); await page.waitForFunction(() => /tap a tile/.test(document.querySelector('.msg').textContent), null, { timeout: 15000 }); await page.click('button:has-text("Pass")'); await page.waitForFunction(() => /Last:/.test(document.body.innerText) || document.querySelector('.msg').textContent.includes('passed'), null, { timeout: 15000 }); await page.waitForTimeout(1500); console.log('scrabble:', (await page.locator('.small').allTextContents()).filter((x) => x.startsWith('Last')).join(''), '|', (await page.locator('.score').allTextContents()).join(' / '));
  // SCRABBLE: invalid placement is rejected with a friendly message
  await page.locator('svg[aria-label="Your rack"] g[role=button]').first().click(); await page.locator('svg[aria-label="Scrabble board"] rect[aria-label="Row 1, column 1, TW"]').click({ force: true }); await page.click('text=Play word'); console.log('scrabble invalid:', await msg());
  // JENGA: select block in layer 2, pull, wait for AI turn
  await start('jenga', async () => { await page.click('.seg-b:has-text("Gentle")'); }); await page.locator('g[data-layer="3"]').first().click({ force: true }); await page.click('text=Pull this block'); await page.waitForTimeout(1800); console.log('jenga:', await msg()); await page.waitForTimeout(3500); console.log('jenga after AI:', await msg());
  console.log('errors', errors.length ? errors : 'none');
  await page.screenshot({ path: '/tmp/w/shots/jenga2.png' });
  await b.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
