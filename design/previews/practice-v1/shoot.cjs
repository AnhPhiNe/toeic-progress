const { chromium } = require('playwright'); const path = require('path'); const { pathToFileURL } = require('url');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1360, height: 1000 } });
  await p.goto(pathToFileURL(path.join(__dirname, 'index.html')).href); await p.waitForTimeout(1500);
  await p.locator('#A').screenshot({ path: path.join(__dirname, 'A.png') });
  await p.locator('#B').screenshot({ path: path.join(__dirname, 'B.png') });
  await b.close(); })();
