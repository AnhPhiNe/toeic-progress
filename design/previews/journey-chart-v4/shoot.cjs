const { chromium } = require('playwright'); const path = require('path'); const { pathToFileURL } = require('url');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1704, height: 1000 } });
  await p.goto(pathToFileURL(path.join(__dirname, 'index.html')).href); await p.waitForTimeout(1500);
  await p.locator('#d1').screenshot({ path: path.join(__dirname, 'desk1.png') });
  await p.locator('#d2').screenshot({ path: path.join(__dirname, 'desk2.png') });
  await p.locator('#p1').locator('xpath=../..').screenshot({ path: path.join(__dirname, 'phones.png') });
  await b.close(); })();
