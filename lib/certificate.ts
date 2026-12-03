'use client';
// End-of-party certificates, drawn on a canvas and saved as PNG.
import { SVG, type SvgName } from './svg.generated';

export interface CertInput {
  name: string;
  award: string;       // "Best Gift Thief"
  year: number;
  family?: string;     // "The Parkers"
  game: string;        // "Roll & Swap"
  cast: SvgName[];     // two or three illustrations
}

export const CERT_W = 2200;
export const CERT_H = 1700;

const C = {
  cream: '#fff8f0', ink: '#17120f', inkSoft: '#4a3f3a', tomato: '#ff4f2e', tomatoDeep: '#b8301a',
  butter: '#ffd465', butterDeep: '#c99a14', pine: '#1f5c46', night: '#151c45', night2: '#2d3a7a', blush: '#ffe4dc',
};

function fontVar(name: string, fallback: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

function loadSvg(name: SvgName): Promise<HTMLImageElement> {
  const src = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="600" height="600">${SVG[name]}</svg>`;
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(src)}`;
  });
}

/** Shrinks the font until the text fits the width. Returns the size used. */
function fit(ctx: CanvasRenderingContext2D, text: string, family: string, weight: string, max: number, width: number): number {
  let size = max;
  ctx.font = `${weight} ${size}px ${family}`;
  while (size > 24 && ctx.measureText(text).width > width) {
    size -= 4;
    ctx.font = `${weight} ${size}px ${family}`;
  }
  return size;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function star(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

/** Draws the certificate onto `canvas` (resized to CERT_W × CERT_H). */
export async function drawCertificate(canvas: HTMLCanvasElement, c: CertInput): Promise<void> {
  const display = fontVar('--font-display', 'sans-serif');
  const ui = fontVar('--font-ui', 'sans-serif');
  await Promise.all([
    document.fonts.load(`400 120px ${display}`),
    document.fonts.load(`600 60px ${ui}`),
  ]).catch(() => {});
  const imgs = await Promise.all(c.cast.slice(0, 3).map(loadSvg)).catch(() => [] as HTMLImageElement[]);

  canvas.width = CERT_W;
  canvas.height = CERT_H;
  const ctx = canvas.getContext('2d')!;
  const W = CERT_W, H = CERT_H;

  // Night sky with a little snow, then the cream paper.
  ctx.fillStyle = C.night;
  ctx.fillRect(0, 0, W, H);
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, C.night);
  sky.addColorStop(1, C.night2);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 140; i++) { ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, 2 + rnd() * 5, 0, Math.PI * 2); ctx.fill(); }

  const px = 90, py = 90, pw = W - 180, ph = H - 180;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.3)';
  ctx.shadowOffsetY = 22;
  roundRect(ctx, px, py, pw, ph, 64);
  ctx.fillStyle = C.cream;
  ctx.fill();
  ctx.restore();

  // Dashed ribbon border.
  ctx.save();
  roundRect(ctx, px + 36, py + 36, pw - 72, ph - 72, 40);
  ctx.setLineDash([34, 20]);
  ctx.lineWidth = 10;
  ctx.strokeStyle = C.tomato;
  ctx.stroke();
  ctx.restore();

  // Corner stars.
  for (const [x, y] of [[px + 36, py + 36], [px + pw - 36, py + 36], [px + 36, py + ph - 36], [px + pw - 36, py + ph - 36]]) star(ctx, x, y, 38, C.butter);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const cx = W / 2;

  // Sticker.
  const sticker = `${c.game} · ${c.year}`.toUpperCase();
  ctx.font = `600 44px ${ui}`;
  const sw = ctx.measureText(sticker).width + 90;
  ctx.save();
  ctx.translate(cx, 300);
  ctx.rotate(-0.025);
  roundRect(ctx, -sw / 2, -50, sw, 84, 42);
  ctx.fillStyle = C.butter;
  ctx.fill();
  ctx.fillStyle = C.ink;
  ctx.fillText(sticker, 0, 8);
  ctx.restore();

  ctx.fillStyle = C.inkSoft;
  ctx.font = `600 64px ${ui}`;
  ctx.fillText('This certifies that', cx, 470);

  // The name, big.
  ctx.fillStyle = C.ink;
  fit(ctx, c.name, display, '400', 300, pw - 360);
  ctx.fillText(c.name, cx, 760);

  ctx.fillStyle = C.inkSoft;
  ctx.font = `600 64px ${ui}`;
  ctx.fillText('is officially our', cx, 860);

  // Award banner.
  const award = `${c.award} ${c.year}`;
  const as = fit(ctx, award, display, '400', 150, pw - 520);
  const aw = ctx.measureText(award).width + 160;
  const ay = 1050;
  ctx.save();
  ctx.translate(cx, ay);
  ctx.rotate(0.012);
  ctx.fillStyle = C.tomatoDeep;
  roundRect(ctx, -aw / 2, -as * 0.8 + 18, aw, as * 1.25, 36);
  ctx.fill();
  ctx.fillStyle = C.tomato;
  roundRect(ctx, -aw / 2, -as * 0.8, aw, as * 1.25, 36);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = `400 ${as}px ${display}`;
  ctx.fillText(award, 0, as * 0.25);
  ctx.restore();

  if (c.family) {
    ctx.fillStyle = C.pine;
    fit(ctx, `${c.family} · Christmas ${c.year}`, ui, '600', 60, pw - 600);
    ctx.fillText(`${c.family} · Christmas ${c.year}`, cx, 1250);
  }

  // Cast at the bottom corners.
  const size = 330;
  if (imgs[0]) ctx.drawImage(imgs[0], px + 90, py + ph - size - 70, size, size);
  if (imgs[1]) ctx.drawImage(imgs[1], px + pw - size - 90, py + ph - size - 70, size, size);

  // The tiny mark.
  ctx.fillStyle = C.tomato;
  roundRect(ctx, cx - 250, py + ph - 128, 40, 40, 10);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(cx - 238, py + ph - 116, 5, 0, Math.PI * 2); ctx.arc(cx - 222, py + ph - 100, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = C.inkSoft;
  ctx.textAlign = 'left';
  ctx.font = `600 38px ${ui}`;
  ctx.fillText('made with tiny traditions', cx - 196, py + ph - 94);
}

export function certFileName(c: Pick<CertInput, 'name' | 'award' | 'year'>): string {
  const slug = `${c.award}-${c.name}-${c.year}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `${slug || 'certificate'}.png`;
}

export function downloadCanvas(canvas: HTMLCanvasElement, filename: string) {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }, 'image/png');
}

/** Share sheet on phones (where supported), download otherwise. */
export async function shareCanvas(canvas: HTMLCanvasElement, filename: string, text: string): Promise<boolean> {
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
  if (!blob) return false;
  const file = new File([blob], filename, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text }); return true; } catch { return false; }
  }
  downloadCanvas(canvas, filename);
  return true;
}
