/**
 * One persistent 3D phone in a fixed WebGL layer.
 * Every section marks a stage ([data-stage]) and a pose. While you scroll, the phone
 * travels from stage to stage, turning, tilting and swapping its screen on the way.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import * as S from './screens';

export type Pose = {
  rx: number; ry: number; rz: number;
  /** phone height as a share of the stage height */
  h: number;
  /** extra offsets as a share of the viewport */
  dx?: number; dy?: number;
  screen: string;
  off?: boolean;
};

const PH = 2.06;   // phone height in world units
const PW = 1.0;
const PD = 0.105;
const R = 0.17;

function roundedShape(w: number, h: number, r: number) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** A flat rounded rectangle whose UVs run 0..1 over its bounds. */
function roundedPlane(w: number, h: number, r: number) {
  const g = new THREE.ShapeGeometry(roundedShape(w, h, r), 24);
  const p = g.attributes.position as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  return g;
}

/** The landscape screens are drawn wide, then turned to fit the portrait glass. */
function turn(land: HTMLCanvasElement) {
  const c = document.createElement('canvas');
  c.width = land.height; c.height = land.width;
  const ctx = c.getContext('2d')!;
  ctx.translate(c.width, 0); ctx.rotate(Math.PI / 2); ctx.drawImage(land, 0, 0);
  return c;
}

const screenVert = /* glsl */ `
varying vec2 vUv;
varying vec3 vN;
varying vec3 vView;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vView = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const screenFrag = /* glsl */ `
uniform sampler2D tA;
uniform sampler2D tB;
uniform float uMix;
uniform float uTime;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vView;
void main() {
  vec3 a = texture2D(tA, vUv).rgb;
  vec3 b = texture2D(tB, vUv).rgb;
  // a soft wipe from the top, the way a screen redraws
  float w = smoothstep(uMix * 1.25 - 0.25, uMix * 1.25, 1.0 - vUv.y);
  vec3 col = mix(b, a, w * step(uMix, 0.999));
  // glass: a fresnel lift at grazing angles and one diagonal sheen that moves with the tilt
  float fres = pow(1.0 - max(dot(vN, vView), 0.0), 3.0);
  float band = vUv.x * 0.8 + vUv.y * 0.55 + vN.x * 0.9 - vN.y * 0.4;
  float sheen = smoothstep(0.62, 0.7, band) * (1.0 - smoothstep(0.7, 0.95, band));
  col += vec3(0.85, 0.9, 0.95) * (sheen * 0.035 + fres * 0.22);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

export function createPhone(canvas: HTMLCanvasElement, opts: { reduced: boolean }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, window.innerWidth < 700 ? 1.75 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
  camera.position.set(0, 0, 12);

  // lime rim from behind left, green fill low right, a cool key from the front
  const rim = new THREE.DirectionalLight(0xb4f047, 5); rim.position.set(-4, 3, -3); scene.add(rim);
  const fill = new THREE.DirectionalLight(0x50c544, 2.2); fill.position.set(5, -3, -1); scene.add(fill);
  const key = new THREE.DirectionalLight(0xffffff, 1.2); key.position.set(2, 4, 6); scene.add(key);

  /* ---------- the device ---------- */
  const root = new THREE.Group();     // position and scale
  const spin = new THREE.Group();     // rotation
  root.add(spin); scene.add(root);

  const frameMat = new THREE.MeshPhysicalMaterial({
    color: 0x2c2c2e, metalness: 1, roughness: 0.26, clearcoat: 0.4, clearcoatRoughness: 0.2, envMapIntensity: 1.1,
  });
  const bevel = 0.03;
  const body = new THREE.ExtrudeGeometry(roundedShape(PW - bevel * 2, PH - bevel * 2, R - bevel), {
    depth: PD - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 8, curveSegments: 32,
  });
  body.translate(0, 0, -(PD - bevel * 2) / 2);
  spin.add(new THREE.Mesh(body, frameMat));

  // front glass: a black bezel, the screen inside it
  const bezel = new THREE.Mesh(
    roundedPlane(PW - 0.018, PH - 0.018, R - 0.01),
    new THREE.MeshPhysicalMaterial({ color: 0x030303, roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 }),
  );
  bezel.position.z = PD / 2 + 0.001;
  spin.add(bezel);

  const sw = PW - 0.075, sh = PH - 0.075;
  const blank = new THREE.Texture();
  const screenMat = new THREE.ShaderMaterial({
    uniforms: { tA: { value: blank }, tB: { value: blank }, uMix: { value: 1 }, uTime: { value: 0 } },
    vertexShader: screenVert, fragmentShader: screenFrag,
  });
  const screen = new THREE.Mesh(roundedPlane(sw, sh, R - 0.045), screenMat);
  screen.position.z = PD / 2 + 0.002;
  spin.add(screen);

  // back glass with the 24 block
  const backTex = new THREE.CanvasTexture(S.back());
  backTex.colorSpace = THREE.SRGBColorSpace; backTex.anisotropy = maxAniso;
  const backPlate = new THREE.Mesh(
    roundedPlane(PW - 0.018, PH - 0.018, R - 0.01),
    new THREE.MeshPhysicalMaterial({ map: backTex, roughness: 0.42, metalness: 0.1, clearcoat: 0.8, clearcoatRoughness: 0.35 }),
  );
  backPlate.rotation.y = Math.PI;
  backPlate.position.z = -PD / 2 - 0.001;
  spin.add(backPlate);

  // camera plateau and lenses
  const camGroup = new THREE.Group();
  const plateau = new THREE.ExtrudeGeometry(roundedShape(0.42, 0.42, 0.11), { depth: 0.012, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 4, curveSegments: 16 });
  camGroup.add(new THREE.Mesh(plateau, new THREE.MeshPhysicalMaterial({ color: 0x1c1c1d, metalness: 0.6, roughness: 0.3, clearcoat: 1 })));
  const ringMat = new THREE.MeshPhysicalMaterial({ color: 0x3a3a3c, metalness: 1, roughness: 0.18 });
  const lensMat = new THREE.MeshPhysicalMaterial({ color: 0x05060a, metalness: 0.2, roughness: 0.02, clearcoat: 1, iridescence: 0.6, iridescenceIOR: 1.6 });
  for (const [x, y] of [[-0.095, 0.095], [-0.095, -0.095], [0.1, 0]] as const) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.082, 0.05, 40), ringMat);
    ring.rotation.x = Math.PI / 2; ring.position.set(x, y, 0.04); camGroup.add(ring);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.058, 40), lensMat);
    lens.position.set(x, y, 0.066); camGroup.add(lens);
  }
  camGroup.rotation.y = Math.PI;
  camGroup.position.set(PW / 2 - 0.27, PH / 2 - 0.27, -PD / 2 - 0.002);
  spin.add(camGroup);

  // side buttons
  const btnMat = new THREE.MeshPhysicalMaterial({ color: 0x2c2c2e, metalness: 1, roughness: 0.3 });
  const addBtn = (x: number, y: number, h: number) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.02, h, 0.04), btnMat);
    b.position.set(x, y, 0); spin.add(b);
  };
  addBtn(PW / 2 + 0.006, 0.38, 0.3);
  addBtn(-PW / 2 - 0.006, 0.52, 0.16);
  addBtn(-PW / 2 - 0.006, 0.3, 0.16);
  addBtn(-PW / 2 - 0.006, 0.74, 0.08);

  /* ---------- screens ---------- */
  const cache = new Map<string, THREE.Texture>();
  const draw: Record<string, () => HTMLCanvasElement> = {
    today: () => S.today('plan'),
    'today-45': () => S.today('45'),
    'today-30': () => S.today('30'),
    'today-tired': () => S.today('tired'),
    'today-great': () => S.today('great'),
    week: () => S.week(),
    approve: () => S.approve(false),
    applied: () => S.approve(true),
    coach: () => S.coach(),
    timer: () => turn(S.timer()),
  };
  const tex = (k: string) => {
    let t = cache.get(k);
    if (!t) {
      t = new THREE.CanvasTexture(draw[k]());
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
      cache.set(k, t);
    }
    return t;
  };
  let current = 'today';
  let shown = 'today';
  screenMat.uniforms.tB.value = tex('today');
  screenMat.uniforms.tA.value = tex('today');
  const setScreen = (k: string) => {
    if (k === current || !draw[k]) return;
    current = k;
    const u = screenMat.uniforms;
    u.tA.value = tex(shown);
    u.tB.value = tex(k);
    u.uMix.value = 0;
    shown = k;
  };
  const prewarm = () => { Object.keys(draw).forEach((k) => renderer.initTexture(tex(k))); };

  /* ---------- stages and poses ---------- */
  type Stage = { el: HTMLElement; pose: Pose; anchor: number; cx: number; h: number };
  let stages: Stage[] = [];
  let vw = 1, vh = 1;
  const worldH = () => 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));

  function measure(poses: (el: HTMLElement) => Pose | null) {
    vw = window.innerWidth; vh = window.innerHeight;
    renderer.setSize(vw, vh, false);
    camera.aspect = vw / vh; camera.updateProjectionMatrix();
    const sy = window.scrollY;
    stages = Array.from(document.querySelectorAll<HTMLElement>('[data-stage]')).flatMap((el) => {
      const pose = poses(el);
      if (!pose) return [];
      const r = el.getBoundingClientRect();
      const top = r.top + sy;
      const anchor = el.dataset.anchor === 'end' ? top + r.height - vh : el.dataset.anchor === 'start' ? top : top + r.height / 2 - vh / 2;
      return [{ el, pose, anchor, cx: r.left + r.width / 2, h: Math.min(r.height, vh) }];
    }).sort((a, b) => a.anchor - b.anchor);
  }

  const ease = (t: number) => t * t * (3 - 2 * t);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
  window.addEventListener('pointermove', (e) => {
    mouse.x = (e.clientX / vw) * 2 - 1; mouse.y = (e.clientY / vh) * 2 - 1;
  }, { passive: true });

  type Live = { x: number; y: number; s: number; rx: number; ry: number; rz: number };
  const live: Live = { x: 0, y: 0, s: 0, rx: 0, ry: 0, rz: 0 };
  let first = true;
  let screenOverride: ((stage: Stage, local: number) => string) | null = null;
  let vel = 0;
  let track = false;

  function target(scroll: number): { p: Live; screen: string; visible: number } {
    const wH = worldH();
    const perPx = wH / vh;
    const at = (s: Stage): Live => {
      const land = Math.abs(Math.sin(s.pose.rz)) > 0.7;
      const pxH = Math.min(s.pose.h * s.h, land ? vw * 0.88 : (vw * 0.8 * PH) / PW);
      return {
        x: ((s.cx - vw / 2) + (s.pose.dx ?? 0) * vw) * perPx,
        // in track mode the phone sits in its stage and scrolls with it, like any element in the page
        y: (-(s.pose.dy ?? 0) * vh) * perPx + (s.pose.off ? wH * 1.1 : 0) + (track ? (scroll - s.anchor) * perPx : 0),
        s: (pxH * perPx) / PH,
        rx: s.pose.rx, ry: s.pose.ry, rz: s.pose.rz,
      };
    };
    if (!stages.length) return { p: live, screen: current, visible: 0 };
    let i = 0;
    while (i < stages.length - 1 && scroll > stages[i + 1].anchor) i++;
    const a = stages[i];
    if (scroll <= a.anchor || i === stages.length - 1) {
      const p = at(a);
      // before the first stage or after the last one, the phone scrolls along with its stage
      if (!track) p.y += (scroll - a.anchor) * perPx;
      return { p, screen: pick(a, scroll), visible: a.pose.off ? 0 : 1 };
    }
    const b = stages[i + 1];
    const raw = (scroll - a.anchor) / (b.anchor - a.anchor);
    if (track) {
      // on a phone the 3D phone never crosses the copy: it scrolls away inside its own stage,
      // tips over and shrinks, then the next one rises inside the next stage
      const out = raw < 0.5;
      const s = out ? a : b;
      const p = at(s);
      const k = out ? ease(Math.min(Math.max((raw - 0.18) / 0.3, 0), 1)) : ease(Math.min(Math.max((0.82 - raw) / 0.3, 0), 1));
      p.s *= 1 - k * 0.92;
      p.ry += (out ? 1 : -1) * k * 1.4;
      p.rx += k * 0.35;
      return { p, screen: pick(s, scroll), visible: s.pose.off || k > 0.97 ? 0 : 1 };
    }
    const hold = track ? 0.3 : 0.18;
    const t = ease(Math.min(Math.max((raw - hold) / (1 - hold * 2), 0), 1));
    const pa = at(a), pb = at(b);
    const p: Live = {
      x: lerp(pa.x, pb.x, t), y: lerp(pa.y, pb.y, t), s: lerp(pa.s, pb.s, t),
      rx: lerp(pa.rx, pb.rx, t), ry: lerp(pa.ry, pb.ry, t), rz: lerp(pa.rz, pb.rz, t),
    };
    // a little lift in the middle of each move, as if the phone is picked up and put down
    p.s *= 1 - Math.sin(t * Math.PI) * (track ? 0.5 : 0.06);
    const near = raw < 0.5 ? a : b;
    return { p, screen: pick(near, scroll), visible: a.pose.off && b.pose.off ? 0 : 1 };
  }
  function pick(s: Stage, scroll: number) {
    return screenOverride ? screenOverride(s, (scroll - s.anchor) / vh) : s.pose.screen;
  }

  let time = 0;
  function tick(dt: number, scroll: number, velocity: number) {
    time += dt;
    const { p, screen: scr, visible } = target(scroll);
    setScreen(scr);
    const k = first || opts.reduced ? 1 : 1 - Math.pow(0.0008, dt);
    first = false;
    // on a phone the position follows the page exactly, so it never lags behind native scrolling
    (Object.keys(live) as (keyof Live)[]).forEach((key) => { live[key] = track && (key === 'x' || key === 'y') ? p[key] : lerp(live[key], p[key], k); });
    mouse.sx = lerp(mouse.sx, mouse.x, 1 - Math.pow(0.02, dt));
    mouse.sy = lerp(mouse.sy, mouse.y, 1 - Math.pow(0.02, dt));
    vel = lerp(vel, Math.max(-60, Math.min(60, velocity)), 1 - Math.pow(0.05, dt));

    const idle = opts.reduced ? 0 : 1;
    root.position.set(live.x, live.y + Math.sin(time * 0.9) * 0.035 * idle, 0);
    root.scale.setScalar(Math.max(live.s, 0.0001));
    spin.rotation.set(
      live.rx + (mouse.sy * 0.12 + Math.sin(time * 0.7) * 0.025) * idle + vel * 0.0025,
      live.ry + (mouse.sx * 0.18 + Math.sin(time * 0.5) * 0.04) * idle + vel * 0.004,
      live.rz + Math.sin(time * 0.6) * 0.015 * idle,
    );
    const u = screenMat.uniforms;
    u.uMix.value = Math.min(1, u.uMix.value + dt * (opts.reduced ? 99 : 2.4));
    u.uTime.value = time;
    root.visible = track ? visible > 0 && live.s > 0.002 : visible > 0 || Math.abs(live.y) < worldH();
    renderer.render(scene, camera);
  }

  return {
    measure,
    tick,
    prewarm,
    setScreen,
    /** let the page decide the screen for a stage, from how far you scrolled past it */
    setScreenRule(fn: typeof screenOverride) { screenOverride = fn; },
    /** narrow screens: the phone stays inside its stage instead of floating over the copy */
    setTrack(on: boolean) { track = on; },
    get screen() { return current; },
    /** where the phone sits on screen, in CSS pixels */
    screenPos() {
      const v = new THREE.Vector3(live.x, live.y, 0).project(camera);
      return { x: ((v.x + 1) / 2) * vw, y: ((1 - v.y) / 2) * vh };
    },
    /** fly in from below on first reveal */
    enter() {
      if (opts.reduced) return;
      live.y -= worldH() * 0.9; live.ry += 1.4; live.rz -= 0.3;
    },
  };
}
