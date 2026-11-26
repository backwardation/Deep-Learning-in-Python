const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const errors = [];
  const ctx = await b.newContext({ viewport: { width: 1100, height: 900 } }); const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto('http://localhost:8765/index.html'); await page.waitForSelector('.card');
  console.log('cards', await page.locator('.card').count());
  await page.screenshot({ path: '/tmp/w/shots/home.png' });
  const ids = ['chess', 'blokus', 'rushhour', 'qwirkle', 'ayo', 'ludo', 'draughts', 'scrabble', 'jenga', 'morabaraba'];
  for (const id of ids) {
    await page.goto(`http://localhost:8765/index.html#/game/${id}`); await page.waitForSelector('.info');
    if (id === 'chess') await page.screenshot({ path: '/tmp/w/shots/setup.png', fullPage: true });
    await page.click('text=Start playing'); await page.waitForSelector('.stage > *'); await page.waitForTimeout(id === 'scrabble' ? 2500 : 600);
    await page.screenshot({ path: `/tmp/w/shots/${id}.png` });
    console.log('opened', id);
  }
  console.log('errors', errors.length ? errors : 'none'); await b.close();
})();
