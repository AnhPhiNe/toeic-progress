// Renders the PWA icons from frontend/public/icon.svg with Playwright's Chromium (already installed for e2e).
//   node scripts/render-icons.mjs [previewDir]
// Writes to frontend/public:
//   icon-192.png, icon-512.png       purpose "any": the rounded icon of icon.svg, transparent corners
//   maskable-192.png, maskable-512.png purpose "maskable": solid cream square, Sóc inside the 80% safe circle
//   apple-touch-icon.png             180×180, solid (iOS rounds the corners itself, no transparency allowed)
// With previewDir, also saves maskable-check.png: the maskable icon with the safe circle drawn on top.
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const PUBLIC = new URL('../frontend/public/', import.meta.url);
const BG = '#fff3e0';
const source = await readFile(new URL('icon.svg', PUBLIC), 'utf8');
// The nested <svg> holding Sóc (viewBox "30 10 170 170", a head-and-shoulders crop).
const inner = source.slice(source.indexOf('<svg', 10), source.lastIndexOf('</svg>'));
// overflow="visible": the body and tail run on to the icon's edge instead of stopping at a hard line inside it.
const soc = (x, y, size) => inner.replace(/^<svg[^>]*>/, `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="30 10 170 170" overflow="visible">`);

// Sóc's farthest point from the crop's centre (115, 95) is about 96 units (the body's lower corners), so at 2× it
// stays within 192 px of the middle: inside the 204.8 px safe radius of a 512 px maskable icon.
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="${BG}"/>${soc(86, 86, 340)}</svg>`;
const rounded = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><clipPath id="r"><rect width="512" height="512" rx="112"/></clipPath></defs><g clip-path="url(#r)"><rect width="512" height="512" fill="${BG}"/>${soc(40, 48, 432)}</g></svg>`;
const apple = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="${BG}"/>${soc(40, 48, 432)}</svg>`;
const check = maskable.slice(0, maskable.lastIndexOf('</svg>')) + `<circle cx="256" cy="256" r="204.8" fill="none" stroke="#d23a62" stroke-width="4" stroke-dasharray="14 10"/></svg>`;

const browser = await chromium.launch();
const page = await browser.newPage();
async function render(svg, size, transparent) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<!doctype html><html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  return page.screenshot({ omitBackground: transparent, clip: { x: 0, y: 0, width: size, height: size } });
}
const out = {
  'icon-192.png': await render(rounded, 192, true),
  'icon-512.png': await render(rounded, 512, true),
  'maskable-192.png': await render(maskable, 192, false),
  'maskable-512.png': await render(maskable, 512, false),
  'apple-touch-icon.png': await render(apple, 180, false)
};
for (const [name, png] of Object.entries(out)) await writeFile(new URL(name, PUBLIC), png);
const previewDir = process.argv[2];
if (previewDir) {
  await writeFile(`${previewDir}/maskable-check.png`, await render(check, 512, false));
  for (const name of ['icon-512.png', 'maskable-512.png', 'apple-touch-icon.png']) await writeFile(`${previewDir}/${name}`, out[name]);
}
await browser.close();
console.log('icons:', Object.keys(out).join(', '));
