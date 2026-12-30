import * as THREE from 'three';
// En el horneado un material es solo una ficha: capa de textura, tinte y cuánto se cubre de nieve, musgo o polvo.
export const SIZE = { wall: 5.2, base: 5.2, block: 3, beam: 2, plank: 3.4, roof: 4.6, ground: 7 };
export const shared = {};
export const weather = (m, f, { amount = 1, ground = false } = {}) => { m.userData.cover = ground ? 0 : amount; return m; };
export const makeTextures = (f) => Object.fromEntries(Object.keys(SIZE).map((k) => { const t = new THREE.Texture(); t.name = k; return [k, { map: t }]; }));
export const makeMaterials = (f, tex) => {
  const out = {}; for (const [slot, kind] of Object.entries(f.slots)) { out[slot] = weather(new THREE.MeshStandardMaterial({ ...tex[kind] }), f); out[slot].userData.burn = !!f.ruin && (slot === 'roof' || slot === 'plank'); out[slot].userData.castle = 1; }
  out.iron = weather(new THREE.MeshStandardMaterial({ color: '#3a3e43' }), f, { amount: .4 }); out.dark = weather(new THREE.MeshStandardMaterial({ color: '#15110f' }), f, { amount: 0 });
  return out;
};
