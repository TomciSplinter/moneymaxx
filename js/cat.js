// The cat: rigged Meshy model, clip switching, sequin glitter, things he holds.
import * as THREE from 'three';
import { TEX, glitter } from './fx.js';

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();

function inPlace(clip) {
  const tr = clip.tracks.find(t => t.name === 'Hips.position'); if (!tr) return;
  const v = tr.values; for (let i = 0; i < v.length; i += 3) { v[i] = 0; v[i + 2] = 0; }
}

// a fat roll of bills with a pink band: his "phone"
export function makeCashRoll() {
  const g = new THREE.Group();
  const side = TEX.bill.clone(); side.wrapS = THREE.RepeatWrapping; side.repeat.set(1.6, 1); side.needsUpdate = true;
  const roll = new THREE.Mesh(new THREE.CylinderGeometry(.034, .034, .15, 18, 1), [new THREE.MeshStandardMaterial({ map: side, roughness: .7 }), new THREE.MeshStandardMaterial({ color: 0xd9ecd4, roughness: .8 }), new THREE.MeshStandardMaterial({ color: 0xd9ecd4, roughness: .8 })]);
  g.add(roll);
  const band = new THREE.Mesh(new THREE.TorusGeometry(.0355, .006, 6, 20), new THREE.MeshStandardMaterial({ color: 0xff3fd2, roughness: .3, emissive: 0x400030 })); band.rotation.x = Math.PI / 2; g.add(band);
  return g;
}
// champagne flute
export function makeFlute() {
  const g = new THREE.Group();
  const pts = [[0, 0], [.032, .002], [.034, .006], [.004, .012], [.0035, .1], [.012, .108], [.02, .14], [.024, .19], [.0235, .2]].map(([x, y]) => new THREE.Vector2(x, y));
  const glass = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), new THREE.MeshPhysicalMaterial({ color: 0xf4fbff, roughness: .06, metalness: .2, transparent: true, opacity: .6, side: THREE.DoubleSide, envMapIntensity: 2.6, depthWrite: false, emissive: 0x2a2a40 }));
  g.add(glass);
  const lp = [[0, .112], [.011, .112], [.0185, .14], [.022, .176], [0, .176]].map(([x, y]) => new THREE.Vector2(x, y));
  const liquid = new THREE.Mesh(new THREE.LatheGeometry(lp, 16), new THREE.MeshStandardMaterial({ color: 0xffd76a, emissive: 0xb07a10, emissiveIntensity: 1.4, roughness: .1, transparent: true, opacity: .92 }));
  g.add(liquid);
  return g;
}

export class Cat {
  constructor(gltf) {
    this.root = new THREE.Group(); this.off = new THREE.Group(); this.root.add(this.off);
    const sc = gltf.scene; this.off.add(sc); this.model = sc;
    sc.traverse(o => {
      if (o.isMesh) {
        o.frustumCulled = false; o.castShadow = false;
        const m = o.material; m.envMapIntensity = 1.35; m.roughness = Math.min(m.roughness, .9);
        if (m.map) m.map.anisotropy = 4;
        glitter(m, { scale: 620, amount: .988, mask: 'red', boost: 3.2 });
        m.needsUpdate = true; this.mat = m;
      }
      if (o.isBone) { const n = o.name; if (n === 'Hips') this.hips = o; if (n === 'RightHand') this.rhand = o; if (n === 'LeftHand') this.lhand = o; if (n === 'Head') this.head = o; if (n === 'Spine02') this.spine = o; }
    });
    this.clips = {}; for (const c of gltf.animations) this.clips[c.name] = c;
    for (const n of Object.keys(this.clips)) if (n !== 'dance') inPlace(this.clips[n]);
    this.mixer = new THREE.AnimationMixer(sc);
    this.cur = null; this.name = ''; this.onceT = 0;
    // held props
    this.roll = makeCashRoll(); this.roll.visible = false;
    this.flute = makeFlute(); this.flute.visible = false; this.fluteK = 1.35;
    // hand bone: +Y runs along the fingers, +X into the palm; the roll lies along +Z (ear to mouth), the glass stands on +Z
    this.rollOff = { p: new THREE.Vector3(.035, .06, 0), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)) };
    this.fluteOff = { p: new THREE.Vector3(.02, .05, -.07), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)) };
    this.pop = 1; this.popT = 1; this.popV = 0;
  }
  addTo(scene) { scene.add(this.root); scene.add(this.roll); scene.add(this.flute); }
  play(name, o = {}) {
    const clip = this.clips[name]; if (!clip) return;
    const fade = o.fade ?? .3;
    const a = this.mixer.clipAction(clip); const prev = this.cur;
    a.reset(); a.time = o.from ?? 0; a.timeScale = o.speed ?? 1;
    a.setLoop(o.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = true; a.setEffectiveWeight(1); a.play();
    if (prev && prev !== a && fade > 0) a.crossFadeFrom(prev, fade, false); else if (prev && prev !== a) prev.stop();
    this.cur = a; this.name = name;
  }
  get time() { return this.cur ? this.cur.time : 0; }
  get seated() { return this.name === 'sit' || this.name === 'pump'; }
  update(dt) {
    this.mixer.update(dt);
    // pop in (springy, a little overshoot) / out (quick shrink)
    if (this.popT >= 1) {
      if (this.pop !== 1 || this.popV) { const h = Math.min(dt, .033); this.popV += ((1 - this.pop) * 150 - this.popV * 13) * h; this.pop += this.popV * h; if (Math.abs(1 - this.pop) < .002 && Math.abs(this.popV) < .02) { this.pop = 1; this.popV = 0; } }
    } else { this.pop = Math.max(0, this.pop - dt * 7); this.popV = 0; }
    this.off.scale.setScalar(Math.max(.001, this.pop));
    this.root.visible = this.pop > .01;
    this.root.updateMatrixWorld(true);
    this.follow(this.roll, this.lhand, this.rollOff);
    this.follow(this.flute, this.lhand, this.fluteOff);
  }
  follow(obj, bone, off) {
    obj.visible = this.root.visible && (obj === this.roll ? this.name === 'phone' : this.name === 'drink');
    if (!obj.visible) return;
    bone.matrixWorld.decompose(_p, _q, _s);
    const k = this.root.scale.x * this.off.scale.x;
    obj.position.copy(off.p).multiplyScalar(k).applyQuaternion(_q).add(_p);
    obj.quaternion.copy(_q).multiply(off.q); obj.scale.setScalar(k * (obj === this.flute ? this.fluteK : 1));
  }
  headPos(v) { return this.head.getWorldPosition(v); }
  handPos(v, left) { return (left ? this.lhand : this.rhand).getWorldPosition(v); }
}
