import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeMaterials, weather, SIZE } from './materials.js';

const rng = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const C = (h) => new THREE.Color(h);
const canvasTex = (w, h, draw) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
};
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function vnoise(x, z) {
  const h = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
  const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
}
// Porción de terreno: el castillo en el centro y agua (o lava) en la esquina delantera.
export const HALF = 28, LEVEL = -.42;
const POND = [18.5, 22.6];
const pond = (x, z, dry) => Math.min(Math.hypot((x - POND[0]) / 6.4, (z - POND[1]) / 3.5) + (vnoise(x * .35, z * .35) - .5) * .35, dry || z < POND[1] ? 9 : Math.abs(x - 20 - Math.sin(z) * .3) / 2);
let DRY = false;
const castle = (x, z) => Math.max(Math.abs(x), Math.abs(z)) - 17.4;
function height(x, z) {
  const e = smooth(0, 5, castle(x, z)), path = z > 0 ? smooth(2.5, 5.5, Math.abs(x)) : 1;
  const h = Math.max(-.2, ((vnoise(x * .16 + 9, z * .16) - .36) * 2.6 + (vnoise(x * .5, z * .5) - .5) * .5) * e * path);
  const k = smooth(1.45, .55, pond(x, z, DRY)); return h * (1 - smooth(1.9, 1, pond(x, z, DRY))) - k * 1.5;
}

const outline = (u, v) => { // cuadrado de esquinas redondeadas y borde irregular
  const x = u * Math.sqrt(1 - v * v * .2) * HALF * 1.02, z = v * Math.sqrt(1 - u * u * .2) * HALF * 1.02, e = Math.max(Math.abs(u), Math.abs(v)) ** 6;
  const n = 1 + e * (vnoise(x * .4 + 20, z * .4 + 20) - .5) * .05; return [x * n, z * n];
};
function ground(f, tex) {
  const N = 46, g = new THREE.PlaneGeometry(2, 2, N, N).rotateX(-Math.PI / 2), p = g.attributes.position, uv = g.attributes.uv, col = new Float32Array(p.count * 3);
  const path = C(f.ground.path), one = C('#ffffff'), wet = C(f.ruin ? '#5a3a2c' : f.id === 'borealis' ? '#a8c4d6' : f.id === 'solaris' ? '#9aa05c' : '#8f8768'), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const [x, z] = outline(p.getX(i), p.getZ(i)); p.setXYZ(i, x, height(x, z), z); uv.setXY(i, x, z);
    const w = 2.3 + vnoise(x * .5, z * .5) * 1.8, inner = 1 - smooth(-6.4, -5, castle(x, z)), road = (1 - smooth(w - .8, w + 1.2, Math.abs(x))) * smooth(0, 3, z);
    const d = Math.max(Math.abs(castle(x, z) + 4.3) - 1.7, 0), wall = Math.abs(x) < 2.6 && z > 0 ? 1 : .55 + .45 * smooth(0, 2.6, d);
    c.copy(one).lerp(path, Math.max(road, inner * (.55 + .45 * vnoise(x * .6, z * .6))) * .85).lerp(wet, smooth(1.75, 1.1, pond(x, z, DRY)) * .8).multiplyScalar(wall); col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  const m = weather(new THREE.MeshStandardMaterial({ ...tex.ground, vertexColors: true, roughness: f.id === 'borealis' ? .8 : 1 }), f, { ground: true });
  const top = new THREE.Mesh(g, m); top.receiveShadow = true;
  // corte del terreno con sus estratos
  const E = [], K = 24; for (const [a, b] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) for (let i = 0; i < K; i++) { const t = -1 + 2 * i / K; E.push(a ? outline(a, -t * a) : outline(t * b, b)); }
  const R = 6, pos = [], cs = [], idx = [], uvs = [], st = f.strata.map(C), n = E.length;
  for (let j = 0; j <= R; j++) for (let i = 0; i <= n; i++) {
    const [x, z] = E[i % n], t = j / R, h0 = height(x, z), y = h0 - t * (8.5 + vnoise(x * .3, z * .3) * 3.5), led = (vnoise(x * .5 + y * 1.3, z * .5 - y) - .45) * 1.5 * smooth(0, .12, t), k = 1 - t ** 1.7 * .2 - led / HALF;
    pos.push(x * k, y, z * k); uvs.push(i * .62, y); const q = Math.min(2.999, Math.max(0, (t + (vnoise(x * .4, z * .4) - .5) * .12) * 3.2)), a = Math.floor(q), fr = smooth(.35, .65, q - a); c.copy(st[a]).lerp(st[a + 1], fr).multiplyScalar(.82 + .3 * vnoise(x * 1.2, y * 3 + z)); cs.push(c.r, c.g, c.b);
    if (j < R && i < n) { const o = j * (n + 1) + i; idx.push(o, o + n + 1, o + 1, o + 1, o + n + 1, o + n + 2); }
  }
  const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); s.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); s.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3)); s.setIndex(idx); s.computeVertexNormals();
  const side = new THREE.Mesh(s, weather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, }), f, { ground: true })); side.receiveShadow = true;
  const out = new THREE.Group(); out.add(top, side); return out;
}

function fluid(f) {
  const g = new THREE.PlaneGeometry(16, 9.4, 26, 18).rotateX(-Math.PI / 2).translate(POND[0] - .5, LEVEL, 23.3), p = g.attributes.position, d = new Float32Array(p.count);
  const rim = (x) => { let b = 0; for (let v = .8; v <= 1; v += .01) b = outline(Math.min(1, x / HALF / .93), v)[1]; return b; };
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), m = rim(x); if (p.getZ(i) > m) p.setZ(i, m + .04); d[i] = LEVEL - height(x, p.getZ(i)); }
  g.setAttribute('dep', new THREE.BufferAttribute(d, 1)); const parts = [g];
  if (!DRY) { // caída por el borde
    const q = new THREE.PlaneGeometry(3.5, 1, 4, 7), a = q.attributes.position, w = new Float32Array(a.count).fill(1);
    for (let i = 0; i < a.count; i++) { const t = .5 - a.getY(i), x = 20 + a.getX(i) * (1 - t * .12); a.setXYZ(i, x, LEVEL - t * t * 9.5, rim(x) + Math.sin(Math.min(1, t * 2.2) * 1.57) * .75); w[i] = .9 - Math.abs(x - 20) * .3; }
    q.setAttribute('dep', new THREE.BufferAttribute(w, 1)); parts.push(q);
  }
  return mergeGeometries(parts);
}

function rock(s) {
  let g = new THREE.IcosahedronGeometry(1, 1); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g, 1e-3); const p = g.attributes.position, r = rng(s), a = r() * 9;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), l = Math.floor((y + 1) * 4 + vnoise(x * 2 + a, z * 2) * 1.6), k = .6 + vnoise(x * 1.5 + a + l * .35, z * 1.5 + a + y * .8) * .62 + vnoise(x * 6 + a, z * 6 + y * 5) * .09 + (l % 2) * .05;
    p.setXYZ(i, x * k * 1.25, Math.max(-.3, y * k * .78), z * k);
  }
  g.computeVertexNormals(); const uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) * 2.2 + p.getZ(i); uv[i * 2 + 1] = p.getY(i) * 2.2 + p.getZ(i) * .8; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}

function instances(geo, mat, list, shadow = true) {
  const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(), c = new THREE.Color();
  list.forEach((q, i) => {
    o.position.set(q.x, q.y ?? height(q.x, q.z) - (q.sink ?? .05), q.z); o.rotation.set(q.rx ?? 0, q.ry ?? 0, q.rz ?? 0);
    o.scale.set(q.s * (q.w ?? 1), q.s * (q.h ?? 1), q.s * (q.w ?? 1)); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.setScalar(q.c ?? 1));
  });
  m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); return m;
}

// Tarjetas con alfa orientadas; las normales apuntan hacia fuera para una luz suave.
function cards(list) {
  const out = []; const o = new THREE.Object3D();
  for (const c of list) {
    const g = new THREE.PlaneGeometry(c.w, c.h); if (c.pivot) g.translate(0, c.h / 2, 0);
    o.position.copy(c.p); o.rotation.set(c.r[0], c.r[1], c.r[2], c.o ?? 'YXZ'); o.scale.setScalar(1); o.updateMatrix(); g.applyMatrix4(o.matrix);
    const n = g.attributes.normal; for (let i = 0; i < 4; i++) n.setXYZ(i, c.n.x, c.n.y, c.n.z); out.push(g);
  }
  return mergeGeometries(out);
}
const trunkGeo = (r0, r1, h, bend) => {
  const g = new THREE.CylinderGeometry(r1, r0, h, 5, 3, true).translate(0, h / 2, 0), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / h, a = Math.atan2(p.getZ(i), p.getX(i)), fl = 1 + Math.pow(1 - y, 9) * (1.1 + .6 * Math.sin(a * 4));
    p.setXYZ(i, p.getX(i) * fl + Math.sin(y * 2.6) * bend, p.getY(i), p.getZ(i) * fl); uv.setXY(i, uv.getX(i) * r0 * 6, p.getY(i));
  }
  g.computeVertexNormals(); return g;
};
const leafMat = (f, map, extra = {}, amount = 0) => weather(new THREE.MeshStandardMaterial({ map, alphaTest: .32, side: THREE.DoubleSide, roughness: .9, ...extra }), f, { amount });

const free = (x, z, m = 0) => castle(x, z) > m && Math.max(Math.abs(x), Math.abs(z)) < HALF - 2.2 && Math.hypot(x, z) < 35 && !(Math.abs(x) < 3.6 + m && z > 0) && pond(x, z, DRY) > 1.35;
function plant(r, n, gap, s0, s1, m = 1.4) { // árboles: más bajos delante para no tapar el castillo
  const l = []; for (let i = 0; l.length < n && i < 4000; i++) { const x = (r() - .5) * 2 * HALF, z = (r() - .5) * 2 * HALF; if (!free(x, z, m) || l.some((q) => Math.hypot(q.x - x, q.z - z) < gap)) continue; const front = smooth(14, 26, Math.max(x, z)); l.push({ x, z, s: (s0 + r() * (s1 - s0)) * (1 - front * .28), ry: r() * 6.28, sink: .15, c: .8 + r() * .35 }); } return l;
}

function forest(f, tex, r, group) {
  const leaves = canvasTex(256, 256, (g) => {
    for (let i = 0; i < 150; i++) {
      const a = r() * 6.28, d = Math.sqrt(r()) * 104, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, l = 40 + r() * 30;
      g.save(); g.translate(x, y); g.rotate(r() * 6.28); g.fillStyle = `hsl(${74 + r() * 24} ${30 + r() * 18}% ${l * .52}%)`;
      g.beginPath(); g.ellipse(0, 0, 5 + r() * 4, 12 + r() * 6, 0, 0, 7); g.fill(); g.restore();
    }
  });
  const lm = leafMat(f, leaves), bark = weather(new THREE.MeshStandardMaterial({ ...tex.beam, color: '#a69c8c', roughness: 1 }), f, { amount: .8 });
  const list = plant(r, 40, 3.3, .4, .62);
  for (let v = 0; v < 2; v++) {
    const mine = list.filter((_, i) => i % 2 === v), parts = [trunkGeo(.85, .22, 15, v ? .8 : -.6)], cs = [];
    const clusters = []; for (let i = 0; i < 8; i++) {
      const a = i * 2.4 + v, y = 8.3 + i * 1.12, d = (1 - Math.abs(i - 2.5) / 8) * 4, p = new THREE.Vector3(Math.cos(a) * d, y, Math.sin(a) * d); clusters.push(p);
    }
    for (const p of clusters) for (let i = 0; i < 6; i++) {
      const n = new THREE.Vector3(r() - .5, r() - .35, r() - .5).normalize(), q = p.clone().addScaledVector(n, 1.1 + r() * 1.3), w = 3.2 + r() * 1.2;
      cs.push({ w, h: w, p: q, r: [r() * 6, r() * 6, r() * 6], n: n.clone().add(new THREE.Vector3(q.x * .12, .35, q.z * .12)).normalize() });
    }
    group.add(instances(mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g))), bark, mine), instances(cards(cs), lm, mine));
  }
  // hiedra sobre los muros
  const ivy = [], runs = [[-9.2, 14.7, 5.4], [7.9, 14.7, 4.6], [13, 16.6, 6], [-13.4, 16.6, 6.6], [-6, 14.9, 4], [1.6, .1, 9]];
  for (const [x, z, h] of runs) for (let i = 0; i < 20; i++) {
    const t = r(), y = t * h, s = .85 + r() * .6; ivy.push({ x: x + Math.sin(y * 1.6 + x) * .5 + (r() - .5) * (1.5 - t), y, z: z + .12 + r() * .16 + (y < 3.7 ? .28 : 0), s, ry: (r() - .5) * 1.1, rx: -.25 + r() * .3, rz: r() * 6, c: .55 + r() * .4 });
  }
  const im = instances(new THREE.PlaneGeometry(1, 1), lm, ivy); group.add(im);
  blades(f, r, group, ['#39481f', '#7c8a3f'], 230, 1.15, 60);
  // helechos
  const fern = canvasTex(128, 256, (g) => { g.strokeStyle = '#4f6b2b'; g.lineWidth = 3; g.beginPath(); g.moveTo(64, 256); g.lineTo(64, 8); g.stroke(); for (let y = 14; y < 236; y += 9) { const w = Math.sin(y / 256 * 2.7) * 58; g.fillStyle = `hsl(${82 + r() * 12} 40% ${22 + r() * 13}%)`; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(64 + s * w / 2, y + 5, w / 2, 4.5, s * .35, 0, 7); g.fill(); } } });
  const fc = []; for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28; fc.push({ w: .8, h: 1.25, pivot: true, p: new THREE.Vector3(), r: [.85 + (i % 2) * .25, a, 0], n: new THREE.Vector3(0, 1, 0) }); }
  group.add(instances(cards(fc), leafMat(f, fern), scatter(r, 22, 9.5, 50, 1, 1.6), false));
}

function scatter(r, n, _a, _b, s0, s1) {
  const l = []; for (let i = 0; l.length < n && i < n * 30; i++) { const x = (r() - .5) * 2 * HALF, z = (r() - .5) * 2 * HALF; if (free(x, z, .4)) l.push({ x, z, s: s0 + r() ** 2 * (s1 - s0), ry: r() * 6.28, c: .75 + r() * .45 }); } return l;
}
function blades(f, r, group, [a, b], n, s, max) {
  const t = canvasTex(256, 128, (g) => { for (let i = 0; i < 70; i++) { const x = 14 + r() * 228, h = 40 + r() * 84, l = (r() - .5) * 44, w = 3 + r() * 3, q = g.createLinearGradient(0, 128, 0, 128 - h); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.beginPath(); g.moveTo(x - w, 128); g.quadraticCurveTo(x, 128 - h * .6, x + l, 128 - h); g.quadraticCurveTo(x + w, 128 - h * .5, x + w, 128); g.fill(); } });
  const up = new THREE.Vector3(0, 1, 0), g = cards([0, 1.57].map((y) => ({ w: 1.7, h: .75, pivot: true, p: new THREE.Vector3(), r: [0, y, 0], n: up })));
  group.add(instances(g, leafMat(f, t), scatter(r, n, 4, max, s * .55, s * 1.35), false));
}
function rocks(f, tex, r, group, n, tint, big) {
  for (let v = 0; v < 3; v++) group.add(instances(rock(v * 31 + 5), weather(new THREE.MeshStandardMaterial({ color: tint, roughness: 1, }), f, { amount: 1 }), scatter(r, n, 5, 52, .16, big).map((q) => ({ ...q, sink: q.s * .15 }))));
}

function tundra(f, tex, r, group, eaves) {
  const branch = canvasTex(256, 256, (g) => {
    g.strokeStyle = '#3b3128'; g.lineWidth = 5; g.beginPath(); g.moveTo(128, 0); g.lineTo(128, 246); g.stroke();
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < 520; i++) {
      const y = 6 + r() * 236, m = Math.sin(Math.min(1, (256 - y) / 256 * 1.25) * 1.57) * 104, s = r() < .5 ? -1 : 1, d = r() ** .8 * m, x = 128 + s * d;
      g.strokeStyle = pass && r() < .62 ? `rgba(${222 + r() * 30},${234 + r() * 18},250,.95)` : `hsl(${140 + r() * 30} ${18 + r() * 12}% ${15 + r() * 15}%)`; g.lineWidth = 2 + r() * 2.4;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + s * (9 + r() * 12), y + 9 + r() * 14); g.stroke();
    }
  });
  const cs = [], T = 8;
  for (let i = 0; i < T; i++) { const t = i / T, y = 3.2 + t * 9.8, L = 3.8 * (1 - t) ** .85 + .6, n = Math.round(6 - t * 2); for (let k = 0; k < n; k++) { const a = k / n * 6.28 + i * .7 + r() * .3; const g = { w: L * 1.35, h: L, pivot: true, p: new THREE.Vector3(0, y, 0), r: [2.36 - t * .5 + r() * .3, a, 0], n: new THREE.Vector3(Math.sin(a) * .6, .75, Math.cos(a) * .6).normalize() }; cs.push(g); } }
  const list = plant(r, 46, 2.5, .42, .74);
  group.add(instances(trunkGeo(.3, .04, 12.6, .05), weather(new THREE.MeshStandardMaterial({ ...tex.beam, roughness: 1 }), f), list), instances(cards(cs), leafMat(f, branch), list));
  // carámbanos en aleros y pasarelas
  const ic = [], add = (x, y, z) => ic.push({ x, y, z, s: .28 + r() ** 2 * 1.05, w: .5 + r() * .3 });
  for (const [tx, tz, R, y] of eaves) for (let i = 0; i < 22; i++) { const q = (r() - .5) * R, e = R / 2 + .02, k = i % 4; add(tx + (k < 2 ? q : (k - 2.5) * 2 * e), y - .08, tz + (k < 2 ? (k - .5) * 2 * e : q)); }
  for (let i = 0; i < 12; i++) { add((r() - .5) * 11, 8.96, 15.2); add(14.75, 6.4, (r() - .5) * 20); add((r() < .5 ? -1 : 1) * (6.2 + r() * 4.6), 6.4, 14.75); }
  const cone = new THREE.ConeGeometry(.17, 1, 3, 1, true).rotateX(Math.PI).translate(0, -.5, 0);
  group.add(instances(cone, new THREE.MeshStandardMaterial({ color: '#d8ecfa', roughness: .12, transparent: true, opacity: .8, envMapIntensity: 1.6 }), ic, false));
  // ventisqueros al pie de los muros
  const drift = new THREE.SphereGeometry(1, 8, 3, 0, 6.2832, 0, 1.5708), dl = []; for (let i = 0; i < 44; i++) { const q = (r() - .5) * 30, k = i % 4; if (k < 2 && k && Math.abs(q) < 6.5) continue; const o = 16 + r() * .6; dl.push({ x: k < 2 ? q : (k - 2.5) * 2 * o, y: -.12, z: k < 2 ? (k - .5) * 2 * o : q, s: 1 + r() * 1.2, h: .24 + r() * .2, ry: r() * 3 }); }
  const shard = []; for (const [cx, cz] of [[25, 19], [-22, 21], [21.5, -20]]) for (let i = 0; i < 8; i++) { const a = r() * 6.28, d = r() * 1.5; shard.push({ x: cx + Math.cos(a) * d, z: cz + Math.sin(a) * d, s: .6 + r() * 1.1, h: 1.4 + r() * 1.8, rx: (r() - .5) * .8, rz: (r() - .5) * .8, ry: r() * 6 }); }
  group.add(instances(new THREE.CylinderGeometry(.04, .42, 1.6, 5, 1, true).translate(0, .7, 0), new THREE.MeshStandardMaterial({ color: '#9fd3f0', roughness: .12, flatShading: true, emissive: '#2f7fae', emissiveIntensity: .25 }), shard));
  group.add(instances(drift, weather(new THREE.MeshStandardMaterial({ ...tex.ground, roughness: .8 }), f, { ground: true }), dl.map((q) => ({ ...q, c: 1 }))));
  rocks(f, tex, r, group, 9, '#8b9299', 1.5); blades(f, r, group, ['#6b5d45', '#b3a27c'], 60, .8, 42);
}

function desert(f, tex, r, group) {
  const up = new THREE.Vector3(0, 1, 0);
  const spike = []; for (let i = 0; i < 10; i++) { const a = i * 2.4, t = i / 10; const g = new THREE.ConeGeometry(.1, 1, 3, 1, true).toNonIndexed().scale(1, 1, .4).translate(0, .5, 0).rotateX(.18 + t * 1.05).rotateY(a); spike.push(g); }
  group.add(instances(mergeGeometries(spike), weather(new THREE.MeshStandardMaterial({ color: '#8f9a72', roughness: .9 }), f, { amount: .5 }), scatter(r, 34, 5, 52, .6, 1.4)));
  const twig = canvasTex(256, 256, (g) => { const br = (x, y, a, l, w) => { const X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l; g.strokeStyle = `hsl(${14 + r() * 14} 24% ${34 + r() * 20}%)`; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); if (w > .9) for (let i = 0; i < 3; i++) br(X, Y, a + (r() - .5) * 1.3, l * (.6 + r() * .3), w * .68); }; for (let i = 0; i < 6; i++) br(128, 254, -1.57 + (r() - .5) * 1.7, 58, 4); });
  group.add(instances(cards([0, 1.05, 2.1].map((y) => ({ w: 1.7, h: 1.4, pivot: true, p: new THREE.Vector3(), r: [0, y, 0], n: up }))), leafMat(f, twig), scatter(r, 34, 5, 55, .7, 1.4)));
  rocks(f, tex, r, group, 11, '#c98a5e', 1.7); blades(f, r, group, ['#8a7444', '#d9c283'], 170, .7, 52);
  // palmeras del oasis
  const frond = canvasTex(128, 256, (g) => { g.strokeStyle = '#8a7b3c'; g.lineWidth = 4; g.beginPath(); g.moveTo(64, 256); g.lineTo(64, 4); g.stroke(); for (let y = 20; y < 250; y += 9) { const w = Math.sin(.25 + y / 256 * 2.7) * 62; g.strokeStyle = `hsl(${70 + r() * 22} ${38 + r() * 12}% ${27 + r() * 16}%)`; g.lineWidth = 4; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(64, y); g.lineTo(64 + s * w, y - 26); g.stroke(); } } });
  const palms = [[11.2, 21.4], [13.6, 26], [25.2, 21.2], [23.8, 25.2], [21.6, 19.2], [-21.5, 20], [-23, 17.5]].map(([x, z]) => ({ x, z, s: .72 + r() * .35, ry: r() * 6.28, sink: .2 })), tip = Math.sin(2.6) * 1.6, fr = [];
  for (let i = 0; i < 10; i++) { const a = i * 2.4, lo = 1 + (i % 3) * .3, d = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)); for (const [o, tilt, y] of [[0, lo, 0], [1, lo + .75, 0]]) { const base = new THREE.Vector3(tip, 7.4, 0); if (o) base.addScaledVector(d, Math.sin(lo) * 1.7).add(new THREE.Vector3(0, Math.cos(lo) * 1.7 - y, 0)); fr.push({ w: 1.25, h: o ? 2 : 1.75, pivot: true, p: base, r: [tilt, a, 0], n: new THREE.Vector3(d.x * .5, .85, d.z * .5) }); } }
  group.add(instances(trunkGeo(.3, .17, 7.5, 1.6), weather(new THREE.MeshStandardMaterial({ ...tex.beam, color: '#d8b78c', roughness: 1 }), f, { amount: .4 }), palms), instances(cards(fr), leafMat(f, frond), palms));
  // cactus
  const cap = (R, L, x, y, z = 0) => new THREE.CapsuleGeometry(R, L, 2, 6).translate(x, y, z), cac = mergeGeometries([cap(.42, 2.8, 0, 1.7), cap(.26, .5, .72, 1.5).rotateZ(0), cap(.25, 1, .95, 2.2), cap(.25, .4, -.68, 2), cap(.24, .9, -.9, 2.7)]);
  group.add(instances(cac, weather(new THREE.MeshStandardMaterial({ color: '#6f8a4e', roughness: .85 }), f, { amount: .25 }), plant(r, 13, 3.4, .7, 1.15)));
}

function ruins(f, tex, r, group) {
  const bark = weather(new THREE.MeshStandardMaterial({ ...tex.beam, color: '#b5aaa2', roughness: 1 }), f, { amount: .7 }), list = [];
  list.push(...plant(r, 22, 3.4, .42, .66));
  const parts = [trunkGeo(.62, .12, 13, .9)];
  for (let i = 0; i < 9; i++) { const y = 4 + i * .98, a = i * 2.4, L = (1 - i / 12) * (2 + r() * 2), g = new THREE.CylinderGeometry(.03, .16 * (1 - i / 14), L, 3, 1, true).translate(0, L / 2, 0).rotateZ(-.75 - r() * .4).rotateY(a).translate(Math.sin(y / 13 * 2.6) * .9, y, 0); parts.push(g); }
  group.add(instances(mergeGeometries(parts.map((g) => g.toNonIndexed())), bark, list));
  // escombros al pie de cada derrumbe
  const st = [], bm = weather(new THREE.MeshStandardMaterial({ ...tex.base, roughness: 1 }), f);
  for (const [cx, cz, w, n, H] of [[-13, 14.5, 5, 330, 1.7], [14.4, -3, 4.4, 230, 1.5], [-14.5, -7, 3.6, 150, 1.1], [-3, -6, 3.6, 170, 1.4], [13.5, -13.5, 4, 120, .8], [-7.6, 4.6, 2.6, 90, .8], [4, 16.5, 3, 40, .3]]) for (let i = 0; i < n * .45; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()), x = cx + Math.cos(a) * d * w, z = cz + Math.sin(a) * d * w; if (Math.abs(x) < 2.3 && z > 5) continue;
    st.push({ x, y: Math.max(.02, H * (1 - d * d) * r()), z, s: .4 + r() ** 2 * .75, w: 1 + r() * .35, h: .6 + r() * .5, rx: (r() - .5) * 1.3, ry: r() * 6, rz: (r() - .5) * 1.3, c: .75 + r() * .5 });
  }
  const bg = new THREE.BoxGeometry(1.2, .8, .9), p = bg.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 - .1 * (Math.abs(p.getX(i)) > .5) * (Math.abs(p.getY(i)) > .3) - .06 * vnoise(p.getX(i) * 9 + 4, p.getZ(i) * 9 + p.getY(i) * 5); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } bg.computeVertexNormals();
  group.add(instances(bg, bm, st));
  rocks(f, tex, r, group, 12, '#4a423e', 1.7); blades(f, r, group, ['#2b2421', '#7d6a58'], 110, .7, 46);
}
// Reúne todo en un único montón de triángulos por grupo.
export function buildStatic(f, fort, tex, seed) {
  DRY = f.id === 'solaris';
  const r = rng(seed), mats = makeMaterials(f, tex), group = new THREE.Group(), door = [new THREE.Group(), new THREE.Group()];
  for (const [slot, g] of Object.entries(fort.geos)) group.add(new THREE.Mesh(g, mats[slot]));
  [fort.door.l, fort.door.r].forEach((d, i) => { for (const [slot, g] of Object.entries(d)) door[i].add(new THREE.Mesh(g, mats[slot])); });
  group.add(ground(f, tex)); ({ silvanis: forest, borealis: tundra, solaris: desert, ignis: ruins })[f.id](f, tex, r, group, fort.eaves); if (f.id === 'silvanis') rocks(f, tex, r, group, 9, '#7d7d70', 1.3);
  const canv = [], bins = { opaque: [], cut: [], doorL: [], doorR: [], fluid: [] }, cover = C(f.cover.color), M = new THREE.Matrix4(), v = new THREE.Vector3(), n = new THREE.Vector3(), N3 = new THREE.Matrix3();
  const eat = (root, bin) => root.traverse((o) => {
    if (!o.isMesh) return; const m = o.material, g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, p = g.attributes.position, nn = g.attributes.normal, uv = g.attributes.uv, vc = m.vertexColors && g.attributes.color, map = m.map;
    let layer = 'grain', scale = 1, cut = false;
    if (map?.isCanvasTexture) { let i = canv.indexOf(map); if (i < 0) i = canv.push(map) - 1; layer = 'c' + i; cut = true; } else if (map) { layer = map.name; scale = 1 / (layer === 'ground' ? f.ground.size : SIZE[layer]); } else scale = .22;
    if (m.userData.burn) { layer += '_burn'; cut = true; }
    const amount = m.userData.cover ?? 0, dst = bins[bin ?? (cut ? 'cut' : 'opaque')], count = o.isInstancedMesh ? o.count : 1, col = new THREE.Color(), ic = new THREE.Color();
    for (let k = 0; k < count; k++) {
      if (o.isInstancedMesh) { o.getMatrixAt(k, M); if (o.instanceColor) o.getColorAt(k, ic); else ic.set(1, 1, 1); } else { o.updateMatrix(); M.copy(o.matrix); ic.set(1, 1, 1); } N3.getNormalMatrix(M);
      for (let i = 0; i < p.count; i += 3) {
        const t = []; for (let j = i; j < i + 3; j++) {
          v.fromBufferAttribute(p, j).applyMatrix4(M); n.fromBufferAttribute(nn, j).applyMatrix3(N3).normalize(); col.copy(m.color).multiply(ic); if (vc) col.multiply(new THREE.Color(vc.getX(j), vc.getY(j), vc.getZ(j)));
          const flat = layer === 'ground', U = flat ? v.x : uv ? uv.getX(j) : 0, W = flat ? v.z : uv ? uv.getY(j) : 0; t.push([v.x, v.y, v.z, n.x, n.y, n.z, map?.isCanvasTexture ? .01 + U * .98 : U * scale, map?.isCanvasTexture ? .015 + W * .97 : W * scale, layer, col.r, col.g, col.b]);
        }
        const e1 = [0, 1, 2].map((q) => t[1][q] - t[0][q]), e2 = [0, 1, 2].map((q) => t[2][q] - t[0][q]), gx = e1[1] * e2[2] - e1[2] * e2[1], gy = e1[2] * e2[0] - e1[0] * e2[2], gz = e1[0] * e2[1] - e1[1] * e2[0], gl = Math.hypot(gx, gy, gz); if (gl < 1e-7) continue;
        const up = gy / gl; if (!cut && !bin && up < -.55) continue; // la cámara isométrica nunca mira desde abajo
        const flora = map?.isCanvasTexture, castle = m.userData.castle ? 1 : 0;
        if (!flora && amount > 0 && up > (f.id === 'borealis' ? .5 : .62)) for (const q of t) { if (layer === 'grain') { const a = amount * f.cover.amount * .85; q[9] += (cover.r - q[9]) * a; q[10] += (cover.g - q[10]) * a; q[11] += (cover.b - q[11]) * a; } else if (!m.userData.burn && !vc) q[8] = layer + '_top'; }
        for (const q of t) q.push(castle);
        dst.push(t);
      }
    }
  });
  eat(group); eat(door[0], 'doorL'); eat(door[1], 'doorR');
  const w = fluid(f), wi = w.toNonIndexed(), wp = wi.attributes.position, wd = wi.attributes.dep;
  for (let i = 0; i < wp.count; i += 3) { if (Math.max(wd.getX(i), wd.getX(i + 1), wd.getX(i + 2)) < -.03) continue; bins.fluid.push([0, 1, 2].map((j) => [wp.getX(i + j), wp.getY(i + j), wp.getZ(i + j), 0, 1, 0, 0, 0, 'grain', Math.min(1, Math.max(0, (wd.getX(i + j) + .1) / 1.7)), 0, 0, 0])); }
  return { bins, canv };
}
