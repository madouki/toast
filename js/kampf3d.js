'use strict';
// ============================================================
//  Tentakel-Toast – Action im Echtzeit-3D (Psychonauts-Gefühl)
//  Lilas „Fieslinge“ – kleine, schlecht gelaunte Ableger – hüpfen durch die Räume. Ein Gut-Toast an die Kuppe, ein
//  Sprung von oben oder ein Rempler macht sie nett: Sie werden rosa und tanzen fortan im Raum. Dazu Doppelsprung,
//  Toast-Gleitschirm und Flitzen. Die Physik der Spielfigur liegt in js/echt3d-szene.js, hier leben Gegner, Würfe,
//  Herzen (Toastscheiben) und Anzeige. js/echt3d-szene.js ruft KAMPF.bild() einmal pro 3D-Bild auf.
//  Wer nur klickt statt zu laufen, wird in Ruhe gelassen: Fieslinge greifen nur an, solange man direkt steuert.
// ============================================================
const KAMPF = (() => {
  // Raum -> [kleine Fieslinge, große Brocken, Spucker]
  const BESETZUNG = { lobby: [2, 0, 0], konferenz: [2, 0, 1], keller: [2, 0, 1], dachboden: [2, 0, 0], garten1776: [3, 1, 0], hafen: [1, 0, 1], fgarten: [2, 0, 1], landeplatz: [2, 1, 1], mars: [2, 1, 1], vorraum: [2, 0, 0], testkammer: [1, 1, 1], thron: [2, 0, 0] };
  const zahl = id => (BESETZUNG[id] || []).reduce((a, b) => a + b, 0);
  const GESAMT = Object.keys(BESETZUNG).reduce((n, id) => n + zahl(id), 0);
  const HP_MAX = 5, WURF_PAUSE = 300, FLITZ_PAUSE = 650, FLITZ_DAUER = 230, SCHONZEIT = 1400;
  const S = { hp: HP_MAX, schaden: -1e9, wurf: -1e9, flitz: -1e9, lenk: -1e9, hpT: -1e9, nettT: -1e9, gelernt: false, ko: false, stopp: -1e9, kombo: 0, komboT: -1e9, rausch: -1e9, gefahrT: -1e9 };
  let boss = null;   // laufender Bosskampf gegen Lila: { e, res, ko, raum }
  let A = null, vorlage = null, laedt = false, raum = null, uhr = 0, raumSeit = 0;
  const jetzt = () => performance.now();
  const maske = id => (G.state && G.state.flags['fies_' + id]) || 0;
  const bits = m => { let n = 0; for (m >>>= 0; m; m >>>= 1) n += m & 1; return n; };
  const nettZahl = () => Object.keys(BESETZUNG).reduce((n, id) => n + bits(maske(id)), 0);
  const offen = id => zahl(id) - bits(maske(id));
  const an = () => G.settings.kampf !== false;
  if (typeof ACH !== 'undefined') ACH.push({ id: 'fieslinge', name: 'Toastbotschafter', desc: 'Alle Fieslinge in allen drei Zeiten nett getoastet (Echtzeit-3D).' });

  // ---------- Modelle ----------
  function kontur(m, d = 0.004) { m.userData.outlineParameters = { thickness: d, color: A.INK, alpha: 1, visible: true }; return m; }
  function ohne(m) { m.userData.outlineParameters = { visible: false }; return m; }
  function toon(c, e = 0) { return kontur(new A.THREE.MeshToonMaterial({ color: c, emissive: e, gradientMap: A.GRAD })); }
  function modellLaden() {
    if (vorlage || laedt) return; laedt = true;
    A.modell('green').then(root => { vorlage = root; }, e => { console.error('Fiesling', e); }).finally(() => { laedt = false; });
  }
  const FARBEN = { fies: [0xb01848, 0x5a0828, 0xffb0a0], dick: [0x7a1420, 0x3a0610, 0xffa060], spuck: [0x4f8a1c, 0x24480a, 0xe8ff9a], boss: [0x8a35c8, 0x4a1478, 0xf0c8ff], nett: [0xff8ac8, 0xd84890, 0xffe4f4] };
  function faerben(g, art) {
    const [k, l, n] = FARBEN[art];
    if (g.userData.knaeck || g.userData.knaeckchen) { for (const [rolle, m] of g.userData.mats) if (rolle && KNAECK_FARBEN[art]) m.color.setHex(KNAECK_FARBEN[art]); } else for (const [rolle, m] of g.userData.mats) m.color.setHex(rolle === 'Lippe' ? l : rolle === 'Napf' ? n : rolle === 'Mund' ? 0x1a0418 : k);
    for (const b of g.userData.brauen) b.visible = art !== 'nett';
    for (const p of g.userData.pupillen) p.scale.setScalar(art === 'nett' ? 1.5 : 1);
  }
  function hut(typ, aera, s) {   // jede Zeit hat ihre eigene Mode
    const { THREE } = A, g = new THREE.Group();
    if (typ === 'boss') {
      const gold = toon(0xffc62e, 0x4a3000), rot = toon(0xe02850, 0x300008); const r = new THREE.Mesh(new THREE.CylinderGeometry(0.17 * s, 0.15 * s, 0.1 * s, 14, 1, true), gold); gold.side = THREE.DoubleSide; g.add(r);
      for (let i = 0; i < 6; i++) { const w = i / 6 * 6.283, z = new THREE.Mesh(new THREE.ConeGeometry(0.045 * s, 0.13 * s, 5), gold); z.position.set(Math.cos(w) * 0.165 * s, 0.1 * s, Math.sin(w) * 0.165 * s); g.add(z); const k = new THREE.Mesh(new THREE.SphereGeometry(0.022 * s, 8, 6), rot); k.position.set(Math.cos(w) * 0.165 * s, 0.17 * s, Math.sin(w) * 0.165 * s); g.add(k); }
    } else if (aera === 'past') {   // Dreispitz
      const f = toon(0x2a2438), b = toon(0xe8b830, 0x2a1c00); const krempe = new THREE.Mesh(new THREE.CylinderGeometry(0.27 * s, 0.2 * s, 0.07 * s, 3), f); krempe.rotation.y = Math.PI / 6; g.add(krempe);
      const kopf = new THREE.Mesh(new THREE.SphereGeometry(0.14 * s, 12, 8, 0, 6.3, 0, 1.6), f); g.add(kopf); const kok = new THREE.Mesh(new THREE.SphereGeometry(0.035 * s, 8, 6), b); kok.position.set(0.15 * s, 0.05 * s, 0.08 * s); g.add(kok);
    } else if (aera === 'future') {   // Antennenhelm
      const m = toon(0xb8c4e0), l = ohne(new THREE.MeshBasicMaterial({ color: typ === 'spuck' ? 0xb6ff3a : 0x50f0ff })); const h = new THREE.Mesh(new THREE.SphereGeometry(0.165 * s, 14, 8, 0, 6.3, 0, 1.5), m); g.add(h);
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.012 * s, 0.012 * s, 0.22 * s, 6), m); st.position.y = 0.25 * s; g.add(st); const k = new THREE.Mesh(new THREE.SphereGeometry(0.045 * s, 10, 8), l); k.position.y = 0.38 * s; g.add(k);
    } else {   // Partyhütchen
      const h = new THREE.Mesh(new THREE.ConeGeometry(0.13 * s, 0.3 * s, 14), toon(typ === 'spuck' ? 0xffd23a : 0x2ab8ff, 0x101820)); h.position.y = 0.13 * s; g.add(h);
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.05 * s, 8, 6), toon(0xff5a9a, 0x300818)); p.position.y = 0.3 * s; g.add(p);
    }
    return g;
  }
  // Mit den eigenen Helden kämpft die Baronin von Knäck selbst, ihre Fieslinge sind Knäckchen
  const eigenAn = () => !!(G.settings.eigene && G.settings.echt3d && A && A.eigen);
  const KNAECK_FARBEN = { fies: 0xe8a0a0, dick: 0xb87868, spuck: 0xb4d890, nett: 0xffe2c0 };
  function schattenKreis(r) { const { THREE } = A, s = new THREE.Mesh(new THREE.CircleGeometry(r, 20), ohne(new THREE.MeshBasicMaterial({ color: 0x140a20, transparent: true, opacity: 0.3, depthWrite: false }))); s.rotation.x = -Math.PI / 2; s.position.y = 0.012; s.renderOrder = 2; return s; }
  function alleMats(leib) { const m = new Map(); leib.traverse(o => { if (!o.isMesh) return; o.material = [].concat(o.material).map(x => { if (!m.has(x)) { const k = x.clone(); if (x.userData.outlineParameters) k.userData.outlineParameters = { ...x.userData.outlineParameters }; m.set(x, k); } return m.get(x); })[0]; }); return m; }
  let bossEigen = null;   // ein Bauplan für alle Kämpfe, damit der Speicher nicht mit jedem Versuch wächst
  function knaeckBoss() {
    const { THREE } = A, g = new THREE.Group(), innen = new THREE.Group(), leib = (bossEigen || (bossEigen = A.eigen('purple'))).clone(true), box = new THREE.Box3().setFromObject(leib), k = 2.75 / (box.max.y - box.min.y); leib.scale.setScalar(k); leib.position.y = -box.min.y * k;
    const mats = [...alleMats(leib).values()].filter(m => m.emissive).map(m => ['', m]), n = {}; leib.traverse(o => { if (o.name) n[o.name] = o; }); innen.add(leib); g.add(innen); const sch = schattenKreis(0.95); g.add(sch);
    g.userData = { innen, mats, brauen: [], pupillen: [], sch, keinKrumm: true, knaeck: n }; g.name = 'Figur_fiesling'; return g;
  }
  function knaeckTick(e, u) {   // Arme, Beine, Umhang und Lider der Riesin
    const n = u.knaeck, t = uhr * 0.001, zu = e.zu, setz = (k, x, y, z) => { if (n[k]) n[k].rotation.set(x, y, z); }; const s = (a, b) => u.pose ? (u.pose[a] = (u.pose[a] || 0) + (b - (u.pose[a] || 0)) * 0.18) : 0; u.pose = u.pose || {};
    let aR = 0.5, aL = 0.15, eR = 0.9, eL = 0.5, xR = 0.35, xL = 0.35, lid = 0.25; const w = Math.sin(t * 5);
    if (zu === 'anlauf' || zu === 'rufen' || zu === 'auftritt') { aR = 2.6 + 0.15 * w; eR = 0.35; xR = 0.35; aL = 0.4; eL = 1.3; }
    else if (zu === 'sturm') { aR = 1.45; eR = 0.05; xR = 0.05; aL = -0.7; eL = 0.3; }
    else if (zu === 'pusten') { aR = 0.6; aL = 1.7; eL = 1.1; xL = 0.1; }
    else if (zu === 'huepf') { aR = 1.9 + 0.5 * w; aL = 1.9 - 0.5 * w; xR = xL = 0.9; }
    else if (zu === 'baff') { aR = 0.1 + 0.1 * w; aL = 0.1 - 0.1 * w; eR = eL = 0.2; xR = xL = 0.25; lid = 0.75; }
    else if (zu === 'besiegt') { aR = 2.5 + 0.25 * w; aL = 2.5 - 0.25 * w; xR = xL = 0.5; eR = eL = 0.2; lid = 0; }
    setz('KR_SchulterR', -s('xR', xR), 0, s('aR', aR)); setz('KR_SchulterL', s('xL', xL), 0, s('aL', aL)); setz('KR_EllbogenR', 0, 0, s('eR', eR)); setz('KR_EllbogenL', 0, 0, s('eL', eL));
    const l = s('lid', lid); for (const k of ['RK_LidL', 'RK_LidR']) if (n[k]) { if (n[k].userData.r0 == null) n[k].userData.r0 = n[k].rotation.z; n[k].rotation.z = n[k].userData.r0 - l * 0.7; }
    const lauf = zu === 'sturm' ? Math.sin(t * 26) * 0.9 : e.z > 0 ? 0.6 : 0; for (const [k, v] of [['KR_HipR', 1], ['KR_HipL', -1]]) if (n[k]) n[k].rotation.z = lauf * (zu === 'sturm' ? v : 1);
    if (n.KR_Umhang) n.KR_Umhang.rotation.z = -0.05 - (zu === 'sturm' ? 0.55 : 0) - Math.max(-0.2, Math.min(0.5, -e.vz * 0.05)) + 0.04 * Math.sin(t * 3); if (n.KR_Head) n.KR_Head.rotation.x = zu === 'baff' ? 0.22 * w : 0.03 * w;
  }
  let knVorlage = null;
  function knaeckchen(typ, aera) {
    const { THREE } = A, dick = typ === 'dick', g = new THREE.Group(), innen = new THREE.Group(); if (!knVorlage) knVorlage = A.eigen('knaeckchen'); const leib = knVorlage.clone(true), s = dick ? 1.7 : typ === 'spuck' ? 1.1 : 0.95;
    leib.scale.set(s, s, s * (dick ? 1.25 : typ === 'spuck' ? 0.8 : 1)); innen.add(leib);
    const mats = []; for (const m of alleMats(leib).values()) if (m.emissive) mats.push([m.map ? 'Koerper' : '', m]);
    const weiss = toon(0xfff6e0, 0x3a3420), schwarz = ohne(new THREE.MeshBasicMaterial({ color: 0x1a0a18 })), braue = toon(0x5a2a18), brauen = [], pupillen = [], kopf = new THREE.Group(); kopf.position.set(0.08 * s, 0.73 * s, 0);
    for (const v of [-1, 1]) {
      const r = v < 0 ? 0.1 : 0.115, au = new THREE.Mesh(new THREE.SphereGeometry(r * s, 14, 12), weiss); au.scale.x = 0.7; au.position.z = v * 0.105 * s; kopf.add(au);
      const pu = new THREE.Mesh(new THREE.SphereGeometry(0.045 * s, 10, 8), schwarz); pu.position.set(0.055 * s, -0.01 * s, v * 0.085 * s); kopf.add(pu); pupillen.push(pu);
      const br = new THREE.Mesh(new THREE.CapsuleGeometry(0.022 * s, 0.15 * s, 4, 8), braue); br.position.set(0.075 * s, 0.1 * s, v * 0.1 * s); br.rotation.x = Math.PI / 2 - v * 0.5; kopf.add(br); brauen.push(br);
    }
    innen.add(kopf); const hu = hut(typ, aera, s); hu.position.set(0, 0.99 * s, -0.08 * s); hu.rotation.set(0.12, 0, 0.1); innen.add(hu); g.add(innen); const sch = schattenKreis(dick ? 0.6 : 0.32); g.add(sch);
    g.userData = { innen, mats, brauen, pupillen, sch, keinKrumm: true, knaeckchen: 1 }; g.name = 'Figur_fiesling'; return g;
  }
  function gegnerModell(typ, aera) {
    const dick = typ === 'dick' || typ === 'boss';
    if (eigenAn()) return typ === 'boss' ? knaeckBoss() : knaeckchen(typ, aera);
    const { THREE } = A, g = new THREE.Group(), innen = new THREE.Group(), leib = vorlage.clone(true), mats = [];
    const eigen = new Map();
    leib.traverse(o => {
      if (!o.isMesh) return;
      const name = String(o.material.name || '') + ' ' + String(o.name || ''); let m = eigen.get(o.material);
      if (!m) { m = kontur(new THREE.MeshToonMaterial({ gradientMap: A.GRAD })); eigen.set(o.material, m); mats.push([/Lippe/.test(name) ? 'Lippe' : /Mund|Schlitz/.test(name) ? 'Mund' : /Napf/.test(name) ? 'Napf' : 'Koerper', m]); }
      o.material = m; o.castShadow = true;
    });
    const box = new THREE.Box3().setFromObject(leib), h = Math.max(0.5, box.max.y - box.min.y), k = (typ === 'boss' ? 2.7 : dick ? 1.75 : typ === 'spuck' ? 1.1 : 0.95) / h;
    leib.scale.multiplyScalar(k); leib.position.y -= box.min.y * k; leib.rotation.y = 3.6;   // Mund und Saugnäpfe nach vorn (+x)
    innen.add(leib);
    // Augen und böse Brauen, damit man auf einen Blick sieht, wer schlecht gelaunt ist (+x ist vorn)
    const s = typ === 'boss' ? 2.6 : dick ? 1.7 : typ === 'spuck' ? 1.1 : 0.95, vorn = (box.max.x) * k, weiss = toon(0xfff6d8, 0x3a3420), schwarz = ohne(new THREE.MeshBasicMaterial({ color: 0x140418 })), braue = toon(0x2a0416);
    const brauen = [], pupillen = [], kopf = new THREE.Group(); kopf.position.set(vorn * 0.4, s * 0.83, 0);
    for (const v of [-1, 1]) {
      const auge = new THREE.Mesh(new THREE.SphereGeometry(0.1 * s, 12, 10), weiss); auge.position.set(0.02 * s, 0, v * 0.1 * s); kopf.add(auge);
      const pup = new THREE.Mesh(new THREE.SphereGeometry(0.045 * s, 10, 8), schwarz); pup.position.set(0.1 * s, -0.01 * s, v * 0.085 * s); kopf.add(pup); pupillen.push(pup);
      const br = new THREE.Mesh(new THREE.BoxGeometry(0.06 * s, 0.045 * s, 0.2 * s), braue); br.position.set(0.075 * s, 0.1 * s, v * 0.1 * s); br.rotation.x = -v * 0.5; kopf.add(br); brauen.push(br);
    }
    const hu = hut(typ, aera, s); hu.position.set(-0.05 * s, s * 1.02, 0); hu.rotation.set(0.12, 0, 0.14); innen.add(hu);
    innen.add(kopf); g.add(innen);
    const sch = new THREE.Mesh(new THREE.CircleGeometry(typ === 'boss' ? 0.95 : dick ? 0.6 : 0.32, 20), ohne(new THREE.MeshBasicMaterial({ color: 0x140a20, transparent: true, opacity: 0.3, depthWrite: false })));
    sch.rotation.x = -Math.PI / 2; sch.position.y = 0.012; sch.renderOrder = 2; g.add(sch);
    g.userData = { innen, mats, brauen, pupillen, sch, keinKrumm: true }; g.name = 'Figur_fiesling';   // „Figur_“: die Raumlogik lässt solche Teile in Ruhe
    return g;
  }
  function toastForm(gr, farbe, rinde) {
    const { THREE } = A, w = 0.42 * gr, h = 0.4 * gr, sh = new THREE.Shape();
    sh.moveTo(-w / 2, -h / 2); sh.lineTo(w / 2, -h / 2); sh.lineTo(w / 2, h * 0.16);
    sh.bezierCurveTo(w / 2 + 0.08 * gr, h * 0.5, w * 0.26, h * 0.64, 0, h * 0.56); sh.bezierCurveTo(-w * 0.26, h * 0.64, -w / 2 - 0.08 * gr, h * 0.5, -w / 2, h * 0.16); sh.lineTo(-w / 2, -h / 2);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.07 * gr, bevelEnabled: true, bevelThickness: 0.02 * gr, bevelSize: 0.02 * gr, bevelSegments: 2, curveSegments: 8 }); geo.center();
    return new THREE.Mesh(geo, [toon(farbe, 0x3a2408), toon(rinde, 0x2a1000)]);
  }

  // ---------- Raum bestücken ----------
  function frei(R, id, x, y, rand = 0.3) {
    if (R.innen) { const I = R.innen, m = 0.5 + rand; if (x < I.x0 + m || x > I.x1 - m || -y < I.z0 + m || -y > I.z1 - m) return false; }
    else { const g = A.spiel(id, [x, y, 0]); if (!g) return false; const c = clampWalk(ROOMS[id], g[0], g[1]); if (Math.hypot(c[0] - g[0], c[1] - g[1]) > 3) return false; }
    return !A.sperrt(R, x, y, 0) && !A.loch(id, x, y);
  }
  function bestuecken(R, id, q) {
    const K = { liste: [], wuerfe: [], baelle: [], woerter: [], ringe: [], splitter: [], t0: uhr }, [klein, dick, spuck] = BESETZUNG[id], m = maske(id);
    let s = 17; for (const ch of id) s = (s * 31 + ch.charCodeAt(0)) % 9973;
    const zufall = () => (s = (s * 1103 + 12345) % 65536) / 65536;
    const kandidat = () => {
      if (R.innen) { const I = R.innen; return [I.x0 + 1 + zufall() * (I.x1 - I.x0 - 2), -(I.z0 + 1 + zufall() * (I.z1 - I.z0 - 2))]; }
      const [gx, gy] = clampWalk(ROOMS[id], 60 + zufall() * 840, 330 + zufall() * 100), w = A.welt(id, gx, gy); return w ? [w[0], w[1]] : [0, 6];
    };
    for (let i = 0; i < klein + dick + spuck; i++) {
      let ort = null, best = -1;
      for (let v = 0; v < 90; v++) {   // möglichst weit weg von Ankunft und Kollegen, aber sicher auf freiem Boden
        const c = kandidat(); if (!frei(R, id, c[0], c[1], i >= klein && i < klein + dick ? 0.6 : 0.3)) continue;
        const d = Math.min(Math.hypot(c[0] - q[0], c[1] - q[1]) * 0.8, ...K.liste.map(e => Math.hypot(c[0] - e.x, c[1] - e.y)), 5);
        if (d > best) { best = d; ort = c; }
      }
      if (!ort) continue;
      dazu(R, K, id, i < klein ? 'fies' : i < klein + dick ? 'dick' : 'spuck', ort[0], ort[1], i, !!((m >>> i) & 1), zufall);
    }
    const sp = new A.THREE.InstancedMesh(new A.THREE.BoxGeometry(0.07, 0.07, 0.07), toon(0xf2b448, 0x4a2a00), 48); sp.frustumCulled = false; sp.name = 'Figur_splitter'; R.scene.add(sp); K.sp = sp;
    const pf = new A.THREE.Mesh(new A.THREE.ConeGeometry(0.11, 0.2, 4), toon(0xffe066, 0x8a6a00)); pf.rotation.x = Math.PI; pf.visible = false; pf.name = 'Figur_pfeil'; R.scene.add(pf); K.pfeil = pf;
    R.kampf = K;
  }
  const LEBEN = { fies: 2, dick: 6, spuck: 3, boss: 60 };
  function dazu(R, K, id, typ, x, y, i, nett, zufall = Math.random) {
    const g = gegnerModell(typ, (ROOMS[id] || {}).era); faerben(g, nett ? 'nett' : typ); R.scene.add(g);
    const e = { i, g, typ, dick: typ === 'dick' || typ === 'boss', x, y, hx: x, hy: y, z: 0, vz: 0, vx: 0, vy: 0, yaw: zufall() * 6, hp: LEBEN[typ], zu: nett ? 'nett' : 'ruhe', t: uhr + zufall() * 900, ph: zufall() * 6, blitz: 0, ziel: null };
    K.liste.push(e); return e;
  }
  // Comic-Wörter: platzen am Ort des Geschehens auf wie in einem Zeichentrickfilm
  const wortBild = new Map();
  function wort(R, K, text, x, y, z, farbe = '#ffe14a', gr = 1) {
    const klein = KNACK.includes(text), nah = K.woerter.filter(w => Math.hypot(w.x - x, w.y - y) < 1.5);   // nie zwei Wörter übereinander
    if (klein && nah.some(w => jetzt() - w.t < (w.klein ? 260 : 700))) return;
    for (const w of nah) { R.scene.remove(w.s); w.s.material.dispose(); K.woerter.splice(K.woerter.indexOf(w), 1); }
    const { THREE } = A, key = text + farbe; let tex = wortBild.get(key);
    if (!tex) {
      const c = document.createElement('canvas'); c.width = 320; c.height = 200; const q = c.getContext('2d'); q.translate(160, 100);
      q.beginPath(); for (let i = 0; i < 26; i++) { const w = i / 26 * 6.283, r = i % 2 ? 0.7 : 0.94 + ((i * 37) % 11) / 110; q.lineTo(Math.cos(w) * 150 * r, Math.sin(w) * 92 * r); } q.closePath();
      q.lineJoin = 'round'; q.fillStyle = farbe; q.strokeStyle = '#1b1020'; q.lineWidth = 12; q.stroke(); q.fill(); q.rotate(-0.1);
      let fs = 62; do { q.font = `900 ${fs}px "Slackey", "Galindo", Impact, sans-serif`; fs -= 3; } while (q.measureText(text).width > 215 && fs > 20);
      q.textAlign = 'center'; q.textBaseline = 'middle'; q.lineWidth = 17; q.strokeStyle = '#1b1020'; q.strokeText(text, 0, 4); q.fillStyle = '#fffdf2'; q.fillText(text, 0, 4);
      tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; wortBild.set(key, tex);
    }
    if (K.woerter.length > 3) { const w = K.woerter.shift(); R.scene.remove(w.s); w.s.material.dispose(); }
    const s = new THREE.Sprite(ohne(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }))); s.name = 'Figur_wort'; s.renderOrder = 60; s.position.copy(A.bl(x, y, z)); R.scene.add(s);
    K.woerter.push({ s, x, y, z, t: jetzt(), gr, klein, dreh: (Math.random() - 0.5) * 0.3 });
  }
  const KNACK = ['KNUSPER!', 'TOAST!', 'KRACK!', 'MAMPF!'], RUMS = ['RUMMS!', 'WUMMS!'], stoppen = ms => { const n = jetzt(); if (ms < 100 && n - S.stopp < 260) return; S.stopp = n + ms; };   // kurzer Standbild-Moment, nie im Dauerfeuer
  function kombo(R, K, e) {   // Treffer in Folge: ab sechs beginnt der Toast-Rausch (Dreifachwurf)
    const n = jetzt(); S.kombo = n - S.komboT < 2600 ? S.kombo + 1 : 1; S.komboT = n; Sound.sfx('kombo' + Math.min(5, S.kombo - 1));
    if (S.kombo === 6 && n > S.rausch) { S.rausch = n + 7000; Sound.sfx('rausch'); wort(R, K, 'TOAST-RAUSCH!', e.x, e.y, e.z + 1.9, '#ff3d88', 1.25); }
  }
  function splittern(K, x, y, z, n, kraft = 1) {
    for (let i = 0; i < n; i++) { if (K.splitter.length >= 48) K.splitter.shift(); const w = Math.random() * 6.28, v = (1 + Math.random() * 2) * kraft; K.splitter.push({ x, y, z, vx: Math.cos(w) * v, vy: Math.sin(w) * v, vz: 2 + Math.random() * 2.5, t: 0, r: Math.random() * 6 }); }
  }

  // ---------- Gegner ----------
  const boese = e => e.zu !== 'nett';
  function nettWerden(R, K, e, id) {
    e.zu = 'nett'; e.t = uhr; e.vz = 4.2; e.jubel = uhr; S.nettT = jetzt();
    faerben(e.g, 'nett'); Sound.sfx('fiesNett', panX(me().x)); splittern(K, e.x, e.y, 0.8, e.dick ? 18 : 8); wort(R, K, e.dick ? 'KNUDDEL!' : 'NETT!', e.x, e.y, e.dick ? 2.2 : 1.5, '#ff5fb0', e.dick ? 1.4 : 1); stoppen(90);
    if (e.i < 0) return;   // herbeigerufene Helfer zählen nicht
    G.state.flags['fies_' + id] = maske(id) | (1 << e.i);
    if (S.hp < HP_MAX) { S.hp = Math.min(HP_MAX, S.hp + (e.dick ? 3 : 1)); S.hpT = jetzt(); }
    if (nettZahl() >= GESAMT) { unlock('fieslinge'); note(`Alle ${GESAMT} Fieslinge sind nett. Lila hat keine Freunde mehr – die haben jetzt alle dich.`); }
    else if (!offen(id)) { note(`Raum befriedet! ${nettZahl()} von ${GESAMT} Fieslingen sind jetzt nett.`); Sound.sfx('befreit'); }
    if (!G.busy) save();
  }
  function treffer(R, K, e, id, n, dx, dy, wucht = 3.2) {
    if (!boese(e)) return false;
    if (e.typ === 'boss') { if (e.zu === 'auftritt' || e.zu === 'rufen') return true; if (e.zu === 'baff') n *= 1.6;
      for (const g of [0.66, 0.33]) if (e.hp > e.max * g && e.hp - n <= e.max * g) { e.hp = e.max * g; n = 0; if (e.zu === 'baff') e.zu = 'waehlen'; }   // jede Phase kommt einmal dran
    }
    e.hp -= n; stoppen(e.dick ? 45 : 60); kombo(R, K, e); e.blitz = uhr; e.hitT = uhr; const l = Math.hypot(dx, dy) || 1, k = e.dick ? 0.35 : 1;
    e.vx = dx / l * wucht * k; e.vy = dy / l * wucht * k; Sound.sfx('knusper', panX(me().x)); splittern(K, e.x, e.y, e.dick ? 1.2 : 0.7, 6);
    if (S.kombo % 2 === 1 || e.hp <= 0) wort(R, K, pick(KNACK), e.x + (Math.random() - 0.5) * 0.4, e.y, e.z + (e.typ === 'boss' ? 2.4 : e.dick ? 1.7 : 1.15));
    if (e.typ === 'boss') { if (e.hp <= 0) bossSieg(R, K, e, id); return true; }
    if (e.hp <= 0) { nettWerden(R, K, e, id); return true; }
    if (!e.dick) { e.zu = 'baff'; e.t = uhr + 650; e.vz = Math.max(e.vz, 2.4); } else if (e.zu === 'ruhe') alarm(e);
    return true;
  }
  function alarm(e) { e.zu = 'huh'; e.t = uhr + 420; e.vz = 3.4; Sound.sfx('fiesHuh'); lehren(); }
  function lehren() {
    if (S.gelernt || (G.state && G.state.flags.fiesGelernt)) return; S.gelernt = true; if (G.state) G.state.flags.fiesGelernt = 1;
    note(G.pointer === 'touch' || COARSE ? (HK.an ? 'Fiesling! Wirf Toast, flitz ihn um oder spring ihm auf den Kopf' : 'Fiesling! TOAST werfen, FLITZ rempelt – oder auf den Kopf springen')
      : G.pointer === 'pad' ? 'Fiesling! RT: Toast werfen · LT: rempeln · oder auf den Kopf springen'
        : 'Fiesling! Q/Klick: Toast werfen · Umschalt: rempeln · oder auf den Kopf springen');
    G.note.until = G.t + 6500;
  }
  function autsch(a, dx, dy) {
    const n = jetzt(); if (n - S.schaden < SCHONZEIT || n - S.flitz < FLITZ_DAUER + 60 || S.ko) return;
    S.schaden = n; S.hp--; S.hpT = n; const l = Math.hypot(dx, dy) || 1;
    a._gelenkt = true; a._v3d = { x: dx / l * 7, z: -dy / l * 7 };
    if (!a._vz3d) { a._vz3d = 3.6; a._z3d = Math.max(a._z3d || 0, 0.0002); }
    Sound.sfx('aua'); stoppen(80); S.kombo = 0; shake(220, 5); rumble(200, 0.6, 0.7); if (G.pointer === 'touch' && navigator.vibrate) navigator.vibrate(40);
    if (typeof mimikStart === 'function') mimikStart(a, 'schreck');
    if (S.hp <= 0) umgehauen(a);
  }
  const KO_SPRUCH = ['Filmriss! Dr. Fred hat dich mit Riechsalz zurückgeholt. Es war Senf.', 'Ausgetoastet! Einmal schütteln, weiter geht’s.', 'Das zählt nicht, sagt die Schiedsrichter-Katze. Nochmal!'];
  async function umgehauen(a) {   // kein Fortschritt geht verloren: zurück an den Eingang, volle Scheiben
    if (S.ko) return; S.ko = true; G.busy++; Sound.sfx('umkippen');
    try {
      if (a._res) { const f = a._res; a._res = null; f(false); }
      await wait(700); await fadeTo(1, 260);
      const an = a._ankunft && a._ankunft.room === a.room ? a._ankunft : null;
      if (an) { a.x = an.x; a.y = an.y; an.weg = false; }
      a._z3d = 0; a._vz3d = 0; a._v3d = null; a._gelenkt = false; a.walking = false; a._frei3d = null; S.hp = HP_MAX;
      const R = A && A.raum(a.room); if (R && R.kampf) { R.kampf.wuerfe.forEach(w => R.scene.remove(w.g)); R.kampf.wuerfe = []; R.kampf.baelle.forEach(w => R.scene.remove(w.g)); R.kampf.baelle = []; for (const e of R.kampf.liste) if (boese(e) && e.typ !== 'boss') { e.x = e.hx; e.y = e.hy; e.z = e.vz = e.vx = e.vy = 0; e.zu = 'ruhe'; e.t = uhr + 1500; } }
      raumSeit = uhr; await fadeTo(0, 320); if (boss) bossNachKo(); else note(pick(KO_SPRUCH));
    } catch (e) { console.error(e); G.fade = 0; } finally { G.busy--; S.ko = false; }
  }
  function schritt(R, id, e, dx, dy) {   // schieben mit Kollision, an Kanten entlang
    const rand = e.dick ? 0.35 : 0.05;
    if (frei(R, id, e.x + dx, e.y + dy, rand)) { e.x += dx; e.y += dy; return true; }
    if (frei(R, id, e.x + dx, e.y, rand)) { e.x += dx; return true; }
    if (frei(R, id, e.x, e.y + dy, rand)) { e.y += dy; return true; }
    return false;
  }
  function gegnerTick(R, K, e, id, a, q, sek, scharf) {
    const px = q[0] - e.x, py = q[1] - e.y, d = Math.hypot(px, py) || 0.01, boden = e.z <= 0; let riese = 0;
    if (Math.abs(e.vx) + Math.abs(e.vy) > 0.05) { schritt(R, id, e, e.vx * sek, e.vy * sek); const b = Math.exp(-sek * 5); e.vx *= b; e.vy *= b; }
    if (e.z > 0 || e.vz > 0) { e.vz -= 16 * sek; e.z += e.vz * sek; if (e.z <= 0) { e.z = 0; e.vz = 0; e.platsch = uhr; if (e.zu === 'stampf') aufprall(R, K, e, a, q); } }
    let blick = null;
    if (e.typ === 'boss') { blick = bossTick(R, K, e, id, a, q, sek, px, py, d); riese = 1; }
    const huepf = (rx, ry, tempo, h) => {   // Tentakel laufen nicht, sie hüpfen
      const l = Math.hypot(rx, ry) || 1; blick = Math.atan2(ry, rx);
      if (boden && uhr > (e.naechst || 0)) { e.vz = h; e.naechst = uhr + (e.dick ? 620 : 430); }
      if (e.z > 0 && !schritt(R, id, e, rx / l * tempo * sek, ry / l * tempo * sek)) e.ziel = null;
    };
    if (!riese) switch (e.zu) {
      case 'nett':
        if (boden && uhr > (e.naechst || 0)) { e.vz = 1.6 + (d < 3 ? 1.2 : 0); e.naechst = uhr + 700 + (e.i * 137) % 400; }
        if (d < 6) blick = Math.atan2(py, px);
        break;
      case 'ruhe':
        if (scharf && d < (e.dick ? 5.2 : 5.8) && uhr > e.t && uhr - raumSeit > 1600) { alarm(e); break; }
        if (!e.ziel || Math.hypot(e.ziel[0] - e.x, e.ziel[1] - e.y) < 0.4) { if (uhr > e.t) { const w = Math.random() * 6.28, r = 0.6 + Math.random() * 1.6; e.ziel = [e.hx + Math.cos(w) * r, e.hy + Math.sin(w) * r]; e.t = uhr + 1200 + Math.random() * 2200; } }
        else huepf(e.ziel[0] - e.x, e.ziel[1] - e.y, 1.5, 1.7);
        break;
      case 'huh': blick = Math.atan2(py, px); if (uhr > e.t) e.zu = 'jagd'; break;
      case 'baff': if (uhr > e.t) e.zu = 'jagd'; break;
      case 'jagd':
        if (e.typ === 'spuck' && scharf && d < 9.5) {   // Abstand halten und Glibber spucken
          if (d < 3 && boden) huepf(-px, -py, 2.6, 2.2); else if (d > 6.5) huepf(px, py, 2.4, 2.2); else { blick = Math.atan2(py, px); if (boden && uhr > (e.naechst || 0) && Math.random() < 0.02) { e.vz = 1.6; e.naechst = uhr + 500; } }
          if (uhr > (e.spuckT || 0) && boden) { e.zu = 'laden'; e.t = uhr + 620; Sound.sfx('fiesAus', panX(a.x)); }
          break;
        }
        if (!scharf || d > 9) { e.zu = 'ruhe'; e.ziel = [e.hx, e.hy]; e.t = uhr + 800; break; }
        if (d < (e.dick ? 2.9 : 1.75) && boden) {
          if (K.liste.some(o => o !== e && (o.zu === 'ausholen' || o.zu === 'biss' || o.zu === 'stampf'))) { blick = Math.atan2(py, px); break; }   // fair bleiben: immer nur einer greift an
          e.zu = 'ausholen'; e.t = uhr + (e.dick ? 700 : 480); Sound.sfx('fiesAus');
        } else huepf(px, py, e.dick ? 2.0 : 2.9, e.dick ? 2.4 : 2.2);
        break;
      case 'ausholen':
        if (uhr < e.t - 160) blick = Math.atan2(py, px);   // letzter Moment: Richtung steht fest, man kann ausweichen
        if (uhr > e.t) { if (e.dick) { e.zu = 'stampf'; e.vz = 6.4; e.vx = px * 0.5; e.vy = py * 0.5; Sound.sfx('boing'); } else { e.zu = 'biss'; e.t = uhr + 340; e.vz = 2.2; Sound.sfx('fiesBiss'); } }
        break;
      case 'laden':
        blick = Math.atan2(py, px);
        if (uhr > e.t) { e.zu = 'jagd'; e.spuckT = uhr + 2300 + Math.random() * 900; e.vz = 1.4; spucken(R, K, e, a, q, 0); }
        break;
      case 'biss':
        schritt(R, id, e, Math.cos(e.yaw) * 6 * sek, Math.sin(e.yaw) * 6 * sek);
        if (d < 0.75 && Math.abs((a._z3d || 0) - e.z) < 0.8) autsch(a, px, py);
        if (uhr > e.t) { e.zu = 'pause'; e.t = uhr + 850; }
        break;
      case 'pause': if (uhr > e.t) e.zu = 'jagd'; break;   // nach dem Angriff kurz offen
      case 'stampf': break;
    }
    if (blick != null) { const dr = Math.atan2(Math.sin(blick - e.yaw), Math.cos(blick - e.yaw)); e.yaw += dr * Math.min(1, sek * 9); }
    if (boese(e) && !S.ko) {
      const hoch = (a._z3d || 0) - e.z, kopf = e.typ === 'boss' ? 1.7 : e.dick ? 1.35 : 0.72;
      if ((a._vz3d || 0) < -0.5 && d < (e.typ === 'boss' ? 1.25 : e.dick ? 0.95 : 0.7) && hoch > kopf * 0.55 && hoch < kopf + 0.75) {   // Kopfnuss von oben: Bounce
        a._vz3d = 7.4; a._doppelt3d = false; a._jumpT3d = jetzt(); e.platsch = uhr; Sound.sfx('boing'); wort(R, K, 'BOING!', e.x, e.y, e.z + kopf + 0.7, '#6ae8ff'); rumble(90, 0.3, 0.4);
        treffer(R, K, e, id, e.typ === 'boss' ? 2 : e.dick ? (e.zu === 'pause' ? 3 : 1) : 2, px * -1, py * -1, 1);
      } else if (jetzt() - S.flitz < FLITZ_DAUER + 40 && d < (e.dick ? 1.1 : 0.85) && Math.abs(hoch) < 1 && uhr - (e.hitT || -999) > 350) { Sound.sfx('rempel'); treffer(R, K, e, id, 1, -px, -py, 6.5); rumble(110, 0.5, 0.4); }
    }
    if (e.dick) {   // steht ein Großer zwischen Kamera und Spieler, wird er durchscheinend
      const c = A.kamera(R); let w = 1;
      if (c) { const cx3 = c.position.x, cy3 = -c.position.z, lx = q[0] - cx3, ly = q[1] - cy3, l2 = lx * lx + ly * ly || 1, k = ((e.x - cx3) * lx + (e.y - cy3) * ly) / l2; if (k > -0.1 && k < 0.92 && Math.hypot(cx3 + lx * k - e.x, cy3 + ly * k - e.y) < (e.typ === 'boss' ? 1.5 : 1)) w = 0.25; }
      e.klar = (e.klar == null ? 1 : e.klar) + (w - (e.klar == null ? 1 : e.klar)) * 0.18; const durch = e.klar < 0.96;
      if (durch || e.durch) { e.durch = durch; e.g.traverse(o => { if (o.isMesh && o !== e.g.userData.sch) for (const m of [].concat(o.material)) { if (m.transparent !== durch) { m.transparent = durch; m.needsUpdate = true; } m.opacity = durch ? e.klar : 1; if (m.userData.outlineParameters) m.userData.outlineParameters.alpha = durch ? e.klar : 1; } }); }
    }
    // ---------- Bild ----------
    if (e.g.userData.knaeck) knaeckTick(e, e.g.userData);
    const u = e.g.userData, pl = e.platsch ? Math.min(1, (uhr - e.platsch) / 300) : 1; let sy = 1, kipp = 0, wackel = 0;
    if (pl < 1) sy *= 1 - 0.32 * Math.exp(-pl * 4) * Math.cos(pl * 12);
    if (e.z > 0) sy *= 1 + Math.max(-0.12, Math.min(0.22, e.vz * 0.05));
    if (e.zu === 'ausholen') { const k = 1 - Math.max(0, (e.t - uhr) / (e.dick ? 700 : 480)); sy *= 1 - 0.32 * k; kipp = 0.35 * k; wackel = Math.sin(uhr * 0.07) * 0.03 * k; }
    if (e.zu === 'biss' || e.zu === 'sturm') { kipp = e.zu === 'sturm' ? -0.5 : -0.75; sy *= 1.15; }
    if (e.zu === 'laden' || e.zu === 'pusten') { const k = Math.min(1, 1 - Math.max(0, e.t - uhr) / 620); sy *= 1 + 0.18 * k; kipp = 0.3 * k; }
    if (e.zu === 'anlauf') { sy *= 0.75; kipp = 0.4; wackel = Math.sin(uhr * 0.08) * 0.05; }
    if (e.zu === 'baff' || (e.zu === 'pause' && e.dick)) wackel = Math.sin(uhr * 0.018) * 0.18;
    if (e.zu === 'nett') wackel = Math.sin(uhr * 0.005 + e.ph) * 0.16;
    sy *= 1 + Math.sin(uhr * 0.004 + e.ph) * 0.025;
    const p = A.bl(e.x, e.y, 0); e.g.position.copy(p); u.innen.position.y = e.z; const sx = 1 / Math.sqrt(sy);
    u.innen.scale.set(sx, sy, sx); u.innen.rotation.set(wackel, e.yaw, kipp, 'YXZ'); u.sch.scale.setScalar(1 / (1 + e.z * 0.5));
    const hell = uhr - e.blitz < 110 && e.blitz ? 0xffffff : (e.zu === 'ausholen' || e.zu === 'anlauf') && Math.sin(uhr * 0.03) > 0 ? 0x902000 : (e.zu === 'laden' || e.zu === 'pusten') && Math.sin(uhr * 0.03) > 0 ? 0x3a7000 : 0;
    if (u.hell !== hell) { u.hell = hell; for (const [, m] of u.mats) m.emissive.setHex(hell); }
  }
  function aufprall(R, K, e, a, q) {   // Brocken landet: Druckwelle am Boden, über die man springen muss
    e.zu = 'pause'; e.t = uhr + 1900; Sound.sfx('stampf'); wort(R, K, pick(RUMS), e.x, e.y, 1.0, '#ffa040', 1.3); shake(260, 6); rumble(220, 0.8, 0.6); splittern(K, e.x, e.y, 0.1, 10, 1.6); ring(R, K, e.x, e.y);
  }
  function ring(R, K, x, y) {
    const { THREE } = A, m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.09, 6, 40), ohne(new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.9, depthWrite: false })));
    m.rotation.x = -Math.PI / 2; m.name = 'Figur_ring'; m.position.copy(A.bl(x, y, 0.1)); R.scene.add(m); K.ringe.push({ m, x, y, r: 0.4, traf: false });
  }

  // ---------- Glibberkugeln der Spucker (und von Lila) ----------
  function spucken(R, K, e, a, q, ab) {
    const { THREE } = A, w = Math.atan2(q[1] - e.y, q[0] - e.x) + ab, hoehe = e.typ === 'boss' ? 1.7 : 0.8, d = Math.min(9, Math.hypot(q[0] - e.x, q[1] - e.y)), tempo = e.typ === 'boss' ? 6.6 : 5.6, zeit = Math.max(0.35, d / tempo);
    const g = new THREE.Mesh(new THREE.SphereGeometry(e.typ === 'boss' ? 0.24 : 0.17, 12, 10), toon(e.typ === 'boss' ? 0xb050ff : 0x9cf030, e.typ === 'boss' ? 0x401070 : 0x305a08)); g.name = 'Figur_ball'; R.scene.add(g);
    K.baelle.push({ g, x: e.x + Math.cos(w) * 0.5, y: e.y + Math.sin(w) * 0.5, z: e.z + hoehe, vx: Math.cos(w) * tempo, vy: Math.sin(w) * tempo, vz: (0.75 - hoehe) / zeit + 3.2 * zeit, t: 0, von: e, retour: false });
    Sound.sfx('spuck', panX(a.x));
  }
  function baelleTick(R, K, id, a, q, sek) {
    K.baelle = K.baelle.filter(b => {
      b.t += sek; const e = b.von;
      if (b.retour && boese(e)) { const dx = e.x - b.x, dy = e.y - b.y, d = Math.hypot(dx, dy) || 1; b.vx = dx / d * 13; b.vy = dy / d * 13; b.vz = ((e.dick ? 1.3 : 0.6) + e.z - b.z) * 6; } else b.vz -= 6.4 * sek;
      b.x += b.vx * sek; b.y += b.vy * sek; b.z += b.vz * sek;
      let weg = b.t > 4 || b.z < 0.08 || (R.innen && (b.x < R.innen.x0 || b.x > R.innen.x1 || -b.y < R.innen.z0 || -b.y > R.innen.z1)) || (b.t > 0.15 && A.kiste(R, b.x, b.y, b.z));
      const dp = Math.hypot(q[0] - b.x, q[1] - b.y), hz = b.z - (a._z3d || 0);
      const zurueck = () => { b.retour = true; b.t = 0; Sound.sfx('retour'); wort(R, K, 'RETOUR!', b.x, b.y, b.z + 0.7, '#6ae8ff'); stoppen(70); };
      if (!weg && !b.retour) {
        if (dp < 1.1 && jetzt() - S.flitz < FLITZ_DAUER + 60) zurueck();   // anrempeln schleudert die Kugel zurück
        else if (K.wuerfe.some(w => { const n = Math.hypot(w.x - b.x, w.y - b.y, w.z - b.z) < 0.5; if (n) w.t = 9; return n; })) zurueck();   // ein gut gezielter Toast auch
        else if (dp < 0.45 && hz > -0.1 && hz < 1.7) { autsch(a, b.vx, b.vy); weg = true; }
      } else if (b.retour && boese(e) && Math.hypot(e.x - b.x, e.y - b.y) < (e.dick ? 0.9 : 0.6)) { treffer(R, K, e, id, 2, b.vx, b.vy, 5); weg = true; }
      if (weg) { Sound.sfx('platsch'); splittern(K, b.x, b.y, Math.max(0.1, b.z), 4, 0.6); R.scene.remove(b.g); b.g.geometry.dispose(); b.g.material.dispose(); return false; }
      const w = 1 + Math.sin(b.t * 30) * 0.12; b.g.position.copy(A.bl(b.x, b.y, b.z)); b.g.scale.set(w, 2 - w, w); return true;
    });
  }

  // ---------- Bosskampf: Lila dreht durch, bevor er den Toast nimmt ----------
  const bossMoeglich = () => an() && !!A && echt3dAktiv() && !G.fast && !G.skipAll && viewRoomId() === 'thron' && !!(A.raum('thron') && A.raum('thron').kampf) && !!bossVorlage && !!(me()._pos3d);
  let bossVorlage = null, bossLaedt = false;
  function bossLaden() { if (bossVorlage || bossLaedt) return; bossLaedt = true; A.modell('purple').then(r => { bossVorlage = r; }, e => console.error('Boss', e)).finally(() => { bossLaedt = false; }); }
  function bossStart() {
    const R = A.raum('thron'), K = R.kampf, I = R.innen; const alt = vorlage; vorlage = bossVorlage; let e;
    try { let x = (I.x0 + I.x1) / 2, y = -(I.z0 * 0.78 + I.z1 * 0.22); for (let v = 0; v < 60 && !frei(R, 'thron', x, y, 0.35); v++) { x = I.x0 + 1.5 + Math.random() * (I.x1 - I.x0 - 3); y = -(I.z0 + 2 + Math.random() * (I.z1 - I.z0 - 4)); } e = dazu(R, K, 'thron', 'boss', x, y, -1, false); } finally { vorlage = alt; }
    e.zu = 'auftritt'; e.t = uhr + 1500; e.z = 5; e.vz = 0; e.plan = 0; e.max = e.hp; S.hp = HP_MAX; S.lenk = jetzt();
    return new Promise(res => { boss = { e, res, ko: 0, gerufen: 0 }; music(); Sound.sfx('bruell'); });
  }
  function bossEnde(sieg) {
    if (!boss) return; const b = boss, R = A.raum('thron'), K = R && R.kampf; boss = null;
    if (K) { R.scene.remove(b.e.g); K.liste = K.liste.filter(e => { if (e === b.e) return false; if (e.i < 0) { R.scene.remove(e.g); return false; } return true; }); }
    music(); b.res(sieg);
  }
  function bossSieg(R, K, e, id) {
    if (e.zu === 'besiegt') return; e.zu = 'besiegt'; e.hp = 0; e.vz = 5; faerben(e.g, 'nett'); splittern(K, e.x, e.y, 1.4, 30, 1.6); wort(R, K, 'KNUDDEL!', e.x, e.y, 2.9, '#ff5fb0', 2); stoppen(350); shake(600, 8); Sound.play(null); Sound.sfx('bossSieg');
    for (const o of K.liste) if (o !== e && boese(o)) nettWerden(R, K, o, id);
    K.baelle.forEach(b => R.scene.remove(b.g)); K.baelle = []; setTimeout(() => bossEnde(true), 2600);
  }
  function bossNachKo() {   // niemand soll hier hängen bleiben: jede Runde wird Lila müder
    const b = boss, e = b.e; b.ko++; e.zu = 'auftritt'; e.t = uhr + 1400; e.z = 0; e.vz = e.vx = e.vy = 0; e.hp = Math.min(e.max * 0.95, e.hp + 3) - e.max * 0.2;
    if (e.hp <= 0 || b.ko >= 4) { const R = A.raum('thron'); note('Lila verschluckt sich vor Lachen. Das zählt!'); bossSieg(R, R.kampf, e, 'thron'); } else note(['Lila lacht dich aus – und kommt dabei außer Atem.', 'Spring über die Wellen und triff ihn, wenn ihm schwindlig ist!', 'Lila schwitzt. Noch einmal!'][b.ko - 1] || 'Nochmal!');
  }
  function bossTick(R, K, e, id, a, q, sek, px, py, d) {
    const kam = A.kamera(R);   // Lila bleibt im Blick: gerät er hinter die Kamera, schiebt es ihn zurück auf die Bühne
    if (kam && e.zu !== 'sturm' && e.zu !== 'besiegt') { const cx3 = kam.position.x, cy3 = -kam.position.z, fx = q[0] - cx3, fy = q[1] - cy3, l = Math.hypot(fx, fy) || 1; if (((e.x - cx3) * fx + (e.y - cy3) * fy) / l < l * 0.72) schritt(R, id, e, fx / l * 3.2 * sek, fy / l * 3.2 * sek); }
    const phase = e.hp > e.max * 0.66 ? 1 : e.hp > e.max * 0.33 ? 2 : 3, boden = e.z <= 0, zu = Math.atan2(py, px);
    switch (e.zu) {
      case 'auftritt': if (boden && !e.da) { e.da = 1; Sound.sfx('stampf'); shake(500, 9); splittern(K, e.x, e.y, 0.1, 20, 2); } if (uhr > e.t && boden) e.zu = 'waehlen'; return zu;
      case 'waehlen': {
        const fest = Math.hypot(e.x - (e.altX ?? 1e9), e.y - (e.altY ?? 1e9)) < 0.25; e.altX = e.x; e.altY = e.y; e.steckt = fest ? (e.steckt || 0) + 1 : 0;
        if (e.steckt >= 2 && d > 1.6) {   // hängt an einem Möbel fest: mit einem großen Satz zurück auf die Bühne
          let zx = q[0], zy = q[1]; for (let v = 0; v < 40; v++) { const w = Math.random() * 6.283, r = 1.7 + v * 0.05, nx = q[0] + Math.cos(w) * r, ny = q[1] + Math.sin(w) * r; if (frei(R, id, nx, ny)) { zx = nx; zy = ny; break; } }
          e.steckt = 0; e.zu = 'satz'; e.vz = 9; e.sx = (zx - e.x) / 1.1; e.sy = (zy - e.y) / 1.1; Sound.sfx('boing'); return zu;
        }
        const plan = [['huepf', 'sturm'], ['spuck', 'huepf', 'sturm'], ['spuck', 'sturm', 'huepf', 'spuck']][phase - 1], was = plan[e.plan++ % plan.length];
        if (phase > boss.gerufen + 1) { boss.gerufen++; e.zu = 'rufen'; e.t = uhr + 900; Sound.sfx('bruell'); return zu; }
        if (was === 'huepf') { e.zu = 'huepf'; e.rest = phase; e.naechst = uhr + 500; Sound.sfx('evillaugh'); }
        else if (was === 'sturm') { e.zu = 'anlauf'; e.t = uhr + (phase === 3 ? 620 : 820); Sound.sfx('fiesAus'); }
        else { e.zu = 'pusten'; e.t = uhr + 600; e.rest = phase; Sound.sfx('fiesAus'); }
        return zu;
      }
      case 'satz': if (boden && e.vz <= 0) { ring(R, K, e.x, e.y); Sound.sfx('stampf'); shake(300, 7); e.zu = 'baff'; e.t = uhr + 1500; return null; } e.x += e.sx * sek; e.y += e.sy * sek; return zu;
      case 'rufen':
        if (uhr > e.t) { for (let i = 0; i < 2; i++) { let x = e.x, y = e.y; for (let v = 0; v < 30; v++) { const w = Math.random() * 6.28, nx = e.x + Math.cos(w) * 2.2, ny = e.y + Math.sin(w) * 2.2; if (frei(R, id, nx, ny)) { x = nx; y = ny; break; } } const m = dazu(R, K, id, i && phase === 3 ? 'spuck' : 'fies', x, y, -1, false); m.zu = 'huh'; m.t = uhr + 500; m.vz = 4; } wort(R, K, 'HER ZU MIR!', e.x, e.y, 3, '#e3a6ff', 1.4); e.zu = 'waehlen'; }
        return zu;
      case 'huepf':   // auf den Spieler zu springen, jede Landung schlägt eine Welle
        if (boden) {
          if (e.flog) { e.flog = 0; e.rest--; ring(R, K, e.x, e.y); Sound.sfx('stampf'); shake(300, 7); rumble(220, 0.8, 0.6); wort(R, K, pick(RUMS), e.x, e.y, 0.9, '#ffa040', 1.4); splittern(K, e.x, e.y, 0.1, 12, 1.8); if (d < 1.1) autsch(a, px, py); if (e.rest <= 0) { e.zu = 'baff'; e.t = uhr + (phase === 3 ? 1500 : 2100); return null; } e.naechst = uhr + 420; }
          if (uhr > e.naechst) { e.flog = 1; e.vz = 7; const l = Math.min(3.4, d); e.sx = px / d * l / 0.87; e.sy = py / d * l / 0.87; Sound.sfx('boing'); }
        } else schritt(R, id, e, e.sx * sek, e.sy * sek);
        return zu;
      case 'pusten':
        if (uhr > e.t) { const n = phase === 3 ? 5 : 3; for (let i = 0; i < n; i++) spucken(R, K, e, a, q, (i - (n - 1) / 2) * 0.3); e.rest--; if (e.rest > 0) e.t = uhr + 900; else { e.zu = 'waehlen'; } }
        return zu;
      case 'anlauf': if (uhr > e.t) { e.zu = 'sturm'; e.t = uhr + 1150; e.richt = e.yaw; Sound.sfx('flitz'); return null; } return uhr < e.t - 220 ? zu : null;
      case 'sturm':
        if (d < 1.15 && (a._z3d || 0) < 1.5) autsch(a, px, py);
        if (!schritt(R, id, e, Math.cos(e.richt) * 8.5 * sek, Math.sin(e.richt) * 8.5 * sek) || uhr > e.t) { e.zu = 'baff'; e.t = uhr + 2300; Sound.sfx('stampf'); shake(350, 8); wort(R, K, 'SCHWINDLIG!', e.x, e.y, 3, '#ffe14a', 1.3); }
        return null;
      case 'baff': if (uhr > e.t) e.zu = 'waehlen'; return null;
      case 'besiegt': if (boden) e.vz = 3; return zu;
    }
    return null;
  }
  // Übergabe des Toasts: erst der Kampf, dann das Finale (wer nur klickt oder die Action abschaltet, kommt direkt zum Finale)
  if (typeof RULES !== 'undefined' && RULES['give i:toast a:lila']) {
    const finale = RULES['give i:toast a:lila'];
    RULES['give i:toast a:lila'] = async (...x) => {
      const f = G.state.flags; if (!f.toastWarm || f.lilaBesiegt || !bossMoeglich()) return finale(...x);
      await say('lila', 'Toast? TOAST?! Den Trick kenne ich! Danach bin ich nett, und dann gießt man Blumen!');
      await say('laverne', 'Du musst ja nur mal abbeißen.');
      await say('lila', 'NIEMALS! Du müsstest mich schon … MÜDE KÄMPFEN! MUAHAHA!');
      bossStart().then(async sieg => {
        if (!sieg) return; f.lilaBesiegt = 1; G.busy++;
        try { await say('lila', 'Puh. Uff. Na gut. Ich habe … Hunger bekommen.'); if (!(G.state.inv.laverne || []).includes('toast')) return; await walkTo(me(), ACT.lila.x - 90, me().y); await finale(...x); } catch (e) { console.error(e); } finally { G.busy--; }
      });
    };
  }
  if (typeof music === 'function') { const ohneBoss = music; music = function () { if (boss && G.screen === 'game' && !G.jbOn) { Sound.setHero(null); return Sound.play('lilaBoss'); } ohneBoss(); }; }

  // ---------- Würfe ----------
  function zielSuchen(R, a, q) {
    const K = R && R.kampf; if (!K || !q) return null; const yaw = a._blickYaw3d || 0; let best = null, bw = 1e9;
    for (const e of K.liste) {
      if (!boese(e)) continue; const dx = e.x - q[0], dy = e.y - q[1], d = Math.hypot(dx, dy); if (d > 9.5) continue;
      const w = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - yaw), Math.cos(Math.atan2(dy, dx) - yaw)));
      if (w > 1.35 && d > 4.5) continue; const wert = d + w * 2.2; if (wert < bw) { bw = wert; best = e; }
    }
    return best;
  }
  function wurf() {
    const ok = werfen(0); if (ok === 2 && jetzt() < S.rausch) { werfen(-0.24, true); werfen(0.24, true); }
    return !!ok;
  }
  function werfen(ab, extra) {
    const a = G.state && me(); if (!an() || !A || !echt3dParkourAktiv() || !a || S.ko) return false;
    const R = A.raum(a.room), q = a._pos3d, n = jetzt(); if (!R || !q || !R.kampf || (!extra && n - S.wurf < (n < S.rausch ? 200 : WURF_PAUSE))) return R && R.kampf ? 1 : 0;
    S.wurf = n; S.lenk = n; const z = zielSuchen(R, a, q), yaw = (z ? Math.atan2(z.y - q[1], z.x - q[0]) : a._blickYaw3d || 0) + ab;
    if (!extra) a._wurf3d = { t0: n, yaw }; const g = toastForm(0.85, 0xf6cf7a, 0xb5651d); g.name = 'Figur_wurf'; R.scene.add(g);
    R.kampf.wuerfe.push({ g, x: q[0] + Math.cos(yaw) * 0.35, y: q[1] + Math.sin(yaw) * 0.35, z: q[2] + 1.0, vx: Math.cos(yaw) * 12, vy: Math.sin(yaw) * 12, vz: 0.6, t: 0, z0: z });
    if (!extra) Sound.sfx('toastwurf', panX(a.x)); return 2;
  }
  function wuerfeTick(R, K, id, sek) {
    K.wuerfe = K.wuerfe.filter(w => {
      w.t += sek; const e = w.z0;
      if (e && boese(e)) {   // sanft nachlenken
        const dx = e.x - w.x, dy = e.y - w.y, d = Math.hypot(dx, dy) || 1, k = Math.min(1, sek * 9);
        w.vx += (dx / d * 12 - w.vx) * k; w.vy += (dy / d * 12 - w.vy) * k; w.vz += (((e.typ === 'boss' ? 1.6 : e.dick ? 1.1 : 0.6) + e.z - w.z) * 7 - w.vz) * k;
      } else w.vz -= 5 * sek;
      w.x += w.vx * sek; w.y += w.vy * sek; w.z += w.vz * sek; if (sek && Math.random() < 0.4) splittern(K, w.x, w.y, w.z, 1, 0.15);   // Krümelspur
      let weg = w.t > 1.3 || w.z < 0.05;
      if (!weg && R.innen) { const I = R.innen; weg = w.x < I.x0 || w.x > I.x1 || -w.y < I.z0 || -w.y > I.z1; }
      if (!weg) weg = A.kiste(R, w.x, w.y, w.z);
      for (const e of K.liste) if (!weg && boese(e) && Math.hypot(e.x - w.x, e.y - w.y) < (e.typ === 'boss' ? 1.05 : e.dick ? 0.75 : 0.5) && w.z > e.z - 0.1 && w.z < e.z + (e.typ === 'boss' ? 3 : e.dick ? 2 : 1.3)) { treffer(R, K, e, id, 1, w.vx, w.vy); weg = true; }
      if (weg) { splittern(K, w.x, w.y, Math.max(0.1, w.z), 5, 0.7); R.scene.remove(w.g); w.g.geometry.dispose(); w.g.material.forEach(m => m.dispose()); return false; }
      w.g.position.copy(A.bl(w.x, w.y, w.z)); w.g.rotation.set(w.t * 16, Math.atan2(w.vy, w.vx) + Math.PI / 2, 0, 'YXZ'); return true;
    });
  }
  function flitzen() {
    const a = G.state && me(), n = jetzt(); if (!an() || !A || !a || !echt3dParkourAktiv() || S.ko || n - S.flitz < FLITZ_PAUSE) return false;
    const yaw = a._eingabe3d && a._v3d && Math.hypot(a._v3d.x, a._v3d.z) > 0.4 ? Math.atan2(-a._v3d.z, a._v3d.x) : a._blickYaw3d || 0;
    if (a._res) { const f = a._res; a._res = null; f(false); }
    S.flitz = n; S.lenk = n; a.target = null; a._gelenkt = true; a._blick3d = yaw; a._flitz3d = { t0: n, rest: FLITZ_DAUER / 1000, x: Math.cos(yaw), z: -Math.sin(yaw) };
    if ((a._vz3d || 0) < 0) a._vz3d = 0.6;   // in der Luft: kurz schweben
    Sound.sfx('flitz', panX(a.x)); return true;
  }

  // ---------- einmal pro 3D-Bild (aus js/echt3d-szene.js) ----------
  const _m = { m: null };
  function bild(R, id, a, f, dt, api) {
    A = api; const { THREE } = A, q = a._pos3d; if (!q) return;
    if (boss && id !== 'thron') bossEnde(false);
    if (id === 'thron' && G.state.flags.toastWarm && !G.state.flags.lilaBesiegt) bossLaden();
    a._blickYaw3d = f.yaw;
    schirm(R, a, q);
    if (!an() || !BESETZUNG[id]) { if (R.kampf) aufraeumen(R); return; }
    const still = G.busy || G.dialog || G.menu || G.inIntro; if (!still) uhr += dt;
    if (raum !== id) { raum = id; raumSeit = uhr; S.lenk = Math.min(S.lenk, jetzt() - 1); }
    if (R.kampf && R.kampf.stand !== G.state) aufraeumen(R);   // anderer Spielstand geladen
    if (!R.kampf) { if (!vorlage) { modellLaden(); return; } if (G.inIntro) return; bestuecken(R, id, q); R.kampf.stand = G.state; }
    if (a._gelenkt && a._eingabe3d) S.lenk = jetzt();
    const K = R.kampf, sek = still || jetzt() < S.stopp ? 0 : Math.min(0.05, dt / 1000), scharf = !still && (jetzt() - S.lenk < 6000 || !!boss);
    const eg = eigenAn(); if (K.eigen == null) K.eigen = !!(K.liste[0] && (K.liste[0].g.userData.knaeckchen || K.liste[0].g.userData.knaeck));
    if (K.eigen !== eg && K.liste.length) { K.eigen = eg; for (const e of K.liste) if (e.typ !== 'boss') { R.scene.remove(e.g); e.g = gegnerModell(e.typ, (ROOMS[id] || {}).era); faerben(e.g, e.zu === 'nett' ? 'nett' : e.typ); R.scene.add(e.g); } }   // Helden im Menü gewechselt: die Fieslinge ziehen mit um
    for (const e of K.liste) gegnerTick(R, K, e, id, a, q, sek, scharf);
    wuerfeTick(R, K, id, sek); baelleTick(R, K, id, a, q, sek);
    K.woerter = K.woerter.filter(w => {
      const t = (jetzt() - w.t) / 760; if (t >= 1) { R.scene.remove(w.s); w.s.material.dispose(); return false; }
      const k = t < 0.16 ? t / 0.16 * 1.25 : t < 0.28 ? 1.25 - (t - 0.16) / 0.12 * 0.25 : 1, kam = A.kamera(R), nah = kam ? Math.min(1, w.s.position.distanceTo(kam.position) / 4.5) : 1, g = w.gr * k * 0.95 * nah; w.s.scale.set(g * 1.6, g, 1); w.s.position.copy(A.bl(w.x, w.y, w.z + t * 0.45)); w.s.material.rotation = w.dreh; w.s.material.opacity = t > 0.7 ? (1 - t) / 0.3 : 1; return true;
    });
    if (scharf && inGefahr()) S.gefahrT = jetzt(); Sound.setKampf(!boss && jetzt() - S.gefahrT < 2200);
    K.ringe = K.ringe.filter(r => {
      r.r += 5.2 * sek; r.m.scale.set(r.r, r.r, 1); r.m.material.opacity = Math.max(0, 0.9 * (1 - r.r / 4.2));
      const d = Math.hypot(q[0] - r.x, q[1] - r.y); if (!r.traf && Math.abs(d - r.r) < 0.3 && (a._z3d || 0) < 0.3) { r.traf = true; autsch(a, q[0] - r.x, q[1] - r.y); }
      if (r.r < 4.2) return true; R.scene.remove(r.m); r.m.geometry.dispose(); r.m.material.dispose(); return false;
    });
    if (!_m.m) { _m.m = new THREE.Matrix4(); _m.q = new THREE.Quaternion(); _m.e = new THREE.Euler(); _m.p = new THREE.Vector3(); _m.s = new THREE.Vector3(); }
    K.splitter = K.splitter.filter(s => { s.t += sek; s.vz -= 11 * sek; s.x += s.vx * sek; s.y += s.vy * sek; s.z += s.vz * sek; if (s.z < 0.04) { s.z = 0.04; s.vz *= -0.4; s.vx *= 0.6; s.vy *= 0.6; } return s.t < 0.9; });
    K.sp.count = K.splitter.length; K.splitter.forEach((s, i) => { _m.s.setScalar(1 - s.t / 0.9); _m.q.setFromEuler(_m.e.set(s.r + s.t * 9, s.t * 7, 0)); K.sp.setMatrixAt(i, _m.m.compose(_m.p.copy(A.bl(s.x, s.y, s.z)), _m.q, _m.s)); }); K.sp.instanceMatrix.needsUpdate = true;
    const z = scharf && inGefahr() ? zielSuchen(R, a, q) : null; K.pfeil.visible = !!z;
    if (z) { K.pfeil.position.copy(A.bl(z.x, z.y, z.z + (z.typ === 'boss' ? 3.3 : z.dick ? 2.3 : 1.7) + Math.sin(uhr * 0.008) * 0.06)); K.pfeil.rotation.y = uhr * 0.004; }
  }
  function aufraeumen(R) { const K = R.kampf; R.kampf = null; if (K) for (const o of [...K.liste.map(e => e.g), ...K.wuerfe.map(w => w.g), ...K.baelle.map(b => b.g), ...K.woerter.map(w => w.s), ...K.ringe.map(r => r.m), K.sp, K.pfeil]) R.scene.remove(o); }
  function schirm(R, a, q) {   // Toast-Gleitschirm über dem Kopf
    if (a._gleitet3d && !R.schirmOffen) Sound.sfx('schirm'); R.schirmOffen = !!a._gleitet3d;
    if (!R.schirm) { if (!a._gleitet3d) return; R.schirm = toastForm(3.1, 0xf6cf7a, 0xb5651d); R.schirm.name = 'Figur_schirm'; R.scene.add(R.schirm); R.schirmK = 0; }
    R.schirmK += ((a._gleitet3d ? 1 : 0) - R.schirmK) * 0.25; R.schirm.visible = R.schirmK > 0.05; if (!R.schirm.visible) return;
    const t = jetzt() * 0.003, hoehe = (a.h || 200) / 104 + 0.32; R.schirm.position.copy(A.bl(q[0], q[1], q[2] + hoehe)); R.schirm.scale.setScalar(R.schirmK); R.schirm.rotation.set(-Math.PI / 2 + 0.45 + Math.sin(t) * 0.12, 0, Math.cos(t * 0.8) * 0.15);
  }
  function inGefahr() { const R = A && raum && G.state && raum === viewRoomId() && A.raum(raum); return !!(R && R.kampf && R.kampf.liste.some(e => boese(e) && e.zu !== 'ruhe')); }
  const blinkt = () => { const d = jetzt() - S.schaden; return d < SCHONZEIT && d > 120 && Math.floor(d / 90) % 2 === 1; };

  // ---------- Anzeige ----------
  function scheibe(x, y, s, voll) {   // Leben: Toastscheiben mit Kruste, Krume und Glanz; verlorene sind nur noch ein Abdruck
    cx.save(); cx.translate(x, y); cx.scale(s, s); cx.rotate(-0.06);
    if (!voll) { S_('rgba(20,8,40,0.7)', 'rgba(170,130,230,0.55)', 12.5); cx.restore(); return; }
    cx.lineJoin = 'round'; S_('#190726', '#190726', 13, 5); S_(grad(cx, 0, -14, 0, 14, [[0, '#f0a040'], [1, '#a85518']]), null, 13); S_(grad(cx, 0, -10, 0, 10, [[0, '#fff0b8'], [1, '#f2c260']]), null, 9.4);
    cx.beginPath(); cx.roundRect(-4.5, -4, 8, 7.5, 2); cx.fillStyle = '#ffe23a'; cx.fill(); cx.beginPath(); cx.roundRect(-3.4, -3, 3.6, 2, 1); cx.fillStyle = 'rgba(255,255,255,0.9)'; cx.fill(); cx.restore();   // Butter
  }
  function S_(fuell, rand, r, breit = 2) {
    cx.beginPath(); cx.moveTo(-r, r); cx.lineTo(-r, -r * 0.2); cx.bezierCurveTo(-r * 1.35, -r * 0.9, -r * 0.6, -r * 1.15, 0, -r * 1.02); cx.bezierCurveTo(r * 0.6, -r * 1.15, r * 1.35, -r * 0.9, r, -r * 0.2); cx.lineTo(r, r); cx.closePath();
    cx.fillStyle = fuell; cx.fill(); if (rand) { cx.strokeStyle = rand; cx.lineWidth = breit; cx.stroke(); }
  }
  function fiesKopf(x, y, r, i) {   // grimmiges Gesicht je Fiesling, der im Raum noch schlecht gelaunt ist
    cx.save(); cx.translate(x, y + Math.sin(jetzt() * 0.006 + i * 1.4) * 1.2); cx.rotate(Math.sin(jetzt() * 0.004 + i) * 0.08); cx.scale(r / 10, r / 10);
    E(cx, 0, 0, 10.5, 10, grad(cx, 0, -10, 0, 10, [[0, '#ff6a8a'], [1, '#a81848']]), 2.6, 0, '#190726');
    for (const d of [-1, 1]) { E(cx, d * 3.7, 0, 2.9, 3.1, '#fff6d8', 0); E(cx, d * 3, 0.6, 1.4, 1.5, '#190726', 0); L(cx, [d * 7.2, -5.4, d * 1.3, -2.4], 2.4, '#190726'); } L(cx, [-3.6, 6.4, 0, 4.9, 3.6, 6.4], 1.8, '#190726'); cx.restore();
  }
  function zeichnen() {
    if (!an() || !echt3dParkourAktiv() || cx.isPix || G.photoMode || G.inIntro || !G.state) return;
    const id = viewRoomId(); if (!BESETZUNG[id]) return; const o = offen(id), n = jetzt();
    if (boss) {   // Lilas Lebensbalken
      const e = boss.e, bw = HK.an ? 372 : 420, x = W / 2 - bw / 2, y = H - 40, k = Math.max(0, e.hp / e.max); boss.zeigt = boss.zeigt == null ? 1 : boss.zeigt + (k - boss.zeigt) * 0.06;
      Tafel(cx, x - 7, y - 6, bw + 14, 26, 13, 'glas', false, e.zu === 'baff' ? '#ffe066' : '#e09aff'); cx.save(); cx.beginPath(); cx.roundRect(x, y, bw, 14, 7); cx.clip(); cx.fillStyle = 'rgba(8,2,18,0.8)'; cx.fillRect(x, y, bw, 14); cx.fillStyle = '#ffe4ff'; cx.fillRect(x, y, bw * boss.zeigt, 14); cx.fillStyle = grad(cx, 0, y, 0, y + 14, e.zu === 'baff' ? [[0, '#fff2a0'], [1, '#ff9d1c']] : [[0, '#e08aff'], [0.5, '#a83cf0'], [1, '#6a1cb8']]); cx.fillRect(x, y, bw * k, 14); cx.fillStyle = 'rgba(255,255,255,0.3)'; cx.fillRect(x, y + 1.5, bw * k, 3.5); cx.restore();
      cx.fillStyle = 'rgba(18,8,28,0.7)'; cx.fillRect(x + bw / 3 - 1, y, 3, 14); cx.fillRect(x + bw * 2 / 3 - 1, y, 3, 14);
      cx.save(); cx.translate(x - 8, y + 5); cx.rotate(-0.12); cx.lineJoin = 'round'; cx.beginPath(); cx.moveTo(-17, 12); cx.lineTo(-20, -10); cx.lineTo(-9, 0); cx.lineTo(0, -15); cx.lineTo(9, 0); cx.lineTo(20, -10); cx.lineTo(17, 12); cx.closePath(); cx.lineWidth = 6; cx.strokeStyle = '#190726'; cx.stroke(); cx.fillStyle = grad(cx, 0, -14, 0, 12, [[0, '#fff27a'], [1, '#ff9d1c']]); cx.fill(); for (const [u, v, f] of [[-20, -11, '#e02850'], [0, -16, '#4cd06a'], [20, -11, '#e02850']]) E(cx, u, v, 3.6, 3.6, f, 2, 0, '#190726'); cx.restore();   // Krone am Lebensbalken
      txt(cx, e.zu === 'baff' ? 'LILA IST SCHWINDLIG – DRAUF!' : 'LILA TENTAKEL', W / 2, y - 12, '800 18px "Galindo", sans-serif', e.zu === 'baff' ? '#ffe14a' : '#f0c8ff', 'center', 5, '#1b1020');
    }
    if (S.kombo > 1 && n - S.komboT < 2600) { const p = 1 + 0.35 * Math.max(0, 1 - (n - S.komboT) / 180), heiss = n < S.rausch; cx.save(); cx.translate(HK.x1 - 86, HK.an ? 110 : 150); cx.scale(p, p); cx.rotate(-0.08); txt(cx, S.kombo + '×', 0, 0, '900 40px "Slackey", "Galindo", sans-serif', heiss ? '#ff5a9a' : '#ffd23a', 'center', 7, '#1b1020'); txt(cx, heiss ? 'TOAST-RAUSCH' : 'KOMBO', 0, 22, '800 14px "Galindo", sans-serif', '#fff0b5', 'center', 4, '#1b1020'); cx.restore(); }
    const zk = G.zaehler ? G.zaehler.k : 1; if (!karte() || zk < 0.02) return; cx.save(); cx.globalAlpha = zk; cx.translate(HK.x0 - (1 - zk) * 60, 0);
    const w = n - S.hpT < 350 ? Math.sin((n - S.hpT) * 0.06) * 4 * (1 - (n - S.hpT) / 350) : 0, y = echt3dHudY() + 36;
    for (let i = 0; i < HP_MAX; i++) scheibe(44 + i * 26 + w, y + 1, 0.8 + (S.hp === 1 && i === 0 ? Math.sin(n * 0.012) * 0.12 : 0), i < S.hp);
    if (o) { const z = Math.min(o, 5); for (let i = 0; i < z; i++) fiesKopf(44 + i * 26, y + 27, 9.5, i); if (o > 5) txt(cx, '+' + (o - 5), 178, y + 32, '400 13px "Slackey", sans-serif', '#ff9ab8', 'center', 4, '#190726'); } cx.restore();
  }
  const karte = () => {   // so viel höher wird die HUD-Karte für Leben und Fieslinge
    const id = viewRoomId(); if (!an() || !BESETZUNG[id]) return 0; const o = offen(id);
    return !boss && S.hp >= HP_MAX && jetzt() - S.nettT > 5000 && jetzt() - S.gefahrT > 3500 ? 0 : o ? 58 : 34;   // nur, solange es um etwas geht
  };
  const dbg = id => { const R = A && A.raum(id); return R && R.kampf ? R.kampf.liste.map(e => [+e.x.toFixed(2), +e.y.toFixed(2), e.zu, e.hp]) : []; };   // Fehlersuche
  const raumDbg = () => A && A.raum(viewRoomId());
  const weite = () => boss ? 0.42 : jetzt() - S.gefahrT < 1500 ? 0.2 : 0;
  return { weite, karte, wichtig: () => !!boss || jetzt() - S.gefahrT < 2500 || jetzt() - S.hpT < 2500 || S.hp < HP_MAX, bossAktiv: () => !!boss, bossStart, dbg, raumDbg, bild, wurf, flitzen, inGefahr, blinkt, zeichnen, an, S, offen, nettZahl, GESAMT, BESETZUNG, FLITZ_DAUER,
    hatGegner: () => !!(G.state && an() && BESETZUNG[viewRoomId()] && (offen(viewRoomId()) || boss)) };
})();
