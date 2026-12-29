// Kontrol: kamera (pose tubuh), remote/keyboard, sentuh, dan HP sebagai kamera.
import { bytes } from './bytes.js';
// Titik pose MediaPipe: 0 hidung, 11/12 bahu, 13/14 siku, 15/16 pergelangan, 23/24 pinggul, 27/28 kaki.

export class Gesture {
  constructor(home = .5) { this.sens = 1; this.home = home; this.reset(); }
  reset() { this.mx = null; this.centered = 0; this.cx = this.home; this.sw = .12; this.lane = 0; this.up = false; this.both = false; this.present = false; this.jumps = 0; this.seen = 0; this.lost = 0; this.x = 0; this.hipBase = null; this.steady = 0; this.air = false; this.lm = null; }
  // jadikan posisi anak sekarang sebagai "tengah"
  center() { if (this.mx != null) { this.cx = Math.min(.85, Math.max(.15, this.mx)); this.lane = 0; } }
  feed(lm, now) {
    this.lm = lm; const ok = lm && lm[11][2] > .5 && lm[12][2] > .5;
    if (!ok) { if (!this.lost) this.lost = now; if (now - this.lost > 700) { this.present = false; this.up = this.both = false; this.steady = 0; } return this; }
    this.lost = 0;
    const L = lm[11], R = lm[12], mx = 1 - (L[0] + R[0]) / 2, sy = (L[1] + R[1]) / 2, hy = (lm[23][1] + lm[24][1]) / 2;
    const w = Math.max(.05, Math.hypot((L[0] - R[0]), (L[1] - R[1]) * .75), Math.abs(hy - sy) * .75 * .62); // lebar bahu, tahan saat badan miring
    this.sw += (w - this.sw) * (this.present ? .08 : 1); this.steady = Math.abs(mx - (this.mx ?? mx)) < .03 ? this.steady + 1 : 0; this.mx = mx; this.present = true;
    // kiri / tengah / kanan, dengan jeda supaya tidak bergetar di batas
    const d = (mx - this.cx) / (this.sw * this.sens); this.x = d; const IN = .95, OUT = .55;
    if (this.lane === 0) { if (d > IN) this.lane = 1; else if (d < -IN) this.lane = -1; }
    else if (d * this.lane < OUT) this.lane = d * this.lane < -IN ? -this.lane : 0;
    // angkat tangan = lompat (cukup satu tangan)
    const k = this.sw * 1.33, hi = i => lm[i][2] > .35 && lm[i][1] < sy - k * .45, lo = i => lm[i][1] > sy - k * .1 || lm[i][2] < .2;
    const l = hi(15), r = hi(16); this.both = l && r;
    if (!this.up && (l || r)) { this.up = true; this.jumps++; } else if (this.up && lo(15) && lo(16)) this.up = false;
    // lompat sungguhan juga dihitung
    if (this.hipBase == null) this.hipBase = hy; const rise = (this.hipBase - hy) / k; if (!this.air && rise > .42 && lm[23][2] > .5) { this.air = true; if (!this.up) this.jumps++; } else if (this.air && rise < .15) this.air = false; this.hipBase += (hy - this.hipBase) * (this.air ? .01 : .06);
    return this;
  }
  pack() { return { l: this.lane, j: this.jumps, u: this.up ? 1 : 0, b: this.both ? 1 : 0, p: this.present ? 1 : 0, x: +this.x.toFixed(2), s: Math.min(99, this.steady) }; }
}

export class BodyCam {
  constructor(video, canvas) { this.v = video; this.c = canvas; this.solo = [new Gesture(.5)]; this.duo = [new Gesture(.27), new Gesture(.73)]; this.n = 1; this.on = false; this.fps = 0; }
  get gs() { return this.n === 2 ? this.duo : this.solo; }
  get g() { return this.gs[0]; }
  setSens(v) { this.solo[0].sens = v; for (const g of this.duo) g.sens = v * .85; } // berdua: ruang lebih sempit, langkah lebih pendek
  setPlayers(n) { if (n === this.n) return; this.n = n; for (const g of this.gs) g.reset(); this.w?.postMessage({ num: n }); }
  center() { for (const g of this.gs) g.center(); }
  async start(status) {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('nocam'), { name: 'NotFoundError' });
    status('Meminta izin kamera'); 
    this.stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, frameRate: { ideal: 30 }, facingMode: 'user', aspectRatio: { ideal: this.n === 2 ? 1.7778 : 1.3333 } }, audio: false });
    this.v.srcObject = this.stream; await this.v.play(); status('Menyiapkan pengenal gerakan');
    const model = this.w ? null : await bytes('pose');
    if (!this.w) await new Promise((ok, no) => {
      const w = new Worker(new URL('./pose-worker.js', import.meta.url)); const to = setTimeout(() => no(new Error('lambat')), 90000);
      w.onerror = e => { clearTimeout(to); no(new Error(e.message || 'worker')); };
      w.onmessage = e => { const d = e.data; if (d.ready) { clearTimeout(to); this.delegate = d.ready; this.w = w; w.onmessage = m => this.got(m.data); ok(); } else if (d.error) { clearTimeout(to); no(new Error(d.error)); } };
      w.postMessage({ init: 1, model, num: this.n, base: new URL('../', import.meta.url).href });
    });
    this.on = true; this.busy = false; this.loop();
  }
  stop() { this.on = false; this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; for (const g of [...this.solo, ...this.duo]) g.reset(); }
  async loop() {
    if (!this.on) return; const v = this.v;
    if (!this.busy && v.readyState >= 2 && v.currentTime !== this.last) {
      this.last = v.currentTime; this.busy = true;
      try { const w = this.n === 2 ? 480 : 320, h = Math.round(w * v.videoHeight / v.videoWidth) || 240, b = await createImageBitmap(v, { resizeWidth: w, resizeHeight: h }); this.w.postMessage({ frame: b, t: performance.now() }, [b]); } catch { this.busy = false; }
    }
    setTimeout(() => this.loop(), 12);
  }
  got(d) {
    if (d.frameError) { this.err = d.frameError; return; }
    this.busy = false; const n = performance.now(); if (this.t0) this.fps += (1000 / (n - this.t0) - this.fps) * .1; this.t0 = n;
    this.assign(d.lm || [], n); this.draw(); this.onpose?.(this.gs);
  }
  // Pasangkan tubuh yang terlihat dengan pemain: kiri layar = pemain 1, kanan = pemain 2
  assign(L, n) {
    const G = this.gs, mid = l => 1 - (l[11][0] + l[12][0]) / 2, wid = l => Math.max(.04, Math.abs(l[11][0] - l[12][0]));
    if (G.length === 1) { G[0].feed(L[0] || null, n); return; }
    L = L.filter(l => l[11][2] > .5 && l[12][2] > .5).sort((a, b) => mid(a) - mid(b));
    if (L.length === 2 && mid(L[1]) - mid(L[0]) < .7 * Math.max(wid(L[0]), wid(L[1]))) L.length = 1; // satu anak terbaca dua kali
    if (L.length === 2) { G[0].feed(L[0], n); G[1].feed(L[1], n); }
    else if (L.length === 1) { const m = mid(L[0]), d = g => Math.abs(m - (g.present ? g.mx : g.cx)), i = d(G[0]) <= d(G[1]) ? 0 : 1; G[i].feed(L[0], n); G[1 - i].feed(null, n); }
    else for (const g of G) g.feed(null, n);
  }
  draw() {
    const v = this.v, c = this.c, ar = v.videoWidth / v.videoHeight || 1.333; if (Math.abs(c.width / c.height - ar) > .01) c.height = Math.round(c.width / ar);
    const x = c.getContext('2d'), W = c.width, H = c.height, C = ['#ff4a3d', '#2f9bff'];
    x.save(); x.translate(W, 0); x.scale(-1, 1); x.drawImage(v, 0, 0, W, H); x.restore();
    this.gs.forEach((g, n) => {
      const two = this.n === 2, dx = g.sw * g.sens * .95; x.lineWidth = 3; x.setLineDash([9, 8]); x.strokeStyle = two ? C[n] : 'rgba(255,255,255,.75)';
      for (const s of [-1, 1]) { const q = (g.cx + s * dx) * W; x.beginPath(); x.moveTo(q, 0); x.lineTo(q, H); x.stroke(); } x.setLineDash([]);
      const e = two ? dx * 2.2 : 1, a = g.lane === 0 ? [g.cx - dx, g.cx + dx] : g.lane > 0 ? [g.cx + dx, Math.min(1, g.cx + e)] : [Math.max(0, g.cx - e), g.cx - dx]; x.fillStyle = 'rgba(255,205,40,.22)'; if (g.present) x.fillRect(a[0] * W, 0, (a[1] - a[0]) * W, H);
      if (g.lm && g.present) {
        const P = i => [(1 - g.lm[i][0]) * W, g.lm[i][1] * H]; x.lineWidth = 7; x.lineCap = 'round'; x.strokeStyle = g.up ? '#ffd23a' : '#ffffff';
        for (const [i, j] of [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [24, 26], [25, 27], [26, 28]]) if (g.lm[i][2] > .3 && g.lm[j][2] > .3) { x.beginPath(); x.moveTo(...P(i)); x.lineTo(...P(j)); x.stroke(); }
        x.fillStyle = C[n]; for (const i of [15, 16, 0]) if (g.lm[i][2] > .3) { x.beginPath(); x.arc(...P(i), 8, 0, 7); x.fill(); }
      }
    });
  }
}

// HP jadi kamera: HP mengirim gerakan (bukan gambar) ke TV yang membuka halaman ini dengan akun sama.
export class PhoneLink {
  async open() { try { this.room = await window.claude?.use?.('room') || null; } catch { this.room = null; } return !!this.room; }
  send(gs) { this.room?.presence({ cam: { n: gs.length, p: gs.map(g => g.pack()) } }).catch(() => { }); }
  // TV memberi tahu HP jumlah pemain
  tell(n) { this.room?.presence({ tv: n }).catch(() => { }); }
  onPlayers(fn) { this.room?.onPeers(({ peers }) => { const p = peers.find(p => p.isMe && !p.sameTab && p.presence.tv); if (p) fn(p.presence.tv === 2 ? 2 : 1); }); }
  clear() { this.room?.presence({ cam: null }).catch(() => { }); }
  listen(fn) { if (!this.room) return; this.room.onPeers(({ peers }) => { const p = peers.find(p => p.isMe && !p.sameTab && p.presence.cam); fn(p && Array.isArray(p.presence.cam.p) ? p.presence.cam.p.slice(0, 2).map(c => clean(c || {})) : null); }, () => fn(null)); }
}
const num = (v, a, b) => Math.min(b, Math.max(a, Number(v) || 0));
const clean = c => ({ lane: Math.round(num(c.l, -1, 1)), jumps: num(c.j, 0, 1e9), up: !!c.u, both: !!c.b, present: !!c.p, x: num(c.x, -9, 9), steady: num(c.s, 0, 99) });
