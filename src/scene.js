import * as THREE from 'three';

// Cada castillo llega ya horneado: una malla con solo lo visible y una tira de texturas.
export const shared = { time: { value: 0 }, clay: { value: 0 } };
const V = (x, y, z) => new THREE.Vector3(x, y, z), rng = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

async function unpack(res) {
  const buf = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new DataView(buf).getUint32(0, true), a = new Uint8Array(buf, 4 + n);
  const m = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), nv = m.v, ni = m.i; let o = 0;
  const words = (size, dims) => { const out = new Int16Array(nv * size); for (let k = 0; k < dims; k++) { let p = 0; for (let i = 0; i < nv; i++) { const z = a[o + i] | (a[o + nv + i] << 8); p += (z >>> 1) ^ -(z & 1); out[i * size + k] = p; p = out[i * size + k]; } o += nv * 2; } return out; };
  const bytes = (size, dims, T) => { const out = new T(nv * size); for (let k = 0; k < dims; k++) { let p = 0; for (let i = 0; i < nv; i++) { p = (p + a[o + i]) & 255; out[i * size + k] = p; } o += nv; } return out; };
  const at = (arr, s, norm) => new THREE.BufferAttribute(arr, s, norm), attr = { position: at(words(4, 3), 4), uv: at(words(2, 2), 2), lay: at(bytes(4, 2, Uint8Array), 4), normal: at(bytes(4, 3, Int8Array), 4, true), color: at(bytes(4, 3, Uint8Array), 4, true) };
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let top = 0; for (let i = 0; i < ni; i++) { const d = a[o + i] | (a[o + ni + i] << 8); idx[i] = top - d; if (!d) top++; }
  const index = new THREE.BufferAttribute(idx, 1), geo = {}; for (const [k, [s, c]] of Object.entries(m.groups)) { const g = new THREE.BufferGeometry(); g.index = index; Object.assign(g.attributes, attr); g.setDrawRange(s, c); g.boundingSphere = new THREE.Sphere(V(0, 0, 0), 1e5); geo[k] = g; }
  return { m, geo };
}

async function layers(res, n) {
  const bmp = await createImageBitmap(await res.blob(), { premultiplyAlpha: 'none' }), c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data, L = c.width, S = L * L * 4;
  for (let k = 0; k < n; k++) { // rellena lo transparente con el color medio: sin halos oscuros en las hojas
    let r = 0, e = 0, b = 0, w = 0; for (let i = k * S; i < (k + 1) * S; i += 16) if (d[i + 3] > 200) { r += d[i]; e += d[i + 1]; b += d[i + 2]; w++; }
    if (w * 16 < S * .99) for (let i = k * S; i < (k + 1) * S; i += 4) if (d[i + 3] < 60) { d[i] = r / w; d[i + 1] = e / w; d[i + 2] = b / w; }
  }
  const t = new THREE.DataArrayTexture(new Uint8Array(d.buffer), L, L, n); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true;
  t.onUpdate = () => { t.image.data = null; }; return t;
}

const NOISE = 'float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}';

function solid(tex, fires, u, cut, ruin) {
  const m = new THREE.MeshLambertMaterial({ side: cut ? THREE.DoubleSide : THREE.FrontSide, shadowSide: cut ? THREE.DoubleSide : THREE.FrontSide }); m.defines = { NF: fires.length };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, { uMap: { value: tex }, uClay: shared.clay, uTime: shared.time });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 lay;attribute vec4 color;varying vec2 vT;flat varying float vL;varying vec3 vC,vP;varying float vK;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvT=vec2(uv.x,-uv.y)/256.;vL=lay.x;vC=color.rgb*color.rgb;vP=(modelMatrix*vec4(position,1.)).xyz;vK=lay.y*(1.-abs(normal.y));');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nprecision mediump sampler2DArray;uniform sampler2DArray uMap;uniform float uClay,uFire,uTime;uniform vec4 uFires[NF];varying vec2 vT;flat varying float vL;varying vec3 vC,vP;varying float vK;')
      .replace('#include <map_fragment>', `vec4 tx=texture(uMap,vec3(vT,vL));${cut ? 'if(tx.a<.4)discard;' : ''}
        diffuseColor.rgb=mix(tx.rgb*vC,vec3(.4,.385,.365),uClay)*mix(1.,mix(.6,1.,smoothstep(-.2,1.8,vP.y)),vK);`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;')
      .replace('#include <emissivemap_fragment>', `for(int i=0;i<NF;i++){float d=max(0.,1.-distance(vP,uFires[i].xyz)/(8.5*uFires[i].w));totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.42,.13)*d*d*uFire;}
        ${cut && ruin ? 'totalEmissiveRadiance+=vec3(1.,.2,.03)*step(.75,tx.r)*step(tx.b,.12)*(.7+.4*sin(uTime*1.7+vP.x+vP.z))*(1.-uClay);' : ''}`);
  };
  m.customProgramCacheKey = () => `${cut}${ruin}${fires.length}`; return m;
}

const cloth = (map, flag) => {
  const m = new THREE.MeshLambertMaterial({ map, alphaTest: .4, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = shared.time; s.uniforms.uClay = shared.clay;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>\nfloat ph=instanceMatrix[3].x*.7+instanceMatrix[3].z;${flag ? 'float w=position.x/4.2;transformed.z+=w*(.5*sin(uTime*4.2-position.x*2.+ph)+.14*sin(uTime*6.7-position.x*3.));transformed.y+=w*(.14*sin(uTime*2.3+ph)-.3*w);' : 'float w=pow(clamp(-position.y/2.9,0.,1.),1.4);transformed.z+=w*(.2+.18*sin(uTime*1.5+ph+position.y*1.3));transformed.x+=w*.07*sin(uTime*1.1+ph);'}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uClay;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(.4,.385,.365),uClay);');
  };
  m.customProgramCacheKey = () => 'c' + flag; return m;
};

function fluidMaterial(f) {
  const kind = { silvanis: 0, solaris: 0, borealis: 1, ignis: 2 }[f.id];
  return new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, uniforms: { t: shared.time, clay: shared.clay, night: { value: 0 } },
    vertexShader: 'attribute vec4 color;varying float D;varying vec3 w;void main(){D=color.r*color.r*1.7-.1;w=position/200.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying float D;varying vec3 w;uniform float t,clay,night;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      float vor(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;for(int x=-1;x<2;x++)for(int y=-1;y<2;y++){vec2 g=vec2(x,y),o=vec2(h(i+g),h(i+g+7.));float d=length(g+o-f);if(d<a){b=a;a=d;}else b=min(b,d);}return b-a;}
      void main(){if(D<-.03)discard;float fall=smoothstep(-.6,-1.6,w.y);vec2 p=mix(w.xz,vec2(w.x*1.6,w.y*.35),fall);vec3 c;float a=1.;
      ${[`vec2 q=p+vec2(0.,fall>.01?t*2.2:-t*.35);float r=n(q*1.6+n(p*2.+t*.3)*1.4);c=mix(vec3(.13,.36,.36),vec3(.04,.19,.24),smoothstep(.1,.9,D));c+=vec3(.5,.6,.55)*smoothstep(.62,.8,r)*.22;c=mix(c,vec3(.82,.9,.88),max(smoothstep(.2,.04,D+(r-.5)*.16)*.75,fall*(.35+.5*smoothstep(.4,.7,n(vec2(w.x*5.,w.y*.7+t*3.4))))));a=mix(.93,.85*smoothstep(-10.,-5.,w.y),fall);c*=mix(1.,.11,night);`,
        `float k=vor(p*.75+n(p)*.5),j=vor(p*2.1+4.);c=mix(vec3(.62,.82,.92),vec3(.32,.58,.74),smoothstep(.1,.9,D)*.8);c+=vec3(.35)*smoothstep(.05,0.,k)+vec3(.12)*smoothstep(.05,0.,j);c=mix(c,vec3(.93,.97,1.),smoothstep(.45,.75,n(p*.7+3.))*.55*(1.-fall));c=mix(c,vec3(.6,.82,.93)+.3*n(vec2(w.x*6.,w.y*.4)),fall);a=mix(1.,smoothstep(-10.,-5.5,w.y-2.*n(vec2(w.x*4.,1.))),fall);c*=mix(1.,.13,night);`,
        `vec2 q=p+vec2(0.,fall>.01?t*.7:-t*.12);float k=vor(q*.8+n(q*1.5)*.6),r=n(q*2.+t*.1);float hot=smoothstep(.28,.02,k)+smoothstep(.25,.0,D)*.5+fall*.5*r;c=mix(vec3(.09,.03,.02),vec3(1.,.27,.03),clamp(hot,0.,1.));c+=vec3(.7,.5,.12)*smoothstep(.8,1.3,hot+r*.4);a=mix(1.,smoothstep(-10.,-6.,w.y),fall);`][kind]}
      c=mix(c,vec3(.45,.44,.42),clay);gl_FragColor=vec4(c,a);\n#include <colorspace_fragment>\n}` });
}

function flames(fires) {
  const q = new THREE.PlaneGeometry(1.6, 2.3).translate(0, .85, 0), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.attributes.position = q.attributes.position; g.attributes.uv = q.attributes.uv; g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(fires.flat()), 4)); g.instanceCount = fires.length;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: shared.time, clay: shared.clay },
    vertexShader: 'attribute vec4 at;varying vec2 u;varying float s;void main(){u=uv;s=at.x;vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),v=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);gl_Position=projectionMatrix*viewMatrix*vec4(at.xyz+(r*position.x+v*position.y)*at.w-cross(v,r)*1.2,1.);}',
    fragmentShader: `varying vec2 u;varying float s;uniform float t,clay;${NOISE}void main(){vec2 p=u*2.-1.;float y=u.y,q=n(vec2(p.x*2.4+s,y*2.6-t*2.6))*.6+n(vec2(p.x*5.,y*5.-t*4.4+s))*.4;p.x+=(q-.5)*y*1.1;float w=mix(.62,.06,pow(y,.75)),f=smoothstep(w,w*.15,abs(p.x))*smoothstep(0.,.13,y)*smoothstep(1.,.35,y+q*.42);gl_FragColor=vec4(mix(vec3(1.,.22,.03),vec3(1.,.78,.32),f*f)*1.7*f,f*(1.-clay));\n#include <colorspace_fragment>\n}` }));
  m.frustumCulled = false; m.renderOrder = 3; return m;
}

function particles(f, r) {
  const k = { silvanis: [40, .16, '#f2e9b0', .5], borealis: [340, .2, '#ffffff', .9], solaris: [60, .13, '#f3d7a6', .45], ignis: [120, .15, '#ff8436', .95] }[f.id];
  const p = new Float32Array(k[0] * 3), s = new Float32Array(k[0]); for (let i = 0; i < k[0]; i++) { p.set([(r() - .5) * 52, r() * 30, (r() - .5) * 52], i * 3); s[i] = r(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('a', new THREE.BufferAttribute(s, 1));
  const v = { silvanis: 'q.y+=sin(t*.35+a*40.)*1.4;q.x+=sin(t*.2+a*90.)*2.;q.y=mod(q.y,14.);', borealis: 'q.y=mod(q.y-t*(1.3+a*1.3),30.);q.x+=sin(t*.6+a*50.)*1.1+t*.8;q.x=mod(q.x+26.,52.)-26.;', solaris: 'q.x=mod(q.x+t*(3.+a*4.)+26.,52.)-26.;q.y=mod(q.y,9.)+sin(t+a*30.)*.3;', ignis: 'q.y=mod(q.y+t*(.7+a*1.6),20.);q.x+=sin(t*.8+a*60.)*1.4+q.y*.2;q.z+=cos(t*.7+a*80.);' }[f.id];
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: shared.time, clay: shared.clay, c: { value: new THREE.Color(k[2]) }, px: { value: 12 } },
    vertexShader: `attribute float a;uniform float t,px;void main(){vec3 q=position;${v}gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);gl_PointSize=max(1.5,${k[1].toFixed(2)}*(.6+a)*px);}`,
    fragmentShader: `uniform vec3 c;uniform float clay;void main(){gl_FragColor=vec4(c,smoothstep(.5,.1,length(gl_PointCoord-.5))*${k[3].toFixed(2)}*(1.-clay));\n#include <colorspace_fragment>\n}` }));
  m.frustumCulled = false; m.renderOrder = 4; return m;
}

function smoke(srcs, r) {
  const N = 11, n = srcs.length * N, p = new Float32Array(n * 3), a = new Float32Array(n * 2);
  srcs.forEach((s, j) => { for (let i = 0; i < N; i++) { p.set([s[0], s[1] + .8, s[2]], (j * N + i) * 3); a.set([(i + r() * .5) / N, r()], (j * N + i) * 2); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('a', new THREE.BufferAttribute(a, 2));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: shared.time, clay: shared.clay, night: { value: 0 }, px: { value: 12 } },
    vertexShader: 'attribute vec2 a;varying float l;uniform float t,px;void main(){l=fract(a.x+t*.045);vec3 q=position;q.y+=l*13.;q.x+=l*l*6.+sin(l*9.+a.y*20.)*(.2+l*1.3);q.z-=l*l*3.;gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);gl_PointSize=min(256.,(1.3+l*5.)*px);}',
    fragmentShader: 'varying float l;uniform float clay,night;void main(){float d=smoothstep(.5,.0,length(gl_PointCoord-.5));gl_FragColor=vec4(mix(vec3(.13,.1,.09),vec3(.3,.25,.23),l)*mix(1.,.22,night),d*smoothstep(0.,.08,l)*(1.-l)*.4*(1.-clay));\n#include <colorspace_fragment>\n}' }));
  m.frustumCulled = false; m.renderOrder = 2; return m;
}

const picture = async (url) => { const t = await new THREE.TextureLoader().loadAsync(url); t.colorSpace = THREE.SRGBColorSpace; return t; };
const get = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); return r; };

export async function loadWorld(f, seed, step = () => {}) {
  const tick = (p) => p.then((v) => (step(), v)), dir = 'castillos/';
  const [{ m, geo }, strip, ban, fla] = await Promise.all([tick(get(`${dir}${f.id}.bin`).then(unpack)), tick(get(`${dir}${f.id}.webp`)), tick(picture(`${dir}${f.id}_banderin.webp`)), tick(picture(`${dir}${f.id}_bandera.webp`))]);
  const tex = await layers(strip, m.layers), scene = new THREE.Scene(), r = rng(seed), fires = m.fires, u = { uFire: { value: 0 }, uFires: { value: fires.map((q) => new THREE.Vector4(q[0], q[1] + .8, q[2], q[3])) } };
  const mats = [solid(tex, fires, u, false, f.ruin), solid(tex, fires, u, true, f.ruin)], unit = new THREE.Group(); unit.scale.setScalar(1 / 200); scene.add(unit);
  const still = (o) => { o.updateMatrix(); o.matrixAutoUpdate = false; return o; }, put = (k, mat, parent) => { const o = new THREE.Mesh(geo[k], mat); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; parent.add(o); return still(o); };
  put('opaque', mats[0], unit); if (m.groups.cut[1]) put('cut', mats[1], unit);
  const leaves = ['doorL', 'doorR'].map((k, i) => { const g = new THREE.Group(); g.position.set((i ? 1 : -1) * m.door[0], 0, m.door[1]); g.scale.setScalar(1 / 200); g.userData.door = put(k, mats[+!!f.ruin], g); scene.add(g); return g; });
  if (f.ruin) { leaves[0].rotation.set(-Math.PI / 2 + .07, 0, .5); leaves[0].position.set(-3.4, .3, 21.5); }
  const dg = geo.doorR, dr = dg.drawRange, at = dg.attributes.position; let dh = 0; for (let i = 0, n = Math.min(dr.count, dg.index.count); i < n; i++) dh = Math.max(dh, at.getY(dg.index.getX(dr.start + i)) / 200); const gate = new THREE.Mesh(new THREE.BoxGeometry(m.door[0] * 2, dh, 1.4), mats[0]); gate.position.set(0, dh / 2, m.door[1]); gate.visible = false; scene.add(gate);
  const many = (g, mat, list) => { const o = new THREE.InstancedMesh(g, mat, list.length), d = new THREE.Object3D(); list.forEach(([x, y, z, s, ry], i) => { d.position.set(x, y, z); d.scale.setScalar(s); d.rotation.y = ry; d.updateMatrix(); o.setMatrixAt(i, d.matrix); }); o.frustumCulled = false; scene.add(still(o)); };
  if (m.banners.length) many(new THREE.PlaneGeometry(2.12, 3.253, 2, 5).translate(0, .367 - 3.253 / 2, 0), cloth(ban, false), m.banners);
  if (m.flags.length) many(new THREE.PlaneGeometry(4.2, 2.4, 7, 1).translate(2.1, 0, 0), cloth(fla, true), m.flags.map((q) => [...q, .5]));
  const liquid = still(new THREE.Mesh(geo.fluid, fluidMaterial(f))); liquid.frustumCulled = false; liquid.renderOrder = 1; unit.add(liquid);
  const parts = particles(f, r), points = [parts]; if (f.ruin) points.push(smoke(fires.slice(1), r)); const fl = flames(fires); scene.add(fl, ...points);
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), q = x.createRadialGradient(32, 30, 3, 32, 32, 46); q.addColorStop(0, f.bg[0]); q.addColorStop(1, f.bg[1]); x.fillStyle = q; x.fillRect(0, 0, 64, 64); scene.background = new THREE.CanvasTexture(c); scene.background.colorSpace = THREE.SRGBColorSpace;
  const hemi = new THREE.HemisphereLight(f.hemi[0], f.hemi[1], 1), sun = new THREE.DirectionalLight(f.sun.color, f.sun.power); sun.position.set(...f.sun.dir).normalize().multiplyScalar(70); sun.castShadow = true;
  const sc = sun.shadow.camera; sc.left = -40; sc.right = 40; sc.top = 38; sc.bottom = -36; sc.near = 5; sc.far = 130; sc.updateProjectionMatrix(); sun.shadow.mapSize.setScalar(2048); sun.shadow.bias = -.0012; sun.shadow.normalBias = .12; sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true; scene.add(hemi, sun);
  const day = new THREE.Color(f.sun.color), moon = new THREE.Color('#9db9ea'), white = new THREE.Color('#ffffff');
  return { f, scene, sun, points, solid: unit.children[0], gate,
    update(t, night, clay, door) {
      liquid.material.uniforms.night.value = night; if (points[1]) points[1].material.uniforms.night.value = night; for (const p of points) p.visible = clay < 1; fl.visible = clay < 1;
      scene.backgroundIntensity = 1 - night * .86; sun.color.copy(day).lerp(white, clay * .8).lerp(moon, night); sun.intensity = f.sun.power * (1 - night) + 1.5 * night; hemi.intensity = f.hemi[2] * (1 - night * .74);
      u.uFire.value = (1.3 + night * 5) * (.86 + .1 * Math.sin(t * 9) + .05 * Math.sin(t * 23)) * (1 - clay);
      if (!f.ruin) leaves[0].rotation.y = door * 1.75; leaves[1].rotation.y = -(f.ruin ? .55 + door * 1.2 : door * 1.75);
    } };
}
