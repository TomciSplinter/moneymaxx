// MONEY MAXXING — boot, loader, counting-room intro, dive through the money counter, the club sections.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeTextures, Post, clubEnv, clamp, lerp, ease, smooth, rand } from './fx.js';
import { Sound } from './audio.js';
import { Cat } from './cat.js';
import { Room, TRAY } from './room.js';
import { Club } from './club.js';

/* ======== edit these when the links are live ======== */
const CONFIG = {
  ca: '',   // contract address
  x: '',    // e.g. 'https://x.com/yourhandle'
};
const MEMES = [
  { img: 'img/m1.webp', name: 'Make it rain', ask: 'The dance floor is a bank.' },
  { img: 'img/m2.webp', name: 'All in', ask: 'Royal flush, every hand.' },
  { img: 'img/m3.webp', name: 'Limo call', ask: 'Talks on a roll of hundreds.' },
  { img: 'img/m4.webp', name: 'Chart cat', ask: 'Only up. Only green.' },
  { img: 'img/m5.webp', name: 'Jackpot', ask: '777 on the first pull.' },
  { img: 'img/m6.webp', name: 'Hot tub', ask: 'Cash floats, apparently.' },
];
const STATIONS = ['home', 'about', 'memes'];
// 3D models: the local assets/ folder first, then optional hosted copies
const MODELS = { cat: '/_blob/ee04d7de301eb6883df529a9a65c124d', counter: '/_blob/5493a38d0ae71dcf625e1af42c773b80', slot: '/_blob/71fcf97c7376bd056572e11781ca312b', sofa: '/_blob/d81bdd5249c2fa9dc81f0bba4faaedbf', case: '/_blob/4604f214182da8c24a0145ad89bd93a3' };

const $ = s => document.querySelector(s);
const gate = $('#gate'), pfill = $('#pfill'), psub = $('#psub'), prog = $('#prog');
const ui = $('#ui'), navBtns = [...document.querySelectorAll('nav button')], about = $('#about'), gal = $('#gal');
const skipBtn = $('#skip'), enterBtn = $('#enter'), flashEl = $('#flash'), cashEl = $('#cash'), sndBtn = $('#snd'), tapme = $('#tapme');
const bubbleEl = $('#bubble'), toastEl = $('#toast'), toastT = $('#toastT'), toastS = $('#toastS');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
const sound = new Sound(); sound.preload();

/* ---------- loader ---------- */
function setProgress(p) { const k = Math.round(clamp(p, 0, 1) * 100); pfill.style.width = k + '%'; psub.textContent = 'Counting cash · ' + k + '%'; prog.textContent = 'Loading ' + k + '%'; }
for (let i = 0; i < 9; i++) { const s = document.createElement('i'); s.className = 'spk'; s.style.left = rand(6, 92) + '%'; s.style.top = rand(8, 90) + '%'; s.style.animationDelay = rand(0, 2.4) + 's'; s.style.transform = 'scale(' + rand(.5, 1.2) + ')'; gate.appendChild(s); }

/* ---------- static UI: links, CA, gems, sound ---------- */
const X_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.9 2H22l-6.8 7.8L23 22h-6.2l-4.9-6.4L6.3 22H3.2l7.3-8.3L1 2h6.3l4.4 5.9zm-1.1 18h1.7L6.3 3.9H4.5z"/></svg>';
const links = $('#links');
{
  const url = CONFIG.x; const el = document.createElement(url ? 'a' : 'span'); el.className = 'gb lk'; el.innerHTML = X_SVG;
  if (url) { el.href = url; el.target = '_blank'; el.rel = 'noopener'; el.setAttribute('aria-label', 'Money Maxxing on X'); }
  else { el.setAttribute('aria-disabled', 'true'); el.setAttribute('aria-label', 'X: coming soon'); el.title = 'X: coming soon'; }
  links.appendChild(el);
}
if (CONFIG.ca) {
  const ca = $('#ca'); ca.textContent = ''; const code = document.createElement('code'); code.textContent = CONFIG.ca.length > 16 ? CONFIG.ca.slice(0, 6) + '…' + CONFIG.ca.slice(-4) : CONFIG.ca; code.title = CONFIG.ca;
  const b = document.createElement('button'); b.className = 'gb'; b.type = 'button'; b.textContent = 'Copy';
  b.onclick = () => { navigator.clipboard.writeText(CONFIG.ca).then(() => { b.textContent = 'Copied'; setTimeout(() => b.textContent = 'Copy', 1400); }, () => { code.textContent = CONFIG.ca; }); };
  ca.append(code, b);
}
$('#gems').innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="#9ff6ff" d="M4 2h8l3 4-7 8-7-8z"/><path fill="#fff" d="M4 2h8l-2 4H6z" opacity=".75"/></svg>'.repeat(5);
function syncSnd() { sndBtn.setAttribute('aria-pressed', String(!sound.muted)); sndBtn.setAttribute('aria-label', sound.muted ? 'Sound off' : 'Sound on'); }
syncSnd(); sndBtn.onclick = () => {
  if (performance.now() - unlockedAt < 800 && !sound.muted) return; // the tap that switched sound on shouldn't also mute it
  sound.init(); sound.setMuted(!sound.muted); sound.resume(); syncSnd();
};

/* ---------- three ---------- */
let renderer, post, room, club, cat, ready = false;
const canvas = $('#gl');
function fail(e) { console.error(e); psub.textContent = 'Oops'; $('#err').style.display = 'block'; $('.pbar').style.display = 'none'; }
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1); renderer.outputColorSpace = THREE.SRGBColorSpace;
} catch (e) { fail(e); }

async function load() {
  const fonts = Promise.race([Promise.all(['400 20px Audiowide', '900 20px Nunito'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 2500))]).catch(() => { });
  const files = ['cat', 'counter', 'slot', 'sofa', 'case'], imgs = { bill: 'img/bill.webp', skyline: 'img/skyline.webp', logo: 'img/logo.webp' };
  const total = files.length + Object.keys(imgs).length + MEMES.length + 1; let done = 0; const tick = () => setProgress(++done / total * .94);
  const gl = new GLTFLoader(), tl = new THREE.TextureLoader(), A = { posters: [] };
  // load the models' embedded textures as plain <img> (blob: image URLs) instead of fetch() + ImageBitmap,
  // which some sandboxed hosts block
  gl.register(parser => { parser.textureLoader = new THREE.TextureLoader(parser.options.manager); return { name: 'mm_img_textures' }; });
  await Promise.all([
    ...files.map(f => gl.loadAsync('assets/' + f + '.glb').catch(e => MODELS[f] ? gl.loadAsync(MODELS[f]) : Promise.reject(e)).then(g => { A[f] = g; tick(); })),
    ...Object.entries(imgs).map(([k, u]) => tl.loadAsync(u).then(t => { A[k] = t; tick(); })),
    ...MEMES.map((m, i) => tl.loadAsync(m.img.replace('.webp', '_s.webp')).then(t => { t.colorSpace = THREE.SRGBColorSpace; A.posters[i] = t; tick(); })),
    fonts.then(tick),
  ]);
  makeTextures(A);
  A.env = clubEnv(renderer); A.envWarm = clubEnv(renderer, { warm: true });
  const webgl2 = renderer.capabilities.isWebGL2;
  post = new Post(renderer, { msaa: webgl2 && !coarse ? 4 : 0 });
  if (reduce) { post.U.uGhost.value = .05; post.U.uFish.value = .12; }
  club = new Club(A, renderer); club.sfx = sound;
  room = new Room(A);
  cat = new Cat(A.cat);
  cat.addTo(room.scene); cat.root.position.set(0, 0, -.62); cat.play('rub', { fade: 0 });
  club.onBubble = showBubble; club.onToast = showToast;
  resize(); addEventListener('resize', resize);
  // warm up shaders behind the loader
  cat.update(0); club.update(.016, true); room.update(.016, 0);
  renderer.compile(room.scene, room.cam); renderer.compile(club.scene, club.cam);
  post.render(room.scene, room.cam, 0); post.render(club.scene, club.cam, 0);
  setProgress(1); prog.textContent = 'Ready'; ready = true;
  requestAnimationFrame(frame);
  begin();
}
if (renderer) load().catch(fail);

// render size: CSS pixels × device pixel ratio (capped), scaled down automatically on slow devices
let rs = coarse ? .85 : 1, perfAcc = 0, perfN = 0, perfT = 0;
function resize() {
  const pr = Math.min(devicePixelRatio || 1, coarse ? 1.6 : 1.5);
  let w = Math.round(innerWidth * pr * rs), h = Math.round(innerHeight * pr * rs);
  const cap = 2.4e6; if (w * h > cap) { const k = Math.sqrt(cap / (w * h)); w = Math.round(w * k); h = Math.round(h * k); }
  renderer.setSize(w, h, false); post.setSize(w, h); window.__ph = h;
  for (const c of [room.cam, club.cam]) { c.aspect = w / h; c.updateProjectionMatrix(); }
  club._asp = -1;
}
function perf(dt) {
  perfAcc += dt; perfN++; perfT += dt; if (perfT < 2) return;
  const avg = perfAcc / perfN; perfAcc = 0; perfN = 0; perfT = 0;
  if (avg > .026 && rs > .5) { rs = Math.max(.5, rs - .12); resize(); }
  else if (avg < .0135 && rs < 1) { rs = Math.min(1, rs + .06); resize(); }
}

/* ---------- counting-room camera keys ---------- */
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const RK = {
  wide: { p: V(1.3, 1.5, 2.75), l: V(-.05, 1.02, -.35), fov: 44 },
  close: { p: V(1.0, 1.42, 2.2), l: V(0, 1.06, -.4), fov: 42 },
  pov: { p: V(.16, 1.02, 1.1), l: V(TRAY.x, .95, .1), fov: 46 },
  into: { p: V(TRAY.x, .9, .46), l: V(TRAY.x, .87, -1), fov: 84 },
};
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3();
let TUBE = null;
function roomCam(A, B, k, shake = 0, roll = 0) {
  const p = _a.lerpVectors(A.p, B.p, k), l = _b.lerpVectors(A.l, B.l, k); let fov = lerp(A.fov, B.fov, k);
  if (room.cam.aspect < 1) { const pk = A === TUBE ? k : 1; fov *= lerp(1.15, 1.42, pk); p.x = lerp(p.x, .1, .55 * pk); l.x = lerp(l.x, .06, .75 * pk); }
  if (shake) { p.x += rand(-1, 1) * shake; p.y += rand(-1, 1) * shake; }
  room.setCam(p, l, fov, roll);
}

/* ---------- state machine ---------- */
let state = 'gate', T = 0, tS = 0, last = 0, frameN = 0, station = 0, glitch = 0, cardT = 0, autoT = 0, shake = 0;
const ACT = [];
function at(t, f) { ACT.push({ t, f, done: false }); }
function begin() {
  if (!ready || state !== 'gate') return;
  // start in the CRT on the desk, pull back to the room
  room.screen.updateMatrixWorld(true); const sp = room.screen.getWorldPosition(new THREE.Vector3()); _n.set(0, 0, 1).applyQuaternion(room.screen.getWorldQuaternion(new THREE.Quaternion()));
  TUBE = { p: sp.clone().addScaledVector(_n, .11), l: sp.clone(), fov: 34 };
  gate.classList.add('off'); setTimeout(() => gate.style.display = 'none', 800);
  document.body.classList.add('cine'); skipBtn.classList.add('on');
  if (sound.ctx) sound.startMusic('room');
  state = 'tube'; tS = 0; last = performance.now();
}
// browsers only allow sound after a tap, click or key press: the first one anywhere switches it on
let unlockedAt = -1e9;
function unlockAudio() {
  if (sound.ctx) { if (sound.ctx.state !== 'running') sound.resume(); return; }
  if (!sound.init()) return; unlockedAt = performance.now(); sound.setMuted(sound.muted); sound.resume();
  if (state === 'club') { sound.startMusic('club'); sound.startCrowd(); } else sound.startMusic('room');
}
['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'].forEach(ev => addEventListener(ev, unlockAudio, { capture: true, passive: true }));
enterBtn.onclick = () => { if (state === 'room') startAct(); };
skipBtn.onclick = () => { if (state === 'tube' || state === 'room') { flash(1, 80); setTimeout(() => startClub(), 120); } };

function startAct() {
  state = 'act'; tS = 0; enterBtn.classList.remove('on'); skipBtn.classList.remove('on');
  ACT.length = 0; sound.whoosh();
  at(0, () => { sound.counter(true); room.spit = 24; cat.play('cheer', { fade: .2 }); });
  at(1.1, () => { room.spit = 70; shake = .006; });
  at(2.1, () => { sound.scratch(); sound.dive(1.4); sound.setWall('club', 1.4); room.tunnel = 110; shake = .012; });
  at(3.05, () => flash(1, 380));
  at(3.5, () => startClub());
}
function flash(to, ms) { flashEl.style.transition = `opacity ${ms}ms`; flashEl.style.opacity = to; }

function startClub() {
  if (state === 'club') return;
  state = 'club'; tS = 0;
  room.spit = 0; room.tunnel = 0; sound.counter(false);
  club.attachCat(cat); club.onExit = homeDone; club.land(); glitch = .8;
  setTimeout(() => flash(0, 900), 60);
  document.body.classList.remove('cine'); skipBtn.classList.remove('on'); enterBtn.classList.remove('on');
  sound.startMusic('club'); sound.setWall('club', .3); sound.startCrowd();
  setTimeout(() => { ui.classList.add('on'); tapme.classList.add('on'); setTimeout(() => tapme.classList.remove('on'), 6500); }, 1400);
  setStation(0, true);
}

function setStation(i, force) {
  if (state !== 'club') return; i = clamp(i, 0, 2); if (i === station && !force) return;
  station = i;
  navBtns.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
  if (!force) { ui.classList.add('nav-used'); sound.whoosh(); club.setStation(STATIONS[i]); }
  about.classList.remove('on'); about.setAttribute('aria-hidden', 'true'); gal.classList.remove('on'); gal.setAttribute('aria-hidden', 'true'); clearTimeout(cardT); clearTimeout(autoT);
  hideBubble();
  if (i === 1) { cardT = setTimeout(() => { about.classList.add('on'); about.setAttribute('aria-hidden', 'false'); }, 1000); autoT = setTimeout(() => club.tapCat(), 2600); }
  if (i === 2) { cardT = setTimeout(() => { gal.classList.add('on'); gal.setAttribute('aria-hidden', 'false'); }, 1100); }
}
navBtns.forEach((b, k) => b.onclick = () => { sound.blip(); setStation(k); });
// a scroll that was waiting for the last beat to play out goes on to ABOUT
function homeDone() { if (state === 'club' && station === 0) { setStation(1); wLock = performance.now() + 950; } }

/* ---------- speech bubble + big pop text ---------- */
let bubbleT = 0;
function showBubble(text) { bubbleEl.textContent = text; bubbleEl.classList.add('on'); bubbleT = 2.6; sound.blip(); }
function hideBubble() { bubbleEl.classList.remove('on'); bubbleT = 0; }
let toastTO = 0;
function showToast(t, s) { toastT.textContent = t; toastS.textContent = s || ''; toastEl.classList.add('on'); clearTimeout(toastTO); toastTO = setTimeout(() => toastEl.classList.remove('on'), 2300); }

/* ---------- memes: a slot machine ---------- */
const strip = $('#strip'), reelEl = $('#reel'), galCap = $('#galCap'), lever = $('#lever');
let mi = 0, spinning = false;
function face(m) { const d = document.createElement('div'); d.style.backgroundImage = `url("${m.img}")`; return d; }
function caption() { const m = MEMES[mi]; galCap.textContent = ''; const n = document.createElement('span'); n.className = 'n'; n.textContent = `${mi + 1} / ${MEMES.length}`; const b = document.createElement('b'); b.textContent = m.name; galCap.append(n, b, '. ' + m.ask); reelEl.setAttribute('aria-label', m.name + ': ' + m.ask); }
strip.appendChild(face(MEMES[0])); caption();
function spinTo(next, dir = 1) {
  if (spinning) return; spinning = true; sound.reels();
  const seq = [mi]; for (let k = 0; k < 4; k++) seq.push((mi + (k + 1) * (dir > 0 ? 1 : MEMES.length - 1) + (k > 1 ? 2 : 0)) % MEMES.length); seq.push(next);
  strip.textContent = ''; seq.forEach(i => strip.appendChild(face(MEMES[i])));
  strip.style.transition = 'none'; strip.style.transform = 'translateY(0)'; void strip.offsetHeight;
  reelEl.classList.add('spin');
  const dur = reduce ? 1 : 900;
  strip.style.transition = `transform ${dur}ms cubic-bezier(.25,.7,.25,1.06)`; strip.style.transform = `translateY(${-(seq.length - 1) * 100 / seq.length}%)`;
  setTimeout(() => { reelEl.classList.remove('spin'); }, dur * .7);
  setTimeout(() => { mi = next; strip.style.transition = 'none'; strip.textContent = ''; strip.appendChild(face(MEMES[mi])); strip.style.transform = 'translateY(0)'; caption(); sound.ching(); spinning = false; }, dur + 30);
}
function meme(dir) { spinTo((mi + dir + MEMES.length) % MEMES.length, dir); }
$('#galPrev').onclick = () => meme(-1); $('#galNext').onclick = () => meme(1);
lever.onclick = () => { if (spinning) return; lever.classList.add('pull'); setTimeout(() => lever.classList.remove('pull'), 380); let n = mi; while (n === mi) n = Math.random() * MEMES.length | 0; spinTo(n, 1); };
MEMES.forEach(m => { const i = new Image(); i.src = m.img; });

/* ---------- input ---------- */
// On HOME, scrolling down first moves the story on, one scroll gesture (or swipe) = one step;
// when HOME has nothing left, scrolling changes section.
let wAcc = 0, wLock = 0, wLast = 0, wUsed = false;
addEventListener('wheel', e => {
  if (state !== 'club') return; const now = performance.now(), ts = e.timeStamp || now;
  const d = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * innerHeight : e.deltaY;
  if (ts - wLast > 300) wUsed = false; wLast = ts;
  if (d > 0) {
    if (club.pushing()) { club.pushBy(Math.min(.5, d / 700)); wUsed = true; return; }
    if (wUsed) return;
    if (station === 0 && club.pushNext(Math.min(.5, d / 700))) { wUsed = true; wAcc = 0; return; }
  }
  if (now < wLock) { wAcc = 0; return; }
  wAcc += d; if (Math.abs(wAcc) > 45) { setStation(station + Math.sign(wAcc)); wAcc = 0; wLock = now + 950; wUsed = true; }
}, { passive: true });
let ty = 0, tx = 0, tLast = 0, tUsed = false;
addEventListener('touchstart', e => { const p = e.touches[0]; ty = tLast = p.clientY; tx = p.clientX; tUsed = false; }, { passive: true });
addEventListener('touchmove', e => {
  if (state !== 'club' || station !== 0) return; const y = e.touches[0].clientY, d = tLast - y; tLast = y; if (d <= 0) return;
  if (club.pushing()) { club.pushBy(d / (innerHeight * .45)); tUsed = true; }
  else if (!tUsed && ty - y > 24 && club.pushNext(d / (innerHeight * .45))) tUsed = true;
}, { passive: true });
addEventListener('touchend', e => {
  if (state !== 'club') return; const p = e.changedTouches[0], dy = ty - p.clientY, dx = tx - p.clientX;
  if (tUsed) return;
  if (Math.abs(dy) > 50 && Math.abs(dy) > Math.abs(dx) * 1.2) setStation(station + Math.sign(dy));
  else if (station === 2 && Math.abs(dx) > 50 && e.target.closest && e.target.closest('#reel')) meme(dx > 0 ? 1 : -1);
}, { passive: true });
addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && state === 'room' && document.activeElement !== enterBtn) { startAct(); return; }
  if (state !== 'club') return;
  if (['ArrowDown', 'PageDown'].includes(e.key)) { e.preventDefault(); if (station !== 0 || !club.pushNext(.45)) setStation(station + 1); }
  if (['ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); setStation(station - 1); }
  if (station === 2 && e.key === 'ArrowRight') meme(1);
  if (station === 2 && e.key === 'ArrowLeft') meme(-1);
});
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function hitCat(e) { const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, club.cam); return club.catHit(ray.ray); }
let downAt = null;
canvas.addEventListener('pointermove', e => { if (state === 'club') canvas.style.cursor = hitCat(e) ? 'pointer' : ''; });
canvas.addEventListener('pointerdown', e => { downAt = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointerup', e => {
  if (!downAt) return; const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y); downAt = null;
  if (state === 'room' && moved < 12) { startAct(); return; }
  if (state !== 'club') return;
  if (moved < 12 && hitCat(e)) { tapme.classList.remove('on'); club.tapCat(); }
});
document.addEventListener('visibilitychange', () => { if (document.hidden) sound.suspend(); else if (state !== 'gate') sound.resume(); });

/* ---------- frame ---------- */
const fmt = new Intl.NumberFormat('en-US'); let shownCash = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(window.MM_DTMAX || .05, Math.max(0, (now - last) / 1000)); last = now; if (state === 'gate') return;
  T += dt; tS += dt; frameN++; perf(dt);
  glitch = Math.max(0, glitch - dt); shake = Math.max(0, shake - dt * .004);
  if (state === 'club') {
    club.beat = sound.beatNow(T);
    club.update(dt * club.timeScale, true);
    post.U.uGlitch.value = Math.max(glitch, club.cutGlitch * 2);
    // cash counter rolls up toward the real number
    shownCash += (club.cash - shownCash) * Math.min(1, dt * 6); if (Math.abs(club.cash - shownCash) < 1) shownCash = club.cash;
    if (frameN % 3 === 0) cashEl.textContent = fmt.format(Math.round(shownCash));
    if (bubbleT > 0) {
      bubbleT -= dt; if (bubbleT <= 0) hideBubble();
      club.cat.headPos(_c); _c.y += .32; _c.project(club.cam);
      bubbleEl.style.left = ((_c.x * .5 + .5) * innerWidth + 26) + 'px'; bubbleEl.style.top = ((-_c.y * .5 + .5) * innerHeight) + 'px';
    }
    post.render(club.scene, club.cam, T);
    return;
  }
  room.update(dt, T); cat.update(dt);
  post.U.uGlitch.value = glitch;
  if (state === 'tube') {
    const k = ease(clamp((tS - .4) / 4.4, 0, 1)); roomCam(TUBE, RK.wide, k);
    if (tS > 4.8) { state = 'room'; tS = 0; enterBtn.classList.add('on'); }
  } else if (state === 'room') {
    const s = Math.sin(T * .4) * .5 + .5; roomCam(RK.wide, RK.close, s * .18);
  } else if (state === 'act') {
    for (const e of ACT) if (!e.done && tS >= e.t) { e.done = true; e.f(); }
    if (tS < 1.3) roomCam(RK.close, RK.pov, ease(clamp(tS / 1.3, 0, 1)), shake);
    else if (tS < 2.1) roomCam(RK.pov, RK.pov, 0, shake + .002);
    else roomCam(RK.pov, RK.into, smooth(clamp((tS - 2.1) / 1.2, 0, 1)), shake, smooth(clamp((tS - 2.1) / 1.4, 0, 1)) * .5);
  }
  post.render(room.scene, room.cam, T);
}

// tiny hook for automated checks
window.MM = { get state() { return state; }, get t() { return tS; }, get station() { return station; }, get club() { return club; }, get room() { return room; }, get cat() { return cat; },
  get act() { return club && club.act ? club.act.t : -1; }, get push() { return club && club.push ? club.push.k : -1; }, get intro() { return !!(club && club.inIntro()); }, get seen() { return !!(club && club.fightSeen); }, get queued() { return !!(club && club.queued); },
  get renderer() { return renderer; }, get post() { return post; }, raw: () => { renderer.setRenderTarget(null); renderer.render(state === 'club' ? club.scene : room.scene, state === 'club' ? club.cam : room.cam); },
  go: i => setStation(i), tap: () => club.tapCat(), enter: () => { if (state === 'room') startAct(); }, skip: () => skipBtn.onclick(), meme: d => meme(d), get rs() { return rs; } };
