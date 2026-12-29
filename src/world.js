import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeMaterials, weather, shared } from './materials.js';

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
const pathX = (z) => Math.sin(z * .05) * 5 * smooth(4, 40, z);
function height(x, z) {
  const near = smooth(0, 14, Math.max(Math.abs(x) - 29, Math.abs(z + 1) - 7));
  const path = 1 - smooth(3, 9, Math.abs(x - pathX(z)));
  const far = smooth(45, 120, Math.hypot(x, z));
  return ((vnoise(x * .07 + 9, z * .07) - .42) * 3.4 + (vnoise(x * .3, z * .3) - .5) * .5) * near * (1 - path * .85) + far * (vnoise(x * .022 + 3, z * .022) * 26 - 3) * (1 - path * .4);
}

function sky(f) {
  const u = { top: { value: C(f.sky.top) }, hor: { value: C(f.sky.horizon) }, sun: { value: C(f.sky.sun) }, dir: { value: new THREE.Vector3(...f.sun.dir).normalize() }, cloud: { value: f.sky.cloud }, night: { value: 0 }, clay: shared.clay, t: shared.time };
  const m = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u,
    vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform vec3 top,hor,sun,dir;uniform float cloud,night,t,clay;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+7.;a*=.5;}return s;}
      void main(){vec3 q=normalize(d);float y=max(q.y,0.);
        vec3 c=mix(hor,top,pow(smoothstep(0.,.5,y),.7));
        float s=max(dot(q,dir),0.);
        vec2 p=q.xz/(y+.22)*1.5;float cl=smoothstep(.46,.86,fb(p+t*.006))*smoothstep(.02,.3,y)*cloud;
        c=mix(c,mix(vec3(1.),sun,.4)*1.04,cl);
        c+=sun*(pow(s,6.)*.16+pow(s,60.)*.35+smoothstep(.9994,.9998,s)*4.)*(1.-night);
        vec3 nc=mix(hor*vec3(.12,.17,.3),vec3(.012,.022,.055),smoothstep(0.,.5,y));
        vec2 g=q.xz/(y+.4)*70.;float st=step(.994,h(floor(g)))*smoothstep(.45,.0,length(fract(g)-.5));
        nc+=st*h(floor(g)+3.)*smoothstep(.05,.3,y)*(1.-cl)+cl*vec3(.05,.07,.11);
        nc+=vec3(.75,.85,1.)*(smoothstep(.9987,.9991,s)*1.3+pow(s,40.)*.14);
        c=mix(c,nc,night);gl_FragColor=vec4(mix(c,mix(vec3(.62,.6,.57),vec3(.36,.35,.34),y)*(1.-night*.85),clay),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  m.renderOrder = -1; m.frustumCulled = false; return m;
}

function ground(f, tex) {
  const g = new THREE.PlaneGeometry(300, 300, 190, 190).rotateX(-Math.PI / 2), p = g.attributes.position, uv = g.attributes.uv, col = new Float32Array(p.count * 3);
  const path = C(f.ground.path), one = C('#ffffff'), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { // malla más densa cerca de la fortaleza
    const q = (v) => Math.sign(v) * (Math.abs(v) * .45 + 150 * .55 * (Math.abs(v) / 150) ** 2.4);
    const x = q(p.getX(i)), z = q(p.getZ(i)); p.setXYZ(i, x, height(x, z), z); uv.setXY(i, x, z);
    const w = 2.6 + vnoise(x * .4, z * .4) * 2.4, k = (1 - smooth(w - 1.2, w + 1.8, Math.abs(x - pathX(z)))) * smooth(-14, -4, z);
    const ao = .5 + .5 * smooth(0, 3.4, Math.hypot(Math.max(0, Math.abs(x) - 27.5), Math.max(0, Math.abs(z + 1) - 2.6)) + (Math.abs(x) < 2.6 ? 2 : 0));
    c.copy(one).lerp(path, k * .85).multiplyScalar(ao); col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  const m = weather(new THREE.MeshStandardMaterial({ ...tex.ground, vertexColors: true, roughness: f.id === 'borealis' ? .8 : 1 }), f, { ground: true });
  m.normalScale.setScalar(1.3);
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; return mesh;
}

function rock(s) {
  let g = new THREE.IcosahedronGeometry(1, 5); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g, 1e-3); const p = g.attributes.position, r = rng(s), a = r() * 9;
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
  const g = new THREE.CylinderGeometry(r1, r0, h, 10, 8).translate(0, h / 2, 0), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / h, a = Math.atan2(p.getZ(i), p.getX(i)), fl = 1 + Math.pow(1 - y, 9) * (1.1 + .6 * Math.sin(a * 4));
    p.setXYZ(i, p.getX(i) * fl + Math.sin(y * 2.6) * bend, p.getY(i), p.getZ(i) * fl); uv.setXY(i, uv.getX(i) * r0 * 6, p.getY(i));
  }
  g.computeVertexNormals(); return g;
};
const leafMat = (f, map, extra = {}, amount = 0) => weather(new THREE.MeshStandardMaterial({ map, alphaTest: .32, side: THREE.DoubleSide, roughness: .9, ...extra }), f, { amount });

const clearZone = (x, z, m) => (Math.abs(x) < 31 + m && z > -9 - m && z < 9 + m) || (Math.abs(x) < 26 + m * 1.5 && z >= 0 && z < 60);

function forest(f, tex, r, group) {
  const leaves = canvasTex(256, 256, (g) => {
    for (let i = 0; i < 150; i++) {
      const a = r() * 6.28, d = Math.sqrt(r()) * 104, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, l = 40 + r() * 30;
      g.save(); g.translate(x, y); g.rotate(r() * 6.28); g.fillStyle = `hsl(${74 + r() * 24} ${30 + r() * 18}% ${l * .52}%)`;
      g.beginPath(); g.ellipse(0, 0, 5 + r() * 4, 12 + r() * 6, 0, 0, 7); g.fill(); g.restore();
    }
  });
  const lm = leafMat(f, leaves), bark = weather(new THREE.MeshStandardMaterial({ ...tex.beam, color: '#a69c8c', roughness: 1 }), f, { amount: .8 });
  const list = []; for (let i = 0; list.length < 74 && i < 2000; i++) {
    const a = r() * 6.28, d = 34 + r() * 72, x = Math.cos(a) * d * 1.05, z = Math.sin(a) * d; if (clearZone(x, z, 4) || list.some((q) => Math.hypot(q.x - x, q.z - z) < 6)) continue;
    list.push({ x, z, s: .85 + r() * .75, ry: r() * 6.28, sink: .3, c: .75 + r() * .4 });
  }
  for (let v = 0; v < 2; v++) {
    const mine = list.filter((_, i) => i % 2 === v), parts = [trunkGeo(.85, .22, 15, v ? .8 : -.6)], cs = [];
    const clusters = []; for (let i = 0; i < 13; i++) {
      const a = i * 2.4 + v, y = 8.5 + i * .68, d = (1 - Math.abs(i - 4) / 13) * 3.9, p = new THREE.Vector3(Math.cos(a) * d, y, Math.sin(a) * d); clusters.push(p);
      const g = new THREE.CylinderGeometry(.06, .2, 1, 6).translate(0, .5, 0).toNonIndexed(), b = new THREE.Vector3(0, y - 2.4, 0), q = p.clone().sub(b);
      g.scale(1, q.length(), 1).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.normalize())).translate(b.x, b.y, b.z); parts.push(g);
    }
    for (const p of clusters) for (let i = 0; i < 11; i++) {
      const n = new THREE.Vector3(r() - .5, r() - .35, r() - .5).normalize(), q = p.clone().addScaledVector(n, 1.1 + r() * 1.3), w = 2 + r() * 1.3;
      cs.push({ w, h: w, p: q, r: [r() * 6, r() * 6, r() * 6], n: n.clone().add(new THREE.Vector3(q.x * .12, .35, q.z * .12)).normalize() });
    }
    group.add(instances(mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g))), bark, mine), instances(cards(cs), lm, mine));
  }
  // hiedra sobre los muros
  const ivy = [], runs = [[-11.6, 2.35, 7.4], [-6, 2.1, 5], [11.3, .4, 6.8], [6.1, 2.1, 6.2], [-15.6, .25, 6.4], [16, .25, 5.4], [-23, 1.6, 6.2], [26.7, 1.7, 7.5], [23.3, 1.7, 4]];
  for (const [x, z, h] of runs) for (let i = 0; i < 60; i++) {
    const t = r(), y = t * h, s = .35 + r() * .45; ivy.push({ x: x + Math.sin(y * 1.6 + x) * .5 + (r() - .5) * (1.5 - t), y, z: z + .12 + r() * .16 + (y < 3.7 ? .28 : 0), s, ry: (r() - .5) * 1.1, rx: -.25 + r() * .3, rz: r() * 6, c: .55 + r() * .4 });
  }
  const im = instances(new THREE.PlaneGeometry(1, 1), lm, ivy); group.add(im);
  blades(f, r, group, ['#39481f', '#7c8a3f'], 1500, .95, 60);
  // helechos
  const fern = canvasTex(128, 256, (g) => { g.strokeStyle = '#4f6b2b'; g.lineWidth = 3; g.beginPath(); g.moveTo(64, 256); g.lineTo(64, 8); g.stroke(); for (let y = 14; y < 236; y += 9) { const w = Math.sin(y / 256 * 2.7) * 58; g.fillStyle = `hsl(${82 + r() * 12} 40% ${22 + r() * 13}%)`; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(64 + s * w / 2, y + 5, w / 2, 4.5, s * .35, 0, 7); g.fill(); } } });
  const fc = []; for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; fc.push({ w: .55, h: 1.25, pivot: true, p: new THREE.Vector3(), r: [.85 + (i % 2) * .25, a, 0], n: new THREE.Vector3(0, 1, 0) }); }
  group.add(instances(cards(fc), leafMat(f, fern), scatter(r, 110, 9.5, 50, .7, 1.5), false));
}

function scatter(r, n, min, max, s0, s1) {
  const l = []; for (let i = 0; l.length < n && i < n * 30; i++) {
    const x = (r() - .5) * max * 2, z = -max * .7 + r() * max * 1.6, ex = Math.abs(x) - 28, ez = Math.abs(z + .5) - 3.6;
    if (Math.max(ex, ez) < 0 || Math.abs(x - pathX(z)) < 4.6 && z > -4 || r() < Math.max(0, Math.max(ex, ez) / max - .15)) continue;
    l.push({ x, z, s: s0 + r() ** 2 * (s1 - s0), ry: r() * 6.28, c: .7 + r() * .45 });
  } return l;
}
function blades(f, r, group, [a, b], n, s, max) {
  const t = canvasTex(256, 128, (g) => { for (let i = 0; i < 70; i++) { const x = 14 + r() * 228, h = 40 + r() * 84, l = (r() - .5) * 44, w = 3 + r() * 3, q = g.createLinearGradient(0, 128, 0, 128 - h); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.beginPath(); g.moveTo(x - w, 128); g.quadraticCurveTo(x, 128 - h * .6, x + l, 128 - h); g.quadraticCurveTo(x + w, 128 - h * .5, x + w, 128); g.fill(); } });
  const up = new THREE.Vector3(0, 1, 0), g = cards([0, 1.05, 2.1].map((y) => ({ w: 1.7, h: .75, pivot: true, p: new THREE.Vector3(), r: [0, y, 0], n: up })));
  group.add(instances(g, leafMat(f, t), scatter(r, n, 4, max, s * .55, s * 1.35), false));
}
function rocks(f, tex, r, group, n, tint, big) {
  for (let v = 0; v < 3; v++) group.add(instances(rock(v * 31 + 5), weather(new THREE.MeshStandardMaterial({ color: tint, roughness: 1, normalMap: tex.ground.normalMap, normalScale: new THREE.Vector2(.7, .7) }), f, { amount: 1 }), scatter(r, n, 5, 52, .16, big).map((q) => ({ ...q, sink: q.s * .15 }))));
}

function tundra(f, tex, r, group) {
  const branch = canvasTex(256, 256, (g) => {
    g.strokeStyle = '#3b3128'; g.lineWidth = 5; g.beginPath(); g.moveTo(128, 0); g.lineTo(128, 246); g.stroke();
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < 520; i++) {
      const y = 6 + r() * 236, m = Math.sin(Math.min(1, (256 - y) / 256 * 1.25) * 1.57) * 104, s = r() < .5 ? -1 : 1, d = r() ** .8 * m, x = 128 + s * d;
      g.strokeStyle = pass && r() < .62 ? `rgba(${222 + r() * 30},${234 + r() * 18},250,.95)` : `hsl(${140 + r() * 30} ${18 + r() * 12}% ${15 + r() * 15}%)`; g.lineWidth = 2 + r() * 2.4;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + s * (9 + r() * 12), y + 9 + r() * 14); g.stroke();
    }
  });
  const cs = [], T = 15;
  for (let i = 0; i < T; i++) { const t = i / T, y = 2.9 + t * 9.6, L = 3.5 * (1 - t) ** .85 + .45, n = Math.round(9 - t * 4); for (let k = 0; k < n; k++) { const a = k / n * 6.28 + i * .7 + r() * .3; const g = { w: L * .92, h: L, pivot: true, p: new THREE.Vector3(0, y, 0), r: [2.36 - t * .5 + r() * .3, a, 0], n: new THREE.Vector3(Math.sin(a) * .6, .75, Math.cos(a) * .6).normalize() }; cs.push(g); } }
  const list = []; for (let i = 0; list.length < 95 && i < 3000; i++) { const a = r() * 6.28, d = 33 + r() * 75, x = Math.cos(a) * d * 1.05, z = Math.sin(a) * d; if (clearZone(x, z, 2) || list.some((q) => Math.hypot(q.x - x, q.z - z) < 4)) continue; list.push({ x, z, s: .6 + r() * 1.05, ry: r() * 6.28, sink: .2, c: .8 + r() * .3 }); }
  group.add(instances(trunkGeo(.3, .04, 12.6, .05), weather(new THREE.MeshStandardMaterial({ ...tex.beam, roughness: 1 }), f), list), instances(cards(cs), leafMat(f, branch), list));
  // carámbanos en aleros y pasarelas
  const ic = [], add = (x, y, z) => ic.push({ x, y, z, s: .28 + r() ** 2 * 1.05, w: .5 + r() * .3 });
  for (const s of [-1, 1]) for (const [tx, tz, R, y] of [[8.5, -.6, 8.25, 16.95], [25, -1.2, 7.45, 13.15]]) for (let i = 0; i < 64; i++) { const q = (r() - .5) * R, e = R / 2 + .02, k = i % 4; add(s * tx + (k < 2 ? q : (k - 2.5) * 2 * e), y - .08, tz + (k < 2 ? (k - .5) * 2 * e : q)); }
  for (let i = 0; i < 90; i++) { const x = (r() - .5) * 11; add(x, 8.96, .72); const s = r() < .5 ? -1 : 1; add(s * (11.4 + r() * 11), 7.76, .5); }
  const cone = new THREE.ConeGeometry(.085, 1, 6).rotateX(Math.PI).translate(0, -.5, 0);
  group.add(instances(cone, new THREE.MeshPhysicalMaterial({ color: '#d8ecfa', roughness: .12, transparent: true, opacity: .8, envMapIntensity: 1.6 }), ic, false));
  // ventisqueros al pie de los muros
  const drift = new THREE.SphereGeometry(1, 20, 12), dl = []; for (let i = 0; i < 46; i++) { const s = r() < .5 ? -1 : 1, x = s * (5.6 + r() * 22); if (Math.abs(Math.abs(x) - 21.6) < 2.2) continue; dl.push({ x, y: -.12, z: (Math.abs(x) < 12.3 ? 3 : Math.abs(x) > 21 ? 2 : .7) + r() * .6, s: .8 + r() * 1.1, h: .2 + r() * .16, ry: r() * 3 }); }
  group.add(instances(drift, weather(new THREE.MeshStandardMaterial({ ...tex.ground, roughness: .8 }), f, { ground: true }), dl.map((q) => ({ ...q, c: 1 }))));
  rocks(f, tex, r, group, 34, '#8b9299', 2.5); blades(f, r, group, ['#6b5d45', '#b3a27c'], 130, .8, 42);
}

function desert(f, tex, r, group) {
  const up = new THREE.Vector3(0, 1, 0);
  const spike = []; for (let i = 0; i < 34; i++) { const a = i * 2.4, t = i / 34; const g = new THREE.ConeGeometry(.055, 1, 4).toNonIndexed().scale(1, 1, .4).translate(0, .5, 0).rotateX(.18 + t * 1.05).rotateY(a); spike.push(g); }
  group.add(instances(mergeGeometries(spike), weather(new THREE.MeshStandardMaterial({ color: '#8f9a72', roughness: .9 }), f, { amount: .5 }), scatter(r, 150, 5, 52, .45, 1.5)));
  const twig = canvasTex(256, 256, (g) => { const br = (x, y, a, l, w) => { const X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l; g.strokeStyle = `hsl(${14 + r() * 14} 24% ${34 + r() * 20}%)`; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); if (w > .9) for (let i = 0; i < 3; i++) br(X, Y, a + (r() - .5) * 1.3, l * (.6 + r() * .3), w * .68); }; for (let i = 0; i < 6; i++) br(128, 254, -1.57 + (r() - .5) * 1.7, 58, 4); });
  group.add(instances(cards([0, 1.05, 2.1].map((y) => ({ w: 1.7, h: 1.4, pivot: true, p: new THREE.Vector3(), r: [0, y, 0], n: up }))), leafMat(f, twig), scatter(r, 130, 5, 55, .5, 1.3)));
  rocks(f, tex, r, group, 46, '#c98a5e', 2.8); blades(f, r, group, ['#8a7444', '#d9c283'], 420, .7, 52);
  // mesetas en el horizonte
  const ms = []; for (let i = 0; i < 13; i++) { const a = -2.9 + i * .23 + r() * .1, d = 135 + r() * 40; ms.push({ x: Math.cos(a) * d, y: -4, z: Math.sin(a) * d, s: 12 + r() * 12, h: .9 + r() * .8, ry: r() * 6 }); }
  const mg = new THREE.CylinderGeometry(.78, 1.15, 1.6, 22, 9), p = mg.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + .17 * Math.sin(a * 3 + 1) + .09 * Math.sin(a * 7) + .05 * (Math.floor((p.getY(i) + .8) * 5) % 2); p.setXYZ(i, p.getX(i) * k, p.getY(i) + .8, p.getZ(i) * k); } mg.computeVertexNormals();
  group.add(instances(mg, weather(new THREE.MeshStandardMaterial({ color: '#b9754a', roughness: 1 }), f, { ground: true }), ms, false));
}

function ruins(f, tex, r, group) {
  const bark = weather(new THREE.MeshStandardMaterial({ ...tex.beam, color: '#b5aaa2', roughness: 1 }), f, { amount: .7 }), list = [];
  for (let i = 0; list.length < 60 && i < 3000; i++) { const a = r() * 6.28, d = 32 + r() * 68, x = Math.cos(a) * d * 1.05, z = Math.sin(a) * d; if (clearZone(x, z, 2) || list.some((q) => Math.hypot(q.x - x, q.z - z) < 5)) continue; list.push({ x, z, s: .55 + r() * .6, ry: r() * 6.28, rz: (r() - .5) * .16, sink: .3 }); }
  const parts = [trunkGeo(.62, .12, 13, .9)];
  for (let i = 0; i < 17; i++) { const y = 4 + i * .52, a = i * 2.4, L = (1 - i / 22) * (2 + r() * 2), g = new THREE.CylinderGeometry(.02, .13 * (1 - i / 26), L, 5).translate(0, L / 2, 0).rotateZ(-.75 - r() * .4).rotateY(a).translate(Math.sin(y / 13 * 2.6) * .9, y, 0); parts.push(g); }
  group.add(instances(mergeGeometries(parts.map((g) => g.toNonIndexed())), bark, list));
  // escombros al pie de cada derrumbe
  const st = [], bm = weather(new THREE.MeshStandardMaterial({ ...tex.base, roughness: 1 }), f);
  for (const [cx, cz, w, n, H] of [[-15, 1, 4.6, 260, 1.5], [-15, -4.4, 4.4, 130, 1.1], [-8.6, 4, 4, 170, .9], [-26, 1.6, 5, 200, 1.3], [-4, 1.2, 2, 60, .6], [17.4, 1.6, 3.4, 90, .6], [26.5, 2.8, 3.2, 90, .7]]) for (let i = 0; i < n; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()), x = cx + Math.cos(a) * d * w, z = cz + Math.sin(a) * d * w * .62; if (Math.abs(x) < 2.3 && z > -3) continue;
    st.push({ x, y: Math.max(.02, H * (1 - d * d) * r()), z, s: .22 + r() ** 2 * .62, w: 1 + r() * .35, h: .6 + r() * .5, rx: (r() - .5) * 1.3, ry: r() * 6, rz: (r() - .5) * 1.3, c: .75 + r() * .5 });
  }
  const bg = new THREE.BoxGeometry(1.2, .8, .9, 2, 2, 2), p = bg.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 - .1 * (Math.abs(p.getX(i)) > .5) * (Math.abs(p.getY(i)) > .3) - .06 * vnoise(p.getX(i) * 9 + 4, p.getZ(i) * 9 + p.getY(i) * 5); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } bg.computeVertexNormals();
  group.add(instances(bg, bm, st));
  rocks(f, tex, r, group, 32, '#5d5550', 2.2); blades(f, r, group, ['#2b2421', '#7d6a58'], 220, .7, 46);
}
function smoke(srcs, r) {
  const N = 26, n = srcs.length * N, p = new Float32Array(n * 3), a = new Float32Array(n * 2);
  srcs.forEach((s, j) => { for (let i = 0; i < N; i++) { p.set([s[0], s[1] + .8, s[2]], (j * N + i) * 3); a.set([(i + r() * .5) / N, r()], (j * N + i) * 2); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('a', new THREE.BufferAttribute(a, 2));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: shared.time, clay: shared.clay, night: { value: 0 }, px: { value: 800 } },
    vertexShader: 'attribute vec2 a;varying float l;varying float s;uniform float t,px;void main(){l=fract(a.x+t*.045);s=a.y;vec3 q=position;q.y+=l*17.;q.x+=l*l*9.+sin(l*9.+a.y*20.)*(.2+l*1.3);q.z-=l*l*3.;vec4 m=modelViewMatrix*vec4(q,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(700.,(1.+l*7.)*px/-m.z);}',
    fragmentShader: 'varying float l;varying float s;uniform float clay,night;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}void main(){vec2 p=gl_PointCoord-.5;float k=n(p*5.+s*40.)*.6+n(p*11.+s*70.)*.4;float d=smoothstep(.5,.08,length(p)+k*.22);gl_FragColor=vec4(mix(vec3(.13,.1,.09),vec3(.3,.25,.23),l)*mix(1.,.22,night),d*smoothstep(0.,.08,l)*(1.-l)*.3*(1.-clay));\n#include <colorspace_fragment>\n}' }));
  m.frustumCulled = false; return m;
}

function particles(f, r) {
  const k = { silvanis: [260, .11, '#f2e9b0', .5], borealis: [1700, .13, '#ffffff', .9], solaris: [420, .1, '#f3d7a6', .45], ignis: [420, .085, '#ff8436', .95] }[f.id];
  const p = new Float32Array(k[0] * 3), s = new Float32Array(k[0]); for (let i = 0; i < k[0]; i++) { p.set([(r() - .5) * 90, r() * 30, (r() - .5) * 90], i * 3); s[i] = r(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('a', new THREE.BufferAttribute(s, 1));
  const v = { silvanis: 'q.y+=sin(t*.35+a*40.)*1.4;q.x+=sin(t*.2+a*90.)*2.;q.y=mod(q.y,14.);', borealis: 'q.y=mod(q.y-t*(1.3+a*1.3),30.);q.x+=sin(t*.6+a*50.)*1.1+t*.8;q.x=mod(q.x+45.,90.)-45.;', solaris: 'q.x=mod(q.x+t*(3.+a*4.)+45.,90.)-45.;q.y=mod(q.y,9.)+sin(t+a*30.)*.3;', ignis: 'q.y=mod(q.y+t*(.7+a*1.6),20.);q.x+=sin(t*.8+a*60.)*1.4+q.y*.2;q.z+=cos(t*.7+a*80.);' }[f.id];
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: shared.time, clay: shared.clay, c: { value: C(k[2]) }, night: { value: 0 }, px: { value: 800 } },
    vertexShader: `attribute float a;varying float o;uniform float t,px;void main(){vec3 q=position;${v}vec4 m=modelViewMatrix*vec4(q,1.);o=smoothstep(2.,6.,-m.z);gl_Position=projectionMatrix*m;gl_PointSize=max(1.5,${k[1].toFixed(2)}*(.6+a)*px/-m.z);}`,
    fragmentShader: `varying float o;uniform vec3 c;uniform float night,clay;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(c*mix(1.,${f.id === 'silvanis' || f.ruin ? '1.5' : '.4'},night),smoothstep(.5,.1,d)*o*${k[3].toFixed(2)}*(1.-clay));\n#include <colorspace_fragment>\n}` }));
  m.frustumCulled = false; return m;
}

function fire(pos) {
  const g = new THREE.Group(), [x, y, z, k = 1] = pos; g.position.set(x, y, z);
  const u = { t: shared.time, s: { value: pos[0] }, clay: shared.clay };
  const flame = new THREE.Mesh(new THREE.PlaneGeometry(1.25 * k, 1.9 * k).translate(0, .72 * k, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: u,
    vertexShader: 'varying vec2 u;void main(){u=uv;vec3 r=vec3(viewMatrix[0][0],0.,viewMatrix[2][0]);vec3 w=(modelMatrix*vec4(0.,position.y,0.,1.)).xyz+normalize(r)*position.x;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
    fragmentShader: `varying vec2 u;uniform float t,s,clay;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    void main(){vec2 p=u*2.-1.;float y=u.y;float q=n(vec2(p.x*2.4+s,y*2.6-t*2.6))*.6+n(vec2(p.x*5.,y*5.-t*4.4+s))*.4;p.x+=(q-.5)*y*1.1;float w=mix(.62,.06,pow(y,.75));float f=smoothstep(w,w*.15,abs(p.x))*smoothstep(0.,.13,y)*smoothstep(1.,.35,y+q*.42);
    vec3 c=mix(vec3(1.,.22,.03),vec3(1.,.78,.32),f*f);gl_FragColor=vec4(c*1.7*f,f*(1.-clay));\n#include <colorspace_fragment>\n}` }));
  flame.frustumCulled = false; g.add(flame);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(64, 64, (c) => { const q = c.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,160,60,.55)'); q.addColorStop(1, 'rgba(255,110,20,0)'); c.fillStyle = q; c.fillRect(0, 0, 64, 64); }), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  halo.scale.setScalar(5); halo.position.y = .7; g.add(halo);
  const l = new THREE.PointLight('#ff8b36', 30, 22, 1.7); l.position.set(0, 1.3, .55); g.add(l);
  return { group: g, light: l, halo };
}

export function buildWorld(f, fort, tex, pmrem, seed) {
  const scene = new THREE.Scene(), r = rng(seed), mats = makeMaterials(f, tex);
  const building = new THREE.Group(), casters = [];
  const put = (geo, mat, parent = building) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; parent.add(m); casters.push(m); return m; };
  for (const [slot, g] of Object.entries(fort.geos)) put(g, mats[slot]);
  const leaves = [-1, 1].map((s) => { const p = new THREE.Group(); p.position.set(s * fort.door.x, 0, fort.door.z); for (const [slot, g] of Object.entries(s < 0 ? fort.door.l : fort.door.r)) { const m = put(g, mats[slot], p); m.userData.door = true; } building.add(p); return p; });
  for (const [x, y, z, s] of fort.banners) { const m = put(fort.cloth, mats.cloth); m.position.set(x, y, z); m.scale.setScalar(s); }
  for (const [x, y, z] of fort.flags) put(fort.flag, mats.flag).position.set(x + .06, y, z);
  scene.add(building);

  const env = new THREE.Group(), g = ground(f, tex); env.add(g);
  ({ silvanis: forest, borealis: tundra, solaris: desert, ignis: ruins })[f.id](f, tex, r, env);
  if (f.id === 'silvanis') rocks(f, tex, r, env, 34, '#7d7d70', 1.7);
  scene.add(env);
  const dome = sky(f), parts = particles(f, r); scene.add(dome, parts);
  const fumes = f.ruin ? smoke(fort.fires.slice(1), r) : null; if (fumes) scene.add(fumes);
  scene.fog = new THREE.FogExp2(f.fog[0], f.fog[1]);

  const tmp = new THREE.Scene(); tmp.add(dome); scene.environment = pmrem.fromScene(tmp, .03, 1, 1000).texture; scene.add(dome);
  const hemi = new THREE.HemisphereLight(...f.hemi), sun = new THREE.DirectionalLight(f.sun.color, f.sun.power);
  sun.position.set(...f.sun.dir).normalize().multiplyScalar(70); sun.castShadow = true;
  const sc = sun.shadow.camera; sc.left = -42; sc.right = 42; sc.top = 32; sc.bottom = -30; sc.near = 5; sc.far = 150; sc.updateProjectionMatrix();
  sun.shadow.mapSize.setScalar(innerWidth < 800 ? 2048 : 4096); sun.shadow.bias = -.0004; sun.shadow.normalBias = .05; sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true;
  scene.add(hemi, sun);
  const fires = fort.fires.map((p) => fire(p)); fires.forEach((q) => scene.add(q.group));

  const dayFog = C(f.fog[0]), nightFog = dayFog.clone().multiply(C('#26344f')), daySun = C(f.sun.color), nightSun = C('#9db9ea'), clayFog = C('#cbc7c0');
  if (f.ruin) { leaves[0].rotation.set(-Math.PI / 2 + .07, 0, .5); leaves[0].position.set(-4.6, .28, 6.4); }
  return {
    f, scene, building, env, points: fumes ? [parts, fumes] : [parts], leaves, sun, mats, ground: g,
    update(t, night, clay, door) {
      dome.material.uniforms.night.value = night; parts.material.uniforms.night.value = night; if (fumes) { fumes.material.uniforms.night.value = night; fumes.visible = clay < .5; }
      scene.fog.color.copy(dayFog).lerp(clayFog, clay).lerp(nightFog, night); sun.color.copy(daySun).lerp(white, clay * .8).lerp(nightSun, night);
      sun.intensity = f.sun.power * (1 - night) + .62 * night; hemi.intensity = f.hemi[2] * (1 - night * .82); scene.environmentIntensity = f.env * (1 - night * .86);
      fires.forEach((q, i) => { const k = .82 + .13 * Math.sin(t * 9 + i * 2) + .08 * Math.sin(t * 23 + i); q.light.intensity = k * (26 + night * 150) * (1 - clay); q.halo.material.opacity = (.35 + .5 * night) * k * (1 - clay); });
      if (!f.ruin) leaves[0].rotation.y = door * 1.75;
      leaves[1].rotation.y = -(f.ruin ? .55 + door * 1.2 : door * 1.75);
      const n = clay > .5 ? .0 : 1; for (const m of Object.values(mats)) if (m.normalMap) m.normalScale.setScalar(n * 1.2);
      if (env.visible !== clay < .5) sun.shadow.needsUpdate = true;
      env.visible = clay < .5; parts.visible = clay < .5;
      clayFloor(scene, clay > .5);
    },
  };
}
const white = C('#ffffff'), floorGeo = new THREE.CircleGeometry(140, 64).rotateX(-Math.PI / 2), floorMat = new THREE.MeshStandardMaterial({ color: '#8b8781', roughness: 1 });
function clayFloor(scene, on) {
  let m = scene.userData.floor; if (!m && on) { m = scene.userData.floor = new THREE.Mesh(floorGeo, floorMat); m.receiveShadow = true; scene.add(m); } if (m) m.visible = on;
}
