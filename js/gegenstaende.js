'use strict';
// ============================================================
//  Tentakel-Toast – Gegenstände in der Tasche, aufgehübscht
//  Jedes Symbol wird einmal groß vorgemalt und bekommt Farbtiefe (warm von oben links, violett von unten rechts),
//  einen hellen Rand, eine Glanzkante, eine kräftige Tuschekontur und einen weichen Schatten.
//  Der Pixel-Modus behält seine eigenen Bilder.
// ============================================================
{
  const N = typeof LOWMEM !== 'undefined' && LOWMEM ? 128 : 256, M = N / 2, K = N / 74, fertig = new Map();   // 256 Bildpunkte für 74 Einheiten
  const neu = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c; };
  function veredeln(malen) {
    const roh = neu(), r = roh.getContext('2d'); r.imageSmoothingQuality = 'high'; r.translate(M, M); r.scale(K, K); malen(r); r.setTransform(1, 0, 0, 1, 0, 0);
    const farbe = neu(), f = farbe.getContext('2d'); f.filter = 'saturate(1.22) contrast(1.08)'; f.drawImage(roh, 0, 0); f.filter = 'none'; f.globalCompositeOperation = 'source-atop';
    let g = f.createRadialGradient(N * 0.32, N * 0.24, 8, N * 0.42, N * 0.4, N * 0.62); g.addColorStop(0, 'rgba(255,244,200,0.42)'); g.addColorStop(0.45, 'rgba(255,220,160,0.08)'); g.addColorStop(0.7, 'rgba(90,20,140,0.12)'); g.addColorStop(1, 'rgba(60,10,120,0.5)'); f.fillStyle = g; f.fillRect(0, 0, N, N);
    // Randlicht oben links, Gegenlicht unten rechts: Umriss minus verschobener Umriss
    for (const [dx, dy, col] of [[5, 6, 'rgba(255,252,230,0.6)'], [-4, -5, 'rgba(120,210,255,0.34)']]) { const k = neu(), q = k.getContext('2d'); q.drawImage(roh, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = col; q.fillRect(0, 0, N, N); q.globalCompositeOperation = 'destination-out'; q.drawImage(roh, dx, dy); f.filter = 'blur(1.6px)'; f.drawImage(k, 0, 0); f.filter = 'none'; k.width = k.height = 0; }
    const form = neu(), o = form.getContext('2d'); o.drawImage(roh, 0, 0); o.globalCompositeOperation = 'source-in'; o.fillStyle = '#190726'; o.fillRect(0, 0, N, N);
    const aus = neu(), a = aus.getContext('2d'); a.globalAlpha = 0.45; a.filter = 'blur(5px)'; a.drawImage(form, 6, 12); a.filter = 'none'; a.globalAlpha = 1;
    for (let i = 0; i < 16; i++) { const w = i / 16 * Math.PI * 2; a.drawImage(form, Math.cos(w) * 1.33 * K, Math.sin(w) * 1.33 * K); }
    a.drawImage(farbe, 0, 0); for (const c of [roh, farbe, form]) c.width = c.height = 0;   // Zwischenbilder sofort freigeben (Xbox)
    return aus;
  }
  for (const id of Object.keys(ICON)) {
    const malen = ICON[id];
    ICON[id] = c => {
      if (c.isPix || !hd(c)) return malen(c);
      const bild = typeof ICON_3D !== 'undefined' && ICON_3D[id], reif = !bild || imgOk(bild); let e = fertig.get(id);
      if (!e || (reif && !e.reif)) { try { e = { reif, c: veredeln(malen) }; } catch (x) { e = { reif: true, c: null }; } fertig.set(id, e); }
      if (e.c) c.drawImage(e.c, -37, -37, 74, 74); else malen(c);
    };
  }
}
