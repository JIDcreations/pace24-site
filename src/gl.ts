import {
  WebGLRenderer, Scene, OrthographicCamera, PlaneGeometry, ShaderMaterial, Mesh,
  TextureLoader, Vector2, Color, SRGBColorSpace, LinearFilter, Texture,
} from 'three';

/**
 * One fixed WebGL canvas that mirrors every <img data-gl> on the page as a plane.
 * data-gl="raw": a plain black and white photo, treated live with the brand recipe
 *   (photo multiplied onto a lime light that follows the pointer, shadows crushed, vignette to jet).
 * data-gl="photo": an already treated brand photo; it gets scroll smear, parallax and a soft pointer light.
 * The DOM image stays in place (and visible without WebGL); the canvas only draws over it.
 */

const vert = /* glsl */ `
  uniform float uVel;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    p.y += sin(uv.x * 3.14159) * uVel * 0.0009;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const frag = /* glsl */ `
  precision highp float;
  uniform sampler2D uTex;
  uniform vec2 uPlane;
  uniform vec2 uImg;
  uniform float uRaw;
  uniform vec2 uLight;
  uniform float uLightAmt;
  uniform float uVel;
  uniform float uTime;
  uniform float uPar;
  uniform float uReveal;
  uniform float uStrong;
  uniform vec3 uLime;
  uniform vec3 uGreen;
  uniform vec3 uMist;
  uniform vec3 uJet;
  varying vec2 vUv;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

  vec2 cover(vec2 uv) {
    float rp = uPlane.x / uPlane.y;
    float ri = uImg.x / uImg.y;
    vec2 s = rp > ri ? vec2(1.0, ri / rp) : vec2(rp / ri, 1.0);
    return (uv - 0.5) * s + 0.5;
  }

  void main() {
    // reveal: a hard wipe from the bottom, as a shutter opening
    if (vUv.y > uReveal * 1.08) discard;

    vec2 uv = cover(vUv);
    uv = (uv - 0.5) / (1.14 + uStrong * 0.04) + 0.5;
    uv.y += uPar * 0.06;

    float v = clamp(uVel * 0.0012, -0.03, 0.03);
    vec3 c = vec3(0.0);
    // motion smear along the scroll, five taps
    for (int i = -2; i <= 2; i++) {
      float f = float(i) / 2.0;
      vec2 o = vec2(0.0, v * f);
      c.r += texture2D(uTex, uv + o * 1.25).r;
      c.g += texture2D(uTex, uv + o).g;
      c.b += texture2D(uTex, uv + o * 0.75).b;
    }
    c /= 5.0;

    float aspect = uPlane.x / uPlane.y;
    vec2 q = vec2(vUv.x * aspect, vUv.y);
    vec2 l = vec2(uLight.x * aspect, uLight.y);
    float d = distance(q, l) / max(aspect, 1.0);
    float mask = smoothstep(1.05, 0.0, d);

    vec3 col;
    if (uRaw > 0.5) {
      float lum = dot(c, vec3(0.299, 0.587, 0.114));
      lum = smoothstep(0.04, 0.96, lum);            // crush the shadows a little, keep the greys
      vec3 shade = uMist * 0.9;                     // outside the light the photo stays grey
      vec3 light = mix(uGreen, uLime, smoothstep(0.1, 0.7, mask)) * 1.18;
      vec3 ground = mix(shade, light, mask * uLightAmt);
      col = lum * ground;                            // multiplied: whites turn lime, blacks stay black
      float vig = smoothstep(1.25, 0.45, length((vUv - vec2(0.55, 0.6)) * vec2(1.0, 1.1)) * 1.2);
      col = mix(uJet, col, vig);
    } else {
      col = c;
      col += uLime * mask * uLightAmt * 0.16 * (0.4 + 0.6 * dot(c, vec3(0.33)));
    }

    float g = hash(vUv * uPlane + uTime) - 0.5;
    col += g * 0.045;
    gl_FragColor = vec4(col, 1.0);
  }
`;

type Item = {
  el: HTMLImageElement;
  mesh: Mesh;
  mat: ShaderMaterial;
  light: Vector2;
  lightTarget: Vector2;
  lightHome: Vector2;
  amt: number;
  amtTarget: number;
  raw: boolean;
  revealed: boolean;
  hover: boolean;
};

export function startGL(opts: { getVelocity: () => number; reduced: boolean }) {
  const canvas = document.querySelector<HTMLCanvasElement>('[data-gl-canvas]');
  if (!canvas) return null;

  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
  } catch {
    return null;
  }
  if (!renderer.getContext()) return null;

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, -10, 10);
  const geo = new PlaneGeometry(1, 1, 24, 24);
  const loader = new TextureLoader();
  const css = getComputedStyle(document.documentElement);
  const col = (name: string) => new Color(css.getPropertyValue(name).trim()).convertSRGBToLinear();
  // shader works in display space; keep the brand hex as written
  const raw = (name: string) => new Color(css.getPropertyValue(name).trim());
  void col;

  const items: Item[] = [];
  let ready = 0;

  const imgs = Array.from(document.querySelectorAll<HTMLImageElement>('img[data-gl]'));
  imgs.forEach((el) => {
    const isRaw = el.dataset.gl === 'raw';
    const home = (el.dataset.light ?? '0.8,0.75').split(',').map(Number) as [number, number];
    const mat = new ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      transparent: false,
      uniforms: {
        uTex: { value: null as Texture | null },
        uPlane: { value: new Vector2(1, 1) },
        uImg: { value: new Vector2(el.width || 1, el.height || 1) },
        uRaw: { value: isRaw ? 1 : 0 },
        uLight: { value: new Vector2(home[0], home[1]) },
        uLightAmt: { value: isRaw ? 1 : 0 },
        uVel: { value: 0 },
        uTime: { value: 0 },
        uPar: { value: 0 },
        uReveal: { value: isRaw || opts.reduced ? 1 : 0 },
        uStrong: { value: el.hasAttribute('data-strong') ? 1 : 0 },
        uLime: { value: raw('--lime') },
        uGreen: { value: raw('--green') },
        uMist: { value: raw('--mist') },
        uJet: { value: raw('--jet') },
      },
    });
    const mesh = new Mesh(geo, mat);
    mesh.visible = false;
    scene.add(mesh);
    const item: Item = {
      el, mesh, mat, raw: isRaw,
      light: new Vector2(home[0], home[1]),
      lightTarget: new Vector2(home[0], home[1]),
      lightHome: new Vector2(home[0], home[1]),
      amt: isRaw ? 1 : 0, amtTarget: isRaw ? 1 : 0,
      revealed: isRaw || opts.reduced, hover: false,
    };
    items.push(item);

    loader.load(el.currentSrc || el.src, (tex) => {
      tex.colorSpace = SRGBColorSpace;
      tex.minFilter = LinearFilter;
      tex.generateMipmaps = false;
      mat.uniforms.uTex.value = tex;
      mat.uniforms.uImg.value.set(tex.image.width, tex.image.height);
      mesh.userData.ready = true;
      ready++;
      if (ready === 1) document.documentElement.classList.add('gl-on');
    });
  });

  // the pointer moves the light on whatever photo it is over
  let px = -1, py = -1;
  window.addEventListener('pointermove', (e) => { px = e.clientX; py = e.clientY; }, { passive: true });
  document.addEventListener('pointerleave', () => { px = -1; py = -1; });

  let w = 0, h = 0;
  const resize = () => {
    w = window.innerWidth; h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.left = -w / 2; camera.right = w / 2; camera.top = h / 2; camera.bottom = -h / 2;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener('resize', resize);

  let t = 0;
  let smoothVel = 0;
  const tick = (dt: number) => {
    t += dt;
    const vel = opts.reduced ? 0 : Math.max(-70, Math.min(70, opts.getVelocity()));
    smoothVel += (vel - smoothVel) * 0.12;

    for (const it of items) {
      const r = it.el.getBoundingClientRect();
      const onScreen = r.bottom > -50 && r.top < h + 50 && r.width > 0;
      it.mesh.visible = onScreen && !!it.mesh.userData.ready;
      if (!it.mesh.visible) continue;

      it.mesh.scale.set(r.width, r.height, 1);
      it.mesh.position.set(r.left + r.width / 2 - w / 2, h / 2 - r.top - r.height / 2, 0);
      const u = it.mat.uniforms;
      u.uPlane.value.set(r.width, r.height);
      u.uVel.value = smoothVel;
      u.uTime.value = Math.floor(t * 24) / 24;
      // parallax: -1 when the photo enters at the bottom, +1 when it leaves at the top
      const centre = (r.top + r.height / 2) / h;
      u.uPar.value = opts.reduced ? 0 : (centre - 0.5) * -1;

      if (!it.revealed && r.top < h * 0.92) it.revealed = true;
      if (it.revealed && u.uReveal.value < 1) u.uReveal.value = Math.min(1, u.uReveal.value + dt * 1.35 * (1.1 - u.uReveal.value));
      if (it.revealed && u.uReveal.value > 0.995) u.uReveal.value = 1;

      const inside = px >= r.left && px <= r.right && py >= r.top && py <= r.bottom;
      if (inside && !opts.reduced) {
        it.lightTarget.set((px - r.left) / r.width, 1 - (py - r.top) / r.height);
        it.amtTarget = 1;
      } else {
        it.lightTarget.copy(it.lightHome);
        it.amtTarget = it.raw ? 1 : 0;
      }
      it.light.lerp(it.lightTarget, Math.min(1, dt * 3.2));
      it.amt += (it.amtTarget - it.amt) * Math.min(1, dt * 3);
      u.uLight.value.copy(it.light);
      u.uLightAmt.value = it.amt;
    }
    renderer.render(scene, camera);
  };

  return { tick };
}
