// The club: glossy Y2K penthouse nightclub with a light-up dance floor, mirror ball, DJ booth, bar,
// a VIP poker table by the windows and the city skyline outside. Plus the HOME cinematic director.
import * as THREE from 'three';
import { TEX, SHARED, spotify, glitter, rand, clamp, lerp, damp, ease, smooth } from './fx.js';
import { Money } from './parts.js';

export const FLOOR_H = .12;
export function floorAt(x, z) { if (Math.abs(x) < 3 && Math.abs(z) < 3) return FLOOR_H; if (((x - 4.6) / 1.25) ** 2 + ((z - 3.4) / .78) ** 2 < 1) return .795; if (x < -6.45 && x > -7.6 && Math.abs(z) < 3.8) return 1.16; return 0; }

const V3 = (a) => new THREE.Vector3(...a);
// where the cat stands or sits
const SPOTS = {
  floor: { p: [0, FLOOR_H, 0], yaw: 0 },
  poker: { p: [6.38, .09, 3.4], yaw: -Math.PI / 2 },
  window: { p: [7.55, 0, -1.7], yaw: -Math.PI / 2 },
  sofa: { p: [-4.6, -.04, -6.0], yaw: 0 },
};
// section cameras (world space). off/offY: frame shift so the text panel has room (wide / tall screens)
const KEYS = {
  home: { p: [-4.2, 3.1, 7.2], l: [0, 1.2, -.8], fov: 50, off: 0, offY: 0 },
  about: { p: [-2.95, 1.3, -3.45], l: [-4.6, .95, -6.05], fov: 42, off: .22, offY: -.34 },
  memes: { p: [2.1, .8, 4.3], l: [0, 1.55, -1.0], fov: 52, off: .22, offY: -.42 },
  land: { p: [.3, 1.05, 2.5], l: [0, 1.5, 0], fov: 40, off: 0, offY: 0 },
};
// HOME cinematic shots
const SHOTS = {
  danceFront: { p: [.3, 1.0, 2.45], l: [0, 1.5, 0], fov: 40, d: [.16, .03, -.14] },
  pokerFront: { p: [4.45, 1.5, 3.95], l: [6.2, .98, 3.38], fov: 44, d: [.09, -.02, -.04] },
  floorWide: { p: [-4.2, 3.1, 7.2], l: [0, 1.2, -.8], fov: 50, d: [.35, -.05, -.1] },
  rainLow: { p: [1.15, .42, 2.65], l: [0, 1.95, 0], fov: 56, d: [-.16, .02, -.1] },
  poker: { p: [3.75, 1.2, 4.25], l: [6.3, 1.1, 3.4], fov: 40, d: [.08, -.01, -.06] },
  pokerClose: { p: [5.0, 1.25, 2.6], l: [6.3, 1.1, 3.4], fov: 40, d: [.04, .02, .05] },
  phone: { p: [5.05, 1.55, -.5], l: [7.55, 1.45, -1.7], fov: 40, d: [.14, 0, .06] },
  phoneClose: { p: [5.85, 1.5, -.95], l: [7.55, 1.45, -1.7], fov: 40, d: [.05, 0, -.05] },
  topDown: { p: [.6, 5.1, 1.6], l: [0, 0, 0], fov: 60, spin: .22 },
};
// first scene after landing, played once: the cat at the VIP poker table goes all in and hits a royal flush;
// then one continuous camera move ('push') carries on into the loop below.
const INTRO = [
  [0, 'cut', 'pokerFront'], [0, 'spot', 'poker', 'sit'], [.3, 'deal'], [.7, 'bubble', 'ALL IN.'], [2.5, 'reveal'], [3.1, 'win'], [3.8, 'cut', 'pokerClose'],
  [6.2, 'push'],
];
// a scroll before the payout plays the hand out fast instead of skipping it
const INTRO_Q = { cut: 0, at: 0, leave: 4.9 };
// Scrolling down on HOME moves the story on: cut = the beat's first shot; at = where a scroll lands;
// leave = until then a scroll plays the beat out fast instead of skipping it.
const STOP0 = { cut: 0, at: 0, shot: 'floorWide', spot: 'floor', anim: 'dance', leave: 0 };
const STOPS = [
  { cut: 3.4, at: 3.4, shot: 'rainLow', spot: 'floor', anim: 'dance', leave: 7.0 },  // make it rain
  { cut: 7.4, at: 7.4, shot: 'phone', spot: 'window', anim: 'phone', leave: 13.0 },  // "buy more", then a toast
];
const SCRIPT = [
  [0, 'cut', 'floorWide'], [0, 'spot', 'floor', 'dance'],
  [3.4, 'cut', 'rainLow'], [3.6, 'rain'],
  [7.1, 'poof', 'window', 'phone'], [7.4, 'cut', 'phone'], [8.0, 'bubble', 'BUY MORE.'], [9.6, 'cut', 'phoneClose'], [9.9, 'anim', 'drink'], [10.5, 'bubble', 'STAY RICH.'],
  [13.2, 'poof', 'floor', 'dance'], [13.4, 'cut', 'topDown'],
  // back to the table before it all starts again
  [16.6, 'poof', 'poker', 'sit'], [16.8, 'cut', 'poker'], [17.0, 'deal'], [19.1, 'reveal'], [19.7, 'win'], [20.6, 'cut', 'pokerClose'],
  [23.2, 'loop'],
];

function bezier3(out, a, b, k, lift) { out.lerpVectors(a, b, k); out.y += Math.sin(Math.PI * k) * lift; return out; }
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3(), _cp = new THREE.Vector3(), _cl = new THREE.Vector3(), _pP = new THREE.Vector3(), _pL = new THREE.Vector3();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3();

const std = (o) => new THREE.MeshStandardMaterial(o);
const phys = (o) => new THREE.MeshPhysicalMaterial(o);
const hdr = (hex, k) => new THREE.Color(hex).multiplyScalar(k);
function box(w, h, d, mat, x, y, z, parent) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); parent && parent.add(m); return m; }
function cyl(rt, rb, h, seg, mat, x, y, z, parent) { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); m.position.set(x, y, z); parent && parent.add(m); return m; }
function prep(root, o = {}) {
  root.traverse(m => { if (!m.isMesh) return; const mt = m.material; mt.envMapIntensity = o.env ?? 1.2; if (o.rough != null) mt.roughness = o.rough; if (o.metal != null) mt.metalness = o.metal;
    if (o.glow && mt.map) { mt.emissiveMap = mt.map; mt.emissive = new THREE.Color(0xffffff); mt.emissiveIntensity = o.glow; }
    if (o.tint) mt.color = new THREE.Color(o.tint); if (o.spots) spotify(mt, o.spots); mt.needsUpdate = true; });
  return root;
}
// normalise a generated prop: centre it on the floor and scale to a height or width
function placeProp(src, { h, w }, x, y, z, ry, parent) {
  const o = src.clone(true); o.traverse(m => { if (m.isMesh) m.material = m.material.clone(); });
  o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o); const sz = b.getSize(new THREE.Vector3());
  const k = h ? h / sz.y : w / sz.x; o.scale.setScalar(k); const g = new THREE.Group(); g.add(o);
  const c = b.getCenter(new THREE.Vector3()); o.position.set(-c.x * k, -b.min.y * k, -c.z * k);
  g.position.set(x, y, z); g.rotation.y = ry; parent.add(g); g.userData.size = sz.multiplyScalar(k); return g;
}

export class Club {
  constructor(A, renderer) {
    const S = this.scene = new THREE.Scene();
    S.background = new THREE.Color(0x07020c); S.fog = new THREE.Fog(0x0b0414, 18, 70);
    S.environment = A.env;
    this.cam = new THREE.PerspectiveCamera(50, 1, .05, 400);
    this.t = 0; this.cash = 1000000; this.events = []; this.beat = 0; this.beatT = 0; this.energy = 1;
    this.camCur = { p: V3(KEYS.home.p), l: V3(KEYS.home.l), fov: KEYS.home.fov, off: 0, offY: 0 };
    this.camFrom = null; this.camTo = 'home'; this.camK = 1; this.camDur = 1.6; this.station = 'home';
    this.act = null; this.push = null; this.queued = false; this.timeScale = 1; this.fightSeen = false; this.onExit = null; this.busy = false;
    this.shot = 'floorWide'; this.shotT = 0; this.cutGlitch = 0; this.smoothCut = false; this.spot = 'floor'; this.catYawT = 0;
    this.onBubble = null; this.onToast = null; this.sfx = null; this.fountain = 0; this.fountainSeated = false;
    this.buildShell(A); this.buildFloor(); this.buildBall(); this.buildDJ(A); this.buildWindows(A); this.buildBar(); this.buildPoker(); this.buildLounge(A); this.buildLights();
    this.money = new Money(S, { floorAt }); this.money.onCash = n => { this.cash += n * 100; };
  }

  /* ---------- room shell: floor, walls, ceiling, curtain ---------- */
  buildShell(A) {
    const S = this.scene;
    const mt = TEX.marble.clone(); mt.repeat.set(4, 4); mt.needsUpdate = true;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 16), spotify(phys({ map: mt, roughness: .2, metalness: .15, clearcoat: 1, clearcoatRoughness: .06, envMapIntensity: .9 }), .8));
    floor.rotation.x = -Math.PI / 2; S.add(floor);
    const vt = TEX.velvet.clone(); vt.repeat.set(6, 1); vt.needsUpdate = true;
    const velvet = spotify(std({ map: vt, roughness: .85, envMapIntensity: .4 }));
    const fw = new THREE.Mesh(new THREE.PlaneGeometry(18, 5.6), velvet); fw.rotation.y = Math.PI; fw.position.set(0, 2.8, 8); S.add(fw);
    const lw = new THREE.Mesh(new THREE.PlaneGeometry(16, 5.6), velvet); lw.rotation.y = Math.PI / 2; lw.position.set(-9, 2.8, 0); S.add(lw);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(18, 16), spotify(std({ color: 0x0d0616, roughness: .6, metalness: .3 }), .7)); ceil.rotation.x = Math.PI / 2; ceil.position.y = 5.6; S.add(ceil);
    // gold sequin curtain along the back wall
    const cg = new THREE.PlaneGeometry(18, 5.6, 220, 1); const cp = cg.attributes.position;
    for (let i = 0; i < cp.count; i++) { const x = cp.getX(i); cp.setZ(i, Math.sin(x * 5.2) * .05 + Math.sin(x * 1.7) * .04); } cg.computeVertexNormals();
    const curtain = new THREE.Mesh(cg, spotify(glitter(std({ color: 0xf2c46a, metalness: .92, roughness: .42, envMapIntensity: .75 }), { scale: 420, amount: .985, color: new THREE.Color(1, .9, .62), mask: 'all', boost: 5 }), .7));
    curtain.position.set(0, 2.8, -7.85); S.add(curtain);
    // chrome skirting + neon trim
    const chrome = std({ map: TEX.chrome, metalness: 1, roughness: .12, envMapIntensity: 1.6 }); this.chrome = chrome;
    box(18, .1, .06, chrome, 0, .05, 7.96, S); box(.06, .1, 16, chrome, -8.96, .05, 0, S);
    const neonPink = new THREE.MeshBasicMaterial({ color: hdr(0xff3fd2, 3.5) }), neonCyan = new THREE.MeshBasicMaterial({ color: hdr(0x38e8ff, 3) });
    this.neonPink = neonPink; this.neonCyan = neonCyan;
    box(18, .04, .04, neonPink, 0, 5.5, -7.7, S); box(.04, .04, 16, neonCyan, -8.9, 5.5, 0, S);
    // ceiling neon rings over the dance floor + LED stars
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.7, .045, 8, 96), neonPink); ring.rotation.x = Math.PI / 2; ring.position.y = 5.5; S.add(ring);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(4.4, .03, 8, 96), neonCyan); ring2.rotation.x = Math.PI / 2; ring2.position.y = 5.52; S.add(ring2);
    const n = 260, sp = new Float32Array(n * 3); for (let i = 0; i < n; i++) sp.set([rand(-8.8, 8.8), 5.57, rand(-7.8, 7.8)], i * 3);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.leds = new THREE.Points(sg, new THREE.PointsMaterial({ size: .07, map: TEX.glow, color: hdr(0xffe6ff, 2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); S.add(this.leds);
    // framed memes on the velvet wall by the lounge
    const frame = std({ color: 0xffd36a, metalness: 1, roughness: .2 });
    [[A.posters[1], -8.95, 2.55, -4.3], [A.posters[4], -8.95, 2.55, -2.3], [A.posters[2], -8.95, 2.55, 4.6]].forEach(([t, x, y, z]) => {
      const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = Math.PI / 2; S.add(g);
      box(1.22, 1.22, .05, frame, 0, 0, 0, g); const p = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), std({ map: t, roughness: .25, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: .45 })); p.position.z = .03; g.add(p);
    });
  }

  /* ---------- light-up dance floor ---------- */
  buildFloor() {
    const S = this.scene, U = this.floorU = { uBeat: SHARED.uBeat, uFloorOn: { value: 1 } };
    const m = phys({ color: 0x0b0614, roughness: .12, metalness: .2, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.1 });
    m.defines = { USE_UV: '' };
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.fragmentShader = 'uniform float uBeat, uFloorOn;\nfloat fHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec2 tuv = vUv * 6.; vec2 id = floor(tuv), f = fract(tuv); float b = floor(uBeat), ph = fract(uBeat);
          float h = fHash(id + vec2(b * .37, b * .11)); float mode = mod(floor(uBeat / 8.), 4.); float on;
          if (mode < 1.) on = step(.45, h);
          else if (mode < 2.) on = mod(id.x + id.y + b, 2.);
          else if (mode < 3.) { float r = length(id - 2.5); on = 1. - step(.75, abs(r - mod(b, 4.) * 1.05)); }
          else on = 1. - step(1.2, abs(mod(id.x - id.y + b, 6.) - 2.));
          float hc = fHash(id * 1.7 + floor(b / 4.));
          vec3 col = hc < .3 ? vec3(1., .2, .8) : hc < .6 ? vec3(.2, .85, 1.) : hc < .85 ? vec3(.65, .3, 1.) : vec3(1., .82, .3);
          float pulse = .5 + .5 * exp(-ph * 3.5);
          float edge = smoothstep(.0, .05, f.x) * smoothstep(1., .95, f.x) * smoothstep(.0, .05, f.y) * smoothstep(1., .95, f.y);
          float inner = 1. - .35 * smoothstep(.1, .5, length(f - .5));
          totalEmissiveRadiance += col * (on * pulse * 2.6 * inner + .05) * edge * uFloorOn; }`);
    };
    const top = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), m); top.rotation.x = -Math.PI / 2; top.position.y = FLOOR_H + .001; S.add(top);
    const side = std({ map: TEX.chrome, metalness: 1, roughness: .1, envMapIntensity: 1.6 });
    for (const [w, d, x, z] of [[6.1, .05, 0, 3.025], [6.1, .05, 0, -3.025], [.05, 6, 3.025, 0], [.05, 6, -3.025, 0]]) box(w, FLOOR_H, d, side, x, FLOOR_H / 2, z, S);
    for (const [w, d, x, z] of [[6.1, .03, 0, 3.06], [6.1, .03, 0, -3.06], [.03, 6.1, 3.06, 0], [.03, 6.1, -3.06, 0]]) box(w, .025, d, this.neonCyan, x, .02, z, S);
  }

  /* ---------- mirror ball + beams + lasers ---------- */
  buildBall() {
    const S = this.scene;
    const bg = new THREE.IcosahedronGeometry(.45, 3); bg.computeVertexNormals(); // non-indexed: one flat normal per mirror tile
    const bm = glitter(std({ color: 0xffffff, metalness: 1, roughness: .1, envMapIntensity: 2.4 }), { scale: 60, amount: .93, color: new THREE.Color(1, .95, 1), mask: 'all', boost: 9 });
    this.ball = new THREE.Mesh(bg, bm); this.ball.position.set(0, 4.3, 0); S.add(this.ball);
    cyl(.012, .012, 1.3, 6, this.chrome, 0, 4.95, 0, S);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: hdr(0xffd9ff, 1.1), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); halo.scale.setScalar(2.2); halo.position.copy(this.ball.position); S.add(halo); this.halo = halo;
    // moving stage beams (soft cones of light) from ceiling rigs
    const bmat = (c) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: hdr(c, 1) }, uK: { value: 1 } },
      vertexShader: 'varying float vY; varying float vF; void main(){ vY = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.); vec3 n = normalize(normalMatrix * normal); vF = abs(dot(n, normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 uC; uniform float uK; varying float vY; varying float vF; void main(){ float a = pow(max(vY, 1e-4), 1.5) * .22 * pow(max(vF, 1e-4), 1.6) * uK; gl_FragColor = vec4(uC * a, 1.); }' });
    const cg = new THREE.CylinderGeometry(.06, 1.1, 6.2, 24, 1, true).translate(0, -3.1, 0);
    this.beams = [[-2.8, 2.6, 0xff3fd2], [2.8, -2.6, 0x38e8ff], [-2.8, -2.6, 0x9b4dff], [2.8, 2.6, 0xffb8f4]].map(([x, z, c], i) => {
      const g = new THREE.Group(); g.position.set(x, 5.5, z); S.add(g); const m = new THREE.Mesh(cg, bmat(c)); g.add(m);
      box(.32, .22, .32, std({ color: 0x15121c, metalness: .8, roughness: .3 }), 0, .05, 0, g); return { g, m, ph: i * 1.7 };
    });
    // lasers fanning out of the DJ booth
    const lg = new THREE.CylinderGeometry(.006, .006, 26, 4, 1, true).rotateX(Math.PI / 2).translate(0, 0, 13);
    this.lasers = new THREE.Group(); this.lasers.position.set(0, 1.45, -6.25); S.add(this.lasers);
    const lcol = [0x3dff9a, 0xff3fd2, 0x38e8ff];
    this.laserBeams = []; for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ color: hdr(lcol[i % 3], 4), transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false })); this.lasers.add(m); this.laserBeams.push(m); }
  }

  /* ---------- DJ booth, speakers, logo sign, slot machines ---------- */
  buildDJ(A) {
    const S = this.scene, g = new THREE.Group(); g.position.set(0, 0, -6.3); S.add(g);
    const gloss = phys({ color: 0xfaf6ff, roughness: .12, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1.2 });
    box(2.7, 1.06, .95, gloss, 0, .53, 0, g); box(2.8, .06, 1.05, this.chrome, 0, 1.09, 0, g);
    // front panel: EQ bars that dance to the beat
    this.eqU = { uBeat: SHARED.uBeat, uTime: SHARED.uTime };
    const eq = new THREE.Mesh(new THREE.PlaneGeometry(2.5, .78), new THREE.ShaderMaterial({ uniforms: this.eqU, transparent: true,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float uBeat, uTime; varying vec2 vUv;
        float h(float n){ return fract(sin(n) * 43758.5453); }
        void main(){ float n = 28.; float i = floor(vUv.x * n); float fx = fract(vUv.x * n);
          float lvl = .25 + .6 * h(i * 3.1 + floor(uTime * 9.)) * (.55 + .45 * exp(-fract(uBeat) * 3.)) * (1. - abs(i / n - .5) * .8);
          float seg = step(.18, fract(vUv.y * 14.)); float on = step(vUv.y, lvl) * step(.14, fx) * step(fx, .86) * seg;
          vec3 c = mix(vec3(.2, .9, 1.), vec3(1., .25, .85), vUv.y * 1.3); c = mix(c, vec3(1., .9, .3), step(.8, vUv.y));
          gl_FragColor = vec4(c * on * 2.6 + vec3(.03, .0, .05), 1.); }` }));
    eq.position.set(0, .55, .478); g.add(eq);
    // turntables + mixer
    const black = std({ color: 0x0c0a12, roughness: .3, metalness: .4 });
    this.platters = [];
    for (const x of [-.75, .75]) { cyl(.24, .24, .04, 32, std({ color: 0x1d1b26, metalness: .7, roughness: .2 }), x, 1.14, .02, g); const p = cyl(.2, .2, .012, 32, std({ map: TEX.cardBack, roughness: .2 }), x, 1.165, .02, g); this.platters.push(p); }
    box(.42, .05, .48, black, 0, 1.14, .02, g);
    for (let i = 0; i < 6; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(.012, 6, 4), i % 2 ? this.neonPink : this.neonCyan); d.position.set(-.12 + (i % 3) * .12, 1.17, -.08 + (i > 2 ? .14 : 0)); g.add(d); }
    // speaker stacks with pulsing cone rings
    this.cones = [];
    for (const x of [-2.15, 2.15]) {
      box(.85, 1.7, .7, std({ color: 0x100c18, roughness: .25, metalness: .4, envMapIntensity: .8 }), x, .85, -.2, g);
      for (const [y, r] of [[1.25, .27], [.55, .3]]) { const c = new THREE.Mesh(new THREE.CircleGeometry(r, 32), std({ color: 0x1a1a22, roughness: .5 })); c.position.set(x, y, .155); g.add(c);
        const rr = new THREE.Mesh(new THREE.RingGeometry(r * .92, r, 40), new THREE.MeshBasicMaterial({ color: hdr(0xff3fd2, 3) })); rr.position.set(x, y, .158); g.add(rr); this.cones.push({ c, rr, y, x }); }
    }
    // the logo as a glowing sign over the booth
    const lt = A.logo; lt.colorSpace = THREE.SRGBColorSpace;
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 6.4 / 3.02), new THREE.MeshBasicMaterial({ map: lt, transparent: true, color: hdr(0xffffff, 1.45), depthWrite: false })); logo.position.set(0, 3.7, -7.62); S.add(logo); this.logo = logo;
    const lglow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: hdr(0xff3fd2, .55), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); lglow.scale.set(9, 3.4, 1); lglow.position.set(0, 3.7, -7.7); S.add(lglow);
    // slot machines either side of the booth
    this.slots = [];
    for (const [x, ry] of [[-3.75, .28], [3.75, -.28]]) { const s = placeProp(A.slot.scene, { h: 1.8 }, x, 0, -6.85, ry, S); prep(s, { env: 1.3, rough: .25, glow: .45, spots: .5 }); this.slots.push(s); }
  }

  /* ---------- windows + skyline ---------- */
  buildWindows(A) {
    const S = this.scene;
    const sky = new THREE.Mesh(new THREE.SphereGeometry(220, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec3 vD; void main(){ float y = vD.y; vec3 c = mix(vec3(.36, .08, .42), vec3(.05, .01, .12), smoothstep(-.05, .5, y)); c = mix(c, vec3(.2, .03, .25), smoothstep(.0, -.3, y)); gl_FragColor = vec4(c * .9, 1.); }' }));
    S.add(sky);
    const st = A.skyline; st.colorSpace = THREE.SRGBColorSpace;
    const city = new THREE.Mesh(new THREE.PlaneGeometry(170, 170 / 3), new THREE.MeshBasicMaterial({ map: st, color: hdr(0xffffff, 1.25), fog: false }));
    city.position.set(48, 9, 0); city.rotation.y = -Math.PI / 2; S.add(city);
    // glass with chrome mullions
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(16, 5.6), std({ color: 0x2a1240, metalness: 1, roughness: .04, transparent: true, opacity: .16, envMapIntensity: 1.6, depthWrite: false }));
    glass.rotation.y = -Math.PI / 2; glass.position.set(8.98, 2.8, 0); S.add(glass);
    for (let z = -7.8; z <= 7.81; z += 2.6) box(.12, 5.6, .12, this.chrome, 8.95, 2.8, z, S);
    box(.1, .08, 16, this.chrome, 8.95, .04, 0, S); box(.12, .12, 16, this.chrome, 8.95, 5.5, 0, S); box(.05, .05, 16, this.chrome, 8.9, 1.05, 0, S);
    const vip = new THREE.Mesh(new THREE.PlaneGeometry(1.9, .95), new THREE.MeshBasicMaterial({ map: TEX.neonVip, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: hdr(0xffffff, 2.2) }));
    vip.position.set(8.85, 4.35, 3.4); vip.rotation.y = -Math.PI / 2; S.add(vip);
    this.rimL = new THREE.DirectionalLight(0x9fd8ff, .9); this.rimL.position.set(30, 8, -4); S.add(this.rimL);
  }

  /* ---------- bar ---------- */
  buildBar() {
    const S = this.scene;
    const gloss = phys({ color: 0xfaf6ff, roughness: .1, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.3 });
    const pinkV = spotify(phys({ color: 0xff4fc8, roughness: .35, clearcoat: .8, clearcoatRoughness: .2, sheen: 1, sheenColor: new THREE.Color(0xffb0f0) }), .6);
    box(1.0, 1.1, 7.6, pinkV, -7.05, .55, 0, S); box(1.2, .07, 7.8, gloss, -7.05, 1.135, 0, S);
    box(.03, .04, 7.6, this.neonCyan, -6.53, .06, 0, S); box(.03, .03, 7.8, this.neonPink, -6.44, 1.1, 0, S);
    // back bar: mirror, glass shelves with light strips, bottles
    const mirror = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 2.3), std({ color: 0xc8b8e8, metalness: 1, roughness: .05, envMapIntensity: 1.5 })); mirror.rotation.y = Math.PI / 2; mirror.position.set(-8.93, 2.15, 0); S.add(mirror);
    const shelf = phys({ color: 0xd8f6ff, roughness: .05, transmission: 0, transparent: true, opacity: .5, envMapIntensity: 1.5 });
    const ys = [1.4, 1.95, 2.5];
    for (const y of ys) { box(.42, .03, 7.4, shelf, -8.7, y, 0, S); box(.02, .02, 7.4, this.neonCyan, -8.5, y - .02, 0, S); }
    const bp = [[0, 0], [.055, 0], [.06, .02], [.06, .2], [.05, .25], [.02, .29], [.018, .36], [.022, .37], [0, .37]].map(([x, y]) => new THREE.Vector2(x, y));
    const n = 42, bottles = new THREE.InstancedMesh(new THREE.LatheGeometry(bp, 12), phys({ roughness: .08, metalness: 0, transparent: true, opacity: .85, envMapIntensity: 1.8, emissive: 0x220a22 }), n);
    const bcol = [0xff6fd8, 0x6fe8ff, 0xffd36a, 0x9b6dff, 0x7dffb0, 0xffffff];
    for (let i = 0; i < n; i++) { const y = ys[i % 3] + .015, z = -3.5 + Math.floor(i / 3) * .52 + rand(-.08, .08); _m.compose(_v.set(-8.72 + rand(-.06, .06), y, z), _q.identity(), _s.setScalar(rand(.85, 1.15))); bottles.setMatrixAt(i, _m); bottles.setColorAt(i, new THREE.Color(bcol[i % bcol.length])); }
    S.add(bottles);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.6, .9), new THREE.MeshBasicMaterial({ map: TEX.neonCash, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: hdr(0xffffff, 2.2) }));
    sign.position.set(-8.85, 3.75, 0); sign.rotation.y = Math.PI / 2; S.add(sign); this.cashSign = sign;
    const open = new THREE.Mesh(new THREE.PlaneGeometry(2.4, .6), new THREE.MeshBasicMaterial({ map: TEX.neonOpen, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: hdr(0xffffff, 2) }));
    open.position.set(-4.5, 4.4, 7.95); open.rotation.y = Math.PI; S.add(open);
    // stools
    const seat = phys({ color: 0xff3fb8, roughness: .25, clearcoat: 1, clearcoatRoughness: .1 });
    for (const z of [-2.7, -.9, .9, 2.7]) { cyl(.025, .025, .78, 8, this.chrome, -6.05, .39, z, S); cyl(.2, .2, .025, 20, this.chrome, -6.05, .012, z, S); cyl(.21, .19, .09, 24, seat, -6.05, .82, z, S); }
  }

  /* ---------- VIP poker table ---------- */
  buildPoker() {
    const S = this.scene, g = this.poker = new THREE.Group(); g.position.set(4.6, 0, 3.4); S.add(g);
    cyl(.55, .62, .05, 32, this.chrome, 0, .025, 0, g); cyl(.2, .26, .72, 20, this.chrome, 0, .4, 0, g);
    const felt = new THREE.Mesh(new THREE.CircleGeometry(1, 48), std({ map: TEX.felt, roughness: .95, envMapIntensity: .3 })); felt.rotation.x = -Math.PI / 2; felt.scale.set(1.2, .75, 1); felt.position.y = .79; g.add(felt);
    const under = cyl(1, 1, .06, 48, std({ color: 0x150a12, roughness: .4 }), 0, .75, 0, g); under.scale.set(1.25, 1, .8);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1, .075, 10, 64), phys({ color: 0x1a0714, roughness: .25, clearcoat: 1, clearcoatRoughness: .08, envMapIntensity: 1.1 })); rim.rotation.x = Math.PI / 2; rim.scale.set(1.25, .8, 1); rim.position.y = .8; g.add(rim);
    // chip stacks
    const chipGeo = new THREE.CylinderGeometry(.04, .04, .009, 20);
    const chipMats = TEX.chips.map((t, k) => [std({ map: TEX.chipEdge[k], roughness: .4 }), std({ map: t, roughness: .35 }), std({ map: t, roughness: .35 })]);
    this.stacks = new THREE.Group(); g.add(this.stacks);
    const stack = (x, z, n, k) => { for (let i = 0; i < n; i++) { const c = new THREE.Mesh(chipGeo, chipMats[k]); c.position.set(x + rand(-.003, .003), .8 + .0045 + i * .0095, z + rand(-.003, .003)); c.rotation.y = rand(0, 6); this.stacks.add(c); } };
    [[.78, -.42, 14, 0], [.9, -.32, 10, 2], [.78, .42, 16, 3], [.9, .32, 8, 1], [-.75, .3, 9, 1], [-.8, -.25, 7, 2], [0, -.48, 6, 0], [.2, .46, 5, 3]].forEach(a => stack(...a));
    // a royal flush in front of the cat, dealt face down
    this.cards = TEX.cards.map((t, i) => {
      const c = new THREE.Group(); c.position.set(.95, .8, -.24 + i * .12); g.add(c);
      const f = new THREE.Mesh(new THREE.PlaneGeometry(.085, .12), std({ map: t, roughness: .4, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: .25 })); f.rotation.x = -Math.PI / 2; f.position.y = .001; c.add(f);
      const b = new THREE.Mesh(new THREE.PlaneGeometry(.085, .12), std({ map: TEX.cardBack, roughness: .4 })); b.rotation.x = Math.PI / 2; c.add(b);
      c.rotation.set(0, Math.PI / 2, Math.PI); c.visible = false; c.userData = { flip: 0, flipT: 0, deal: 0, i }; return c;
    });
    // chair for the cat (on the window side) and two empty ones
    const vinyl = phys({ color: 0xff3fb8, roughness: .25, clearcoat: 1, clearcoatRoughness: .1, envMapIntensity: 1.1 });
    const back = new THREE.CylinderGeometry(.31, .31, .36, 28, 1, true, Math.PI * .6, Math.PI * .8); const vinylD = vinyl.clone(); vinylD.side = THREE.DoubleSide;
    const chair = (x, z, ry) => { const c = new THREE.Group(); c.position.set(x, 0, z); c.rotation.y = ry; S.add(c); cyl(.03, .03, .54, 8, this.chrome, 0, .27, 0, c); cyl(.26, .3, .03, 24, this.chrome, 0, .015, 0, c); cyl(.3, .29, .1, 28, vinyl, 0, .58, 0, c); const b = new THREE.Mesh(back, vinylD); b.position.y = .83; c.add(b); return c; };
    chair(6.44, 3.4, -Math.PI / 2); chair(4.6, 2.2, 0); chair(4.6, 4.6, Math.PI);
  }

  /* ---------- lounge: pink sofa, glass table, briefcase of cash ---------- */
  buildLounge(A) {
    const S = this.scene;
    const sofa = placeProp(A.sofa.scene, { w: 2.6 }, -4.6, 0, -6.4, 0, S); prep(sofa, { env: 1.1, rough: .22, tint: 0xffc4f4, spots: .35 }); sofa.traverse(m => { if (m.isMesh) m.material.color.setRGB(1, .62, .98); }); this.sofa = sofa;
    const tbl = new THREE.Group(); tbl.position.set(-4.6, 0, -4.75); S.add(tbl);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(.62, .62, .03, 40), phys({ color: 0xe8f8ff, roughness: .04, transparent: true, opacity: .45, envMapIntensity: 2 })); glass.scale.set(1.35, 1, .8); glass.position.y = .42; tbl.add(glass);
    for (const [x, z] of [[-.6, -.3], [.6, -.3], [-.6, .3], [.6, .3]]) cyl(.018, .018, .42, 8, this.chrome, x, .21, z, tbl);
    const cs = placeProp(A.case.scene, { w: .56 }, .5, .435, .05, -1.25, tbl); prep(cs, { env: 1.4, rough: .2, metal: .6 });
    // fill the open case with banded stacks
    const cashM = [std({ map: TEX.cashSide }), std({ map: TEX.cashSide }), std({ map: TEX.cashTop, roughness: .7 }), std({ map: TEX.cashTop }), std({ map: TEX.cashSide }), std({ map: TEX.cashSide })];
    const sz = cs.userData.size; this.caseCash = new THREE.Group(); cs.add(this.caseCash);
    for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(sz.x * .2, .045, sz.z * .24), cashM); b.position.set(-sz.x * .33 + i * sz.x * .22, sz.y * .1, sz.z * .07 + k * sz.z * .26 - sz.z * .1); this.caseCash.add(b); }
    // stacks of cash on the table too
    for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(.16, .05, .07), cashM); b.position.set(-.45 + (i % 2) * .05, .46 + Math.floor(i / 2) * .05, -.05 + (i % 3) * .04); b.rotation.y = rand(-.3, .3); tbl.add(b); }
    const rug = new THREE.Mesh(new THREE.CircleGeometry(2.4, 48), spotify(std({ map: TEX.carpet, roughness: 1, envMapIntensity: .2 }), .7)); rug.rotation.x = -Math.PI / 2; rug.scale.set(1.3, .9, 1); rug.position.set(-4.6, .004, -5.3); S.add(rug);
  }

  /* ---------- lights ---------- */
  buildLights() {
    const S = this.scene;
    S.add(new THREE.HemisphereLight(0x9a6cff, 0x14061e, .5));
    this.key = new THREE.SpotLight(0xffeaf8, 34, 18, .5, .65, 1.4); this.key.position.set(0, 5.2, 3.5); S.add(this.key); S.add(this.key.target);
    this.pinkL = new THREE.PointLight(0xff3fd2, 14, 14, 1.6); S.add(this.pinkL);
    this.cyanL = new THREE.PointLight(0x38e8ff, 12, 14, 1.6); S.add(this.cyanL);
    this.barL = new THREE.PointLight(0xc65cff, 16, 10, 1.6); this.barL.position.set(-6.8, 2.8, 0); S.add(this.barL);
  }

  /* ---------- the cat ---------- */
  attachCat(cat) { this.cat = cat; cat.addTo(this.scene); this.placeCat('floor', 'dance', false); }
  placeCat(spot, anim, poof = true) {
    const c = this.cat, s = SPOTS[spot]; if (!c || !s) return;
    if (poof && c.root.visible) { this.money.poof(c.root.position); this.sfx && this.sfx.poof(); }
    this.spot = spot; this.catYawT = s.yaw;
    const go = () => { c.root.position.set(...s.p); c.root.rotation.y = s.yaw; if (anim) c.play(anim, { fade: 0 }); if (poof) { c.pop = .05; c.popT = 1; this.money.poof(c.root.position); this.sfx && this.sfx.ching(); } };
    if (poof) { c.popT = 0; this.later(.22, go); } else go();
    this.busy = false; this.fountain = 0;
  }
  // tap: make it rain
  tapCat() {
    const c = this.cat; if (!c || this.busy || !c.root.visible || c.popT < 1) return false;
    this.busy = true; const was = c.name, seated = c.seated;
    if (seated) { c.play('pump', { fade: .2, once: true }); this.fountain = 2.4; this.fountainSeated = true; this.later(3.1, () => { if (c.name === 'pump') c.play('sit', { fade: .4 }); this.busy = false; }); }
    else { c.play('cheer', { fade: .15 }); this.fountain = 3.0; this.fountainSeated = false; this.later(3.6, () => { if (c.name === 'cheer') c.play(was === 'cheer' ? 'dance' : was, { fade: .4 }); this.busy = false; }); }
    this.sfx && this.sfx.ching(); return true;
  }
  catHit(ray) {
    if (!this.cat || !this.cat.root.visible) return false; const p = this.cat.root.position;
    const b = new THREE.Box3(_v.set(p.x - .55, p.y, p.z - .55), _w.set(p.x + .55, p.y + 1.85, p.z + .55)); return ray.intersectsBox(b);
  }

  /* ---------- poker beat ---------- */
  deal() {
    this.cards.forEach((c, i) => { c.visible = true; c.userData.deal = -i * .1; c.userData.flip = 0; c.userData.flipT = 0; c.rotation.set(0, Math.PI / 2, Math.PI); });
    this.sfx && this.sfx.chips();
  }
  reveal() { this.cards.forEach((c, i) => this.later(i * .12, () => { c.userData.flipT = 1; this.sfx && this.sfx.blip(); })); }
  win() {
    const c = this.cat; if (c && c.seated) { c.play('pump', { fade: .2, once: true }); this.later(3.1, () => { if (c.name === 'pump') c.play('sit', { fade: .4 }); }); }
    this.poker.localToWorld(_v.set(.2, .82, 0)); this.money.jackpot(_v); this.cash += 1000000;
    this.sfx && this.sfx.jackpot(); this.onToast && this.onToast('ROYAL FLUSH', '+$1,000,000');
  }
  rain() { const c = this.cat; if (!c) return; this.busy = true; c.play('cheer', { fade: .15 }); this.fountain = 3.0; this.fountainSeated = false; this.sfx && this.sfx.ching(); this.later(3.4, () => { if (c.name === 'cheer') c.play('dance', { fade: .4 }); this.busy = false; }); }

  /* ---------- sections ---------- */
  setStation(name, dur = 1.7) {
    if (!KEYS[name]) return;
    this.camFrom = { p: this.camCur.p.clone(), l: this.camCur.l.clone(), fov: this.camCur.fov, off: this.camCur.off, offY: this.camCur.offY };
    this.camTo = name; this.camK = 0; this.camDur = dur; this.station = name === 'land' ? 'home' : name;
    this.stopAction(); this.hideCards();
    if (this.station === 'home') { this.later(dur * .5, () => { if (this.station === 'home' && this.spot !== 'floor') this.placeCat('floor', 'dance'); }); this.later(dur, () => { if (this.station === 'home' && !this.act) this.startAction(); }); }
    else if (this.station === 'about') this.later(dur * .45, () => { if (this.station === 'about') this.placeCat('sofa', 'sit', this.spot !== 'sofa'); });
    else if (this.station === 'memes') this.later(dur * .45, () => { if (this.station === 'memes') { if (this.spot !== 'floor') this.placeCat('floor', 'dance'); else if (!this.busy) this.cat.play('dance', { fade: .4 }); } });
  }
  hideCards() { this.cards.forEach(c => c.visible = false); }
  land() { this.station = 'home'; this.camK = 1; this.hideCards(); this.placeCat('poker', 'sit', false); this.startAction(true); this.cut('pokerFront'); this.shotT = 0; }
  later(t, f) { this.events.push({ t: this.t + t, f }); }
  startAction(intro) { this.act = { t: 0, i: 0, s: intro ? INTRO : SCRIPT }; }
  stopAction() { this.act = null; this.push = null; this.queued = false; this.qStop = null; this.timeScale = 1; }
  cut(name) { this.shot = name; this.shotT = 0; if (this.smoothCut) this.smoothCut = false; else this.cutGlitch = .12; }
  startPushTo(stop, dur) {
    const A = this.act; if (!A || this.push) return false;
    this.queued = false; this.qStop = null; this.timeScale = 1;
    this.push = { k: 0, kT: 0, dur, stop, shot: stop.shot, p: this.camCur.p.clone(), l: this.camCur.l.clone(), fov: this.camCur.fov, moved: false };
    if (stop.spot !== this.spot || (this.cat && this.cat.name !== stop.anim && stop.anim === 'sit')) { this.push.moved = true; this.placeCat(stop.spot, stop.anim); }
    else if (this.cat && !this.busy && this.cat.name !== stop.anim) this.cat.play(stop.anim, { fade: .5 });
    if (stop.spot === 'poker') this.hideCards();
    return true;
  }
  pushing() { return !!this.push; }
  inIntro() { return !!(this.act && this.act.s === INTRO); }
  pushBy(v) { if (this.push) this.push.kT = Math.min(1, this.push.kT + v); }
  pushNext(v) {
    if (this.push) { this.pushBy(v); return true; }
    if (this.queued) return true;
    const A = this.act; if (!A || this.station !== 'home' || this.camK < 1) return false;
    if (A.s === INTRO) {
      if (A.t < INTRO_Q.leave) { this.queued = true; this.qStop = INTRO_Q; this.timeScale = 2.4; return true; }
      if (!this.startPushTo(STOP0, 1.7)) return false; this.pushBy(v); return true;
    }
    if (this.fightSeen) return false;
    const cur = STOPS.find(s => A.t >= s.cut && A.t < s.leave);
    if (cur) { this.queued = true; this.qStop = cur; this.timeScale = 2.4; return true; }
    const next = STOPS.find(s => s.cut > A.t + .1); if (!next || !this.startPushTo(next, 1.4)) return false;
    this.pushBy(v); return true;
  }
  runScript(dt) {
    const A = this.act; if (!A) return;
    // fast-forwarding a beat after a scroll: never run past its end, the next beat starts with a push
    A.t = this.queued && this.qStop ? Math.min(A.t + dt, this.qStop.leave) : A.t + dt;
    while (A.i < A.s.length && A.s[A.i][0] <= A.t) {
      const [, k, a, b] = A.s[A.i++];
      if (k === 'cut') this.cut(a);
      else if (k === 'spot') { if (this.spot !== a) this.placeCat(a, b, !!(this.cat && this.cat.root.visible)); else if (this.cat && this.cat.name !== b && !this.busy) this.cat.play(b, { fade: .5 }); }
      else if (k === 'poof') this.placeCat(a, b);
      else if (k === 'anim') { if (this.cat) this.cat.play(a, { fade: .4 }); }
      else if (k === 'push') this.startPushTo(STOP0, 1.7);
      else if (k === 'rain') this.rain();
      else if (k === 'deal') this.deal();
      else if (k === 'reveal') this.reveal();
      else if (k === 'win') this.win();
      else if (k === 'bubble') { if (this.cat && this.onBubble) this.onBubble(a); }
      else if (k === 'loop') { A.t = 0; A.i = 0; this.fightSeen = true; this.hideCards(); }
    }
    if (A.s === SCRIPT && A.t >= STOPS[STOPS.length - 1].leave) this.fightSeen = true;
  }

  /* ---------- per-frame ---------- */
  update(dt, renderMain) {
    const t = this.t += dt;
    SHARED.uTime.value = t;
    for (let i = this.events.length - 1; i >= 0; i--) if (this.events[i].t <= t) { const e = this.events[i]; this.events.splice(i, 1); e.f(); }
    const beat = this.beat, bp = beat - Math.floor(beat), kick = Math.exp(-bp * 4);
    SHARED.uBeat.value = beat;
    // mirror ball + spots
    this.ball.rotation.y += dt * .55; SHARED.uBallRot.value = this.ball.rotation.y; SHARED.uSpots.value = .75 + .25 * kick;
    this.halo.material.opacity = .6 + .4 * kick;
    for (const b of this.beams) { const a = t * .5 + b.ph; b.g.rotation.set(Math.sin(a) * .32 - .28 * Math.sign(b.g.position.z), 0, Math.cos(a * .8) * .32 + .28 * Math.sign(b.g.position.x)); b.m.material.uniforms.uK.value = .5 + .5 * kick; }
    const lz = Math.floor(beat / 16) % 2 === 1 || this.station === 'memes';
    this.lasers.visible = lz;
    if (lz) this.laserBeams.forEach((m, i) => { const fan = (i - 4) * .14 + Math.sin(t * 1.3 + i * .2) * .35; m.rotation.set(-.08 - .12 * Math.sin(t * .9 + i), fan, 0); m.material.opacity = .35 + .35 * kick; });
    for (const p of this.platters) p.rotation.y += dt * 3.5;
    for (const c of this.cones) { const s = 1 + kick * .06; c.c.scale.setScalar(s); c.rr.material.color.setRGB(3 * (.6 + .4 * kick), .6, 2.4 * (.6 + .4 * kick)); }
    this.leds.material.opacity = .7 + .3 * Math.sin(t * 2.3);
    // moving coloured lights
    this.pinkL.position.set(Math.cos(t * .6) * 4, 3.4, Math.sin(t * .6) * 3.5); this.pinkL.intensity = 9 + 7 * kick;
    this.cyanL.position.set(Math.cos(t * .6 + 3.1) * 4, 3.0, Math.sin(t * .6 + 3.1) * 3.5); this.cyanL.intensity = 8 + 5 * kick;
    this.cashSign.material.opacity = (Math.sin(t * 7) > -.92) ? 1 : .35;
    // key light follows the cat
    if (this.cat) {
      const cp = this.cat.root.position; this.key.target.position.set(cp.x, cp.y + 1, cp.z);
      const sp = this.spot === 'floor' ? [0, 5.2, 3.6] : this.spot === 'poker' ? [3.9, 4.6, 3.8] : this.spot === 'window' ? [5.6, 4.4, -.6] : [-4.6, 4.6, -3.4];
      this.key.position.set(...sp);
      this.cat.root.rotation.y = this.catYawT;
      // the cash fountain while he makes it rain
      if (this.fountain > 0) {
        this.fountain -= dt; this.fAcc = (this.fAcc || 0) + dt * 34;
        while (this.fAcc > 1) { this.fAcc -= 1; const left = Math.random() < .5; this.cat.handPos(_u, left); this.money.bill(_u, _v.set(rand(-1.4, 1.4), rand(2.2, 4.4), rand(-1.4, 1.4))); if (Math.random() < .4) this.money.sparkle(_u, _v.set(rand(-1, 1), rand(1, 2), rand(-1, 1)), rand(.08, .16), .6); this.cash += 100; }
      }
      this.cat.update(dt);
    }
    // cards: deal slide + flip
    for (const c of this.cards) {
      if (!c.visible) continue; const u = c.userData;
      if (u.deal < 1) { u.deal = Math.min(1, u.deal + dt * 3); const k = smooth(clamp(u.deal, 0, 1)); c.position.x = lerp(-.2, .95, k); c.position.y = .8 + Math.sin(k * Math.PI) * .05; }
      if (u.flipT > u.flip) { u.flip = Math.min(1, u.flip + dt * 4); c.rotation.z = Math.PI * (1 - smooth(u.flip)); c.position.y = .8 + Math.sin(u.flip * Math.PI) * .07; }
    }
    this.money.update(dt, this.cam);
    // director
    const pu = this.push;
    if (pu) {
      pu.kT = Math.min(1, pu.kT + dt / pu.dur); pu.k = damp(pu.k, pu.kT, 6, dt);
      if (pu.kT >= 1 && pu.k > .996) {
        this.push = null; const A = this.act, st = pu.stop; A.s = SCRIPT; A.t = st.at;
        A.i = SCRIPT.findIndex(e => e[0] >= st.at); if (A.i < 0) A.i = SCRIPT.length;
        while (SCRIPT[A.i] && SCRIPT[A.i][0] === st.at && SCRIPT[A.i][1] === 'cut') A.i++;
        this.smoothCut = true; this.cut(pu.shot);
      }
    } else if (this.queued) {
      const A = this.act;
      if (!A || this.station !== 'home' || (A.s !== SCRIPT && this.qStop !== INTRO_Q)) { this.queued = false; this.qStop = null; this.timeScale = 1; }
      else if (!this.qStop || A.t >= this.qStop.leave - 1e-4) {
        this.queued = false; this.timeScale = 1; const q = this.qStop; this.qStop = null;
        const next = q === INTRO_Q ? STOP0 : STOPS[STOPS.indexOf(q) + 1];
        if (next && this.startPushTo(next, q === INTRO_Q ? 1.7 : 1.4)) this.pushBy(.1); else { this.fightSeen = true; this.onExit && this.onExit(); }
      }
    }
    if (this.station === 'home' && this.act && !this.push) this.runScript(dt);
    this.cutGlitch = Math.max(0, this.cutGlitch - dt);
    if (renderMain) this.updateCam(dt);
  }
  shotPose(name, P, L, wide, T) {
    const sh = SHOTS[name]; P.set(...sh.p); L.set(...sh.l);
    if (sh.d) { const k = Math.min(T, 6); P.x += sh.d[0] * k; P.y += sh.d[1] * k; P.z += sh.d[2] * k; }
    if (sh.spin) { const a = T * sh.spin, x = P.x - L.x, z = P.z - L.z; P.x = L.x + x * Math.cos(a) - z * Math.sin(a); P.z = L.z + x * Math.sin(a) + z * Math.cos(a); }
    if (!wide) { _u.subVectors(P, L).multiplyScalar(1.12); P.copy(L).add(_u); }
  }
  updateCam(dt) {
    const cam = this.cam, c = this.camCur, wide = cam.aspect > 1.05, P = _cp, L = _cl;
    if (this.act && this.station === 'home' && this.camK >= 1 && this.cat) {
      this.shotT += dt; this.shotPose(this.shot, P, L, wide, this.shotT);
      let fov = SHOTS[this.shot].fov;
      const pu = this.push;
      if (pu) {
        const e = ease(pu.k); this.shotPose(pu.shot, _pP, _pL, wide, 0);
        const lift = Math.min(1.6, pu.p.distanceTo(_pP) * .12);
        bezier3(P, pu.p, _pP, e, lift); L.lerpVectors(pu.l, _pL, e); fov = lerp(pu.fov, SHOTS[pu.shot].fov, e);
      }
      c.p.copy(P); c.l.copy(L); c.fov = fov; c.off = 0; c.offY = 0;
    } else {
      if (this.camK < 1) {
        this.camK = Math.min(1, this.camK + dt / this.camDur); const k = ease(this.camK), f = this.camFrom, to = KEYS[this.camTo];
        const lift = Math.min(1.8, f.p.distanceTo(_v.set(...to.p)) * .14);
        bezier3(c.p, f.p, _v.set(...to.p), k, lift); c.l.lerpVectors(f.l, _w.set(...to.l), k); c.fov = lerp(f.fov, to.fov, k); c.off = lerp(f.off, to.off, k); c.offY = lerp(f.offY, to.offY, k);
      }
      const tt = this.t;
      P.copy(c.p); L.copy(c.l); P.x += Math.sin(tt * .5) * .08; P.y += Math.sin(tt * .8) * .04;
      if (!wide) { _u.subVectors(P, L).multiplyScalar(1.15); P.copy(L).add(_u); }
    }
    cam.position.copy(P); cam.lookAt(L);
    const asp = cam.aspect, ox = wide ? c.off : 0, oy = wide ? 0 : c.offY, fv = wide ? c.fov : c.fov * 1.3;
    if (cam.fov !== fv || this._ox !== ox || this._oy !== oy || this._asp !== asp) {
      cam.fov = fv; this._ox = ox; this._oy = oy; this._asp = asp;
      if (ox || oy) cam.setViewOffset(1000 * asp, 1000, ox * 1000 * asp * .5, -oy * 1000 * .5, 1000 * asp, 1000); else cam.clearViewOffset();
      cam.updateProjectionMatrix();
    }
  }
}
