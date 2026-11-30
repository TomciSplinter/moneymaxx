// The counting room (intro): the cat behind a glossy desk, money counter, cash stacks, a candy CRT with the
// chart going up, lava lamp, gold sequin wall and the city through the window.
import * as THREE from 'three';
import { TEX, SHARED, glitter, ctex, rand, clamp } from './fx.js';
import { Money } from './parts.js';

const std = (o) => new THREE.MeshStandardMaterial(o);
const phys = (o) => new THREE.MeshPhysicalMaterial(o);
const hdr = (hex, k) => new THREE.Color(hex).multiplyScalar(k);
function box(w, h, d, mat, x, y, z, parent) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); parent && parent.add(m); return m; }
function cyl(rt, rb, h, seg, mat, x, y, z, parent) { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); m.position.set(x, y, z); parent && parent.add(m); return m; }
function placeProp(src, { h, w }, x, y, z, ry, parent) {
  const o = src.clone(true); o.traverse(m => { if (m.isMesh) m.material = m.material.clone(); });
  o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o); const sz = b.getSize(new THREE.Vector3());
  const k = h ? h / sz.y : w / sz.x; o.scale.setScalar(k); const g = new THREE.Group(); g.add(o);
  const c = b.getCenter(new THREE.Vector3()); o.position.set(-c.x * k, -b.min.y * k, -c.z * k);
  g.position.set(x, y, z); g.rotation.y = ry; parent.add(g); g.userData.size = sz.multiplyScalar(k); return g;
}
export const DESK_Y = .76;
export const CRT = new THREE.Vector3(-.62, 1.06, .02); // centre of the CRT screen
export const TRAY = new THREE.Vector3(.14, .86, .38);  // front tray of the money counter

export class Room {
  constructor(A) {
    const S = this.scene = new THREE.Scene();
    S.background = new THREE.Color(0x06020a); S.environment = A.envWarm;
    this.cam = new THREE.PerspectiveCamera(44, 1, .02, 120);
    this.t = 0; this.spit = 0; this.tunnel = 0;
    const chrome = std({ map: TEX.chrome, metalness: 1, roughness: .12, envMapIntensity: 1.6 });
    /* shell */
    const mt = TEX.marble.clone(); mt.repeat.set(2, 2); mt.needsUpdate = true;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), phys({ map: mt, roughness: .18, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: .9 })); floor.rotation.x = -Math.PI / 2; floor.position.z = 1; S.add(floor);
    const rug = new THREE.Mesh(new THREE.CircleGeometry(1.9, 48), std({ map: TEX.carpet, roughness: 1, envMapIntensity: .2 })); rug.rotation.x = -Math.PI / 2; rug.scale.set(1.3, 1, 1); rug.position.set(0, .004, .4); S.add(rug);
    const vt = TEX.velvet.clone(); vt.repeat.set(3, 1); vt.needsUpdate = true; const velvet = std({ map: vt, roughness: .85, envMapIntensity: .4 });
    const lw = new THREE.Mesh(new THREE.PlaneGeometry(8, 3.4), velvet); lw.rotation.y = Math.PI / 2; lw.position.set(-3, 1.7, 1); S.add(lw);
    const rw = new THREE.Mesh(new THREE.PlaneGeometry(8, 3.4), velvet); rw.rotation.y = -Math.PI / 2; rw.position.set(3, 1.7, 1); S.add(rw);
    const fw = new THREE.Mesh(new THREE.PlaneGeometry(6, 3.4), velvet); fw.rotation.y = Math.PI; fw.position.set(0, 1.7, 5); S.add(fw);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(6, 8), std({ color: 0x0e0716, roughness: .7 })); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 3.4, 1); S.add(ceil);
    // gold sequin wall behind the desk
    const cg = new THREE.PlaneGeometry(6, 3.4, 90, 1); const cp = cg.attributes.position;
    for (let i = 0; i < cp.count; i++) cp.setZ(i, Math.sin(cp.getX(i) * 6.5) * .06); cg.computeVertexNormals();
    const back = new THREE.Mesh(cg, glitter(std({ color: 0xc89a3a, metalness: .9, roughness: .34, envMapIntensity: .8 }), { scale: 160, amount: .993, color: new THREE.Color(1, .9, .6), mask: 'all', boost: 7 }));
    back.position.set(0, 1.7, -1.55); S.add(back);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.9, .62), new THREE.MeshBasicMaterial({ map: TEX.neonMax, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: hdr(0xffffff, 2) })); sign.position.set(.35, 2.45, -1.45); S.add(sign); this.sign = sign;
    const pink = new THREE.MeshBasicMaterial({ color: hdr(0xff3fd2, 3.5) });
    box(6, .035, .035, pink, 0, 3.32, -1.45, S); box(.035, .035, 8, pink, -2.95, 3.32, 1, S);
    // window with the city at night
    const win = new THREE.Group(); win.position.set(-2.98, 1.7, .7); win.rotation.y = Math.PI / 2; S.add(win);
    const st = A.skyline.clone(); st.needsUpdate = true; st.repeat.set(.42, .62); st.offset.set(.3, .2); st.colorSpace = THREE.SRGBColorSpace;
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.6), new THREE.MeshBasicMaterial({ map: st, color: hdr(0xffffff, 1.2) })); win.add(glass);
    for (const [w, h, x, y] of [[2.32, .07, 0, .82], [2.32, .07, 0, -.82], [.07, 1.7, -1.13, 0], [.07, 1.7, 1.13, 0], [.04, 1.6, 0, 0]]) box(w, h, .06, chrome, x, y, .02, win);
    /* desk */
    const lac = phys({ map: TEX.lacquer, color: 0xd9d0ea, roughness: .12, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: .55 });
    box(2.0, .06, .9, lac, 0, DESK_Y - .03, 0, S);
    box(.08, DESK_Y - .06, .8, lac, -.94, (DESK_Y - .06) / 2, 0, S); box(.08, DESK_Y - .06, .8, lac, .94, (DESK_Y - .06) / 2, 0, S);
    box(1.8, .5, .04, lac, 0, .46, .38, S);
    box(2.0, .02, .02, pink, 0, DESK_Y - .06, .455, S);
    // money counter
    this.counter = placeProp(A.counter.scene, { w: .44 }, TRAY.x, DESK_Y, .1, 0, S);
    this.counter.traverse(m => { if (m.isMesh) { m.material.envMapIntensity = 1.4; m.material.roughness = .22; } });
    const cashM = [std({ map: TEX.cashSide }), std({ map: TEX.cashSide }), std({ map: TEX.cashTop, roughness: .7 }), std({ map: TEX.cashTop }), std({ map: TEX.cashSide }), std({ map: TEX.cashSide })];
    const stack = (x, z, n, ry = 0, y0 = DESK_Y) => { for (let i = 0; i < n; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(.2, .05, .09), cashM); b.position.set(x + rand(-.01, .01), y0 + .025 + i * .05, z + rand(-.01, .01)); b.rotation.y = ry + rand(-.08, .08); S.add(b); } };
    stack(.55, .05, 5, .2); stack(.6, -.14, 3, -.1); stack(.78, .12, 4, .5); stack(-.25, .22, 2, -.3); stack(-.32, -.02, 3, .1); stack(.42, .24, 1, .9);
    // cash pile on the floor beside the desk
    for (let i = 0; i < 18; i++) stack(1.35 + (i % 3) * .22, -.3 + Math.floor(i / 3) % 3 * .12, 1 + (i % 4), rand(0, 3), 0);
    // candy CRT showing the chart
    this.chart = ctex(256, 192, () => { }, { mips: false });
    const crt = new THREE.Group(); crt.position.set(CRT.x, DESK_Y, -.12); crt.rotation.y = .5; S.add(crt);
    const shell = phys({ color: 0x55e0ff, roughness: .15, transparent: true, opacity: .62, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1.6 });
    box(.5, .42, .44, shell, 0, .27, -.06, crt); box(.34, .06, .28, shell, 0, .03, -.04, crt);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(.38, .29), new THREE.MeshBasicMaterial({ map: this.chart, color: hdr(0xffffff, 1.6) })); scr.position.set(0, .29, .165); crt.add(scr); this.crt = crt; this.screen = scr;
    // lava lamp
    this.lavaU = { uTime: SHARED.uTime };
    const lp = [[0, 0], [.07, 0], [.075, .08], [.05, .1], [.055, .14], [.075, .3], [.045, .42], [0, .42]].map(([x, y]) => new THREE.Vector2(x, y));
    const lava = new THREE.Mesh(new THREE.LatheGeometry(lp, 24), new THREE.ShaderMaterial({ uniforms: this.lavaU,
      vertexShader: 'varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = position; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: `uniform float uTime; varying vec3 vP; varying vec3 vN; varying vec3 vV;
        void main(){ if (vP.y < .1) { gl_FragColor = vec4(vec3(.9, .9, 1.) * (.35 + .65 * pow(max(1e-4, 1. - abs(dot(vN, vV))), 2.)), 1.); return; }
          float b = 0.; for (int i = 0; i < 4; i++) { float fi = float(i); float y = .16 + .12 * (.5 + .5 * sin(uTime * (.3 + fi * .07) + fi * 2.)); float dy = vP.y - y, dr = length(vP.xz) * .4; b += .0009 / (dy * dy + dr * dr + .0004); }
          vec3 c = mix(vec3(.5, .05, .6), vec3(2.4, .5, 1.6), smoothstep(.6, 1.6, b)); c += vec3(.6) * pow(max(1e-4, 1. - abs(dot(vN, vV))), 3.);
          gl_FragColor = vec4(c, 1.); }` }));
    lava.position.set(.85, DESK_Y, -.18); S.add(lava);
    // flip phone
    const ph = new THREE.Group(); ph.position.set(-.18, DESK_Y + .01, .26); ph.rotation.y = .6; S.add(ph);
    box(.05, .012, .1, chrome, 0, 0, 0, ph); const lid = box(.05, .01, .1, chrome, 0, .045, -.05, ph); lid.rotation.x = -1.2;
    /* lights */
    S.add(new THREE.HemisphereLight(0x8a5cff, 0x1a0612, .35));
    this.key = new THREE.SpotLight(0xffe2c8, 12, 9, .55, .6, 1.4); this.key.position.set(.6, 3.2, 1.8); this.key.target.position.set(0, 1.1, -.6); S.add(this.key); S.add(this.key.target);
    const pend = new THREE.PointLight(0xff5fd0, 3, 6, 1.6); pend.position.set(0, 2.4, .3); S.add(pend);
    this.crtL = new THREE.PointLight(0x4dff9a, 3, 3, 1.6); this.crtL.position.set(CRT.x + .15, 1.1, .3); S.add(this.crtL);
    const rim = new THREE.DirectionalLight(0x9fd8ff, .8); rim.position.set(-4, 2, -1); S.add(rim);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(.16, 20, 12), new THREE.MeshBasicMaterial({ color: hdr(0xff8ae0, 3) })); lamp.position.set(0, 2.55, .3); S.add(lamp);
    cyl(.006, .006, .85, 5, chrome, 0, 2.98, .3, S);
    this.money = new Money(S, { floorAt: (x, z) => (Math.abs(x) < 1 && Math.abs(z) < .45) ? DESK_Y : 0, bills: 360 });
    this.drawChart(0);
  }
  drawChart(t) {
    const c = this.chart.userData.canvas, g = c.getContext('2d'), W = 256, H = 192;
    const bgr = g.createLinearGradient(0, 0, 0, H); bgr.addColorStop(0, '#061a10'); bgr.addColorStop(1, '#02080a'); g.fillStyle = bgr; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(80,255,160,.12)'; g.lineWidth = 1; for (let x = 0; x < W; x += 24) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let y = 0; y < H; y += 24) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    // candles marching up and to the right
    const n = 22, sc = (t * 2.2) % 1, base = Math.floor(t * 2.2);
    for (let i = 0; i < n; i++) {
      const k = i + base, x = 8 + (i - sc) * 11, trend = H - 30 - (i / n) * 120;
      const r = Math.sin(k * 12.9898) * 43758.5453 % 1, o = trend + (r - .5) * 14, cl = o - 6 - Math.abs(r) * 10, green = (k % 5) !== 3;
      const y0 = green ? cl : o, y1 = green ? o : cl + 12;
      g.fillStyle = green ? '#3dff8f' : '#ff3f7a'; g.fillRect(x, Math.min(y0, y1), 7, Math.abs(y1 - y0) + 2); g.fillRect(x + 3, Math.min(y0, y1) - 6, 1, Math.abs(y1 - y0) + 14);
    }
    g.font = '400 15px Audiowide, sans-serif'; g.fillStyle = '#3dff8f'; g.fillText('NET WORTH', 10, 22);
    g.font = '400 13px Audiowide, sans-serif'; g.fillStyle = '#b9ffd6'; g.fillText('▲ ' + (1000 + Math.floor(t * 137) % 9000) + '%', 150, 22);
    g.fillStyle = 'rgba(255,255,255,.05)'; for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
    this.chart.needsUpdate = true;
  }
  setCam(p, l, fov, roll = 0) { this.cam.position.copy(p); this.cam.up.set(Math.sin(roll), Math.cos(roll), 0); this.cam.lookAt(l); if (fov && this.cam.fov !== fov) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); } }
  update(dt, t) {
    this.t = t; SHARED.uTime.value = t;
    if ((t * 10 | 0) !== this._ch) { this._ch = t * 10 | 0; this.drawChart(t); }
    this.crtL.intensity = 2.6 + Math.sin(t * 13) * .3;
    this.sign.material.opacity = Math.sin(t * 5.3) > -.95 ? 1 : .4;
    // the counter spits bills at the camera
    if (this.spit > 0) {
      this.sAcc = (this.sAcc || 0) + dt * this.spit;
      while (this.sAcc > 1) { this.sAcc -= 1; this.money.bill(TRAY, new THREE.Vector3(rand(-.9, .9), rand(.6, 2.2), rand(2.6, 4.6)), 6); }
      this.counter.position.x = TRAY.x + Math.sin(t * 90) * .002 * Math.min(1, this.spit / 30);
    }
    // bill tunnel round the camera as it dives in
    if (this.tunnel > 0) {
      const cam = this.cam, f = new THREE.Vector3(), r = new THREE.Vector3(), u = new THREE.Vector3();
      cam.getWorldDirection(f); r.crossVectors(f, cam.up).normalize(); u.crossVectors(r, f).normalize();
      this.tAcc = (this.tAcc || 0) + dt * this.tunnel;
      while (this.tAcc > 1) { this.tAcc -= 1; const a = rand(0, 6.283), rad = rand(.18, .6), d = rand(1.2, 2.6);
        const p = cam.position.clone().addScaledVector(f, d).addScaledVector(r, Math.cos(a) * rad).addScaledVector(u, Math.sin(a) * rad);
        this.money.billFree(p, f.clone().multiplyScalar(-rand(5, 9)).addScaledVector(r, Math.cos(a) * 1.2).addScaledVector(u, Math.sin(a) * 1.2), .6); }
    }
    this.money.update(dt, this.cam);
  }
}
