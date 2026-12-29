// Dunia 3D: bahan (material), rumah, pohon, rintangan. Semua ukuran dalam meter.
import * as T from '../lib/three.module.min.js';
import { mergeGeometries } from '../lib/addons/utils/BufferGeometryUtils.js';

export const SEG = 36;            // panjang satu potongan jalan
export const LANES = [-1.6, 0, 1.6];
export const wind = { value: 0 };
const V = (x, y, z) => new T.Vector3(x, y, z);
let seed = 11;
export const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * (seed / 2147483647); };
const pick = a => a[Math.floor(rnd(0, a.length - 1e-6))];

export const M = {};
export async function loadMaterials(onProgress) {
  const L = new T.TextureLoader(); let n = 0; const total = 24;
  const tx = async (f, srgb = true, rep = true) => {
    const t = await L.loadAsync('tex/' + f); n++; onProgress(n / total);
    if (srgb) t.colorSpace = T.SRGBColorSpace;
    if (rep) t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = 8; return t;
  };
  const [road, roadN, grass, grassN, roof, roofN, plaster, plasterN, brick, brickN, concrete, wood, woodN, bark, barkN, ash, oak, palm, banana, tuft, trees, sky] = await Promise.all([
    tx('road.jpg'), tx('road_n.jpg', false), tx('grass.jpg'), tx('grass_n.jpg', false), tx('roof.jpg'), tx('roof_n.jpg', false), tx('plaster.jpg'), tx('plaster_n.jpg', false),
    tx('brick.jpg'), tx('brick_n.jpg', false), tx('concrete.jpg'), tx('wood.jpg'), tx('wood_n.jpg', false), tx('bark.jpg'), tx('bark_n.jpg', false),
    tx('leaf_ash.webp', true, false), tx('leaf_oak.webp', true, false), tx('palm.webp', true, false), tx('banana.webp', true, false), tx('tuft.webp', true, false), tx('trees.webp'), tx('sky.jpg', true, false)]);
  roadN.repeat.set(4, 8);
  const S = o => new T.MeshStandardMaterial(o), vc = { vertexColors: true };
  M.road = S({ map: road, normalMap: roadN, normalScale: new T.Vector2(.9, .9), roughness: .86 });
  M.grass = S({ map: grass, normalMap: grassN, roughness: .97, ...vc });
  M.roof = S({ map: roof, normalMap: roofN, roughness: .82, ...vc });
  M.plaster = S({ map: plaster, normalMap: plasterN, roughness: .92, ...vc });
  M.brick = S({ map: brick, normalMap: brickN, roughness: .92, ...vc });
  M.concrete = S({ map: concrete, roughness: .93, ...vc });
  M.wood = S({ map: wood, normalMap: woodN, roughness: .8, ...vc });
  M.bark = S({ map: bark, normalMap: barkN, roughness: .95, ...vc });
  M.paint = S({ roughness: .42, metalness: .0, ...vc });
  M.matte = S({ roughness: .85, ...vc });
  M.car = new T.MeshPhysicalMaterial({ roughness: .35, metalness: .15, clearcoat: 1, clearcoatRoughness: .08, ...vc });
  M.metal = S({ roughness: .38, metalness: .85, ...vc });
  M.glass = S({ color: 0x0d1a22, roughness: .06, metalness: .55, envMapIntensity: 1.6 });
  M.gold = S({ color: 0xffbe22, roughness: .22, metalness: .75, emissive: 0xd97a00, emissiveIntensity: .42 });
  const leaf = (map, amt, k = 1) => {
    const m = S({ map, alphaTest: .42, side: T.DoubleSide, roughness: .78, ...vc });
    m.onBeforeCompile = s => {
      s.uniforms.uWind = wind;
      s.vertexShader = 'uniform float uWind;\n' + s.vertexShader.replace('#include <begin_vertex>',
        `vec3 transformed=vec3(position); float wf=${amt.toFixed(3)}*${k ? 'uv.y' : 'uv.x'};
         transformed.x+=sin(uWind*1.7+position.z*.6+position.y*.8)*wf; transformed.z+=cos(uWind*1.3+position.x*.7)*wf*.6;`);
      // normal bola: kedua sisi daun disinari sama, tampak lebih lembut
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection=1.0; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;');
    };
    return m;
  };
  M.ash = leaf(ash, .09); M.oak = leaf(oak, .05); M.palm = leaf(palm, .16, 0); M.banana = leaf(banana, .1, 0); M.tuft = leaf(tuft, .07);
  M.far = new T.MeshBasicMaterial({ map: trees, transparent: true, fog: false, depthWrite: false });
  M.sky = new T.MeshBasicMaterial({ map: sky, side: T.BackSide, fog: false, depthWrite: false });
  return M;
}

// ---------- kumpulan geometri per bahan, digabung jadi sedikit draw call ----------
export class Kit {
  constructor() { this.b = {}; this.m = new T.Matrix4(); }
  at(x = 0, y = 0, z = 0, ry = 0) { this.m = new T.Matrix4().makeRotationY(ry).setPosition(x, y, z); return this; }
  add(g, mat, p = [0, 0, 0], color = 0xffffff, r = [0, 0, 0], s = 1) {
    g = g.index ? g.toNonIndexed() : g.clone();
    const m = new T.Matrix4().compose(V(...p), new T.Quaternion().setFromEuler(new T.Euler(...r)), Array.isArray(s) ? V(...s) : V(s, s, s));
    g.applyMatrix4(m).applyMatrix4(this.m);
    const n = g.attributes.position.count;
    if (!g.attributes.color) {
      const c = new T.Color(color), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
      g.setAttribute('color', new T.BufferAttribute(a, 3));
    }
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    g.morphAttributes = {}; (this.b[mat] = this.b[mat] || []).push(g); return this;
  }
  build() {
    const G = new T.Group();
    for (const k in this.b) {
      const me = new T.Mesh(mergeGeometries(this.b[k]), M[k]); this.b[k].forEach(g => g.dispose());
      me.castShadow = !['road', 'grass', 'far'].includes(k); me.receiveShadow = true; G.add(me);
    }
    this.b = {}; return G;
  }
}
export function box(w, h, d, s = 1) { // uv mengikuti ukuran asli
  const g = new T.BoxGeometry(w, h, d), u = g.attributes.uv, D = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; u.setXY(k, u.getX(k) * D[f][0] / s, u.getY(k) * D[f][1] / s); }
  return g;
}
const cyl = (a, b, h, n = 16) => new T.CylinderGeometry(a, b, h, n);
const lathe = (pts, n = 28) => new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), n);
function quad(a, b, c, d, su, sv) { // a-b bawah, c-d atas
  const g = new T.BufferGeometry(), p = [a, b, c, a, c, d], uv = [[0, 0], [su, 0], [su, sv], [0, 0], [su, sv], [0, sv]];
  g.setAttribute('position', new T.Float32BufferAttribute(p.flat(), 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv.flat(), 2)); g.computeVertexNormals(); return g;
}
function label(text, bg, fg, w = 512, h = 128) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  let f = h * .7; do { x.font = `800 ${f}px "Baloo 2",sans-serif`; f -= 2; } while (x.measureText(text).width > w * .9);
  x.fillText(text, w / 2, h * .56); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
  return new T.MeshStandardMaterial({ map: t, roughness: .6 });
}

// ---------- tanaman ----------
const UP = V(0, 1, 0);
function card(w, h, pos, dir, center, shade, roll = rnd(0, 6.28)) {
  const g = new T.PlaneGeometry(w, h); g.translate(0, h * .42, 0); g.rotateY(roll);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(UP, dir.clone().normalize())); g.translate(pos.x, pos.y, pos.z);
  const p = g.attributes.position, n = g.attributes.normal, v = V();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).sub(center); v.y += .5; v.normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  const c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) c.set([shade * .98, shade, shade * .86], i * 3);
  g.setAttribute('color', new T.BufferAttribute(c, 3)); return g.toNonIndexed();
}
function trunk(pts, r0, r1, n = 9, seg = 8) {
  const cv = new T.CatmullRomCurve3(pts), g = new T.TubeGeometry(cv, seg, 1, n), p = g.attributes.position, uv = g.attributes.uv, c = V(), v = V();
  for (let i = 0; i <= seg; i++) { cv.getPointAt(i / seg, c); const r = r0 + (r1 - r0) * i / seg; for (let j = 0; j <= n; j++) { const k = i * (n + 1) + j; v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r).add(c); p.setXYZ(k, v.x, v.y, v.z); const u = uv.getX(k), w = uv.getY(k); uv.setXY(k, w * 1.5, u * cv.getLength() * .5); } }
  g.computeVertexNormals(); return g;
}
export function tree(K, x, z, s = 1, mat = 'ash') {
  const h = 2.5 * s, lean = rnd(-.25, .25), c = V(x + lean, h + 1.5 * s, z), R = 2.1 * s;
  K.add(trunk([V(x, -.1, z), V(x + lean * .4, h * .5, z + .08), V(x + lean, h, z), V(x + lean * 1.2, h + 1.1 * s, z)], .22 * s, .08 * s), 'bark', [0, 0, 0], 0xb0a596);
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + rnd(0, .8), e = V(c.x + Math.cos(a) * R * .6, c.y + rnd(-.3, .5) * s, z + Math.sin(a) * R * .6); K.add(trunk([V(x + lean, h * .85, z), V((x + lean + e.x) / 2, h + .35 * s, (z + e.z) / 2), e], .09 * s, .025 * s, 6, 4), 'bark', [0, 0, 0], 0xa09484); }
  for (let i = 0; i < 95; i++) {
    const y = 1 - 2 * (i + .5) / 95, a = i * 2.39996, q = Math.sqrt(1 - y * y), d = V(Math.cos(a) * q, y * .8, Math.sin(a) * q), r = R * rnd(.3, .88), p = d.clone().multiplyScalar(r).add(c);
    const dir = d.clone().add(V(rnd(-.7, .7), rnd(-.2, .8), rnd(-.7, .7))); K.add(card(1.35 * s, 1.35 * s, p, dir, c, .5 + .5 * (r / R) * (.62 + .38 * y) + rnd(-.06, .1)), mat);
  }
}
function strip(len, w, droop, base, ry, tilt, shade, n = 6, fold = .35) { // pelepah melengkung
  const pos = [], uv = [], nor = [], col = [], P = [];
  for (let i = 0; i <= n; i++) { const t = i / n, a = tilt - droop * t * t; P.push([t ? P[i - 1][0] + Math.cos(a) * len / n : 0, t ? P[i - 1][1] + Math.sin(a) * len / n : 0]); }
  const put = (i, s) => { const [x, y] = P[i]; pos.push(x, y - Math.abs(s) * w * fold, s * w); uv.push(i / n, .5 + s * .5); nor.push(.15, 1, s * .5); const c = shade * (.75 + .3 * i / n); col.push(c, c, c * .85); };
  for (let i = 0; i < n; i++) for (const [a, b] of [[-1, 0], [0, 1]]) { put(i, a); put(i + 1, a); put(i + 1, b); put(i, a); put(i + 1, b); put(i, b); }
  const g = new T.BufferGeometry(); for (const [k, v, m] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(k, new T.Float32BufferAttribute(v, m));
  g.rotateY(ry); g.translate(...base); return g;
}
export function palm(K, x, z, h = 7) {
  const lx = rnd(-1.4, 1.4), lz = rnd(-.8, .8), top = V(x + lx, h, z + lz);
  K.add(trunk([V(x, -.1, z), V(x + lx * .25, h * .35, z + lz * .2), V(x + lx * .7, h * .75, z + lz * .7), top], .2, .11, 9, 12), 'bark', [0, 0, 0], 0xcabfae);
  for (let i = 0; i < 17; i++) { const lv = i % 3; K.add(strip(rnd(2.7, 3.4), .62, rnd(1.5, 2.0) + lv * .12, [top.x, h, top.z], i * 2.4, [1.0, .55, .08][lv], rnd(.75, 1.1)), 'palm'); }
  for (let i = 0; i < 6; i++) K.add(new T.SphereGeometry(.14, 10, 8), 'matte', [top.x + Math.cos(i) * .22, h - .16, top.z + Math.sin(i) * .22], 0x7a8f35);
}
export function bananaPlant(K, x, z, s = 1) {
  K.add(cyl(.09 * s, .15 * s, 1.5 * s, 10), 'matte', [x, .75 * s, z], 0x8f9a4e);
  for (let i = 0; i < 8; i++) K.add(strip(rnd(1.5, 2.1) * s, .3 * s, rnd(1.1, 1.9), [x, 1.45 * s, z], i * 2.4, rnd(.9, 1.35), rnd(.8, 1.1), 6, .25), 'banana');
}
const tuftG = (() => { const mk = r => { const g = new T.PlaneGeometry(1, .5); g.translate(0, .24, 0); g.rotateY(r); const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, .15); return g.toNonIndexed(); }; return mergeGeometries([mk(0), mk(1.57)]); })();
export const tuft = (K, x, z, s = 1, c = 0xffffff, y = 0) => K.add(tuftG, 'tuft', [x, y, z], c, [0, rnd(0, 3), 0], [s * rnd(.8, 1.2), s * rnd(.7, 1.3), s]);
function pot(K, x, z, s = 1) {
  K.add(lathe([[0, 0], [.13, 0], [.19, .27], [.22, .27], [.22, .33], [.18, .33], [.17, .28], [0, .28]], 18), 'matte', [x, 0, z], 0xb5623c, [0, 0, 0], s);
  const c = V(x, .5 * s, z); for (let i = 0; i < 13; i++) { const a = i * 2.4; K.add(card(.42 * s, .42 * s, V(x + Math.cos(a) * .05, .3 * s, z + Math.sin(a) * .05), V(Math.cos(a), rnd(.5, 1.6), Math.sin(a)), c, rnd(.75, 1.15)), 'oak'); }
}

// ---------- bangunan ----------
function gable(K, w, d, h, y, over = .7, col = 0xffffff, wall = 0xffffff) { // bubungan sejajar sumbu x
  const W = w / 2 + over, D = d / 2 + over, k = h / (d / 2), y0 = y - over * k, L = Math.hypot(D, D * k), t = .09;
  for (const [s, dy] of [[1, t], [-1, t]]) { const a = [-W * s, y0 + dy, D * s], b = [W * s, y0 + dy, D * s], c = [W * s, y + h + dy, 0], e = [-W * s, y + h + dy, 0]; K.add(quad(a, b, c, e, 2 * W / 1.9, L / 1.7), 'roof', undefined, col); K.add(quad([a[0], a[1] - t, a[2]], [e[0], e[1] - t, e[2]], [c[0], c[1] - t, c[2]], [b[0], b[1] - t, b[2]], 1, 1), 'wood', undefined, 0x8a7663); K.add(box(2 * W, .16, .05), 'paint', [0, y0 + .03, D * s], 0xf2ede2); }
  K.add(cyl(.12, .12, 2 * W, 8), 'roof', [0, y + h + t, 0], 0xe8d0c0, [0, 0, 1.5708]);
  for (const s of [1, -1]) { const g = quad([w / 2 * s, y, d / 2 * s], [w / 2 * s, y, -d / 2 * s], [w / 2 * s, y + h, 0], [w / 2 * s, y + h, 0], 2, 1); K.add(g, 'plaster', undefined, wall); }
}
function windowF(K, x, y, z, w = 1.1, h = 1.2, frame = 0xf4f1e8) {
  K.add(box(w, h, .04), 'glass', [x, y, z + .02]); for (const [a, b, c, e] of [[w + .16, .1, 0, h / 2], [w + .16, .1, 0, -h / 2], [.1, h, w / 2, 0], [.1, h, -w / 2, 0], [.05, h, 0, 0]]) K.add(box(a, b, .1), 'paint', [x + c, y + e, z + .04], frame);
  K.add(box(w + .3, .07, .2), 'concrete', [x, y - h / 2 - .06, z + .08], 0xffffff);
}
const WALLS = [0xf6e3b4, 0xbfe0d6, 0xf3c9b0, 0xe9ecef, 0xc9ddb0, 0xb9d3ea];
export function house(K, o = {}) { // depan menghadap +z lokal
  const w = o.w || rnd(6.5, 8.5), d = o.d || 6, h = 3, col = o.col ?? pick(WALLS), trim = pick([0x7a3b2a, 0x2f5d50, 0x31506e, 0x8a5a2b]);
  K.add(box(w, h, d, 2.6), 'plaster', [0, h / 2 + .2, 0], new T.Color(col).multiplyScalar(1.18)); K.add(box(w + .04, .6, d + .04, 2), 'plaster', [0, .5, 0], trim);
  K.add(box(w + 1, .22, d + 3, 2), 'concrete', [0, .08, .8], 0xf5f0e8); gable(K, w, d, 1.9, h + .2, .7, pick([0xffffff, 0xf0c0a8, 0xd9b8a8]), new T.Color(col).multiplyScalar(1.18));
  const f = d / 2; K.add(box(1.05, 2.15, .08, 1.2), 'wood', [0, 1.27, f + .02], new T.Color(trim).multiplyScalar(2)); K.add(box(1.25, .1, .14), 'paint', [0, 2.38, f + .03], 0xf4f1e8); for (const s of [1, -1]) K.add(box(.1, 2.2, .14), 'paint', [.58 * s, 1.27, f + .03], 0xf4f1e8);
  K.add(new T.SphereGeometry(.05, 10, 8), 'metal', [.38, 1.25, f + .1], 0xd8b45a); for (const s of [1, -1]) windowF(K, w * .31 * s, 1.75, f);
  const pw = w * .92, y = 2.75; for (const s of [1, -1]) { K.add(cyl(.09, .09, y - .2, 14), 'plaster', [pw / 2 * s, y / 2 + .1, f + 1.75], 0xffffff); K.add(box(.3, .35, .3), 'concrete', [pw / 2 * s, .35, f + 1.75], trim); }
  K.add(quad([-pw / 2 - .3, y - .12, f + 2.1], [pw / 2 + .3, y - .12, f + 2.1], [pw / 2 + .3, y + .55, f], [-pw / 2 - .3, y + .55, f], pw / 1.9, 1.3), 'roof'); K.add(box(pw + .6, .14, .06), 'paint', [0, y - .14, f + 2.1], 0xf2ede2);
  K.add(box(1.3, .07, .4, 1), 'wood', [-w * .27, .68, f + .75], 0xd8b088); for (const s of [1, -1]) K.add(box(.07, .45, .36), 'wood', [-w * .27 + .55 * s, .43, f + .75], 0xb08a68);
  for (const s of [-.8, .85, 1.35]) pot(K, s * w * .36, f + 1.95, rnd(1, 1.4));
}
export function mushola(K) {
  const w = 8, d = 7, h = 3.8, g = 0x1c7a52, wh = new T.Color(1.3, 1.3, 1.26); K.add(box(w + 1.6, .4, d + 3), 'concrete', [0, .15, .7], 0xffffff);
  K.add(box(w, h, d, 2.6), 'plaster', [0, h / 2 + .3, 0], wh); K.add(box(w + .5, .28, d + .5), 'paint', [0, h + .4, 0], g); K.add(box(w + .3, .4, d + .3), 'plaster', [0, h + .7, 0], wh);
  K.add(cyl(2.1, 2.1, .8, 32), 'plaster', [0, h + 1.2, 0], wh); K.add(cyl(2.16, 2.16, .14, 32), 'metal', [0, h + 1.6, 0], 0xd9b24c);
  const dome = r => lathe([[r, 0], [r * 1.09, r * .22], [r * 1.05, r * .5], [r * .85, r * .85], [r * .5, r * 1.15], [r * .18, r * 1.35], [.001, r * 1.52]], 36), cresc = (x, y, z, s) => { K.add(cyl(.03, .05, 1 * s, 8), 'metal', [x, y + .4 * s, z], 0xf0c860); K.add(new T.TorusGeometry(.2 * s, .04 * s, 8, 24, 4.6), 'metal', [x, y + 1.08 * s, z], 0xf0c860, [0, 0, 2.4]); };
  K.add(dome(2), 'car', [0, h + 1.62, 0], 0x1d8a5c); cresc(0, h + 4.6, 0, 1.1);
  const arch = (aw, ah) => { const s = new T.Shape(); s.moveTo(-aw / 2, 0); s.lineTo(aw / 2, 0); s.lineTo(aw / 2, ah * .6); s.quadraticCurveTo(aw / 2, ah * .85, 0, ah); s.quadraticCurveTo(-aw / 2, ah * .85, -aw / 2, ah * .6); return s; };
  const put = (x, aw, ah, y, m, c) => { K.add(new T.ExtrudeGeometry(arch(aw + .3, ah + .22), { depth: .08, bevelEnabled: false }), 'paint', [x, y - .08, d / 2], g); K.add(new T.ExtrudeGeometry(arch(aw, ah), { depth: .12, bevelEnabled: false }), m, [x, y, d / 2], c); };
  put(0, 1.6, 2.7, .35, 'wood', 0xc08a5a); for (const x of [-2.7, 2.7]) put(x, 1, 2, 1, 'glass');
  const mx = w / 2 + 1.5; K.add(box(1.5, 7.5, 1.5, 2.6), 'plaster', [mx, 3.75, 0], wh); for (const y of [3.4, 7.4]) K.add(box(1.9, .22, 1.9), 'paint', [mx, y, 0], g); for (const s of [1, -1]) for (const q of [1, -1]) K.add(cyl(.08, .08, 1.3, 10), 'plaster', [mx + .6 * s, 8.1, .6 * q], wh); K.add(box(1.8, .18, 1.8), 'paint', [mx, 8.8, 0], g); K.add(dome(.8), 'car', [mx, 8.85, 0], 0x1d8a5c); cresc(mx, 10.05, 0, .6);
}
export function warung(K) {
  K.add(box(4, .16, 3, 1.2), 'concrete', [0, .08, 0], 0xffffff); K.add(box(4, 2.6, .1, 1.3), 'wood', [0, 1.4, -1.4], 0xe0c4a2); for (const s of [1, -1]) K.add(box(.1, 2.6, 2.4, 1.3), 'wood', [1.95 * s, 1.4, -.2], 0xe0c4a2);
  K.add(box(3.9, .95, .1, 1.3), 'wood', [0, .6, 1], 0x9fd0c0); K.add(box(4.1, .08, .7), 'wood', [0, 1.1, .95], 0xf0d8b8);
  for (let i = 0; i < 12; i++) K.add(quad([-2.4 + i * .4, 2.35, 2.2], [-2 + i * .4, 2.35, 2.2], [-2 + i * .4, 2.95, .4], [-2.4 + i * .4, 2.95, .4], 1, 1), 'matte', undefined, i % 2 ? 0xf5f1e6 : 0xd8382f); K.add(quad([2.4, 2.35, 2.2], [-2.4, 2.35, 2.2], [-2.4, 2.95, .4], [2.4, 2.95, .4], 1, 1), 'matte', undefined, 0xb0453a);
  K.add(quad([-2.4, 2.95, .4], [2.4, 2.95, .4], [2.4, 2.6, -1.8], [-2.4, 2.6, -1.8], 2.4, 1.2), 'roof'); for (const s of [1, -1]) K.add(cyl(.04, .04, 2.35, 8), 'wood', [2.2 * s, 1.18, 2.1], 0xc0a080);
  const C = [0xe2342c, 0xf6b21b, 0x2a7bd1, 0x2fa357, 0xf08019, 0xe85a9b]; for (let r = 0; r < 3; r++) { K.add(box(3.6, .05, .35), 'wood', [0, 1.05 + r * .5, -1.15], 0xd0b090); for (let i = 0; i < 13; i++) K.add(box(.2, rnd(.22, .36), .14), 'paint', [-1.6 + i * .27, 1.24 + r * .5, -1.12], pick(C)); }
  for (let i = 0; i < 4; i++) { K.add(cyl(.1, .1, .28, 14), 'glass', [-1.5 + i * .3, 1.28, .95]); K.add(cyl(.105, .105, .05, 14), 'paint', [-1.5 + i * .3, 1.44, .95], pick(C)); }
  for (let i = 0; i < 9; i++) K.add(strip(.34, .05, 1.2, [1 + (i % 3) * .28, 2.3, 1.5], i * .7, -.6, 1, 3, 0), 'matte'); K.add(box(1.3, .06, .3, 1), 'wood', [.4, .48, 1.9], 0xd8b088); for (const s of [1, -1]) K.add(box(.06, .45, .28), 'wood', [.4 + .5 * s, .24, 1.9], 0xb08a68);
}
function pole(K, x) { // tiang listrik; kabel menyambung ke segmen berikutnya
  K.add(cyl(.11, .17, 8, 12), 'concrete', [x, 4, 0], 0xffffff); K.add(box(1.5, .1, .1), 'concrete', [x, 7.4, 0], 0xd0d0d0);
  for (const o of [-.65, 0, .65]) { K.add(cyl(.045, .06, .16, 8), 'paint', [x + o, 7.53, 0], 0x6b3b28); K.add(new T.TubeGeometry(new T.QuadraticBezierCurve3(V(x + o, 7.62, 0), V(x + o, 6.5, -SEG / 2), V(x + o, 7.62, -SEG)), 14, .013, 4), 'matte', [0, 0, 0], 0x15181a); }
}
function bunting(K, z, y = 6.2) {
  const c = new T.QuadraticBezierCurve3(V(-4.6, y, z), V(0, y - 1.2, z), V(4.6, y, z)); K.add(new T.TubeGeometry(c, 14, .012, 4), 'matte', [0, 0, 0], 0xeeeeee);
  for (let i = 1; i < 22; i++) { const p = c.getPoint(i / 22), s = new T.Shape([new T.Vector2(-.17, 0), new T.Vector2(.17, 0), new T.Vector2(0, -.42)]), a = rnd(-.25, .25); K.add(new T.ShapeGeometry(s), 'matte', [p.x, p.y, p.z], i % 2 ? 0xe01f26 : 0xf8f8f4, [a, 0, 0]); K.add(new T.ShapeGeometry(s), 'matte', [p.x, p.y, p.z - .004], i % 2 ? 0xc01a20 : 0xe4e4e0, [-a, Math.PI, 0]); }
  for (const s of [1, -1]) K.add(cyl(.05, .06, y + .1, 8), 'wood', [4.6 * s, y / 2, z], 0xd6c39a);
}
function wall(K, x, z0, z1, h = 1.1, col = 0xf4efe4) { const L = z0 - z1, z = (z0 + z1) / 2; K.add(box(.18, h, L, 2.6), 'plaster', [x, h / 2, z], new T.Color(col).multiplyScalar(1.18)); K.add(box(.3, .1, L), 'concrete', [x, h + .04, z], 0xffffff); for (let q = z0; q >= z1 - .01; q -= L / Math.round(L / 3)) { K.add(box(.36, h + .25, .36, 2), 'brick', [x, (h + .25) / 2, q], 0xffffff); K.add(box(.46, .1, .46), 'concrete', [x, h + .3, q], 0xffffff); } }
function sawah(K, sx) { // petak padi
  for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) { const cx = sx * (9.5 + c * 9.5), z = -9 - r * 18; K.add(box(8.8, .02, 17), 'matte', [cx, .03, z], 0x54603a); for (let i = 0; i < 9; i++) for (let j = 0; j < 15; j++) tuft(K, cx - 3.9 + i * .97 + rnd(-.1, .1), z - 7.9 + j * 1.13 + rnd(-.1, .1), 1.25, [0xe9ffb0, 0xd8f59a, 0xf4f2a0][(r + c) % 3]); K.add(box(.45, .26, 18, 2), 'grass', [cx - 4.65, .1, z], 0xffffff); K.add(box(9.6, .26, .45, 2), 'grass', [cx, .1, z + 8.9], 0xffffff); }
}
function saung(K) { for (const a of [1, -1]) for (const b of [1, -1]) K.add(cyl(.07, .08, 2.6, 8), 'wood', [1.2 * a, 1.3, 1 * b], 0xc4a574); K.add(box(2.7, .1, 2.3, 1.2), 'wood', [0, .8, 0], 0xe0c49a); gable(K, 2.5, 2.1, 1, 2.5, .5, 0xc8a878, 0xb09468); }

// ---------- enam potongan kampung ----------
function base(K) {
  const p = new T.PlaneGeometry(6, SEG); p.rotateX(-Math.PI / 2); p.attributes.uv.array.forEach((v, i, a) => { if (i % 2) a[i] = v * 3; }); K.add(p, 'road', [0, 0, -SEG / 2]);
  for (const s of [1, -1]) {
    K.add(box(.22, .16, SEG, 1.4), 'concrete', [3.12 * s, .05, -SEG / 2], 0xffffff);
    const g = new T.PlaneGeometry(70, SEG, 1, 1); g.rotateX(-Math.PI / 2); const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 14, u.getY(i) * SEG / 5); K.add(g, 'grass', [(3.2 + 35) * s, .0, -SEG / 2]);
    for (let i = 0; i < 46; i++) tuft(K, s * (3.42 + rnd(0, 1) ** 2 * 1.6), -rnd(0, SEG), rnd(.35, .75), pick([0xffffff, 0xe8f0c0, 0xd0e8b0]));
    for (let i = 0; i < 34; i++) tuft(K, s * rnd(5.5, 26), -rnd(0, SEG), rnd(.5, 1), pick([0xffffff, 0xe8f0c0, 0xd0e8b0]));
  }
  pole(K, 4.35);
}
export function buildSegments() {
  const out = []; const mk = f => { const K = new Kit(); base(K); f(K); K.at(); const g = K.build(); out.push(g); };
  const L = (K, x, z, f, a) => { K.at(-x, 0, z, Math.PI / 2); f(K, a); K.at(); }, R = (K, x, z, f, a) => { K.at(x, 0, z, -Math.PI / 2); f(K, a); K.at(); };
  mk(K => { L(K, 11, -8, house, { col: WALLS[0] }); L(K, 11, -26, house, { col: WALLS[1] }); wall(K, -5.2, -13, -21, 1); palm(K, -7, -17, 7.4); R(K, 12, -20, house, { col: WALLS[2] }); tree(K, 8, -5, 1.15); bananaPlant(K, 7.4, -31, 1.3); bananaPlant(K, 8.6, -33, 1.1); palm(K, 15, -8, 8.4); tree(K, -18, -17, 1.4, 'oak'); });
  mk(K => { sawah(K, -1); sawah(K, 1); palm(K, -5.1, -9, 7.8); palm(K, 5.7, -18, 7); palm(K, -14, -18, 8.6); palm(K, 25, -30, 8); K.at(14, 0, -18, .3); saung(K); K.at(); bunting(K, -30); });
  mk(K => { L(K, 13.5, -18, mushola); wall(K, -5.4, -1, -12, .8, 0xcfe8d8); wall(K, -5.4, -24, -35, .8, 0xcfe8d8); tree(K, -8, -5, 1.1); palm(K, -7.2, -31, 7.4); R(K, 11.5, -9, house, { col: WALLS[4] }); R(K, 11.5, -27, house, { col: WALLS[5] }); tree(K, 7.8, -18, 1.1, 'oak'); });
  mk(K => { R(K, 7.6, -9, warung); L(K, 11, -11, house, { col: WALLS[3] }); tree(K, 8.2, -20, 1.35); tree(K, -8, -24, 1.25, 'oak'); L(K, 11.5, -31, house, { col: WALLS[2] }); bananaPlant(K, 6.6, -28, 1.4); bananaPlant(K, 8, -30, 1.2); bananaPlant(K, 7, -32, 1.5); palm(K, 14, -30, 8.2); bunting(K, -16); });
  mk(K => { sawah(K, 1); L(K, 11.5, -10, house, { col: WALLS[5] }); wall(K, -5.2, -17, -35, 1.15, 0xf6dcc0); tree(K, -8, -21, 1.3); tree(K, -8.4, -30, 1.15, 'oak'); palm(K, 5.4, -6, 7.6); palm(K, 6, -29, 7.2); palm(K, -14, -27, 9); });
  mk(K => { // gapura
    for (const s of [1, -1]) { K.add(box(1.1, 5, 1.1, 2), 'brick', [4.1 * s, 2.5, -10], 0xffffff); K.add(box(1.4, .3, 1.4), 'concrete', [4.1 * s, .3, -10], 0xffffff); K.add(box(1.4, .25, 1.4), 'concrete', [4.1 * s, 5, -10], 0xffffff); K.add(lathe([[.5, 0], [.62, .15], [.4, .5], [.12, .8], [.001, 1.1]], 20), 'roof', [4.1 * s, 5.1, -10]); }
    K.add(box(7.2, .32, .5), 'paint', [0, 5.95, -10], 0xd3252b); K.add(box(7.2, .32, .5), 'paint', [0, 4.62, -10], 0xf6f4ee); L(K, 11, -24, house, { col: WALLS[1] }); R(K, 11, -25, house, { col: WALLS[0] }); tree(K, 7.6, -16, 1.1); palm(K, -7, -15, 7.5); tree(K, -8, -32, 1.2); bananaPlant(K, 7.2, -34, 1.3); tree(K, 12, -5, 1.3, 'oak'); tree(K, -12, -5, 1.2);
  });
  const sg = new T.Mesh(new T.PlaneGeometry(7.1, 1.05), label('KAMPUNG UJUNGHARAPAN', '#12613f', '#fff6d8', 1024, 150)); sg.position.set(0, 5.28, -9.74); const bk = new T.Mesh(new T.BoxGeometry(7.1, 1.05, .3), new T.MeshStandardMaterial({ color: 0x12613f, roughness: .7 })); bk.position.set(0, 5.28, -9.9); bk.castShadow = true; out[5].add(sg, bk);
  return out;
}
export function backdrop() {
  const G = new T.Group(), s = new T.Mesh(new T.SphereGeometry(600, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2 + .02), M.sky); s.rotation.y = Math.PI / 2; s.position.y = -8; s.renderOrder = -10; G.add(s);
  // gunung biru berkabut
  const ridge = (r, h, col, f, y = -4) => { const n = 900, p = [], c = [], a = new T.Color(col), b = new T.Color(0xcfdde4); for (let i = 0; i < n; i++) { const q = j => { const t = -2 + 4 * j / n; return [Math.sin(t) * r, y + h * f(t), -Math.cos(t) * r]; }, A = q(i), B = q(i + 1), lo = v => [v[0], y, v[2]]; p.push(...lo(A), ...lo(B), ...B, ...lo(A), ...B, ...A); for (const v of [0, 0, 1, 0, 1, 1]) { const k = v ? a : b; c.push(k.r, k.g, k.b); } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); const m = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, fog: false, side: T.DoubleSide, depthWrite: false })); m.renderOrder = -9; return m; };
  const jag = t => .034 * Math.sin(t * 13 + 2) + .022 * Math.sin(t * 29 + .6) + .013 * Math.sin(t * 61 + 1) + .008 * Math.sin(t * 127) + .005 * Math.sin(t * 263 + 2);
  G.add(ridge(560, 125, 0x7f9fb8, t => Math.max(0, .95 * Math.exp(-(((t + .42) / .24) ** 2)) + .72 * Math.exp(-(((t - .12) / .2) ** 2)) + .2 + jag(t)))); G.add(ridge(480, 46, 0x86a59c, t => .55 + .3 * Math.sin(t * 5 + 1) + jag(t) * 1.4)); G.children.at(-1).renderOrder = -8;
  const t = new T.Mesh(new T.CylinderGeometry(170, 170, 26, 48, 1, true, Math.PI / 2, Math.PI), M.far); M.far.map.repeat.set(5, 1); M.far.side = T.DoubleSide; t.position.y = 7; t.renderOrder = -7; G.add(t);
  const d = new T.CircleGeometry(420, 48); d.rotateX(-Math.PI / 2); const gm = new T.Mesh(d, new T.MeshStandardMaterial({ color: 0x5f7a34, roughness: 1 })); gm.position.y = -.12; G.add(gm); return G;
}

// ---------- rintangan ----------
const stripe = (K, w, h, y, z) => { const n = 7; for (let i = 0; i < n; i++) K.add(box(w / n, h, .06), 'paint', [-w / 2 + (i + .5) * w / n, y, z], i % 2 ? 0xfaf8f2 : 0xe02a22); };
const wheel = (K, x, y, z, r = .27) => { K.add(new T.TorusGeometry(r * .78, r * .24, 10, 24), 'matte', [x, y, z], 0x17181a, [0, 1.5708, 0]); K.add(cyl(r * .62, r * .62, .1, 18), 'metal', [x, y, z], 0xb8bcc0, [0, 0, 1.5708]); };
export const OB = {
  pagar: { low: true, len: .5, make(K) { stripe(K, 1.42, .2, .56, .08); stripe(K, 1.42, .16, .3, .08); for (const s of [1, -1]) { K.add(box(.08, .78, .08), 'wood', [.6 * s, .36, .16], 0xfff0d8, [-.32, 0, 0]); K.add(box(.08, .78, .08), 'wood', [.6 * s, .36, -.08], 0xfff0d8, [.32, 0, 0]); } } },
  kerucut: { low: true, len: .5, make(K) { for (const x of [-.48, 0, .48]) { K.add(box(.4, .05, .4), 'paint', [x, .025, 0], 0xf0541a); K.add(cyl(.04, .155, .58, 20), 'paint', [x, .33, 0], 0xf4611c); K.add(cyl(.083, .114, .13, 20), 'paint', [x, .4, 0], 0xffffff, [0, 0, 0], 1.03); } } },
  kayu: { low: true, len: .7, make(K) { const lg = (y, z, r) => { const g = cyl(r, r * 1.05, 1.5, 18); g.attributes.uv.array.forEach((v, i, a) => { a[i] = v * (i % 2 ? 1.2 : 1); }); K.add(g, 'bark', [0, y, z], 0xd0c2b0, [0, 0, 1.5708]); for (const s of [1, -1]) K.add(cyl(r * .9, r * .9, .02, 18), 'matte', [.755 * s, y, z], 0xd9b483, [0, 0, 1.5708]); }; lg(.19, .2, .19); lg(.18, -.2, .18); lg(.48, 0, .16); } },
  pot: { low: true, len: .5, make(K) { for (const x of [-.48, 0, .48]) pot(K, x, 0, 1.15); } },
  gerobak: { low: false, len: 1.7, make(K) {
    K.add(box(1.15, .7, 1.7, 1.2), 'wood', [0, .8, 0], 0x7fd0f0); K.add(box(1.25, .06, 1.85), 'wood', [0, 1.17, 0], 0xffe8c0); K.add(box(1.0, .62, 1.2), 'glass', [0, 1.5, -.1]); for (const a of [1, -1]) for (const b of [1, -1]) K.add(box(.06, .85, .06), 'paint', [.55 * a, 1.6, -.1 + .68 * b], 0xf6f2e6);
    for (let i = 0; i < 6; i++) K.add(box(1.5 / 6, .07, 1.9), 'paint', [-.625 + i * .25, 2.06, -.1], i % 2 ? 0xfaf6ea : 0xe23a2c); for (let i = 0; i < 9; i++) K.add(new T.SphereGeometry(.085, 12, 10), 'matte', [-.38 + (i % 5) * .19, 1.26, .62 + (i > 4) * .16], 0xb98d6c); K.add(lathe([[0, 0], [.17, 0], [.2, .22], [.21, .24], [0, .24]], 18), 'metal', [.3, 1.2, .72], 0xd8dde0);
    for (const s of [1, -1]) { K.add(new T.TorusGeometry(.36, .03, 8, 28), 'matte', [.64 * s, .39, -.2], 0x1a1a1c, [0, 1.5708, 0]); K.add(cyl(.05, .05, .1, 10), 'metal', [.64 * s, .39, -.2], 0xc0c4c8, [0, 0, 1.5708]); for (let i = 0; i < 6; i++) K.add(cyl(.007, .007, .7, 4), 'metal', [.64 * s, .39, -.2], 0xd0d4d8, [i * Math.PI / 6, 0, 0]); K.add(box(.06, .06, .8), 'wood', [.48 * s, .95, 1.1], 0xd8b080); K.add(box(.06, .42, .06), 'wood', [.45 * s, .22, .7], 0xd8b080); }
  }, sign: ['BAKSO', '#d3252b', '#fff3d0', [1.05, .3], [0, .82, .86]] },
  angkot: { low: false, len: 3.7, make(K) {
    const s = new T.Shape(); s.moveTo(-1.8, .32); s.lineTo(1.78, .32); s.quadraticCurveTo(1.86, .34, 1.86, .5); s.lineTo(1.82, 1.0); s.quadraticCurveTo(1.78, 1.62, 1.58, 1.76); s.quadraticCurveTo(1.45, 1.84, 1.2, 1.85); s.lineTo(-.72, 1.85); s.quadraticCurveTo(-.95, 1.83, -1.06, 1.68); s.lineTo(-1.42, 1.06); s.lineTo(-1.8, .95); s.quadraticCurveTo(-1.88, .9, -1.88, .7); s.lineTo(-1.88, .42); s.quadraticCurveTo(-1.87, .33, -1.8, .32);
    const W = 1.38, g = new T.ExtrudeGeometry(s, { depth: W, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 4, curveSegments: 10 }); g.translate(0, 0, -W / 2); g.rotateY(-Math.PI / 2); // panjang di sumbu z, belakang ke arah pemain (+z)
    K.add(g, 'car', [0, 0, 0], 0x1f86d6); const X = W / 2 + .052;
    for (const q of [1, -1]) { const win = (pts, m = 'glass', c) => { const h = new T.ShapeGeometry(new T.Shape(pts.map(p => new T.Vector2(p[0] * 1, p[1])))); h.rotateY(-Math.PI / 2); if (q > 0) { h.scale(-1, 1, 1); const ix = h.index.array; for (let i = 0; i < ix.length; i += 3)[ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; h.computeVertexNormals(); } K.add(h, m, [X * q, 0, 0], c); };
      win([[-1.28, 1.1], [-.48, 1.1], [-.48, 1.66], [-.94, 1.66]]); win([[-.38, 1.1], [.5, 1.1], [.5, 1.66], [-.38, 1.66]]); win([[.6, 1.1], [1.56, 1.1], [1.5, 1.58], [1.4, 1.66], [.6, 1.66]]); win([[-1.8, .72], [1.8, .72], [1.8, .84], [-1.8, .84]], 'paint', 0xffd23a); for (const z of [-1.15, 1.12]) { wheel(K, .68 * q, .3, z, .32); } K.add(box(.1, .16, .12), 'matte', [.86 * q, 1.12, -1.25], 0x1a1c1e); }
    K.add(box(1.14, .52, .03), 'glass', [0, 1.36, 1.825], 0xffffff, [-.12, 0, 0]); for (const q of [1, -1]) { K.add(box(.14, .3, .05), 'paint', [.6 * q, .8, 1.865], 0xe0231c); K.add(box(.14, .09, .055), 'paint', [.6 * q, .93, 1.867], 0xffa11c); K.add(cyl(.1, .1, .05, 18), 'metal', [.52 * q, .72, -1.92], 0xf4f8fa, [1.5708, 0, 0]); } K.add(box(1.5, .14, .12), 'matte', [0, .38, 1.9], 0x2a2d30); K.add(box(1.5, .14, .12), 'matte', [0, .38, -1.92], 0x2a2d30); K.add(box(.44, .13, .02), 'paint', [0, .62, 1.9], 0xf4f2e8);
    const ws = quad([.6, 1.08, -1.46], [-.6, 1.08, -1.46], [-.56, 1.68, -1.1], [.56, 1.68, -1.1], 1, 1); K.add(ws, 'glass', [0, .02, -.03]);
  }, sign: ['CERIA 01', '#ffd23a', '#16324a', [.95, .17], [0, 1.02, 1.905]] },
  drum: { low: false, len: 1, make(K) { const d = (x, y, z, c) => { K.add(lathe([[0, 0], [.33, 0], [.34, .02], [.33, .05], [.33, .27], [.35, .3], [.33, .33], [.33, .57], [.35, .6], [.33, .63], [.33, .86], [.34, .88], [.33, .9], [.3, .87], [0, .87]], 30), 'car', [x, y, z], c); K.add(cyl(.334, .334, .12, 30), 'paint', [x, y + .45, z], 0xf6f4ec, [0, 0, 0], 1.004); }; d(-.36, 0, 0, 0xe2611c); d(.36, 0, .02, 0x1d6fb8); d(0, .9, 0, 0xe2611c); } },
};
export function buildObstacles() {
  const P = {}; for (const k in OB) { const K = new Kit(); OB[k].make(K); const g = K.build(); const s = OB[k].sign; if (s) { const m = new T.Mesh(new T.PlaneGeometry(...s[3]), label(s[0], s[1], s[2], 512, Math.round(512 * s[3][1] / s[3][0]))); m.position.set(...s[4]); g.add(m); } P[k] = g; } return P;
}
export function starGeo() { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? .13 : .27, a = i * Math.PI / 5 + Math.PI / 2; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } s.closePath(); const g = new T.ExtrudeGeometry(s, { depth: .05, bevelEnabled: true, bevelSize: .035, bevelThickness: .04, bevelSegments: 4 }); g.translate(0, 0, -.025); g.computeVertexNormals(); return g; }
