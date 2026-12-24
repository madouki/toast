'use strict';
// ============================================================
//  Tentakel-Toast – Hochkant am Handy
//  Oben ein großes Spielbild (mittiger Ausschnitt, die Kamera folgt der Figur), unten ein Bedienpult mit Stick, Sprung,
//  Flitzen, Toast, Aktionsknopf, Tasche und Gesichtern. Menüs, Titelbild und Vorspann zeigen das ganze Bild in voller
//  Breite, ihre Knöpfe stehen groß darunter. Das Pult ruft dieselben Funktionen auf wie Maus und Tastatur.
// ============================================================
const pultCv = document.createElement('canvas'), pultCx = pultCv.getContext('2d');
pultCv.id = 'pult'; pultCv.setAttribute('aria-label', 'Bedienpult');
pultCv.style.cssText = 'display:none;position:relative;z-index:2;touch-action:none;flex:none;cursor:default';
cv.after(pultCv);
const PULT = { w: 480, h: 400, k: 1, dpr: 1, ziele: [], finger: new Map(), n: 0 };
const hochkantSoll = () => { const [vw, vh] = viewSize(); return (COARSE || G.pointer === 'touch') && vh > vw * 1.25 && !G.photoMode; };
const hochkantBreit = () => !(G.screen === 'game' && G.state && !G.menu && !G.inIntro && modernUI() && !G.settings.retro);
const resizeQuer = resize;
resize = function () {
  const an = hochkantSoll();
  if (!an) {
    if (HK.an) { HK.an = false; HK.x0 = 0; HK.x1 = W; pultCv.style.display = 'none'; cv.style.flex = ''; VS = 0; PULT.finger.clear(); }
    resizeQuer(); return;
  }
  const [vw, vh] = viewSize(), breit = hochkantBreit(); PULT.k = vw / PULT.w;
  const ph = breit ? vw * H / W : Math.max(vh * 0.42, Math.min(vh * 0.6, vw * 1.36, vh - 392 * PULT.k)), vs = ph / H;
  const dpr = lupeAn() ? Math.max(1, Math.min(PULT.k * Math.min(2, window.devicePixelRatio || 1) / vs, 4)) : Math.max(0.5, Math.min(window.devicePixelRatio || 1, G.quality < 1 ? 1.3 : 2, LOWMEM ? 1 : 2, Math.sqrt(MAX_PX / (W * vs * H * vs))));
  HK.an = true; HK.breit = breit; HK.x0 = breit ? 0 : Math.max(0, W / 2 - vw / vs / 2); HK.x1 = W - HK.x0;
  const cw = Math.round(W * vs * dpr), ch = Math.round(H * vs * dpr);
  if (Math.abs(vs - VS) > 1e-6 || dpr !== DPR || cw !== cv.width || ch !== cv.height) {
    VS = vs; DPR = dpr; cv.style.flex = 'none'; cv.style.width = Math.round(W * vs) + 'px'; cv.style.height = Math.round(H * vs) + 'px'; cv.width = cw; cv.height = ch;
    for (const q in bgCache) delete bgCache[q];
  }
  UIS = (breit ? 1.45 : 1.12) * textMode()[1];
  PULT.h = (vh - Math.round(H * vs)) / PULT.k; PULT.dpr = Math.min(2, window.devicePixelRatio || 1);
  const pw = Math.round(vw * PULT.dpr), pz = Math.max(1, Math.round((vh - Math.round(H * vs)) * PULT.dpr));
  pultCv.style.display = 'block'; pultCv.style.width = vw + 'px'; pultCv.style.height = (vh - Math.round(H * vs)) + 'px';
  if (pultCv.width !== pw || pultCv.height !== pz) { pultCv.width = pw; pultCv.height = pz; }
  layoutHud(); PULT.n = 0;
};
// Knopfleiste ans sichtbare Fenster rücken; Tasche und Gesichter liegen im Pult (Flug-Animationen zielen nach unten dorthin)
const layoutHudQuer = layoutHud;
layoutHud = function () {
  layoutHudQuer(); UI.fs.x = W - 46;
  if (!HK.an || HK.breit) return;
  for (const b of HUD.btns) b.x -= W - HK.x1; UI.fs.x = HK.x1 - 46;
  HUD.bag.x = HK.x0 + 60; HUD.bag.y = H + 40; HUD.ports.forEach((p, i) => { p.x = HK.x1 - 200 + i * 70; p.y = H + 60; });
};
// Kamera: die Figur bleibt im schmalen Fenster; im freien 3D steht sie ohnehin in der Bildmitte
const updateViewQuer = updateView;
updateView = function (dt) {
  if (!HK.an || HK.breit || !G.state || G.screen !== 'game') return updateViewQuer(dt);
  let t = (W - VW) / 2;
  if (!(typeof echt3dFrei === 'function' && echt3dFrei())) {
    const r = viewRoomId(), p = me(), sp = G.speech && G.speech.a; let fx = W / 2;
    if (G.camFokus != null) fx = G.camFokus; else if (sp && sp.room === r && sp.visible) fx = sp.x; else if (p.room === r && p.visible) fx = p.x;
    const rand = HK.x0 / MK; t = Math.max(-rand, Math.min(W - VW + rand, fx - VW / 2));
  }
  const r = viewRoomId(); if (G.viewRoomLast !== r) { G.view.x = t; G.viewRoomLast = r; return; }
  G.view.x += (t - G.view.x) * Math.min(1, dt * 0.005);
};

// ---------- Pult zeichnen ----------
function pultKnopf(x, y, w, h, text, tinte, los, o = {}) {
  const dr = [...PULT.finger.values()].some(f => f.ziel && f.ziel.key === (o.key || text)), z = { key: o.key || text, x, y, w, h, los }; PULT.ziele.push(z);
  cx.save(); if (o.aus) cx.globalAlpha = 0.4; if (dr) { cx.translate(x + w / 2, y + h / 2); cx.scale(0.96, 0.94); cx.translate(-x - w / 2, -y - h / 2); }
  Tafel(cx, x, y, w, h, 14, 'knopf', dr, undefined, dr ? 'gold' : tinte);
  let px = o.px || 22; const s = eigenName(T(text)); cx.font = `400 ${px}px "Slackey", sans-serif`; while (px > 11 && krummBreite(cx, s) > w - 26) { px -= 1; cx.font = `400 ${px}px "Slackey", sans-serif`; }
  txt(cx, s, x + w / 2, y + h / 2 + px * 0.36, `400 ${px}px "Slackey", sans-serif`, '#fffdf0', 'center', 5, '#190726'); cx.restore();
}
function pultRund(key, x, y, r, tinte, malen, name, ab, auf) {
  const dr = [...PULT.finger.values()].some(f => f.ziel && f.ziel.key === key); PULT.ziele.push({ key, x: x - r, y: y - r, w: r * 2, h: r * 2, rund: r + 6, los: ab, auf });
  cx.save(); cx.translate(x, y); if (dr) cx.scale(0.93, 0.93);
  E(cx, 2.5, 5, r + 4, r + 4, 'rgba(12,3,24,0.6)', 0); E(cx, 0, 0, r + 4, r + 4, '#190726', 0); const [a, b] = TINTEN[dr ? 'gold' : tinte]; E(cx, 0, 0, r, r, grad(cx, 0, -r, 0, r, [[0, a], [1, b]]), 0);
  cx.beginPath(); cx.ellipse(-r * 0.12, -r * 0.5, r * 0.62, r * 0.3, -0.12, 0, 7); cx.fillStyle = 'rgba(255,255,255,0.3)'; cx.fill(); malen(r); cx.restore();
  if (name) txt(cx, name, x, y + r + 19, '800 12px "Galindo", sans-serif', '#e6d8ff', 'center', 4, '#190726');
}
function pultListe(l) {   // Knöpfe untereinander, viele in zwei Spalten
  const sp = l.length > 7 ? 2 : 1, z = Math.ceil(l.length / sp), h = Math.max(30, Math.min(64, (PULT.h - 34) / z - 14)), bw = (PULT.w - 32 - (sp - 1) * 12) / sp, y0 = Math.max(14, (PULT.h - z * (h + 14)) / 2) + (PULT.tief || 0);
  l.forEach((b, i) => pultKnopf(16 + (i % sp) * (bw + 12), y0 + Math.floor(i / sp) * (h + 14), bw, h, b.label, b.tinte || (b.big ? 'gold' : ['lila', 'gruen'][i % 2]), b.los, { key: b.key || 'l' + i, aus: b.off, px: sp === 2 ? 17 : 24 }));
}
// Lupe: Karte, Notizbuch, Steckbriefe … stehen unten in lesbarer Größe; mit dem Finger verschieben, Tippen wirkt wie im Bild
const LUPEN = ['map', 'notes', 'help', 'ach', 'album', 'bios', 'eggs', 'gaeste'], LUPE = { x: null, y: 0, menu: null };
const lupeAn = () => HK.an && LUPEN.includes(G.menu);
function pultLupe() {
  const z = 1, h = PULT.h - 78, vw = PULT.w - 20, ey = Math.max(0, H - h); if (LUPE.menu !== G.menu) { LUPE.menu = G.menu; LUPE.x = G.menu === 'map' ? 40 : Math.min(240, G.menu === 'notes' ? 215 : G.menu === 'album' ? 160 : 62); LUPE.y = 0; }
  LUPE.x = Math.max(0, Math.min(W - vw, LUPE.x)); LUPE.y = Math.max(0, Math.min(ey, LUPE.y)); const hh = Math.min(h, H), s = cv.width / W;
  cx.save(); cx.beginPath(); cx.roundRect(10, 14, vw, hh, 14); cx.clip(); cx.imageSmoothingQuality = 'high'; cx.drawImage(cv, LUPE.x * s, LUPE.y * s, vw * s, hh * s, 10, 14, vw, hh); cx.restore();
  cx.beginPath(); cx.roundRect(10, 14, vw, hh, 14); cx.lineWidth = 3; cx.strokeStyle = '#8ade4a'; cx.stroke();
  PULT.ziele.push({ key: 'lupe', lupe: true, x: 10, y: 14, w: vw, h: hh });
  for (const [v, x] of [[LUPE.x > 4, 24], [LUPE.x < W - vw - 4, PULT.w - 24]]) if (v) { const d = x < 99 ? -1 : 1, q = Math.sin(G.t * 0.006) * 3 * d; L(cx, [x - 5 * d + q, hh / 2 - 9, x + 5 * d + q, hh / 2, x - 5 * d + q, hh / 2 + 9], 8, '#190726'); L(cx, [x - 5 * d + q, hh / 2 - 9, x + 5 * d + q, hh / 2, x - 5 * d + q, hh / 2 + 9], 4, '#ffe066'); }
  pultKnopf(110, hh + 22, 260, 48, 'Zurück', 'gold', () => { Sound.sfx('click'); if (G.menu === 'album' && G.albumView != null) G.albumView = null; else onBack(); });
}
function pultRede(y) {   // im Vorspann steht der Satz noch einmal groß im Pult
  const sp = G.speech; if (!sp) return; const col = sp.a && sp.a.color || '#ffe9a8', px = 25; cx.font = `800 ${px}px "Galindo", sans-serif`;
  const l = wrap(sp.text, 440), h = l.length * 34, y0 = y - h; if (sp.a && sp.a.name) txt(cx, sp.a.name, 240, y0 - 14, '400 17px "Slackey", sans-serif', mix(col, '#ffffff', 0.35), 'center', 5, '#190726');
  l.forEach((t, i) => txt(cx, t, 240, y0 + 26 + i * 34, `800 ${px}px "Galindo", sans-serif`, mix(col, '#ffffff', 0.6), 'center', 6, '#190726'));
}
function pultInhalt() {
  if (lupeAn()) return pultLupe();
  const klick = (fn, b) => () => fn(b.x + b.w / 2, b.y + b.h / 2);
  if (G.menu) { const l = G.menuBtns.filter(b => b.label && !String(b.id).startsWith('ph_')).map(b => ({ label: b.label, off: b.off, key: 'm' + b.id, tinte: b.id === 'back' || b.id === 'close' ? 'gold' : null, los: klick(menuClick, b) })); if (l.length) pultListe(l); return; }
  if (G.screen === 'title') return pultListe(G.titleBtns.map(b => ({ label: b.label, big: b.big, key: 't' + b.id, los: klick(titleClick, b) })));
  if (G.screen === 'end') return G.endBtn ? pultListe([{ label: 'Zum Titelbild', big: true, los: klick(endClick, G.endBtn) }]) : null;
  if (G.screen === 'rock') {
    if (RK.phase === 'select') return pultListe([{ label: 'Leicht', los: () => beginRock('leicht') }, { label: 'Normal', los: () => beginRock('normal') }, { label: 'Schwer', los: () => beginRock('schwer') }, { label: 'Zurück', tinte: 'gold', los: endRock }]);
    if (RK.done) return pultListe([{ label: 'Nochmal', big: true, los: startRock }, { label: 'Zurück', los: endRock }]);
    ['pink', 'gruen', 'tuerkis'].forEach((f, i) => pultKnopf(14 + i * 154, 20, 144, Math.min(260, PULT.h - 100), ['◀', '▼', '▶'][i], f, () => rockHit(i), { key: 'r' + i, px: 44 })); return pultKnopf(150, PULT.h - 62, 180, 46, 'Aufhören', 'lila', endRock);
  }
  if (G.screen === 'toaster') { pultKnopf(40, 24, 400, Math.min(230, PULT.h - 110), TS.phase === 'done' ? 'Nochmal' : 'JETZT!', 'orange', () => { if (TS.phase === 'done') startToaster(); else toasterPress(); }, { px: 48, key: 'jetzt' }); return pultKnopf(150, PULT.h - 66, 180, 48, 'Zurück', 'lila', endToaster); }
  if (G.screen !== 'game' || !G.state) return;
  if (G.dialog) return pultListe(G.dialog.opts.map((o, i) => ({ label: o.text, key: 'd' + i, los: () => { const d = G.dialog; if (!d) return; G.dialog = null; Sound.sfx('click'); d.res(d.opts[i].id); } })));
  if (G.inIntro) { const y0 = Math.max(14, (PULT.h - 4 * 78) / 2); pultRede(Math.max(150, y0 + 40)); PULT.tief = Math.max(0, Math.min(PULT.h - 4 * 78 - 16, Math.max(170, y0 + 60)) - y0); try { return pultListe([{ label: 'Weiter', big: true, los: () => { if (G.speech) skipSpeech(); } }, { label: 'Tempo: ' + vorspulen() + '×', los: tempoWeiter }, { label: 'Szene überspringen', los: skipScene }, { label: 'Alles überspringen', los: () => { G.introAlles = true; skipScene(); } }]); } finally { PULT.tief = 0; } }
  pultSpiel();
}
function pultSpiel() {
  const d3 = typeof echt3dParkourAktiv === 'function' && echt3dParkourAktiv(), tu = '#190726', luft = Math.max(0, Math.min(26, (PULT.h - 392) / 4)); let y = 10 + luft * 0.5;
  // Aktionszeile: was gerade in Reichweite ist
  if (G.speech) pultKnopf(14, y, 452, 48, 'Weiter', 'gold', skipSpeech, { key: 'akt' });
  else if (G.first || G.verb) { pultKnopf(14, y, 330, 48, sentence(), 'pink', () => {}, { key: 'satz', px: 17 }); pultKnopf(354, y, 112, 48, 'Doch nicht', 'lila', onBack, { px: 15 }); }
  else {
    const h = d3 && !G.busy ? echt3dNaechsterHotspot() : null, k = h ? h.npc ? 'a:' + h.npc.id : 'o:' + h.id : null;
    if (k) { const v = h.npc ? 'talk' : defaultVerb(k) || 'look'; pultKnopf(14, y, 452, 48, `${T(VERB_LABEL[v])}: ${T(nameOf(k))}`, h.npc ? 'pink' : v === 'walk' ? 'gruen' : 'orange', () => { if (!G.busy) echt3dBenutzen(); }, { key: 'akt' }); }
    else { Tafel(cx, 14, y, 452, 48, 14, 'glas'); txt(cx, 'Tipp ins Bild oder lauf zu etwas hin', 240, y + 30, '800 15px "Galindo", sans-serif', '#a890d0', 'center'); }
  }
  y += 62 + luft;
  // Stick
  const sx = 98, sy = y + 82, st = echt3dVirtualStick, r = 68; cx.save(); if (!d3) cx.globalAlpha = 0.35;
  E(cx, sx + 2, sy + 5, r + 6, r + 6, 'rgba(12,3,24,0.6)', 0); E(cx, sx, sy, r + 6, r + 6, tu, 0); E(cx, sx, sy, r, r, grad(cx, 0, sy - r, 0, sy + r, [[0, '#24104a'], [1, '#43208a']]), 0);
  for (let i = 0; i < 4; i++) { cx.save(); cx.translate(sx, sy); cx.rotate(i * Math.PI / 2); cx.beginPath(); cx.moveTo(0, -r + 8); cx.lineTo(9, -r + 21); cx.lineTo(-9, -r + 21); cx.closePath(); cx.fillStyle = 'rgba(200,170,255,0.5)'; cx.fill(); cx.restore(); }
  const kx = sx + (st.aktiv ? st.x : 0) * 34, ky = sy + (st.aktiv ? st.y : 0) * 34; E(cx, kx + 2, ky + 5, 34, 34, 'rgba(12,3,24,0.55)', 0); E(cx, kx, ky, 34, 34, tu, 0); E(cx, kx, ky, 30, 30, grad(cx, 0, ky - 30, 0, ky + 30, st.aktiv ? [[0, '#fff08a'], [1, '#ff9d1c']] : [[0, '#9ae85a'], [1, '#2c8a34']]), 0); E(cx, kx - 6, ky - 12, 14, 7, 'rgba(255,255,255,0.45)', 0, -0.2); cx.restore();
  if (d3) PULT.ziele.push({ key: 'stick', stick: true, x: sx - 98, y: sy - 90, w: 206, h: 180, sx, sy });
  if (d3) {
    const pf = f => { L(cx, f, 9, tu); L(cx, f, 4.4, '#fffdf0'); };
    pultRund('sprung', 398, sy + 8, 50, 'gruen', () => { pf([-17, 3, 0, -15, 17, 3]); pf([0, -13, 0, 19]); }, '', () => echt3dPadSpringen(), () => { if (ECHT3D.mod && ECHT3D.mod.sprungLos) ECHT3D.mod.sprungLos(me()); });
    if (typeof KAMPF !== 'undefined' && KAMPF.an()) {
      pultRund('flitz', 290, sy + 38, 34, 'tuerkis', () => { pf([-13, -9, -2, 0, -13, 9]); pf([2, -9, 13, 0, 2, 9]); }, '', () => KAMPF.flitzen());
      if (KAMPF.hatGegner()) pultRund('toast', 300, sy - 46, 36, KAMPF.inGefahr() ? 'pink' : 'orange', () => { cx.rotate(-0.1); cx.scale(1.25, 1.25); toastBild(cx); }, '', () => KAMPF.wurf());
    }
  }
  y += 176 + luft;
  // Tasche und Gesichter
  const items = inv(), platz = (i, x, y0) => {
    const id = items[i], sel = id && G.first === 'i:' + id; cx.beginPath(); cx.roundRect(x, y0, 52, 54, 13); cx.fillStyle = sel ? 'rgba(255,224,102,0.28)' : 'rgba(8,2,20,0.5)'; cx.fill(); cx.lineWidth = sel ? 3 : 1.6; cx.strokeStyle = sel ? '#ffe066' : 'rgba(190,160,255,0.35)'; cx.stroke();
    if (!id) return; cx.save(); cx.translate(x + 26, y0 + 27 - (sel ? 3 : 0)); cx.scale(0.86, 0.86); ICON[id](cx); cx.restore(); PULT.ziele.push({ key: 'i' + id, x, y: y0, w: 52, h: 54, los: () => { if (!G.busy) itemClick(id, false); }, lang: () => { if (!G.busy) itemClick(id, true); } });
  };
  for (let i = 0; i < 4; i++) platz(i, 14 + i * 58, y);
  PLAYERS.forEach((id, i) => { const px = 296 + i * 69, py = y + 27, ist = id === curId(), ro = 24; klobrille(px, py, ro, ist, false, G.t, id); drawPortrait(cx, id, px, py, ro, ERA[HOME_ERA[id]].bg, G.t, !!(G.speech && G.speech.a && G.speech.a.id === id)); E(cx, px, py, ro, ro, null, 2.4, 0, tu); PULT.ziele.push({ key: 'p' + id, x: px - 32, y: py - 32, w: 64, h: 64, los: () => { if (!G.busy) portraitClick(id); } }); });
  y += 62; if (y + 54 < PULT.h) for (let i = 4; i < 12; i++) platz(i, 14 + (i - 4) * 57, y);
}
function pultMalen() {
  PULT.ziele.length = 0; const keep = cx; cx = pultCx;
  try {
    const s = PULT.k * PULT.dpr, h = PULT.h; cx.setTransform(s, 0, 0, s, 0, 0); cx.fillStyle = grad(cx, 0, 0, 0, h, [[0, '#3a1c74'], [0.5, '#261052'], [1, '#150730']]); cx.fillRect(0, 0, PULT.w, h);
    cx.strokeStyle = 'rgba(170,110,240,0.13)'; cx.lineWidth = 18; cx.beginPath(); for (let i = 0; i < 120; i++) { const t = i * 0.16, q = 8 + t * 21; cx.lineTo(240 + Math.cos(t) * q, h * 0.5 + Math.sin(t) * q * 0.9); } cx.stroke();
    for (let i = 0; i < 12; i++) atomStern(cx, (i * 131 + 30) % 480, (i * 97 + 50) % h, 7 + (i % 3) * 4, i % 2 ? 'rgba(126,230,120,0.2)' : 'rgba(255,214,90,0.18)', i);
    cx.fillStyle = '#190726'; cx.fillRect(0, 0, PULT.w, 6); cx.fillStyle = '#8ade4a'; cx.fillRect(0, 4, PULT.w, 2.5); pultInhalt();
  } catch (e) { if (!PULT.fehler) { PULT.fehler = 1; console.error('Pult', e); } } finally { cx = keep; }
}
const renderQuer = render;
render = function () {
  if (HK.an !== hochkantSoll() || (HK.an && (HK.breit !== hochkantBreit() || PULT.lupe !== lupeAn()))) { PULT.lupe = lupeAn(); resize(); }
  renderQuer(); if (HK.an && PULT.n++ % 2 === 0) pultMalen();
};

// ---------- Pult bedienen ----------
{
  const ort = e => { const r = pultCv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * PULT.w, y: (e.clientY - r.top) / r.height * PULT.h }; };
  const stick = (f, p) => { let x = (p.x - f.ziel.sx) / 46, y = (p.y - f.ziel.sy) / 46; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } echt3dVirtualStick = { x, y, aktiv: true }; };
  pultCv.addEventListener('contextmenu', e => e.preventDefault());
  pultCv.addEventListener('pointerdown', e => {
    e.preventDefault(); G.pointer = 'touch'; firstInteraction(); try { pultCv.setPointerCapture(e.pointerId); } catch (x) { /* egal */ }
    const p = ort(e), t = [...PULT.ziele].reverse().find(z => z.rund ? Math.hypot(p.x - z.x - z.w / 2, p.y - z.y - z.h / 2) <= z.rund : inRect(p.x, p.y, z, 3)); if (!t) return;
    const f = { ziel: t, x: p.x, y: p.y }; PULT.finger.set(e.pointerId, f); PULT.n = 0;
    if (t.stick) return stick(f, p);
    if (t.lupe) { f.lx = LUPE.x; f.ly = LUPE.y; return; }
    if (t.rund || /^r\d$|^jetzt$/.test(t.key)) { f.sofort = true; t.los(); }   // Action und Rhythmus zählen ab dem Antippen
    else if (t.lang) f.uhr = setTimeout(() => { f.sofort = true; if (navigator.vibrate) navigator.vibrate(25); t.lang(); }, 480);
  });
  pultCv.addEventListener('pointermove', e => { const f = PULT.finger.get(e.pointerId); if (!f) return; const p = ort(e); if (f.ziel.stick) stick(f, p); else if (f.ziel.lupe) { if (Math.hypot(p.x - f.x, p.y - f.y) > 8) f.zog = true; if (f.zog) { LUPE.x = f.lx - (p.x - f.x); LUPE.y = f.ly - (p.y - f.y); PULT.n = 0; } } });
  const los = (e, gilt) => {
    const f = PULT.finger.get(e.pointerId); if (!f) return; PULT.finger.delete(e.pointerId); clearTimeout(f.uhr); PULT.n = 0; const t = f.ziel, p = ort(e);
    if (t.stick) { echt3dVirtualStick = { x: 0, y: 0, aktiv: false }; return; }
    if (t.lupe) { if (gilt && !f.zog) { const x = p.x - 10 + LUPE.x, y = p.y - 14 + LUPE.y; G.mouse.x = x; G.mouse.y = y; menuClick(x, y); } return; }
    if (t.auf) t.auf(); if (gilt && !f.sofort && inRect(p.x, p.y, t, 14)) t.los();
  };
  pultCv.addEventListener('pointerup', e => los(e, true)); pultCv.addEventListener('pointercancel', e => los(e, false));
}
if (COARSE) G.pointer = 'touch';   // am Handy von Anfang an kein Mauszeiger
resize();
