// Sound: the club song (looped between two bar lines), recorded effects, and a few synthesized blips.
// In the counting room the song plays muffled, as if through the wall; it opens up as you dive into the club.
const r = (a, b) => a + Math.random() * (b - a);
export const SONG = { loopStart: 1.7208, loopEnd: 35.054, first: .0592, beat: 60 / 144.02 };
const FX = ['ching', 'counter', 'chips', 'scratch', 'jackpot', 'reels'];

export class Sound {
  constructor() { this.ctx = null; this.muted = false; try { this.muted = localStorage.getItem('mm-muted') === '1'; } catch (e) { } this.buf = {}; this.bytes = {}; this.loops = {}; }
  // start downloading right away; decoding waits for the audio context (first tap)
  preload(base = 'audio/') {
    const get = (u) => fetch(u).then(x => x.ok ? x.arrayBuffer() : null).catch(() => null);
    this.bytes.song = get(base + 'song.mp3?v=2');
    for (const f of FX) this.bytes[f] = get(base + f + '.mp3?v=1');
  }
  init() {
    if (this.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    const c = this.ctx = new AC();
    const out = c.createDynamicsCompressor(); out.threshold.value = -2; out.knee.value = 0; out.ratio.value = 20; out.attack.value = .001; out.release.value = .1; out.connect(c.destination);
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 1; this.master.connect(out);
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.knee.value = 10; comp.connect(this.master);
    this.sfx = c.createGain(); this.sfx.gain.value = .55; const hp = this.filt('highpass', 50, .7); this.sfx.connect(hp); hp.connect(comp);
    this.amb = c.createGain(); this.amb.gain.value = .5; const hp2 = this.filt('highpass', 160, .7); this.amb.connect(hp2); hp2.connect(comp);
    // music: source -> wall filter -> level -> master (not through the effects compressor)
    this.wall = this.filt('lowpass', 20000, .7); this.mus = c.createGain(); this.mus.gain.value = 0; this.wall.connect(this.mus); this.mus.connect(this.master);
    this.musLvl = .82;
    const len = c.sampleRate * 2, b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.nb = b;
    for (const k of Object.keys(this.bytes)) this.bytes[k].then(ab => ab && c.decodeAudioData(ab.slice(0), x => { this.buf[k] = x; if (k === 'song' && this.wantMusic) this.startMusic(this.wantMusic); }, () => { }));
    return true;
  }
  filt(type, f, q = 1) { const x = this.ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; }
  gain(v) { const g = this.ctx.createGain(); g.gain.value = v; return g; }
  resume() { if (this.ctx && this.ctx.state !== 'running') this.ctx.resume(); }
  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); }
  setMuted(m) {
    this.muted = m; try { localStorage.setItem('mm-muted', m ? '1' : '0'); } catch (e) { }
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, .05);
  }
  get now() { return this.ctx.currentTime; }
  /* ---------- music ---------- */
  // mode 'room': muffled through the wall; 'club': full
  startMusic(mode = 'club') {
    if (!this.ctx) { this.wantMusic = mode; return; }
    this.wantMusic = mode;
    const b = this.buf.song; if (!b) return;
    if (!this.songSrc) {
      const s = this.ctx.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = SONG.loopStart; s.loopEnd = Math.min(SONG.loopEnd, b.duration - .01);
      s.connect(this.wall); s.start(); this.songSrc = s; this.songAt = this.now;
    }
    this.setWall(mode, .01);
  }
  setWall(mode, dur = .6) {
    if (!this.ctx) { this.wantMusic = mode; return; } this.wantMusic = mode;
    const t = this.now, f = this.wall.frequency, g = this.mus.gain;
    f.cancelScheduledValues(t); g.cancelScheduledValues(t); f.setValueAtTime(f.value, t); g.setValueAtTime(g.value, t);
    if (mode === 'room') { f.exponentialRampToValueAtTime(380, t + dur); g.linearRampToValueAtTime(this.musLvl * .85, t + dur); }
    else { f.exponentialRampToValueAtTime(20000, t + dur); g.linearRampToValueAtTime(this.musLvl, t + dur); }
  }
  // position in the song (seconds), following the loop; null if it isn't playing
  songPos() {
    if (!this.songSrc || !this.ctx) return null; let p = this.now - this.songAt;
    const L = SONG.loopEnd - SONG.loopStart; if (p > SONG.loopEnd) p = SONG.loopStart + ((p - SONG.loopStart) % L); return p;
  }
  beatNow(fallbackT) { const p = this.songPos(); return p == null ? fallbackT / SONG.beat : (p - SONG.first) / SONG.beat; }
  /* ---------- recorded effects ---------- */
  play(name, vol = 1, rate = 1, delay = 0) {
    if (!this.ctx || !this.buf[name]) return null; const s = this.ctx.createBufferSource(); s.buffer = this.buf[name]; s.playbackRate.value = rate;
    const g = this.gain(vol); s.connect(g); g.connect(this.sfx); s.start(this.now + delay); return s;
  }
  ching() { this.play('ching', .7, r(.97, 1.05)); }
  chips() { this.play('chips', .9); }
  jackpot() { this.play('jackpot', .8); this.play('ching', .6, 1.1, .15); }
  counter(on) { if (on) { if (!this.cSrc) { this.cSrc = this.play('counter', 1); if (this.cSrc) { this.cSrc.loop = true; } } } else if (this.cSrc) { try { this.cSrc.stop(this.now + .05); } catch (e) { } this.cSrc = null; } }
  scratch() { this.play('scratch', 1.9); }
  reels() { return this.play('reels', .7); }
  /* ---------- synth ---------- */
  env(g, t, a, peak, dec) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
  tone(type, f, t, dur, vol, out, f2) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.setValueAtTime(vol, t + Math.max(.01, dur - .04)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + .03);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + .05);
  }
  burst(t, dur, vol, type, f, out, q = .8, f2) {
    const s = this.ctx.createBufferSource(); s.buffer = this.nb; const fl = this.filt(type, f, q); const g = this.gain(0);
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    this.env(g, t, .004, vol, dur); s.connect(fl); fl.connect(g); g.connect(out); s.start(t, r(0, 1.5)); s.stop(t + dur + .05);
  }
  blip() { if (!this.ctx) return; const t = this.now; this.tone('sine', 1320, t, .05, .09, this.sfx); this.tone('sine', 1980, t + .045, .07, .08, this.sfx); }
  whoosh() { if (!this.ctx) return; const t = this.now; this.burst(t, .7, .6, 'bandpass', 600, this.sfx, 1.2, 2600); }
  // cash poof: soft air burst + glassy sparkle
  poof() { if (!this.ctx) return; const t = this.now; this.burst(t, .35, .6, 'bandpass', 1800, this.sfx, .9, 600); for (let i = 0; i < 5; i++) this.tone('sine', r(2200, 4200), t + .03 + i * .035, .16, .035, this.sfx); }
  sparkle() { if (!this.ctx) return; const t = this.now; [2093, 2637, 3136, 4186].forEach((f, i) => this.tone('triangle', f, t + i * .06, .25, .05, this.sfx)); }
  dive(dur = 1.2) { if (!this.ctx) return; const t = this.now; this.burst(t, dur, .45, 'bandpass', 400, this.sfx, 1.4, 5200); this.tone('sine', 180, t, dur, .12, this.sfx, 900); }
  // club ambience: a crowd murmur under the music
  startCrowd() {
    if (!this.ctx || this.loops.crowd) return;
    const g = this.gain(0); g.connect(this.amb); g.gain.setTargetAtTime(.9, this.now, 1);
    const n = this.ctx.createBufferSource(); n.buffer = this.nb; n.loop = true; const bp = this.filt('bandpass', 520, .6); const ng = this.gain(.05); n.connect(bp); bp.connect(ng); ng.connect(g); n.start();
    const iv = setInterval(() => { if (!this.ctx) return; const t = this.now + r(0, .2); if (Math.random() < .45) this.burst(t, r(.15, .5), r(.01, .035), 'bandpass', r(700, 1800), g, 2.5); }, 160);
    this.loops.crowd = { g, nodes: [n], iv };
  }
}
