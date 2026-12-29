import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/*
 * La fortaleza compartida. Se construye una sola vez: las tres facciones
 * reciben exactamente estas geometrías y solo cambian el material de cada ranura.
 * Unidades en metros, UV en metros. El frente mira a +Z.
 */
export const SLOTS = ['wall', 'base', 'trim', 'arch', 'beam', 'plank', 'roof', 'iron', 'dark'];

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const M = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion();
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function planarUV(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i += 3) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i));
    for (let j = i; j < i + 3; j++) {
      const x = p.getX(j), y = p.getY(j), z = p.getZ(j);
      if (ny > nx && ny > nz) { uv[j * 2] = x; uv[j * 2 + 1] = z; }
      else if (nx > nz) { uv[j * 2] = z + 1.7; uv[j * 2 + 1] = y; }
      else { uv[j * 2] = x; uv[j * 2 + 1] = y; }
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// Veta a lo largo del eje mayor de la pieza.
function grainUV(geo, axis) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  const o = [0, 1, 2].filter((a) => a !== axis), du = rnd() * 9, dv = rnd() * 9;
  for (let i = 0; i < p.count; i += 3) {
    const k = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
    for (let j = i; j < i + 3; j++) {
      const c = [p.getX(j), p.getY(j), p.getZ(j)];
      const u = k[o[0]] > k[o[1]] ? c[o[1]] : c[o[0]];
      uv[j * 2] = u + du; uv[j * 2 + 1] = c[axis] + dv;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// Perfil de derrumbe de la versión en ruinas: altura que queda en pie en cada punto.
const RUIN = [[-40, 3], [-28, 3.2], [-23, 5.6], [-20.5, 6.6], [-17.6, 3.4], [-15, 1.5], [-12.4, 3.2], [-11.2, 6.2], [-8.6, 9.8], [-5.8, 8], [-4.4, 6.9], [-2.6, 8.3], [-.4, 9.2], [1, 10.6], [2.6, 40], [12.4, 40], [14.6, 7.6], [17.4, 6], [20, 7.9], [22.6, 10.1], [25, 9.2], [28, 6.4], [40, 6]];
const cell = (a, b) => { const s = Math.sin(a * 91.7 + b * 47.3) * 9631.7; return s - Math.floor(s); };
export function ruinHeight(x, z) {
  let i = 1; while (i < RUIN.length - 1 && RUIN[i][0] < x) i++;
  const [x0, a] = RUIN[i - 1], [x1, b] = RUIN[i];
  return a + (b - a) * Math.min(1, Math.max(0, (x - x0) / (x1 - x0))) - z * .22 + (cell(Math.floor(x / .55), Math.floor(z / .55)) - .5) * 1.1;
}

class Builder {
  constructor(ruin = false) { this.ruin = ruin; this.parts = Object.fromEntries(SLOTS.map((s) => [s, []])); }
  add(slot, g) {
    if (slot === 'arch' && g.attributes.uv) { const u = g.attributes.uv, a = rnd() * 5, c = rnd() * 5; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) + a, u.getY(i) + c); }
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    g = g.index ? g.toNonIndexed() : g;
    if (this.ruin) {
      g.computeBoundingBox(); const c = g.boundingBox.getCenter(V(0, 0, 0));
      if (c.y > ruinHeight(c.x, c.z)) { // lo que ya no se sostiene desaparece o queda caído delante
        if (slot !== 'beam' || rnd() > .13) return this;
        const s = g.boundingBox.getSize(V(0, 0, 0)), up = s.y > Math.max(s.x, s.z);
        g.translate(-c.x, -c.y, -c.z).applyMatrix4(M.compose(V(c.x + (rnd() - .5) * 4, .16 + rnd() * .35, 2.6 + rnd() ** 1.5 * 6), Q.setFromEuler(E.set((up ? Math.PI / 2 : 0) + (rnd() - .5) * .5, rnd() * 6, (rnd() - .5) * .35)), V(1, 1, 1)));
      }
    }
    this.parts[slot].push(g); return this;
  }
  solid(slot, g) { this.parts[slot].push(planarUV(g)); return this; }
  // Muro dentado: columnas de sillares con la altura que sobrevivió.
  jagged(slot, x0, x1, z0, z1, H, bottom = () => 0, warp = null) {
    const nx = Math.max(1, Math.round((x1 - x0) / .55)), nz = Math.max(1, Math.round((z1 - z0) / .55)), dx = (x1 - x0) / nx, dz = (z1 - z0) / nz;
    const hs = Array.from({ length: nx }, (_, i) => Array.from({ length: nz }, (_, j) => Math.min(H, ruinHeight(x0 + (i + .5) * dx, z0 + (j + .5) * dz))));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const lo = Math.max(bottom(x0 + i * dx), bottom(x0 + (i + 1) * dx)), h = hs[i][j]; if (h - lo < .15) continue;
      const g = new THREE.BoxGeometry(dx, h - lo, dz, 1, 5, 1).translate(x0 + (i + .5) * dx, (h + lo) / 2, z0 + (j + .5) * dz);
      if (warp) { const p = g.attributes.position; for (let k = 0; k < p.count; k++) { const q = warp(p.getX(k), p.getY(k), p.getZ(k)); p.setXYZ(k, ...q); } }
      this.solid(slot, g);
    }
  }
  box(slot, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
    if (this.ruin && !rx && !ry && !rz && Math.max(w, d) > 1.8) {
      const n = Math.ceil(Math.max(w, d) / 1.1), k = w > d;
      for (let i = 0; i < n; i++) { const o = ((i + .5) / n - .5) * (k ? w : d); this.box(slot, k ? w / n : w, h, k ? d : d / n, x + (k ? o : 0), y, z + (k ? 0 : o)); }
      return this;
    }
    const s = [w, h, d], axis = s.indexOf(Math.max(...s));
    const g = grainUV(new THREE.BoxGeometry(w, h, d), axis);
    return this.add(slot, g.applyMatrix4(M.compose(V(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), V(1, 1, 1))));
  }
  block(slot, w, h, d, x, y, z) {
    if (this.ruin && slot === 'plank' && w > 1.8) { const n = Math.ceil(w / 1.1); for (let i = 0; i < n; i++) this.block(slot, w / n, h, d, x + ((i + .5) / n - .5) * w, y, z); return this; } return this.add(slot, planarUV(new THREE.BoxGeometry(w, h, d).translate(x, y, z))); }
  frustum(slot, w0, d0, w1, d1, h, x, y, z) {
    const g = new THREE.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4).toNonIndexed();
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const top = p.getY(i) > 0;
      p.setXYZ(i, p.getX(i) * (top ? w1 : w0) + x, (top ? h : 0) + y, p.getZ(i) * (top ? d1 : d0) + z);
    }
    return this.add(slot, planarUV(g));
  }
  // Viga entre dos puntos.
  strut(slot, a, b, t, r = 0) {
    const d = b.clone().sub(a), L = d.length();
    if (this.ruin && L > 1.9) { const n = Math.ceil(L / 1.1); for (let i = 0; i < n; i++) this.strut(slot, a.clone().addScaledVector(d, i / n), a.clone().addScaledVector(d, (i + 1) / n), t, r); return this; }
    const g = r ? this.#round(new THREE.CylinderGeometry(t * r, t, L, 9)) : grainUV(new THREE.BoxGeometry(t, L, t), 1);
    return this.#place(slot, g, a, b, d);
  }
  #round(s) { // conserva normales suaves, UV por perímetro
    const g = s.toNonIndexed(), p = g.attributes.position, uv = g.attributes.uv, per = Math.PI * 2 * s.parameters.radiusBottom, o = rnd() * 7;
    for (let i = 0; i < p.count; i++) uv.setXY(i, uv.getX(i) * per + o, p.getY(i) + o);
    return g;
  }
  #place(slot, g, a, b, d) {
    Q.setFromUnitVectors(V(0, 1, 0), d.normalize());
    return this.add(slot, g.applyMatrix4(M.compose(a.clone().add(b).multiplyScalar(.5), Q, V(1, 1, 1))));
  }
  stake(x, y, z, h, r) {
    const tilt = (rnd() - .5) * .05, g = this.#round(new THREE.CylinderGeometry(r, r, h, 7));
    const c = this.#round(new THREE.CylinderGeometry(.015, r, r * 2.6, 7)).translate(0, h / 2 + r * 1.3, 0);
    for (const q of [g, c]) this.add('beam', q.applyMatrix4(M.compose(V(x, y + h / 2, z), Q.setFromEuler(E.set(0, rnd() * 6, tilt)), V(1, 1, 1))));
  }
  merged() {
    const out = {};
    for (const [k, v] of Object.entries(this.parts)) if (v.length) out[k] = mergeGeometries(v, false);
    return out;
  }
}

export const DIM = { gateHalf: 5.8, archR: 2.75, spring: 4.1, wallTop: 9, towerX: 8.5, outerX: 25, wallZ: 0, depth: 3.2 };

function tower(b, x, z, w, H, big) {
  const plinth = big ? 3.8 : 3, top = w - .75;
  const at = (y) => w + (top - w) * (y / H);
  b.frustum('base', w + 1.3, w + 1.3, w + .55, w + .55, plinth, x, 0, z);
  b.frustum('base', w + .75, w + .75, w + .5, w + .5, .28, x, plinth, z);
  if (b.ruin && Math.abs(x - 8.5) > 1) { // cuerpo hueco y partido
    const t = .85, o = w / 2, taper = (px, py, pz) => { const k = at(py) / w; return [x + (px - x) * k, py, z + (pz - z) * k]; };
    b.jagged('wall', x - o, x + o, z + o - t, z + o, H, undefined, taper); b.jagged('wall', x - o, x + o, z - o, z - o + t, H, undefined, taper);
    b.jagged('wall', x - o, x - o + t, z - o + t, z + o - t, H, undefined, taper); b.jagged('wall', x + o - t, x + o, z - o + t, z + o - t, H, undefined, taper);
  } else b.frustum('wall', w, w, top, top, H, x, 0, z);
  // aristas y fajas
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const lo = at(plinth) / 2, hi = top / 2;
    b.strut('trim', V(x + sx * lo, plinth, z + sz * lo), V(x + sx * hi, H, z + sz * hi), .33, .9);
  }
  for (const y of big ? [plinth + .75, 8.1, H - 1.1] : [plinth + .7, H - 1]) {
    const s = at(y) / 2 + .1, L = s * 2 + .9;
    for (const k of [-1, 1]) {
      b.strut('trim', V(x - L / 2, y, z + k * s), V(x + L / 2, y, z + k * s), .17, 1);
      b.strut('trim', V(x + k * s, y + .1, z - L / 2), V(x + k * s, y + .1, z + L / 2), .17, 1);
    }
  }
  // saeteras
  const wy = big ? 10 : 6.6, s = at(wy) / 2;
  for (const [dx, dz, ry] of [[0, 1, 0], [0, -1, 0], [1, 0, 1], [-1, 0, 1]]) {
    const px = x + dx * s, pz = z + dz * s, o = .04;
    b.block('dark', ry ? .14 : .62, 1.35, ry ? .62 : .14, px + dx * o, wy, pz + dz * o);
    for (const k of [-1, 1]) b.box('beam', .16, 1.6, .24, px + (ry ? dx * .05 : k * .39), wy, pz + (ry ? k * .39 : dz * .05), 0, ry ? Math.PI / 2 : 0);
    for (const k of [-1, 1]) b.box('beam', 1.15, .17, .28, px + dx * .05, wy + k * .76, pz + dz * .05, 0, ry ? Math.PI / 2 : 0);
  }
  // caseta de vigía
  const P = top + 1.7, h = P / 2;
  for (let i = -2; i <= 2; i++) {
    b.box('beam', P + .5, .26, .26, x, H + .12, z + i * (P / 4.4));
  }
  b.block('plank', P, .16, P, x, H + .33, z);
  for (const k of [-1, 1]) {
    b.box('beam', P + .5, .34, .3, x, H + .4, z + k * h); b.box('beam', .3, .34, P + .5, x + k * h, H + .42, z);
    for (const t of [-1, 0, 1]) {
      const q = t * (top / 2 - .25);
      b.strut('beam', V(x + q, H - 1.35, z + k * (top / 2)), V(x + q, H + .1, z + k * (h - .1)), .22);
      b.strut('beam', V(x + k * (top / 2), H - 1.35, z + q), V(x + k * (h - .1), H + .1, z + q), .22);
    }
  }
  const f = H + .55, post = 2.75, e = h - .1;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.box('beam', .3, post, .3, x + sx * e, f + post / 2, z + sz * e);
    b.strut('beam', V(x + sx * e, f + post - 1, z + sz * e), V(x + sx * (e - 1), f + post - .05, z + sz * e), .16);
    b.strut('beam', V(x + sx * e, f + post - 1, z + sz * e), V(x + sx * e, f + post - .05, z + sz * (e - 1)), .16);
  }
  for (const k of [-1, 1]) {
    b.box('beam', .2, post, .2, x, f + post / 2, z + k * e); b.box('beam', .2, post, .2, x + k * e, f + post / 2, z);
    for (const y of [1.1, .1]) { b.box('beam', e * 2, .15, .2, x, f + y, z + k * e); b.box('beam', .2, .15, e * 2, x + k * e, f + y, z); }
    b.box('beam', P + .5, .3, .3, x, f + post, z + k * e); b.box('beam', .3, .3, P + .5, x + k * e, f + post + .02, z);
    const n = Math.round(e * 2 / .3);
    for (let i = 0; i < n; i++) {
      const q = -e + (i + .5) * (e * 2 / n), hh = .95 + (rnd() - .5) * .07;
      b.box('plank', .27, hh, .07, x + q, f + .58, z + k * (e + .06)); b.box('plank', .07, hh, .27, x + k * (e + .06), f + .58, z + q);
    }
  }
  // cubierta a cuatro aguas
  const R = P + 1.7, rh = big ? 2.9 : 2.5, ry = f + post + .1, slope = Math.hypot(R / 2, rh);
  for (let i = 0; i < 4; i++) {
    const g = new THREE.BufferGeometry();
    const N = 10, pos = [], uv = [];
    for (let r = 0; r < N; r++) { // cada hilada vuela un poco sobre la siguiente
      const t0 = r / N, t1 = (r + 1) / N, w0 = R / 2 * (1 - t0), w1 = R / 2 * (1 - t1), sag = (t) => -Math.sin(t * Math.PI) * .16;
      const y0 = ry + rh * t0 + sag(t0) + .07, y1 = ry + rh * t1 + sag(t1);
      const A = [-w0, y0, w0], B = [w0, y0, w0], C = [w1, y1, w1], D = [-w1, y1, w1], A2 = [-w0, y0 - .09, w0 - .02], B2 = [w0, y0 - .09, w0 - .02];
      const push = (...a) => a.forEach((q) => { pos.push(...q); uv.push(q[0], q === A2 || q === B2 ? t0 * slope - .09 : q[1] === y0 ? t0 * slope : t1 * slope); });
      push(A, B, C, A, C, D, A2, B2, B, A2, B, A);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals(); b.add('roof', g.rotateY(i * Math.PI / 2).translate(x, 0, z));
    const c = Math.PI / 4 + i * Math.PI / 2, k = R / 2 * Math.SQRT2;
    b.strut('beam', V(x + Math.sin(c) * (k + .1), ry + .06, z + Math.cos(c) * (k + .1)), V(x, ry + rh + .1, z), .15);
  }
  b.add('dark', planarUV(new THREE.BoxGeometry(R - .3, .05, R - .3).translate(x, ry + .02, z)));
  for (const k of [-1, 1]) { b.box('beam', R + .1, .18, .14, x, ry, z + k * R / 2); b.box('beam', .14, .18, R + .1, x + k * R / 2, ry, z); }
  const tip = ry + rh;
  b.strut('beam', V(x, tip - .3, z), V(x, tip + (big ? 3.1 : .9), z), .09, .6);
  b.add('iron', new THREE.SphereGeometry(.17, 10, 8).translate(x, tip + (big ? 3.1 : .9), z));
  return { x, z, tip, floor: f, H };
}

function parapet(b, x0, x1, y, zf, zb, skip = []) {
  const L = x1 - x0, cx = (x0 + x1) / 2;
  b.block('plank', L, .16, zf - zb + 1.1, cx, y + .2, (zf + zb) / 2);
  b.box('beam', L, .36, .34, cx, y + .12, zf + .55); b.box('beam', L, .3, .3, cx, y + .12, zb - .5);
  const n = Math.max(2, Math.round(L / 2.1));
  for (let i = 0; i <= n; i++) {
    const x = x0 + .25 + (L - .5) * i / n;
    b.box('beam', .26, .3, zf - zb + 1.7, x, y - .08, (zf + zb) / 2 + .05);
    if (!skip.some((s) => Math.abs(s - x) < .9)) b.strut('beam', V(x, y - 1.25, zf + .02), V(x, y - .1, zf + .62), .2);
    b.box('beam', .18, 1.5, .18, x, y + .95, zf + .5); b.box('beam', .16, 1.15, .16, x, y + .8, zb - .45);
  }
  for (const h of [.62, 1.05, 1.42]) b.box('beam', L, .13, .1, cx, y + h, zf + .5);
  for (const h of [.75, 1.3]) b.box('beam', L, .1, .1, cx, y + h, zb - .45);
  const groups = Math.max(2, Math.round(L / 3.1)), gw = L / groups;
  const gaps = [];
  for (let g = 0; g < groups; g++) {
    const s = x0 + g * gw, c = 5;
    for (let i = 0; i < c; i++) b.stake(s + .24 + i * .35, y + .12, zf + .66, 1.65 + rnd() * .22, .165);
    gaps.push(s + .24 + 1.75 + (gw - 1.99) / 2);
  }
  return gaps;
}

function buttress(b, x, z, w, h, d) {
  const s = new THREE.Shape([[0, 0], [d, 0], [d * .72, h * .74], [0, h]].map(([a, c]) => new THREE.Vector2(a, c)));
  b.add('base', planarUV(new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(x + w / 2, 0, z)));
  const a = V(x, h * .74 + .1, z + d * .74), c = V(x, h + .12, z - .02), L = a.distanceTo(c);
  const g = planarUV(new THREE.BoxGeometry(w + .24, .24, L));
  g.rotateX(Math.atan2(c.y - a.y, a.z - c.z)).translate(x, (a.y + c.y) / 2, (a.z + c.z) / 2); b.add('base', g);
  b.block('base', w + .4, .8, d + .3, x, .4, z + d / 2);
}

function guard(b, x, y, z, ry) {
  if (b.ruin) return;
  const parts = [
    new THREE.CylinderGeometry(.2, .33, .95, 9).translate(0, .85, 0), new THREE.SphereGeometry(.27, 10, 8).scale(1, .8, .75).translate(0, 1.32, 0),
    new THREE.SphereGeometry(.155, 10, 8).translate(0, 1.67, 0), new THREE.ConeGeometry(.18, .3, 10).translate(0, 1.84, 0),
    new THREE.CylinderGeometry(.022, .022, 2.7, 6).translate(.42, 1.35, .1), new THREE.ConeGeometry(.06, .34, 6).translate(.42, 2.85, .1),
    new THREE.CylinderGeometry(.06, .06, .5, 6).rotateZ(1).translate(.26, 1.2, .08), new THREE.CylinderGeometry(.13, .15, .5, 8).translate(0, .25, 0),
  ];
  for (const g of parts) b.add('iron', g.rotateY(ry).translate(x, y, z));
}

function doorLeaf(side) {
  const b = new Builder(), R = DIM.archR - .04, S = DIM.spring, arch = (x) => S + Math.sqrt(Math.max(0, R * R - x * x));
  const sh = new THREE.Shape(); sh.moveTo(.02, .06); sh.lineTo(R, .06); sh.lineTo(R, S);
  for (let i = 1; i <= 16; i++) { const a = i / 16 * Math.PI / 2; sh.lineTo(Math.max(.02, Math.cos(a) * R), S + Math.sin(a) * R); }
  b.add('plank', planarUV(new THREE.ExtrudeGeometry(sh, { depth: .2, bevelEnabled: false }).translate(0, 0, -.1)));
  for (const [y, h] of [[.24, .34], [1.75, .2], [3.35, .2], [4.75, .2]]) for (const z of [.13, -.13]) {
    const w = y > S ? Math.sqrt(R * R - (y - S + h / 2) ** 2) : R;
    b.box('iron', w - .02, h, .07, w / 2, y, z);
    if (z > 0) for (let i = 0; i < 6; i++) b.add('iron', new THREE.SphereGeometry(.055, 7, 5).scale(1, 1, .7).translate(.24 + i * (w - .45) / 5, y, z + .045));
  }
  b.box('iron', .16, S + R - .1, .1, .1, (S + R) / 2, .14);
  const rim = new THREE.Shape(); rim.moveTo(R, .06); rim.lineTo(R, S);
  for (let i = 1; i <= 16; i++) { const a = i / 16 * Math.PI / 2; rim.lineTo(Math.cos(a) * R, S + Math.sin(a) * R); }
  for (let i = 16; i >= 0; i--) { const a = i / 16 * Math.PI / 2; rim.lineTo(Math.cos(a) * (R - .17), S + Math.sin(a) * (R - .17)); }
  rim.lineTo(R - .17, .06);
  b.add('iron', planarUV(new THREE.ExtrudeGeometry(rim, { depth: .09, bevelEnabled: false }).translate(0, 0, .09)));
  b.add('iron', new THREE.TorusGeometry(.2, .035, 8, 20).translate(.46, 2.42, .22));
  b.add('iron', new THREE.SphereGeometry(.1, 10, 8).translate(.46, 2.62, .17));
  const out = b.merged();
  for (const g of Object.values(out)) {
    if (side < 0) { // espejo
      g.scale(-1, 1, 1);
      for (const a of Object.values(g.attributes)) for (let i = 0; i < a.count; i += 3) for (let c = 0; c < a.itemSize; c++) {
        const t = a.getComponent(i, c); a.setComponent(i, c, a.getComponent(i + 1, c)); a.setComponent(i + 1, c, t);
      }
    }
    g.translate(-side * R, 0, 0); // origen en la bisagra
  }
  return out;
}

export function buildFortress(ruin = false) {
  seed = 7;
  const b = new Builder(ruin), D = DIM, zb = -D.depth;
  // lienzo de la puerta con el hueco del arco
  const hole = (r) => {
    const s = new THREE.Shape(); s.moveTo(-D.gateHalf - 1, 0); s.lineTo(-r, 0); s.lineTo(-r, D.spring);
    for (let i = 1; i < 28; i++) { const a = Math.PI - i / 28 * Math.PI; s.lineTo(Math.cos(a) * r, D.spring + Math.sin(a) * r); }
    s.lineTo(r, D.spring); s.lineTo(r, 0); s.lineTo(D.gateHalf + 1, 0); s.lineTo(D.gateHalf + 1, D.wallTop); s.lineTo(-D.gateHalf - 1, D.wallTop); return s;
  };
  const arch = (x) => (Math.abs(x) < D.archR ? D.spring + Math.sqrt(D.archR ** 2 - x * x) + .05 : 0);
  if (ruin) b.jagged('wall', -6.6, 6.6, zb, 0, D.wallTop, arch);
  else b.add('wall', planarUV(new THREE.ExtrudeGeometry(hole(D.archR), { depth: D.depth, bevelEnabled: false }).translate(0, 0, zb)));
  for (const s of [-1, 1]) {
    b.block('base', D.gateHalf - D.archR - .5, 2.6, D.depth + .5, s * (D.archR + .5 + (D.gateHalf - D.archR - .5) / 2), 1.3, zb / 2);
    // jambas
    let y = 0, i = 0;
    while (y < D.spring - .1) {
      const h = Math.min(D.spring - y, .62 + rnd() * .2), w = i++ % 2 ? .78 : .98;
      b.block('arch', w, h - .035, 1, s * (D.archR + w / 2 - .06), y + h / 2, .02); y += h;
    }
    b.block('arch', 1.24, .3, 1.16, s * (D.archR + .54), D.spring, .04);
    b.box('trim', D.gateHalf - 4, .32, .32, s * (4 + (D.gateHalf - 4) / 2), 7.75, .1);
  }
  const N = 15;
  for (let i = 0; i < N; i++) {
    const key = i === (N - 1) / 2, a0 = Math.PI * i / N + .008, a1 = Math.PI * (i + 1) / N - .008, r0 = D.archR - .06, r1 = D.archR + (key ? 1.2 : .92 + (i % 2) * .07);
    const s = new THREE.Shape([[r0, a0], [r1, a0], [r1, a1], [r0, a1]].map(([r, a]) => new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r)));
    const d = key ? 1.2 : 1;
    b.add('arch', planarUV(new THREE.ExtrudeGeometry(s, { depth: d - .08, bevelEnabled: true, bevelSize: .03, bevelThickness: .04, bevelSegments: 1 }).translate(0, D.spring + .12, -.46)));
  }
  b.box('trim', D.gateHalf * 2, .42, .4, 0, 8.05, .1);

  const T = [];
  for (const s of [-1, 1]) {
    T.push(tower(b, s * D.towerX, -.6, 5.6, 13.6, true));
    T.push(tower(b, s * D.outerX, -1.2, 4.8, 9.8, false));
    buttress(b, s * (D.towerX + 1.1), 2.1, 1.5, 6.6, 2.2);
    // muralla lateral
    const x0 = D.towerX + 2.2, x1 = D.outerX - 2, L = x1 - x0, cx = s * (x0 + x1) / 2, H = 7.8;
    if (ruin) { b.jagged('wall', cx - L / 2, cx + L / 2, -2.8, -.2, H); b.jagged('base', cx - L / 2, cx + L / 2, -3.2, .2, 2.4); }
    else { b.block('wall', L, H, 2.6, cx, H / 2, -1.5); b.frustum('base', L, 4, L, 3.1, 2.5, cx, 0, -1.5); }
    for (const y of [4.1, 6.5]) b.strut('trim', V(cx - L / 2, y, -.12), V(cx + L / 2, y, -.12), .17, 1);
    for (const x of [14.3, 20.1]) { b.strut('trim', V(s * x, 2.3, -.1), V(s * x, H, -.1), .27, .92); }
    buttress(b, s * 17.2, -.1, 1.35, 4.6, 1.7);
    const gaps = parapet(b, Math.min(s * x0, s * x1) - (s < 0 ? 0 : .2), Math.max(s * x0, s * x1) + (s < 0 ? .2 : 0), H, -.2, -2.8);
    guard(b, gaps[s < 0 ? 1 : 2], H + .28, -.6, .2 * s); guard(b, gaps[s < 0 ? 3 : 0], H + .28, -.7, -.3);
    // cobertizo adosado
    const hx = s * 21.6;
    for (const k of [-1, 1]) { b.strut('beam', V(hx + k * 1.35, 0, 2), V(hx + k * 1.35, 2.5, 1.9), .12, .9); b.strut('beam', V(hx + k * 1.35, 2.5, 2.2), V(hx + k * 1.35, 3.3, .2), .12); }
    b.strut('beam', V(hx - 1.7, 2.5, 2), V(hx + 1.7, 2.5, 2), .13, 1);
    b.box('plank', 3.3, .09, 2.35, hx, 2.98, 1.12, .385);
    for (const [ox, w] of [[-.7, .8], [.25, .7]]) b.box('plank', w, w, w, hx + ox, w / 2, 1.1, 0, ox);
    b.box('plank', .55, .55, .55, hx - .5, 1.05, 1.1, 0, .5);
    // pebetero
    const px = s * 4.55, pz = 2.7;
    b.block('base', 1.15, .95, 1.15, px, .47, pz); b.block('base', 1.4, .18, 1.4, px, 1.02, pz);
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; b.strut('iron', V(px + Math.cos(a) * .3, 1.14, pz + Math.sin(a) * .3), V(px + Math.cos(a) * .55, 1.78, pz + Math.sin(a) * .55), .05); }
    for (const [r, y] of [[.36, 1.25], [.46, 1.5], [.55, 1.76]]) b.add('iron', new THREE.TorusGeometry(r, .035, 6, 24).rotateX(Math.PI / 2).translate(px, y, pz));
    b.add('dark', new THREE.SphereGeometry(.36, 10, 6).scale(1, .5, 1).translate(px, 1.35, pz));
  }
  const g = parapet(b, -D.gateHalf, D.gateHalf, D.wallTop, 0, zb, [0]);
  guard(b, g[0], D.wallTop + .28, -.5, .15); guard(b, g[g.length - 1], D.wallTop + .28, -.5, -.2);

  // estandartes: [x, y superior, z, escala, giro]
  const banners = [
    [-4.62, 7.35, .5, .92], [4.62, 7.35, .5, .92],
    [-7.35, 9.35, 2.5, 1.18], [7.35, 9.35, 2.5, 1.18],
    [-12.5, 6.9, .3, 1.2], [12.5, 6.9, .3, 1.2], [-18.75, 6.9, .3, 1.2], [18.75, 6.9, .3, 1.2],
  ];
  const hung = banners.filter(([x, y, z]) => !ruin || y + .4 < ruinHeight(x, z) || x > 18);
  for (const [x, y, z, s] of hung) {
    b.strut('beam', V(x - 1.02 * s, y, z - .07), V(x + 1.02 * s, y, z - .07), .05, 1);
    for (const k of [-1, 1]) { b.box('iron', .05, .05, .62, x + k * .7 * s, y, z - .3); b.add('iron', new THREE.SphereGeometry(.085, 8, 6).translate(x + k * 1.05 * s, y, z - .07)); }
  }
  const cloth = new THREE.PlaneGeometry(2.12, 3.253, 12, 22).translate(0, .367 - 3.253 / 2, 0);
  const flag = new THREE.PlaneGeometry(2.8, 1.6, 18, 8).translate(1.4, 0, 0);
  return {
    geos: b.merged(), door: { l: doorLeaf(-1), r: doorLeaf(1), x: D.archR - .04, z: -.35 }, cloth, flag, banners: hung, ruin,
    flags: T.filter((q, i) => i % 2 === 0 && (!ruin || q.x > 0)).map((t) => [t.x, t.tip + 2.1, t.z]), fires: ruin ? [[4.55, 1.4, 2.7, 1], [-14.6, 1.1, .8, 1.7], [-8.4, .3, 4.3, 1.25], [24.6, 8.6, -.6, 1.3]] : [[-4.55, 1.4, 2.7, 1], [4.55, 1.4, 2.7, 1]], towers: T,
  };
}
