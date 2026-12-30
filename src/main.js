import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { FACTIONS } from './factions.js';
import { loadWorld, shared } from './scene.js';

const $ = (s) => document.querySelector(s), root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches;
const params = new URLSearchParams(location.search);

async function start() {
  const canvas = $('#scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setScissorTest(true);
  const maxDpr = Math.min(devicePixelRatio, touch ? 1.5 : 1.75); let dpr = maxDpr;

  // Cámara isométrica: proyección ortográfica, a 45° y desde arriba.
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 400), AIM = new THREE.Vector3(0, 0, 0), ELEV = 47 * Math.PI / 180;
  const orbit = (az, el = ELEV) => camera.position.setFromSphericalCoords(150, Math.PI / 2 - el, az).add(controls.target);
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(AIM); orbit(Math.PI / 4); controls.enableDamping = true; controls.dampingFactor = .09; controls.rotateSpeed = .55; controls.zoomSpeed = 1.1;
  controls.minZoom = .8; controls.maxZoom = 3.4; controls.minPolarAngle = .5; controls.maxPolarAngle = 1.01; controls.screenSpacePanning = false; controls.zoomToCursor = true;
  controls.addEventListener('change', () => { const t = controls.target, d = t.clone(); t.x = Math.max(-20, Math.min(20, t.x)); t.z = Math.max(-20, Math.min(20, t.z)); t.y = AIM.y; camera.position.add(t.clone().sub(d)); });
  let spin = null; const turn = () => { const az = spin ? spin.to : Math.round((controls.getAzimuthalAngle() - Math.PI / 4) / (Math.PI / 2)) * Math.PI / 2 + Math.PI / 4; spin = { from: controls.getAzimuthalAngle(), to: az + Math.PI / 2, el: Math.PI / 2 - controls.getPolarAngle(), t: 0 }; if (spin.to - spin.from > Math.PI * 1.5) spin.from += Math.PI * 2; };

  // Cada facción se carga por separado: primero la visible, luego el resto en segundo plano.
  const bar = $('#load i'), ALL = FACTIONS.length, worlds = Array(ALL).fill(null), pending = [];
  const build = async (i) => {
    let n = 0; const w = await loadWorld(FACTIONS[i], 101 + i * 37, () => { bar.style.transform = `scaleX(${++n / 4 * .95})`; }).catch((e) => { pending[i] = null; throw e; });
    w.update(0, 0, 0, 0); if (!params.has('still')) await renderer.compileAsync(w.scene, camera);
    return (worlds[i] = w);
  };
  const ensure = (i) => (pending[i] ??= build(i));

  const S = { mode: 0, prev: 0, wipe: 1, dir: 1, night: 0, clay: 0, door: 0, toNight: false, toClay: false, toDoor: false };
  const tabs = [...document.querySelectorAll('[data-f]')]; let want = 0;
  async function select(i, instant) {
    want = i; if (i === S.mode && !instant) return;
    const need = i === ALL ? FACTIONS.map((_, k) => k) : [i];
    if (need.some((k) => !worlds[k])) {
      tabs[i].classList.add('busy');
      try { for (const k of need) await ensure(k); } catch (e) { if (instant) throw e; console.error(e); return; } finally { tabs[i].classList.remove('busy'); }
      if (want !== i) return;
    }
    S.prev = S.mode; S.dir = i > S.mode ? 1 : -1; S.mode = i;
    S.wipe = instant || calm || S.prev === ALL || i === ALL ? 1 : 0;
    tabs.forEach((t) => t.setAttribute('aria-pressed', String(+t.dataset.f === i)));
    const f = FACTIONS[i]; document.body.classList.toggle('all', !f);
    root.style.setProperty('--ui', f ? f.ui : '#e9e2d2');
    if (f) { const n = $('#name'); n.textContent = f.name; $('#biome').textContent = f.biome; n.parentElement.classList.remove('in'); void n.offsetWidth; n.parentElement.classList.add('in'); }
    document.title = f ? `${f.name} · Castillos de facción` : 'Castillos de facción';
    $('#swap').href = 'muralla/index.html#' + (f ? f.id : 'todas');
    history.replaceState(null, '', '#' + (f ? f.id : 'todas')); layout();
  }
  tabs.sort((a, b) => a.dataset.f - b.dataset.f).forEach((t) => t.addEventListener('click', () => select(+t.dataset.f)));
  const flip = (id, key, on, off) => { const b = $(id); const go = () => { S[key] = !S[key]; b.classList.toggle('on', S[key]); b.querySelector('span').textContent = S[key] ? on : off; if (key === 'toNight') document.body.classList.toggle('night', S[key]); }; b.addEventListener('click', go); return go; };
  const door = flip('#door', 'toDoor', 'Cerrar puerta', 'Abrir puerta'), night = flip('#night', 'toNight', 'Ver de día', 'Ver de noche'), clay = flip('#clay', 'toClay', 'Con texturas', 'Sin texturas');
  addEventListener('keydown', (e) => { if (e.ctrlKey || e.metaKey || e.altKey) return; const n = +e.key; if (n >= 1 && n <= ALL + 1) select(n - 1); });

  let W = 1, H = 1, cells = [];
  function layout() {
    W = innerWidth; H = innerHeight; renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
    if (S.mode !== ALL) cells = [[0, 0, W, H]];
    else if (W > H) { const w = Math.floor(W / 2), h = Math.floor(H / 2); cells = [[0, H - h, w, h], [w + 2, H - h, W - w - 2, h], [0, 0, w, H - h - 2], [w + 2, 0, W - w - 2, H - h - 2]]; }
    else { const h = Math.floor(($('#tools').getBoundingClientRect().top - 10) / 4); cells = [0, 1, 2, 3].map((i) => [0, H - (i + 1) * h, W, h - 2]); }
    document.querySelectorAll('#tags b').forEach((b, i) => { const c = cells[i]; if (S.mode === ALL && c) { b.style.left = c[0] + 'px'; b.style.top = H - c[1] - 0 + 'px'; } });
  }
  addEventListener('resize', layout);

  // clic en la puerta (sin arrastrar)
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(); let down = null;
  const hit = (e, quick) => {
    const x = e.clientX, y = H - e.clientY, i = cells.findIndex((c) => x >= c[0] && x <= c[0] + c[2] && y >= c[1] && y <= c[1] + c[3]); if (i < 0) return false;
    const c = cells[i], w = worlds[S.mode === ALL ? i : S.mode]; aim(c[2], c[3]); camera.updateMatrixWorld(); ptr.set((x - c[0]) / c[2] * 2 - 1, (y - c[1]) / c[3] * 2 - 1); ray.setFromCamera(ptr, camera);
    const d = ray.intersectObject(w.gate, false)[0]; if (!d || quick) return !!d;
    const s = ray.intersectObject(w.solid, false)[0]; return !s || s.distance > d.distance - 2;
  };
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; spin = null; });
  $('#turn').addEventListener('click', turn);
  canvas.addEventListener('pointerup', (e) => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6 && hit(e)) door(); down = null; });
  let hov = 0; canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !e.buttons && performance.now() - hov > 90) { hov = performance.now(); canvas.style.cursor = hit(e, true) ? 'pointer' : ''; } });

  function aim(w, h) { // encuadra el terreno completo en cualquier proporción
    const a = w / h, H2 = Math.max(31, (a < 1 ? 31 : 41) / a);
    camera.left = -H2 * a; camera.right = H2 * a; camera.top = H2; camera.bottom = -H2; camera.updateProjectionMatrix(); return H2;
  }
  function draw(w, c, clip) {
    const H2 = aim(c[2], c[3]); renderer.setViewport(...c); renderer.setScissor(...clip);
    renderer.toneMappingExposure = w.f.exposure * (1 + S.night * .25);
    const px = c[3] * dpr / (2 * H2) * camera.zoom; for (const p of w.points) p.material.uniforms.px.value = px;
    renderer.render(w.scene, camera);
  }
  const ease = (x) => x < .5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
  const toward = (v, on, k) => { const t = on ? 1 : 0; return Math.abs(t - v) < k ? t : v + Math.sign(t - v) * k; };
  let last = performance.now(), slow = 0, frames = 0, awake = 0, sig = '';
  const poke = () => { awake = performance.now() + 600; }; for (const e of ['pointerdown', 'pointermove', 'wheel', 'click', 'keydown', 'resize']) addEventListener(e, (q) => { if (e !== 'pointermove' || q.buttons) poke(); }, { passive: true });
  function frame(now) {
    requestAnimationFrame(frame);
    // En reposo basta con 30 imágenes por segundo; al tocar o cambiar algo, todas las que dé la pantalla.
    const busy = now < awake || spin || S.wipe < 1 || S.night !== +S.toNight || S.clay !== +S.toClay || S.door !== +S.toDoor;
    if (!busy && now - last < (calm ? 1e9 : 31)) { const c = S.mode + '|' + W + '|' + H + '|' + worlds.filter(Boolean).length; if (c === sig) return; sig = c; }
    const raw = (now - last) / 1000, dt = Math.min(params.has('still') ? 1 : .05, raw); last = now;
    if (!calm) shared.time.value += dt;
    // baja la resolución si el equipo no llega
    if (raw < .5) { slow += raw; if (++frames === 40) { const ms = slow * 25; if (ms > 40 && dpr > .8 && !params.has('still')) { dpr = Math.max(.8, dpr * .8); layout(); } slow = frames = 0; } }
    const k = calm ? 1 : dt; S.night = toward(S.night, S.toNight, k * .9); S.clay = toward(S.clay, S.toClay, k * 1.8);
    const d0 = S.door; S.door = toward(S.door, S.toDoor, k * .6); S.wipe = Math.min(1, S.wipe + k / 1.15);
    const active = S.mode === ALL ? worlds : S.wipe < 1 ? [worlds[S.prev], worlds[S.mode]] : [worlds[S.mode]];
    if (d0 !== S.door && S.door === +S.toDoor) worlds.forEach((w) => { if (w) w.sun.shadow.needsUpdate = true; });
    shared.clay.value = S.clay;
    active.forEach((w) => w.update(shared.time.value, S.night, S.clay, ease(S.door)));
    if (spin) { spin.t = Math.min(1, spin.t + k / .7); orbit(spin.from + (spin.to - spin.from) * ease(spin.t), spin.el); if (spin.t === 1) spin = null; }
    controls.update(dt);
    if (S.mode === ALL) { renderer.setViewport(0, 0, W, H); renderer.setScissor(0, 0, W, H); renderer.setClearColor('#0d0c0b'); renderer.clear(); cells.forEach((c, i) => worlds[i] && draw(worlds[i], c, c)); }
    else if (S.wipe < 1) {
      const e = ease(S.wipe), x = Math.round(W * (S.dir > 0 ? 1 - e : e)), full = [0, 0, W, H], L = [0, 0, x, H], R = [x, 0, W - x, H];
      if (x > 0) draw(worlds[S.dir > 0 ? S.prev : S.mode], full, L); if (x < W) draw(worlds[S.dir > 0 ? S.mode : S.prev], full, R);
      $('#wipe').style.cssText = `opacity:1;transform:translateX(${x}px)`;
    } else { $('#wipe').style.opacity = 0; draw(worlds[S.mode], cells[0], cells[0]); }
  }
  const h = location.hash.slice(1), i0 = h === 'todas' ? ALL : Math.max(0, FACTIONS.findIndex((f) => f.id === h));
  await select(i0, true); if (params.has('noche')) night(); if (params.has('modelo')) clay(); if (params.has('puerta')) door();
  if (params.has('zoom')) camera.zoom = Math.min(3.4, Math.max(.8, +params.get('zoom') || 1)); if (params.has('giro')) orbit((45 + (+params.get('giro') || 0)) * Math.PI / 180);
  poke(); requestAnimationFrame((t) => { last = t - 40; frame(t); document.body.classList.add('ready'); });
  if (!params.has('still')) for (let i = 0; i < ALL; i++) { await new Promise((r) => setTimeout(r, 700)); await ensure(i).catch(console.error); }
}

start().catch((e) => { console.error(e); document.body.classList.add('failed'); $('#load p').textContent = /webgl/i.test(e.message) ? 'Este navegador no puede mostrar gráficos 3D (WebGL).' : 'No se pudo cargar la escena. Recarga la página.'; });
