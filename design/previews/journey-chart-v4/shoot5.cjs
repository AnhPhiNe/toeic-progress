const { chromium } = require('playwright'); const path = require('path'); const { pathToFileURL } = require('url');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1320, height: 800 }, deviceScaleFactor: 1.5 });
  await p.goto(pathToFileURL(path.join(__dirname, 'phone-v5.html')).href); await p.waitForTimeout(1200);
  await p.screenshot({ path: path.join(__dirname, 'phone-v5.png'), fullPage: true }); await b.close(); })();
