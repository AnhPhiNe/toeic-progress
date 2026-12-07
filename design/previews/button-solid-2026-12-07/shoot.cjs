// Static mockup: solid buttons with white text, darker shades that reach 4.5:1. No dev server; file:// + Playwright chromium.
const { chromium } = require('C:/Users/A Fee/Desktop/Workspace/toeic-progress/node_modules/@playwright/test');
const fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');

const lin = v => (v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
const lum = h => { const c = [1, 3, 5].map(i => lin(parseInt(h.slice(i, i + 2), 16) / 255)); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const toHsl = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; let s = d ? d / (1 - Math.abs(2 * l - 1)) : 0, H = 0; if (d) { H = mx == r ? ((g - b) / d) % 6 : mx == g ? (b - r) / d + 2 : (r - g) / d + 4; H *= 60; if (H < 0) H += 360; } return [H, s, l]; };
const toHex = (H, s, l) => { const k = n => (n + H / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); return '#' + [f(0), f(8), f(4)].map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join(''); };
// Lightest shade of the same hue and saturation (sat optionally capped) whose white text passes `target`.
function solid(base, target = 4.6, satCap = 1) { let [H, s, l] = toHsl(base); s = Math.min(s, satCap); while (ratio(toHex(H, s, l), '#ffffff') < target && l > 0) l -= .002; return toHex(H, s, l); }
const lip = (h, dl = .11) => { const [H, s, l] = toHsl(h); return toHex(H, s, Math.max(0, l - dl)); };

const W = '#ffffff', DARK = '#2f3a33';
const P = {
  pk: '#d23a62', gr: solid('#46b35a'), vi: solid('#a78bfa', 4.6, .85), bl: solid('#1c8fe3'), fi: solid('#e2701a'),
};
const proposed = {};
for (const [k, v] of Object.entries(P)) proposed[k] = [v, lip(v), W];
proposed.vi[1] = '#5a3cb8';
proposed.pk = ['#d23a62', '#a02848', W];
proposed.go = ['#ffc83d', '#d99a00', DARK];

const cols = [
  { t: 'Cũ (trước 06/12)', s: 'nền tươi, chữ trắng, nhưng chữ trắng không đạt 4.5:1',
    pk: ['#ff7a9c', '#d6416a', W], gr: ['#46b35a', '#2f8a42', W], vi: ['#a78bfa', '#7c5ce0', W], bl: ['#1c8fe3', '#136fb3', W], fi: ['#e2701a', '#a8500e', W], go: ['#ffc83d', '#d99a00', DARK] },
  { t: 'Hiện tại (nền nhạt)', s: 'nút chính hồng đậm; nút phụ nền nhạt + chữ đậm cùng tông',
    pk: ['#d23a62', '#a02848', W], gr: ['#e7f6ea', '#a6d9b0', '#1f6b32'], vi: ['#f1ecff', '#c9b9f5', '#5a3cb8'], bl: ['#e6f3fd', '#a9d3f3', '#0f5a94'], fi: ['#fff1e3', '#f3c79c', '#9a4a0b'], go: ['#ffc83d', '#d99a00', DARK] },
  { t: 'Đề xuất (màu đặc, đậm hơn)', s: 'mọi nút màu đặc + chữ trắng, đậm vừa đủ để đạt 4.5:1; vàng giữ chữ tối', ...proposed },
];
const NAMES = { pk: 'Hồng · Về Hôm nay, Sổ tay', gr: 'Xanh lá · Ghi điểm, Lưu', vi: 'Tím · Part, Thử lại', bl: 'Xanh dương · Xem ảnh tuần', fi: 'Cam · Chuỗi', go: 'Vàng · chữ tối' };
const col = c => {
  const vars = Object.keys(NAMES).map(k => `--${k}:${c[k][0]};--${k}-d:${c[k][1]};--${k}-i:${c[k][2]}`).join(';');
  const rows = Object.keys(NAMES).map(k => { const r = ratio(c[k][0], c[k][2]); const ok = r >= 4.5;
    return `<div class=rr><span class=sw style="background:${c[k][0]};color:${c[k][2]};--lip:${c[k][1]}">${c[k][0]}</span><span class=n>${NAMES[k]} (chữ ${c[k][2] === W ? 'trắng' : 'tối'})</span><span class=v>${r.toFixed(2)}</span><span class="tag ${ok ? 'ok' : 'no'}">${ok ? 'ĐẠT' : 'TRƯỢT'}</span></div>`; }).join('');
  return { vars, rows };
};

const tpl = fs.readFileSync(path.join(__dirname, 'tpl.html'), 'utf8');
const m = tpl.match(/<!--COL-->([\s\S]*?)<!--\/COL-->/);
const html = tpl.replace(m[0], cols.map(c => { const x = col(c);
  return m[1].replace('{{VARS}}', x.vars).replace('{{TITLE}}', c.t).replace('{{SUB}}', c.s).replace('{{RATIOS}}', x.rows); }).join(''));
fs.writeFileSync(path.join(__dirname, 'mockup-solid.html'), html);

for (const k of Object.keys(NAMES)) console.log(k, proposed[k].join(' '), ratio(proposed[k][0], proposed[k][2]).toFixed(2));

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 2082, height: 900 }, deviceScaleFactor: 1 });
  await p.goto(pathToFileURL(path.join(__dirname, 'mockup-solid.html')).href);
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(800);
  await p.screenshot({ path: path.join(__dirname, 'mockup-solid.png'), fullPage: true });
  await b.close();
})();
