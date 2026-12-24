// ============================================================
//  Wilma Zwirn, Aufzugführerin außer Dienst – eigene Figur, komplett im Code modelliert.
//  Aufbau wie die anderen Helden: x vorn, y oben, z zur Seite (L = −z); Gelenke heißen W R _ … (Präfix „WR_“),
//  deshalb laufen alle Bewegungen aus js/echt3d-szene.js (Gehen, Springen, Reden, Mimik) ohne Sonderfälle.
// ============================================================
import * as THREE from 'three';

export const WILMA_RIG = { P: 'WR_', hz: 0.46, sole: 0.09, thigh: 0.19, shin: 0.18, stride: 0.62, knee: 0.95, abd: 0.34, mouth: 'RW_Mund',
  eyes: ['RW_AugeL', 'RW_AugeR'], gang: { eR: 0.45, eL: 0.25 }, zappel: 'knopf' };

export function bauWilma() {
  const mat = (name, c, map) => { const m = new THREE.MeshStandardMaterial({ color: c, map: map || null }); m.name = name; return m; };
  const M = { haut: mat('W_Haut', 0xf3b18c), nase: mat('W_Nase', 0xe57f68), wange: mat('W_Wange', 0xee8270), haar: mat('W_Haar', 0xe9502f), haarD: mat('W_HaarTief', 0xa92a2a),
    rock: mat('W_Uniform', 0x17788f), rockD: mat('W_UniformTief', 0x0f566f), gold: mat('W_Gold', 0xf4b62c), creme: mat('W_Kragen', 0xfff3da), strumpf: mat('W_Strumpf', 0xe9e0cc),
    schuh: mat('W_Schuh', 0x7d2338), schwarz: mat('W_Schwarz', 0x1c1024), weiss: mat('W_Augapfel', 0xfffdf4), lid: mat('W_Lid', 0x2cb8a6), mund: mat('W_Mund', 0x6d1530), tasche: mat('W_Tasche', 0xf3bf3c), holz: mat('W_Nadel', 0xe8d9b0) };
  const knoten = (name, eltern, x, y, z) => { const g = new THREE.Group(); g.name = name; g.position.set(x, y, z); if (eltern) eltern.add(g); return g; };
  const teil = (eltern, geo, m, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, name = '') => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); if (name) o.name = name; eltern.add(o); return o; };
  const kugel = new THREE.SphereGeometry(1, 24, 16), klein = new THREE.SphereGeometry(1, 12, 9);
  const dreh = (p, n = 32) => new THREE.LatheGeometry(new THREE.CatmullRomCurve3(p.map(([r, y]) => new THREE.Vector3(r, y, 0))).getPoints(p.length * 5).map(v => new THREE.Vector2(Math.max(0.0005, v.x), v.y)), n);
  const kapsel = (r, l) => new THREE.CapsuleGeometry(r, l, 5, 14);
  const rohr = (punkte, r, n = 24, rund = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(punkte.map(p => new THREE.Vector3(...p))), n, r, rund);

  const root = new THREE.Group(); root.name = 'WWurzel';
  const rig = knoten('WRig', root, 0, 0, 0), body = knoten('WR_Body', rig, 0, 0, 0);
  // ---- Beine: kurz und flink ----
  for (const [k, s] of [['L', -1], ['R', 1]]) {
    const h = knoten('WR_Hip' + k, body, 0, 0.46, 0.105 * s), kn = knoten('WR_Knie' + k, h, 0, -0.19, 0), f = knoten('WR_Knoechel' + k, kn, 0, -0.18, 0);
    teil(h, kapsel(0.052, 0.14), M.strumpf, 0, -0.09, 0); teil(kn, kapsel(0.046, 0.13), M.strumpf, 0, -0.09, 0);
    teil(f, kugel, M.schuh, 0.055, -0.035, 0, 0.15, 0.062, 0.08); teil(f, kugel, M.schuh, -0.01, 0.01, 0, 0.075, 0.07, 0.07);
    teil(f, new THREE.BoxGeometry(0.06, 0.04, 0.08), M.schwarz, -0.035, -0.068, 0);
  }
  // ---- Rumpf: Glockenrock der alten Aufzug-Uniform ----
  const T = knoten('WR_Torso', body, 0, 0.46, 0);
  teil(T, dreh([[0.02, -0.1], [0.29, -0.1], [0.345, -0.05], [0.335, 0.03], [0.285, 0.17], [0.235, 0.32], [0.215, 0.42], [0.17, 0.5], [0.08, 0.54]]), M.rock);
  teil(T, dreh([[0.335, -0.035], [0.356, -0.02], [0.352, 0.02], [0.331, 0.035]]), M.gold);
  teil(T, new THREE.BoxGeometry(0.012, 0.44, 0.014), M.rockD, 0.262, 0.215, 0).rotation.z = 0.27;
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) teil(T, klein, M.gold, 0.303 - i * 0.034, 0.1 + i * 0.125, 0.068 * s, 0.018, 0.026, 0.026);
  teil(T, dreh([[0.1, 0.5], [0.19, 0.475], [0.2, 0.505], [0.12, 0.56]]), M.creme);
  for (const s of [-1, 1]) { const f = teil(T, new THREE.ConeGeometry(0.058, 0.11, 10), M.gold, 0.2, 0.485, 0.055 * s, 1, 1, 1); f.rotation.x = -Math.PI / 2 * s; }
  teil(T, klein, M.gold, 0.215, 0.485, 0, 0.026, 0.028, 0.028);
  // ---- Arme ----
  for (const [k, s] of [['L', -1], ['R', 1]]) {
    const sch = knoten('WR_Schulter' + k, T, 0, 0.42, 0.205 * s), el = knoten('WR_Ellbogen' + k, sch, 0, -0.2, 0);
    teil(sch, klein, M.rock, 0, 0, 0, 0.078, 0.078, 0.078); teil(sch, kapsel(0.06, 0.15), M.rock, 0, -0.1, 0); teil(el, kapsel(0.056, 0.12), M.rock, 0, -0.075, 0);
    teil(el, new THREE.CylinderGeometry(0.066, 0.07, 0.055, 18), M.gold, 0, -0.165, 0);
    teil(el, kugel, M.haut, 0.012, -0.238, 0, 0.068, 0.062, 0.05);                                         // Handteller
    const d = teil(el, kapsel(0.019, 0.045), M.haut, 0.068, -0.222, -0.012 * s); d.rotation.z = 0.9;         // Daumen
    for (let i = 0; i < 3; i++) { const fi = teil(el, kapsel(0.019, 0.05), M.haut, 0.004 + (i - 1) * 0.036, -0.302, 0); fi.rotation.z = (i - 1) * 0.2; }
    if (k === 'L') {   // Strickbeutel baumelt am linken Handgelenk
      teil(el, rohr([[-0.05, -0.41, 0], [-0.03, -0.25, 0.01], [0.04, -0.25, 0.01], [0.06, -0.41, 0]], 0.011, 16, 6), M.schwarz);
      teil(el, dreh([[0.01, -0.62], [0.1, -0.61], [0.13, -0.52], [0.085, -0.41], [0.06, -0.39]], 18), M.tasche, 0, 0, 0, 1, 1, 0.8);
    }
  }
  // ---- Kopf ----
  const K = knoten('WR_Head', T, 0, 0.53, 0);
  teil(K, kugel, M.haut, 0.02, 0.2, 0, 0.225, 0.205, 0.245); teil(K, kugel, M.haut, 0.055, 0.095, 0, 0.165, 0.11, 0.19);   // Kopf und Kinnpartie
  teil(K, kugel, M.nase, 0.262, 0.165, 0, 0.062, 0.05, 0.056);
  for (const s of [-1, 1]) {
    teil(K, kugel, M.wange, 0.188, 0.118, 0.118 * s, 0.035, 0.03, 0.045);
    teil(K, kugel, M.haut, -0.01, 0.17, 0.25 * s, 0.045, 0.06, 0.03); teil(K, klein, M.lid, 0.0, 0.095, 0.262 * s, 0.026, 0.03, 0.026);   // Ohr und Ohrring
    const auge = knoten('RW_Auge' + (s < 0 ? 'L' : 'R'), K, 0.222, 0.242, 0.088 * s), gr = s < 0 ? 1.12 : 1.36;   // ungleich große Augen
    teil(auge, kugel, M.weiss, 0, 0, 0, 0.048 * gr, 0.074 * gr, 0.064 * gr); teil(auge, klein, M.schwarz, 0.044 * gr, -0.012, -0.012 * s, 0.012, 0.021, 0.019);
    teil(auge, klein, M.weiss, 0.055 * gr, -0.003, -0.012 * s + 0.007, 0.004, 0.006, 0.006);
    const lid = teil(auge, new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI * 0.33), M.lid, 0, 0, 0, 0.053 * gr, 0.08 * gr, 0.069 * gr); lid.rotation.z = -0.1;
    const br = teil(K, rohr([[0, -0.012, -0.055], [0.014, 0.014, 0], [0, -0.004, 0.055]], 0.015, 10, 6), M.haarD, 0.262, 0.372 + (s > 0 ? 0.03 : 0), 0.09 * s); br.rotation.x = 0.16 * s;
  }
  const mund = knoten('RW_Mund', K, 0.212, 0.052, 0); teil(mund, kugel, M.mund, 0, 0, 0, 0.022, 0.013, 0.06);
  teil(K, rohr([[0.178, 0.074, -0.105], [0.208, 0.05, -0.05], [0.214, 0.045, 0], [0.208, 0.052, 0.05], [0.172, 0.088, 0.11]], 0.009, 16, 6), M.mund);   // Lächeln, auch wenn der Mund zu ist
  // ---- Turmfrisur: ein dicker Strang wickelt sich um den Kern, oben kippt er weg ----
  const mitte = h => [-0.06 - 0.02 * Math.sin(h * 3) - 0.05 * h * h, 0.4 + h * 0.74, 0.03 * Math.sin(h * 4.2) + 0.075 * h * h], radius = h => 0.232 * Math.pow(1 - h, 0.62) + 0.035;
  const strang = [], runden = 7.2, n = 150;
  for (let i = 0; i <= n; i++) { const h = i / n, w = h * runden * Math.PI * 2 + Math.PI, [x, y, z] = mitte(h), r = radius(h) * 0.86; strang.push([x + Math.cos(w) * r, y, z + Math.sin(w) * r]); }
  { const g = rohr(strang, 0.082, 260, 9), pos = g.attributes.position, v = new THREE.Vector3(), kurve = new THREE.CatmullRomCurve3(strang.map(p => new THREE.Vector3(...p)));   // Strang nach oben hin dünner
    for (let i = 0; i <= 260; i++) { const c = kurve.getPointAt(i / 260), f = 1 - 0.5 * i / 260; for (let j = 0; j <= 9; j++) { const q = i * 10 + j; v.fromBufferAttribute(pos, q).sub(c).multiplyScalar(f).add(c); pos.setXYZ(q, v.x, v.y, v.z); } }
    g.computeVertexNormals(); teil(K, g, M.haar); teil(K, klein, M.haar, ...strang[0], 0.081, 0.081, 0.081); }   // rundes Ende
  for (let i = 0; i < 9; i++) { const h = i / 9, [x, y, z] = mitte(h); teil(K, klein, M.haarD, x, y, z, radius(h) * 0.98, 0.1, radius(h) * 0.98); }   // Kern: tiefe Rillen
  { const [x, y, z] = mitte(1); teil(K, klein, M.haar, x, y + 0.02, z, 0.06, 0.06, 0.06); }
  teil(K, kugel, M.haar, -0.085, 0.265, 0, 0.21, 0.19, 0.25);   // Hinterkopf
  // Aufzugknöpfe 1–3 im Haar und eine Stricknadel
  for (let i = 0; i < 3; i++) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    x.fillStyle = '#ffe08a'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#1c1024'; x.font = '44px Slackey, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(i + 1), 32, 35);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const w = (1 - i) * 0.42, kn = knoten('W_Knopf' + i, K, -0.055 + Math.cos(w) * 0.262, 0.545, Math.sin(w) * 0.268); kn.rotation.y = -w;
    const r = teil(kn, new THREE.CylinderGeometry(0.05, 0.05, 0.03, 20), M.gold); r.rotation.z = Math.PI / 2;
    const z = teil(kn, new THREE.CircleGeometry(0.04, 20), mat('W_KnopfZahl' + i, 0xffffff, tex), 0.0165, 0, 0); z.rotation.y = Math.PI / 2;
  }
  const nadel = knoten('W_Stricknadel', K, -0.06, 0.86, 0); nadel.rotation.x = 1.05; nadel.rotation.z = 0.12;
  teil(nadel, new THREE.CylinderGeometry(0.013, 0.013, 0.62, 8), M.holz); teil(nadel, klein, M.lid, 0, 0.32, 0, 0.034, 0.034, 0.034);
  return root;
}
