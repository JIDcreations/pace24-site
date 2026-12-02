import Lenis from 'lenis';
import { gsap } from 'gsap';
import { createPhone, type Pose } from './phone';
import * as S from './screens';

document.documentElement.classList.add('js');

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const wide = window.matchMedia('(min-width: 60.01rem)');
const $ = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => root.querySelector<T>(s);
const $$ = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => Array.from(root.querySelectorAll<T>(s));
const clamp = (v: number, a = 0, b = 1) => Math.min(Math.max(v, a), b);

/* ---------- smooth scroll ---------- */
let lenis: Lenis | null = null;
if (!reduced) {
  lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 1 });
  lenis.stop();
}
$$<HTMLAnchorElement>('a[href^="#"]').forEach((a) => {
  a.addEventListener('click', (e) => {
    const id = a.getAttribute('href')!;
    const target = id === '#top' ? 0 : $(id);
    if (target === null) return;
    e.preventDefault();
    closeMenu();
    if (lenis) lenis.scrollTo(target as HTMLElement | number, { duration: 1.6 });
    else if (target === 0) window.scrollTo(0, 0);
    else (target as HTMLElement).scrollIntoView();
    if (target instanceof HTMLElement) {
      target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    }
  });
});

/* ---------- menu (narrow screens) ---------- */
const menu = $('[data-menu]')!;
const toggle = $<HTMLButtonElement>('[data-menu-toggle]')!;
function closeMenu() {
  if (menu.hidden) return;
  menu.hidden = true;
  toggle.setAttribute('aria-expanded', 'false');
  toggle.textContent = 'Menu';
  document.body.classList.remove('menu-open');
  lenis?.start();
}
toggle.addEventListener('click', () => {
  if (!menu.hidden) return closeMenu();
  menu.hidden = false;
  toggle.setAttribute('aria-expanded', 'true');
  toggle.textContent = 'Close';
  document.body.classList.add('menu-open');
  lenis?.stop();
  $('a', menu)?.focus();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });

/* ---------- the phone ---------- */
const P = Math.PI;
const POSES_WIDE: Record<string, Pose> = {
  hero: { rx: -0.1, ry: -0.5, rz: 0.08, h: 0.94, dx: -0.15, dy: -0.03, screen: 'today' },
  back: { rx: 0.14, ry: P - 0.5, rz: -0.12, h: 0.7, screen: 'week' },
  plan: { rx: 0.05, ry: -0.38, rz: -0.06, h: 0.76, screen: 'week' },
  approve: { rx: -0.04, ry: 0.42, rz: 0.06, h: 0.76, screen: 'approve' },
  timer: { rx: 0.22, ry: -0.12, rz: P / 2, h: 1.25, screen: 'timer' },
  try: { rx: 0.02, ry: -0.32, rz: -0.04, h: 0.78, screen: 'today' },
  coach: { rx: -0.03, ry: 0.38, rz: 0.05, h: 0.78, screen: 'coach' },
  devices: { rx: 0.1, ry: -1.05, rz: 0.14, h: 0.72, screen: 'today' },
  off: { rx: 0.5, ry: 1.1, rz: 0.35, h: 0.6, screen: 'today', off: true },
};
const POSES_NARROW: Record<string, Pose> = {
  hero: { rx: -0.08, ry: -0.3, rz: 0.08, h: 0.92, screen: 'today' },
  back: { rx: 0.1, ry: P - 0.35, rz: -0.08, h: 0.86, screen: 'week' },
  plan: { rx: 0.04, ry: -0.24, rz: -0.05, h: 0.86, screen: 'week' },
  approve: { rx: -0.03, ry: 0.26, rz: 0.05, h: 0.86, screen: 'approve' },
  timer: { rx: 0.18, ry: -0.1, rz: P / 2, h: 1.2, screen: 'timer' },
  try: { rx: 0.02, ry: -0.22, rz: -0.04, h: 0.86, screen: 'today' },
  coach: { rx: -0.02, ry: 0.24, rz: 0.04, h: 0.86, screen: 'coach' },
  devices: { rx: 0.08, ry: -0.8, rz: 0.1, h: 0.82, screen: 'today' },
  off: { rx: 0.5, ry: 1.1, rz: 0.35, h: 0.6, screen: 'today', off: true },
};
const poseFor = (el: HTMLElement) => {
  // on a phone the back view is left out: it was a full screen with nothing to read
  if (!wide.matches && el.dataset.pose === 'back') return null;
  const pose = (wide.matches ? POSES_WIDE : POSES_NARROW)[el.dataset.pose ?? ''] ?? null;
  // on mid-size screens the hero phone sits higher and smaller, clear of the store card
  if (pose && wide.matches && el.dataset.pose === 'hero' && window.innerWidth < 1280) return { ...pose, h: 0.8, dx: -0.06, dy: -0.1 };
  return pose;
};

let shape = 'plan';
const canvas = $<HTMLCanvasElement>('[data-phone-canvas]')!;
let phone: ReturnType<typeof createPhone> | null = null;
try {
  phone = createPhone(canvas, { reduced });
  phone.setScreenRule((stage, local) => {
    const k = stage.el.dataset.pose;
    if (k === 'approve') return local > -0.05 ? 'applied' : 'approve';
    if (k === 'try' || k === 'devices') return shape === 'plan' ? 'today' : `today-${shape}`;
    return stage.pose.screen;
  });
} catch {
  // no WebGL: show the screens flat in each stage
  canvas.remove();
  const flat: Record<string, () => HTMLCanvasElement> = { hero: () => S.today(), plan: S.week, approve: () => S.approve(), try: () => S.today(), coach: S.coach };
  $$<HTMLElement>('[data-stage]').forEach((el) => {
    const make = flat[el.dataset.pose ?? ''];
    if (!make) return;
    const c = make();
    c.style.cssText = 'height:80%;width:auto;margin:auto;display:block;border-radius:36px;position:relative;top:10%';
    c.setAttribute('aria-hidden', 'true');
    el.append(c);
  });
}

/* ---------- reshape chips drive the phone ---------- */
const chips = $$<HTMLButtonElement>('[data-shape]');
const tMin = $('[data-try-min]')!, tLoad = $('[data-try-load]')!, tHard = $('[data-try-hard]')!;
function setShape(k: string) {
  shape = k;
  chips.forEach((c) => {
    const on = c.dataset.shape === k;
    c.classList.toggle('is-on', on); c.setAttribute('aria-checked', String(on));
  });
  const s = S.SESSIONS[k];
  tMin.textContent = `${S.mins(s.steps)} min`;
  tLoad.textContent = String(s.load);
  tHard.textContent = String(s.steps.filter(([, z]) => z >= 4).reduce((a, [m]) => a + m, 0));
  phone?.setScreen(k === 'plan' ? 'today' : `today-${k}`);
}
chips.forEach((c) => c.addEventListener('click', () => setShape(c.dataset.shape!)));
$('.chips')?.addEventListener('keydown', (e) => {
  const ke = e as KeyboardEvent;
  if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(ke.key)) return;
  e.preventDefault();
  const i = chips.findIndex((c) => c.classList.contains('is-on'));
  const n = chips[(i + (ke.key === 'ArrowRight' || ke.key === 'ArrowDown' ? 1 : chips.length - 1)) % chips.length];
  n.focus(); setShape(n.dataset.shape!);
});

/* ---------- words that light up as you read ---------- */
type Words = { el: HTMLElement; spans: HTMLElement[] };
const words: Words[] = $$<HTMLElement>('[data-words]').map((p) => {
  const list = p.textContent!.trim().split(/\s+/);
  p.innerHTML = list.map((w) => `<span class="w">${w}</span>`).join(' ');
  return { el: p, spans: $$<HTMLElement>('.w', p) };
});

/* ---------- reveals ---------- */
const io = new IntersectionObserver((entries) => {
  entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
}, { rootMargin: '0px 0px -12% 0px' });
const revealAll = () => $$('main h2:has(.line), .reveal').forEach((el) => io.observe(el));

/* ---------- the rail: vertical scroll moves it sideways ---------- */
const rail = $('[data-rail]')!;
const track = $('[data-rail-track]')!;
const railImgs = $$<HTMLImageElement>('img', track);
let railTravel = 0;
function sizeRail() {
  railTravel = Math.max(0, track.scrollWidth - window.innerWidth);
  rail.style.height = `${window.innerHeight + railTravel}px`;
}

/* ---------- measure everything ---------- */
const zoom = $('[data-zoom]')!;
const zFrame = $('[data-zoom-frame]')!, zImg = $('[data-zoom-img]')!, zCap = $('[data-zoom-cap]')!;
const drifts = $$<HTMLImageElement>('[data-drift]');
const auraCool = $('[data-aura-cool]')!, auraLime = $('[data-aura-lime]')!;
const heroBg = $('.hero__bg img');
const aura = { x: 0, y: 0 };
const km = $('[data-km]')!;
let docTop = new Map<HTMLElement, number>();
function measure() {
  sizeRail();
  docTop = new Map([rail, zoom].map((el) => [el, el.getBoundingClientRect().top + window.scrollY]));
  phone?.setTrack(!wide.matches);
  phone?.measure(poseFor);
}

/* ---------- per frame ---------- */
let kmDone = false;
function frame(dt: number) {
  const y = window.scrollY;
  const vh = window.innerHeight;

  // zoom photo opens to the full width
  const zt = docTop.get(zoom) ?? 0;
  const zp = clamp((y - zt) / (zoom.offsetHeight - vh));
  if (!reduced) {
    const o = clamp(zp / 0.6);
    const e = 1 - Math.pow(1 - o, 3);
    zFrame.style.clipPath = wide.matches ? `inset(${22 * (1 - e)}% ${28 * (1 - e)}%)` : `inset(${16 * (1 - e)}% ${12 * (1 - e)}% round ${24 * (1 - e)}px)`;
    zImg.style.transform = `scale(${1.3 - 0.3 * e})`;
    zCap.style.opacity = String(clamp((zp - 0.55) / 0.2));
    zCap.style.transform = `translateY(${(1 - clamp((zp - 0.55) / 0.2)) * 40}px)`;
  }

  // rail
  const rt = docTop.get(rail) ?? 0;
  const rp = clamp((y - rt) / Math.max(1, railTravel));
  track.style.transform = `translate3d(${-rp * railTravel}px,0,0)`;
  if (!reduced) railImgs.forEach((img, i) => { img.style.transform = `scale(1.12) translateX(${(rp * 2 - 1) * -4 + i * 0.5}%)`; });

  // photo drift
  if (!reduced) drifts.forEach((img) => {
    const r = img.parentElement!.getBoundingClientRect();
    if (r.bottom < 0 || r.top > vh) return;
    const p = (r.top + r.height / 2 - vh / 2) / vh;
    img.style.transform = `scale(1.16) translateY(${p * Number(img.dataset.drift)}%)`;
  });

  // words
  words.forEach(({ el, spans }) => {
    const r = el.getBoundingClientRect();
    const p = reduced ? 1 : clamp((vh * 0.85 - r.top) / (r.height + vh * 0.35));
    const n = Math.round(p * spans.length);
    spans.forEach((s, i) => s.classList.toggle('is-on', i < n));
  });

  // 875 counts up once
  if (!kmDone && km.getBoundingClientRect().top < vh * 0.8) {
    kmDone = true;
    if (!reduced) { const o = { v: 0 }; gsap.to(o, { v: 875, duration: 2.2, ease: 'expo.out', onUpdate: () => { km.textContent = String(Math.round(o.v)); } }); }
  }

  // a soft cool light sits behind the phone and follows it
  const at = phone?.screenPos() ?? { x: window.innerWidth * 0.7, y: vh * 0.5 };
  const ka = reduced || !aura.x ? 1 : 1 - Math.pow(0.05, dt);
  aura.x += (at.x - aura.x) * ka; aura.y += (at.y - aura.y) * ka;
  auraCool.style.transform = `translate3d(${aura.x}px,${aura.y}px,0)`;
  auraLime.style.transform = `translate3d(${aura.x - window.innerWidth * 0.06}px,${aura.y + vh * 0.12}px,0)`;
  if (heroBg && !reduced && y < vh) heroBg.style.transform = `scale(1.08) translate3d(0,${y * 0.25}px,0)`;

  phone?.tick(dt, y, lenis ? lenis.velocity : 0);
}

gsap.ticker.add((time, deltaMs) => {
  lenis?.raf(time * 1000);
  frame(Math.min(deltaMs, 50) / 1000);
});
gsap.ticker.lagSmoothing(0);

let rz = 0;
window.addEventListener('resize', () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(measure); });
wide.addEventListener('change', measure);

/* ---------- loader: one day on a dial, then the page ---------- */
const loader = $('[data-loader]')!;
const clock = $('[data-count]')!;
const arc = $<SVGCircleElement>('[data-arc]')!;
const dock = $('[data-dock]')!;
if (!reduced) km.textContent = '0';

async function boot() {
  const day = { h: 0 };
  const dial = gsap.to(day, {
    h: 24, duration: reduced ? 0 : 0.9, ease: 'power2.inOut',
    onUpdate: () => {
      clock.textContent = `${String(Math.floor(day.h)).padStart(2, '0')}:${String(Math.floor((day.h % 1) * 60)).padStart(2, '0')}`;
      arc.style.strokeDashoffset = String(1 - day.h / 24);
    },
  });
  await Promise.all([S.fontsReady(), dial.then()]);
  phone?.prewarm();
  measure();
  loader.classList.add('is-done');
  phone?.enter();
  lenis?.start();
  $('.hero')!.classList.add('is-in');
  $$('.hero .reveal').forEach((el, i) => setTimeout(() => el.classList.add('is-in'), 200 + i * 80));
  dock.classList.add('is-on');
  revealAll();
  setTimeout(() => loader.remove(), 900);
}
boot();
window.addEventListener('load', measure);

/* ---------- waitlist form: honest until it has an endpoint ---------- */
const form = $<HTMLFormElement>('[data-form]');
form?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = $<HTMLInputElement>('input', form)!;
  const msg = $('[data-form-msg]', form)!;
  if (!input.value || !input.checkValidity()) {
    msg.textContent = 'That email address looks incomplete. Check it and try again.';
    input.setAttribute('aria-invalid', 'true');
    input.focus();
    return;
  }
  input.removeAttribute('aria-invalid');
  const endpoint = form.dataset.endpoint;
  if (!endpoint) {
    msg.textContent = 'Nothing was sent: this preview is not connected to the waitlist yet.';
    return;
  }
  const btn = $<HTMLButtonElement>('button', form)!;
  btn.disabled = true;
  try {
    const r = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: input.value }) });
    msg.textContent = r.ok ? 'You’re on the list. We’ll email you when your spot opens.' : 'That did not go through. Try again in a minute.';
  } catch {
    msg.textContent = 'That did not go through. Check your connection and try again.';
  } finally {
    btn.disabled = false;
  }
});
