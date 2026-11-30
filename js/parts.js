// Money physics: fluttering bills that settle on the floor, coins, poker chips, sparkles, confetti, puffs.
import * as THREE from 'three';
import { TEX, rand } from './fx.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _v = new THREE.Vector3();
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);

class Swarm {
  constructor(scene, geo, mat, n) {
    this.mesh = new THREE.InstancedMesh(geo, mat, n); this.mesh.frustumCulled = false; scene.add(this.mesh);
    this.n = n; this.i = 0; this.P = new Float32Array(n * 3); this.V = new Float32Array(n * 3); this.R = new Float32Array(n * 3); this.W = new Float32Array(n * 3);
    this.L = new Float32Array(n).fill(1e9); this.T = new Float32Array(n).fill(1); this.rest = new Uint8Array(n); this.free = new Uint8Array(n); this.S = new Float32Array(n).fill(1);
    for (let i = 0; i < n; i++) this.mesh.setMatrixAt(i, HIDE);
    this.live = 0;
  }
  spawn(p, v, life, size = 1) {
    const i = this.i = (this.i + 1) % this.n, j = i * 3;
    this.P[j] = p.x; this.P[j + 1] = p.y; this.P[j + 2] = p.z; this.V[j] = v.x; this.V[j + 1] = v.y; this.V[j + 2] = v.z;
    this.R[j] = rand(0, 6.3); this.R[j + 1] = rand(0, 6.3); this.R[j + 2] = rand(0, 6.3); this.W[j] = rand(-9, 9); this.W[j + 1] = rand(-9, 9); this.W[j + 2] = rand(-9, 9);
    this.L[i] = 0; this.T[i] = life; this.rest[i] = 0; this.free[i] = 0; this.S[i] = size; this.live = 1; return i;
  }
  clear() { this.L.fill(1e9); for (let i = 0; i < this.n; i++) this.mesh.setMatrixAt(i, HIDE); this.mesh.instanceMatrix.needsUpdate = true; }
}

export class Money {
  constructor(scene, { floorAt = () => 0, bills = 420 } = {}) {
    this.scene = scene; this.floorAt = floorAt; this.t = 0;
    const bm = new THREE.MeshStandardMaterial({ map: TEX.bill, side: THREE.DoubleSide, roughness: .65, emissiveMap: TEX.bill, emissive: 0xffffff, emissiveIntensity: .22 });
    this.bills = new Swarm(scene, new THREE.PlaneGeometry(.3, .125), bm, bills);
    this.coins = new Swarm(scene, new THREE.CylinderGeometry(.032, .032, .007, 18), new THREE.MeshStandardMaterial({ color: 0xffcf4a, metalness: 1, roughness: .18, emissive: 0x3a2400 }), 140);
    this.chips = TEX.chips.map((t, k) => new Swarm(scene, new THREE.CylinderGeometry(.04, .04, .009, 20), [new THREE.MeshStandardMaterial({ map: TEX.chipEdge[k], roughness: .4 }), new THREE.MeshStandardMaterial({ map: t, roughness: .35 }), new THREE.MeshStandardMaterial({ map: t, roughness: .35 })], 50));
    const pal = [0xff3fd2, 0x38e8ff, 0xffffff, 0xffd34a, 0x9b4dff];
    this.conf = new Swarm(scene, new THREE.PlaneGeometry(.06, .035), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), 320);
    for (let i = 0; i < 320; i++) this.conf.mesh.setColorAt(i, new THREE.Color(pal[i % pal.length]).multiplyScalar(1.6));
    // sparkles: point sprites with their own size, colour and twinkle
    const NS = this.NS = 360; const g = new THREE.BufferGeometry();
    this.sp = new Float32Array(NS * 3); this.sv = new Float32Array(NS * 3); this.sl = new Float32Array(NS).fill(1e9); this.st = new Float32Array(NS).fill(1); this.si = 0;
    this.sPos = new THREE.BufferAttribute(new Float32Array(NS * 3), 3); this.sSize = new THREE.BufferAttribute(new Float32Array(NS), 1); this.sCol = new THREE.BufferAttribute(new Float32Array(NS * 3), 3);
    g.setAttribute('position', this.sPos); g.setAttribute('size', this.sSize); g.setAttribute('color', this.sCol);
    this.sBase = new Float32Array(NS);
    this.spark = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { tMap: { value: TEX.star }, uScale: { value: 600 } },
      vertexShader: 'attribute float size; attribute vec3 color; varying vec3 vC; uniform float uScale; void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_PointSize = size * uScale / -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform sampler2D tMap; varying vec3 vC; void main(){ vec4 t = texture2D(tMap, gl_PointCoord); gl_FragColor = vec4(vC * t.rgb * t.a * 3., 1.); }' }));
    this.spark.frustumCulled = false; this.spark.renderOrder = 5; scene.add(this.spark);
    // soft puffs and shock rings for the poof
    this.puffs = []; for (let i = 0; i < 28; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.puff, color: 0xffc6f2, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; scene.add(s); this.puffs.push({ s, l: 1e9, t: 1, v: new THREE.Vector3(), r: 1 }); }
    this.rings = []; for (let i = 0; i < 6; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.ring, color: 0xffe9ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); s.visible = false; scene.add(s); this.rings.push({ s, l: 1e9, t: .5, r: 2 }); }
    this.pi = 0; this.ri = 0;
    this.light = new THREE.PointLight(0xffb8f0, 0, 9, 1.6); scene.add(this.light); this.flashT = 0;
    this.onCash = null;
  }
  bill(p, v, life = 14) { return this.bills.spawn(p, v, life); }
  // a bill that flies straight (no air, no gravity): the tunnel in the intro
  billFree(p, v, life = 1.2) { const i = this.bills.spawn(p, v, life); this.bills.free[i] = 1; return i; }
  sparkle(p, v, size = .14, life = .8, col = [1, .85, 1]) {
    const i = this.si = (this.si + 1) % this.NS, j = i * 3; this.sp.set([p.x, p.y, p.z], j); this.sv.set([v.x, v.y, v.z], j); this.sl[i] = 0; this.st[i] = life; this.sBase[i] = size; this.sCol.setXYZ(i, col[0], col[1], col[2]);
  }
  puff(p, v, size, life, color = 0xffc6f2) { const f = this.puffs[this.pi = (this.pi + 1) % this.puffs.length]; f.s.position.copy(p); f.v.copy(v); f.l = 0; f.t = life; f.r = size; f.s.visible = true; f.s.material.color.set(color); f.s.material.rotation = rand(0, 6); }
  ring(p, size, life = .5) { const r = this.rings[this.ri = (this.ri + 1) % this.rings.length]; r.s.position.copy(p); r.l = 0; r.t = life; r.r = size; r.s.visible = true; }
  flash(p, k = 1) { this.light.position.copy(p); this.light.intensity = 12 * k; this.flashT = .3; }
  // a fan of bills thrown up and out
  burst(p, n = 30, speed = 4, up = 3) {
    for (let i = 0; i < n; i++) this.bill(p, _v.set(rand(-1, 1) * speed, rand(.4, 1) * up + rand(0, 2), rand(-1, 1) * speed));
    for (let i = 0; i < n * .6; i++) this.sparkle(p, _v.set(rand(-2, 2), rand(0, 3), rand(-2, 2)), rand(.08, .2), rand(.4, .9));
    this.onCash && this.onCash(n);
  }
  // he disappears / appears in a cloud of cash
  poof(p) {
    const c = _s.copy(p); c.y += .95;
    this.ring(c, 3.2, .45); this.flash(c, 1.2);
    for (let i = 0; i < 10; i++) this.puff(_v.set(c.x + rand(-.35, .35), c.y + rand(-.7, .6), c.z + rand(-.35, .35)), new THREE.Vector3(rand(-1.4, 1.4), rand(-.2, 1.2), rand(-1.4, 1.4)), rand(.9, 1.6), rand(.55, .9), Math.random() < .5 ? 0xffc6f2 : 0xc9f6ff);
    for (let i = 0; i < 46; i++) this.bill(_v.set(c.x + rand(-.3, .3), c.y + rand(-.6, .6), c.z + rand(-.3, .3)), new THREE.Vector3(rand(-1, 1), rand(-.2, 1), rand(-1, 1)).normalize().multiplyScalar(rand(2.5, 6)));
    for (let i = 0; i < 40; i++) this.sparkle(_v.set(c.x + rand(-.5, .5), c.y + rand(-.8, .8), c.z + rand(-.5, .5)), new THREE.Vector3(rand(-2.5, 2.5), rand(-1, 3), rand(-2.5, 2.5)), rand(.1, .26), rand(.5, 1.1));
    for (let i = 0; i < 40; i++) this.conf.spawn(c, _v.set(rand(-4, 4), rand(1, 6), rand(-4, 4)), rand(1.5, 2.8));
    this.onCash && this.onCash(46);
  }
  // royal-flush payout: chips, coins and bills blow up off the table
  jackpot(p) {
    for (let i = 0; i < 110; i++) { const ch = this.chips[i % 4]; ch.spawn(p, _v.set(rand(-1, 1) * 2.4, rand(3.5, 7.5), rand(-1, 1) * 2.4), rand(4, 6)); }
    for (let i = 0; i < 90; i++) this.coins.spawn(p, _v.set(rand(-1, 1) * 2.6, rand(3, 8), rand(-1, 1) * 2.6), rand(4, 6));
    for (let i = 0; i < 40; i++) this.bill(p, _v.set(rand(-1, 1) * 3, rand(2, 6), rand(-1, 1) * 3));
    for (let i = 0; i < 70; i++) this.sparkle(p, _v.set(rand(-3, 3), rand(1, 6), rand(-3, 3)), rand(.12, .3), rand(.6, 1.3), [1, .9, .55]);
    for (let i = 0; i < 80; i++) this.conf.spawn(p, _v.set(rand(-4, 4), rand(2, 7), rand(-4, 4)), rand(2, 3.4));
    this.flash(p, 1.5); this.ring(p, 4, .6);
    this.onCash && this.onCash(400);
  }
  clearFloor() { this.bills.clear(); for (const c of this.chips) c.clear(); this.coins.clear(); }
  update(dt, cam) {
    const t = this.t += dt;
    // bills: drift down like paper, tumble, then lie flat on the floor for a while
    const B = this.bills;
    if (B.live) {
      for (let i = 0; i < B.n; i++) {
        const L = B.L[i]; if (L > 1e8) continue; const j = i * 3;
        B.L[i] = L + dt;
        if (L + dt > B.T[i]) { B.L[i] = 1e9; B.mesh.setMatrixAt(i, HIDE); continue; }
        if (B.free[i]) { B.P[j] += B.V[j] * dt; B.P[j + 1] += B.V[j + 1] * dt; B.P[j + 2] += B.V[j + 2] * dt; B.R[j] += B.W[j] * dt; B.R[j + 1] += B.W[j + 1] * dt; B.R[j + 2] += B.W[j + 2] * dt; }
        else if (!B.rest[i]) {
          const V = B.V; V[j + 1] -= 3.2 * dt; const dr = 1 - Math.min(1, dt * 1.9); V[j] *= dr; V[j + 2] *= dr; if (V[j + 1] < -1.15) V[j + 1] += (-1.15 - V[j + 1]) * Math.min(1, dt * 6);
          V[j] += Math.sin(t * 3.1 + i) * dt * 1.6; V[j + 2] += Math.cos(t * 2.7 + i * 1.3) * dt * 1.6;
          B.P[j] += V[j] * dt; B.P[j + 1] += V[j + 1] * dt; B.P[j + 2] += V[j + 2] * dt;
          B.R[j] += B.W[j] * dt; B.R[j + 1] += B.W[j + 1] * dt; B.R[j + 2] += B.W[j + 2] * dt;
          const fy = this.floorAt(B.P[j], B.P[j + 2]);
          if (B.P[j + 1] < fy + .006 && V[j + 1] < 0) { B.rest[i] = 1; B.P[j + 1] = fy + .004 + (i % 7) * .0007; B.R[j] = -Math.PI / 2; B.R[j + 2] = B.R[j + 1]; B.R[j + 1] = 0; B.T[i] = Math.max(B.T[i], L + 9); } // lie flat, spun in its own plane
        }
        const life = B.T[i] - B.L[i], sc = life < .6 ? life / .6 : 1;
        _m.compose(_v.set(B.P[j], B.P[j + 1], B.P[j + 2]), _q.setFromEuler(_e.set(B.R[j], B.R[j + 1], B.R[j + 2])), _s.set(sc, sc, sc)); B.mesh.setMatrixAt(i, _m);
      }
      B.mesh.instanceMatrix.needsUpdate = true;
    }
    // coins + chips: heavy, bounce, then lie still
    for (const S of [this.coins, ...this.chips]) {
      if (!S.live) continue;
      for (let i = 0; i < S.n; i++) {
        const L = S.L[i]; if (L > 1e8) continue; const j = i * 3; S.L[i] = L + dt;
        if (L + dt > S.T[i]) { S.L[i] = 1e9; S.mesh.setMatrixAt(i, HIDE); continue; }
        if (!S.rest[i]) {
          S.V[j + 1] -= 9.8 * dt; S.P[j] += S.V[j] * dt; S.P[j + 1] += S.V[j + 1] * dt; S.P[j + 2] += S.V[j + 2] * dt;
          S.R[j] += S.W[j] * dt; S.R[j + 2] += S.W[j + 2] * dt;
          const fy = this.floorAt(S.P[j], S.P[j + 2]);
          if (S.P[j + 1] < fy + .004) { S.P[j + 1] = fy + .004; if (Math.abs(S.V[j + 1]) > 1.2) { S.V[j + 1] *= -.35; S.V[j] *= .6; S.V[j + 2] *= .6; S.W[j] *= .5; } else { S.rest[i] = 1; S.R[j] = 0; S.R[j + 2] = 0; } }
        }
        const life = S.T[i] - S.L[i], sc = life < .5 ? life / .5 : 1;
        _m.compose(_v.set(S.P[j], S.P[j + 1], S.P[j + 2]), _q.setFromEuler(_e.set(S.R[j], S.R[j + 1], S.R[j + 2])), _s.setScalar(sc)); S.mesh.setMatrixAt(i, _m);
      }
      S.mesh.instanceMatrix.needsUpdate = true;
    }
    // confetti
    const C = this.conf;
    if (C.live) {
      for (let i = 0; i < C.n; i++) {
        const L = C.L[i]; if (L > 1e8) continue; const j = i * 3; C.L[i] = L + dt;
        if (L + dt > C.T[i]) { C.L[i] = 1e9; C.mesh.setMatrixAt(i, HIDE); continue; }
        C.V[j + 1] -= 5 * dt; C.V[j] *= 1 - dt * 1.6; C.V[j + 1] *= 1 - dt * 1.3; C.V[j + 2] *= 1 - dt * 1.6;
        if (!C.rest[i]) { C.P[j] += C.V[j] * dt; C.P[j + 1] += C.V[j + 1] * dt; C.P[j + 2] += C.V[j + 2] * dt; C.R[j] += dt * 9; C.R[j + 1] += dt * 7;
          const fy = this.floorAt(C.P[j], C.P[j + 2]); if (C.P[j + 1] < fy + .003) { C.P[j + 1] = fy + .003; C.rest[i] = 1; C.R[j] = -Math.PI / 2; C.R[j + 2] = C.R[j + 1]; C.R[j + 1] = 0; } }
        const life = C.T[i] - C.L[i], sc = life < .4 ? life / .4 : 1;
        _m.compose(_v.set(C.P[j], C.P[j + 1], C.P[j + 2]), _q.setFromEuler(_e.set(C.R[j], C.R[j + 1], C.R[j + 2])), _s.setScalar(sc)); C.mesh.setMatrixAt(i, _m);
      }
      C.mesh.instanceMatrix.needsUpdate = true;
    }
    // sparkles
    for (let i = 0; i < this.NS; i++) {
      const L = this.sl[i]; if (L > 1e8) { if (L < 2e9) { this.sSize.setX(i, 0); this.sl[i] = 2e9; } continue; }
      const j = i * 3; this.sl[i] = L + dt; const k = this.sl[i] / this.st[i];
      if (k >= 1) { this.sl[i] = 1e9; continue; }
      this.sv[j + 1] -= 1.2 * dt; this.sv[j] *= 1 - dt * 2; this.sv[j + 1] *= 1 - dt * 2; this.sv[j + 2] *= 1 - dt * 2;
      this.sp[j] += this.sv[j] * dt; this.sp[j + 1] += this.sv[j + 1] * dt; this.sp[j + 2] += this.sv[j + 2] * dt;
      this.sPos.setXYZ(i, this.sp[j], this.sp[j + 1], this.sp[j + 2]);
      this.sSize.setX(i, this.sBase[i] * Math.sin(k * Math.PI) * (.7 + .3 * Math.sin(t * 30 + i)));
    }
    this.sPos.needsUpdate = true; this.sSize.needsUpdate = true; this.sCol.needsUpdate = true;
    if (cam) this.spark.material.uniforms.uScale.value = (window.__ph || 800) / (2 * Math.tan(cam.fov * Math.PI / 360));
    for (const f of this.puffs) { if (f.l > 1e8) continue; f.l += dt; const k = f.l / f.t; if (k >= 1) { f.l = 1e9; f.s.visible = false; continue; } f.s.position.addScaledVector(f.v, dt); f.v.multiplyScalar(1 - dt * 2.5); f.s.scale.setScalar(f.r * (.4 + k * .9)); f.s.material.opacity = .45 * (1 - k) * Math.min(1, f.l * 10); }
    for (const r of this.rings) { if (r.l > 1e8) continue; r.l += dt; const k = r.l / r.t; if (k >= 1) { r.l = 1e9; r.s.visible = false; continue; } r.s.scale.setScalar(.2 + k * r.r); r.s.material.opacity = (1 - k) * .9; }
    if (this.flashT > 0) { this.flashT -= dt; this.light.intensity *= Math.exp(-dt * 9); if (this.flashT <= 0) this.light.intensity = 0; }
  }
}
