// ============================================================
//  Die eigenen Helden in 3D, komplett im Code modelliert: Wilma Zwirn, Pelle Pauke und Juno Quint.
//  Achsen wie bei allen Figuren: x vorn, y oben, z zur Seite (L = −z). Gelenke heißen <Präfix>Hip/Knie/Knoechel/
//  Torso/Head/Schulter/Ellbogen + L/R, deshalb laufen alle Bewegungen aus js/echt3d-szene.js ohne Sonderfälle.
//  Dazu kommen echte Augenlider (rig.lider), bewegliche Augäpfel (rig.baelle) und federnde Teile (rig.feder: Haar, Beutel …).
// ============================================================
import * as THREE from 'three';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
function kasten(P, wurzel) {   // Werkzeugkasten je Figur
  const M = {}, root = new THREE.Group(); root.name = wurzel;
  const mat = (name, c, map) => M[name] || (M[name] = Object.assign(new THREE.MeshStandardMaterial({ color: c, map: map || null }), { name: P + name }));
  const knoten = (name, eltern, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.name = name; g.position.set(x, y, z); if (eltern) eltern.add(g); return g; };
  const teil = (eltern, geo, m, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); eltern.add(o); return o; };
  return { mat, knoten, teil, root };
}
const kugel = new THREE.SphereGeometry(1, 32, 22), klein = new THREE.SphereGeometry(1, 16, 12);
const dreh = (p0, n = 40, p = p0[0][1] > p0[p0.length - 1][1] ? [...p0].reverse() : p0) => new THREE.LatheGeometry(new THREE.CatmullRomCurve3(p.map(([r, y]) => V3(r, y, 0))).getPoints(p.length * 6).map(v => new THREE.Vector2(Math.max(0.0005, v.x), v.y)), n);
function schlauch(punkte, radius, n = 28, rund = 12) {   // Rohr mit veränderlicher Dicke, vorn und hinten rund geschlossen
  const kurve = new THREE.CatmullRomCurve3(punkte.map(p => V3(...p))), g = new THREE.TubeGeometry(kurve, n, 1, rund), pos = g.attributes.position, v = V3(0, 0, 0), c = V3(0, 0, 0);
  for (let i = 0; i <= n; i++) {
    const u = i / n, e = Math.min(u, 1 - u) * n, kappe = e < 2 ? Math.sin((e + 0.02) / 2 * Math.PI / 2) : 1, r = (typeof radius === 'function' ? radius(u) : radius) * kappe; kurve.getPointAt(u, c);
    for (let j = 0; j <= rund; j++) { const q = i * (rund + 1) + j; v.fromBufferAttribute(pos, q).sub(c).multiplyScalar(r).add(c); pos.setXYZ(q, v.x, v.y, v.z); }
  }
  g.computeVertexNormals(); naht(g, n, rund); return g;
}
function naht(g, n, rund) { const N = g.attributes.normal; for (let i = 0; i <= n; i++) { const a = i * (rund + 1), b = a + rund; const x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); } }
function rille(anzahl, dreher, tief) {   // Kugel mit gedrehten Strähnen
  const g = new THREE.SphereGeometry(1, 64, 20), p = g.attributes.position, v = V3(0, 0, 0);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const w = Math.atan2(v.z, v.x), q = Math.hypot(v.x, v.z); v.multiplyScalar(1 + tief * q * Math.sin(w * anzahl + v.y * dreher)); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g;
}
function augenBild(iris) {   // Augapfel: Iris mit Verlauf, Pupille und zwei Glanzpunkten, liegt genau auf +x
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#fffdf6'; x.fillRect(0, 0, 512, 256);
  const g = x.createRadialGradient(256, 140, 6, 256, 128, 38), k = new THREE.Color(iris), hell = '#' + k.clone().lerp(new THREE.Color(1, 1, 1), 0.45).getHexString(), tief = '#' + k.clone().multiplyScalar(0.28).getHexString();
  g.addColorStop(0, hell); g.addColorStop(0.5, iris); g.addColorStop(1, tief);
  x.fillStyle = '#1c1024'; x.beginPath(); x.arc(256, 128, 41, 0, 7); x.fill(); x.fillStyle = g; x.beginPath(); x.arc(256, 128, 37, 0, 7); x.fill();
  x.fillStyle = '#150a1e'; x.beginPath(); x.arc(256, 128, 19, 0, 7); x.fill();
  x.fillStyle = '#fff'; x.beginPath(); x.arc(243, 113, 10, 0, 7); x.fill(); x.beginPath(); x.arc(270, 143, 5, 0, 7); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// Auge mit Lid und Wimpern. Das Lid ist eine halbe Schale: offen kippt sie nach hinten, zum Blinzeln klappt sie nach vorn
function auge(B, K, P, s, x, y, z, g, iris, lidFarbe, wimpern, lidOffen = 0.5) {
  const S = s < 0 ? 'L' : 'R', a = B.knoten(P + 'Auge' + S, K, x, y, z), form = B.knoten(P + 'Form' + S, a), ball = B.knoten(P + 'Ball' + S, form); form.scale.set(0.06 * g, 0.076 * g, 0.066 * g);
  a.rotation.y = -0.16 * s;
  B.teil(ball, kugel, B.mat('AugapfelAuge', 0xffffff, augenBild(iris)));
  const lid = B.knoten(P + 'Lid' + S, form); lid.rotation.z = lidOffen;   // Augapfel und Lid sind Einheitskugeln in einer gestauchten Hülle: so liegt das Lid überall sauber an
  B.teil(lid, new THREE.SphereGeometry(1.075, 28, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), B.mat('Lid', lidFarbe));
  const bogen = []; for (let i = 0; i <= 14; i++) { const w = -1.62 + i * 3.24 / 14; bogen.push([Math.cos(w) * 1.085, 0, Math.sin(w) * 1.085]); }
  B.teil(lid, schlauch(bogen, 0.055, 28, 8), B.mat('Schwarz', 0x1c1024));
  for (let i = 0; i < wimpern; i++) { const w = (0.5 + i * 0.3) * s, c = Math.cos(w), n = Math.sin(w); B.teil(lid, schlauch([[c * 1.06, 0, n * 1.06], [c * 1.35, 0.1, n * 1.4], [c * 1.45, 0.36, n * 1.62]], u => 0.075 * (1.15 - u), 8, 6), B.mat('Schwarz')); }
  return a;
}
// Hand mit Daumen und vier leicht gekrümmten Fingern
function hand(B, el, m, y, s, g = 1) {
  B.teil(el, kugel, m, 0.012 * g, y - 0.055 * g, 0, 0.06 * g, 0.066 * g, 0.044 * g);
  B.teil(el, schlauch([[0.03 * g, y - 0.03 * g, -0.012 * s], [0.078 * g, y - 0.055 * g, -0.02 * s], [0.09 * g, y - 0.1 * g, -0.016 * s]], 0.0185 * g, 10, 8), m);
  for (let i = 0; i < 4; i++) { const x = (-0.042 + i * 0.03) * g; B.teil(el, schlauch([[x, y - 0.09 * g, 0], [x * 1.15 + 0.004, y - 0.14 * g, 0.004 * s], [x * 1.1 + 0.02 * g, y - (0.176 - 0.012 * Math.abs(i - 1.5)) * g, -0.012 * s]], 0.0172 * g, 10, 8), m); }
}
function schuh(B, f, m, sohle, l = 1, b = 1) {
  B.teil(f, dreh([[0.001, -0.075], [0.075, -0.072], [0.088, -0.03], [0.07, 0.03], [0.05, 0.06], [0.001, 0.07]], 24), m, 0, 0.01, 0, 1.05 * l, 1, b);
  B.teil(f, kugel, m, 0.095 * l, -0.03, 0, 0.115 * l, 0.056, 0.078 * b);
  B.teil(f, new THREE.CapsuleGeometry(0.072 * b, 0.13 * l, 6, 18), sohle, 0.05 * l, -0.079, 0, 1, 1, 1).rotation.set(0, 0, Math.PI / 2); f.children[f.children.length - 1].scale.set(0.2, 1, 1);
}
function beine(B, body, P, hz, thigh, shin, dz, bau) { for (const [k, s] of [['L', -1], ['R', 1]]) { const h = B.knoten(P + 'Hip' + k, body, 0, hz, dz * s), kn = B.knoten(P + 'Knie' + k, h, 0, -thigh, 0), f = B.knoten(P + 'Knoechel' + k, kn, 0, -shin, 0); bau(h, kn, f, s); } }
const saum = (r, d) => new THREE.TorusGeometry(r, d, 10, 32);
function knopf(B, e, m, x, y, z, r, winkel = 0) { const k = B.teil(e, klein, m, x, y, z, r * 0.55, r, r); k.rotation.y = winkel; return k; }

// ---------- Wilma Zwirn, 71, Aufzugführerin außer Dienst ----------
const WILMA_RIG = { P: 'WR_', hz: 0.46, sole: 0.09, thigh: 0.19, shin: 0.18, stride: 0.62, knee: 0.95, abd: 0.34, mouth: 'RW_Mund', eyes: ['RW_AugeL', 'RW_AugeR'], lider: ['RW_LidL', 'RW_LidR'], baelle: ['RW_BallL', 'RW_BallR'],
  feder: [['WR_Haar0', 1], ['WR_Haar1', 1.25], ['WR_Haar2', 1.6], ['WR_Beutel', 2.2]], gang: { eR: 0.45, eL: 0.25 }, zappel: 'knopf', huefte: 0.09 };
function bauWilma() {
  const B = kasten('W_', 'WWurzel'), { mat, knoten, teil } = B, P = 'WR_';
  const haut = mat('Haut', 0xf7bd9b), rot = mat('Haar', 0xec5430), rotD = mat('HaarTief', 0xb23327), stoff = mat('Uniform', 0x1c84a0), stoffD = mat('UniformTief', 0x125d78), gold = mat('Gold', 0xf6b935), creme = mat('Kragen', 0xfff3da), schwarz = mat('Schwarz', 0x1c1024), tuerkis = mat('Lid', 0x22b5a4);
  const rig = knoten('WRig', B.root), body = knoten(P + 'Body', rig);
  beine(B, body, P, 0.46, 0.19, 0.18, 0.105, (h, kn, f, s) => {
    const st = mat('Strumpf', 0xf1e8d6); teil(h, dreh([[0.001, 0.05], [0.055, 0.03], [0.056, -0.1], [0.05, -0.2], [0.001, -0.235]], 20), st); teil(kn, dreh([[0.001, 0.045], [0.05, 0.02], [0.052, -0.07], [0.042, -0.16], [0.001, -0.18]], 20), st);
    for (let i = 0; i < 3; i++) teil(kn, saum(0.0505 - i * 0.003, 0.0055), mat('Rippe', 0xc9bba3), 0, -0.05 - i * 0.032, 0).rotation.x = Math.PI / 2;
    schuh(B, f, mat('Schuh', 0x92294a), mat('Sohle', 0x4b1830)); knopf(B, f, gold, 0.095, 0.022, 0, 0.02, 0).rotation.z = 0.9;
  });
  const T = knoten(P + 'Torso', body, 0, 0.46, 0);
  teil(T, dreh([[0.02, -0.11], [0.29, -0.11], [0.35, -0.06], [0.338, 0.03], [0.288, 0.17], [0.24, 0.31], [0.222, 0.41], [0.18, 0.49], [0.08, 0.54]], 56), stoff);
  teil(T, dreh([[0.336, -0.045], [0.362, -0.028], [0.358, 0.016], [0.334, 0.032]], 56), gold);
  for (let i = 0; i < 9; i++) { const w = 0.55 + i * 0.64, c = Math.cos(w), sn = Math.sin(w); teil(T, schlauch([[c * 0.262, 0.24, sn * 0.262], [c * 0.306, 0.13, sn * 0.306], [c * 0.34, 0.035, sn * 0.34]], u => 0.012 * Math.sin(Math.PI * (0.15 + 0.8 * u)), 10, 6), stoffD); }   // Falten
  teil(T, schlauch([[0.222, 0.44, 0], [0.262, 0.26, 0], [0.315, 0.1, 0], [0.348, -0.03, 0]], 0.0065, 14, 6), stoffD);
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) knopf(B, T, gold, 0.315 - i * 0.034, 0.1 + i * 0.12, 0.072 * s, 0.027);
  teil(T, dreh([[0.1, 0.5], [0.2, 0.468], [0.215, 0.5], [0.13, 0.56]]), creme);
  for (const s of [-1, 1]) {   // Fliege und Schulterstücke mit Fransen
    teil(T, dreh([[0.012, 0], [0.034, 0.03], [0.056, 0.085], [0.036, 0.1], [0.001, 0.088]], 18), mat('Fliege', 0xe8503a), 0.218, 0.482, 0, 0.62, 1, 1).rotation.x = Math.PI / 2 * s;
    teil(T, kugel, gold, 0, 0.462, 0.185 * s, 0.092, 0.026, 0.088).rotation.x = 0.42 * s;
    for (let i = 0; i < 7; i++) { const w = -1.15 + i * 0.383; teil(T, new THREE.CapsuleGeometry(0.009, 0.034, 3, 6), gold, Math.sin(w) * 0.088, 0.412, (0.205 + Math.cos(w) * 0.062) * s); }
  }
  teil(T, klein, mat('Fliege'), 0.232, 0.482, 0, 0.022, 0.03, 0.028);
  for (const [k, s] of [['L', -1], ['R', 1]]) {
    const sch = knoten(P + 'Schulter' + k, T, 0, 0.42, 0.205 * s), el = knoten(P + 'Ellbogen' + k, sch, 0, -0.2, 0);
    teil(sch, dreh([[0.001, 0.075], [0.055, 0.055], [0.076, 0], [0.066, -0.1], [0.06, -0.2], [0.035, -0.25], [0.001, -0.262]], 24), stoff); teil(el, dreh([[0.001, 0.062], [0.04, 0.045], [0.06, 0], [0.056, -0.09], [0.056, -0.15], [0.001, -0.152]], 24), stoff);
    teil(el, dreh([[0.05, -0.13], [0.072, -0.135], [0.078, -0.165], [0.072, -0.192], [0.05, -0.19]], 24), gold); hand(B, el, haut, -0.178, s);
    if (k === 'L') {   // Strickbeutel mit Wollknäuel
      const b = knoten(P + 'Beutel', el, 0.02, -0.27, 0); teil(b, schlauch([[-0.075, -0.15, 0], [-0.045, -0.02, 0], [0.045, -0.02, 0], [0.075, -0.15, 0]], 0.011, 18, 8), mat('Henkel', 0xa8683a));
      teil(b, dreh([[0.001, -0.345], [0.09, -0.34], [0.135, -0.27], [0.125, -0.18], [0.105, -0.15], [0.06, -0.165], [0.001, -0.17]], 28), mat('Tasche', 0xf7c545), 0, 0, 0, 1, 1, 0.8); teil(b, saum(0.112, 0.016), mat('Henkel'), 0, -0.155, 0, 1, 0.8, 1).rotation.x = Math.PI / 2;
      teil(b, rille(5, 9, 0.05), tuerkis, -0.03, -0.135, 0, 0.056, 0.052, 0.052); teil(b, new THREE.CylinderGeometry(0.008, 0.008, 0.2, 8), mat('Nadel', 0xf0dfb4), 0.05, -0.1, 0).rotation.z = -0.5; teil(b, klein, mat('Fliege'), 0.099, -0.014, 0, 0.017, 0.017, 0.017);
    }
  }
  const K = knoten(P + 'Head', T, 0, 0.53, 0);
  teil(K, dreh([[0.001, -0.02], [0.1, -0.005], [0.175, 0.045], [0.226, 0.13], [0.24, 0.22], [0.215, 0.32], [0.13, 0.4], [0.001, 0.42]], 40), haut, 0.02, 0, 0, 0.95, 1, 1.04);
  teil(K, kugel, mat('Nase', 0xee8a72), 0.268, 0.165, 0, 0.058, 0.049, 0.054);
  for (const s of [-1, 1]) {
    teil(K, kugel, mat('Wange', 0xf08a78), 0.196, 0.118, 0.125 * s, 0.032, 0.034, 0.05); teil(K, kugel, haut, -0.01, 0.18, 0.248 * s, 0.045, 0.062, 0.028); teil(K, saum(0.012, 0.004), gold, 0, 0.112, 0.262 * s); teil(K, klein, tuerkis, 0, 0.074, 0.264 * s, 0.024, 0.031, 0.024);
    auge(B, K, 'RW_', s, 0.2, 0.236, 0.088 * s, s < 0 ? 1.05 : 1.2, '#4a90c4', 0x22b5a4, 3);
    teil(K, schlauch([[0.222, 0.336, 0.03 * s], [0.238, 0.366 + (s > 0 ? 0.016 : 0), 0.088 * s], [0.196, 0.344, 0.146 * s]], u => 0.019 * Math.sin(Math.PI * (0.18 + 0.72 * u)), 12, 8), rotD);
    teil(K, schlauch([[0.1, 0.33, 0.215 * s], [0.115, 0.27, 0.25 * s], [0.1, 0.2, 0.246 * s], [0.125, 0.17, 0.238 * s]], u => 0.026 * (1.1 - u * 0.75), 12, 8), rot);   // Schläfenlocke
  }
  const mund = knoten('RW_Mund', K, 0.206, 0.066, 0); teil(mund, kugel, mat('Mund', 0x6d1530), 0, 0, 0, 0.024, 0.012, 0.06);
  teil(K, schlauch([[0.164, 0.1, -0.115], [0.2, 0.068, -0.062], [0.212, 0.058, 0], [0.2, 0.07, 0.062], [0.158, 0.11, 0.122]], u => 0.0105 * Math.sin(Math.PI * (0.12 + 0.76 * u)), 20, 8), mat('Lippe', 0xb02a48));
  // Turmfrisur: Rollen an drei federnden Gelenken, oben eine Kringellocke
  const strang = rille(9, 5, 0.035), H0 = knoten(P + 'Haar0', K, -0.03, 0.36, 0), H1 = knoten(P + 'Haar1', H0, -0.025, 0.3, 0.012), H2 = knoten(P + 'Haar2', H1, -0.03, 0.26, 0.02);
  teil(K, kugel, rot, -0.06, 0.265, 0, 0.225, 0.19, 0.25); teil(K, schlauch([[0.02, 0.33, -0.262], [0.17, 0.375, -0.17], [0.226, 0.392, 0], [0.17, 0.38, 0.17], [0.02, 0.33, 0.262]], u => 0.05 * (0.75 + 0.4 * Math.sin(Math.PI * u)), 24, 12), rot);
  const rolle = (e, y, r, h, kipp, x = 0) => { const o = teil(e, strang, rot, x, y, 0, r, h, r * 1.04); o.rotation.set(kipp, y * 9, 0.05); };
  rolle(H0, 0.045, 0.262, 0.105, 0.13); rolle(H0, 0.16, 0.238, 0.098, 0.16); rolle(H0, 0.265, 0.212, 0.09, 0.13); rolle(H1, 0.065, 0.186, 0.082, 0.17); rolle(H1, 0.16, 0.156, 0.074, 0.15); rolle(H2, -0.005, 0.126, 0.066, 0.17); rolle(H2, 0.075, 0.088, 0.054, 0.15);
  teil(H2, schlauch([[0, 0.1, 0], [0.03, 0.17, 0.01], [-0.02, 0.215, 0], [-0.055, 0.17, -0.01], [-0.01, 0.14, 0]], u => 0.02 * (1.1 - 0.6 * u), 18, 8), rot);
  const tafel = knoten(P + 'Tafel', H0, 0.246, 0.16, 0); tafel.rotation.z = 0.12; { const g = new THREE.CapsuleGeometry(0.066, 0.2, 6, 20); const t = teil(tafel, g, mat('TafelGold', 0xdb9c2c), 0, 0, 0, 0.45, 1, 1); t.rotation.x = Math.PI / 2; t.scale.set(0.42, 1, 1); }
  for (let i = 0; i < 3; i++) {
    const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d'), g = x.createRadialGradient(40, 36, 4, 48, 48, 50); g.addColorStop(0, '#fffbe0'); g.addColorStop(1, i === 1 ? '#ffd84a' : '#f3d68e'); x.fillStyle = g; x.fillRect(0, 0, 96, 96); x.fillStyle = '#6b2a16'; x.font = '62px Slackey, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(i + 1), 48, 52);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; const kn = teil(tafel, new THREE.CylinderGeometry(0.042, 0.042, 0.02, 24), gold, 0.03, 0, (1 - i) * 0.094); kn.rotation.z = Math.PI / 2; teil(tafel, new THREE.CircleGeometry(0.036, 24), mat('SchildKnopf' + i, 0xffffff, tex), 0.0415, 0, (1 - i) * 0.094).rotation.y = Math.PI / 2;
  }
  { const n = knoten('W_Stricknadel', H1, 0, 0.08, 0); n.rotation.set(1.05, 0, 0.12); teil(n, new THREE.CylinderGeometry(0.0125, 0.0125, 0.64, 10), mat('Nadel')); teil(n, klein, tuerkis, 0, 0.33, 0, 0.034, 0.034, 0.034); }
  return B.root;
}

// ---------- Pelle Pauke, 44, Paketbote mit Übergepäck ----------
const PELLE_RIG = { P: 'PR_', hz: 0.54, sole: 0.1, thigh: 0.23, shin: 0.21, stride: 0.55, knee: 0.9, abd: 0.4, mouth: 'RP_Mund', eyes: ['RP_AugeL', 'RP_AugeR'], lider: ['RP_LidL', 'RP_LidR'], baelle: ['RP_BallL', 'RP_BallR'],
  feder: [['PR_BartL', 1.1], ['PR_BartR', 1.1], ['PR_Locke', 2.4], ['PR_Paket', 0.35]], gang: { eR: 0.4, eL: 0.4 }, huefte: 0.05, lidOffen: 0.62 };
function bauPelle() {
  const B = kasten('P_', 'PWurzel'), { mat, knoten, teil } = B, P = 'PR_';
  const haut = mat('Haut', 0xf8c4a8), bart = mat('Haar', 0xdb7a30), stoff = mat('Uniform', 0xf0b930), stoffD = mat('UniformTief', 0xc08318), stoffH = mat('UniformHell', 0xf8d262), gruen = mat('Hose', 0x43754f), leder = mat('Leder', 0x8a5530), gold = mat('Gold', 0xf6c445), creme = mat('Kragen', 0xfff3da);
  const rig = knoten('PRig', B.root), body = knoten(P + 'Body', rig);
  beine(B, body, P, 0.54, 0.23, 0.21, 0.125, (h, kn, f, s) => { teil(h, dreh([[0.001, 0.08], [0.09, 0.06], [0.096, -0.08], [0.088, -0.22], [0.05, -0.28], [0.001, -0.29]], 24), gruen); teil(kn, dreh([[0.001, 0.07], [0.08, 0.04], [0.09, -0.05], [0.088, -0.17], [0.001, -0.175]], 24), gruen); teil(kn, saum(0.086, 0.014), mat('HoseTief', 0x2f5538), 0, -0.158, 0).rotation.x = Math.PI / 2; schuh(B, f, mat('Schuh', 0x7a4630), mat('Sohle', 0x3a2018), 1.18, 1.25); for (let i = 0; i < 3; i++) teil(f, new THREE.CapsuleGeometry(0.007, 0.05, 3, 6), creme, 0.075 + i * 0.032, 0.036 - i * 0.013, 0).rotation.x = Math.PI / 2; });
  const T = knoten(P + 'Torso', body, 0, 0.54, 0);
  teil(T, dreh([[0.001, -0.07], [0.17, -0.06], [0.195, 0.02], [0.245, 0.18], [0.345, 0.38], [0.408, 0.56], [0.395, 0.7], [0.29, 0.81], [0.14, 0.86], [0.001, 0.87]], 56), stoff, 0, 0, 0, 0.86, 1, 1.1);
  teil(T, dreh([[0.175, -0.045], [0.212, -0.03], [0.218, 0.035], [0.186, 0.055]], 40), leder, 0, 0, 0, 0.92, 1, 1.12); teil(T, new THREE.BoxGeometry(0.03, 0.1, 0.12), gold, 0.198, 0.002, 0); teil(T, new THREE.BoxGeometry(0.036, 0.05, 0.066), leder, 0.2, 0.002, 0); teil(T, kugel, leder, 0.09, 0.0, -0.225, 0.07, 0.075, 0.04);
  teil(T, schlauch([[0.262, 0.8, 0], [0.345, 0.66, 0], [0.352, 0.54, 0], [0.292, 0.36, 0], [0.208, 0.14, 0], [0.178, 0.06, 0]], 0.0075, 22, 6), stoffD);
  for (const [x, y] of [[0.352, 0.6], [0.32, 0.45], [0.258, 0.29], [0.203, 0.15]]) knopf(B, T, gruen, x, y, -0.045, 0.026);
  { const t = knoten('P_Tasche', T, 0.31, 0.6, 0.17); t.rotation.set(0, -0.5, -0.12); teil(t, new THREE.CapsuleGeometry(0.035, 0.1, 5, 14), stoffH, 0, -0.03, 0, 0.35, 1, 2.1); teil(t, new THREE.BoxGeometry(0.03, 0.04, 0.16), stoffH, 0.006, 0.045, 0); knopf(B, t, gruen, 0.018, -0.025, 0, 0.026); teil(t, new THREE.CylinderGeometry(0.008, 0.008, 0.09, 8), mat('StiftRot', 0xd23c30), 0, 0.09, 0.03); teil(t, new THREE.CylinderGeometry(0.008, 0.008, 0.08, 8), mat('StiftBlau', 0x2f78c8), 0, 0.085, 0.055); }
  teil(T, dreh([[0.12, 0.8], [0.2, 0.79], [0.205, 0.825], [0.135, 0.88]], 32), creme, 0.01, 0, 0); teil(T, dreh([[0.001, 0], [0.02, -0.015], [0.03, -0.09], [0.001, -0.125]], 12), mat('Krawatte', 0x2f6b48), 0.225, 0.81, 0, 0.55, 1, 1.2).rotation.z = 0.5;
  for (const s of [-1, 1]) for (const [y, w] of [[0.3, 0.9], [0.22, 1.3]]) teil(T, schlauch([[Math.cos(w) * 0.23, y - 0.1, Math.sin(w) * 0.26 * s], [Math.cos(w) * 0.265, y, Math.sin(w) * 0.31 * s], [Math.cos(w) * 0.31, y + 0.12, Math.sin(w) * 0.37 * s]], u => 0.011 * Math.sin(Math.PI * (0.1 + 0.85 * u)), 10, 6), stoffD);
  for (const [k, s] of [['L', -1], ['R', 1]]) {
    const sch = knoten(P + 'Schulter' + k, T, 0, 0.66, 0.4 * s), el = knoten(P + 'Ellbogen' + k, sch, 0, -0.27, 0);
    teil(sch, dreh([[0.001, 0.13], [0.09, 0.1], [0.125, 0.01], [0.112, -0.13], [0.098, -0.26], [0.06, -0.33], [0.001, -0.35]], 28), stoff); teil(el, dreh([[0.001, 0.1], [0.07, 0.07], [0.1, -0.02], [0.092, -0.16], [0.001, -0.165]], 28), stoff);
    teil(el, dreh([[0.07, -0.13], [0.108, -0.135], [0.116, -0.18], [0.106, -0.22], [0.06, -0.215]], 28), stoffH); hand(B, el, haut, -0.2, s, 1.55);
  }
  { const p = knoten(P + 'Paket', T, -0.38, 0.52, 0); p.rotation.set(0.05, 0, 0.06); const karton = mat('Karton', 0xdda66a), k = new THREE.BoxGeometry(0.42, 0.62, 0.66, 1, 1, 1);   // Paket auf dem Rücken; hinten guckt etwas heraus
    teil(p, k, karton, -0.14, 0, 0); for (const y of [-0.13, 0.17]) teil(p, new THREE.BoxGeometry(0.43, 0.05, 0.67), mat('Klebeband', 0xf6e3b8), -0.14, y, 0); teil(p, new THREE.BoxGeometry(0.43, 0.64, 0.05), mat('Klebeband'), -0.14, 0, 0.12); teil(p, kugel, mat('Schwarz', 0x1c1024), -0.355, 0.03, -0.14, 0.012, 0.062, 0.1);
    for (const s of [-1, 1]) { teil(p, klein, mat('GuckAuge', 0xffe04a), -0.366, 0.03, -0.14 + 0.036 * s, 0.01, 0.028, 0.024); teil(p, klein, mat('Schwarz'), -0.375, 0.03, -0.14 + 0.036 * s, 0.006, 0.016, 0.01); teil(T, schlauch([[-0.3, 0.76, 0.24 * s], [-0.05, 0.875, 0.235 * s], [0.18, 0.79, 0.23 * s], [0.268, 0.6, 0.255 * s], [0.12, 0.36, 0.33 * s], [-0.22, 0.34, 0.27 * s]], 0.024, 30, 8), leder); } }
  const K = knoten(P + 'Head', T, 0, 0.84, 0);
  teil(K, dreh([[0.001, -0.02], [0.1, -0.01], [0.156, 0.05], [0.17, 0.14], [0.162, 0.25], [0.13, 0.34], [0.07, 0.392], [0.001, 0.405]], 40), haut, 0.02, 0, 0, 0.98, 1, 1.02); teil(K, new THREE.CylinderGeometry(0.115, 0.13, 0.1, 24), haut, 0, -0.02, 0);
  teil(K, kugel, mat('Nase', 0xf08c74), 0.212, 0.155, 0, 0.064, 0.055, 0.06);
  for (const s of [-1, 1]) {
    teil(K, kugel, haut, 0, 0.17, 0.176 * s, 0.045, 0.062, 0.026); teil(K, kugel, mat('Wange', 0xf08a78), 0.15, 0.13, 0.098 * s, 0.03, 0.03, 0.036); auge(B, K, 'RP_', s, 0.138, 0.226, 0.062 * s, s < 0 ? 0.76 : 0.84, '#6fa04a', 0xf8c4a8, 0, 0.62);
    teil(K, schlauch([[0.168, 0.3, 0.012 * s], [0.18, 0.326, 0.06 * s], [0.13, 0.302, 0.118 * s]], u => 0.029 * Math.sin(Math.PI * (0.2 + 0.66 * u)), 12, 8), bart);
    const b = knoten(P + 'Bart' + (s < 0 ? 'L' : 'R'), K, 0.18, 0.112, 0); teil(b, schlauch([[0.03, 0.006, 0], [0.04, -0.018, 0.07 * s], [0.012, -0.03, 0.17 * s], [-0.03, 0.0, 0.265 * s], [-0.045, 0.07, 0.305 * s], [-0.035, 0.115, 0.275 * s], [-0.02, 0.096, 0.246 * s]], u => 0.062 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.22 + u * 0.72)), 0.8) + 0.008, 34, 14), bart);
    for (let i = 0; i < 3; i++) teil(b, schlauch([[0.085 - i * 0.004, 0.026 - i * 0.03, 0.03 * s], [0.07 - i * 0.004, 0.01 - i * 0.03, 0.12 * s], [0.014, 0.0 - i * 0.02, 0.22 * s]], u => 0.006 * Math.sin(Math.PI * (0.1 + 0.8 * u)), 12, 6), mat('HaarTief', 0xa8531c));
  }
  const mund = knoten('RP_Mund', K, 0.158, 0.05, 0); teil(mund, kugel, mat('Mund', 0x6d1530), 0, 0, 0, 0.026, 0.013, 0.05);
  const lo = knoten(P + 'Locke', K, 0.02, 0.39, 0); teil(lo, schlauch([[0, -0.01, 0], [-0.03, 0.05, 0], [0.01, 0.105, 0], [0.06, 0.085, 0], [0.05, 0.04, 0], [0.02, 0.055, 0]], u => 0.019 * (1.15 - 0.6 * u), 22, 8), bart);
  return B.root;
}

// ---------- Juno Quint, 29, Klavierstimmerin ----------
const JUNO_RIG = { P: 'JR_', hz: 0.94, sole: 0.115, thigh: 0.42, shin: 0.405, stride: 0.36, knee: 0.85, abd: 0.13, mouth: 'RJ_Mund', eyes: ['RJ_AugeL', 'RJ_AugeR'], lider: ['RJ_LidL', 'RJ_LidR'], baelle: ['RJ_BallL', 'RJ_BallR'],
  feder: [['JR_Haar0', 0.8], ['JR_Haar1', 1.7], ['JR_Tasche', 1.3]], gang: { eR: 0.3, eL: 0.3 }, huefte: 0.11 };
function bauJuno() {
  const B = kasten('J_', 'JWurzel'), { mat, knoten, teil } = B, P = 'JR_';
  const haut = mat('Haut', 0xae6c46), haar = mat('Haar', 0x33c6cb), haarD = mat('HaarTief', 0x1c8fa2), stoff = mat('Overall', 0xf57f2c), stoffD = mat('OverallTief', 0xc4541c), creme = mat('Kragen', 0xffe9b8), gold = mat('Messing', 0xf2b233), lila = mat('Leder', 0x5b3a78);
  const rig = knoten('JRig', B.root), body = knoten(P + 'Body', rig);
  beine(B, body, P, 0.94, 0.42, 0.405, 0.088, (h, kn, f, s) => { teil(h, dreh([[0.001, 0.09], [0.085, 0.06], [0.098, -0.06], [0.082, -0.24], [0.066, -0.4], [0.04, -0.47], [0.001, -0.48]], 28), stoff); teil(kn, dreh([[0.001, 0.065], [0.055, 0.04], [0.066, -0.04], [0.074, -0.18], [0.112, -0.33], [0.134, -0.395], [0.12, -0.4], [0.001, -0.36]], 32), stoff); teil(kn, saum(0.13, 0.011), creme, 0, -0.38, 0).rotation.x = Math.PI / 2;
    teil(kn, schlauch([[0.062, -0.08, 0], [0.078, -0.2, 0.01 * s], [0.108, -0.33, 0.02 * s]], u => 0.01 * Math.sin(Math.PI * (0.1 + 0.8 * u)), 10, 6), stoffD); schuh(B, f, mat('Schuh', 0xfbf6ea), haar, 1.05, 1); });
  const T = knoten(P + 'Torso', body, 0, 0.94, 0);
  teil(T, dreh([[0.001, -0.08], [0.13, -0.075], [0.178, -0.01], [0.17, 0.09], [0.125, 0.2], [0.132, 0.3], [0.165, 0.42], [0.158, 0.52], [0.1, 0.59], [0.001, 0.61]], 48), stoff, 0, 0, 0, 0.84, 1, 1.05);
  teil(T, dreh([[0.115, 0.165], [0.15, 0.17], [0.152, 0.225], [0.118, 0.232]], 36), lila, 0, 0, 0, 0.9, 1, 1.05); knopf(B, T, gold, 0.138, 0.198, 0, 0.042); teil(T, schlauch([[0.092, 0.585, 0], [0.135, 0.47, 0], [0.122, 0.34, 0], [0.112, 0.24, 0]], 0.0075, 16, 6), creme); teil(T, schlauch([[0.13, 0.16, 0], [0.152, 0.05, 0], [0.138, -0.04, 0]], 0.0075, 10, 6), creme); teil(T, new THREE.CapsuleGeometry(0.011, 0.03, 4, 8), gold, 0.143, 0.44, 0);
  teil(T, dreh([[0.05, 0.545], [0.115, 0.535], [0.14, 0.575], [0.1, 0.625], [0.052, 0.63]], 32), creme); teil(T, new THREE.CylinderGeometry(0.044, 0.05, 0.16, 20), haut, 0, 0.66, 0);
  for (const [k, s] of [['L', -1], ['R', 1]]) {
    const sch = knoten(P + 'Schulter' + k, T, 0, 0.505, 0.178 * s), el = knoten(P + 'Ellbogen' + k, sch, 0, -0.29, 0);
    teil(sch, dreh([[0.001, 0.066], [0.045, 0.05], [0.062, 0], [0.054, -0.14], [0.047, -0.28], [0.03, -0.33], [0.001, -0.34]], 24), stoff); teil(el, dreh([[0.001, 0.05], [0.034, 0.035], [0.048, -0.02], [0.05, -0.18], [0.001, -0.185]], 24), stoff); teil(el, dreh([[0.04, -0.165], [0.064, -0.17], [0.07, -0.2], [0.06, -0.225], [0.035, -0.22]], 24), creme); hand(B, el, haut, -0.205, s, 0.98);
  }
  { const t = knoten(P + 'Tasche', T, 0.01, 0.1, -0.24); teil(T, schlauch([[0.02, 0.57, 0.12], [0.142, 0.44, 0.03], [0.135, 0.28, -0.1], [0.06, 0.13, -0.2], [-0.04, 0.15, -0.215], [-0.13, 0.35, -0.06], [-0.1, 0.52, 0.08], [0.0, 0.585, 0.12]], 0.0125, 40, 8), mat('Gurt', 0x7b5aa8));   // Klaviertasche an der Hüfte
    teil(t, new THREE.BoxGeometry(0.34, 0.24, 0.07), lila, 0, -0.1, 0); for (let i = 0; i < 7; i++) teil(t, new THREE.BoxGeometry(0.038, 0.125, 0.012), mat('Taste', 0xfffdf4), -0.126 + i * 0.042, -0.143, -0.037); for (const i of [0, 1, 3, 4, 5]) teil(t, new THREE.BoxGeometry(0.022, 0.07, 0.014), mat('Schwarz', 0x1c1024), -0.105 + i * 0.042, -0.115, -0.045); }
  const K = knoten(P + 'Head', T, 0, 0.7, 0);
  teil(K, dreh([[0.001, -0.02], [0.05, -0.015], [0.1, 0.03], [0.14, 0.11], [0.155, 0.2], [0.148, 0.3], [0.1, 0.375], [0.001, 0.395]], 40), haut, 0.015, 0, 0, 1, 1, 0.98);
  teil(K, schlauch([[0.155, 0.2, 0], [0.178, 0.165, 0], [0.19, 0.135, 0]], u => 0.014 + 0.013 * u, 10, 10), haut); teil(K, klein, haut, 0.182, 0.133, 0, 0.024, 0.02, 0.031);
  for (const s of [-1, 1]) {
    teil(K, kugel, mat('Wange', 0xc85a48), 0.117, 0.108, 0.082 * s, 0.026, 0.025, 0.032); auge(B, K, 'RJ_', s, 0.118, 0.222, 0.062 * s, s < 0 ? 0.8 : 0.88, '#a8742c', 0xf2a23a, 3);
    teil(K, schlauch([[0.148, 0.3, 0.018 * s], [0.152, 0.322, 0.062 * s], [0.1, 0.298, 0.114 * s]], u => 0.013 * Math.sin(Math.PI * (0.18 + 0.72 * u)), 12, 8), mat('Braue', 0x2a1620));
    const h = knoten('J_Horn' + s, K, 0, 0.18, 0.135 * s); h.rotation.set(-0.16 * s, 0, 0); const g = teil(h, new THREE.LatheGeometry([[0.022, 0], [0.026, 0.04], [0.036, 0.08], [0.06, 0.115], [0.1, 0.14], [0.112, 0.146], [0.108, 0.15], [0.09, 0.138], [0.05, 0.108], [0.02, 0.06], [0.001, 0.05]].map(p => new THREE.Vector2(...p)), 30), gold, 0, 0, 0); g.rotation.x = Math.PI / 2 * s; teil(h, new THREE.CircleGeometry(0.05, 20), mat('Schwarz'), 0, 0, 0.108 * s).rotation.y = s > 0 ? 0 : Math.PI;
  }
  teil(K, schlauch([[0, 0.18, -0.152], [0.02, 0.33, -0.16], [0.03, 0.43, 0], [0.02, 0.33, 0.16], [0, 0.18, 0.152]], 0.0165, 30, 8), gold);
  const mund = knoten('RJ_Mund', K, 0.136, 0.062, 0); teil(mund, kugel, mat('Mund', 0x6d1530), 0, 0, 0, 0.02, 0.009, 0.036); teil(mund, schlauch([[0.002, 0.004, -0.044], [0.018, 0.013, -0.014], [0.018, 0.009, 0], [0.018, 0.013, 0.014], [0.0, 0.007, 0.046]], u => 0.0095 * Math.sin(Math.PI * (0.1 + 0.8 * u)), 16, 8), mat('Lippe', 0xcc4456)); teil(mund, schlauch([[0.002, -0.001, -0.04], [0.017, -0.012, 0], [0.0, 0.002, 0.042]], u => 0.011 * Math.sin(Math.PI * (0.1 + 0.8 * u)), 14, 8), mat('Lippe'));
  // Lockenwolke: jede Locke trägt einen Kringel; hinten weht der Schweif
  const H0 = knoten(P + 'Haar0', K, -0.02, 0.33, 0), H1 = knoten(P + 'Haar1', H0, -0.2, 0.13, 0);
  const locke = (e, x, y, z, r) => { teil(e, kugel, haar, x, y, z, r, r * 0.97, r); const n = V3(x + 0.05, y - 0.02, z).normalize(), q = new THREE.Quaternion().setFromUnitVectors(V3(1, 0, 0), n), p = []; for (let i = 0; i <= 14; i++) { const w = i * 0.62, rr = r * 0.62 * (1 - i / 17), v = V3(Math.sqrt(Math.max(0, 1 - (rr / r) ** 2)) * r * 0.985, Math.cos(w) * rr, Math.sin(w) * rr).applyQuaternion(q); p.push([x + v.x, y + v.y, z + v.z]); } teil(e, schlauch(p, r * 0.055 + 0.002, 34, 6), haarD); };
  for (const [x, y, z, r] of [[0.0, 0.17, 0, 0.15], [0.05, 0.1, -0.13, 0.12], [0.05, 0.1, 0.13, 0.12], [-0.12, 0.14, -0.13, 0.125], [-0.12, 0.14, 0.13, 0.125], [-0.13, 0.0, -0.1, 0.12], [-0.13, 0.0, 0.1, 0.12], [0.1, 0.17, 0.0, 0.105], [-0.1, 0.24, 0, 0.13], [-0.15, -0.09, 0, 0.12], [0.11, 0.02, -0.095, 0.058], [0.135, 0.035, -0.03, 0.062], [0.135, 0.033, 0.04, 0.06], [0.105, 0.018, 0.1, 0.055]]) locke(H0, x, y, z, r);
  for (const [x, y, z, r] of [[-0.04, 0.0, 0, 0.12], [-0.17, -0.04, 0.02, 0.095], [-0.27, -0.1, 0.03, 0.07], [-0.34, -0.06, 0.02, 0.048]]) locke(H1, x, y, z, r);
  { const g = knoten('J_Gabel', H0, -0.06, 0.2, -0.12); g.rotation.set(-0.7, 0, 0.3); const st = mat('GabelStahl', 0xcfdde8); teil(g, new THREE.CylinderGeometry(0.0095, 0.0095, 0.16, 10), st, 0, 0.06, 0); teil(g, schlauch([[0, 0.33, -0.042], [0, 0.19, -0.042], [0, 0.145, 0], [0, 0.19, 0.042], [0, 0.33, 0.042]], 0.0105, 26, 10), st); }
  return B.root;
}
// ---------- Baronin von Knäck, Knäckebrot ----------
const KLEIN = /xbox/i.test(navigator.userAgent || '') || !!(navigator.deviceMemory && navigator.deviceMemory <= 4), BROT_BILDER = new Map();   // wenig Grafikspeicher: halbe Bildgröße
function brotBild(w, h, saat = 7) { if (!BROT_BILDER.has(saat)) { const t = brotMalen(w, h, saat); t.dispose = () => {}; BROT_BILDER.set(saat, t); } return BROT_BILDER.get(saat); }   // einmal malen, alle teilen es
function brotMalen(w, h, saat) {   // Knäckebrot: geröstete Ränder, Löcher mit Schatten und Licht, Körner
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); const x = c.getContext('2d'), H = c.height; let z = saat; const r = () => (z = (z * 16807) % 2147483647) / 2147483647;
  x.fillStyle = '#f0c07a'; x.fillRect(0, 0, 512, H); for (let i = 0; i < 130; i++) { x.fillStyle = ['rgba(255,226,166,0.35)', 'rgba(196,122,54,0.22)'][i % 2]; x.beginPath(); x.ellipse(r() * 512, r() * H, 20 + r() * 50, 12 + r() * 26, r() * 3, 0, 7); x.fill(); }
  for (const [a, b, u, v] of [[0, 0, 90, 0], [512, 0, 422, 0], [0, 0, 0, 90], [0, H, 0, H - 90]]) { const g = x.createLinearGradient(a, b, u, v); g.addColorStop(0, 'rgba(142,72,22,0.75)'); g.addColorStop(1, 'rgba(142,72,22,0)'); x.fillStyle = g; x.fillRect(0, 0, 512, H); }
  for (let j = 0; j < H / 74 - 1; j++) for (let i = 0; i < 6; i++) { const px = 62 + i * 78 + (j % 2 ? 14 : -14) + r() * 6, py = 58 + j * 74 + r() * 6; x.fillStyle = '#ffe2a6'; x.beginPath(); x.ellipse(px + 2, py + 6, 17, 12, 0, 0, 7); x.fill(); x.fillStyle = '#9a5a26'; x.beginPath(); x.ellipse(px, py, 16, 11, 0, 0, 7); x.fill(); x.fillStyle = '#6a3816'; x.beginPath(); x.ellipse(px, py - 2, 11, 6, 0, 0, 7); x.fill(); }
  for (let i = 0; i < 90; i++) { x.save(); x.translate(r() * 512, r() * H); x.rotate(r() * 3); x.fillStyle = ['#fff3cf', '#7a4a22', '#ffe0a0'][i % 3]; x.beginPath(); x.ellipse(0, 0, 9, 4, 0, 0, 7); x.fill(); x.restore(); }
  let bild = c; if (KLEIN) { bild = document.createElement('canvas'); bild.width = 256; bild.height = Math.round(H / 2); bild.getContext('2d').drawImage(c, 0, 0, 256, bild.height); c.width = c.height = 0; }
  const t = new THREE.CanvasTexture(bild); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = KLEIN ? 1 : 4; return t;
}
function brotForm(w, h, d, zacken = 7) {   // Scheibe mit gewelltem Rand, Vorderseite nach +x, Unterkante bei y = 0
  const sh = new THREE.Shape(), p = [], m = Math.round(zacken * h / w); const wel = i => (i % 2 ? 0.018 : -0.012) * Math.min(1, w * 1.4);
  for (let i = 0; i < zacken * 2; i++) p.push([-w / 2 + w * i / zacken / 2, wel(i)]); for (let i = 0; i < m * 2; i++) p.push([w / 2 - wel(i), h * i / m / 2]); for (let i = 0; i < zacken * 2; i++) p.push([w / 2 - w * i / zacken / 2, h - wel(i)]); for (let i = 0; i < m * 2; i++) p.push([-w / 2 + wel(i), h - h * i / m / 2]);
  const k = new THREE.CatmullRomCurve3(p.map(([x, y]) => V3(x, y, 0)), true).getPoints(p.length * 3); k.forEach((v, i) => i ? sh.lineTo(v.x, v.y) : sh.moveTo(v.x, v.y));
  const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelThickness: 0.02 * Math.min(1, w * 1.3), bevelSize: 0.018 * Math.min(1, w * 1.3), bevelSegments: 3, curveSegments: 4 }); g.translate(0, 0, -d / 2);
  const q = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < q.count; i++) uv.setXY(i, Math.min(0.995, Math.max(0.005, q.getX(i) / w + 0.5)), Math.min(0.995, Math.max(0.005, q.getY(i) / h))); g.rotateY(Math.PI / 2); return g;
}
const KNAECK_RIG = { P: 'KR_', hz: 0.56, sole: 0.09, thigh: 0.24, shin: 0.23, stride: 0.5, knee: 0.9, abd: 0.3, mouth: 'RK_Mund', eyes: ['RK_AugeL', 'RK_AugeR'], lider: ['RK_LidL', 'RK_LidR'], baelle: ['RK_BallL', 'RK_BallR'],
  feder: [['KR_Umhang', 0.9], ['KR_Jabot', 1.4], ['KR_Kette', 2.4]], gang: { eR: 0.5, eL: 0.3 }, huefte: 0.12 };
function bauKnaeck() {
  const B = kasten('K_', 'KWurzel'), { mat, knoten, teil } = B, P = 'KR_', W = 0.84, H = 1.34;
  const brot = mat('Brot', 0xffffff, brotBild(W, H)), strumpf = mat('Strumpf', 0x3b2656), butter = mat('Butter', 0xffd93b), gruen = mat('Schuh', 0x2f9a63), weiss = mat('Handschuh', 0xfff6e4), rot = mat('Samt', 0xcb2a40), braun = mat('Braue', 0x5a2a18);
  const rig = knoten('KRig', B.root), body = knoten(P + 'Body', rig);
  beine(B, body, P, 0.56, 0.24, 0.23, 0.13, (h, kn, f, s) => { teil(h, new THREE.CapsuleGeometry(0.032, 0.22, 5, 12), strumpf, 0, -0.1, 0); teil(kn, new THREE.CapsuleGeometry(0.029, 0.2, 5, 12), strumpf, 0, -0.1, 0);
    teil(f, schlauch([[-0.05, 0.0, 0], [0.02, -0.03, 0], [0.13, -0.05, 0], [0.24, -0.035, 0], [0.285, 0.03, 0], [0.25, 0.075, 0]], u => 0.058 * (1.15 - u * 0.85), 26, 12), gruen); teil(f, kugel, gruen, -0.005, 0.005, 0, 0.066, 0.056, 0.052); teil(f, klein, butter, 0.238, 0.088, 0, 0.026, 0.026, 0.026); teil(f, new THREE.CylinderGeometry(0.02, 0.014, 0.07, 10), mat('Absatz', 0x175a43), -0.035, -0.055, 0); });
  const T = knoten(P + 'Torso', body, 0, 0.56, 0); teil(T, brotForm(W, H, 0.1), brot, 0, -0.06, 0);
  for (const [k, s] of [['L', -1], ['R', 1]]) {
    const sch = knoten(P + 'Schulter' + k, T, 0.02, 0.6, 0.475 * s), el = knoten(P + 'Ellbogen' + k, sch, 0, -0.25, 0); teil(sch, new THREE.CapsuleGeometry(0.03, 0.23, 5, 12), strumpf, 0, -0.11, 0); teil(el, new THREE.CapsuleGeometry(0.027, 0.17, 5, 12), strumpf, 0, -0.08, 0); teil(el, saum(0.04, 0.016), weiss, 0, -0.175, 0).rotation.x = Math.PI / 2; hand(B, el, weiss, -0.18, s, 1.05);
    if (k === 'R') { const m = knoten('K_Messer', el, 0.035, -0.235, 0); m.rotation.z = -1.35; teil(m, new THREE.CapsuleGeometry(0.02, 0.2, 5, 12), mat('Griff', 0x8a5530), 0, -0.02, 0); const kl = new THREE.Shape(); kl.moveTo(-0.032, 0); kl.lineTo(0.03, 0); kl.quadraticCurveTo(0.062, 0.3, 0.04, 0.42); kl.quadraticCurveTo(0.0, 0.5, -0.03, 0.42); kl.lineTo(-0.032, 0); const kg = new THREE.ExtrudeGeometry(kl, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 2, curveSegments: 10 }); kg.translate(0, 0, -0.006); teil(m, kg, mat('KlingeStahl', 0xd4e2ea), 0, 0.12, 0); teil(m, kugel, butter, 0.01, 0.55, 0, 0.066, 0.075, 0.05); teil(m, kugel, butter, 0.03, 0.48, 0, 0.03, 0.05, 0.034); }
  }
  // Gesicht
  for (const s of [-1, 1]) { teil(T, kugel, mat('Wange', 0xe8694f), 0.062, 0.7, 0.24 * s, 0.018, 0.045, 0.066); auge(B, T, 'RK_', s, 0.068, 0.86, 0.15 * s, s < 0 ? 1.35 : 1.5, '#8f3fb0', 0xb4644a, 3, 0.24);
    teil(T, schlauch(s < 0 ? [[0.12, 0.965, -0.02], [0.125, 1.0, -0.12], [0.1, 1.045, -0.28]] : [[0.12, 0.99, 0.03], [0.135, 1.05, 0.16], [0.1, 1.06, 0.31]], u => 0.026 * Math.sin(Math.PI * (0.14 + 0.72 * u)), 16, 10), braun); }
  const mo = teil(T, saum(0.142, 0.017), butter, 0.115, 0.86, 0.158); mo.rotation.y = Math.PI / 2; 
  { const k = knoten(P + 'Kette', T, 0.11, 0.8, 0.29); for (let i = 0; i < 9; i++) teil(k, klein, butter, 0.004 * i, -0.036 * i, 0.02 * Math.sin(i * 0.5) + 0.006 * i, 0.011, 0.011, 0.011); }
  teil(T, schlauch([[0.06, 0.86, 0.004], [0.11, 0.79, 0.0], [0.13, 0.735, 0]], u => 0.026 + 0.022 * u, 12, 12), mat('Nase', 0xdf9a55)); teil(T, kugel, mat('Nase'), 0.128, 0.725, 0, 0.046, 0.042, 0.05);
  const mund = knoten('RK_Mund', T, 0.062, 0.585, 0.01); teil(mund, kugel, mat('Mund', 0x5a0f24), 0, 0, 0, 0.026, 0.017, 0.12); teil(mund, schlauch([[0.0, 0.006, -0.155], [0.022, 0.022, -0.05], [0.024, 0.012, 0], [0.022, 0.024, 0.05], [0.0, 0.05, 0.165]], u => 0.019 * Math.sin(Math.PI * (0.1 + 0.8 * u)), 22, 10), mat('Lippe', 0x9c2444)); teil(mund, schlauch([[0.0, 0.0, -0.145], [0.024, -0.022, 0], [0.0, 0.044, 0.158]], u => 0.021 * Math.sin(Math.PI * (0.1 + 0.8 * u)), 20, 10), mat('Lippe'));
  // Spitzenjabot und Schleife
  const J = knoten(P + 'Jabot', T, 0.075, 0.43, 0); for (const [y, b, d] of [[-0.05, 0.125, 0.05], [-0.115, 0.11, 0.04], [-0.175, 0.09, 0.03]]) { const p = []; for (let i = 0; i <= 12; i++) p.push([d * 0.35 + 0.012 * (i % 2), y + 0.012 * (i % 2), -b + 2 * b * i / 12]); teil(J, schlauch(p, u => 0.034 * (0.7 + 0.3 * Math.sin(Math.PI * u)), 40, 10), weiss); }
  for (const s of [-1, 1]) { const o = teil(J, dreh([[0.012, 0], [0.04, 0.035], [0.074, 0.12], [0.05, 0.142], [0.001, 0.125]], 18), rot, 0.035, 0.0, 0, 0.62, 1, 1); o.rotation.x = Math.PI / 2 * s; } teil(J, kugel, butter, 0.066, 0, 0, 0.03, 0.036, 0.034);
  // Butterkrone: sitzt am Kopfgelenk und wackelt mit
  const K = knoten(P + 'Head', T, 0, 1.29, 0); K.rotation.x = 0; {
    const g = new THREE.CylinderGeometry(1, 0.88, 1, 60, 4, true), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i) + 0.5, z = q.getZ(i), w = Math.atan2(z, x), zack = 0.1 + 0.13 * Math.pow(Math.abs(Math.cos(w * 2.5)), 1.6); q.setXYZ(i, x * 0.115, y * zack, z * 0.215); } g.computeVertexNormals(); const m = mat('KroneButter', 0xffd23a); m.side = THREE.DoubleSide; teil(K, g, m, 0, 0, 0); teil(K, kugel, butter, 0, 0.02, 0, 0.115, 0.04, 0.215);
    for (let i = 0; i < 5; i++) { const w = i * Math.PI * 2 / 5; teil(K, klein, i % 2 ? rot : gruen, Math.cos(w) * 0.12, 0.25, Math.sin(w) * 0.222, 0.027, 0.027, 0.027); } for (const [z, l] of [[-0.1, 0.1], [0.05, 0.07], [0.15, 0.12]]) teil(K, schlauch([[0.09, 0.02, z], [0.108, -l * 0.5, z], [0.104, -l, z]], u => 0.018 + 0.012 * u, 12, 10), butter); teil(K, kugel, rot, 0.122, 0.06, 0, 0.014, 0.022, 0.027); }
  // Umhang: karierte Serviette, in Falten um den Rücken gelegt
  const U = knoten(P + 'Umhang', T, -0.05, 0.98, 0), nu = 46, nv = 16, pos = [], uv = [], idx = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu * 2 - 1, v = j / nv, w = u * 1.42, welle = Math.sin(u * 15) * 0.045 * v, r = 0.1 + 0.36 * v + welle, b = 0.44 + 0.27 * v; pos.push(-Math.cos(w) * r - 0.03, -v * (1.28 + 0.05 * Math.sin(u * 15 + 1)), Math.sin(w) * b); uv.push(i / nu * 3, v * 3); if (i < nu && j < nv) { const a = j * (nu + 1) + i; idx.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1); } }
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#c9283e'; x.fillRect(0, 0, 128, 128); x.fillStyle = 'rgba(255,240,224,0.92)'; x.fillRect(12, 0, 13, 128); x.fillRect(0, 12, 128, 13); x.fillStyle = 'rgba(120,16,44,0.55)'; x.fillRect(70, 0, 26, 128); x.fillRect(0, 70, 128, 26); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; const m = mat('Karo', 0xffffff, t); m.side = THREE.DoubleSide; teil(U, g, m); }
  teil(T, schlauch([[0.02, 1.0, -0.45], [-0.09, 1.05, -0.3], [-0.12, 1.06, 0], [-0.09, 1.05, 0.3], [0.02, 1.0, 0.45]], 0.045, 30, 10), weiss);
  return B.root;
}
// Knäckchen: die kleinen Fieslinge der Baronin (js/kampf3d.js färbt sie nach Laune um)
export function bauKnaeckchen() {
  const B = kasten('F_', 'FWurzel'), { mat, teil } = B, m = mat('Koerper', 0xffffff, brotBild(0.5, 0.86, 23));
  teil(B.root, brotForm(0.5, 0.86, 0.13, 5), m, 0, 0.12, 0);
  for (const s of [-1, 1]) { teil(B.root, new THREE.CapsuleGeometry(0.03, 0.08, 4, 10), mat('Lippe', 0x5a2a18), 0, 0.075, 0.11 * s); teil(B.root, kugel, mat('Lippe'), 0.045, 0.03, 0.11 * s, 0.085, 0.035, 0.05); }
  teil(B.root, kugel, mat('Mund', 0x5a0f24), 0.08, 0.5, 0, 0.03, 0.045, 0.12); for (let i = 0; i < 4; i++) { const z = teil(B.root, new THREE.ConeGeometry(0.022, 0.05, 6), mat('Napf', 0xfff4e0), 0.103, 0.525, -0.066 + i * 0.044); z.rotation.x = Math.PI; }
  return B.root;
}
// welche eigene Figur an wessen Stelle spielt
export const EIGEN = { bernard: { id: 'wilma', rig: WILMA_RIG, bau: bauWilma }, hoagie: { id: 'pelle', rig: PELLE_RIG, bau: bauPelle }, laverne: { id: 'juno', rig: JUNO_RIG, bau: bauJuno }, purple: { id: 'knaeck', rig: KNAECK_RIG, bau: bauKnaeck } };
