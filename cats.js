// Gatinhos desenhados por código (sem imagens): cada raça é uma combinação de cores, padrão e formato.
// drawCat desenha em "unidades de casa": origem no meio da casa, patas em y = +0.38. Quem chama faz
// translate/scale para a posição e o tamanho na tela.
(function (root) {
  "use strict";
  const BREEDS = [
    { id: "caramelo", name: "Vira-lata caramelo", base: "#e8a050", dark: "#b8641f", light: "#f8dcb0", pattern: "tabby", eyes: "#8cc63f" },
    { id: "preto", name: "Pretinho", base: "#2b2a31", dark: "#1a191e", light: "#2b2a31", pattern: "solid", eyes: "#f2c230", nose: "#6a5a60", dark_fur: true },
    { id: "siames", name: "Siamês", base: "#f1e4cc", dark: "#4f3a2c", light: "#faf3e6", pattern: "points", eyes: "#4fa3f0" },
    { id: "persa", name: "Persa", base: "#f6f3ee", dark: "#d9d1c4", light: "#ffffff", pattern: "solid", eyes: "#e88a2a", fluffy: 1, flat: true },
    { id: "mainecoon", name: "Maine Coon", base: "#8b6a4b", dark: "#4b3524", light: "#eadfcd", pattern: "tabby", eyes: "#d9b13b", fluffy: 0.7, tufts: true, big: true },
    { id: "sphynx", name: "Sphynx (sem pelo)", base: "#efc4b1", dark: "#d39985", light: "#f6d7c9", pattern: "wrinkles", eyes: "#8fd06a", bigEars: true },
    { id: "tuxedo", name: "Preto e branco", base: "#2b2a31", dark: "#1a191e", light: "#f7f7f5", pattern: "tuxedo", eyes: "#9bd14a", dark_fur: true },
    { id: "azul", name: "Azul russo", base: "#8592a6", dark: "#6c7890", light: "#9aa6b8", pattern: "solid", eyes: "#54c37a", nose: "#7a6c80" },
    { id: "tricolor", name: "Tricolor", base: "#f7f2ea", dark: "#2e2a2e", light: "#ffffff", patch: "#e38b3b", pattern: "calico", eyes: "#d9a640" },
    { id: "rajado", name: "Rajado cinza", base: "#a6a6ab", dark: "#56575e", light: "#e3e3e6", pattern: "tabby", eyes: "#a2cc52" },
    { id: "bengal", name: "Bengal", base: "#e2a960", dark: "#5c3b1f", light: "#f6e2bf", pattern: "spots", eyes: "#7fc35a" },
    { id: "branco", name: "Branquinho", base: "#fbfbf8", dark: "#e3e1da", light: "#ffffff", pattern: "solid", eyes: "#5aa8f0", oddEyes: "#e8b03a" },
  ];
  const TAU = Math.PI * 2;
  const OUT = "rgba(45, 28, 22, .55)", LW = 0.022, PINK = "#f3a5b3";

  function ell(c, x, y, rx, ry) { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); }
  function line(c, x1, y1, x2, y2) { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }
  function fur(c, x, y, rx, ry, n, amp) {   // contorno peludo (zigue-zague em volta da elipse)
    c.beginPath();
    for (let i = 0; i <= n * 2; i++) {
      const a = (i / (n * 2)) * TAU, k = i % 2 ? 1 + amp : 1;
      const px = x + Math.cos(a) * rx * k, py = y + Math.sin(a) * ry * k;
      if (i) c.lineTo(px, py); else c.moveTo(px, py);
    }
    c.closePath();
  }
  function fillOut(c, color, stroke = true) {
    c.fillStyle = color; c.fill();
    if (stroke) { c.strokeStyle = OUT; c.lineWidth = LW; c.stroke(); }
  }

  /** o: {view: "front"|"back", t (segundos, para o rabo), side (1|-1: lado do rabo), lift (pulo),
   *      blink, happy (olhos ^^), dizzy (olhos em espiral), meow (boca aberta)} */
  function drawCat(c, b, o = {}) {
    const t = o.t || 0, back = o.view === "back", lift = o.lift || 0, side = o.side || 1;
    const head = { x: 0, y: -0.1, rx: b.flat ? 0.31 : 0.29, ry: b.flat ? 0.25 : 0.245 };
    const body = { x: 0, y: 0.18, rx: b.big ? 0.26 : 0.23, ry: 0.19 };
    const earC = b.pattern === "points" ? b.dark : b.base;
    const pawC = b.pattern === "tuxedo" ? b.light : b.pattern === "points" ? b.dark : b.base;
    const tailC = b.pattern === "points" ? b.dark : b.pattern === "calico" ? b.patch : b.base;

    c.save();
    c.lineJoin = "round"; c.lineCap = "round";
    c.fillStyle = "rgba(0, 0, 0, .22)";                        // sombra fica no chão
    ell(c, 0, 0.38, Math.max(0.12, 0.27 - lift * 0.25), 0.065); c.fill();
    c.translate(0, -lift);

    const sway = Math.sin(t * 3.2) * 0.07;
    const tail = () => {
      c.beginPath();
      if (back) { c.moveTo(0.02, 0.3); c.quadraticCurveTo(0.28 + sway, 0.28, 0.18 + sway * 1.6, -0.04); }
      else { c.moveTo(0.14 * side, 0.3); c.quadraticCurveTo(0.44 * side, 0.3, (0.36 + sway) * side, -0.02); }
      const w = b.fluffy ? 0.15 : b.pattern === "wrinkles" ? 0.06 : 0.09;
      c.strokeStyle = OUT; c.lineWidth = w + LW * 2; c.stroke();
      c.strokeStyle = tailC; c.lineWidth = w; c.stroke();
    };
    if (!back) tail();

    // ── corpo ──
    if (b.fluffy) { fur(c, body.x, body.y, body.rx, body.ry, 9, 0.12 * b.fluffy); fillOut(c, b.base); }
    ell(c, body.x, body.y, body.rx, body.ry); fillOut(c, b.base, !b.fluffy);
    c.save(); ell(c, body.x, body.y, body.rx, body.ry); c.clip();
    bodyPattern(c, b, back);
    c.restore();
    if (!back) for (const px of [-0.1, 0.1]) { ell(c, px, 0.355, 0.075, 0.05); fillOut(c, pawC); }

    // ── orelhas (antes da cabeça, que cobre a base) ──
    const big = b.bigEars ? 1.3 : b.flat ? 0.72 : 1;
    for (const s of [-1, 1]) {
      const ob = [0.29 * s, -0.1], tip = [(0.235 + (big - 1) * 0.08) * s, -0.12 - 0.27 * big], ib = [0.05 * s, -0.29];
      c.beginPath(); c.moveTo(...ob); c.lineTo(...tip); c.lineTo(...ib); c.closePath(); fillOut(c, earC);
      if (!back) {
        const m = [(ob[0] + tip[0] + ib[0]) / 3, (ob[1] + tip[1] + ib[1]) / 3], k = 0.55;
        const p = (q) => [m[0] + (q[0] - m[0]) * k, m[1] + (q[1] - m[1]) * k + 0.02];
        c.beginPath(); c.moveTo(...p(ob)); c.lineTo(...p(tip)); c.lineTo(...p(ib)); c.closePath();
        c.fillStyle = b.dark_fur ? "#7a5a62" : PINK; c.fill();
      }
      if (b.tufts) { c.strokeStyle = b.dark; c.lineWidth = 0.025; line(c, tip[0], tip[1], tip[0] + 0.01 * s, tip[1] - 0.08); }
    }

    // ── cabeça ──
    if (b.fluffy) { fur(c, head.x, head.y, head.rx, head.ry, 12, 0.1 * b.fluffy); fillOut(c, b.base); }
    ell(c, head.x, head.y, head.rx, head.ry); fillOut(c, b.base, !b.fluffy);
    c.save(); ell(c, head.x, head.y, head.rx, head.ry); c.clip();
    headPattern(c, b, back);
    c.restore();
    if (!back) face(c, b, o);
    else tail();
    c.restore();
  }

  function bodyPattern(c, b, back) {
    const P = b.pattern;
    if (P === "tabby") {
      c.strokeStyle = b.dark; c.lineWidth = 0.035;
      for (const y of [0.06, 0.15, 0.24]) {
        if (back) { c.beginPath(); c.moveTo(-0.25, y); c.quadraticCurveTo(0, y + 0.06, 0.25, y); c.stroke(); }
        else for (const s of [-1, 1]) line(c, 0.26 * s, y, 0.13 * s, y + 0.03);
      }
    } else if (P === "spots") {
      c.fillStyle = b.dark;
      for (const [x, y] of [[-0.15, 0.08], [0.14, 0.1], [-0.08, 0.27], [0.1, 0.26], [0.2, 0.2], [-0.2, 0.19], [0, 0.04]]) {
        if (!back && Math.abs(x) < 0.12 && y > 0.1) continue;
        ell(c, x, y, 0.035, 0.028); c.fill();
      }
    } else if (P === "calico") {
      c.fillStyle = b.patch; ell(c, 0.13, 0.1, 0.13, 0.1); c.fill();
      c.fillStyle = b.dark; ell(c, -0.15, 0.25, 0.11, 0.08); c.fill();
    } else if (P === "tuxedo" && !back) {
      c.fillStyle = b.light; ell(c, 0, 0.21, 0.12, 0.17); c.fill();
    }
    if (!back && (P === "tabby" || P === "spots")) { c.fillStyle = b.light; ell(c, 0, 0.23, 0.1, 0.13); c.fill(); }
    if (P === "wrinkles") { c.strokeStyle = b.dark; c.lineWidth = 0.014; for (const y of [0.05, 0.09]) line(c, -0.08, y, 0.08, y); }
  }

  function headPattern(c, b, back) {
    const P = b.pattern;
    if (P === "tabby") {
      c.strokeStyle = b.dark; c.lineWidth = 0.03;
      if (back) {
        for (const y of [-0.27, -0.19, -0.11]) { c.beginPath(); c.moveTo(-0.22, y); c.quadraticCurveTo(0, y + 0.05, 0.22, y); c.stroke(); }
      } else {
        for (const x of [-0.07, 0, 0.07]) line(c, x, -0.34, x * 0.8, -0.25);
        for (const s of [-1, 1]) { line(c, 0.3 * s, -0.09, 0.21 * s, -0.075); line(c, 0.3 * s, -0.03, 0.22 * s, -0.025); }
      }
    } else if (P === "spots") {
      c.fillStyle = b.dark;
      for (const [x, y] of [[-0.15, -0.25], [0.14, -0.27], [0, -0.31], [-0.23, -0.12], [0.23, -0.13]]) { ell(c, x, y, 0.025, 0.022); c.fill(); }
    } else if (P === "calico") {
      c.fillStyle = b.patch; ell(c, -0.17, -0.25, 0.15, 0.12); c.fill();
      c.fillStyle = b.dark; ell(c, 0.2, -0.22, 0.12, 0.1); c.fill();
    } else if (P === "points" && !back) {
      const g = c.createRadialGradient(0, -0.04, 0.02, 0, -0.04, 0.2);
      g.addColorStop(0, b.dark); g.addColorStop(0.55, b.dark + "cc"); g.addColorStop(1, b.dark + "00");
      c.fillStyle = g; ell(c, 0, -0.04, 0.2, 0.17); c.fill();
    } else if (P === "tuxedo" && !back) {
      c.fillStyle = b.light;
      ell(c, 0, 0.0, 0.15, 0.1); c.fill();
      c.beginPath(); c.moveTo(-0.05, -0.05); c.lineTo(0, -0.2); c.lineTo(0.05, -0.05); c.closePath(); c.fill();
    } else if (P === "wrinkles" && !back) {
      c.strokeStyle = b.dark; c.lineWidth = 0.014;
      for (let i = 0; i < 3; i++) { const y = -0.27 + i * 0.035; c.beginPath(); c.moveTo(-0.09, y); c.quadraticCurveTo(0, y - 0.03, 0.09, y); c.stroke(); }
    }
    if (!back && (P === "tabby" || P === "spots")) { c.fillStyle = b.light; ell(c, 0, 0.0, 0.13, 0.085); c.fill(); }
  }

  function face(c, b, o) {
    const ey = b.flat ? -0.085 : -0.11, ex = b.flat ? 0.12 : 0.11, ny = b.flat ? -0.025 : -0.035;
    const ink = b.dark_fur ? "#a8999f" : "#3a2622";
    c.fillStyle = b.dark_fur ? "rgba(255, 130, 150, .22)" : "rgba(255, 130, 150, .38)";   // bochechas
    for (const s of [-1, 1]) { ell(c, 0.19 * s, ny + 0.025, 0.045, 0.028); c.fill(); }
    for (const s of [-1, 1]) {
      const x = ex * s;
      if (o.dizzy) {                                           // olhos de tontura (espiral)
        c.strokeStyle = b.dark_fur ? "#f2e6c8" : "#2a1d1a"; c.lineWidth = 0.014; c.beginPath();
        for (let a = 0; a < 4.2 * Math.PI; a += 0.25) {
          const r = 0.006 * a, px = x + Math.cos(a + (o.t || 0) * 8 * s) * r, py = ey + Math.sin(a + (o.t || 0) * 8 * s) * r;
          if (a) c.lineTo(px, py); else c.moveTo(px, py);
        }
        c.stroke();
      } else if (o.happy || o.blink) {
        c.strokeStyle = b.dark_fur ? "#f2e6c8" : "#2a1d1a"; c.lineWidth = 0.022; c.beginPath();
        if (o.happy) c.arc(x, ey + 0.025, 0.045, Math.PI * 1.15, Math.PI * 1.85);
        else { c.moveTo(x - 0.045, ey); c.lineTo(x + 0.045, ey); }
        c.stroke();
      } else {
        ell(c, x, ey, 0.062, 0.07);
        c.fillStyle = s > 0 && b.oddEyes ? b.oddEyes : b.eyes; c.fill();
        c.strokeStyle = OUT; c.lineWidth = 0.015; c.stroke();
        c.fillStyle = "#16110f"; ell(c, x + (o.look || 0) * 0.015, ey + 0.005, 0.03, 0.055); c.fill();
        c.fillStyle = "#fff"; ell(c, x + 0.02, ey - 0.025, 0.018, 0.018); c.fill();
      }
    }
    c.fillStyle = b.nose || "#e7869a";
    c.beginPath(); c.moveTo(-0.03, ny); c.lineTo(0.03, ny); c.lineTo(0, ny + 0.028); c.closePath(); c.fill();
    c.strokeStyle = ink; c.lineWidth = 0.016;
    if (o.meow) { c.fillStyle = "#8c3a48"; ell(c, 0, ny + 0.065, 0.035, 0.035); c.fill(); }
    c.beginPath();
    c.moveTo(0, ny + 0.028); c.quadraticCurveTo(-0.01, ny + 0.06, -0.045, ny + 0.05);
    c.moveTo(0, ny + 0.028); c.quadraticCurveTo(0.01, ny + 0.06, 0.045, ny + 0.05);
    c.stroke();
    c.strokeStyle = b.dark_fur ? "rgba(235, 235, 235, .8)" : "rgba(60, 45, 40, .5)"; c.lineWidth = 0.01;
    for (const s of [-1, 1]) for (const k of [-1, 0, 1]) line(c, 0.12 * s, ny + 0.02 + k * 0.012, 0.38 * s, ny + 0.005 + k * 0.045);
  }

  root.Gatos = { BREEDS, drawCat };
})(this);
