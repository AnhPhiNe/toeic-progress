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
  ctx.fillStyle = '#d23a62';
  ctx.font = `900 210px ${FONT}`;
  ctx.fillText(text.big, pad + 46, cardY + 238);
  const bigW = ctx.measureText(text.big).width;
  ctx.fillStyle = INK;
  ctx.font = `900 62px ${FONT}`;
  ctx.fillText(text.bigLabel[0], pad + 46 + bigW + 40, cardY + 176);
  ctx.fillText(text.bigLabel[1], pad + 46 + bigW + 40, cardY + 244);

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
    ctx.fillStyle = on ? '#46b35a' : '#f3dcc0';
    ctx.beginPath(); ctx.arc(cx, cy, dot / 2, 0, Math.PI * 2); ctx.fill();
    if (on) { ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.beginPath(); ctx.arc(cx - 16, cy - 18, 16, 0, Math.PI * 2); ctx.fill(); }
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
