const { chromium } = require('playwright'); const path = require('path'); const { pathToFileURL } = require('url');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1380, height: 1000 } });
  await p.goto(pathToFileURL(path.join(__dirname, 'phone.html')).href); await p.waitForTimeout(1500);
  await p.locator('.row').screenshot({ path: path.join(__dirname, 'phone.png') });
  await b.close(); })();
