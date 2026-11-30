const { chromium } = require('playwright'); const path = require('path'); const { pathToFileURL } = require('url');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1760, height: 1000 } });
  await p.goto(pathToFileURL(path.join(__dirname, 'index.html')).href); await p.waitForTimeout(1500);
  const rows = p.locator('.row');
  await rows.nth(0).screenshot({ path: path.join(__dirname, 'row1.png') });
  await rows.nth(1).screenshot({ path: path.join(__dirname, 'row2.png') });
  await b.close(); })();
