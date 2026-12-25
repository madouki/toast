'use strict';
// ============================================================
//  Tentakel-Toast – Vorspann als gemaltes Bilderbuch (js/bilderbuch.js)
//  Vier ruhige Bilder statt zweier langer Kameraflüge: die Villa bei Nacht, der Diebstahl, die Flucht durch die Zeit,
//  die drei Helden mit dem Logo. Je Bild ein Satz, ein Klick blättert weiter. Danach geht es direkt ins Labor
//  (INTRO in js/story.js), das im Hintergrund schon lädt.
//  Der Satz läuft als G.speech mit buch: true – so blättern Klick, Leertaste, Controller und das Hochkant-Pult alle gleich.
// ============================================================
const BUCH = { an: false, i: 0, t0: 0, alt: -1, altT0: 0 };
const BUCH_DAUER = [5200, 6200, 7000, 7200];
const buchText = () => {
  const e = eigeneAn();
  return [
    'Fünf Jahre lang war es ruhig in der Villa Edison.',
    e ? 'Bis heute Nacht. Die Baronin von Knäck hat Dr. Freds Energiezelle gestohlen …' : 'Bis heute Nacht. Lila Tentakel hat Dr. Freds Energiezelle gestohlen …',
    e ? '… und ist durchs Chrono-Klo zweihundert Jahre in die Zukunft geflohen. Dort regiert sie schon die Welt.' : '… und ist durchs Chrono-Klo zweihundert Jahre in die Zukunft geflohen. Dort regiert er schon die Welt.',
    'Drei Leute sollen das geradebiegen. Andere hatten keine Zeit.',
  ];
};
const buchBild = id => eigenBild(id) || (imgOk(TENT_IMG[id]) ? TENT_IMG[id] : null);
const BUCH_HAUS = Object.assign(new Image(), { src: `img/haus.webp?v=${typeof TT_VER !== 'undefined' ? TT_VER : 0}` });
const weich = k => { k = Math.max(0, Math.min(1, k)); return 1 - Math.pow(1 - k, 3); };
const federnd = k => { k = Math.max(0, Math.min(1, k)); return 1 + 1.9 * Math.pow(k - 1, 3) + 0.9 * Math.pow(k - 1, 2); };

async function BILDERBUCH() {
  if (G.fast || !G.state || G.settings.retro) return;   // Pixelgrafik: gleich ins Labor
  G.inIntro = true; const texte = buchText();
  for (const id of ['bernard', 'hoagie', 'laverne', 'lila']) eigenBild(id);   // Bilder anstoßen
  Object.assign(BUCH, { an: true, i: 0, t0: G.t, alt: -1 });
  try {
    fadeTo(0, 700);
    for (let i = 0; i < 4 && !G.skipAll; i++) {
      if (i) { Object.assign(BUCH, { alt: i - 1, altT0: BUCH.t0, i, t0: G.t }); Sound.sfx('whoosh'); }
      if (i === 1) setTimeout(() => { if (BUCH.an && BUCH.i === 1) Sound.sfx('evillaugh'); }, 900);
      if (i === 2) Sound.sfx('warp');
      const text = Lang.active && !Lang.has(texte[i]) ? await Lang.tAsync(texte[i], 1500) : T(texte[i]);
      await new Promise(res => { G.speech = { a: null, text, start: G.t, end: G.t + BUCH_DAUER[i], res, buch: true, babbleEnd: 0 }; });
    }
    await fadeTo(1, 450, 'black');
  } finally { BUCH.an = false; G.fade = 1; G.fadeMode = 'black'; }
}

// ---------- Die vier Bilder ----------
function buchHimmel(c, h, stops) { c.fillStyle = grad(c, 0, 0, 0, h, stops); c.fillRect(0, 0, W, h); }
function buchHuegel(c, h, y, amp, w, ph, col) { c.beginPath(); c.moveTo(-40, h + 40); for (let x = -40; x <= W + 40; x += 20) c.lineTo(x, y + Math.sin(x * w + ph) * amp + Math.sin(x * w * 2.3 + ph * 2) * amp * 0.3); c.lineTo(W + 40, h + 40); c.closePath(); c.fillStyle = col; c.fill(); }
function buchSchein(c, x, y, r, rgb, a) { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); }
function buchFigur(c, im, x, y, h, dreh = 0, flip = 1) { const w = h * im.naturalWidth / im.naturalHeight; c.save(); c.translate(x, y); c.rotate(dreh); c.scale(flip, 1); c.drawImage(im, -w / 2, -h, w, h); c.restore(); }
function buchNadelbaum(c, x, y, h, col) { c.fillStyle = col; for (let i = 0; i < 4; i++) { const b = h * (0.15 + i * 0.06), t = y - h + i * h * 0.21; c.beginPath(); c.moveTo(x + h * 0.02, t); c.quadraticCurveTo(x + b * 0.4, t + h * 0.22, x + b, t + h * 0.34); c.quadraticCurveTo(x, t + h * 0.27, x - b, t + h * 0.35); c.quadraticCurveTo(x - b * 0.35, t + h * 0.2, x + h * 0.02, t); c.fill(); } c.fillRect(x - h * 0.025, y - h * 0.1, h * 0.05, h * 0.12); }

const BUCH_BILDER = [
  (c, h, t, zeit) => {   // 1: die Villa vor dem großen Mond
    const k = Math.min(1, t / 6500), z = 1.02 + k * 0.07;
    buchHimmel(c, h, [[0, '#150e38'], [0.45, '#38216e'], [0.8, '#8c4684'], [1, '#e08a70']]);
    for (let i = 0; i < 46; i++) E(c, (i * 173) % W, (i * 97) % (h * 0.55), 1 + (i % 4 === 0 ? 0.8 : 0), 1 + (i % 4 === 0 ? 0.8 : 0), `rgba(255,244,220,${0.35 + 0.4 * Math.abs(Math.sin(zeit * 0.0011 + i * 1.7))})`, 0);
    c.save(); c.translate(W * 0.5, h * 0.72); c.scale(z, z); c.translate(-W * 0.5, -h * 0.72);
    buchSchein(c, 480, h * 0.42, 390, '255,226,170', 0.42);
    E(c, 480, h * 0.42, 168, 168, grad(c, 340, h * 0.2, 620, h * 0.7, [[0, '#fff8dc'], [1, '#ffdc9c']]), 0);
    for (const [x, y, r] of [[400, -0.1, 22], [570, 0.06, 30], [430, 0.13, 14], [548, -0.14, 13]]) E(c, x, h * (0.42 + y), r, r * 0.86, 'rgba(236,190,120,0.4)', 0);
    for (let i = 0; i < 2; i++) { const wx = ((zeit * (0.007 + i * 0.004) + i * 620) % 1400) - 220, wy = h * (0.24 + i * 0.2); for (const [dx, dy, rx, ry] of [[0, 0, 92, 13], [-58, 6, 56, 9], [60, 5, 66, 10]]) E(c, wx + dx, wy + dy, rx, ry, 'rgba(92,52,120,0.62)', 0); }
    buchHuegel(c, h, h * 0.74, 20, 0.006, 1.2, '#5a2f72'); buchHuegel(c, h, h * 0.8, 16, 0.009, 3.1, '#3f2159');
    c.beginPath(); c.moveTo(-40, h + 60); c.quadraticCurveTo(230, h * 0.86, 330, h * 0.765); c.quadraticCurveTo(480, h * 0.72, 640, h * 0.765); c.quadraticCurveTo(760, h * 0.87, W + 40, h + 60); c.closePath(); c.fillStyle = '#2a1544'; c.fill();
    buchSchein(c, 486, h * 0.7, 210, '255,178,84', 0.34);
    if (imgOk(BUCH_HAUS)) buchFigur(c, BUCH_HAUS, 484, h * 0.785, h * 0.5);
    c.beginPath(); c.moveTo(466, h * 0.775); c.quadraticCurveTo(430, h * 0.85, 520, h * 0.9); c.quadraticCurveTo(590, h * 0.905, 480, h + 30); c.lineTo(600, h + 30); c.quadraticCurveTo(660, h * 0.94, 560, h * 0.89); c.quadraticCurveTo(470, h * 0.84, 496, h * 0.775); c.closePath(); c.fillStyle = 'rgba(255,196,130,0.3)'; c.fill();
    c.restore();
    const px = k * 26;   // Vordergrund gleitet schneller: Tiefe
    for (const [x, y, s] of [[40, 1.02, 0.62], [128, 1.05, 0.44], [842, 1.05, 0.5], [928, 1.02, 0.68]]) buchNadelbaum(c, x + (x < 480 ? -px : px), h * y, h * s, '#170b2a');
  },
  (c, h, t, zeit) => {   // 2: die Schurkerei im Rampenlicht
    buchHimmel(c, h, [[0, '#2a0f52'], [1, '#571b78']]);
    c.save(); c.translate(W * 0.56, h * 0.52);
    for (let i = 0; i < 14; i++) { const a = zeit * 0.00007 + i * Math.PI / 7; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * 900, Math.sin(a) * 900); c.lineTo(Math.cos(a + 0.22) * 900, Math.sin(a + 0.22) * 900); c.closePath(); c.fillStyle = 'rgba(190,90,220,0.17)'; c.fill(); }
    c.restore();
    buchSchein(c, W * 0.56, h * 0.48, 400, '255,150,210', 0.42);
    E(c, W * 0.56, h * 0.895, 330, 42, 'rgba(24,6,44,0.55)', 0);
    const k = federnd(t / 750), im = buchBild('lila'), wipp = Math.sin(zeit * 0.0026);
    if (im) buchFigur(c, im, W * 0.56 + (1 - k) * 420, h * 0.895, h * 0.8 * (1 + wipp * 0.006), wipp * 0.012);
    // die gestohlene Energiezelle schwebt daneben und leuchtet
    const q = weich((t - 700) / 700), y = h * 0.5 + Math.sin(zeit * 0.0022) * 9, x = 250;
    c.save(); c.globalAlpha = q; buchSchein(c, x, y, 190, '150,255,170', 0.5); c.translate(x, y); c.rotate(-0.16 + Math.sin(zeit * 0.0015) * 0.05); c.scale(0.7 + q * 0.3, 0.7 + q * 0.3);
    c.fillStyle = '#190726'; c.beginPath(); c.roundRect(-47, -83, 94, 166, 25); c.fill(); c.beginPath(); c.roundRect(-22, -100, 44, 26, 9); c.fill();
    c.fillStyle = grad(c, -40, 0, 40, 0, [[0, '#b8a4e0'], [0.35, '#f2eaff'], [1, '#7a5cae']]); c.beginPath(); c.roundRect(-40, -76, 80, 152, 19); c.fill(); c.beginPath(); c.roundRect(-15, -93, 30, 18, 6); c.fill();
    c.fillStyle = grad(c, 0, -50, 0, 50, [[0, '#dcffd0'], [0.5, '#7df08a'], [1, '#1fa85a']]); c.beginPath(); c.roundRect(-40, -46, 80, 92, 4); c.fill();
    c.fillStyle = '#fffbe0'; c.strokeStyle = '#190726'; c.lineWidth = 5; c.lineJoin = 'round'; c.beginPath(); c.moveTo(8, -36); c.lineTo(-20, 7); c.lineTo(-3, 7); c.lineTo(-8, 36); c.lineTo(20, -9); c.lineTo(3, -9); c.closePath(); c.stroke(); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.roundRect(-31, -66, 9, 130, 5); c.fill(); c.restore();
  },
  (c, h, t, zeit) => {   // 3: der Sturz durch die Zeit
    const mx = W * 0.5, my = h * 0.45;
    c.fillStyle = '#1a0a3a'; c.fillRect(0, 0, W, h);
    c.save(); c.translate(mx, my); c.rotate(-zeit * 0.00022);
    for (let a = 0; a < 7; a++) {   // Wirbelarme, nach innen heller
      c.beginPath(); const w0 = a * Math.PI * 2 / 7;
      for (let i = 0; i <= 26; i++) { const r = 760 * Math.pow(1 - i / 26, 1.5), w = w0 + i * 0.13; c.lineTo(Math.cos(w) * r, Math.sin(w) * r); }
      for (let i = 26; i >= 0; i--) { const r = 760 * Math.pow(1 - i / 26, 1.5), w = w0 + 0.46 + i * 0.13; c.lineTo(Math.cos(w) * r, Math.sin(w) * r); }
      c.closePath(); c.fillStyle = a % 2 ? '#4c2496' : '#3a1a7a'; c.fill();
    }
    c.restore();
    buchSchein(c, mx, my, 420, '110,220,255', 0.55); buchSchein(c, mx, my, 150, '255,255,240', 0.95);
    for (let i = 0; i < 3; i++) {   // drei Uhren trudeln mit; ihre Zeiger rasen
      const q = ((zeit * 0.00009 + i / 3) % 1), r = 470 * Math.pow(1 - q, 1.3) + 40, w = i * 2.1 + q * 4.5, s = 0.25 + (1 - q) * 0.95, x = mx + Math.cos(w) * r, y = my + Math.sin(w) * r * 0.62;
      c.save(); c.globalAlpha = Math.min(1, q * 6, (1 - q) * 4); c.translate(x, y); c.rotate(w * 0.5); c.scale(s, s);
      E(c, 0, 0, 43, 43, '#190726', 0); E(c, 0, 0, 37, 37, '#ffcf5a', 0); E(c, 0, 0, 29, 29, '#fff8e2', 0);
      for (let j = 0; j < 12; j++) { const a = j * Math.PI / 6; E(c, Math.cos(a) * 24, Math.sin(a) * 24, j % 3 ? 1.4 : 2.6, j % 3 ? 1.4 : 2.6, '#6a3f8c', 0); }
      const z = zeit * 0.006; L(c, [0, 0, Math.cos(z) * 19, Math.sin(z) * 19], 4, '#3a1a5a'); L(c, [0, 0, Math.cos(z / 7) * 13, Math.sin(z / 7) * 13], 5, '#d8408a'); c.restore();
    }
    const k = Math.min(1, t / 6400), g = k * k, im = buchBild('lila'), w = 0.5 + k * 5.2, r = 300 * (1 - g);
    if (im) { c.save(); c.globalAlpha = Math.min(1, (1 - k) * 7); const s = h * (0.6 - 0.54 * g); buchFigur(c, im, mx + Math.cos(w) * r, my + Math.sin(w) * r * 0.5 + s * 0.5, s, -0.3 + k * 1.5); c.restore(); }
  },
  (c, h, t, zeit) => {   // 4: die drei Helden, jede Farbe eine Zeit
    const F = [['hoagie', '#f0a040', '#b85a20'], ['bernard', '#a05ad8', '#54239a'], ['laverne', '#38b4b0', '#116478']], sch = 46;
    c.fillStyle = '#1a0b2e'; c.fillRect(0, 0, W, h);
    F.forEach(([id, hell, tief], i) => {
      const k = weich((t - i * 260) / 700), x0 = i * W / 3, w = W / 3, dy = (1 - k) * h * (i % 2 ? -1 : 1);
      c.save(); c.translate(0, dy); c.beginPath();
      c.moveTo(i ? x0 + sch / 2 + 4 : -10, -4); c.lineTo(i < 2 ? x0 + w + sch / 2 - 4 : W + 10, -4); c.lineTo(i < 2 ? x0 + w - sch / 2 - 4 : W + 10, h + 4); c.lineTo(i ? x0 - sch / 2 + 4 : -10, h + 4); c.closePath(); c.clip();
      c.fillStyle = grad(c, 0, 0, 0, h, [[0, hell], [1, tief]]); c.fillRect(x0 - 60, -10, w + 120, h + 20);
      buchSchein(c, x0 + w / 2, h * 0.45, 230, '255,250,220', 0.42);
      const im = buchBild(id), a = federnd((t - 420 - i * 260) / 700), wp = Math.sin(zeit * 0.0024 + i * 1.7);
      E(c, x0 + w / 2 - 6, h * 0.905, 104, 15, 'rgba(20,5,36,0.35)', 0);
      if (im) buchFigur(c, im, x0 + w / 2 - 6, h * 0.905 + (1 - a) * 300, h * (id === 'hoagie' ? 0.53 : 0.6) * (1 + wp * 0.006), wp * 0.012);
      c.restore();
    });
    const l = federnd((t - 1700) / 650);   // Logo
    if (t > 1700 && imgOk(LOGO_IMG)) { const w = 500 * l, lh = w * LOGO_IMG.naturalHeight / LOGO_IMG.naturalWidth; c.save(); c.globalAlpha = Math.min(1, (t - 1700) / 200); c.drawImage(LOGO_IMG, W / 2 - w / 2, h * 0.19 - lh / 2, w, lh); c.restore(); }
  },
];
function drawBuch() {
  const h = typeof VH !== 'undefined' ? VH : SH, c = cx, t = G.t - BUCH.t0, zeit = G.t, e = t / 650;
  c.save(); c.beginPath(); c.rect(0, 0, W, h); c.clip();
  if (BUCH.alt >= 0 && e < 1) {   // Blende: das neue Bild öffnet sich kreisrund über dem alten
    c.save(); BUCH_BILDER[BUCH.alt](c, h, G.t - BUCH.altT0, zeit); c.restore();
    c.beginPath(); c.arc(W / 2, h / 2, Math.max(1, weich(e) * Math.hypot(W, h) * 0.54), 0, 7); c.clip();
  }
  c.save(); BUCH_BILDER[BUCH.i](c, h, t, zeit); c.restore(); c.restore();
  const sp = G.speech; if (!sp || !sp.buch || HK.an) return;   // hochkant steht der Satz im Pult
  c.save(); c.globalAlpha = Math.min(1, (G.t - sp.start) / 450);
  const px = uf(25); c.font = `700 ${px}px "Galindo", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  const l = wrap(sp.text, 880), lh = Math.round(px * 1.32), hoch = l.length * lh + 34;
  c.fillStyle = grad(c, 0, h - hoch - 70, 0, h, [[0, 'rgba(16,6,32,0)'], [0.45, 'rgba(16,6,32,0.72)'], [1, 'rgba(16,6,32,0.92)']]); c.fillRect(0, h - hoch - 70, W, hoch + 70);
  c.fillStyle = '#fff3d6'; l.forEach((s, i) => c.fillText(s, W / 2, h - 26 - (l.length - 1 - i) * lh));
  c.restore();
}
{ const kinoOhneBuch = drawKino; drawKino = function () { if (BUCH.an && G.screen === 'game') return drawBuch(); kinoOhneBuch(); }; }

// Vorspann = Bilderbuch, dann Labor. Das Labor lädt schon, während geblättert wird.
PROLOG = async function () {
  G.introAlles = false; G.settings.introTempo = 1;
  if (G.settings.echt3d && !G.settings.retro && typeof echt3dLoad === 'function') {
    echt3dLoad(); const t0 = performance.now(), id = me().room;
    (function los() { if (ECHT3D.failed || performance.now() - t0 > 30000) return; if (ECHT3D.mod && ECHT3D.mod.ready) ECHT3D.mod.hasRoom(id); else setTimeout(los, 300); })();
  }
  await BILDERBUCH();
  if (!G.introAlles) G.skipAll = false;
};
