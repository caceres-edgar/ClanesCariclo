import * as THREE from 'three';

export const shared = { time: { value: 0 }, clay: { value: 0 } };
const SIZE = { wall: 4, base: 4, block: 2.4, beam: 1.6, plank: 2.7, roof: 3.2, ground: 7 };
const NOISE = `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}`;

// Nieve, musgo o arena depositados según la orientación de cada superficie.
export function weather(mat, f, { ground = false, sway = 0, amount = 1, burn = false, foot = 1 } = {}) {
  const c = f.cover;
  mat.onBeforeCompile = (s) => {
    s.uniforms.uClay = shared.clay; s.uniforms.uTime = shared.time;
    s.uniforms.uCover = { value: new THREE.Color(c.color) };
    s.uniforms.uCov = { value: new THREE.Vector4(c.amount * amount, c.low * amount, c.rough, c.sharp) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vL; uniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vL=position;
        ${sway === 1 ? 'float sw=pow(clamp(-position.y/2.9,0.,1.),1.4);float ph=modelMatrix[3].x*.7;transformed.z+=sw*(.16+.17*sin(uTime*1.5+ph+position.y*1.3)+.07*sin(uTime*2.9+position.x*3.+ph));transformed.x+=sw*.07*sin(uTime*1.1+ph);' : ''}
        ${sway === 2 ? 'float sw=clamp(position.x/2.6,0.,1.);transformed.z+=sw*(.34*sin(uTime*4.2-position.x*3.1)+.1*sin(uTime*6.7-position.x*5.+position.y*2.));transformed.y+=sw*(.1*sin(uTime*2.3)-.22*sw);' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wq=vec4(transformed,1.);
        #ifdef USE_INSTANCING
        wq=instanceMatrix*wq;
        #endif
        vW=(modelMatrix*wq).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; varying vec3 vL; uniform float uTime; uniform float uClay; uniform vec3 uCover; uniform vec4 uCov;${NOISE}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          float big=n3(vW*.35)*.6+n3(vW*1.3)*.4, fine=n3(vW*7.);
          diffuseColor.rgb*=mix(1.,.78+.4*big,1.-uClay);
          ${burn ? `float bn=n3(vL*.75+3.)*.68+n3(vL*3.1)*.32; if(bn<.4) discard;
          totalEmissiveRadiance+=vec3(1.,.17,.02)*smoothstep(.035,0.,bn-.4)*(.8+.5*sin(uTime*1.7+n3(vL*2.)*12.))*(1.-uClay);` : ''}
          ${ground ? '' : `
          vec3 wn=inverseTransformDirection(normal,viewMatrix), wg=inverseTransformDirection(nonPerturbedNormal,viewMatrix);
          float up=wn.y*.55+wg.y*.45+(big-.5)*.5+(fine-.5)*.22;
          float k=smoothstep(${(c.at ?? .62).toFixed(2)}-uCov.w*.5,${(c.at ?? .62).toFixed(2)}+uCov.w*.5,up)*uCov.x;
          float foot=1.-smoothstep(0.,2.4,vW.y+(big-.5)*2.6+(fine-.5)*.8);
          k=max(k,foot*uCov.y*${foot.toFixed(2)})*(1.-uClay);
          diffuseColor.rgb=mix(diffuseColor.rgb,uCover*(.82+.3*fine),k);
          roughnessFactor=mix(roughnessFactor,uCov.z,k); metalnessFactor*=1.-k;
          diffuseColor.rgb*=mix(.62,1.,smoothstep(-.2,1.7,vW.y));`}
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.4,.385,.365),uClay);
          metalnessFactor*=1.-uClay; roughnessFactor=mix(roughnessFactor,.85,uClay);
        }`);
  };
  mat.customProgramCacheKey = () => `w${ground}${sway}${burn}${foot}${c.at}`;
  return mat;
}

export function makeTextures(f, loader, aniso) {
  const get = (kind, map) => {
    const t = loader.load(`../textures/${f.id}_${kind}_${map}.webp`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso;
    t.repeat.setScalar(1 / (kind === 'ground' ? f.ground.size : SIZE[kind]));
    if (map === 'color') t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const tex = {};
  for (const k of new Set([...Object.values(f.slots), 'ground'])) tex[k] = { map: get(k, 'color'), normalMap: get(k, 'normal') };
  for (const k of ['banner', 'flag']) {
    const t = loader.load(`../textures/${f.id}_${k}.webp`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; tex[k] = t;
  }
  return tex;
}

export function makeMaterials(f, tex) {
  const mats = {};
  for (const [slot, kind] of Object.entries(f.slots)) {
    mats[slot] = weather(new THREE.MeshStandardMaterial({ ...tex[kind], roughness: .92, metalness: 0, side: slot === 'roof' || (f.ruin && slot === 'plank') ? THREE.DoubleSide : THREE.FrontSide }), f, { foot: slot === 'plank' ? .25 : 1, burn: !!f.ruin && (slot === 'roof' || slot === 'plank') });
    mats[slot].normalScale.setScalar(slot === 'wall' || slot === 'base' ? 1.25 : 1);
  }
  mats.iron = weather(new THREE.MeshStandardMaterial({ color: '#34373b', roughness: .52, metalness: .7 }), f, { amount: .55 });
  mats.dark = weather(new THREE.MeshStandardMaterial({ color: '#0d0b0a', roughness: 1 }), f, { amount: 0 });
  const cloth = (map, sway) => weather(new THREE.MeshStandardMaterial({ map, roughness: .95, side: THREE.DoubleSide, alphaTest: .5 }), f, { sway, amount: 0 });
  mats.cloth = cloth(tex.banner, 1); mats.flag = cloth(tex.flag, 2);
  return mats;
}
