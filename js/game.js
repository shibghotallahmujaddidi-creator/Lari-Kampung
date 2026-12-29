import * as T from '../lib/three.module.min.js';
import { GLTFLoader } from '../lib/addons/loaders/GLTFLoader.js';
import { RGBELoader } from '../lib/addons/loaders/RGBELoader.js';
import { EffectComposer } from '../lib/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from '../lib/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../lib/addons/postprocessing/OutputPass.js';
import { Pass } from '../lib/addons/postprocessing/Pass.js';
import { SEG, LANES, wind, loadMaterials, buildSegments, backdrop, buildObstacles, OB, starGeo, M } from './world.js';
import { BodyCam, PhoneLink } from './control.js';
import { bytes } from './bytes.js';
import { snd, unlock, mute, play, startMusic, stopMusic, say } from './sound.js';

const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), store = { get(k, d) { try { return localStorage.getItem('lk_' + k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('lk_' + k, v); } catch { } } };

// ---------- tingkat permainan ----------
const LEVEL = {
  santai: { v: 5.6, vMax: 6.6, gap: 3.3, gapMin: 2.8, air: 1.05, H: 1.45, hearts: 0, time: 90, full: .22, two: 0 },
  seru: { v: 7.6, vMax: 11, gap: 2.4, gapMin: 1.75, air: .92, H: 1.4, hearts: 3, time: 0, full: .2, two: .35 },
  jagoan: { v: 10, vMax: 17, gap: 1.8, gapMin: 1.15, air: .8, H: 1.35, hearts: 3, time: 0, full: .16, two: .6 },
};
let level = store.get('level', 'santai'), hero = store.get('p1', 'hadziq'), mate = store.get('p2', 'hizam'), quality = store.get('quality', 'auto'), sens = +store.get('sens', 1), NP = +store.get('players', 1) === 2 ? 2 : 1;
if (!LEVEL[level]) level = 'santai'; const WHO = ['hadziq', 'hizam', 'rafi', 'zahra']; if (!WHO.includes(hero)) hero = 'hadziq'; if (!WHO.includes(mate) || mate === hero) mate = WHO.find(k => k !== hero);

// ---------- gambar ----------
const G = { mode: 'load', dist: 0, v: 0, t: 0, next: 0, src: 'key' };
const PL = [0, 1].map(i => ({ i, x: 0, lane: 0, want: 0, y: 0, jt: -1, hearts: 3, stars: 0, inv: 0, shake: 0, stum: 0, force: null, cueK: '', gone: 0, last: 0, cp: new T.Vector3(1, 1.25, 3.3), ca: new T.Vector3(1, .88, 0) })), players = () => NP === 2 ? PL : [PL[0]];
const NAME = { hadziq: 'Hadziq', hizam: 'Hizam', rafi: 'Rafi', zahra: 'Zahra' };
const canvas = $('stage'), R = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.02; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(52, 16 / 9, .1, 1200); const cams = [0, 1].map(() => new T.PerspectiveCamera(54, 8 / 9, .1, 1200)); scene.fog = new T.Fog(0xc9dbe4, 40, 250);
const sun = new T.DirectionalLight(0xffedd0, 3.6); sun.position.set(-13, 17, 9); sun.target.position.set(0, 0, -12); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -26, right: 24, top: 20, bottom: -24, near: 1, far: 75 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .035; scene.add(sun, sun.target);
scene.add(new T.HemisphereLight(0xbfe0ff, 0x6d7a45, .35));
let comp, bloom, tier = 2;
// Satu gambar penuh, atau layar terbagi dua saat 2 pemain sedang berlari
class ViewPass extends Pass {
  render(r, w, rb) { const T_ = this.renderToScreen ? null : rb, W = rb.width, H = rb.height; r.setRenderTarget(T_); if (!split()) { r.clear(); r.render(scene, cam); return; }
    rb.scissorTest = true; for (let i = 0; i < 2; i++) { const x = i ? Math.ceil(W / 2) : 0, w2 = Math.floor(W / 2); rb.viewport.set(x, 0, w2, H); rb.scissor.set(x, 0, w2, H); r.setRenderTarget(T_); r.clear(); view(i); r.render(scene, cams[i]); }
    rb.scissorTest = false; rb.viewport.set(0, 0, W, H); rb.scissor.set(0, 0, W, H); view(-1); }
  constructor() { super(); this.needsSwap = false; }
}
function setTier(t) {
  tier = t; const dpr = Math.min(devicePixelRatio || 1, t === 2 ? 1.5 : 1) * (t === 0 ? .62 : 1), w = innerWidth, h = innerHeight;
  R.setPixelRatio(dpr); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); for (const c of cams) { c.aspect = w / 2 / h; c.updateProjectionMatrix(); }
  const sh = t === 2 ? 2048 : 1024; R.shadowMap.enabled = t > 0; if (sun.shadow.mapSize.x !== sh) { sun.shadow.mapSize.set(sh, sh); sun.shadow.map?.dispose(); sun.shadow.map = null; } scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  comp?.dispose(); comp = null;
  if (t === 2) { const rt = new T.WebGLRenderTarget(w * dpr, h * dpr, { type: T.HalfFloatType, samples: 4 }); comp = new EffectComposer(R, rt); comp.setPixelRatio(dpr); comp.setSize(w, h); comp.addPass(new ViewPass()); bloom = new UnrealBloomPass(new T.Vector2(w / 2, h / 2), .2, .55, .92); comp.addPass(bloom); comp.addPass(new OutputPass()); }
  $('q').textContent = 'Gambar: ' + (quality === 'auto' ? 'otomatis' : ['ringan', 'sedang', 'tinggi'][t]);
}
addEventListener('resize', () => setTier(tier));
const split = () => NP === 2 && ['play', 'count', 'hold'].includes(G.mode);
// Sebelum menggambar layar pemain i: tampilkan hanya tokoh, bintang, dan rintangan jatuh miliknya
function view(i) { for (const p of PL) { const on = i < 0 || p.i === i; if (p.H) p.H.root.visible = on && !p.blink && players().includes(p); p.stars3d.visible = i < 0 ? p.i === 0 : on; p.blob.visible = on && tier === 0 && players().includes(p); } for (const o of active) topple(o, Math.max(0, i)); }
$('q').onclick = () => { const o = ['auto', '2', '1', '0']; quality = o[(o.indexOf(quality) + 1) % 4]; store.set('quality', quality); setTier(quality === 'auto' ? (isTV ? 0 : 2) : +quality); slow = 0; };
const isTV = /TV|Tizen|Web0S|webOS|BRAVIA|AFT|GoogleTV|VIDAA|Hisense|Toshiba/i.test(navigator.userAgent);

// ---------- isi dunia ----------
const world = new T.Group(); scene.add(world); let segs = [], order = [], protos, pools = {}, active = [], stars = []; const heroes = {};
const spark = { n: 0, p: [], mesh: null };
async function build() {
  const bar = v => { $('bar').style.width = Math.round(v * 100) + '%'; }; let a = 0, b = 0, c = 0; const up = () => bar(a * .4 + b * .4 + c * .2);
  await Promise.all([document.fonts.load('800 80px "Baloo 2"').catch(() => { }), loadMaterials(v => { a = v; up(); }), (async () => { const h = (q => { const t = new T.DataTexture(q.data, q.width, q.height, T.RGBAFormat, q.type); t.minFilter = t.magFilter = T.LinearFilter; t.flipY = true; t.needsUpdate = true; return t; })(new RGBELoader().parse((await bytes('env')).buffer)); h.mapping = T.EquirectangularReflectionMapping; const pm = new T.PMREMGenerator(R); scene.environment = pm.fromEquirectangular(h).texture; scene.environmentIntensity = .72; h.dispose(); c = 1; up(); })(),
  ...WHO.map(async n => { const g = await new GLTFLoader().parseAsync((await bytes(n)).buffer, ''); g.scene.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; if (o.material.name === 'brow') { o.castShadow = false; o.material.depthWrite = false; } } }); const mix = new T.AnimationMixer(g.scene), act = {}; for (const k of g.animations) { act[k.name] = mix.clipAction(k); act[k.name].play().setEffectiveWeight(0); } const on = [], off = []; g.scene.traverse(o => { const k = o.material?.name || ''; if (/^(helm|hh_)/.test(k)) on.push(o); if (/^(scalp|hair)$/.test(k)) off.push(o); if (k === 'hair') o.castShadow = false; }); heroes[n] = { root: g.scene, mix, act, w: {}, on, off }; b += .25; up(); })]);
  const S = buildSegments(); segs = S; S.forEach(s => { s.visible = false; world.add(s); }); scene.add(backdrop());
  protos = buildObstacles(); for (const k in protos) { pools[k] = []; for (let i = 0; i < 7; i++) { const g = protos[k].clone(); g.visible = false; world.add(g); pools[k].push(g); } }
  const sg = starGeo(); for (const p of PL) { p.stars3d = new T.InstancedMesh(sg, M.gold, 90); p.stars3d.castShadow = true; p.stars3d.frustumCulled = false; scene.add(p.stars3d); }
  const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.BufferAttribute(new Float32Array(180 * 3), 3)); pg.setAttribute('color', new T.BufferAttribute(new Float32Array(180 * 3), 3)); const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#fff'); gr.addColorStop(.3, 'rgba(255,255,255,.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  spark.mesh = new T.Points(pg, new T.PointsMaterial({ size: .22, map: new T.CanvasTexture(cv), vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false })); spark.mesh.frustumCulled = false; scene.add(spark.mesh); for (let i = 0; i < 180; i++) spark.p.push({ l: 0 });
  for (const p of PL) { p.blob = new T.Mesh(new T.PlaneGeometry(1.1, 1.1), new T.MeshBasicMaterial({ map: spark.mesh.material.map, color: 0x000000, transparent: true, opacity: .42, depthWrite: false })); p.blob.rotation.x = -Math.PI / 2; scene.add(p.blob); }
  setHero(hero); resetTrack(); setTier(quality === 'auto' ? (isTV ? 0 : 2) : +quality); R.compile(scene, cam);
}
// Kalau dua pemain memilih tokoh yang sama, tokohnya bertukar
function setHero(n, i = 0) { if (i) { if (n === hero) hero = mate; mate = n; } else { if (n === mate) mate = hero; hero = n; } store.set('p1', hero); store.set('p2', mate); for (const k in heroes) scene.remove(heroes[k].root); PL[0].name = hero; PL[1].name = mate; for (const p of players()) { p.H = heroes[p.name]; scene.add(p.H.root); for (const k in p.H.act) { p.H.w[k] = 0; p.H.act[k].setEffectiveWeight(0); } } mark(); }
function anim(H, n, dt, sp = 8) { for (const k in H.act) { const t = k === n ? 1 : 0; H.w[k] += (t - H.w[k]) * Math.min(1, dt * sp); H.act[k].setEffectiveWeight(H.w[k]); } }

// ---------- jalan & rintangan ----------
const fresh = () => ({ x: 0, lane: 0, want: 0, y: 0, jt: -1, hearts: 3, stars: 0, inv: 0, shake: 0, stum: 0, force: null, fo: null, cueK: '', gone: 0 });
let bag = [0, 1, 2, 3, 4, 5];
function nextSeg(prev) { let s; do { s = bag[Math.floor(Math.random() * bag.length)]; } while (order.some(o => o.i === s)); return s; }
function resetTrack() {
  order.forEach(o => segs[o.i].visible = false); order = []; for (const i of [0, 3, 1, 5, 2]) { order.push({ i, z: SEG / 3 - order.length * SEG }); segs[i].visible = true; }
  active.forEach(o => { o.g.visible = false; pools[o.k].push(o.g); }); active = []; stars = []; Object.assign(G, { dist: 0, t: 0, next: 26, lastFree: 0, rows: 0 }); for (const p of PL) Object.assign(p, fresh());
}
const LOW = Object.keys(OB).filter(k => OB[k].low), TALL = Object.keys(OB).filter(k => !OB[k].low), any = a => a[Math.floor(Math.random() * a.length)];
function put(k, l, d) { const g = pools[k].pop(); if (!g) return; g.visible = true; g.position.set(LANES[l + 1], 0, 0); g.rotation.set(0, OB[k].low ? (Math.random() - .5) * .12 : 0, 0); active.push({ k, l, d, g, low: OB[k].low, len: OB[k].len, hit: [0, 0], ry: g.rotation.y }); }
function topple(o, i) { const h = o.low ? Math.max(0, o.hit[i] - 1) : 0; o.g.rotation.x = -h * 1.45; o.g.position.z = o.z - h * 1.1; }
function line(l, d, n, arc = 0, L) { for (let i = 0; i < n; i++) { const q = n > 1 ? i / (n - 1) : .5; stars.push({ l, d: d + i * 1.5, y: .75 + (arc ? Math.sin(q * Math.PI) * arc : 0), r: Math.random() * 6, got: [0, 0] }); } }
function spawnRow(L) {
  const d = G.next, gap = Math.max(L.gapMin, L.gap - G.t * .006) * G.v; G.rows++;
  const teach = G.rows <= 4; // awal permainan: belajar satu gerakan dulu
  if (teach ? G.rows % 2 === 0 : Math.random() < L.full) { const k = any(LOW); for (const l of [-1, 0, 1]) put(k, l, d); const l = G.lastFree; line(l, d - 3, 5, 1.05); G.lastFree = l; }
  else {
    let free = any([-1, 0, 1]); const two = !teach && Math.random() < L.two, o = [-1, 0, 1].filter(l => l !== free); if (teach) { const hit = G.lastFree; free = hit === 0 ? any([-1, 1]) : 0; put(any(TALL), hit, d); } else if (two) { put(any(TALL), o[0], d); put(any(TALL), o[1], d); } else { const l = any(o); put(Math.random() < .6 ? any(TALL) : any(LOW), l, d); if (Math.random() < .35) put(any(LOW), o.find(q => q !== l), d); }
    line(free, d - 3, 5); G.lastFree = free;
  }
  if (Math.random() < .55) line(G.lastFree, d + gap * .38, 3); G.next = d + Math.max(9, gap);
}
function burst(x, y, z, n, c, sp = 2.6) { for (let i = 0; i < n; i++) { const p = spark.p[spark.n = (spark.n + 1) % 180]; Object.assign(p, { x, y, z, l: 1, vx: (Math.random() - .5) * sp, vy: Math.random() * sp, vz: (Math.random() - .5) * sp, c }); } }

// ---------- input ----------
const gStar = new T.Color(1, .72, .2), gDust = new T.Color(.35, .3, .24);
const body = new BodyCam($('vid'), $('prev')), phone = new PhoneLink(); body.setSens(sens); body.setPlayers(NP); let remote = null;
const poses = () => G.src === 'cam' ? body.gs : G.src === 'hp' ? remote : null, pose = i => poses()?.[i] || null;
function jump(p) { if (p.jt < 0 && G.mode === 'play') { p.jt = 0; play.jump(); } }
const steer = (p, d) => { p.want = clamp(p.want + d, -1, 1); };
const Y = e => { const r = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd', ' ': 'u', a: 'l', d: 'r', w: 'u', Enter: 'ok', Escape: 'x', GoBack: 'x', BrowserBack: 'x', Backspace: 'x' }; return r[e.key] || r[e.key.toLowerCase?.()]; };
addEventListener('keydown', e => {
  const k = Y(e); if (!k) return;
  if (G.mode === 'play' || G.mode === 'count') { if (k === 'x') return pause(true); if (k === 'ok') return; e.preventDefault(); if (e.repeat) return; const p = NP === 2 && e.key.startsWith('Arrow') ? PL[1] : PL[0]; if (k === 'l') steer(p, -1); if (k === 'r') steer(p, 1); if (k === 'u') jump(p); return; } // berdua: A/D/W pemain 1, panah pemain 2
  if (k === 'x') { e.preventDefault(); return toMenu(); }
  if ('lrud'.includes(k) && e.key.startsWith('Arrow')) { e.preventDefault(); focusMove(k); }
});
function focusMove(k) { // navigasi remote TV
  const L = [...document.querySelectorAll('.panel.on button,#corner button')].filter(b => b.offsetParent && !b.disabled), f = document.activeElement; if (!L.includes(f)) return L[0]?.focus(); const a = f.getBoundingClientRect(), cx = a.x + a.width / 2, cy = a.y + a.height / 2; let best, bs = 1e9;
  for (const b of L) { if (b === f) continue; const q = b.getBoundingClientRect(), dx = q.x + q.width / 2 - cx, dy = q.y + q.height / 2 - cy, m = { l: -dx, r: dx, u: -dy, d: dy }[k], s = 'lr'.includes(k) ? Math.abs(dy) : Math.abs(dx); if (m > 8) { const c = m + s * 2.2; if (c < bs) { bs = c; best = b; } } } best?.focus();
}
const TP = () => NP === 2 && tx > innerWidth / 2 ? PL[1] : PL[0]; let tx = 0, ty = 0, moved = false; canvas.addEventListener('pointerdown', e => { tx = e.clientX; ty = e.clientY; moved = false; }); canvas.addEventListener('pointermove', e => { if (!e.buttons || moved || G.mode !== 'play' || G.src !== 'key') return; const dx = e.clientX - tx, dy = e.clientY - ty; if (Math.abs(dx) > 45) { steer(TP(), Math.sign(dx)); moved = true; } else if (dy < -45) { jump(TP()); moved = true; } });

// ---------- alur layar ----------
const panels = ['load', 'menu', 'ready', 'link', 'over', 'pause', 'phone']; function show(p) { for (const q of panels) $(q).classList.toggle('on', q === p); $('hud').classList.toggle('on', ['play', 'count', 'hold'].includes(G.mode)); document.body.classList.toggle('two', NP === 2); $('camBox').classList.toggle('on', G.src === 'cam' && body.on && G.mode !== 'menu'); $('camBox').classList.toggle('big', p === 'ready' || p === 'phone'); setTimeout(() => { const P = p && $(p); (P?.querySelector('[data-first]') || P?.querySelector('button'))?.focus({ preventScroll: true }); }, 30); }
const bestKey = () => (NP === 2 ? 'duo_' : 'best_') + level;
function mark() { document.querySelectorAll('[data-hero]').forEach(b => b.setAttribute('aria-pressed', b.dataset.hero === hero)); document.querySelectorAll('[data-mate]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mate === mate)); $('mateRow').hidden = NP !== 2; document.querySelectorAll('[data-level]').forEach(b => b.setAttribute('aria-pressed', b.dataset.level === level)); document.querySelectorAll('[data-sens]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.sens === sens)); document.querySelectorAll('[data-n]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.n === NP)); $('who').textContent = NP === 2 ? 'Pemain 1 (di kiri)' : 'Siapa yang lari?'; $('how').textContent = NP === 2 ? 'Berdiri berdampingan. Yang di kiri jadi pemain 1.' : 'Geser badan ke kiri dan kanan. Angkat tangan untuk melompat.'; $('goKey').textContent = NP === 2 ? 'Pakai keyboard' : 'Pakai remote / keyboard'; const s = +store.get(bestKey(), 0); $('best').textContent = s ? `Rekor bintang di tingkat ini: ${s}` : 'Belum ada rekor di tingkat ini'; }
document.querySelectorAll('[data-hero]').forEach(b => b.onclick = () => { unlock(); setHero(b.dataset.hero); play.tick(1); });
document.querySelectorAll('[data-mate]').forEach(b => b.onclick = () => { unlock(); setHero(b.dataset.mate, 1); play.tick(1); });
document.querySelectorAll('[data-level]').forEach(b => b.onclick = () => { unlock(); level = b.dataset.level; store.set('level', level); mark(); play.tick(); });
document.querySelectorAll('[data-sens]').forEach(b => b.onclick = () => { sens = +b.dataset.sens; store.set('sens', sens); body.setSens(sens); mark(); });
document.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { unlock(); NP = +b.dataset.n; store.set('players', NP); body.setPlayers(NP); phone.tell(NP); setHero(hero); show('menu'); b.focus(); play.tick(1); });
function toMenu() { G.mode = 'menu'; stopMusic(); body.stop(); G.src = 'key'; resetTrack(); mark(); show('menu'); }
const camMsg = e => e.name === 'NotAllowedError' ? 'Kamera belum diizinkan. Kalau halaman memuat ulang sendiri, tekan “Main pakai kamera” sekali lagi. Kalau tetap gagal, buka halaman ini di browser Chrome pada laptop.' : e.name === 'NotFoundError' ? 'Kamera tidak ditemukan. Colokkan webcam, lalu coba lagi. Di TV yang tidak mengenali webcam, pakai laptop dengan kabel HDMI atau HP sebagai kamera.' : e.name === 'NotReadableError' ? 'Kamera sedang dipakai aplikasi lain. Tutup aplikasi itu lalu coba lagi.' : 'Pengenal gerakan gagal dimuat (' + (e.message || e) + '). Coba muat ulang halaman.';
async function useCam(then) { unlock(); $('msg').textContent = ''; const b = $('goCam'); b.disabled = true; try { await body.start(t => $('msg').textContent = t + '…'); $('msg').textContent = ''; then(); } catch (e) { body.stop(); $('msg').textContent = camMsg(e); } b.disabled = false; }
$('goCam').onclick = () => useCam(() => { G.src = 'cam'; ready(); });
$('goKey').onclick = () => { unlock(); G.src = 'key'; count(); };
$('goHp').hidden = !window.claude; // mode HP hanya ada di versi Claude
$('goHp').onclick = async () => { unlock(); G.mode = 'link'; show('link'); $('linkMsg').textContent = 'Menghubungkan…'; if (!phone.room && !await phone.open()) { $('linkMsg').textContent = 'Mode ini hanya jalan kalau halaman dibuka dengan akun Claude yang sama di TV dan HP.'; return; } $('linkMsg').textContent = 'Menunggu HP…'; phone.tell(NP); if (!phone.listening) { phone.listening = 1; phone.listen(p => { remote = p; if (p && G.mode === 'link') { G.src = 'hp'; ready(); } }); } else if (remote) { G.src = 'hp'; ready(); } };
$('bePhone').onclick = async () => { unlock(); $('linkMsg').textContent = 'Menyalakan kamera HP…'; if (!phone.room && !await phone.open()) { $('linkMsg').textContent = 'Tidak bisa terhubung. Masuk ke akun Claude yang sama di HP ini.'; return; } try { await body.start(t => $('linkMsg').textContent = t + '…'); } catch (e) { body.stop(); $('linkMsg').textContent = camMsg(e); return; } G.src = 'cam'; G.mode = 'phone'; phone.onPlayers(n => body.setPlayers(n)); body.onpose = gs => { for (const g of gs) if (!g.centered && g.steady > 25) { g.center(); g.centered = 1; } phone.send(gs); $('phoneMsg').textContent = gs.map((g, i) => (gs.length > 1 ? `Pemain ${i + 1}: ` : '') + (!g.present ? 'belum terlihat' : ['kiri', 'tengah', 'kanan'][g.lane + 1] + (g.up ? ' + lompat' : ''))).join(' · '); }; show('phone'); };
$('recenter').onclick = () => body.center(); document.querySelectorAll('[data-menu]').forEach(b => b.onclick = () => { if (G.mode === 'phone') { phone.clear(); body.onpose = null; } toMenu(); });
let hold = 0, okT = 0;
function ready() { G.mode = 'ready'; hold = okT = 0; resetTrack(); show('ready'); say(NP === 2 ? 'Berdiri berdampingan ya, sampai badan kalian kelihatan semua' : 'Berdiri di tengah ya, sampai badanmu kelihatan semua', true); }
let cdT = 0, cdN = 0; function count() { resetTrack(); const L = LEVEL[level]; G.v = L.v; G.mode = 'count'; cdT = 0; cdN = 0; for (const p of PL) { p.hearts = L.hearts; p.last = pose(p.i)?.jumps ?? 0; p.cp.copy(C.p); p.ca.copy(C.a); } show(null); $('nm0').textContent = NP === 2 ? NAME[PL[0].name] : ''; $('nm1').textContent = NAME[PL[1].name]; hud(); }
const timed = L => L.time || (NP === 2 ? 90 : 0); // berdua: 90 detik, tidak ada yang kalah
function pause(p, why = '') { if (p && G.mode === 'play') { G.mode = 'hold'; G.auto = why === 'hilang'; $('pauseT').textContent = G.auto ? (NP === 2 ? 'Kalian di mana?' : 'Kamu di mana?') : 'Istirahat dulu'; $('pauseS').textContent = G.auto ? 'Kembali ke depan kamera, permainan lanjut sendiri.' : ''; stopMusic(); show('pause'); if (G.auto) say('Kamu di mana? Kembali ke depan kamera ya', true); } else if (!p && G.mode === 'hold') { G.mode = 'play'; show(null); startMusic(); } }
$('resume').onclick = () => pause(false); $('again').onclick = () => { if (G.src === 'key') count(); else ready(); };
$('mute').onclick = () => { unlock(); mute(!snd.muted); $('mute').textContent = snd.muted ? 'Suara: mati' : 'Suara: hidup'; }; $('pp').onclick = () => G.mode === 'play' ? pause(true) : pause(false);
$('full').onclick = () => { const e = document.documentElement; if (document.fullscreenElement) document.exitFullscreen(); else (e.requestFullscreen?.() || Promise.resolve()).catch(() => { }); };
function finish(win) {
  G.mode = 'over'; stopMusic(); hold = 0; G.win = win; play.win(); const two = NP === 2, sum = players().reduce((a, p) => a + p.stars, 0), b = +store.get(bestKey(), 0), rec = sum > b; if (rec) store.set(bestKey(), sum);
  $('overT').textContent = win ? 'Sampai rumah!' : 'Hebat, larinya jauh!'; $('overStar').textContent = PL[0].stars; $('overDist').textContent = two ? '' : Math.round(G.dist) + ' m'; $('duo').hidden = !two; $('solo').hidden = two;
  if (two) for (const p of PL) { $('dn' + p.i).textContent = NAME[p.name]; $('ds' + p.i).textContent = p.stars; }
  $('overRec').textContent = (two ? `Berdua dapat ${sum} bintang. ` : '') + (rec ? 'Rekor baru!' : b ? 'Rekor: ' + b + ' bintang' : ''); $('overHint').hidden = G.src === 'key'; show('over');
  say((win ? 'Hore, sampai rumah! ' : 'Hebat! ') + (two ? 'Berdua dapat ' : 'Kamu dapat ') + sum + ' bintang' + (G.src !== 'key' ? '. Angkat dua tangan untuk main lagi' : ''), true);
}
const HEART = '<path d="M12 21C5 15.500 2 12 2 8a5 5 0 0 1 10-1.500A5 5 0 0 1 22 8c0 4-3 7.500-10 13z"/>';
function hud() { const L = LEVEL[level], tm = timed(L); for (const p of players()) $('st' + p.i).textContent = p.stars; $('nDist').textContent = Math.round(G.dist); $('hearts').innerHTML = L.hearts && NP === 1 ? Array.from({ length: L.hearts }, (_, i) => `<svg viewBox="0 0 24 24" class="${i < PL[0].hearts ? '' : 'off'}">${HEART}</svg>`).join('') : ''; $('prog').hidden = !tm; if (tm) $('progB').style.width = clamp(G.t / tm * 100, 0, 100) + '%'; }
const ICON = { up: '<path d="M8 11V5a1.500 1.500 0 0 1 3 0v5V3.500a1.500 1.500 0 0 1 3 0V10 4.800a1.500 1.500 0 0 1 3 0V11 7.500a1.500 1.500 0 0 1 3 0V14c0 5-3 8-7 8-3.500 0-5-1.500-7-5l-2.200-4a1.500 1.500 0 0 1 2.600-1.500z"/>', l: '<path d="M11 4 3 12l8 8v-5h10V9H11z"/>', r: '<path d="m13 4 8 8-8 8v-5H3V9h10z"/>' };
function cue(p, k) { if (k === p.cueK) return; p.cueK = k; const c = $('cue' + p.i); if (!k) { c.classList.remove('on'); return; } c.innerHTML = `<svg viewBox="0 0 24 24">${ICON[k]}</svg><b>${{ up: 'Angkat tangan!', l: 'Kiri', r: 'Kanan' }[k]}</b>`; c.className = 'cue on ' + k; if (NP === 1) say({ up: 'Lompat!', l: 'Kiri!', r: 'Kanan!' }[k]); }

// ---------- langkah permainan ----------
const blocked = (l, d, tall) => active.some(q => q.l === l && Math.abs(q.d - d) < 3 && (!tall || !q.low));
function runPlayer(p, dt, L) {
  const q = pose(p.i), easy = level === 'santai';
  if (q) { p.want = q.lane; if (q.jumps !== p.last) { p.last = q.jumps; if (G.t > 0) jump(p); } p.gone = q.present ? 0 : p.gone + dt; } else p.gone = G.src === 'key' ? 0 : p.gone + dt;
  p.stum = Math.max(0, p.stum - dt); p.inv = Math.max(0, p.inv - dt); if (p.fo) { if (p.fo.z > p.fo.len / 2 + .9 || p.fo.z < -9) p.fo = null; else p.inv = Math.max(p.inv, .3); } p.lane = p.fo ? p.force : p.want; /* tetap di samping sampai rintangan lewat */ let near = null;
  for (const o of active) {
    if (o.hit[p.i]) continue;
    if (Math.abs(o.z) < o.len / 2 + .22 && Math.abs(p.x - LANES[o.l + 1]) < .82 && p.inv <= 0 && (o.low ? p.y < (easy ? .22 : .42) : p.y < 2)) {
      o.hit[p.i] = 1; p.shake = .5; p.stum = .7; p.inv = 1.7; play.bump(); burst(p.x, .7, -.6, 12, gDust, 3); p.fo = o.low ? null : o; p.force = o.low ? null : [0, -1, 1].find(l => l !== o.l && !blocked(l, o.d, true)) ?? 0;
      if (L.hearts && NP === 1) { p.hearts--; const h = $('hurt'); h.classList.remove('go'); void h.offsetWidth; h.classList.add('go'); if (p.hearts <= 0) { hud(); finish(false); return; } } if (NP === 1) say(any(['Ups!', 'Aduh!', 'Ayo lagi!']));
    }
    const eta = -o.z / Math.max(1, G.v); if (eta > .12 && eta < (easy ? 2.1 : 1.5) && o.l === p.lane && !o.hit[p.i] && (!near || eta < near.eta)) near = { o, eta };
  }
  let k = ''; if (near && (easy || G.t < 40)) { if (near.o.low) k = p.jt < 0 && near.eta < (easy ? 1.15 : .95) ? 'up' : ''; else { const st = l => stars.some(s => s.l === l && Math.abs(s.d - near.o.d) < 4) ? .5 : 0, f = [0, -1, 1].filter(l => l !== near.o.l && !blocked(l, near.o.d, true)).sort((a, b) => Math.abs(a - p.lane) - st(a) - Math.abs(b - p.lane) + st(b)); if (f.length) k = f[0] < p.lane ? 'l' : 'r'; } } cue(p, k);
  for (const s of stars) { const z = -(s.d - G.dist); if (!s.got[p.i] && Math.abs(z) < .75 && Math.abs(p.x - LANES[s.l + 1]) < (easy ? 1.15 : .85) && Math.abs(p.y + .75 - s.y) < 1.1) { s.got[p.i] = 1; p.stars++; play.star(); burst(LANES[s.l + 1], s.y, -.2, 9, gStar); } }
  $('lost' + p.i).classList.toggle('on', NP === 2 && p.gone > .8);
}
function update(dt) {
  const L = LEVEL[level], ps = poses(), W = players(); wind.value += dt; G.cl = (G.cl || 0) + dt;
  if (G.mode === 'ready') {
    const all = ps && W.every((_, i) => ps[i]?.present), some = ps?.some(q => q.present); okT = all ? (W.every((_, i) => ps[i].steady > 3) ? okT + dt : Math.max(0, okT - dt * .5)) : 0;
    const ok = okT > (NP === 2 ? .8 : 1.2) || G.said && all; $('readyT').textContent = ok ? 'Angkat tangan untuk mulai!' : all ? 'Bagus! Diam sebentar…' : NP === 2 ? (some ? 'Baru satu yang terlihat' : 'Berdiri berdampingan') : 'Berdiri di depan kamera';
    if (ok && !G.said) { G.said = 1; if (G.src === 'cam') body.center(); say('Angkat tangan untuk mulai!', true); } if (!all) G.said = 0;
    if (ok && ps.some(q => q.up)) { G.said = 0; if (G.src === 'cam') body.center(); count(); }
  }
  if (G.mode === 'over' && ps) { hold = ps.some(q => q.both) ? hold + dt : 0; $('holdB').style.width = clamp(hold / 1.2 * 100, 0, 100) + '%'; if (hold > 1.2) { hold = 0; count(); } }
  if (G.mode === 'hold' && G.auto && ps?.some(q => q.present)) pause(false);
  if (G.mode === 'count') { cdT += dt; const n = Math.floor(cdT / .8); if (n + 1 > cdN) { cdN = n + 1; const c = $('count'); c.textContent = n < 3 ? 3 - n : 'Lari!'; c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); if (n < 3) { play.tick(); say(['Tiga', 'Dua', 'Satu'][n], true); } else { play.tick(1); G.mode = 'play'; startMusic(level === 'jagoan' ? 134 : 116); for (const p of W) p.last = pose(p.i)?.jumps ?? 0; } } }
  const run = G.mode === 'play'; G.vNow = 0;
  if (run) {
    const tm = timed(L); G.t += dt; G.v = Math.min(L.vMax, L.v + G.t * .045); G.vNow = NP === 2 ? G.v : G.v * (1 - .55 * clamp(PL[0].stum / .7, 0, 1)); G.dist += G.vNow * dt; if (tm && G.t > tm) return finish(true);
    while (G.next < G.dist + 105 && !(tm && G.t > tm - 9)) spawnRow(L);
  }
  for (const o of active) { o.z = -(o.d - G.dist); for (const p of W) if (o.hit[p.i]) o.hit[p.i] = Math.min(2, o.hit[p.i] + dt * 2.5); }
  if (run) { for (const p of W) { runPlayer(p, dt, L); if (G.mode !== 'play') return; } if (W.every(p => p.gone > 1.2)) pause(true, 'hilang'); hud(); G.ft = (G.ft || 0) + dt; if (W.some(p => p.jt < 0) && G.ft > .29) { G.ft = 0; play.foot(); } } else for (const p of PL) cue(p, '');
  active = active.filter(o => { if (o.z > 9) { o.g.visible = false; o.g.rotation.x = 0; pools[o.k].push(o.g); return false; } topple(o, 0); return true; });
  stars = stars.filter(s => W.some(p => !s.got[p.i]) && s.d - G.dist > -6); const m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), one = new T.Vector3(1, 1, 1);
  for (const p of W) { let n = 0; for (const s of stars) { if (n >= 90) break; if (s.got[p.i]) continue; e.set(0, G.cl * 2.6 + s.r * .15 + s.d * .2, 0); m.compose(V3.set(LANES[s.l + 1], s.y + Math.sin(G.cl * 3 + s.d) * .05, -(s.d - G.dist)), q.setFromEuler(e), one); p.stars3d.setMatrixAt(n++, m); } p.stars3d.count = n; p.stars3d.instanceMatrix.needsUpdate = true; }
  // potongan jalan berputar
  for (const o of order) { o.z += G.vNow * dt; } if (order[0].z - SEG > 8) { const o = order.shift(); segs[o.i].visible = false; const i = nextSeg(), z = order.at(-1).z - SEG; order.push({ i, z }); segs[i].visible = true; } for (const o of order) segs[o.i].position.z = o.z;
  // tokoh
  const menu = ['menu', 'load', 'link', 'phone'].includes(G.mode), face = menu || G.mode === 'over' || G.mode === 'ready' || G.mode === 'count' && cdT < .5, side = G.mode === 'over' || menu || G.mode === 'ready';
  for (const p of W) {
    const { H } = p, tx = side && NP === 2 ? (p.i ? .52 : -.52) : LANES[p.lane + 1], px = p.x; p.x += (tx - p.x) * Math.min(1, dt * 9); const vx = (p.x - px) / Math.max(dt, .001);
    if (p.jt >= 0 && G.mode !== 'hold') { p.jt += dt; const q = p.jt / L.air; if (q >= 1) { p.jt = -1; p.y = 0; play.land(); burst(p.x, .08, .1, 7, gDust, 1.6); } else p.y = 4 * L.H * q * (1 - q); }
    const ry = face ? (menu || G.mode === 'ready' ? .3 : 0) : Math.PI - clamp(vx * .09, -.5, .5); p.ry = p.ry == null ? ry : p.ry + (ry - p.ry) * Math.min(1, dt * 7);
    H.root.position.set(p.x, p.y, 0); H.root.rotation.set(run ? -p.stum * .25 : 0, p.ry, run ? clamp(vx * -.035, -.2, .2) : 0); p.blink = run && p.inv > 0 && Math.floor(p.inv * 11) % 2 === 1;
    anim(H, G.mode === 'over' ? 'Cheer' : run ? (p.jt >= 0 && p.jt < L.air * .8 ? 'Jump' : 'Run') : G.mode === 'ready' && pose(p.i)?.up ? 'Cheer' : 'Idle', dt, p.jt >= 0 ? 14 : 9); H.act.Run.timeScale = run ? clamp(G.vNow / 6.6, .7, 1.7) : 1; H.mix.update(G.mode === 'hold' ? 0 : dt); if (G.mode === 'over') H.root.position.y = Math.abs(Math.sin(G.cl * 5 + p.i * 1.3)) * .16;
    // helm dipakai saat berlari, dilepas di menu dan saat menang supaya wajahnya kelihatan
    const helm = ['play', 'count', 'hold'].includes(G.mode); for (const o of H.on) o.visible = helm; for (const o of H.off) o.visible = !helm;
    p.blob.position.set(p.x, .015, 0); p.blob.scale.setScalar(1 - p.y * .22);
  }
  // percikan
  const pp = spark.mesh.geometry.attributes.position.array, pc = spark.mesh.geometry.attributes.color.array; spark.p.forEach((s, i) => { if (s.l > 0) { s.l -= dt * 1.9; s.x += s.vx * dt; s.y += s.vy * dt; s.z += (s.vz + G.vNow * .5) * dt; s.vy -= 4 * dt; const k = Math.max(0, s.l); pp.set([s.x, s.y, s.z], i * 3); pc.set([s.c.r * k, s.c.g * k, s.c.b * k], i * 3); } else pc.fill(0, i * 3, i * 3 + 3); }); spark.mesh.geometry.attributes.position.needsUpdate = spark.mesh.geometry.attributes.color.needsUpdate = true;
  // kamera film
  const kk = 1 - Math.exp(-dt * (run ? 7 : 3.2)), aim = (c, pos, at, P, A, shake, fov) => { pos.lerp(V3.set(...P), kk); at.lerp(V3.set(...A), kk); const s = shake * .16; c.position.set(pos.x + (Math.random() - .5) * s, pos.y + (Math.random() - .5) * s + (run ? Math.sin(G.dist * 1.9) * .012 : 0), pos.z); c.lookAt(at); if (Math.abs(c.fov - fov) > .05) { c.fov += (fov - c.fov) * kk; c.updateProjectionMatrix(); } };
  const chase = (p, a) => [[p.x * .62, 2.4 + p.y * .22, a < .75 ? 5.4 : a < 1.2 ? 4.3 : 3.75], [p.x * .72, 1 + p.y * .3, -4.5]], vf = run ? 54 + (G.v - 5) * .9 : 44;
  for (const p of W) p.shake = Math.max(0, p.shake - dt);
  if (split()) for (const p of W) { const [P, A] = chase(p, cams[p.i].aspect); aim(cams[p.i], p.cp, p.ca, P, A, p.shake, vf); }
  else { const tall = cam.aspect < 1, w = NP === 2 ? 1.12 : 1; let P, A; if (menu) { P = tall ? [.1, 1.5, 4.6 * w] : [1, 1.25, 3.3 * w]; A = tall ? [0, .25, 0] : [1, .88, 0]; } else if (G.mode === 'over') { P = tall ? [0, 1.5, 4.6 * w] : [(NP === 2 ? 0 : PL[0].x) + 1.1, 1.2, 3.5 * w]; A = [tall ? 0 : P[0], tall ? .2 : .85, 0]; } else if (G.mode === 'ready') { P = tall ? [0, 1.5, 5] : [1.15, 1.3, 3.7]; A = tall ? [0, .3, 0] : [1.15, .82, 0]; } else [P, A] = chase(PL[0], cam.aspect); aim(cam, C.p, C.a, P, A, PL[0].shake, run ? vf : menu ? 38 : 44); if (tall === false && G.mode === 'over') C.p.y = Math.max(C.p.y, .9); }
  if (!split()) view(-1);
}
const C = { p: new T.Vector3(1, 1.25, 3.3), a: new T.Vector3(1, .88, 0) }, V3 = new T.Vector3();
function draw() {
  if (comp) return comp.render(); if (!split()) return R.render(scene, cam);
  const w = innerWidth, h = innerHeight; R.setScissorTest(true); for (let i = 0; i < 2; i++) { R.setViewport(i * w / 2, 0, w / 2, h); R.setScissor(i * w / 2, 0, w / 2, h); view(i); R.render(scene, cams[i]); } R.setScissorTest(false); R.setViewport(0, 0, w, h); view(-1);
}
let last = 0, slow = 0, fast = 0, avg = 16; function frame(t) {
  if (!LK.stop) requestAnimationFrame(frame); const raw = t - last; last = t; const dt = clamp(raw / 1000, .001, .05); update(dt); draw();
  if (raw < 400) avg += (raw - avg) * .05; if (quality === 'auto' && document.visibilityState === 'visible' && G.cl > 4) { slow = avg > 27 ? slow + 1 : 0; if (slow > 70 && tier > 0) { setTier(tier - 1); slow = 0; avg = 16; } }
}
document.addEventListener('visibilitychange', () => { if (document.hidden && G.mode === 'play') pause(true); });
const LK = window.LK = { G, PL, cams, body, setPlayers(n) { NP = n; body.setPlayers(n); setHero(hero); show('menu'); }, update, draw, setTier, count, ready, toMenu, jump, cam, C, scene, get active() { return active; }, get R() { return R; }, sun, stop: false, finish, show };

show('load'); G.mode = 'load';
(async () => {
try { await build(); toMenu(); $('mute').textContent = 'Suara: hidup'; if (!LK.stop) requestAnimationFrame(t => { last = t; frame(t); }); LK.ok = 1; } catch (e) { console.error(e); $('loadT').textContent = 'Game gagal dimuat. Muat ulang halaman, atau coba di Chrome pada laptop. (' + (e.message || e) + ')'; }
})();
