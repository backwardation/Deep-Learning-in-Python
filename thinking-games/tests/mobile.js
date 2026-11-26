const { chromium, devices } = require('playwright');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 13'] }); const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  for (const id of ['home', 'chess', 'blokus', 'qwirkle', 'scrabble', 'ludo', 'rushhour', 'jenga']) {
    await page.goto(id === 'home' ? 'http://localhost:8765/index.html' : `http://localhost:8765/index.html#/game/${id}`); await page.waitForTimeout(200);
    if (id !== 'home') { await page.click('text=Start playing'); await page.waitForTimeout(id === 'scrabble' ? 2500 : 600); }
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    console.log(id, 'horizontal overflow px:', over);
    await page.screenshot({ path: `/tmp/w/shots/m-${id}.png`, fullPage: id !== 'home' });
  }
  console.log('errors', errs.length ? errs : 'none'); await b.close();
})();
