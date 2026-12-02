/**
 * The app screens, drawn with Canvas 2D so they can sit on the 3D phone as crisp textures.
 * Dark app UI in the pace24 brand: jet ground, mist text, lime as the one accent.
 * All data is from an invented athlete, as on the old site.
 */

export const C = {
  jet: '#0e0d0d',
  panel: '#1b1a1a',
  panel2: '#252424',
  line: 'rgba(218,219,223,0.12)',
  mist: '#dadbdf',
  stone: '#bdb7ac',
  dim: '#8d8a85',
  charcoal: '#353535',
  lime: '#b4f047',
  green: '#50c544',
};

const D = '"Funnel Display", "Helvetica Neue", Arial, sans-serif';
const S = '"Funnel Sans", "Helvetica Neue", Arial, sans-serif';
const M = '"Geist Mono", ui-monospace, Menlo, monospace';

export const PORTRAIT = { w: 900, h: 1950 };
export const LANDSCAPE = { w: 1950, h: 900 };

type Ctx = CanvasRenderingContext2D;

function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.textBaseline = 'alphabetic';
  return [c, ctx];
}

function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function fillRR(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, color: string) {
  rr(ctx, x, y, w, h, r); ctx.fillStyle = color; ctx.fill();
}
function text(ctx: Ctx, s: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'left', ls = 0) {
  ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align;
  (ctx as unknown as { letterSpacing: string }).letterSpacing = `${ls}px`;
  ctx.fillText(s, x, y);
  (ctx as unknown as { letterSpacing: string }).letterSpacing = '0px';
}
function wrap(ctx: Ctx, s: string, x: number, y: number, maxW: number, lh: number, font: string, color: string, hi?: RegExp) {
  ctx.font = font;
  const words = s.split(' ');
  let line = '';
  let yy = y;
  const draw = (l: string) => {
    if (!hi) { text(ctx, l, x, yy, font, color); return; }
    let xx = x;
    for (const w of l.split(/(\s+)/)) {
      ctx.font = font;
      ctx.fillStyle = hi.test(w) ? C.lime : color;
      ctx.textAlign = 'left';
      ctx.fillText(w, xx, yy);
      xx += ctx.measureText(w).width;
    }
  };
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) { draw(line); line = w; yy += lh; } else line = test;
  }
  if (line) draw(line);
  return yy;
}

type Step = [minutes: number, zone: number];

export function bars(ctx: Ctx, steps: Step[], x: number, y: number, w: number, h: number, opts: { hard?: string; easy?: string; gap?: number } = {}) {
  const total = steps.reduce((s, [m]) => s + m, 0);
  const gap = opts.gap ?? 5;
  let at = x;
  for (const [m, z] of steps) {
    const bw = (m / total) * w - gap;
    const bh = ((z + 1) / 6) * h;
    fillRR(ctx, at, y + h - bh, Math.max(bw, 3), bh, 6, z >= 4 ? (opts.hard ?? C.lime) : z === 3 ? C.stone : (opts.easy ?? C.charcoal));
    at += (m / total) * w;
  }
}

export const SESSIONS: Record<string, { name: string; kind: string; steps: Step[]; load: number }> = {
  plan: { name: '3 × 12 min sweet spot', kind: 'Ride', steps: [[14, 2], [12, 4], [5, 1], [12, 4], [5, 1], [12, 4], [5, 1], [15, 1]], load: 75 },
  '45': { name: '2 × 12 min sweet spot', kind: 'Ride', steps: [[10, 2], [12, 4], [4, 1], [12, 4], [7, 1]], load: 48 },
  '30': { name: '2 × 8 min tempo', kind: 'Ride', steps: [[8, 2], [8, 3], [3, 1], [8, 3], [3, 1]], load: 29 },
  tired: { name: '50 min easy, steady', kind: 'Ride', steps: [[10, 1], [35, 2], [5, 1]], load: 34 },
  great: { name: '4 × 10 min sweet spot', kind: 'Ride', steps: [[12, 2], [10, 4], [4, 1], [10, 4], [4, 1], [10, 4], [4, 1], [10, 4], [4, 1], [12, 1]], load: 84 },
};
export const mins = (s: Step[]) => s.reduce((a, [m]) => a + m, 0);

/* ----------------------------------------------------------------
 * The app is still in design, so the phone shows concept screens:
 * one idea per screen in brand type, no invented app chrome.
 * ---------------------------------------------------------------- */
function ground(ctx: Ctx, w: number, h: number, glow: [number, number] = [0.7, 0.2]) {
  ctx.fillStyle = C.jet; ctx.fillRect(0, 0, w, h);
  const g = ctx.createRadialGradient(w * glow[0], h * glow[1], 0, w * glow[0], h * glow[1], Math.max(w, h) * 0.7);
  g.addColorStop(0, 'rgba(120,140,170,0.20)'); g.addColorStop(1, 'rgba(14,13,13,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}
function island(ctx: Ctx, w: number) { fillRR(ctx, w / 2 - 125, 46, 250, 72, 36, '#000'); }
function concept(ctx: Ctx, w: number, h: number) {
  fillRR(ctx, 64, h - 150, 64, 64, 18, C.lime);
  text(ctx, '24', 96, h - 105, `800 30px ${D}`, C.jet, 'center', -1);
  text(ctx, 'concept', w - 64, h - 106, `500 26px ${M}`, C.dim, 'right');
}
function split(name: string): [string, string] {
  const m = name.match(/^(\d+ × \d+) (.*)$/) ?? name.match(/^(\d+) (.*)$/);
  return m ? [m[1], m[2]] : [name, ''];
}

/* ---------------- Today ---------------- */
export function today(shape = 'plan'): HTMLCanvasElement {
  const { w, h } = PORTRAIT;
  const [c, ctx] = canvas(w, h);
  ground(ctx, w, h);
  island(ctx, w);
  const s = SESSIONS[shape];
  text(ctx, 'Today, 17:30', 64, 260, `500 34px ${M}`, C.stone);
  const [big, sub] = split(s.name);
  text(ctx, big, 56, 560, `800 ${big.length > 5 ? 230 : 270}px ${D}`, C.mist, 'left', -10);
  text(ctx, sub, 64, 650, `800 64px ${D}`, C.stone, 'left', -2);
  bars(ctx, s.steps, 64, 790, w - 128, 380, { gap: 8 });
  ctx.fillStyle = C.line; ctx.fillRect(64, 1260, w - 128, 2);
  text(ctx, `${mins(s.steps)}`, 64, 1420, `300 150px ${D}`, C.mist, 'left', -6);
  text(ctx, 'min', 64 + ctx.measureText(`${mins(s.steps)}`).width + 24, 1420, `500 34px ${M}`, C.dim);
  text(ctx, `${s.load}`, w - 64, 1420, `300 150px ${D}`, C.lime, 'right', -6);
  text(ctx, 'load', w - 64, 1470, `500 30px ${M}`, C.dim, 'right');
  concept(ctx, w, h);
  return c;
}

/* ---------------- Week ---------------- */
export function week(): HTMLCanvasElement {
  const { w, h } = PORTRAIT;
  const [c, ctx] = canvas(w, h);
  ground(ctx, w, h, [0.2, 0.15]);
  island(ctx, w);
  text(ctx, 'Your week', 64, 260, `500 34px ${M}`, C.stone);
  text(ctx, '4 h 10', 56, 470, `800 200px ${D}`, C.lime, 'left', -8);
  text(ctx, 'of your 3 to 5 h', 64, 550, `800 56px ${D}`, C.stone, 'left', -2);
  const days: [string, Step[] | null, string][] = [
    ['Tue', [[8, 1], [28, 2], [4, 1]], '40'],
    ['Thu', [[12, 1], [3, 5], [3, 1], [3, 5], [3, 1], [3, 5], [3, 1], [3, 5], [3, 1], [3, 5], [11, 1]], '50'],
    ['Sat', [[10, 1], [60, 2], [5, 1]], '75'],
    ['Sun', [[10, 1], [5, 3], [3, 1], [5, 3], [3, 1], [5, 3], [3, 1], [11, 2]], '45'],
    ['Mon', null, ''],
  ];
  days.forEach(([d, st, m], i) => {
    const y = 680 + i * 220;
    ctx.fillStyle = C.line; ctx.fillRect(64, y, w - 128, 2);
    text(ctx, d, 64, y + 120, `800 64px ${D}`, st ? C.mist : C.dim, 'left', -2);
    if (st) bars(ctx, st, 250, y + 50, w - 470, 110, { gap: 4 });
    text(ctx, st ? m : 'rest', w - 64, y + 120, `${st ? '300 72px' : '500 30px'} ${st ? D : M}`, st ? C.mist : C.dim, 'right', st ? -3 : 0);
  });
  concept(ctx, w, h);
  return c;
}

/* ---------------- Approve ---------------- */
export function approve(applied = false): HTMLCanvasElement {
  const { w, h } = PORTRAIT;
  const [c, ctx] = canvas(w, h);
  ground(ctx, w, h, [0.5, 0.75]);
  island(ctx, w);
  text(ctx, 'Next week', 64, 260, `500 34px ${M}`, C.stone);
  wrap(ctx, applied ? 'On your calendar.' : 'Apply this week?', 56, 470, w - 120, 190, `800 190px ${D}`, C.mist);
  text(ctx, '4 sessions   4 h 10   load 212', 64, 900, `500 32px ${M}`, C.stone);
  const cx = w / 2, cy = 1300, r = 190;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  if (applied) { ctx.fillStyle = C.lime; ctx.fill(); } else { ctx.strokeStyle = C.lime; ctx.lineWidth = 8; ctx.stroke(); }
  ctx.strokeStyle = applied ? C.jet : C.lime; ctx.lineWidth = 22; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(cx - 80, cy + 5); ctx.lineTo(cx - 20, cy + 65); ctx.lineTo(cx + 90, cy - 60); ctx.stroke();
  ctx.lineCap = 'butt';
  text(ctx, applied ? 'Sent to your watch' : 'One tap', cx, cy + r + 90, `500 32px ${M}`, C.dim, 'center');
  concept(ctx, w, h);
  return c;
}

/* ---------------- Coach ---------------- */
export function coach(): HTMLCanvasElement {
  const { w, h } = PORTRAIT;
  const [c, ctx] = canvas(w, h);
  ground(ctx, w, h, [0.8, 0.5]);
  island(ctx, w);
  text(ctx, 'This morning', 64, 260, `500 34px ${M}`, C.stone);
  const sig: [string, string, string][] = [['HRV', '48', 'ms'], ['rest HR', '52', 'bpm'], ['sleep', '5:40', 'h']];
  sig.forEach(([l, v, u], i) => {
    const y = 470 + i * 200;
    text(ctx, v, 56, y, `300 170px ${D}`, i === 0 ? C.lime : C.mist, 'left', -7);
    text(ctx, `${u}  ${l}`, w - 64, y - 12, `500 30px ${M}`, C.dim, 'right');
  });
  ctx.fillStyle = C.line; ctx.fillRect(64, 960, w - 128, 2);
  wrap(ctx, 'One night, not a trend. Your call.', 56, 1130, w - 120, 108, `800 100px ${D}`, C.mist);
  text(ctx, '28-day average HRV 63', 64, 1420, `500 30px ${M}`, C.dim);
  concept(ctx, w, h);
  return c;
}

/* ---------------- Timer (landscape) ---------------- */
export function timer(): HTMLCanvasElement {
  const { w, h } = LANDSCAPE;
  const [c, ctx] = canvas(w, h);
  ground(ctx, w, h, [0.45, 0.4]);
  fillRR(ctx, 46, h / 2 - 125, 72, 250, 36, '#000');
  text(ctx, '08', w / 2 - 40, 560, `300 400px ${D}`, C.mist, 'right', -20);
  text(ctx, '41', w / 2 + 10, 360, `300 180px ${D}`, C.stone, 'left', -6);
  text(ctx, 'min left', w / 2 + 20, 460, `500 30px ${M}`, C.dim, 'left');
  text(ctx, '2 / 3', w / 2 + 20, 540, `500 44px ${M}`, C.lime);
  text(ctx, 'Z4  sweet spot', 200, 380, `500 30px ${M}`, C.lime, 'left', 1);
  text(ctx, '3 × 12 min', 200, 430, `600 32px ${S}`, C.mist);
  bars(ctx, SESSIONS.plan.steps, 300, 660, w - 600, 110, { gap: 6 });
  fillRR(ctx, 300 + (w - 600) * 0.42, 640, 6, 150, 3, C.mist);
  text(ctx, 'concept', w - 150, 120, `500 26px ${M}`, C.dim, 'right');
  return c;
}

/* ---------------- Back of the phone: the 24 block ---------------- */
export function back(): HTMLCanvasElement {
  const [c, ctx] = canvas(900, 1950);
  const g = ctx.createLinearGradient(0, 0, 900, 1950);
  g.addColorStop(0, '#1d1d1c'); g.addColorStop(1, '#111010');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 900, 1950);
  fillRR(ctx, 330, 860, 240, 240, 52, C.lime);
  text(ctx, '24', 450, 1030, `800 150px ${D}`, C.jet, 'center', -6);
  return c;
}

export async function fontsReady() {
  try {
    await Promise.all([
      document.fonts.load(`800 64px ${D}`), document.fonts.load(`300 64px ${D}`),
      document.fonts.load(`400 32px ${S}`), document.fonts.load(`600 32px ${S}`),
      document.fonts.load(`500 32px ${M}`),
    ]);
  } catch { /* fall back to system faces */ }
}
