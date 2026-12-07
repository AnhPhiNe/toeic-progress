/**
 * The shareable week image (C3 of design/previews/return-nudges-2026-12-07): 1080×1350 (4:5), drawn with Canvas 2D so
 * it needs no library and no server. Fonts: the app's Nunito, waited for before drawing.
 */
import { WEEK_LABELS, type StatTone, type WeekImageText } from './weekly';

export const IMAGE_W = 1080;
export const IMAGE_H = 1350;
const FONT = "'Nunito', system-ui, -apple-system, sans-serif";
const INK = '#2f3a33';
const CREAM = '#fff3e0';
const TONES: Record<StatTone, { bg: string; ink: string }> = {
  violet: { bg: '#f1ecff', ink: '#5a3cb8' },
  green: { bg: '#e7f6ea', ink: '#1f6b32' },
  gold: { bg: '#fff3d1', ink: '#8a6100' }
};

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Shrinks the font until `text` fits `max` pixels. */
function fitFont(ctx: CanvasRenderingContext2D, text: string, weight: number, size: number, max: number): number {
  let px = size;
  ctx.font = `${weight} ${px}px ${FONT}`;
  while (px > 24 && ctx.measureText(text).width > max) { px -= 2; ctx.font = `${weight} ${px}px ${FONT}`; }
  return px;
}

export async function waitForFonts(): Promise<void> {
  try {
    await Promise.all(['900 64px Nunito', '800 40px Nunito'].map(spec => document.fonts.load(spec)));
    await document.fonts.ready;
  } catch { /* draw with the fallback font */ }
}

export function loadSvgImage(svg: string): Promise<HTMLImageElement | null> {
  const markup = svg.includes('xmlns=') ? svg : svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
  return new Promise(resolve => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
  });
}

/** Draws the whole image onto `canvas` (resized to 1080×1350). */
export function drawWeekImage(canvas: HTMLCanvasElement, text: WeekImageText, days: readonly boolean[], soc: HTMLImageElement | null): void {
  canvas.width = IMAGE_W;
  canvas.height = IMAGE_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const pad = 64;
  const inner = IMAGE_W - pad * 2;
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = CREAM;
  ctx.fillRect(0, 0, IMAGE_W, IMAGE_H);
  // Two soft circles for warmth.
  ctx.fillStyle = 'rgba(255, 214, 170, .35)';
  ctx.beginPath(); ctx.arc(980, 120, 210, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255, 196, 210, .25)';
  ctx.beginPath(); ctx.arc(60, 1180, 160, 0, Math.PI * 2); ctx.fill();

  // Sóc, top right (the SVG is 240×260).
  if (soc) ctx.drawImage(soc, 772, 52, 240, 260);

  ctx.fillStyle = '#c0532d';
  ctx.font = `800 36px ${FONT}`;
  ctx.fillText(text.kicker, pad, 170);
  ctx.fillStyle = INK;
  fitFont(ctx, text.title, 900, 84, 690);
  ctx.fillText(text.title, pad, 262);

  // The big card: "5/7  ngày học / tuần này".
  const cardY = 330, cardH = 300;
  ctx.fillStyle = '#f3d9b8';
  roundRect(ctx, pad, cardY + 10, inner, cardH, 44); ctx.fill();
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, pad, cardY, inner, cardH, 44); ctx.fill();
  // The streak's orange flame (StreakCake's path, 54×60) before the number, like the app's streak card.
  const flameX = pad + 40, flameS = 2.4;
  ctx.save();
  ctx.translate(flameX, cardY + 78);
  ctx.scale(flameS, flameS);
  ctx.fillStyle = '#ff9600';
  ctx.fill(new Path2D('M27 2 C33 14 47 20 47 36 C47 50 38 58 27 58 C16 58 7 50 7 37 C7 27 13 21 17 15 C18 23 22 26 24 26 C22 17 23 9 27 2Z'));
  ctx.fillStyle = '#ffd23f';
  ctx.fill(new Path2D('M27 30 C31 36 36 39 36 46 C36 52 32 56 27 56 C22 56 18 52 18 46 C18 41 21 38 23 35 C24 39 26 40 27 40 C26 36 26 33 27 30Z'));
  ctx.restore();
  const numX = flameX + 54 * flameS + 14;
  ctx.fillStyle = '#e07a00';
  ctx.font = `900 190px ${FONT}`;
  ctx.fillText(text.big, numX, cardY + 232);
  const bigW = ctx.measureText(text.big).width;
  ctx.fillStyle = INK;
  fitFont(ctx, text.bigLabel[0], 900, 56, inner - (numX - pad) - bigW - 60);
  ctx.fillText(text.bigLabel[0], numX + bigW + 32, cardY + 170);
  ctx.fillText(text.bigLabel[1], numX + bigW + 32, cardY + 236);

  // Stat rows and the seven days, as one block centred between the big card and the footer.
  const rowsH = text.rows.length ? text.rows.length * 124 - 20 : 0;
  const dot = 104;
  const blockH = rowsH + (rowsH ? 72 : 0) + dot + 56;
  const top = 640 + 36;
  const bottom = IMAGE_H - 96 - 40;
  let y = Math.max(top, top + (bottom - top - blockH) / 2);
  for (const row of text.rows) {
    const tone = TONES[row.tone];
    ctx.fillStyle = tone.bg;
    roundRect(ctx, pad, y, inner, 104, 30); ctx.fill();
    ctx.fillStyle = tone.ink;
    ctx.font = `900 62px ${FONT}`;
    const value = String(row.value);
    ctx.fillText(value, pad + 40, y + 74);
    const valueW = Math.max(ctx.measureText(value).width, 70);
    fitFont(ctx, row.label, 800, 44, inner - valueW - 120);
    ctx.fillText(row.label, pad + 40 + valueW + 36, y + 68);
    y += 124;
  }

  // Seven days, Monday to Sunday.
  const gap = (inner - dot * 7) / 6;
  const cy = y + (rowsH ? 52 : 0) + dot / 2;
  ctx.textAlign = 'center';
  days.forEach((on, i) => {
    const cx = pad + dot / 2 + i * (dot + gap);
    // Studied days look like the streak card's: orange with a white tick and a darker lip.
    if (on) { ctx.fillStyle = '#e07a00'; ctx.beginPath(); ctx.arc(cx, cy + 7, dot / 2, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = on ? '#ff9600' : '#f3dcc0';
    ctx.beginPath(); ctx.arc(cx, cy, dot / 2, 0, Math.PI * 2); ctx.fill();
    if (on) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 11; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(cx - 22, cy + 2); ctx.lineTo(cx - 6, cy + 18); ctx.lineTo(cx + 24, cy - 16); ctx.stroke();
    }
    ctx.fillStyle = '#6b6158';
    ctx.font = `800 34px ${FONT}`;
    ctx.fillText(WEEK_LABELS[i], cx, cy + dot / 2 + 46);
  });

  // Dark footer: app name and link.
  ctx.fillStyle = INK;
  ctx.fillRect(0, IMAGE_H - 96, IMAGE_W, 96);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 40px ${FONT}`;
  ctx.fillText(text.footer, IMAGE_W / 2, IMAGE_H - 34);
  ctx.textAlign = 'start';
}

export function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise(resolve => canvas.toBlob(blob => resolve(blob), 'image/png'));
}
