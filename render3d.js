// Visual 3D da Travessia do Ik: modelos do Blender (models/*.glb) mostrados com three.js.
// A lógica continua toda no game.js; a cada quadro ele chama R3D.frame(estado) e usa R3D.project para
// desenhar balões, pontos e estrelinhas por cima (no canvas 2D transparente).
// Mundo: x = coluna (centro da casa em c + 0.5), z = -linha (linha 0 = calçada de baixo), y para cima.
// Dois conjuntos de modelos: arredondados (models/) e low poly (models/low/), trocados por R3D.low; o segundo só é
// baixado quando escolhido. Trocar remonta o mundo inteiro (o grupo `world`), as luzes ficam.
import * as THREE from "./vendor/three.js";

const R3D = (window.R3D = { ready: false, failed: false, mode: "iso", ppu: 40 });
const COLS = 9, ROWS = 13, MID = 6, TOP = 12, BOX_C = 8, X0 = -26, X1 = 35, WX = X1 - X0;
const groundY = (row) => { const r = Math.round(row); return r === 0 || r >= TOP ? 0.08 : r === MID ? 0.06 : 0; };

let renderer, scene, world, cam, sun, W = 1, H = 1;
let tpl = null;                  // conjunto de modelos em uso (ver loadSet)
const sets = {};                 // conjuntos já carregados, por low (true/false)
const camState = { target: new THREE.Vector3(4.5, 0, -6), mode: null, last: 0 };

// ── texturas desenhadas em canvas ──
function canvasTex(w, h, draw, repeatX = 1, repeatY = 1) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 4;
  return t;
}
function rnd(seed) { return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }
function noisy(g, w, h, base, n, a, r) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) { g.fillStyle = r() < 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a * 1.4})`; g.fillRect(r() * w, r() * h, 2, 2); }
}
const asphaltTex = () => canvasTex(64, 320, (g, w, h) => {   // 1 unidade × 5 faixas
  const r = rnd(5);
  noisy(g, w, h, "#4a4e57", 900, 0.05, r);
  g.fillStyle = "rgba(255,255,255,.88)";
  for (let k = 1; k < 5; k++) g.fillRect(0, k * 64 - 2, 30, 4);   // tracejado entre as faixas
  g.fillRect(0, 4, w, 3); g.fillRect(0, h - 7, w, 3);            // linhas da borda
}, WX, 1);
const sidewalkTex = () => canvasTex(256, 128, (g, w, h) => {      // 2 × 1 unidades: calçadão de ondas
  const r = rnd(9);
  noisy(g, w, h, "#e9e2d5", 500, 0.04, r);
  g.strokeStyle = "#b9ad99"; g.lineWidth = 9;
  for (const k of [0, 1]) {
    g.beginPath();
    for (let x = 0; x <= w; x += 4) { const y = h * (0.3 + 0.4 * k) + Math.sin((x / w) * Math.PI * 2 + k * Math.PI) * h * 0.12; if (x) g.lineTo(x, y); else g.moveTo(x, y); }
    g.stroke();
  }
}, WX / 2, 1);
const grassTex = (flowers) => canvasTex(128, 128, (g, w, h) => {
  const r = rnd(flowers ? 3 : 7);
  noisy(g, w, h, flowers ? "#7cc35e" : "#6db352", 700, 0.06, r);
  if (flowers) for (let i = 0; i < 9; i++) {
    g.fillStyle = ["#fff", "#ffd84a", "#ff9ac0"][(r() * 3) | 0];
    g.beginPath(); g.arc(r() * w, r() * h, 3.2, 0, Math.PI * 2); g.fill();
  }
}, WX, 1);
const zebraTex = () => canvasTex(64, 320, (g, w, h) => {
  g.clearRect(0, 0, w, h); g.fillStyle = "#fff";
  for (let k = 0; k < 5; k++) for (let i = 0; i < 3; i++) g.fillRect(0, k * 64 + 6 + i * 19, w, 11);
});

// juntar malhas: poucas chamadas de desenho (importante no celular)
function bare(m) {                       // cópia da geometria já na posição do mundo, só posição/normal(/cor)
  const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
  for (const k of Object.keys(g.attributes)) if (!["position", "normal", "color"].includes(k)) g.deleteAttribute(k);
  if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
  return g;
}
function paintVerts(g, color) {
  const n = g.attributes.position.count, a = new Float32Array(n * 3), c = new THREE.Color(color);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return g;
}
const merge = (list) => (list.length ? THREE.mergeGeometries(list, false) : null);
let statics = [];
function mergeStatics() {                // tudo o que não se mexe vira uma malha por material
  const buckets = new Map();
  for (const o of statics) {
    o.updateMatrixWorld(true);
    o.traverse((m) => { if (m.isMesh) { const b = buckets.get(m.material) || []; b.push(bare(m)); buckets.set(m.material, b); } });
    world.remove(o);
  }
  for (const [mat, list] of buckets) { const g = merge(list); if (g) mesh(g, mat, 0, 0, 0, "rc"); }
  statics = [];
}

const std = (color, rough = 0.85) => new THREE.MeshStandardMaterial({ color, roughness: rough });
function mesh(geo, mat, x, y, z, shadow = "r") {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.receiveShadow = shadow.includes("r"); m.castShadow = shadow.includes("c");
  world.add(m);
  return m;
}
function place(name, x, y, z, ry = 0, s = 1, still = false) {
  const src = tpl.props[name];
  if (!src) return null;
  const o = src.clone(true);
  o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.setScalar(s);
  o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  world.add(o);
  if (still) statics.push(o);
  return o;
}

let zebra = [], dim = [];
function buildStatic() {
  const cx = (X0 + X1) / 2;
  mesh(new THREE.PlaneGeometry(WX, 60).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: grassTex(false), roughness: 1 }), cx, -0.02, -6);
  const asphalt = new THREE.MeshStandardMaterial({ map: asphaltTex(), roughness: 0.95 });
  for (const [a, b] of [[1, 5], [7, 11]]) mesh(new THREE.PlaneGeometry(WX, 5).rotateX(-Math.PI / 2), asphalt, cx, 0, -(a + b) / 2);
  const curb = std("#cfc6b6");
  const walk = new THREE.MeshStandardMaterial({ map: sidewalkTex(), roughness: 0.9 });
  const sw = (z, depth) => mesh(new THREE.BoxGeometry(WX, 0.08, depth), [curb, curb, walk, curb, curb, curb], cx, 0.04, z);
  sw(0, 1); sw(-12.5, 2);
  const med = new THREE.MeshStandardMaterial({ map: grassTex(true), roughness: 1 });
  mesh(new THREE.BoxGeometry(WX, 0.06, 1), [curb, curb, med, curb, curb, curb], cx, 0.03, -MID);
  // faixa de pedestre (aparece no resgate)
  const zm = new THREE.MeshBasicMaterial({ map: zebraTex(), transparent: true, opacity: 0, depthWrite: false });
  zm.map.repeat.set(1, 1);
  for (const [a, b] of [[1, 5], [7, 11]]) zebra.push(mesh(new THREE.PlaneGeometry(1.24, 5).rotateX(-Math.PI / 2), zm, 0, 0.006, -(a + b) / 2));
  // fora do tabuleiro: um pouco mais escuro (o gato não vai lá)
  const dm = new THREE.MeshBasicMaterial({ color: 0x0c0a14, transparent: true, opacity: 0.22, depthWrite: false });
  dim.push(mesh(new THREE.PlaneGeometry(40, 13).rotateX(-Math.PI / 2), dm, -20, 0.095, -6));
  dim.push(mesh(new THREE.PlaneGeometry(40, 13).rotateX(-Math.PI / 2), dm, COLS + 20, 0.095, -6));
  // casas do outro lado da rua
  const widths = { casa1: 2.0, casa2: 1.6, casa3: 2.4, casa4: 1.8, casa5: 2.0, casa6: 2.2 };
  const order = ["casa1", "casa3", "casa2", "casa6", "casa4", "casa5", "casa3", "casa1", "casa2", "casa6", "casa5", "casa4"];
  for (let x = X0, i = 0; x < X1; i++) { const n = order[i % order.length], w = widths[n]; place(n, x + w / 2, 0.08, -13.45, 0, 1, true); x += w + 0.06; }
  // árvores e arbustos embaixo; postes e hidrantes nas calçadas; arbustos no canteiro fora do tabuleiro
  const r = rnd(21);
  for (let x = X0 + 1; x < X1; x += 2.2 + r() * 1.2) place(r() < 0.5 ? "arvore" : "arvore2", x, 0, 1.3 + r() * 0.8, r() * 6, 0.9 + r() * 0.3, true);
  for (let x = X0 + 0.5; x < X1; x += 1.4 + r()) place("arbusto", x, 0, 0.85 + r() * 0.2, r() * 6, 0.8, true);
  for (const x of [-4.5, -0.25, 9.25, 13.5, 18, -9]) { place("poste", x, 0.08, 0.38, Math.PI / 2, 1, true); place("poste", x, 0.08, -12.62, -Math.PI / 2, 1, true); }
  for (const x of [-2.3, 11.3]) place("hidrante", x, 0.08, -0.3, 0, 1, true);
  for (let x = X0 + 1; x < X1; x += 2.5) if (x < -0.8 || x > COLS + 0.8) place("arbusto", x, 0.06, -MID, r() * 6, 0.7, true);
  place("caixa", BOX_C + 0.5, 0.08, 0.02, 0, 1, true);
  mergeStatics();
}

// ── carros ──
function paint(hex) {
  const p = tpl.paints;
  if (!p.has(hex)) { const m = tpl.paint.clone(); m.color.set(hex); p.set(hex, m); }
  return p.get(hex);
}
function compileVehicle(o) {             // pintura + lanternas + resto (cores fixas embutidas nos vértices)
  o.updateMatrixWorld(true);
  const p = [], l = [], r = [];
  o.traverse((m) => {
    if (!m.isMesh) return;
    const n = m.material.name, g = bare(m);
    if (n === "pintura") p.push(g); else if (n === "lanterna") l.push(g); else r.push(paintVerts(g, m.material.color));
  });
  return { paint: merge(p), lamp: merge(l), rest: merge(r) };
}
function makeVehicle(v) {
  const t = tpl.vehicles[v.kind], g = new THREE.Group(), color = v.kind === "taxi" ? "#f6c431" : v.color;
  const add = (geo, mat) => { if (!geo) return null; const m = new THREE.Mesh(geo, mat); m.position.x = -t.cx; m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  add(t.geo.rest, tpl.vehicleMat);
  add(t.geo.paint, paint(color));
  const lamp = add(t.geo.lamp, tpl.lamps.off);
  world.add(g);
  g.userData = { lampMeshes: lamp ? [lamp] : [], braking: false };
  return g;
}

// ── gatos ──
function partsOf(root) {
  const p = {};
  root.traverse((o) => { for (const k of ["corpo", "cabeca", "olhos", "rabo"]) if (o.name.startsWith(k) && !p[k]) p[k] = o; });
  return p;
}
function makeCat(breedId, scale) {
  const src = tpl.cats[breedId] || Object.values(tpl.cats)[0];
  const holder = new THREE.Group(), body = src.clone(true);
  body.position.set(0, 0, 0);
  body.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  holder.add(body); world.add(holder);
  holder.userData = { body, parts: partsOf(body), base: body.scale.x * scale, ph: Math.random() * 6 };
  body.scale.setScalar(holder.userData.base);
  return holder;
}
function poseCat(h, o, T) {
  const u = h.userData, p = u.parts;
  h.visible = o.visible !== false;
  h.position.set(o.x, groundY(o.y) + (o.lift || 0), -o.y);
  h.rotation.set(0, o.face === "up" ? Math.PI : o.face === "side" ? (o.side < 0 ? Math.PI / 2 : -Math.PI / 2) : 0, 0);
  if (o.dizzy) { h.rotation.z = Math.sin(T * 14) * 0.18; h.rotation.y += Math.sin(T * 5) * 0.6; }
  const sq = Math.min(0.2, (o.lift || 0) * 0.5);
  u.body.scale.set(u.base * (1 - sq * 0.4), u.base * (1 + sq), u.base * (1 - sq * 0.4));
  if (p.rabo) p.rabo.rotation.y = Math.sin(T * 3.2 + u.ph) * 0.4;
  if (p.olhos) p.olhos.scale.y = o.blink || o.happy ? 0.12 : 1;
  if (p.cabeca) p.cabeca.rotation.z = o.happy ? Math.sin(T * 6 + u.ph) * 0.12 : 0;
}

// ── estado por fase ──
let built = { level: -1, breed: null }, vehicles = [], kittens3 = [], boxKits = [], fish3 = [], puddles3 = [], player = null;
function clearList(list) { for (const o of list) world.remove(o); list.length = 0; }
function rebuild(S) {
  clearList(vehicles); clearList(kittens3); clearList(boxKits); clearList(fish3); clearList(puddles3);
  for (const l of S.lanes) for (const v of l.vehicles) { const g = makeVehicle(v); g.userData.v = v; g.userData.lane = l; vehicles.push(g); }
  for (const k of S.kittens) {
    const h = makeCat(k.breed.id, 0.66); h.userData.k = k; kittens3.push(h);
    const b = makeCat(k.breed.id, 0.4); b.visible = false; b.userData.k = k; boxKits.push(b);
  }
  for (const f of S.fish) { const o = place("peixe", f.c + 0.5, 0.3, -f.r, 0, 1.3); o.userData.f = f; fish3.push(o); }
  for (const [c, r] of S.puddles) {
    const o = place("poca", c + 0.5, 0.072, -r, Math.random() * 6, 1.15);
    o.traverse((m) => { if (m.isMesh) { m.material = tpl.water; m.castShadow = false; } });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 28).rotateX(-Math.PI / 2), tpl.ripple.clone());
    ring.position.set(c + 0.5, 0.078, -r); world.add(ring);
    puddles3.push(o, ring);
  }
  built.level = S.levelId;
}

// ── câmera ──
const MODES = { iso: { az: -Math.PI / 4, el: Math.atan(1 / Math.SQRT2) }, top: { az: 0, el: (62 * Math.PI) / 180 } };   // iso: câmera do lado esquerdo
function updateCamera(S, dt) {
  const md = MODES[R3D.mode] || MODES.iso;
  const dir = new THREE.Vector3(Math.sin(md.az) * Math.cos(md.el), Math.sin(md.el), Math.cos(md.az) * Math.cos(md.el));
  // tamanho que cabe o tabuleiro inteiro (cantos no chão e a 1 unidade de altura)
  const right = new THREE.Vector3(0, 1, 0).cross(dir).normalize(), up = dir.clone().cross(right).normalize();
  let minR = Infinity, maxR = -Infinity, minU = Infinity, maxU = -Infinity;
  for (const x of [0, COLS]) for (const z of [0.6, -12.6]) for (const y of [0, 1]) {
    const p = new THREE.Vector3(x, y, z), a = p.dot(right), b = p.dot(up);
    minR = Math.min(minR, a); maxR = Math.max(maxR, a); minU = Math.min(minU, b); maxU = Math.max(maxU, b);
  }
  const fit = Math.min(W / (maxR - minR + 0.6), H / (maxU - minU + 0.6));
  // zoom: no celular em pé cabem ~6,5 casas na largura; deitado/Deck ~8,5 na altura. A tela corre seguindo o gato.
  const minPpu = W < H ? W / (R3D.mode === "top" ? 7.2 : 6.5) : H / 8.5;
  const ppu = Math.max(fit, minPpu);
  // em cada direção da tela: se o tabuleiro cabe, centraliza; se não, segue o gato (olhando um pouco à frente)
  const axis = (lo, hi, span, v) => (hi - lo + 0.6 <= span ? (lo + hi) / 2 : Math.min(hi + 0.3 - span / 2, Math.max(lo - 0.3 + span / 2, v)));
  let a = (minR + maxR) / 2, b = (minU + maxU) / 2;
  if (S.cat) {
    const ahead = S.state === "rescue" ? 0 : 2;
    const p = new THREE.Vector3(S.cat.x, 0.3, -S.cat.y - ahead);
    a = axis(minR, maxR, W / ppu, p.dot(right));
    b = axis(minU, maxU, H / ppu, p.dot(up));
  }
  const goal = right.clone().multiplyScalar(a).addScaledVector(up, b);
  const k = camState.mode !== R3D.mode ? 1 : 1 - Math.exp(-dt * 4);
  camState.target.lerp(goal, k); camState.mode = R3D.mode;
  R3D.ppu = ppu;
  cam.left = -W / 2 / ppu; cam.right = W / 2 / ppu; cam.top = H / 2 / ppu; cam.bottom = -H / 2 / ppu;
  cam.position.copy(camState.target).addScaledVector(dir, 60);
  cam.up.set(0, 1, 0);
  cam.lookAt(camState.target);
  cam.updateProjectionMatrix();
}

const tmp = new THREE.Vector3();
R3D.project = (x, row, h = 0) => {
  tmp.set(x, groundY(row) + h, -row).project(cam);
  return [((tmp.x + 1) / 2) * W, ((1 - tmp.y) / 2) * H];
};

R3D.resize = (w, h, dpr) => {
  if (!renderer) return;
  W = w; H = h;
  renderer.setPixelRatio(Math.min(dpr, 2));
  renderer.setSize(w, h, false);
};

R3D.frame = (S) => {
  const now = performance.now(), dt = Math.min(0.1, (now - (camState.last || now)) / 1000);
  camState.last = now;
  if (!!R3D.low !== tpl.low && !R3D.loading && !R3D.setFailed) switchSet(!!R3D.low);
  if (S.levelId !== built.level) rebuild(S);
  if (!player || built.breed !== S.cat.breed) { if (player) world.remove(player); player = makeCat(S.cat.breed, 1.05); built.breed = S.cat.breed; }
  for (const g of vehicles) {
    const { v, lane } = g.userData;
    g.position.set(v.x + v.len / 2, 0, -lane.row);
    g.rotation.y = lane.dir > 0 ? 0 : Math.PI;
    if (g.userData.braking !== v.braking) {
      g.userData.braking = v.braking;
      for (const m of g.userData.lampMeshes) m.material = v.braking ? tpl.lamps.on : tpl.lamps.off;
    }
  }
  poseCat(player, S.cat, S.T);
  for (const h of kittens3) {
    const k = h.userData.k;
    poseCat(h, { x: k.x, y: k.y, lift: k.lift, face: k.face, side: k.side, blink: (S.T + k.ph) % 4 < 0.12, happy: S.state === "rescue" && !k.lift, visible: !k.saved }, S.T);
  }
  const offs = [[-0.2, 0.06], [0.2, 0.06], [0, -0.08], [-0.24, -0.1], [0.24, -0.1], [0, 0.12]];
  let n = 0;
  for (const b of boxKits) {
    const k = b.userData.k;
    b.visible = k.saved && n < offs.length;
    if (!b.visible) continue;
    const pop = Math.min(1, (S.T - k.savedAt) / 0.3), [ox, oz] = offs[n++];
    poseCat(b, { x: BOX_C + 0.5 + ox, y: -oz, lift: -0.02 - 0.12 * (1 - pop), face: "front", blink: (S.T + n) % 3.3 < 0.15 }, S.T + n);
  }
  for (const o of fish3) { const f = o.userData.f; o.visible = !f.got; o.position.y = 0.3 + Math.sin(S.T * 3 + f.c) * 0.05; o.rotation.y = S.T * 1.5 + f.c; }
  for (let i = 1; i < puddles3.length; i += 2) {
    const ring = puddles3[i], k = (S.T * 0.6 + i * 0.3) % 1;
    ring.scale.set(0.08 + k * 0.28, 1, 0.05 + k * 0.18); ring.material.opacity = 0.6 * (1 - k);
  }
  const cw = S.rescue ? S.rescue.cw : 0;
  for (const z of zebra) { z.visible = cw > 0; z.material.opacity = 0.92 * cw; if (S.rescue) z.position.x = S.rescue.xc + 0.5; }
  updateCamera(S, dt);
  renderer.render(scene, cam);
  R3D.calls = renderer.info.render.calls; R3D.tris = renderer.info.render.triangles;
};

R3D.init = async (canvas) => {
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  } catch (e) { R3D.failed = true; return; }
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene = new THREE.Scene();
  scene.background = new THREE.Color("#a9dcf5");
  cam = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 200);
  scene.add(new THREE.HemisphereLight("#e8f4ff", "#7a9a6a", 1.4));
  sun = new THREE.DirectionalLight("#fff4e2", 2.6);
  sun.position.set(4.5 - 14, 22, -6 + 10);
  sun.target.position.set(4.5, 0, -6);
  sun.castShadow = true;
  const sm = Math.min(screen.width, screen.height) < 600 ? 1536 : 2048;
  sun.shadow.mapSize.set(sm, sm);
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 14, bottom: -14, near: 1, far: 70 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  try {
    const low = !!R3D.low;
    sets[low] = await loadSet(low);
    useSet(sets[low]);
    R3D.ready = true;
  } catch (e) {
    console.error("3D indisponível:", e);
    R3D.failed = true;
  }
};

// ── conjuntos de modelos ──
let loader = null;
async function loadSet(low) {
  loader ||= new THREE.GLTFLoader();
  const dir = low ? "models/low/" : "models/";
  const [gc, gv, gp] = await Promise.all(["gatos", "veiculos", "cenario"].map((n) => loader.loadAsync(`${dir}${n}.glb`)));
  const t = { low, cats: {}, vehicles: {}, props: {}, paints: new Map(), lamps: {} };
  for (const o of gc.scene.children) if (o.name.startsWith("gato_")) t.cats[o.name.slice(5)] = o;
  for (const o of gv.scene.children) {
    const box = new THREE.Box3().setFromObject(o);
    t.vehicles[o.name] = { geo: compileVehicle(o), cx: (box.min.x + box.max.x) / 2 };
    o.traverse((m) => {
      if (!m.isMesh) return;
      if (m.material.name === "pintura") t.paint = m.material;
      if (m.material.name === "lanterna" && !t.lamps.off) {
        t.lamps.off = m.material; t.lamps.on = m.material.clone();
        t.lamps.on.emissive.set("#ff2020"); t.lamps.on.emissiveIntensity = 2.2; t.lamps.on.color.set("#ff4040");
      }
    });
  }
  for (const o of gp.scene.children) t.props[o.name] = o;
  t.vehicleMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 });
  t.water = new THREE.MeshStandardMaterial({ color: "#4f9fe0", roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false });
  t.ripple = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.5, depthWrite: false });
  return t;
}
function useSet(t) {                     // monta o mundo de novo com os modelos de t
  if (world) {
    scene.remove(world);
    world.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); for (const mt of [].concat(m.material)) if (mt.map) mt.map.dispose(); } });
  }
  tpl = t;
  world = new THREE.Group();
  scene.add(world);
  zebra = []; dim = []; vehicles = []; kittens3 = []; boxKits = []; fish3 = []; puddles3 = []; player = null;
  built = { level: -1, breed: null };
  buildStatic();
}
function switchSet(low) {                // baixa (se preciso) e troca; enquanto isso o conjunto atual continua na tela
  R3D.loading = true;
  window.dispatchEvent(new Event("r3d-set"));
  (sets[low] ? Promise.resolve(sets[low]) : loadSet(low).then((t) => (sets[low] = t)))
    .then(useSet)
    .catch((e) => { console.error("modelos indisponíveis:", e); R3D.setFailed = true; })
    .finally(() => { R3D.loading = false; window.dispatchEvent(new Event("r3d-set")); });
}

window.dispatchEvent(new Event("r3d-loaded"));
