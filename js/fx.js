// Rendering helpers for the glossy Y2K look: canvas textures, shader add-ons, and the post pipeline
// (bloom, 4-point star glare, fisheye lens, chromatic fringes, grade, grain).
import * as THREE from 'three';

export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = t => t * t * (3 - 2 * t);
export const ease = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
// Half-float render targets overflow to Inf on razor-sharp highlights (a point light on smooth chrome), and one Inf
// pixel becomes NaN under blending. Cap the direct specular terms and the final colour of every built-in material.
THREE.ShaderChunk.lights_fragment_end += `
reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(10.));
#ifdef USE_CLEARCOAT
clearcoatSpecularDirect = min(clearcoatSpecularDirect, vec3(10.));
#endif
#ifdef USE_SHEEN
sheenSpecularDirect = min(sheenSpecularDirect, vec3(10.));
#endif
`;
THREE.ShaderChunk.opaque_fragment = 'outgoingLight = clamp(outgoingLight, 0., 64.);\n' + THREE.ShaderChunk.opaque_fragment;
export const PAL = { pink: 0xff3fd2, hot: 0xff1f8e, cyan: 0x38e8ff, violet: 0x9b4dff, gold: 0xffc94a, mint: 0x6dffb5 };

/* ---------- canvas textures ---------- */
export function ctex(w, h, draw, { repeat = false, srgb = true, mips = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h, c);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (!mips) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4; t.userData.canvas = c;
  return t;
}
const noise = (g, w, h, a, col = '#000', alpha = .25) => { g.fillStyle = col; for (let i = 0; i < w * h * a; i++) { g.globalAlpha = Math.random() * alpha; g.fillRect(Math.random() * w | 0, Math.random() * h | 0, 1, 1); } g.globalAlpha = 1; };
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

// a neon sign: glowing tube lettering on a transparent canvas (used with additive blending)
export function neonTex(text, { w = 1024, h = 256, color = '#ff4fd8', font = '400 150px Audiowide, sans-serif', tilt = 0 } = {}) {
  return ctex(w, h, (g) => {
    g.translate(w / 2, h / 2); g.rotate(tilt); g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const [blur, a, lw] of [[40, .55, 14], [18, .8, 9], [6, 1, 5]]) { g.shadowColor = color; g.shadowBlur = blur; g.strokeStyle = color; g.globalAlpha = a; g.lineWidth = lw; g.strokeText(text, 0, 0); }
    g.shadowBlur = 0; g.globalAlpha = 1; g.lineWidth = 2.2; g.strokeStyle = '#fff'; g.strokeText(text, 0, 0);
  }, { mips: false });
}

export const TEX = {};
export function makeTextures(A) {
  TEX.glow = ctex(64, 64, (g, w) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(.22, 'rgba(255,255,255,.75)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); }, { mips: false });
  // four-point Y2K sparkle
  TEX.star = ctex(128, 128, (g) => {
    g.translate(64, 64);
    const ray = (len, wid) => { const gr = g.createLinearGradient(0, 0, len, 0); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(0, -wid); g.quadraticCurveTo(len * .25, -wid * .25, len, 0); g.quadraticCurveTo(len * .25, wid * .25, 0, wid); g.fill(); };
    for (let i = 0; i < 4; i++) { g.save(); g.rotate(i * Math.PI / 2); ray(62, 7); g.restore(); }
    for (let i = 0; i < 4; i++) { g.save(); g.rotate(Math.PI / 4 + i * Math.PI / 2); g.globalAlpha = .5; ray(26, 3); g.restore(); }
    g.globalAlpha = 1; const r = g.createRadialGradient(0, 0, 0, 0, 0, 16); r.addColorStop(0, '#fff'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(-16, -16, 32, 32);
  }, { mips: false });
  TEX.puff = ctex(128, 128, (g) => { for (let i = 0; i < 14; i++) { const x = rand(40, 88), y = rand(40, 88), rr0 = rand(14, 30); const r = g.createRadialGradient(x, y, 0, x, y, rr0); r.addColorStop(0, 'rgba(255,255,255,.7)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.beginPath(); g.arc(x, y, rr0, 0, 7); g.fill(); } }, { mips: false });
  TEX.ring = ctex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 40, 64, 64, 62); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(.6, 'rgba(255,255,255,.9)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }, { mips: false });
  // the project's banknote (generated art) for flying cash and stacks
  TEX.bill = A.bill; A.bill.colorSpace = THREE.SRGBColorSpace; A.bill.anisotropy = 4;
  const bi = A.bill.image;
  TEX.cashTop = ctex(256, 128, (g) => { g.drawImage(bi, 0, 0, 256, 107); g.drawImage(bi, 0, 0, bi.width, bi.height * .2, 0, 107, 256, 21); g.fillStyle = '#efe3c2'; g.fillRect(112, 0, 32, 128); g.fillStyle = '#c9a85a'; g.fillRect(112, 0, 2, 128); g.fillRect(142, 0, 2, 128); g.font = '900 13px Nunito, sans-serif'; g.fillStyle = '#7a5a18'; g.save(); g.translate(128, 64); g.rotate(Math.PI / 2); g.textAlign = 'center'; g.fillText('$10,000', 0, 5); g.restore(); });
  TEX.cashSide = ctex(128, 32, (g) => { for (let y = 0; y < 32; y += 2) { g.fillStyle = y % 4 ? '#dfeedd' : '#86b98c'; g.fillRect(0, y, 128, 2); } g.fillStyle = '#efe3c2'; g.fillRect(56, 0, 16, 32); noise(g, 128, 32, .4, '#2a4a2a', .2); });
  // poker chips
  TEX.chips = ['#ff2d8a', '#2b2b38', '#38c8ff', '#ffd34a'].map(c => ctex(128, 128, (g) => {
    g.fillStyle = c; g.beginPath(); g.arc(64, 64, 63, 0, 7); g.fill();
    g.fillStyle = '#fff'; for (let i = 0; i < 8; i++) { g.save(); g.translate(64, 64); g.rotate(i * Math.PI / 4); g.fillRect(-7, -63, 14, 18); g.restore(); }
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 3; g.setLineDash([6, 5]); g.beginPath(); g.arc(64, 64, 38, 0, 7); g.stroke(); g.setLineDash([]);
    g.fillStyle = 'rgba(255,255,255,.92)'; g.font = '900 30px Nunito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', 64, 66);
  }));
  TEX.chipEdge = TEX.chips.map(t => ctex(64, 8, (g) => { g.drawImage(t.userData.canvas, 0, 60, 128, 8, 0, 0, 64, 8); for (let x = 0; x < 64; x += 16) { g.fillStyle = '#fff'; g.fillRect(x, 0, 6, 8); } }, { repeat: true }));
  TEX.felt = ctex(512, 256, (g, w, h) => {
    const r = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * .55); r.addColorStop(0, '#1fb06a'); r.addColorStop(1, '#0a5a34'); g.fillStyle = r; g.fillRect(0, 0, w, h);
    noise(g, w, h, 1.2, '#04210f', .3); noise(g, w, h, .6, '#7dffb8', .08);
    g.strokeStyle = 'rgba(255,215,110,.75)'; g.lineWidth = 3; g.beginPath(); g.ellipse(w / 2, h / 2, w * .36, h * .3, 0, 0, 7); g.stroke();
    g.font = '400 30px Audiowide, sans-serif'; g.fillStyle = 'rgba(255,225,140,.55)'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('MONEY MAXXING', w / 2, h / 2);
  });
  // playing cards: a royal flush in hearts, and the back
  const card = (label) => ctex(128, 180, (g, w, h) => {
    g.fillStyle = '#fbf7ff'; rr(g, 2, 2, w - 4, h - 4, 12); g.fill(); g.strokeStyle = '#d9c9ef'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#e8155c'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 30px Nunito, sans-serif'; g.fillText(label, 22, 24); g.save(); g.translate(w - 22, h - 24); g.rotate(Math.PI); g.fillText(label, 0, 0); g.restore();
    g.font = '400 78px serif'; g.fillText('♥', w / 2, h / 2 + 4);
  });
  TEX.cards = ['10', 'J', 'Q', 'K', 'A'].map(card);
  TEX.cardBack = ctex(128, 180, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#ff3fd2'); gr.addColorStop(1, '#7b2cff'); g.fillStyle = gr; rr(g, 2, 2, w - 4, h - 4, 12); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 3; rr(g, 10, 10, w - 20, h - 20, 8); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.85)'; g.font = '400 34px Audiowide, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', w / 2, h / 2);
  });
  // dark glossy marble for the club floor
  TEX.marble = ctex(512, 512, (g, w, h) => {
    g.fillStyle = '#120a1c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(${rand(150, 255) | 0},${rand(90, 160) | 0},255,${rand(.04, .14)})`; g.lineWidth = rand(.6, 2.4); g.beginPath(); let x = rand(0, w), y = rand(0, h); g.moveTo(x, y); for (let k = 0; k < 9; k++) { x += rand(-60, 60); y += rand(-60, 60); g.lineTo(x, y); } g.stroke(); }
    noise(g, w, h, .5, '#ffffff', .05);
  }, { repeat: true });
  TEX.velvet = ctex(256, 256, (g, w, h) => {
    g.fillStyle = '#2a0b3d'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 2) { const v = .5 + .5 * Math.sin(x / w * Math.PI * 8); g.fillStyle = `rgba(${90 + v * 60 | 0},${20 + v * 20 | 0},${120 + v * 70 | 0},.55)`; g.fillRect(x, 0, 2, h); }
    noise(g, w, h, 1, '#000', .25);
  }, { repeat: true });
  TEX.carpet = ctex(256, 256, (g, w, h) => { g.fillStyle = '#ff5fc8'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { g.fillStyle = Math.random() < .5 ? 'rgba(255,190,240,.5)' : 'rgba(150,20,110,.45)'; g.fillRect(rand(0, w), rand(0, h), 1.5, 1.5); } }, { repeat: true });
  TEX.lacquer = ctex(64, 64, (g) => { g.fillStyle = '#fbf6ff'; g.fillRect(0, 0, 64, 64); noise(g, 64, 64, .3, '#b9a8d0', .1); });
  TEX.chrome = ctex(16, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); [[0, '#ffffff'], [.25, '#9fa7c8'], [.48, '#f4f0ff'], [.52, '#5a5f7e'], [.75, '#d9dcf0'], [1, '#ffffff']].forEach(([o, c]) => gr.addColorStop(o, c)); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  TEX.neonCash = neonTex('CASH ONLY', { color: '#ff4fd8' });
  TEX.neonOpen = neonTex('OPEN 24/7', { color: '#3df0ff', font: '400 120px Audiowide, sans-serif' });
  TEX.neonVip = neonTex('VIP', { w: 512, color: '#ffd34a', font: '400 170px Audiowide, sans-serif' });
  TEX.neonMax = neonTex('MAX IT', { w: 768, color: '#3df0ff', font: '400 150px Audiowide, sans-serif', tilt: -.06 });
  return TEX;
}

/* ---------- shader add-ons ---------- */
export const SHARED = { uTime: { value: 0 }, uBall: { value: new THREE.Vector3(0, 4.3, 0) }, uBallRot: { value: 0 }, uSpots: { value: 0 }, uBeat: { value: 0 } };
const HASH = 'float mmHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }\n';
// mirror-ball light spots, swept round every surface the material is on
export function spotify(mat, k = 1) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev && prev(sh, r);
    Object.assign(sh.uniforms, { uBall: SHARED.uBall, uBallRot: SHARED.uBallRot, uSpots: SHARED.uSpots, uSpotK: { value: k } });
    sh.vertexShader = 'varying vec3 vMmW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvMmW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vMmW; uniform vec3 uBall; uniform float uBallRot, uSpots, uSpotK;\n' + HASH + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec3 d = vMmW - uBall; float dist = length(d); d /= dist; float ca = cos(uBallRot), sa = sin(uBallRot); d.xz = mat2(ca, -sa, sa, ca) * d.xz;
        vec2 g = vec2(atan(d.z, d.x), acos(clamp(d.y, -1., 1.))) * 10.;
        vec2 id = floor(g); vec2 f = fract(g) - .5; float h = mmHash(id);
        float s = smoothstep(.13, .03, length(f)) * step(.6, h);
        vec3 sc = mix(vec3(1., .45, .9), vec3(.45, .9, 1.), fract(h * 7.31));
        totalEmissiveRadiance += sc * s * uSpots * uSpotK * 2.6 / (1. + dist * dist * .03); }`);
  };
  mat.customProgramCacheKey = () => 'spot' + (prev ? 'p' : '') + mat.type;
  return mat;
}
// tiny glints that twinkle as the view moves: sequins on the suit, glitter on the curtain
export function glitter(mat, { scale = 700, amount = .985, color = new THREE.Color(1, .82, .9), mask = 'red', boost = 3 } = {}) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev && prev(sh, r);
    sh.uniforms.uTime = SHARED.uTime; sh.uniforms.uGlC = { value: color };
    const uvv = sh.fragmentShader.includes('vMapUv') ? 'vMapUv' : 'vMmUv';
    if (uvv === 'vMmUv') { sh.vertexShader = 'varying vec2 vMmUv;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvMmUv = uv;'); sh.fragmentShader = 'varying vec2 vMmUv;\n' + sh.fragmentShader; }
    const m = mask === 'red' ? 'smoothstep(.12, .3, diffuseColor.r - max(diffuseColor.g, diffuseColor.b))' : '1.';
    sh.fragmentShader = 'uniform float uTime; uniform vec3 uGlC;\n' + (sh.fragmentShader.includes('mmHash') ? '' : HASH) + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec2 sc = ${uvv} * ${scale.toFixed(1)}; vec2 id = floor(sc); float h = mmHash(id);
        float ph = fract(h * 91.7 + uTime * (.25 + h * .5) + dot(vViewPosition, vec3(.31, .47, .23)) * .9);
        float tw = smoothstep(${amount.toFixed(4)}, 1., ph) * smoothstep(.5, .1, length(fract(sc) - .5));
        totalEmissiveRadiance += uGlC * tw * ${m} * ${boost.toFixed(2)}; }`);
  };
  mat.customProgramCacheKey = () => 'gl' + scale + mask + (prev ? 'p' : '');
  return mat;
}

/* ---------- environment for glossy reflections ---------- */
export function clubEnv(renderer, { warm = false } = {}) {
  const s = new THREE.Scene();
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { uWarm: { value: warm ? 1 : 0 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 vD; uniform float uWarm;
      void main(){ vec3 d = normalize(vD); float y = d.y; float a = atan(d.z, d.x);
        vec3 c = mix(vec3(.05, .01, .09), vec3(.16, .04, .26), smoothstep(-.6, .5, y));
        c += vec3(1.1, .25, .9) * smoothstep(.06, .0, abs(y - .08)) * (.6 + .4 * sin(a * 3.));
        c += vec3(.2, 1., 1.4) * pow(max(1e-4, sin(a * 2. + 1.)), 18.) * smoothstep(.5, .1, abs(y - .25));
        c += vec3(1.5) * smoothstep(.9, .97, y);
        c += vec3(1.4, .9, .3) * uWarm * pow(max(1e-4, cos(a - .8)), 12.) * smoothstep(.6, .0, abs(y - .2));
        c += vec3(2., 1.6, 2.2) * pow(max(1e-4, cos(a + 2.2)), 60.) * smoothstep(.4, .0, abs(y - .45));
        gl_FragColor = vec4(c, 1.); }` });
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), m));
  const pm = new THREE.PMREMGenerator(renderer); const rt = pm.fromScene(s, .02); pm.dispose(); m.dispose();
  return rt.texture;
}

/* ---------- post: scene -> bloom (two sizes) + star glare -> lens composite ---------- */
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
// guard against NaN / Inf pixels from the scene (one bad pixel would spread through the blur and the frame history)
const SAFE = 'vec3 safe(vec3 c){ bvec3 n = isnan(c); if (n.x || n.y || n.z) return vec3(0.); return min(c, vec3(60.)); }\n';
export class Post {
  constructor(renderer, { msaa = 0 } = {}) {
    this.r = renderer;
    const hf = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
    this.hf = hf;
    const mk = (depth, samples = 0) => new THREE.WebGLRenderTarget(4, 4, hf ? { depthBuffer: depth, type: THREE.HalfFloatType, samples } : { depthBuffer: depth, samples });
    this.rtScene = mk(true, msaa);
    this.b4a = mk(false); this.b4b = mk(false); this.b8a = mk(false); this.b8b = mk(false); this.g4a = mk(false); this.g4b = mk(false); this.gH = mk(false); this.gV = mk(false);
    this.hist = [new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }), new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false })]; this.hi = 0;
    this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const sm = (frag, u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: frag, depthTest: false, depthWrite: false });
    this.mBright = sm(SAFE + 'uniform sampler2D tSrc; uniform float uThr, uSoft; uniform vec2 uTx; varying vec2 vUv; void main(){ vec3 c = (safe(texture2D(tSrc, vUv + uTx * vec2(-1.,-1.)).rgb) + safe(texture2D(tSrc, vUv + uTx * vec2(1.,-1.)).rgb) + safe(texture2D(tSrc, vUv + uTx * vec2(-1.,1.)).rgb) + safe(texture2D(tSrc, vUv + uTx).rgb)) * .25; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(uThr, uThr + uSoft, l), 1.); }',
      { tSrc: { value: null }, uThr: { value: .85 }, uSoft: { value: .9 }, uTx: { value: new THREE.Vector2() } });
    this.mBlur = sm('uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv; void main(){ vec3 c = texture2D(tSrc, vUv).rgb * .227; c += (texture2D(tSrc, vUv + uDir * 1.385).rgb + texture2D(tSrc, vUv - uDir * 1.385).rgb) * .316; c += (texture2D(tSrc, vUv + uDir * 3.231).rgb + texture2D(tSrc, vUv - uDir * 3.231).rgb) * .07; gl_FragColor = vec4(c, 1.); }',
      { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } });
    this.mStreak = sm(`uniform sampler2D tSrc; uniform vec2 uDir; uniform float uB, uA; varying vec2 vUv;
      void main(){ vec3 c = texture2D(tSrc, vUv).rgb; float ws = 1.;
        for (int s = 1; s < 4; s++) { float fs = float(s); float w = pow(uA, uB * fs); c += w * (texture2D(tSrc, vUv + uDir * uB * fs).rgb + texture2D(tSrc, vUv - uDir * uB * fs).rgb); ws += 2. * w; }
        gl_FragColor = vec4(c / ws * 1.6, 1.); }`, { tSrc: { value: null }, uDir: { value: new THREE.Vector2() }, uB: { value: 1 }, uA: { value: .9 } });
    this.mComp = sm(SAFE + `uniform sampler2D tScene, tB4, tB8, tGH, tGV, tPrev; uniform float uTime, uGhost, uGlitch, uBloom, uGlare, uFade, uWhite, uFish, uAspect, uExpo, uCA, uVig, uGrain, uDbg;
      varying vec2 vUv;
      float h1(float n){ return fract(sin(n) * 43758.5453); }
      float h2(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      vec3 aces(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
      vec3 toSRGB(vec3 c){ c = max(c, 1e-6); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
      void main(){
        vec2 uv0 = vUv;
        if (uGlitch > .001) { float row = floor(uv0.y * 48.); float n = h1(row * 12.99 + floor(uTime * 24.) * 7.7); if (n > 1. - uGlitch * .7) uv0.x += (h1(row + uTime) - .5) * .2 * uGlitch; }
        // fisheye: barrel distortion, zoomed so the frame stays filled
        vec2 p = uv0 - .5; p.x *= uAspect; float r2 = dot(p, p);
        vec2 q = p * (1. + uFish * r2) / (1. + uFish * (.25 * uAspect * uAspect + .25) * .72);
        q.x /= uAspect; vec2 uv = q + .5;
        float ca = uCA * (.35 + r2 * 2.2) + uGlitch * .01;
        vec2 dir = q * ca;
        vec3 raw = vec3(texture2D(tScene, uv + dir).r, texture2D(tScene, uv).g, texture2D(tScene, uv - dir).b);
        if (uDbg > .5) { bvec3 nn = isnan(raw); bvec3 ii = isinf(raw); if (nn.x || nn.y || nn.z) { gl_FragColor = vec4(0., 1., 0., 1.); return; } if (ii.x || ii.y || ii.z) { gl_FragColor = vec4(0., 0., 1., 1.); return; } }
        vec3 c = safe(raw);
        vec3 bl = safe(texture2D(tB4, uv).rgb * .8 + texture2D(tB8, uv).rgb * 1.1);
        vec3 gl = safe(texture2D(tGH, uv).rgb + texture2D(tGV, uv).rgb);
        c += bl * uBloom + gl * uGlare;
        c = aces(c * uExpo);
        c = toSRGB(c);
        // grade: violet lift in the shadows, a little extra colour
        c += vec3(.03, .0, .055) * (1. - c);
        float l = dot(c, vec3(.299, .587, .114)); c = mix(vec3(l), c, 1.12);
        // lens frame: rounded-rectangle vignette like an old fisheye camcorder
        vec2 e = max(abs(vUv - .5) * 2., 1e-3); float sq = pow(pow(e.x, 5.) + pow(e.y, 5.), .2);
        c *= mix(1., smoothstep(1.12, .7, sq), uVig) * (1. - r2 * .18);
        c = mix(c, texture2D(tPrev, vUv).rgb, uGhost);
        c += (h2(vUv * 913.7 + fract(uTime) * 71.) - .5) * uGrain;
        c = mix(c, vec3(0.), uFade); c = mix(c, vec3(1.), uWhite);
        gl_FragColor = vec4(clamp(c, 0., 1.), 1.);
      }`, { tScene: { value: null }, tB4: { value: null }, tB8: { value: null }, tGH: { value: null }, tGV: { value: null }, tPrev: { value: null },
      uTime: { value: 0 }, uGhost: { value: .1 }, uGlitch: { value: 0 }, uBloom: { value: .55 }, uGlare: { value: .3 }, uFade: { value: 0 }, uWhite: { value: 0 },
      uFish: { value: .2 }, uAspect: { value: 1 }, uExpo: { value: .9 }, uDbg: { value: 0 }, uCA: { value: .0035 }, uVig: { value: 1 }, uGrain: { value: .045 } });
    this.mCopy = sm('uniform sampler2D tSrc; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tSrc, vUv); }', { tSrc: { value: null } });
    this.U = this.mComp.uniforms; this.thr = 1.3; this.soft = 1.4; this.gthr = 4.2;
  }
  setSize(w, h) {
    this.w = w; this.h = h; this.rtScene.setSize(w, h); this.hist[0].setSize(w, h); this.hist[1].setSize(w, h);
    const w4 = Math.max(2, w >> 2), h4 = Math.max(2, h >> 2), w8 = Math.max(2, w >> 3), h8 = Math.max(2, h >> 3);
    for (const t of [this.b4a, this.b4b, this.g4a, this.g4b, this.gH, this.gV]) t.setSize(w4, h4);
    this.b8a.setSize(w8, h8); this.b8b.setSize(w8, h8);
    this.w4 = w4; this.h4 = h4; this.w8 = w8; this.h8 = h8; this.U.uAspect.value = w / h;
  }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  blur(src, tmp, dst, w, h) {
    const B = this.mBlur.uniforms; B.tSrc.value = src.texture; B.uDir.value.set(1 / w, 0); this.pass(this.mBlur, tmp);
    B.tSrc.value = tmp.texture; B.uDir.value.set(0, 1 / h); this.pass(this.mBlur, dst);
  }
  streak(src, a, b, out, dx, dy) {
    const S = this.mStreak.uniforms; let from = src;
    [1, 4, 16].forEach((B, i) => { const to = i === 2 ? out : (i === 0 ? a : b); S.tSrc.value = from.texture; S.uDir.value.set(dx / this.w4, dy / this.h4); S.uB.value = B; S.uA.value = .95; this.pass(this.mStreak, to); from = to; });
  }
  render(scene, camera, t) {
    const r = this.r, Bu = this.mBright.uniforms;
    r.setRenderTarget(this.rtScene); r.render(scene, camera);
    // bloom: bright pass at quarter size, blurred, then again at eighth size for the wide halo
    Bu.tSrc.value = this.rtScene.texture; Bu.uTx.value.set(1 / this.w, 1 / this.h); Bu.uThr.value = this.thr; Bu.uSoft.value = this.soft; this.pass(this.mBright, this.b4a);
    this.blur(this.b4a, this.b4b, this.b4a, this.w4, this.h4);
    this.mCopy.uniforms.tSrc.value = this.b4a.texture; this.pass(this.mCopy, this.b8a);
    this.blur(this.b8a, this.b8b, this.b8a, this.w8, this.h8); this.blur(this.b8a, this.b8b, this.b8a, this.w8, this.h8);
    // star glare from only the hottest pixels
    Bu.uThr.value = this.gthr; Bu.uSoft.value = this.gthr * 1.2; this.pass(this.mBright, this.g4a);
    this.streak(this.g4a, this.g4b, this.gV, this.gH, 1, 0);
    this.streak(this.g4a, this.g4b, this.b4b, this.gV, 0, 1);
    const cur = this.hist[this.hi], prev = this.hist[1 - this.hi], U = this.U;
    U.tScene.value = this.rtScene.texture; U.tB4.value = this.b4a.texture; U.tB8.value = this.b8a.texture; U.tGH.value = this.gH.texture; U.tGV.value = this.gV.texture; U.tPrev.value = prev.texture; U.uTime.value = t;
    this.pass(this.mComp, cur);
    this.mCopy.uniforms.tSrc.value = cur.texture; this.pass(this.mCopy, null);
    this.hi = 1 - this.hi;
  }
}
