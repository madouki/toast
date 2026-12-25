'use strict';
// ============================================================
//  Tentakel-Toast – „Nächstes Ziel“ (js/ziel.js)
//  Oben links steht immer ein kurzer Satz, was als Nächstes ansteht. Im Echtzeit-3D zeigt ein goldener Pfeil auf das
//  Ding, die Figur oder die Tür in die richtige Richtung. Ist jemand anderes dran, pulsiert dessen Gesicht unten rechts;
//  ein Klick auf das Schild wechselt gleich dorthin, sonst gibt er den ausführlichen Tipp.
//  Der Ablauf folgt hintText() in js/story.js – wer dort etwas ändert, ändert es bitte auch hier.
//  Abschaltbar: Einstellungen → „Ziele anzeigen“.
// ============================================================
const ZIEL_KLO = { bernard: ['labor', 'o:klo_heute'], hoagie: ['garten1776', 'o:plumpsklo'], laverne: ['fgarten', 'o:klo_zukunft'] };
const ZIEL_NAME = { bernard: 'Bernard', hoagie: 'Hoagie', laverne: 'Laverne' };
function zielJetzt() {   // [Figur, Raum, Ding, Satz]; Ding 'tasche' = etwas aus der eigenen Tasche benutzen
  const f = fl(), w = whereItem, post = (ding, was, nach) => { const v = w(ding) || 'bernard'; return [v, ...ZIEL_KLO[v], `Schick ${was} per Chrono-Klo an ${ZIEL_NAME[nach]}.`]; };
  if (!f.zucker) return ['bernard', 'lobby', 'o:zucker', 'Hol den Würfelzucker an der Rezeption.'];
  if (!f.brot) return w('zucker') === 'hoagie' ? ['hoagie', 'gasthaus', 'a:gertrude', 'Bring Oma Gertrude den Zucker.'] : post('zucker', 'den Zucker', 'hoagie');
  if (!f.tree) {
    if (!f.apfel) return ['hoagie', 'gasthaus', 'o:obstschale', 'Nimm einen Apfel. Daraus wird ein Baum für die Zukunft.'];
    if (w('apfel')) return ['hoagie', null, 'tasche', 'Iss den Apfel. Du brauchst die Kerne.'];
    if (!f.schaufel) return f.fechtSieg ? ['hoagie', 'hafen', 'a:jack', 'Besieg Käpt’n Jack im Beleidigungsfechten.'] : f.jackDuell ? ['hoagie', 'hafen', 'a:guybrush', 'Besieg Guybrush im Beleidigungsfechten.']
      : f.knowsSchaufel ? ['hoagie', 'hafen', 'a:jack', 'Frag Käpt’n Jack am Hafen nach der Schaufel.'] : ['hoagie', 'garten1776', 'a:salad', 'Such eine Schaufel. Frag Salad Fingers im Garten.'];
    if (!f.beet) return ['hoagie', 'garten1776', 'o:beet', 'Grab mit der Schaufel ein Loch in den Erdfleck.'];
    if (f.beet === 1) return ['hoagie', 'garten1776', 'o:beet', 'Pflanz den Apfelbutzen ins Loch.'];
    if (!w('wasser')) return f.eimer ? ['hoagie', 'garten1776', 'o:brunnen', 'Füll den Eimer am Brunnen.'] : !f.saladOk && f.eimerGesperrt ? ['hoagie', 'garten1776', 'a:salad', 'Frag Salad Fingers, ob du den Eimer leihen darfst.'] : ['hoagie', 'garten1776', 'o:eimer', 'Nimm den Eimer am Brunnen.'];
    return ['hoagie', 'garten1776', 'o:beet', 'Gieß den Erdhügel.'];
  }
  if (!f.zelle) return ['laverne', 'fgarten', 'o:baum', 'Kletter auf den Apfelbaum und hol die Energiezelle.'];
  if (!f.cellIn) return w('zelle') === 'bernard' ? ['bernard', 'labor', 'o:gutomat', 'Setz die Energiezelle in den Gut-O-Mat.'] : post('zelle', 'die Energiezelle', 'bernard');
  if (!f.breadIn && !f.toast) return w('brot') === 'bernard' ? ['bernard', 'labor', 'o:gutomat', 'Steck das Brot in den Gut-O-Mat.'] : post('brot', 'das Brot', 'bernard');
  if (!f.toast && !f.tatortFrei) return ['bernard', 'labor', 'a:sam', 'Der Hebel ist abgesperrt. Sprich mit Sam.'];
  if (!f.toast && f.regler !== 'good') return ['bernard', 'labor', 'o:regler', 'Stell den Regler am Gut-O-Mat auf GUT.'];
  if (!f.toast) return ['bernard', 'labor', 'o:hebel', 'Zieh den Hebel am Gut-O-Mat.'];
  if (!f.guardGone) {
    if (!f.fahne) {
      if (!f.musterBeiGertrude) {
        if (!f.plakatWeg) return ['laverne', 'vorraum', 'o:plakat', 'Komm an der Palastwache vorbei. Lies das Plakat genau.'];
        return w('schnittmuster') === 'hoagie' ? ['hoagie', 'gasthaus', 'a:gertrude', 'Gib Oma Gertrude das Schnittmuster.'] : post('schnittmuster', 'das Schnittmuster', 'hoagie');
      }
      if (!f.muenze) return ['bernard', 'lobby', 'o:sofa', 'Gertrude braucht Kaffee. Such Kleingeld im Sofa.'];
      if (!f.kaffee && !f.kellerStrom && f.keinStrom) {
        if (!f.falltuer) return ['bernard', 'lobby', 'a:dave', 'Kein Strom! Frag Dave nach einem Weg in den Keller.'];
        if (!f.sicherungDrin) return has('sicherung', 'bernard') ? ['bernard', 'keller', 'o:sicherungskasten', 'Setz die neue Sicherung in den Kasten.']
          : f.sicherungKaputt ? ['bernard', 'keller', 'o:einmachregal', 'Such im Keller-Regal eine neue Sicherung.'] : ['bernard', 'keller', 'o:hauptschalter', 'Leg im Keller den Haupthebel um.'];
        return ['bernard', 'keller', 'o:hauptschalter', 'Leg im Keller den Haupthebel um.'];
      }
      if (!f.kaffee) return ['bernard', 'lobby', 'o:automat', 'Kauf mit der Münze einen Kaffee.'];
      return w('kaffee') === 'hoagie' ? ['hoagie', 'gasthaus', 'a:gertrude', 'Bring Oma Gertrude den Kaffee.'] : post('kaffee', 'den Kaffee', 'hoagie');
    }
    if (!f.kostuem) return ['laverne', 'fgarten', 'o:fahnenmast', 'Hol die Ur-Fahne vom Fahnenmast.'];
    if (!f.lachkiste) {
      if (f.clownPlatt) return ['bernard', 'konferenz', 'o:lachkiste_k', 'Nimm die Lach-Box aus dem platten Clown.'];
      const sc = w('schere'); if (sc && sc !== 'bernard') return post('schere', 'die Schneiderschere', 'bernard');
      return f.lachHinweis ? ['bernard', 'konferenz', 'o:clown', 'Stich den Clown mit der Schneiderschere an.'] : ['bernard', 'konferenz', 'o:clown', 'Finde ein böses Lachen. Drück den Clown auf die Nase.'];
    }
    if (w('lachkiste') !== 'laverne') return post('lachkiste', 'die Lach-Box', 'laverne');
    if (!f.kostuemAn) return ['laverne', null, 'tasche', 'Zieh das Kostüm an.'];
    return ['laverne', 'vorraum', 'a:wache', 'Spiel der Palastwache die Lach-Box vor.'];
  }
  if (f.benderToast && !f.toastZurueck) return f.benderSchwach ? ['laverne', 'landeplatz', 'a:zoid', 'Gib Dr. Zoidberg dein Stethoskop.'] : ['laverne', 'landeplatz', 'a:prof', 'Bender hat den Toast geklaut! Frag den Professor.'];
  if (w('toast') === 'laverne' && !f.kiFrei) return f.kiTuer ? ['laverne', 'testkammer', 'a:glados', 'Besteh den Test in der Testkammer.'] : ['laverne', 'vorraum', 'o:thron_tuer', 'Geh mit dem Toast zum Thronsaal.'];
  if (w('toast') === 'laverne' && f.toastKalt && !f.toastWarm) return ['laverne', 'thron', 'a:simon', 'Der Toast ist kalt. Simon kann ihn aufwärmen.'];
  return w('toast') === 'laverne' ? ['laverne', 'thron', 'a:lila', 'Gib Lila den Toast!'] : post('toast', 'den Gut-Toast', 'laverne');
}
// Die nächste Tür auf dem Weg von einem Raum zum anderen (Breitensuche über alle sichtbaren Ausgänge)
const ZIEL_TUER = { lobby: [['uhr_heute', 'labor']], vorraum: [['thron_tuer', 'thron']] };   // Durchgänge ohne exit-Eintrag
function zielTuer(von, nach) {
  const weg = new Map([[von, null]]), schlange = [von];
  while (schlange.length) {
    const r = schlange.shift(); if (r === nach) return weg.get(r);
    const aus = (ZIEL_TUER[r] || []).concat((ROOMS[r].objs || []).filter(o => Array.isArray(o.exit) && (!o.visible || o.visible())).map(o => [o.id, o.exit[0]]));
    for (const [id, zu] of aus) if (ROOMS[zu] && !weg.has(zu)) { weg.set(zu, weg.get(r) || id); schlange.push(zu); }
  }
  return null;
}
const ZIEL = { satz: '', alt: '', neuT: -1e9, k: 0, geprueft: -1e9, z: null, feld: null, sx: 0, sy: 0 };
const zielAn = () => G.settings.ziele !== false && modernUI() && !cx.isPix && G.screen === 'game' && !!G.state && !G.inIntro && !G.photoMode && !G.fast;
function zielPruefen() {
  if (G.t - ZIEL.geprueft < 350 && ZIEL.z) return;
  ZIEL.geprueft = G.t; try { ZIEL.z = zielJetzt(); } catch (e) { ZIEL.z = null; return; }
  if (ZIEL.z[3] !== ZIEL.satz) { ZIEL.alt = ZIEL.satz && ZIEL.zustand === G.state ? ZIEL.satz : ''; ZIEL.zustand = G.state; ZIEL.satz = ZIEL.z[3]; ZIEL.neuT = G.busy ? -1 : G.t; }
}
function drawZiel() {
  ZIEL.feld = null; if (!zielAn()) { ZIEL.k = 0; return; }
  zielPruefen(); if (!ZIEL.z) return;
  const ruhe = !G.busy && !G.dialog && !G.menu && !G.sign && !G.duelHud && !(typeof KAMPF !== 'undefined' && KAMPF.inGefahr());
  if (ruhe && ZIEL.neuT < 0 && ZIEL.neuT > -10) ZIEL.neuT = G.t;   // Erfolg erst zeigen, wenn die Szene vorbei ist
  ZIEL.k += ((ruhe ? 1 : 0) - ZIEL.k) * 0.14; if (ZIEL.k < 0.02) return;
  const [wer, , , satz] = ZIEL.z, da = G.t - ZIEL.neuT, geschafft = !!ZIEL.alt && da < 1900, fremd = wer !== curId();
  const schmal = HK.an && !HK.breit, x = HK.x0 + (schmal ? 10 : 14), y = schmal ? 54 : 10, px = uf(schmal ? 14 : 15), bild = geschafft || fremd, kopf = bild ? 46 : 16;
  cx.save(); cx.globalAlpha = ZIEL.k; cx.translate(0, (ZIEL.k - 1) * 30); cx.textAlign = 'left'; cx.textBaseline = 'alphabetic';
  cx.font = `700 ${px}px "Galindo", sans-serif`;
  const text = eigenName(T(geschafft ? ZIEL.alt : satz)), l = wrap(text, schmal ? HK.x1 - HK.x0 - 90 : 290), lh = Math.round(px * 1.25), oben = eigenName(geschafft ? T('Geschafft!') : fremd ? T('Weiter mit') + ' ' + ZIEL_NAME[wer] : T('Nächstes Ziel'));
  let b = Math.max(...l.map(s => cx.measureText(s).width)); cx.font = `800 ${uf(11)}px "Galindo", sans-serif`; b = Math.max(b, cx.measureText(oben).width) + kopf + 18;
  const h = Math.max(46, 25 + l.length * lh + 4), hell = !geschafft && da < 2600 ? Math.max(0, 1 - (da - (ZIEL.alt ? 1900 : 0)) / 900) : 0;
  ZIEL.feld = { x, y, w: b, h }; const hot = inRect(G.mouse.x, G.mouse.y, ZIEL.feld) && G.pointer !== 'touch';
  cx.beginPath(); cx.roundRect(x, y, b, h, 14); cx.fillStyle = hot ? 'rgba(62,28,104,0.92)' : 'rgba(24,10,44,0.8)'; cx.fill();
  if (hell > 0) { cx.lineWidth = 2; cx.strokeStyle = `rgba(255,214,90,${hell})`; cx.stroke(); }
  if (geschafft) { E(cx, x + 24, y + h / 2, 14, 14, '#3fae5a', 0); L(cx, [x + 17, y + h / 2, x + 22, y + h / 2 + 6, x + 31, y + h / 2 - 6], 4, '#ffffff'); }
  else if (bild) { drawPortrait(cx, wer, x + 24, y + h / 2, 16, ERA[HOME_ERA[wer]].bg, G.t, false); E(cx, x + 24, y + h / 2, 16, 16, null, 2, 0, '#ffd65a'); }
  cx.textAlign = 'left'; cx.font = `800 ${uf(11)}px "Galindo", sans-serif`; cx.fillStyle = geschafft ? '#a8f090' : '#ffd65a'; cx.fillText(oben, x + kopf, y + 17);
  cx.font = `700 ${px}px "Galindo", sans-serif`; cx.fillStyle = '#fff8e8'; l.forEach((s, i) => cx.fillText(s, x + kopf, y + 19 + (i + 1) * lh - 3));
  cx.restore();
  if (!geschafft) zielZeiger(wer);
}
function zielZeiger(wer) {   // goldener Pfeil im Bild oder Ring ums richtige Gesicht
  const puls = 0.5 + 0.5 * Math.sin(G.t * 0.005), a = ZIEL.k;
  const ring = (x, y, r) => { cx.save(); cx.globalAlpha = a * (0.45 + 0.55 * puls); cx.beginPath(); cx.arc(x, y, r + 5 + puls * 4, 0, 7); cx.lineWidth = 3.5; cx.strokeStyle = '#ffd65a'; cx.stroke(); cx.restore(); };
  if (wer !== curId()) { if (!HK.an) { const p = HUD.ports.find(q => q.id === wer); if (p) ring(p.x, p.y, p.r); } return; }
  const [, raum, ding] = ZIEL.z, hier = viewRoomId();
  if (ding === 'tasche') { if (!HK.an && !G.hudWant) ring(HUD.bag.x + HUD.bag.w / 2, HUD.bag.y + HUD.bag.h / 2, 28); return; }
  const drei = echt3dAktiv() && ECHT3D.mod.zielPunkt, punkt = (x, fuss, hoch) => (drei && ECHT3D.mod.zielPunkt(x, fuss, hoch, hier)) || [x, fuss - hoch];   // im gemalten 2D-Raum ohne Umrechnung
  const id = raum === hier ? ding : 'o:' + zielTuer(hier, raum); let pos = null;
  if (id[0] === 'a') { const p = ACT[id.slice(2)]; if (p && p.visible && p.room === hier) pos = punkt(p.x, p.y, p.h * roomScale(ROOMS[hier], p.y) + 26); }
  else { const o = OBJ[id.slice(2)]; if (o && (!o.visible || o.visible())) { const [hx] = hotspotCenter(o), r = o.rect, fuss = o.exit && r[1] + r[3] > 325 ? r[1] + r[3] : Math.max(o.walk ? o.walk[1] : r[1] + r[3], 340); pos = punkt(hx, fuss, Math.max(30, fuss - r[1] - Math.min(r[3] * 0.25, 30))); } }
  if (!pos) return;
  if (Math.abs(pos[0]) < 5000) pos = drei ? toScreen(pos[0], pos[1]) : scrPt(pos[0], pos[1]);   // Raumbild -> Bildschirm (der Raum füllt die ganze Höhe)
  const zx = Math.max(HK.x0 + 40, Math.min(HK.x1 - 40, pos[0])), draussen = pos[0] < HK.x0 + 24 || pos[0] > HK.x1 - 24, zy = draussen ? H * 0.47 : Math.max((ZIEL.feld ? ZIEL.feld.y + ZIEL.feld.h : 0) + 48, Math.min(H - 110, pos[1])), seite = pos[0] < HK.x0 + 24 ? Math.PI / 2 : pos[0] > HK.x1 - 24 ? -Math.PI / 2 : 0;
  ZIEL.sx = zx; ZIEL.sy = zx < HK.x0 + 200 && G.zaehler && G.zaehler.k > 0.1 ? Math.max(zy, echt3dHudY() + 70) : zy;   // fest am Ziel, nie unter dem Zähler
  cx.save(); cx.globalAlpha = a * 0.95; cx.translate(ZIEL.sx, ZIEL.sy); cx.rotate(seite); cx.translate(0, -10 - Math.abs(Math.sin(G.t * 0.0042)) * 9);
  cx.lineJoin = 'round'; cx.beginPath(); cx.moveTo(-7, -24); cx.lineTo(7, -24); cx.lineTo(7, -8); cx.lineTo(17, -8); cx.lineTo(0, 11); cx.lineTo(-17, -8); cx.lineTo(-7, -8); cx.closePath();
  cx.lineWidth = 6; cx.strokeStyle = '#190726'; cx.stroke(); cx.fillStyle = grad(cx, 0, -24, 0, 11, [[0, '#fff0a0'], [1, '#ffae1c']]); cx.fill(); cx.restore();
}
function zielKlick(x, y) {
  if (!ZIEL.feld || ZIEL.k < 0.6 || G.busy || G.menu || G.dialog || !inRect(x, y, ZIEL.feld)) return false;
  Sound.sfx('click'); const wer = ZIEL.z[0]; if (wer !== curId()) switchChar(wer); else showHint(); return true;
}
{ const schildOhneZiel = drawSign; drawSign = function () { drawZiel(); schildOhneZiel(); }; }
