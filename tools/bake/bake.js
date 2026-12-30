import * as THREE from 'three';
import { FACTIONS } from '../../src/factions.js';
import { buildFortress } from './model.js';
import { makeTextures } from './materials.js';
import { buildStatic } from './world.js';

const renderer = new THREE.WebGLRenderer({ antialias: false }), RES = 3072;
// Un triángulo se queda solo si algún píxel lo ve desde alguna cámara posible (o desde el sol, para las sombras).
function visible(tris, sun) {
  const pos = new Float32Array(tris.length * 9); tris.forEach((t, i) => t.forEach((q, j) => pos.set(q.slice(0, 3), i * 9 + j * 3)));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.FrontSide, vertexShader: 'in vec3 position;uniform mat4 projectionMatrix,modelViewMatrix;flat out int id;void main(){id=gl_VertexID/3+1;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'precision highp float;flat in int id;out vec4 c;void main(){c=vec4(float(id&255),float((id>>8)&255),float((id>>16)&255),255.)/255.;}' });
  const scene = new THREE.Scene(), mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; scene.add(mesh);
  const rt = new THREE.WebGLRenderTarget(RES, RES), cam = new THREE.OrthographicCamera(-41, 41, 41, -41, 1, 400), buf = new Uint8Array(RES * RES * 4), seen = new Uint8Array(tris.length + 1), views = [new THREE.Vector3(...sun).normalize()];
  for (const el of [32, 47, 62]) for (let i = 0; i < 12; i++) views.push(new THREE.Vector3().setFromSphericalCoords(1, (90 - el) * Math.PI / 180, (i + el / 47 * .5) / 12 * Math.PI * 2));
  renderer.setClearColor(0, 0);
  for (const d of views) { cam.position.copy(d).multiplyScalar(150); cam.lookAt(0, 0, 0); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, RES, RES, buf); const u = new Uint32Array(buf.buffer); for (let i = 0; i < u.length; i++) seen[u[i] & 0xffffff] = 1; }
  // control: vistas al azar que no se usaron para decidir
  let miss = 0, total = 0; for (let k = 0; k < 5; k++) { const d = new THREE.Vector3().setFromSphericalCoords(150, (28 + 30 * (k * .377 % 1)) * Math.PI / 180, k * 2.399 + .11); cam.position.copy(d); cam.lookAt(0, 0, 0); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, RES, RES, buf); const u = new Uint32Array(buf.buffer); for (let i = 0; i < u.length; i++) { const q = u[i] & 0xffffff; if (q) { total++; if (!seen[q]) miss++; } } }
  window.holes = `${miss} de ${total} px`;
  renderer.setRenderTarget(null); rt.dispose(); return tris.filter((_, i) => seen[i + 1]);
}

const L = 256, img = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const small = (im) => { let w = 1024, c = document.createElement('canvas'); c.width = c.height = w; c.getContext('2d').drawImage(im, 0, 0, w, w); while (w > L) { const d = document.createElement('canvas'); d.width = d.height = w / 2; d.getContext('2d').drawImage(c, 0, 0, w / 2, w / 2); c = d; w /= 2; } return c.getContext('2d').getImageData(0, 0, L, L); };
const vn = (x, y, P) => { const h = (i, j) => { const s = Math.sin(((i % P) + P) % P * 127.1 + ((j % P) + P) % P * 311.7) * 43758.5; return s - Math.floor(s); }, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; };

async function strip(f, used, canv) {
  const c = document.createElement('canvas'); c.width = L; c.height = L * used.length; const g = c.getContext('2d'), cov = [1, 3, 5].map((i) => parseInt(f.cover.color.slice(i, i + 2), 16)), cache = {};
  const tile = async (k) => (cache[k] ??= (async () => { // el relieve se pinta en el color: ya no hace falta mapa de normales
    const a = small(await img(`/textures/${f.id}_${k}_color.webp`)), n = small(await img(`/textures/${f.id}_${k}_normal.webp`)); for (let i = 0; i < a.data.length; i += 4) { const l = Math.max(.5, Math.min(1.3, 1 + ((n.data[i] / 127.5 - 1) * -.35 + (n.data[i + 1] / 127.5 - 1) * .7) * .75)); for (let q = 0; q < 3; q++) a.data[i + q] *= l; } return a; })());
  for (const [row, name] of used.entries()) {
    if (name[0] === 'c' && name.length === 2) { g.drawImage(canv[+name[1]].image, 0, row * L, L, L); continue; }
    const [k, mod] = name.split('_'), src = await tile(k === 'grain' ? 'ground' : k), d = new ImageData(new Uint8ClampedArray(src.data), L, L), p = d.data; let mean = 0; if (k === 'grain') { for (let i = 0; i < p.length; i += 4) mean += p[i] + p[i + 1] + p[i + 2]; mean /= p.length / 4; }
    for (let i = 0; i < p.length; i += 4) {
      const x = i / 4 % L, y = Math.floor(i / 4 / L), big = vn(x / L * 6, y / L * 6, 6) * .6 + vn(x / L * 16, y / L * 16, 16) * .4;
      if (k === 'grain') { const v = Math.min(255, 218 * (p[i] + p[i + 1] + p[i + 2]) / mean); p[i] = p[i + 1] = p[i + 2] = v; }
      if (mod === 'top') { const lum = (p[i] + p[i + 1] + p[i + 2]) / 3 / 128, a = (f.id === 'borealis' ? .66 + .3 * big : Math.min(1, Math.max(0, (big - .3) * 3)) * f.cover.amount * .8); for (let q = 0; q < 3; q++) p[i + q] += (cov[q] * Math.min(1.05, .8 + .2 * lum) - p[i + q]) * a; }
      if (mod === 'burn') { const e = vn(x / L * 4, y / L * 4, 4) * .72 + vn(x / L * 14, y / L * 14, 14) * .28 - .3; if (e < 0) p[i + 3] = 0; else if (e < .022) { p[i] = 255; p[i + 1] = 105; p[i + 2] = 20; } }
    }
    g.putImageData(d, 0, row * L);
  }
  return c.toDataURL('image/webp', .8).split(',')[1];
}

window.bake = async (id) => {
  const i = FACTIONS.findIndex((q) => q.id === id), f = FACTIONS[i], fort = buildFortress(!!f.ruin), { bins, canv } = buildStatic(f, fort, makeTextures(f), 101 + i * 37), before = Object.fromEntries(Object.entries(bins).map(([k, v]) => [k, v.length]));
  bins.opaque = visible(bins.opaque, f.sun.dir);
  const used = [...new Set(Object.values(bins).flat(3).filter((x) => typeof x === 'string'))].sort(), verts = [], index = [], groups = {}, key = new Map(), q8 = (v) => Math.round(Math.sqrt(Math.min(1, Math.max(0, v))) * 255);
  for (const [name, tris] of Object.entries(bins)) { const s = index.length; for (const t of tris) for (const q of t) { const e = [...q.slice(0, 3).map((v) => Math.round(v * 200)), Math.round(q[6] * 256), Math.round(q[7] * 256), used.indexOf(q[8]), q[12] ? 1 : 0, ...q.slice(3, 6).map((v) => Math.round(v * 127)), ...q.slice(9, 12).map(q8)], k = e.join(); let n = key.get(k); if (n === undefined) { n = verts.push(e) - 1; key.set(k, n); } index.push(n); } groups[name] = [s, index.length - s]; }
  // Flujos por atributo, en diferencias: comprimen mucho mejor que los vértices intercalados.
  const nv = verts.length, ni = index.length, out = new Uint8Array(nv * 18 + ni * 2); let o = 0;
  for (let k = 0; k < 5; k++) { let prev = 0; verts.forEach((e, n) => { const d = (e[k] - prev) & 65535, z = (((d << 17) >> 16) ^ ((d << 16) >> 31)) & 65535; prev = e[k]; out[o + n] = z & 255; out[o + nv + n] = z >> 8; }); o += nv * 2; }
  for (let k = 5; k < 13; k++) { let prev = 0; verts.forEach((e, n) => { out[o + n] = e[k] - prev; prev = e[k]; }); o += nv; }
  let top = 0; index.forEach((v, n) => { const d = top - v; if (v === top) top++; out[o + n] = d & 255; out[o + ni + n] = d >> 8; });
  const r2 = (a) => a.map((v) => Math.round(v * 1000) / 1000), b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  return { meta: { v: nv, i: ni, layers: used.length, groups, door: [fort.door.x, fort.door.z], banners: fort.banners.map(r2), flags: fort.flags.map(r2), fires: fort.fires.map(r2) }, bin: b64(out), tex: await strip(f, used, canv), stats: { holes: window.holes, before, after: Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, v[1] / 3])), nv, used } };
};
window.ready = true;
