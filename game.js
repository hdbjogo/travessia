// Travessia do Ik: o gatinho atravessa a rua, acha os filhotes perdidos do outro lado e,
// numa animação, leva todos de volta para a caixa de papelão pela faixa de pedestre (os carros param).
(() => {
  "use strict";
  const { BREEDS, drawCat } = window.Gatos;
  const $ = (id) => document.getElementById(id);

  // ── tabuleiro: 9 colunas × 13 linhas (linha 0 = calçada de baixo) ──
  const COLS = 9, ROWS = 13, MID = 6, TOP = 12, START_C = 4, BOX_C = 8;
  const PAD = 12, LANE_L = COLS + PAD * 2;            // os carros andam numa volta maior que a tela
  const LANE_ROWS = [1, 2, 3, 4, 5, 7, 8, 9, 10, 11];
  const MAX_LIVES = 7;                                 // gato tem 7 vidas
  const KINDS = {
    carro: { len: 1.25, mult: 1 }, taxi: { len: 1.25, mult: 1 }, van: { len: 1.55, mult: 0.95 },
    caminhao: { len: 2.3, mult: 0.85 }, onibus: { len: 2.9, mult: 0.8 }, moto: { len: 0.85, mult: 1.35 },
    bike: { len: 0.75, mult: 0.6 }, sorvete: { len: 0.85, mult: 0.5 },
  };
  const LANE_MIX = {
    1: ["bike", "sorvete", "bike"], 2: ["carro", "taxi", "carro", "van"], 3: ["caminhao", "carro", "carro"],
    4: ["moto", "carro", "moto"], 5: ["carro", "taxi", "van"], 7: ["onibus", "carro", "carro"],
    8: ["carro", "moto", "carro"], 9: ["caminhao", "van", "taxi"], 10: ["moto", "carro", "moto"], 11: ["bike", "sorvete", "carro"],
  };
  const CAR_COLORS = ["#e5484d", "#3e7bfa", "#f5a524", "#2bb673", "#8e4ec6", "#f2f2f2", "#2d3440", "#ff7ab6", "#16a3b8"];
  const BUS_COLORS = ["#2f9e6e", "#e2513a", "#2f6fd1", "#f0a93b"];
  const pick = (a) => a[(Math.random() * a.length) | 0];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ── salvar ──
  const KEY = "travessia.v1";
  let data = {};
  try { data = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { data = {}; }
  data = Object.assign({ breed: "caramelo", sound: true, vibrate: true, arrows: false, view: "iso", low: false, best: 0, bestLevel: 0, saved: 0 }, data);
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch {} };
  const breedOf = (id) => BREEDS.find((b) => b.id === id) || BREEDS[0];

  // ── sons (sintetizados) ──
  const Sfx = (() => {
    let ac = null, master = null;
    const unlock = () => {
      if (!ac) {
        try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
        master = ac.createGain(); master.gain.value = 0.55; master.connect(ac.destination);
      }
      if (ac.state === "suspended") ac.resume();
    };
    const ok = () => ac && data.sound;
    const env = (g, t, a, peak, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + d); };
    function tone(type, f0, f1, dur, vol = 0.15, delay = 0) {
      if (!ok()) return;
      const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      env(g, t, 0.01, vol, dur); o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
    }
    function noise(dur, freq, vol = 0.2, delay = 0) {
      if (!ok()) return;
      const t = ac.currentTime + delay, n = ac.sampleRate * dur, buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = buf; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = 1.2;
      env(g, t, 0.005, vol, dur); s.connect(f).connect(g).connect(master); s.start(t);
    }
    function meow(p = 1, vol = 0.22, delay = 0) {   // miau: dente-de-serra com filtro que "abre e fecha a boca"
      if (!ok()) return;
      const t = ac.currentTime + delay, o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
      const d = 0.42 / Math.sqrt(p);
      o.type = "sawtooth";
      o.frequency.setValueAtTime(430 * p, t); o.frequency.linearRampToValueAtTime(780 * p, t + d * 0.3); o.frequency.linearRampToValueAtTime(520 * p, t + d);
      f.type = "bandpass"; f.Q.value = 3.5;
      f.frequency.setValueAtTime(800 * p, t); f.frequency.linearRampToValueAtTime(2100 * p, t + d * 0.3); f.frequency.linearRampToValueAtTime(1000 * p, t + d);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.05);
      g.gain.setValueAtTime(vol, t + d * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(f).connect(g).connect(master); o.start(t); o.stop(t + d + 0.02);
    }
    return {
      unlock, meow,
      hop: () => tone("sine", 520, 820, 0.08, 0.08),
      bump: () => { noise(0.12, 1400, 0.12); tone("sine", 300, 220, 0.1, 0.06); },
      bonk: () => { tone("triangle", 380, 70, 0.35, 0.25); tone("sine", 900, 300, 0.25, 0.08, 0.05); noise(0.08, 600, 0.2); },
      honk: () => { for (const k of [0, 0.2]) { tone("square", 390, 385, 0.13, 0.05, k); tone("square", 490, 485, 0.13, 0.04, k); } },
      fish: () => [880, 1175, 1568].forEach((f, i) => tone("sine", f, f * 1.01, 0.12, 0.1, i * 0.07)),
      win: () => [523, 659, 784, 1046].forEach((f, i) => tone("triangle", f, f, 0.22, 0.12, i * 0.11)),
      over: () => [392, 330, 262].forEach((f, i) => tone("triangle", f, f * 0.98, 0.3, 0.12, i * 0.2)),
    };
  })();
  const buzz = (ms) => { if (data.vibrate && navigator.vibrate) try { navigator.vibrate(ms); } catch {} };

  // ── tela ──
  const cv = $("game"), cx = cv.getContext("2d");
  let W = 1, H = 1, DPR = 1, cell = 40, ox = 0, oy = 0, bg = null;
  function resize() {
    const r = cv.getBoundingClientRect();
    DPR = Math.min(window.devicePixelRatio || 1, 2.5);
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    cell = Math.max(14, Math.floor(Math.min(W / COLS, H / ROWS)));
    ox = Math.round((W - COLS * cell) / 2); oy = Math.round((H - ROWS * cell) / 2);
    bg = null;
    if (window.R3D && R3D.resize) R3D.resize(W, H, DPR);
  }
  const X = (x) => ox + x * cell;                       // x em casas (0 = borda esquerda do tabuleiro)
  const Y = (r) => oy + (ROWS - r - 0.5) * cell;       // meio da linha r (aceita fração)
  const rowTop = (r) => oy + (ROWS - 1 - r) * cell;

  // ── estado do jogo ──
  let state = "menu";        // menu | play | hit | rescue | done | over
  let paused = false, T = 0;
  let level = 1, score = 0, lives = MAX_LIVES, savedRun = 0;
  let lanes = [], laneAt = {}, puddles = new Set(), fish = [], kittens = [];
  let cat = null, rescue = null, hitT = 0, doneT = 0, levelT = 0, honkCD = 0, fast = false;
  let particles = [], popups = [], banner = null, levelId = 0;
  const cellKey = (c, r) => r * COLS + c;
  const blocked = (c, r) => puddles.has(cellKey(c, r)) || (c === BOX_C && r === 0);

  function makeLanes(lv) {
    const mul = Math.min(1 + 0.09 * (lv - 1), 2.1);
    const gmin = Math.max(1.3, 3.0 - 0.17 * (lv - 1)), gmax = Math.max(gmin + 1.2, 6.5 - 0.35 * (lv - 1));
    let dir = 1;
    lanes = LANE_ROWS.map((row) => {
      if (row === 1 || row === 7) dir = Math.random() < 0.5 ? 1 : -1;
      else dir = -dir;
      const mix = LANE_MIX[row], minMult = Math.min(...mix.map((k) => KINDS[k].mult));
      const speed = (1.15 + Math.random() * 0.7) * minMult * mul;
      const vehicles = [];
      let x = Math.random() * 3;
      for (;;) {
        const kind = pick(mix), len = KINDS[kind].len;
        if (x + len + gmin > LANE_L) break;
        vehicles.push({ x: x - PAD, len, kind, color: kind === "onibus" ? pick(BUS_COLORS) : pick(CAR_COLORS), braking: false });
        x += len + gmin + Math.random() * (gmax - gmin);
      }
      return { row, dir, speed, vehicles };
    });
    laneAt = {};
    for (const l of lanes) laneAt[l.row] = l;
  }

  function startLevel(lv) {
    level = lv; levelId++;
    makeLanes(lv);
    puddles = new Set();
    const nP = lv < 3 ? 1 : 2;                       // poças no canteiro: gato não pisa na água
    while (puddles.size < nP) { const c = (Math.random() * COLS) | 0; if (c !== START_C) puddles.add(cellKey(c, MID)); }
    fish = [];
    for (let k = 0; k < (lv > 2 ? 2 : 1); k++) fish.push({ c: (Math.random() * COLS) | 0, r: pick(LANE_ROWS), got: false });
    const n = Math.min(2 + Math.floor((lv - 1) / 2), 6);
    const cols = [...Array(COLS).keys()].sort(() => Math.random() - 0.5).slice(0, n);
    kittens = cols.map((c) => ({ breed: pick(BREEDS), x: c + 0.5, y: TOP, k: 0, saved: false, savedAt: 0, lift: 0,
                                 face: "front", bubble: 0, nextMeow: 1 + Math.random() * 4, ph: Math.random() * 6 }));
    cat = { col: START_C, row: 0, fc: START_C, fr: 0, p: 1, face: "up", queued: null, maxRow: 0, blinkT: 0, side: 1 };
    rescue = null; levelT = 0; fast = false; particles = []; popups = [];
    hud();
  }

  function newGame() {
    score = 0; lives = MAX_LIVES; savedRun = 0;
    startLevel(1);
    state = "play"; paused = false;
    showBanner(`Fase 1`, "Atravesse e encontre os gatinhos!");
  }

  function showBanner(title, sub = "", time = 1.6) { banner = { title, sub, t: time, max: time }; }
  function popup(x, y, text, color = "#fff") { popups.push({ x, y, text, color, t: 0 }); }
  function burst(x, y, type, n, h = 0.4) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = 0.6 + Math.random() * 1.2;
      particles.push({ x, y, h, vx: Math.cos(a) * v, vy: Math.abs(Math.sin(a)) * v + 0.6, life: 0.9 + Math.random() * 0.5, t: 0, type });
    }
  }

  // ── movimento do gato ──
  function move(dx, dy) {
    if (state !== "play" || paused) return;
    if (cat.p < 1) { cat.queued = [dx, dy]; return; }
    const nc = cat.col + dx, nr = cat.row + dy;
    cat.face = dy > 0 ? "up" : dy < 0 ? "down" : "side";
    if (dx) cat.side = -dx;                              // rabo para trás
    if (nc < 0 || nc >= COLS || nr < 0 || nr > TOP) return;
    if (blocked(nc, nr)) {
      Sfx.bump(); cat.shake = 0.25;
      if (puddles.has(cellKey(nc, nr))) popup(nc + 0.5, nr + 0.3, "Água não!", "#bfe6ff");
      return;
    }
    cat.fc = cat.col; cat.fr = cat.row; cat.col = nc; cat.row = nr; cat.p = 0;
    Sfx.hop();
  }

  function landed() {
    if (cat.row > cat.maxRow) { score += 10 * (cat.row - cat.maxRow); cat.maxRow = cat.row; hud(); }
    for (const f of fish) {
      if (!f.got && f.c === cat.col && f.r === cat.row) {
        f.got = true; score += 50; hud(); Sfx.fish();
        popup(f.c + 0.5, f.r + 0.4, "+50 peixinho!", "#ffe27a"); burst(f.c + 0.5, f.r, "spark", 10, 0.3);
      }
    }
    if (cat.row === TOP) { startRescue(); return; }
    if (cat.queued) { const [dx, dy] = cat.queued; cat.queued = null; move(dx, dy); }
  }

  function catPos() {
    const p = cat.p;
    return { x: cat.fc + (cat.col - cat.fc) * p + 0.5, y: cat.fr + (cat.row - cat.fr) * p, row: p < 0.5 ? cat.fr : cat.row };
  }

  function checkHit() {
    if (cat.blinkT > 0) return;
    const { x, row } = catPos(), lane = laneAt[row];
    if (!lane) return;
    for (const v of lane.vehicles) {
      if (x + 0.26 > v.x + 0.08 && x - 0.26 < v.x + v.len - 0.08) { hit(); return; }
    }
  }

  function hit() {
    const { x, row } = catPos();
    cat.col = Math.round(x - 0.5); cat.row = row; cat.fc = cat.col; cat.fr = row; cat.p = 1; cat.queued = null;
    lives--; state = "hit"; hitT = 1.3;
    Sfx.bonk(); buzz([60, 40, 90]);
    burst(x, row, "star", 8, 0.5);
    popup(x, row + 0.6, pick(["Ai!", "Miau!", "Ui!"]), "#ffd0d0");
    hud();
  }

  function respawn() {
    if (cat.maxRow >= MID) {                       // passou do canteiro: volta para ele
      let c = cat.col;
      for (let k = 1; blocked(c, MID) && k < COLS; k++) {
        if (cat.col - k >= 0 && !blocked(cat.col - k, MID)) c = cat.col - k;
        else if (cat.col + k < COLS && !blocked(cat.col + k, MID)) c = cat.col + k;
      }
      Object.assign(cat, { col: c, row: MID, fc: c, fr: MID });
    } else Object.assign(cat, { col: START_C, row: 0, fc: START_C, fr: 0 });
    Object.assign(cat, { p: 1, face: "up", queued: null, blinkT: 1.2 });
    state = "play";
  }

  // ── resgate: tudo automático ──
  function polyline(pts) {
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    return { pts, cum, len: cum[cum.length - 1] };
  }
  function along(pl, s) {
    s = clamp(s, 0, pl.len);
    let i = 1;
    while (i < pl.pts.length - 1 && pl.cum[i] < s) i++;
    const a = pl.pts[i - 1], b = pl.pts[i], L = pl.cum[i] - pl.cum[i - 1];
    const k = L > 1e-6 ? (s - pl.cum[i - 1]) / L : 1;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, dx: b.x - a.x, dy: b.y - a.y };
  }
  const faceOf = (dx, dy) => (Math.abs(dy) > Math.abs(dx) ? (dy > 0 ? "up" : "front") : "side");

  function startRescue() {
    state = "rescue";
    const cc = cat.col;
    let xc = -1;                                    // coluna da faixa: perto do gato, sem poça e fora da caixa
    for (let k = 0; k < COLS && xc < 0; k++) for (const c of [cc - k, cc + k]) if (c >= 0 && c < BOX_C && !puddles.has(cellKey(c, MID))) { xc = c; break; }
    const side = xc > cc ? -1 : xc < cc ? 1 : (cc < COLS / 2 ? 1 : -1);   // filhotes fazem fila do outro lado
    const n = kittens.length, GAP = 0.7;
    const pts = [];
    for (let k = n; k >= 1; k--) pts.push({ x: cc + 0.5 + side * GAP * k, y: TOP });
    pts.push({ x: cc + 0.5, y: TOP }, { x: xc + 0.5, y: TOP }, { x: xc + 0.5, y: 0 }, { x: BOX_C - 0.5, y: 0 }, { x: BOX_C + 0.5, y: 0 });
    const pl = polyline(pts), S0 = pl.cum[n];
    // o filhote mais perto do gato fica logo atrás dele
    [...kittens].sort((a, b) => Math.abs(a.x - cat.col - 0.5) - Math.abs(b.x - cat.col - 0.5)).forEach((k, i) => (k.k = i));
    const bonus = Math.max(0, Math.round((30 - levelT) * 4));
    score += bonus;
    if (bonus) popup(cc + 0.5, TOP - 0.4, `+${bonus} rapidez`, "#ffe27a");
    rescue = { phase: "gather", t: 0, xc, pl, S0, catS: S0, catEnd: pl.cum[pts.length - 2], lead: 0, cw: 0, GAP, stopping: true, doneAt: 0 };
    cat.face = "front"; cat.happy = true;
    kittens.forEach((k, i) => { Sfx.meow(1.5 + Math.random() * 0.3, 0.12, 0.15 + i * 0.18); k.bubble = 1.2; k.bubbleDelay = 0.15 + i * 0.18; });
    burst(cc + 0.5, TOP, "heart", 6, 0.7);
    hud();
  }

  function zoneOf(xc) { return [xc + 0.5 - 0.8, xc + 0.5 + 0.8]; }
  function zoneClear() {
    const [zl, zr] = zoneOf(rescue.xc);
    return lanes.every((l) => l.vehicles.every((v) => v.x >= zr + 0.05 || v.x + v.len <= zl - 0.05));
  }

  function updateRescue(dt) {
    const R = rescue;
    R.t += dt; R.cw = Math.min(1, R.cw + dt * 1.5);
    const placeKitten = (k, s, dt) => {
      const p = along(R.pl, s), moving = Math.hypot(p.x - k.x, p.y - k.y) > 0.002;
      if (moving) { k.ph += dt * 14; k.face = faceOf(p.dx, p.dy); k.side = p.dx > 0 ? -1 : 1; }
      k.lift = moving ? Math.abs(Math.sin(k.ph)) * 0.12 : 0;
      k.x = p.x; k.y = p.y;
    };
    if (R.phase === "gather") {                    // filhotes correm para a fila atrás do gato
      let all = true;
      for (const k of kittens) {
        const target = along(R.pl, R.S0 - R.GAP * (k.k + 1)), dx = target.x - k.x, dy = target.y - k.y, d = Math.hypot(dx, dy);
        if (d > 0.02) {
          all = false; const st = Math.min(d, 3.2 * dt);
          k.x += (dx / d) * st; k.y += (dy / d) * st; k.ph += dt * 14; k.lift = Math.abs(Math.sin(k.ph)) * 0.14;
          k.face = "side"; k.side = dx > 0 ? -1 : 1;
        } else { k.lift = 0; k.face = "front"; }
      }
      if (all && R.t > 1.3) R.phase = "stop";
    } else if (R.phase === "stop") {               // espera a faixa ficar livre
      if ((zoneClear() && R.t > 1.7) || R.t > 9) { R.phase = "walk"; cat.happy = false; }
    } else if (R.phase === "walk") {
      R.catS = Math.min(R.catEnd, R.catS + 3 * dt);
      kittens.forEach((k) => placeKitten(k, R.catS - R.GAP * (k.k + 1), dt));
      if (R.catS >= R.catEnd) { R.phase = "home"; R.lead = R.catS; cat.happy = true; }
    } else if (R.phase === "home") {               // um por um entram na caixa
      R.lead += 3 * dt;
      for (const k of kittens) {
        if (k.saved) continue;
        const s = Math.min(R.lead - R.GAP * (k.k + 1), R.pl.len);
        placeKitten(k, s, dt);
        if (s >= R.pl.len - 1e-3) {
          k.saved = true; k.savedAt = T; score += 100; savedRun++;
          Sfx.meow(1.6 + Math.random() * 0.3, 0.16);
          burst(BOX_C + 0.5, 0, "heart", 5, 0.6); popup(BOX_C + 0.3, 0.9, "+100", "#ffd6e4");
          hud();
        }
      }
      if (kittens.every((k) => k.saved)) {
        if (!R.doneAt) R.doneAt = R.t;
        else if (R.t - R.doneAt > 0.7) levelDone();
      }
    }
    const p = along(R.pl, R.catS);
    cat.rx = p.x; cat.ry = p.y;
    if (R.phase === "walk") { cat.face = faceOf(p.dx, p.dy); cat.side = p.dx > 0 ? -1 : 1; cat.ph = (cat.ph || 0) + dt * 12; }
    else cat.face = "front";
  }

  function levelDone() {
    state = "done"; doneT = 2.2; fast = false;
    const bonus = 50 * level;
    score += bonus;
    let sub = `${kittens.length} gatinhos em casa · +${bonus}`;
    if (level % 3 === 0 && lives < MAX_LIVES) { lives++; sub += " · +1 vida"; }
    Sfx.win();
    showBanner(`Fase ${level} completa!`, sub, 2.2);
    hud();
  }

  function gameOver() {
    state = "over";
    Sfx.over();
    const rec = score > data.best;
    data.best = Math.max(data.best, score); data.bestLevel = Math.max(data.bestLevel, level); data.saved += savedRun;
    save();
    $("overTitle").textContent = rec ? "Novo recorde!" : "Acabaram as 7 vidas";
    $("overStats").innerHTML = `<b>${score}</b> pontos · fase ${level}<br>${savedRun} gatinho${savedRun === 1 ? "" : "s"} levado${savedRun === 1 ? "" : "s"} para casa`;
    $("overRec").textContent = `Recorde: ${data.best} pontos · fase ${data.bestLevel}`;
    openOverlay("over");
  }

  // ── trânsito ──
  function wrap(v, dir) {
    if (dir > 0 && v.x >= COLS + PAD) v.x -= LANE_L;
    if (dir < 0 && v.x < -PAD) v.x += LANE_L;
  }
  function trafficNormal(l, dt) {
    for (const v of l.vehicles) { v.x += l.dir * l.speed * dt; v.braking = false; wrap(v, l.dir); }
  }
  // na hora do resgate: quem já está na faixa passa; quem vem chegando freia antes dela, em fila
  function trafficStop(l, dt) {
    const d = l.dir, [zl, zr] = zoneOf(rescue.xc);
    const zStart = d > 0 ? zl : -zr;                // eixo "u" cresce no sentido do carro
    const items = l.vehicles.map((v) => ({ v, front: d > 0 ? v.x + v.len : -v.x }));
    // só espera quem ainda não passou do ponto de parada; quem já passou dele segue e sai da faixa
    let limit = zStart - 0.15;
    const waiting = items.filter((o) => o.front <= limit + 1e-6).sort((a, b) => b.front - a.front);
    for (const o of waiting) {
      const room = limit - o.front;
      const sp = l.speed * clamp(room / 1.2, 0, 1);
      o.front += clamp(sp * dt, 0, Math.max(0, room));
      o.v.braking = room < 1.4;
      limit = o.front - o.v.len - 0.3;
    }
    for (const o of items) if (!waiting.includes(o)) { o.front += l.speed * dt; o.v.braking = false; }
    for (const o of items) { o.v.x = d > 0 ? o.front - o.v.len : -o.front; wrap(o.v, d); }
  }

  // ── atualização ──
  function update(dt) {
    T += dt;
    const sdt = fast && (state === "rescue" || state === "done") ? dt * 3 : dt;
    for (const l of lanes) (rescue && rescue.stopping ? trafficStop : trafficNormal)(l, sdt);

    if (state === "play") {
      levelT += dt;
      cat.blinkT = Math.max(0, cat.blinkT - dt);
      if (cat.p < 1) { cat.p = Math.min(1, cat.p + dt / 0.13); if (cat.p >= 1) landed(); }
      if (state === "play") checkHit();
      honkCD -= dt;
      const lane = laneAt[cat.row];
      if (state === "play" && lane && honkCD <= 0) {   // buzina quando um carro chega perto
        const x = cat.col + 0.5;
        for (const v of lane.vehicles) {
          const gap = lane.dir > 0 ? x - (v.x + v.len) : v.x - x;
          if (gap > 0.6 && gap < 1.8) { honkCD = 2.5 + Math.random() * 2; if (Math.random() < 0.6) { Sfx.honk(); popup(v.x + v.len / 2, lane.row + 0.45, "bi-bi!", "#fff3b0"); } break; }
        }
      }
    } else if (state === "hit") {
      hitT -= dt;
      if (hitT <= 0) { if (lives <= 0) gameOver(); else respawn(); }
    } else if (state === "rescue") {
      updateRescue(sdt);
    } else if (state === "done") {
      doneT -= sdt;
      if (doneT <= 0) { startLevel(level + 1); state = "play"; showBanner(`Fase ${level}`, `${kittens.length} gatinhos esperando do outro lado`); }
    }
    if (cat && cat.shake) cat.shake = Math.max(0, cat.shake - dt);

    for (const k of kittens) {                       // miados enquanto esperam
      if (k.bubbleDelay > 0) { k.bubbleDelay -= dt; continue; }
      if (k.bubble > 0) k.bubble -= dt;
      if (state === "play" || state === "menu") {
        k.nextMeow -= dt;
        if (k.nextMeow <= 0) { k.nextMeow = 3 + Math.random() * 5; k.bubble = 1.1; if (state === "play" && Math.random() < 0.35) Sfx.meow(1.7, 0.05); }
      }
    }
    for (const p of particles) { p.t += dt; p.x += p.vx * dt * 0.5; p.h += p.vy * dt; p.vy -= (p.type === "heart" ? 0.2 : 2.2) * dt; }
    particles = particles.filter((p) => p.t < p.life);
    for (const p of popups) p.t += dt;
    popups = popups.filter((p) => p.t < 1.1);
    if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; }
  }

  // ── desenho ──
  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function shade(hex, k) {                          // k > 0 clareia, k < 0 escurece
    const n = parseInt(hex.slice(1), 16), t = k > 0 ? 255 : 0, a = Math.abs(k);
    const f = (v) => Math.round(v + (t - v) * a);
    return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  }
  function seeded(seed) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  function buildBg() {
    const c = document.createElement("canvas");
    c.width = cv.width; c.height = cv.height;
    const g = c.getContext("2d"), rnd = seeded(11);
    g.scale(DPR, DPR);
    // em cima: céu e casinhas
    const top = rowTop(TOP);
    const sky = g.createLinearGradient(0, 0, 0, Math.max(1, top));
    sky.addColorStop(0, "#8fd3f4"); sky.addColorStop(1, "#cdeefc");
    g.fillStyle = sky; g.fillRect(0, 0, W, top);
    if (top > 4) {
      const houses = ["#f4c27a", "#f29e8e", "#9fd3c7", "#c9b6e4", "#f6e2a1", "#a8c8ef", "#f7b6c9"];
      for (let x = -rnd() * cell; x < W;) {
        const w = cell * (1.4 + rnd() * 1.3), h = Math.min(top, cell * (1.5 + rnd() * 1.4)), col = houses[(rnd() * houses.length) | 0];
        g.fillStyle = col; g.fillRect(x, top - h, w, h);
        g.fillStyle = shade(col, -0.25); g.fillRect(x, top - h, w, cell * 0.12);
        g.fillStyle = "rgba(0,0,0,.08)"; g.fillRect(x + w - 2, top - h, 2, h);
        const ww = cell * 0.34;
        for (let wy = top - h + cell * 0.3; wy < top - cell * 0.95; wy += cell * 0.62)
          for (let wx = x + cell * 0.22; wx < x + w - ww - cell * 0.15; wx += cell * 0.58) {
            g.fillStyle = "#fffdf5"; g.fillRect(wx - 2, wy - 2, ww + 4, ww + 4);
            g.fillStyle = "#7fb3d9"; g.fillRect(wx, wy, ww, ww);
          }
        g.fillStyle = shade(col, -0.4); g.fillRect(x + w * 0.5 - cell * 0.2, top - cell * 0.72, cell * 0.4, cell * 0.72);
        x += w;
      }
    }
    // embaixo: grama e arbustos
    const bot = rowTop(0) + cell;
    if (bot < H) {
      g.fillStyle = "#6db352"; g.fillRect(0, bot, W, H - bot);
      for (let i = 0; i < W / cell * 2; i++) {
        g.fillStyle = rnd() < 0.5 ? "#5a9e43" : "#7cc25f";
        g.beginPath(); g.arc(rnd() * W, bot + cell * 0.35 + rnd() * (H - bot), cell * (0.25 + rnd() * 0.3), 0, Math.PI * 2); g.fill();
      }
    }
    for (let r = 0; r < ROWS; r++) {
      const y = rowTop(r);
      if (r === 0 || r === TOP) {                                    // calçadão com ondas
        g.fillStyle = "#e6dfd2"; g.fillRect(0, y, W, cell);
        g.strokeStyle = "#bdb19e"; g.lineWidth = cell * 0.07;
        for (let k = 0; k < 2; k++) {
          g.beginPath();
          for (let x = 0; x <= W + 6; x += 6) {
            const yy = y + cell * (0.32 + 0.38 * k) + Math.sin((x / cell) * 2.4 + k * Math.PI) * cell * 0.1;
            if (x) g.lineTo(x, yy); else g.moveTo(x, yy);
          }
          g.stroke();
        }
        g.fillStyle = "#c4baa8"; g.fillRect(0, r === 0 ? y : y + cell * 0.9, W, cell * 0.1);
      } else if (r === MID) {                                        // canteiro gramado
        g.fillStyle = "#7cc35e"; g.fillRect(0, y, W, cell);
        for (let x = 0; x < W; x += cell * 0.5) { g.fillStyle = "rgba(255,255,255,.06)"; g.fillRect(x, y, cell * 0.25, cell); }
        for (let i = 0; i < (W / cell) * 3; i++) {
          const fx = rnd() * W, fy = y + cell * (0.2 + rnd() * 0.6);
          g.fillStyle = ["#fff", "#ffd84a", "#ff9ac0", "#ffffffcc"][(rnd() * 4) | 0];
          g.beginPath(); g.arc(fx, fy, cell * 0.045, 0, Math.PI * 2); g.fill();
        }
        g.fillStyle = "#d2cbbb"; g.fillRect(0, y, W, cell * 0.08); g.fillRect(0, y + cell * 0.92, W, cell * 0.08);
      } else {                                                       // asfalto
        g.fillStyle = "#454952"; g.fillRect(0, y, W, cell);
        for (let i = 0; i < (W / cell) * 18; i++) {
          g.fillStyle = rnd() < 0.5 ? "rgba(255,255,255,.05)" : "rgba(0,0,0,.08)";
          g.fillRect(rnd() * W, y + rnd() * cell, 2, 2);
        }
      }
    }
    for (const [a, b] of [[1, 5], [7, 11]]) {                        // faixas da rua
      g.fillStyle = "rgba(255,255,255,.85)";
      g.fillRect(0, rowTop(a) + cell * 0.9, W, cell * 0.04);
      g.fillRect(0, rowTop(b) + cell * 0.06, W, cell * 0.04);
      for (let r = a; r < b; r++) {
        const y = rowTop(r);
        for (let x = ox % (cell * 0.9) - cell; x < W; x += cell * 0.9) g.fillRect(x, y - cell * 0.02, cell * 0.45, cell * 0.04);
      }
    }
    return c;
  }

  function drawVehicle(c, v) {
    const L = v.len, k = v.kind;
    const tail = v.braking ? "#ff2a2a" : "#9e2228";
    if (v.braking) { c.fillStyle = "rgba(255,40,40,.28)"; c.beginPath(); c.ellipse(-0.05, 0, 0.12, 0.32, 0, 0, Math.PI * 2); c.fill(); }
    if (k === "carro" || k === "taxi" || k === "van") {
      const w = k === "van" ? 0.66 : 0.6, col = k === "taxi" ? "#f6c431" : v.color;
      c.fillStyle = "rgba(0,0,0,.25)"; rr(c, 0.05, -w / 2 + 0.07, L, w, 0.16); c.fill();
      rr(c, 0, -w / 2, L, w, 0.16); c.fillStyle = col; c.fill(); c.strokeStyle = "rgba(0,0,0,.35)"; c.lineWidth = 0.025; c.stroke();
      c.fillStyle = "#2a3b52";
      rr(c, L - 0.44, -w / 2 + 0.07, 0.17, w - 0.14, 0.05); c.fill();                  // para-brisa
      if (k !== "van") { rr(c, 0.14, -w / 2 + 0.09, 0.13, w - 0.18, 0.05); c.fill(); }
      c.fillStyle = shade(col.startsWith("#") ? col : "#888888", 0.22);
      rr(c, k === "van" ? 0.08 : 0.29, -w / 2 + 0.08, k === "van" ? L - 0.55 : L - 0.75, w - 0.16, 0.07); c.fill();
      if (k === "taxi") { c.fillStyle = "#fff"; rr(c, L / 2 - 0.12, -0.09, 0.2, 0.18, 0.04); c.fill(); c.fillStyle = "#222"; c.fillRect(L / 2 - 0.08, -0.02, 0.12, 0.04); }
      c.fillStyle = "#fff6c4"; c.fillRect(L - 0.06, -w / 2 + 0.06, 0.05, 0.12); c.fillRect(L - 0.06, w / 2 - 0.18, 0.05, 0.12);
      c.fillStyle = tail; c.fillRect(0.01, -w / 2 + 0.06, 0.05, 0.11); c.fillRect(0.01, w / 2 - 0.17, 0.05, 0.11);
      c.fillStyle = col; c.fillRect(L - 0.5, -w / 2 - 0.05, 0.07, 0.06); c.fillRect(L - 0.5, w / 2 - 0.01, 0.07, 0.06);
    } else if (k === "caminhao") {
      const w = 0.7;
      c.fillStyle = "rgba(0,0,0,.25)"; rr(c, 0.05, -w / 2 + 0.07, L, w, 0.08); c.fill();
      rr(c, 0, -w / 2, L - 0.66, w, 0.06); c.fillStyle = "#ecebe6"; c.fill(); c.strokeStyle = "rgba(0,0,0,.3)"; c.lineWidth = 0.025; c.stroke();
      c.fillStyle = v.color; c.fillRect(0.1, -0.06, L - 0.86, 0.12);
      rr(c, L - 0.62, -w / 2 + 0.03, 0.62, w - 0.06, 0.12); c.fillStyle = v.color; c.fill(); c.stroke();
      c.fillStyle = "#2a3b52"; rr(c, L - 0.24, -w / 2 + 0.1, 0.13, w - 0.2, 0.04); c.fill();
      c.fillStyle = "#fff6c4"; c.fillRect(L - 0.05, -w / 2 + 0.07, 0.04, 0.12); c.fillRect(L - 0.05, w / 2 - 0.19, 0.04, 0.12);
      c.fillStyle = tail; c.fillRect(0.01, -w / 2 + 0.05, 0.05, 0.1); c.fillRect(0.01, w / 2 - 0.15, 0.05, 0.1);
    } else if (k === "onibus") {
      const w = 0.74;
      c.fillStyle = "rgba(0,0,0,.25)"; rr(c, 0.05, -w / 2 + 0.07, L, w, 0.12); c.fill();
      rr(c, 0, -w / 2, L, w, 0.12); c.fillStyle = v.color; c.fill(); c.strokeStyle = "rgba(0,0,0,.3)"; c.lineWidth = 0.025; c.stroke();
      c.fillStyle = "#cfe3f2";
      c.fillRect(0.2, -w / 2 + 0.04, L - 0.55, 0.08); c.fillRect(0.2, w / 2 - 0.12, L - 0.55, 0.08);
      c.fillStyle = "#2a3b52"; rr(c, L - 0.2, -w / 2 + 0.07, 0.13, w - 0.14, 0.04); c.fill();
      c.fillStyle = "rgba(255,255,255,.55)"; rr(c, L * 0.3, -0.13, 0.5, 0.26, 0.05); c.fill(); rr(c, L * 0.62, -0.1, 0.32, 0.2, 0.05); c.fill();
      c.fillStyle = "#fff6c4"; c.fillRect(L - 0.05, -w / 2 + 0.06, 0.04, 0.13); c.fillRect(L - 0.05, w / 2 - 0.19, 0.04, 0.13);
      c.fillStyle = tail; c.fillRect(0.01, -w / 2 + 0.06, 0.05, 0.12); c.fillRect(0.01, w / 2 - 0.18, 0.05, 0.12);
    } else if (k === "moto") {
      c.fillStyle = "rgba(0,0,0,.25)"; rr(c, 0.07, -0.09, L - 0.08, 0.22, 0.1); c.fill();
      c.fillStyle = "#26262b"; rr(c, 0.03, -0.1, L - 0.06, 0.2, 0.09); c.fill();
      c.strokeStyle = "#555"; c.lineWidth = 0.04; c.beginPath(); c.moveTo(L * 0.72, -0.19); c.lineTo(L * 0.72, 0.19); c.stroke();
      c.fillStyle = shade(v.color.startsWith("#") ? v.color : "#888888", -0.2); c.beginPath(); c.ellipse(L * 0.42, 0, 0.12, 0.2, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = v.color; c.beginPath(); c.arc(L * 0.5, 0, 0.12, 0, Math.PI * 2); c.fill();
      c.fillStyle = "rgba(20,30,50,.75)"; c.beginPath(); c.arc(L * 0.5 + 0.04, 0, 0.08, -0.9, 0.9); c.fill();
      c.fillStyle = "#fff6c4"; c.fillRect(L - 0.05, -0.04, 0.04, 0.08);
    } else if (k === "bike") {
      c.strokeStyle = "#3a3a40"; c.lineWidth = 0.05; c.beginPath(); c.moveTo(0.04, 0); c.lineTo(L - 0.04, 0); c.stroke();
      c.lineWidth = 0.035; c.beginPath(); c.moveTo(L * 0.72, -0.15); c.lineTo(L * 0.72, 0.15); c.stroke();
      c.fillStyle = v.color; c.beginPath(); c.ellipse(L * 0.42, 0, 0.09, 0.16, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = v.color; c.lineWidth = 0.04; c.beginPath(); c.moveTo(L * 0.45, -0.12); c.lineTo(L * 0.72, -0.14); c.moveTo(L * 0.45, 0.12); c.lineTo(L * 0.72, 0.14); c.stroke();
      c.fillStyle = "#5a3a26"; c.beginPath(); c.arc(L * 0.47, 0, 0.075, 0, Math.PI * 2); c.fill();
    } else if (k === "sorvete") {                                    // carrinho de sorvete com guarda-sol
      c.fillStyle = "#5a3a26"; c.beginPath(); c.arc(0.14, 0, 0.08, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#6fa8dc"; c.beginPath(); c.ellipse(0.12, 0, 0.07, 0.16, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = "rgba(0,0,0,.2)"; rr(c, 0.3, -0.2, 0.5, 0.44, 0.06); c.fill();
      c.fillStyle = "#fbfbfb"; rr(c, 0.27, -0.22, 0.5, 0.44, 0.06); c.fill();
      const cx0 = 0.52, R = 0.3, cols = ["#ff8fb1", "#fff4b8", "#9fe0d0", "#fff"];
      for (let i = 0; i < 8; i++) {
        c.fillStyle = cols[i % cols.length];
        c.beginPath(); c.moveTo(cx0, 0); c.arc(cx0, 0, R, (i / 8) * Math.PI * 2, ((i + 1) / 8) * Math.PI * 2); c.closePath(); c.fill();
      }
      c.strokeStyle = "rgba(0,0,0,.2)"; c.lineWidth = 0.02; c.beginPath(); c.arc(cx0, 0, R, 0, Math.PI * 2); c.stroke();
      c.fillStyle = "#e5484d"; c.beginPath(); c.arc(cx0, 0, 0.04, 0, Math.PI * 2); c.fill();
    }
  }

  function heart(c, x, y, s) {
    c.beginPath(); c.moveTo(x, y + s * 0.35);
    c.bezierCurveTo(x - s * 0.9, y - s * 0.25, x - s * 0.35, y - s * 0.9, x, y - s * 0.35);
    c.bezierCurveTo(x + s * 0.35, y - s * 0.9, x + s * 0.9, y - s * 0.25, x, y + s * 0.35); c.fill();
  }
  function star(c, x, y, r, a) {
    c.beginPath();
    for (let i = 0; i < 10; i++) { const rr2 = i % 2 ? r * 0.45 : r, an = a + (i / 10) * Math.PI * 2; c.lineTo(x + Math.cos(an) * rr2, y + Math.sin(an) * rr2); }
    c.closePath(); c.fill();
  }

  function paintCat(b, x, y, scale, o) {
    cx.save();
    cx.translate(X(x), Y(y));
    cx.scale(cell * scale, cell * scale);
    drawCat(cx, b, o);
    cx.restore();
  }

  function drawBox(savedCount) {
    const c = cx;
    c.save(); c.translate(X(BOX_C + 0.5), Y(0)); c.scale(cell, cell);
    c.fillStyle = "rgba(0,0,0,.2)"; c.beginPath(); c.ellipse(0.02, 0.38, 0.44, 0.08, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#6b4a2b"; c.fillRect(-0.38, -0.06, 0.76, 0.1);
    const spots = [[-0.18, 0], [0.18, 0], [0, -0.02], [-0.3, 0.02], [0.3, 0.02], [-0.08, 0.02]];
    for (let i = 0; i < Math.min(savedCount, spots.length); i++) {
      const [sx, sy] = spots[i], kb = kittens.filter((k) => k.saved)[i];
      if (!kb) continue;
      const pop = clamp((T - kb.savedAt) / 0.3, 0, 1);
      c.save(); c.translate(sx, sy + 0.1 * (1 - pop)); c.scale(0.42, 0.42);
      drawCat(c, kb.breed, { t: T + i, happy: (T * 0.7 + i) % 3 < 1, blink: false });
      c.restore();
    }
    rr(c, -0.4, -0.02, 0.8, 0.42, 0.04); c.fillStyle = "#c98f55"; c.fill(); c.strokeStyle = "#8a5a2e"; c.lineWidth = 0.025; c.stroke();
    c.fillStyle = "#d8a46b";
    c.beginPath(); c.moveTo(-0.4, -0.02); c.lineTo(-0.52, -0.2); c.lineTo(-0.16, -0.16); c.lineTo(-0.04, -0.02); c.closePath(); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(0.4, -0.02); c.lineTo(0.52, -0.2); c.lineTo(0.16, -0.16); c.lineTo(0.04, -0.02); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = "#e5484d"; heart(c, 0, 0.2, 0.13);
    c.restore();
  }

  function drawWorld(look) {
    const c = cx;
    if (!bg) bg = buildBg();
    c.drawImage(bg, 0, 0, W, H);

    if (rescue && rescue.cw > 0) {                                    // faixa de pedestre aparecendo
      c.fillStyle = `rgba(255,255,255,${0.92 * rescue.cw})`;
      const x0 = X(rescue.xc + 0.5 - 0.62);
      for (const r of LANE_ROWS) for (let i = 0; i < 3; i++) c.fillRect(x0, rowTop(r) + cell * (0.1 + i * 0.3), cell * 1.24, cell * 0.17);
    }
    for (const key of puddles) {                                     // poças
      const pc = key % COLS, pr = (key / COLS) | 0, x = X(pc + 0.5), y = Y(pr);
      c.fillStyle = "#6fa9d2"; c.beginPath(); c.ellipse(x, y + cell * 0.05, cell * 0.4, cell * 0.24, 0.1, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#9ccbea"; c.beginPath(); c.ellipse(x - cell * 0.06, y, cell * 0.3, cell * 0.16, 0.1, 0, Math.PI * 2); c.fill();
      const rp = (T * 0.6 + pc) % 1;
      c.strokeStyle = `rgba(255,255,255,${0.6 * (1 - rp)})`; c.lineWidth = 1.5;
      c.beginPath(); c.ellipse(x, y + cell * 0.03, cell * 0.08 + rp * cell * 0.22, cell * 0.04 + rp * cell * 0.12, 0, 0, Math.PI * 2); c.stroke();
    }
    for (const f of fish) {                                          // peixinhos para pegar
      if (f.got) continue;
      const x = X(f.c + 0.5), y = Y(f.r) + Math.sin(T * 3 + f.c) * cell * 0.05;
      c.save(); c.translate(x, y); c.scale(cell, cell);
      c.fillStyle = "rgba(255,240,150,.25)"; c.beginPath(); c.arc(0, 0, 0.3, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#ff9b3d"; c.beginPath(); c.ellipse(-0.03, 0, 0.17, 0.1, 0, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.moveTo(0.11, 0); c.lineTo(0.24, -0.1); c.lineTo(0.24, 0.1); c.closePath(); c.fill();
      c.fillStyle = "#fff"; c.beginPath(); c.arc(-0.11, -0.02, 0.03, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#222"; c.beginPath(); c.arc(-0.11, -0.02, 0.015, 0, Math.PI * 2); c.fill();
      c.restore();
    }
    drawBox(kittens.filter((k) => k.saved).length);

    for (const l of lanes) {
      const y = Y(l.row);
      for (const v of l.vehicles) {
        const x = X(v.x);
        if (x > W + cell * 3 || x + v.len * cell < -cell * 3) continue;
        c.save(); c.translate(x, y); c.scale(cell, cell);
        if (l.dir < 0) { c.translate(v.len, 0); c.scale(-1, 1); }
        drawVehicle(c, v);
        c.restore();
      }
    }

    if (ox > 2) {                                                      // fora do tabuleiro: mais escuro (o gato não vai lá)
      c.fillStyle = "rgba(12, 10, 20, .3)";
      c.fillRect(0, rowTop(TOP), ox, ROWS * cell); c.fillRect(ox + COLS * cell, rowTop(TOP), W - ox - COLS * cell, ROWS * cell);
    }

    // filhotes (os que ainda não entraram na caixa), do fundo para a frente
    const live = kittens.filter((k) => !k.saved).sort((a, b) => b.y - a.y);
    for (const k of live) {
      paintCat(k.breed, k.x, k.y, 0.72, { t: T + k.ph, lift: k.lift || 0, view: k.face === "up" ? "back" : "front", side: k.side || 1,
        blink: (T + k.ph) % 4 < 0.12, meow: k.bubble > 0.6 && k.bubbleDelay <= 0, happy: state === "rescue" && k.face === "front" && !k.lift });
    }
    if (look && look.visible) {
      paintCat(breedOf(look.breed), look.x, look.y, 1.1, { t: T, lift: look.lift, view: look.face === "up" ? "back" : "front", side: look.side,
        dizzy: look.dizzy, happy: look.happy, blink: look.blink });
    }
  }

  // como o gato aparece agora (o mesmo para o 2D e o 3D)
  function catLook() {
    if (state === "menu") return { x: START_C + 0.5, y: 0, lift: 0, face: "up", side: 1, visible: true, breed: data.breed };
    let x, y, lift = 0;
    if (state === "rescue" || state === "done") {
      x = cat.rx ?? cat.col + 0.5; y = cat.ry ?? cat.row;
      lift = state === "rescue" && rescue.phase === "walk" ? Math.abs(Math.sin(cat.ph || 0)) * 0.14 : 0;
    } else { const p = catPos(); x = p.x; y = p.y; lift = Math.sin(Math.PI * cat.p) * 0.3; }
    if (state === "hit") lift = Math.abs(Math.sin((1.3 - hitT) * 7)) * 0.35 * (hitT / 1.3);
    if (cat.shake) x += Math.sin(cat.shake * 60) * 0.05;
    return { x, y, lift, face: cat.face, side: cat.side, dizzy: state === "hit", happy: !!cat.happy && state !== "hit",
             blink: T % 3.7 < 0.12, visible: !(cat.blinkT > 0 && Math.floor(cat.blinkT * 10) % 2 === 0), breed: data.breed };
  }

  let was3d = null;
  const use3d = () => data.view !== "2d" && window.R3D && R3D.ready;
  function draw() {
    const c = cx, three = use3d();
    if (three !== was3d) { was3d = three; $("gl").style.visibility = three ? "visible" : "hidden"; }
    c.setTransform(DPR, 0, 0, DPR, 0, 0);
    const look = cat ? catLook() : null;
    let P, U;
    if (three) {
      R3D.mode = data.view; R3D.low = data.low;
      R3D.frame({ T, state, levelId, lanes, kittens, fish, cat: look, rescue: rescue && { xc: rescue.xc, cw: rescue.cw },
                  puddles: [...puddles].map((k) => [k % COLS, (k / COLS) | 0]) });
      c.clearRect(0, 0, W, H);
      P = R3D.project; U = R3D.ppu;
    } else {
      drawWorld(look);
      P = (x, y, h = 0) => [X(x), Y(y) - h * cell]; U = cell;
    }
    drawOverlay(c, P, U, look, three);
    layoutPad();
  }

  // por cima de tudo: balões de miau, estrelinhas de tontura, partículas, pontos e avisos
  function drawOverlay(c, P, U, look, three) {
    const F = Math.min(U, 64, W / 8);
    c.textAlign = "center"; c.textBaseline = "middle";
    for (const k of kittens) {
      if (k.saved || !(k.bubble > 0) || k.bubbleDelay > 0 || (state === "rescue" && rescue.phase !== "gather")) continue;
      const [bx, by] = P(k.x, k.y, (three ? 0.78 : 0.62) + (k.lift || 0));
      c.font = `700 ${Math.round(F * 0.24)}px system-ui, sans-serif`;
      const tw = c.measureText("miau!").width + F * 0.2;
      c.fillStyle = "rgba(255,255,255,.92)"; rr(c, bx - tw / 2, by - F * 0.17, tw, F * 0.34, F * 0.12); c.fill();
      c.fillStyle = "#6a4b3b"; c.fillText("miau!", bx, by + 1);
    }
    if (look && look.dizzy) {
      c.fillStyle = "#ffe066";
      const [hx, hy] = P(look.x, look.y, (three ? 0.95 : 0.5) + look.lift);
      for (let i = 0; i < 3; i++) { const a = T * 5 + (i * Math.PI * 2) / 3; star(c, hx + Math.cos(a) * F * 0.32, hy + Math.sin(a) * F * 0.1, F * 0.09, a); }
    }
    for (const p of particles) {
      const a = 1 - p.t / p.life, [x, y] = P(p.x, p.y, p.h);
      c.globalAlpha = Math.max(0, a);
      if (p.type === "heart") { c.fillStyle = "#ff5d8f"; heart(c, x, y, F * 0.18); }
      else if (p.type === "star") { c.fillStyle = "#ffe066"; star(c, x, y, F * 0.1, p.t * 6); }
      else { c.fillStyle = "#fff3a6"; star(c, x, y, F * 0.07, p.t * 8); }
      c.globalAlpha = 1;
    }
    for (const p of popups) {
      const a = 1 - p.t / 1.1, [x, y] = P(p.x, p.y, 0.35 + p.t * 0.7);
      c.globalAlpha = Math.max(0, a);
      c.font = `800 ${Math.round(F * 0.3)}px system-ui, sans-serif`;
      c.lineWidth = Math.max(2, F * 0.07); c.strokeStyle = "rgba(30,20,20,.75)";
      c.strokeText(p.text, x, y); c.fillStyle = p.color; c.fillText(p.text, x, y);
      c.globalAlpha = 1;
    }
    if (banner) {
      const k = banner.t / banner.max, a = Math.min(1, (1 - k) * 6, k * 5);
      c.globalAlpha = clamp(a, 0, 1);
      const bw = Math.min(W - 24, F * 8), bh = F * (banner.sub ? 1.55 : 1.05), bx = (W - bw) / 2, by = H / 2 - bh / 2;
      c.fillStyle = "rgba(255,248,236,.95)"; rr(c, bx, by, bw, bh, F * 0.3); c.fill();
      c.fillStyle = "#3a2a20"; c.font = `800 ${Math.round(F * 0.48)}px system-ui, sans-serif`;
      c.fillText(banner.title, W / 2, by + F * 0.5);
      if (banner.sub) { c.fillStyle = "#8b6a55"; c.font = `600 ${Math.round(F * 0.27)}px system-ui, sans-serif`; c.fillText(banner.sub, W / 2, by + F * 1.1); }
      c.globalAlpha = 1;
    }
  }

  // ── HUD ──
  const PAW = '<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="15.6" rx="5.2" ry="4.4"/><circle cx="5.9" cy="10" r="2.3"/><circle cx="9.5" cy="6.2" r="2.3"/><circle cx="14.5" cy="6.2" r="2.3"/><circle cx="18.1" cy="10" r="2.3"/></svg>';
  function hud() {
    $("lvl").textContent = level;
    $("score").textContent = score;
    $("kits").textContent = savedRun;
    let h = "";
    for (let i = 0; i < MAX_LIVES; i++) h += `<span class="paw${i < lives ? "" : " lost"}">${PAW}</span>`;
    $("lives").innerHTML = h;
    $("lives").setAttribute("aria-label", `${lives} vidas`);
  }

  // ── janelas (menu, raças, opções, pausa, fim) ──
  let current = null, navInput = false;   // navInput: última ação foi teclado/controle (aí mostra o foco)
  addEventListener("pointerdown", () => (navInput = false), true);
  function openOverlay(id) {
    document.querySelectorAll(".overlay").forEach((o) => o.classList.toggle("on", o.id === id));
    current = id;
    if (id === "menu") refreshMenu();
    if (id === "breeds") buildBreeds();
    if (id === "opts") refreshOpts();
    const first = id === "breeds" ? document.querySelector(`#breeds [data-breed="${data.breed}"]`) : $(id).querySelector("button");
    if (first && navInput) setTimeout(() => first.focus({ preventScroll: false }), 0);
  }
  function closeOverlays() { document.querySelectorAll(".overlay").forEach((o) => o.classList.remove("on")); current = null; }

  function refreshMenu() {
    const b = breedOf(data.breed);
    $("breedName").textContent = b.name;
    $("rec").textContent = data.best ? `Recorde: ${data.best} pontos · fase ${data.bestLevel} · ${data.saved} gatinhos salvos no total` : "";
  }
  function stepBreed(d) {
    const i = BREEDS.findIndex((b) => b.id === data.breed);
    data.breed = BREEDS[(i + d + BREEDS.length) % BREEDS.length].id; save(); refreshMenu();
  }
  // miniaturas renderizadas no Blender (models/racas/<id>.png), usadas nos visuais 3D
  const thumbs = {};
  for (const b of BREEDS) { const im = new Image(); im.src = `models/racas/${b.id}.png`; im.onload = () => { if (current === "breeds") buildBreeds(); }; thumbs[b.id] = im; }
  const art3d = () => data.view !== "2d" && !(window.R3D && R3D.failed);
  function drawPreview(canvas, b, t, o = {}) {
    const c = canvas.getContext("2d"), r = window.devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * r)) { canvas.width = Math.round(w * r); canvas.height = Math.round(h * r); }
    c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, w, h);
    const im = thumbs[b.id];
    if (art3d() && im && im.complete && im.naturalWidth) {
      const k = 1 + (o.meow ? 0.06 : 0), bob = Math.abs(Math.sin(t * 2.2)) * h * 0.02;
      c.drawImage(im, (w - w * k) / 2, (h - h * k) / 2 - bob, w * k, h * k);
      return;
    }
    c.translate(w / 2, h * 0.56); c.scale(h * 0.95, h * 0.95);
    drawCat(c, b, Object.assign({ t, blink: t % 3.4 < 0.12 }, o));
  }
  function buildBreeds() {
    const grid = $("breedGrid");
    if (!grid.children.length) {
      for (const b of BREEDS) {
        const btn = document.createElement("button");
        btn.className = "breed"; btn.dataset.breed = b.id;
        btn.innerHTML = `<canvas></canvas><span>${b.name}</span>`;
        btn.addEventListener("click", () => { data.breed = b.id; save(); openOverlay("menu"); });
        grid.appendChild(btn);
      }
    }
    for (const btn of grid.children) {
      btn.classList.toggle("sel", btn.dataset.breed === data.breed);
      drawPreview(btn.querySelector("canvas"), breedOf(btn.dataset.breed), 0.5);
    }
  }
  function refreshOpts() {
    const failed = window.R3D && R3D.failed;
    if (failed && data.view !== "2d") data.view = "2d";
    for (const btn of document.querySelectorAll("#viewSeg button")) {
      btn.setAttribute("aria-pressed", btn.dataset.view === data.view);
      btn.disabled = failed && btn.dataset.view !== "2d";
    }
    $("viewNote").textContent = failed ? "Este aparelho não conseguiu abrir o 3D; usando o desenho 2D." :
      data.view !== "2d" && !(window.R3D && R3D.ready) ? "Carregando os modelos 3D…" : "";
    for (const btn of document.querySelectorAll("#lowSeg button")) {
      btn.setAttribute("aria-pressed", (btn.dataset.low === "1") === data.low);
      btn.disabled = failed;
    }
    const r3 = window.R3D || {};
    $("lowNote").textContent = failed ? "" : data.view === "2d" ? "Vale para os visuais 3D (Isométrico e Por cima)." :
      r3.setFailed ? "Não deu para baixar esses modelos agora; tente de novo com internet." :
      r3.loading ? "Carregando os modelos…" : "";
    $("optSound").setAttribute("aria-checked", data.sound); $("optVib").setAttribute("aria-checked", data.vibrate);
    $("optArrows").setAttribute("aria-checked", data.arrows);
    $("pad").hidden = !data.arrows;
  }

  function startGame() { Sfx.unlock(); closeOverlays(); newGame(); }
  function pause() { if (state === "menu" || state === "over" || current) return; paused = true; openOverlay("pause"); }
  function resume() { paused = false; closeOverlays(); last = performance.now(); }
  function toMenu() { paused = false; state = "menu"; startLevel(1); openOverlay("menu"); }

  $("play").addEventListener("click", startGame);
  $("prevBreed").addEventListener("click", () => stepBreed(-1));
  $("nextBreed").addEventListener("click", () => stepBreed(1));
  $("preview").addEventListener("click", () => { Sfx.unlock(); Sfx.meow(1); previewMeow = 0.5; });
  $("openBreeds").addEventListener("click", () => openOverlay("breeds"));
  $("openOpts").addEventListener("click", () => openOverlay("opts"));
  $("breedsBack").addEventListener("click", () => openOverlay("menu"));
  $("optsBack").addEventListener("click", () => openOverlay(state === "menu" ? "menu" : "pause"));
  $("optSound").addEventListener("click", () => { data.sound = !data.sound; save(); refreshOpts(); Sfx.unlock(); if (data.sound) Sfx.meow(1.2, 0.15); });
  $("optVib").addEventListener("click", () => { data.vibrate = !data.vibrate; save(); refreshOpts(); buzz(60); });
  $("optArrows").addEventListener("click", () => { data.arrows = !data.arrows; save(); refreshOpts(); });
  for (const btn of document.querySelectorAll("#viewSeg button")) {
    btn.addEventListener("click", () => { data.view = btn.dataset.view; save(); refreshOpts(); });
  }
  for (const btn of document.querySelectorAll("#lowSeg button")) {
    btn.addEventListener("click", () => {
      data.low = btn.dataset.low === "1"; save();
      if (window.R3D) { R3D.low = data.low; R3D.setFailed = false; }   // a troca acontece no próximo quadro 3D
      refreshOpts();
    });
  }
  addEventListener("r3d-set", refreshOpts);
  $("pauseBtn").addEventListener("click", () => (current === "pause" ? resume() : pause()));
  $("resume").addEventListener("click", resume);
  $("restart").addEventListener("click", startGame);
  $("pauseOpts").addEventListener("click", () => openOverlay("opts"));
  $("toMenu").addEventListener("click", toMenu);
  $("again").addEventListener("click", startGame);
  $("overMenu").addEventListener("click", toMenu);
  document.addEventListener("visibilitychange", () => { if (document.hidden && (state === "play" || state === "hit" || state === "rescue")) pause(); });

  // ── controles: toque/deslize, teclado, setas na tela, controle de videogame ──
  function act() {                         // toque / A / espaço: pula para frente; no resgate, acelera
    if (state === "play") move(0, 1);
    else if (state === "rescue" || state === "done") fast = true;
  }
  // direções na tela (frente e direita do gato): no isométrico são diagonais
  function screenDirs() {
    if (!use3d()) return { f: [0, -1], r: [1, 0] };
    const [x0, y0] = R3D.project(4.5, 3), [fx, fy] = R3D.project(4.5, 4), [rx, ry] = R3D.project(5.5, 3);
    const n = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
    return { f: n(fx - x0, fy - y0), r: n(rx - x0, ry - y0) };
  }
  function swipeMove(dx, dy) {           // o movimento cuja direção na tela é a mais parecida com o deslize
    const { f, r } = screenDirs();
    const opts = [[[0, 1], f], [[0, -1], [-f[0], -f[1]]], [[1, 0], r], [[-1, 0], [-r[0], -r[1]]]];
    let best = opts[0], bs = -Infinity;
    for (const o of opts) { const d = dx * o[1][0] + dy * o[1][1]; if (d > bs) { bs = d; best = o; } }
    return best[0];
  }
  let padKey = "";
  function layoutPad() {                 // cada seta fica (e aponta) para onde o gato vai na tela
    if ($("pad").hidden) return;
    const { f, r } = screenDirs(), key = [...f, ...r].map((v) => v.toFixed(2)).join();
    if (key === padKey) return;
    padKey = key;
    for (const btn of document.querySelectorAll("#pad button")) {
      const [mx, my] = btn.dataset.d.split(",").map(Number);
      const vx = f[0] * my + r[0] * mx, vy = f[1] * my + r[1] * mx, l = Math.hypot(vx, vy) || 1;
      btn.style.transform = `translate(${(vx / l) * 64}px, ${(vy / l) * 64}px)`;
      btn.querySelector("svg").style.transform = `rotate(${(Math.atan2(vx, -vy) * 180) / Math.PI}deg)`;
    }
  }
  let touch = null;
  cv.addEventListener("pointerdown", (e) => { Sfx.unlock(); touch = { x: e.clientX, y: e.clientY, fired: false }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener("pointermove", (e) => {
    if (!touch || touch.fired) return;
    const dx = e.clientX - touch.x, dy = e.clientY - touch.y;
    if (Math.hypot(dx, dy) < 22) return;
    touch.fired = true;
    const [mx, my] = swipeMove(dx, dy);
    move(mx, my);
  });
  cv.addEventListener("pointerup", () => { if (touch && !touch.fired) act(); touch = null; });
  cv.addEventListener("pointercancel", () => (touch = null));
  for (const btn of document.querySelectorAll("#pad button")) {
    btn.addEventListener("pointerdown", (e) => { e.preventDefault(); Sfx.unlock(); const [dx, dy] = btn.dataset.d.split(",").map(Number); move(dx, dy); });
  }

  const DIRS = { up: [0, 1], down: [0, -1], left: [-1, 0], right: [1, 0] };
  const KEYS = { ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right" };
  function navMove(dir) {                  // anda entre os botões da janela aberta, pela posição na tela
    const ov = $(current); if (!ov) return;
    const list = [...ov.querySelectorAll("button")].filter((e) => e.offsetParent !== null);
    if (!list.length) return;
    const cur = document.activeElement;
    if (!list.includes(cur)) { list[0].focus(); return; }
    const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
    let best = null, bs = Infinity;
    for (const e of list) {
      if (e === cur) continue;
      const b = e.getBoundingClientRect(), vx = b.left + b.width / 2 - ax, vy = b.top + b.height / 2 - ay;
      const along2 = vx * dx + vy * dy; if (along2 <= 4) continue;
      const score2 = along2 + Math.abs(vx * dy - vy * dx) * 2.5;
      if (score2 < bs) { bs = score2; best = e; }
    }
    if (best) best.focus();
    else if (current === "menu" && (dir === "left" || dir === "right")) stepBreed(dir === "left" ? -1 : 1);
  }
  function onDir(dir) {
    if (current) navMove(dir);
    else { const [dx, dy] = DIRS[dir]; move(dx, dy); }
  }
  function onBack() {
    if (current === "breeds" || current === "opts") $(current === "breeds" ? "breedsBack" : "optsBack").click();
    else if (current === "pause") resume();
  }
  function onStart() {
    if (current === "menu" || current === "over") startGame();
    else if (current === "pause") resume();
    else if (!current) pause();
  }
  addEventListener("keydown", (e) => {
    Sfx.unlock(); navInput = true;
    const dir = KEYS[e.code];
    if (dir) { e.preventDefault(); if (!current && e.repeat) return; onDir(dir); return; }
    if (e.code === "Escape" || e.code === "KeyP") { e.preventDefault(); if (current) onBack(); else pause(); return; }
    if (!current && (e.code === "Space" || e.code === "Enter")) { e.preventDefault(); act(); }
  });

  const gp = { held: null, heldT: 0, prev: {} };
  function pollGamepad(dt) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let p = null;
    for (const x of pads) if (x && x.connected) { p = x; break; }
    if (!p) return;
    const b = (i) => !!(p.buttons[i] && p.buttons[i].pressed);
    const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
    const dir = b(12) || ay < -0.55 ? "up" : b(13) || ay > 0.55 ? "down" : b(14) || ax < -0.55 ? "left" : b(15) || ax > 0.55 ? "right" : null;
    if (dir !== gp.held) { gp.held = dir; gp.heldT = 0; if (dir) { navInput = true; Sfx.unlock(); onDir(dir); } }
    else if (dir) { gp.heldT += dt; if (gp.heldT > 0.34) { gp.heldT -= 0.17; onDir(dir); } }
    const press = (i) => b(i) && !gp.prev[i];
    if (press(0) || press(1) || press(9)) navInput = true;
    if (press(0)) { Sfx.unlock(); if (current) { const f = document.activeElement; if (f && f.tagName === "BUTTON") f.click(); } else act(); }
    if (press(1)) onBack();
    if (press(9)) onStart();
    for (const i of [0, 1, 9]) gp.prev[i] = b(i);
  }

  // ── laço principal ──
  let last = performance.now(), previewMeow = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    pollGamepad(dt);
    if (!paused) update(dt);
    draw();
    if (current === "menu") {
      previewMeow = Math.max(0, previewMeow - dt);
      drawPreview($("preview"), breedOf(data.breed), now / 1000, { meow: previewMeow > 0, happy: previewMeow > 0 });
    }
    requestAnimationFrame(frame);
  }

  // 3D (render3d.js é um módulo e carrega depois): enquanto não fica pronto, ou se falhar, usa o 2D
  function start3D() {
    if (!window.R3D || R3D.started) return;
    R3D.started = true;
    R3D.low = data.low;
    R3D.init($("gl")).then(() => { resize(); refreshOpts(); if (current === "breeds") buildBreeds(); });
  }
  addEventListener("r3d-loaded", start3D);
  start3D();

  new ResizeObserver(resize).observe(cv);
  resize();
  startLevel(1);
  refreshOpts();
  hud();
  openOverlay("menu");

  // para testes/capturas: ?demo=jogo | resgate&t=3 | racas | fim
  const demo = new URLSearchParams(location.search).get("demo");
  const demoView = new URLSearchParams(location.search).get("visual");
  if (demoView) data.view = demoView;
  if (new URLSearchParams(location.search).get("low")) data.low = true;
  if (new URLSearchParams(location.search).get("setas")) { data.arrows = true; refreshOpts(); }
  if (demo) {
    const adv = (s) => { for (let i = 0; i < s * 60; i++) update(1 / 60); };
    if (demo === "racas") openOverlay("breeds");
    else {
      startGame();
      adv(+new URLSearchParams(location.search).get("t") || 0.5);
      if (demo === "resgate") {
        Object.assign(cat, { col: 2, row: TOP, fc: 2, fr: TOP, p: 1 }); startRescue();
        adv(+new URLSearchParams(location.search).get("r") || 3);
      }
      if (demo === "batida") { const l = laneAt[3]; Object.assign(cat, { col: 4, row: 3, fc: 4, fr: 3, p: 1 }); l.vehicles[0].x = 4.2; checkHit(); adv(0.3); }
      if (demo === "fim") gameOver();
      if (new URLSearchParams(location.search).get("stats")) setInterval(() => { document.title = `calls=${window.R3D && R3D.calls} tris=${window.R3D && R3D.tris}`; }, 500);
    }
  }
  requestAnimationFrame(frame);
})();
