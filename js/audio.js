'use strict';
// ============================================================
//  Tentakel-Toast – Sound: WebAudio-Synth für Musik, Effekte,
//  Umgebungsgeräusche, Schritte und Plapperstimmen;
//  Browser-Sprachausgabe (Web Speech API) für die Dialoge.
// ============================================================

const Sound = (() => {
  let ac = null, master = null, musicBus = null, sfxBus = null, ambBus = null, noiseBuf = null;
  let verbIn = null, verbSend = null, musicSend = null, verbWanted = [0.6, 0.18], muffleF = null, muffled = false, intensity = 0;
  const verbCache = {};
  let musicOn = true, ducked = false, retro = false, fadeNext = false, songT0 = 0;
  let cur = null, wanted = null, loopEnd = 0, loops = [];
  let ambList = [], ambWanted = [], ambCount = 0, offline = false;
  const pending = [];
  // Handys und Tablets: sparsamer Klang (weniger Oszillatoren pro Ton, kein Vibrato-LFO, kürzerer Hall)
  const MOBILE = (() => { try { return matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent); } catch (e) { return false; } })();
  let lite = MOBILE;
  // Musik wird nicht mehr als ganzer Loop auf einmal angelegt, sondern kurz vor dem Erklingen (Lookahead):
  // so warten nie Hunderte Klangknoten gleichzeitig, und der Hauptthread bekommt keine Lastspitzen
  let noteQ = [], vel = 1, jit = 1;   // vel: Anschlagstärke der gerade erzeugten Note, jit: Tonhöhen-Variation des laufenden Effekts
  const AHEAD = 1.5;
  function queueNote(t, i, n, d, out, tr = 0, layer = false, v = 1) { noteQ.push({ t, i, n, d, out, tr, layer, v }); }
  function flushNotes(ahead = AHEAD) {
    if (!ac || !noteQ.length) return;
    const now = ac.currentTime; let k = 0;
    while (k < noteQ.length && noteQ[k].t < now + ahead) {
      const e = noteQ[k++];
      if (e.t > now - 0.04) { vel = e.v; try { inst(e.i, e.n, Math.max(e.t, now + 0.004), e.d, e.out, e.tr); } finally { vel = 1; } }
    }
    if (k) noteQ.splice(0, k);
  }
  // Aufräumen nach Ablauf von Audio-Zeit (offline läuft die Audio-Zeit nicht in Echtzeit)
  function later(fn, sec) { if (offline) pending.push({ at: ac.currentTime + sec, fn }); else setTimeout(fn, sec * 1000); }

  function init(useCtx) {
    if (ac) { if (!offline && ac.state !== 'running' && !document.hidden) ac.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC && !useCtx) return;
    if (useCtx) ac = useCtx;
    else { try { ac = new AC(MOBILE ? { latencyHint: 'balanced' } : undefined); } catch (e) { ac = new AC(); } }
    offline = !!useCtx;
    // Tiefpass hinter dem Master: dämpft alles, solange das Pausenmenü offen ist
    muffleF = ac.createBiquadFilter(); muffleF.type = 'lowpass'; muffleF.frequency.value = muffled ? 650 : 20000; muffleF.Q.value = 0.7; muffleF.connect(ac.destination);
    // Kompressor hält die Mischung zusammen und macht sie lauter, ohne dass Spitzen übersteuern
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -20; comp.knee.value = 10; comp.ratio.value = 3.2; comp.attack.value = 0.008; comp.release.value = 0.22;
    const makeup = ac.createGain(); makeup.gain.value = 2.0; comp.connect(makeup); makeup.connect(muffleF);
    master = ac.createGain(); master.gain.value = 0.8; master.connect(comp);
    musicBus = ac.createGain(); musicBus.gain.value = musicOn ? 0.2 : 0; musicBus.connect(master);
    sfxBus = ac.createGain(); sfxBus.gain.value = 0.55; sfxBus.connect(master);
    ambBus = ac.createGain(); ambBus.gain.value = 0.5; ambBus.connect(master);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    loadSamples();
    // Raumhall: Effekte und Umgebung bekommen einen Hall-Anteil, die Musik nur einen Hauch
    verbIn = ac.createGain();   // Sammelpunkt für den Hall; die Faltungs-Knoten je Raumgröße hängen dahinter
    verbSend = ac.createGain(); verbSend.gain.value = verbWanted[1]; verbSend.connect(verbIn);
    musicSend = ac.createGain(); musicSend.gain.value = retro ? 0 : 0.06; musicSend.connect(verbIn);
    sfxBus.connect(verbSend); ambBus.connect(verbSend); musicBus.connect(musicSend);
    if (!lite) raumklangBauen();
    setReverb(verbWanted[0], verbWanted[1]);
    if (!offline) {
      setInterval(tick, 100);
      // im Hintergrund (App gewechselt, Bildschirm aus) anhalten statt weiterzuspielen und zu stottern
      document.addEventListener('visibilitychange', () => { if (document.hidden) ac.suspend().catch(() => {}); else ac.resume().catch(() => {}); });
    }
    if (wanted) { const w = wanted; wanted = null; play(w); }
    ambience(ambWanted);
  }

  // Chorus (zwei leicht schwankende Verzögerungen, links und rechts) für Flächen, Echo von links nach rechts für Melodien
  let chorIn = null, echoIn = null, echoL = null, echoR = null;
  function raumklangBauen() {
    if (!ac.createStereoPanner || !ac.createDelay) return;
    const pan = (n, p) => { const q = ac.createStereoPanner(); q.pan.value = p; n.connect(q); q.connect(musicBus); };
    chorIn = ac.createGain(); chorIn.gain.value = 0.38;
    [[0.013, 0.31, -0.8], [0.019, 0.23, 0.8]].forEach(([d, hz, p]) => {
      const v = ac.createDelay(0.1), l = ac.createOscillator(), lg = ac.createGain(); v.delayTime.value = d; l.frequency.value = hz; lg.gain.value = 0.0032; l.connect(lg); lg.connect(v.delayTime); l.start();
      chorIn.connect(v); pan(v, p);
    });
    echoIn = ac.createGain(); echoIn.gain.value = 0.26; echoL = ac.createDelay(1.5); echoR = ac.createDelay(1.5);
    const dumpf = ac.createBiquadFilter(), fb = ac.createGain(); dumpf.type = 'lowpass'; dumpf.frequency.value = 2400; fb.gain.value = 0.34;
    echoIn.connect(dumpf); dumpf.connect(echoL); echoL.connect(echoR); echoR.connect(fb); fb.connect(dumpf); pan(echoL, -0.75); pan(echoR, 0.75);
  }
  function midi(n) {
    const m = /^([A-G])(#|b)?(-?\d)$/.exec(n);
    if (!m) return 60;
    const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
    return 12 * (+m[3] + 1) + base;
  }
  const freq = n => 440 * Math.pow(2, (midi(n) - 69) / 12);

  function osc(type, f, t, dur, vol, bus, o = {}) {
    let { attack = 0.01, release = 0.08, lp = null, lp2 = null, lpT = null, q = 1, f2 = null, detune = 0, decay = false, vib = 0 } = o;
    vol *= vel; if (jit !== 1) { f *= jit; if (f2) f2 *= jit; }
    const s = ac.createOscillator(); s.type = type; s.frequency.setValueAtTime(f, t);
    if (f2) s.frequency.exponentialRampToValueAtTime(f2, t + dur);
    if (detune) s.detune.value = detune;
    if (vib && !lite) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 5.5; lg.gain.value = vib; l.connect(lg); lg.connect(s.frequency); l.start(t); l.stop(t + dur + 0.05); }
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack);
    if (decay) g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    else { g.gain.setValueAtTime(vol, Math.max(t + attack, t + dur - release)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); }
    let n = s;
    if (lp) {
      const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(lp, t); fl.Q.value = q;
      if (lp2) fl.frequency.exponentialRampToValueAtTime(lp2, t + (lpT || dur));
      s.connect(fl); n = fl;
    }
    n.connect(g); g.connect(bus); s.start(t); s.stop(t + dur + 0.05);
  }
  // FM-Klang: Modulator steuert die Frequenz des Trägers (E-Piano, Glocken)
  function fm(f, t, dur, vol, bus, ratio = 1, index = 1.2) {
    vol *= vel; index *= 0.6 + 0.4 * vel;   // härter angeschlagen klingt heller
    const car = ac.createOscillator(), mod = ac.createOscillator(), mg = ac.createGain(), g = ac.createGain();
    car.frequency.value = f; mod.frequency.value = f * ratio;
    mg.gain.setValueAtTime(f * index, t); mg.gain.exponentialRampToValueAtTime(Math.max(1, f * 0.04), t + Math.min(dur, 0.9));
    mod.connect(mg); mg.connect(car.frequency);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    car.connect(g); g.connect(bus); car.start(t); mod.start(t); car.stop(t + dur + 0.05); mod.stop(t + dur + 0.05);
  }
  // E-Gitarre: zwei leicht verstimmte Sägezähne durch eine Verzerrung (tanh-Kennlinie) und einen Tiefpass
  let distCurve = null;
  function guitar(f, t, dur, vol, bus, mute) {
    vol *= vel;
    if (!distCurve) { distCurve = new Float32Array(1024); for (let i = 0; i < 1024; i++) distCurve[i] = Math.tanh((i / 512 - 1) * 5); }
    const pre = ac.createGain(), sh = ac.createWaveShaper(), fl = ac.createBiquadFilter(), g = ac.createGain();
    pre.gain.value = 2.2; sh.curve = distCurve; fl.type = 'lowpass'; fl.frequency.value = mute ? 1400 : 3200; fl.Q.value = 1.2;
    for (const dt of lite ? [0] : [-6, 6]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = dt; o.connect(pre); o.start(t); o.stop(t + dur + 0.08); }
    pre.connect(sh); sh.connect(fl); fl.connect(g); g.connect(bus);
    const d = mute ? Math.min(dur, 0.16) : dur;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.setValueAtTime(vol * 0.7, t + Math.max(0.01, d * 0.6)); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.06);
  }
  function nz(t, dur, vol, bus, o = {}) {
    let { type = 'lowpass', f = 1000, f2 = null, q = 1, attack = 0.005 } = o;
    vol *= vel; if (jit !== 1) { f *= jit; if (f2) f2 *= jit; }
    const s = ac.createBufferSource(); s.buffer = noiseBuf;
    const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t);
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    fl.Q.value = q;
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(bus); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  // ---------- Instrumente ----------
  function inst(name, n, t, d, bus, tr = 0) {
    // Schlagzeug: K Kick, S Snare, H Hi-Hat, O offene Hi-Hat, C Klatschen, T Tom/Bodhrán, R Rimshot
    if (n === 'K') { nz(t, 0.012, 0.16, bus, { type: 'highpass', f: 3000 }); return osc('sine', 165, t, 0.24, 0.55, bus, { f2: 42, decay: true }); }
    if (n === 'S') { nz(t, 0.16, 0.2, bus, { type: 'bandpass', f: 1800, q: 0.8 }); nz(t, 0.08, 0.1, bus, { type: 'highpass', f: 5200 }); osc('triangle', 330, t, 0.06, 0.05, bus, { decay: true }); return osc('triangle', 185, t, 0.09, 0.12, bus, { decay: true }); }
    if (n === 'H') { nz(t, 0.045, 0.075, bus, { type: 'highpass', f: 8000 }); return nz(t, 0.03, 0.035, bus, { type: 'bandpass', f: 11000, q: 1.5 }); }
    if (n === 'O') return nz(t, 0.3, 0.06, bus, { type: 'highpass', f: 7000 });
    if (n === 'C') { [0, 0.011, 0.023].forEach(d => nz(t + d, 0.03, 0.14, bus, { type: 'bandpass', f: 1500, q: 1 })); return nz(t + 0.03, 0.16, 0.08, bus, { type: 'bandpass', f: 1300, q: 0.9 }); }
    if (n === 'T') { nz(t, 0.05, 0.18, bus, { type: 'lowpass', f: 420 }); return osc('sine', 125, t, 0.28, 0.34, bus, { f2: 68, decay: true }); }
    if (n === 'X') { nz(t, 1.7, 0.06, bus, { type: 'highpass', f: 5200 }); return nz(t, 0.7, 0.045, bus, { type: 'bandpass', f: 8800, q: 0.7 }); }   // Becken
    if (n === 'U') { nz(t, 0.04, 0.12, bus, { type: 'lowpass', f: 900 }); return osc('sine', 230, t, 0.22, 0.3, bus, { f2: 130, decay: true }); }   // hohes Tom
    if (n === 'M') { nz(t, 0.04, 0.12, bus, { type: 'lowpass', f: 700 }); return osc('sine', 170, t, 0.26, 0.32, bus, { f2: 92, decay: true }); }   // mittleres Tom
    if (n === 'Wt' || n === 'Wb') { const f = n === 'Wt' ? 1480 : 1040; osc('sine', f, t, 0.05, 0.11, bus, { decay: true, attack: 0.001 }); osc('sine', f * 2.6, t, 0.02, 0.03, bus, { decay: true, attack: 0.001 }); return nz(t, 0.01, 0.05, bus, { type: 'bandpass', f: f * 1.4, q: 3 }); }   // Holzblock: tick, tack
    if (n === 'R') { nz(t, 0.02, 0.1, bus, { type: 'bandpass', f: 2600, q: 2 }); return osc('square', 1700, t, 0.02, 0.05, bus, { decay: true }); }
    // Samba-Batterie: Surdo offen/gedämpft, Tamborim, Ganzá, Agogô hoch/tief, Cuíca rauf/runter, Pfeife (Apito)
    if (n === 'Su') { nz(t, 0.03, 0.1, bus, { type: 'lowpass', f: 300 }); return osc('sine', 74, t, 0.55, 0.5, bus, { f2: 50, decay: true }); }
    if (n === 'Sm') { nz(t, 0.02, 0.06, bus, { type: 'lowpass', f: 400 }); return osc('sine', 84, t, 0.14, 0.26, bus, { f2: 62, decay: true }); }
    if (n === 'Tb') { nz(t, 0.03, 0.07, bus, { type: 'bandpass', f: 3400, q: 3 }); return osc('triangle', 840, t, 0.05, 0.08, bus, { decay: true }); }
    if (n === 'Sh') return nz(t, 0.06, 0.045, bus, { type: 'bandpass', f: 6800, q: 1.1, attack: 0.012 });
    if (n === 'Ah' || n === 'Al') { const f = n === 'Ah' ? 1245 : 932; osc('sine', f, t, 0.3, 0.06, bus, { decay: true }); return osc('sine', f * 2.43, t, 0.12, 0.018, bus, { decay: true }); }
    if (n === 'Cu') return osc('sine', 430, t, 0.17, 0.07, bus, { f2: 780, attack: 0.02 });
    if (n === 'Cd') return osc('sine', 720, t, 0.2, 0.06, bus, { f2: 360, attack: 0.02 });
    if (n === 'Wh') {
      const s = ac.createOscillator(), l = ac.createOscillator(), lg = ac.createGain(), g = ac.createGain(), e = Math.min(d, 0.9);
      s.frequency.value = 2650; l.frequency.value = 27; lg.gain.value = 170; l.connect(lg); lg.connect(s.frequency);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.035, t + 0.015); g.gain.setValueAtTime(0.035, t + e * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + e);
      s.connect(g); g.connect(bus); s.start(t); l.start(t); s.stop(t + e + 0.05); l.stop(t + e + 0.05); return;
    }
    for (const part of n.split('+')) {
      const f = freq(part) * (tr ? Math.pow(2, tr / 12) : 1);
      if (retro) {
        // "Demastered": klingt wie eine alte FM-/PC-Soundkarte – nur Rechteck und Dreieck, keine Filter
        if (name === 'pad' || name === 'organ') osc('triangle', f, t, d * 0.92, 0.03, bus, { attack: 0.005, release: 0.02 });
        else if (name === 'tuba' || name === 'synbass' || name === 'pizz') osc('triangle', f, t, Math.min(d * 0.8, 0.45), 0.17, bus, { decay: true, attack: 0.003 });
        else osc('square', f, t, Math.min(d * 0.85, 0.55), 0.04, bus, { attack: 0.003, release: 0.02, decay: name === 'harp' || name === 'bell' || name === 'arp' });
        continue;
      }
      if (lite && LITE_INST[name]) { LITE_INST[name](f, t, d, bus); continue; }
      switch (name) {
        case 'chip': osc('square', f, t, Math.min(d * 0.9, 0.6), 0.042, bus, { attack: 0.003, release: 0.03 }); break;   // 8-Bit-Rechteck
        case 'chip2': osc('square', f, t, Math.min(d * 0.8, 0.4), 0.02, bus, { attack: 0.003, release: 0.02, detune: 6 }); break;
        case 'nesbass': osc('triangle', f, t, d * 0.9, 0.15, bus, { attack: 0.003, release: 0.02 }); break;   // Dreieck-Bass wie auf der Konsole
        case 'harp': osc('sawtooth', f, t, 0.5, 0.08, bus, { lp: 2800, decay: true, attack: 0.003 }); osc('square', f * 2, t, 0.25, 0.02, bus, { lp: 3500, decay: true, attack: 0.003 }); break;
        case 'bassoon': osc('square', f, t, d * 0.85, 0.06, bus, { lp: 1000, q: 2, attack: 0.02, release: 0.06 }); break;
        case 'pizz': osc('triangle', f, t, 0.42, 0.2, bus, { decay: true, attack: 0.004 }); osc('sine', f, t, 0.5, 0.09, bus, { decay: true, attack: 0.006 }); nz(t, 0.018, 0.05, bus, { type: 'bandpass', f: 1500, q: 1.4 }); break;   // Kontrabass: Saite, Korpus, Fingerkuppe
        case 'slap': osc('sawtooth', f, t, Math.min(d, 0.34), 0.13, bus, { lp: 2200, lp2: 320, lpT: 0.12, q: 5, decay: true, attack: 0.002 }); osc('sine', f, t, Math.min(d, 0.4), 0.12, bus, { decay: true }); break;
        // Cartoon-Orchester (DOTT): Xylofon, Fagott im Staccato, gestopfte Trompete mit Wah-Wah, Lotusflöte
        case 'xylo': osc('sine', f, t, 0.26, 0.13, bus, { decay: true, attack: 0.001 }); osc('sine', f * 3.93, t, 0.07, 0.05, bus, { decay: true, attack: 0.001 }); nz(t, 0.012, 0.07, bus, { type: 'bandpass', f: 2600, q: 2 }); break;
        case 'fagott': osc('sawtooth', f, t, Math.min(d * 0.55, 0.3), 0.075, bus, { lp: 620, q: 3.5, attack: 0.012, release: 0.05 }); osc('square', f, t, Math.min(d * 0.5, 0.26), 0.035, bus, { lp: 1150, q: 5, attack: 0.012, release: 0.05 }); break;
        case 'wah': osc('sawtooth', f, t, d * 0.92, 0.05, bus, { lp: 420, lp2: 2300, lpT: Math.min(0.16, d * 0.45), q: 6, attack: 0.02, release: 0.06, vib: d > 0.5 ? 6 : 0 }); osc('square', f, t, d * 0.9, 0.016, bus, { lp: 900, lp2: 2600, lpT: 0.14, q: 4, attack: 0.02 }); break;
        case 'floete': osc('sine', f, t, d, 0.05, bus, { f2: f * 2, attack: 0.02, release: 0.05, vib: 7 }); nz(t, d, 0.006, bus, { type: 'bandpass', f: f * 2, f2: f * 3, q: 3, attack: 0.03 }); break;
        case 'tuba': osc('sawtooth', f, t, d * 0.7, 0.12, bus, { lp: 420, attack: 0.02 }); break;
        case 'arp': osc('sawtooth', f, t, 0.2, 0.045, bus, { lp: 2000, decay: true }); osc('sawtooth', f, t, 0.2, 0.03, bus, { lp: 2000, decay: true, detune: 9 }); break;
        case 'synbass': osc('square', f, t, d * 0.9, 0.08, bus, { lp: 600, attack: 0.01 }); break;
        case 'bell': osc('sine', f, t, 0.9, 0.08, bus, { decay: true }); osc('sine', f * 2.01, t, 0.5, 0.025, bus, { decay: true }); break;
        case 'clar': osc('square', f, t, d * 0.9, 0.04, bus, { lp: 1500, attack: 0.03, release: 0.08, vib: 3 }); osc('triangle', f, t, d * 0.9, 0.05, bus, { attack: 0.03 }); break;
        case 'pad': osc('sawtooth', f, t, d, 0.022, bus, { lp: 900, attack: 0.25, release: 0.3, detune: -7 }); osc('sawtooth', f, t, d, 0.022, bus, { lp: 900, attack: 0.25, release: 0.3, detune: 7 }); break;
        case 'strings': for (const dt of [-9, 0, 9]) osc('sawtooth', f, t, d, 0.016, bus, { lp: 2400, attack: 0.18, release: 0.25, detune: dt, vib: 2.5 }); break;
        case 'brass': osc('sawtooth', f, t, d * 0.9, 0.045, bus, { lp: 480, lp2: 2600, lpT: 0.09, attack: 0.03, release: 0.08 }); osc('sawtooth', f, t, d * 0.9, 0.025, bus, { lp: 480, lp2: 2200, lpT: 0.1, attack: 0.04, detune: 7 }); break;
        case 'epiano': fm(f, t, Math.max(d, 0.5) * 1.3, 0.055, bus, 1, 1.6); fm(f, t, 0.35, 0.012, bus, 14, 0.4); break;
        case 'pluck': osc('triangle', f, t, 0.6, 0.11, bus, { decay: true, attack: 0.002 }); osc('sawtooth', f, t, 0.35, 0.035, bus, { lp: 3400, lp2: 600, lpT: 0.3, decay: true, attack: 0.002 }); break;
        case 'fiddle': osc('sawtooth', f, t, d * 0.95, 0.04, bus, { lp: 2800, attack: 0.04, release: 0.06, vib: 5 }); osc('sawtooth', f, t, d * 0.95, 0.018, bus, { lp: 2000, attack: 0.05, detune: 6, vib: 4 }); break;
        case 'guitar': guitar(f, t, d * 0.92, 0.07, bus); break;
        case 'chug': guitar(f, t, d, 0.06, bus, true); break;
        // Theremin: weicher Sinus mit langsamem Einschwingen und breitem Vibrato, dazu eine leise Oktave
        case 'theremin': osc('sine', f, t, d * 0.97, 0.07, bus, { attack: 0.09, release: 0.18, vib: f * 0.014 }); osc('triangle', f * 2, t, d * 0.97, 0.01, bus, { attack: 0.12, release: 0.18, vib: f * 0.028 }); break;
        case 'organ': osc('triangle', f, t, d * 0.95, 0.035, bus, { attack: 0.06, release: 0.15 }); osc('sine', f * 2, t, d * 0.95, 0.015, bus, { attack: 0.06, release: 0.15 }); break;
        default: osc('triangle', f, t, d, 0.08, bus);
      }
    }
  }

  // sparsame Fassungen der aufwendigen Instrumente: ein Oszillator statt zwei oder drei
  const LITE_INST = {
    harp: (f, t, d, bus) => osc('sawtooth', f, t, 0.5, 0.09, bus, { lp: 2800, decay: true, attack: 0.003 }),
    arp: (f, t, d, bus) => osc('sawtooth', f, t, 0.2, 0.06, bus, { lp: 2000, decay: true }),
    bell: (f, t, d, bus) => osc('sine', f, t, 0.9, 0.09, bus, { decay: true }),
    clar: (f, t, d, bus) => osc('square', f, t, d * 0.9, 0.055, bus, { lp: 1500, attack: 0.03, release: 0.08 }),
    pad: (f, t, d, bus) => osc('sawtooth', f, t, d, 0.034, bus, { lp: 900, attack: 0.25, release: 0.3 }),
    strings: (f, t, d, bus) => osc('sawtooth', f, t, d, 0.034, bus, { lp: 2400, attack: 0.18, release: 0.25 }),
    brass: (f, t, d, bus) => osc('sawtooth', f, t, d * 0.9, 0.06, bus, { lp: 480, lp2: 2600, lpT: 0.09, attack: 0.03, release: 0.08 }),
    epiano: (f, t, d, bus) => fm(f, t, Math.max(d, 0.5) * 1.3, 0.06, bus, 1, 1.6),
    pluck: (f, t, d, bus) => osc('triangle', f, t, 0.6, 0.12, bus, { decay: true, attack: 0.002 }),
    fiddle: (f, t, d, bus) => osc('sawtooth', f, t, d * 0.95, 0.05, bus, { lp: 2800, attack: 0.04, release: 0.06 }),
    organ: (f, t, d, bus) => osc('triangle', f, t, d * 0.95, 0.045, bus, { attack: 0.06, release: 0.15 }),
  };
  // ---------- Musikstücke (eigene Kompositionen, je 8 Takte als Loop) ----------
  const x2 = s => s + ' ' + s;
  // Begleitung aus Akkordsymbolen erzeugen: 'jig' = 6/8-Zupfmuster, 'bossa' = synkopierte Bossa-Akkorde
  const TRIADS = { D: ['D3', 'F#3', 'A3'], G: ['G2', 'B2', 'D3'], A: ['A2', 'C#3', 'E3'], Bm: ['B2', 'D3', 'F#3'] };
  function CHORDS(list, style) {
    return list.split(' ').map(ch => {
      if (style === 'jig') { const [r, m, f] = TRIADS[ch]; return `${r}:0.5 ${f}:0.5 ${m}:0.5 ${r.replace(/\d/, n => +n + 1)}:0.5 ${f}:0.5 ${m}:0.5`; }
      return `${ch}:1 -:0.5 ${ch}:0.5 -:0.5 ${ch}:1 ${ch}:0.5`;
    }).join(' ');
  }
  const THEMES = {
    // Tentakelvania (Spielautomat, eigene Komposition): treibendes d-Moll wie auf der alten Konsole – Rechteck-Melodie,
    // Dreieck-Bass im Galopp, Rauschen als Schlagzeug
    vania: { bpm: 158, tracks: [
      { inst: 'chip', seq: 'D5:0.5 D5:0.25 D5:0.25 A5:0.5 D5:0.5 G5:0.5 F5:0.5 E5:0.5 D5:0.5 C5:0.5 D5:0.5 E5:0.5 F5:0.5 E5:1 A4:1 ' +
        'D5:0.5 D5:0.25 D5:0.25 A5:0.5 D5:0.5 Bb5:0.5 A5:0.5 G5:0.5 F5:0.5 G5:0.5 A5:0.5 F5:0.5 D5:0.5 E5:1 C#5:1 ' +
        'F5:0.5 G5:0.5 A5:1 A5:0.5 Bb5:0.5 A5:0.5 G5:0.5 F5:1 E5:0.5 F5:0.5 G5:1 E5:1 ' +
        'D5:0.5 F5:0.5 A5:0.5 D6:0.5 C6:0.5 A5:0.5 F5:0.5 G5:0.5 A5:2 -:1 C#5:0.5 E5:0.5' },
      { inst: 'chip2', lvl: 1, seq: '-:0.5 D5:0.5 D5:0.25 D5:0.25 A5:0.5 D5:0.5 G5:0.5 F5:0.5 E5:0.5 D5:0.5 C5:0.5 D5:0.5 E5:0.5 F5:0.5 E5:1 A4:1 -:23.5' },   // Echo
      { inst: 'nesbass', seq: ['D', 'D', 'Bb', 'C', 'D', 'D', 'Bb', 'A', 'F', 'F', 'C', 'C', 'D', 'Bb', 'A', 'A'].map(n => { const o = ['Bb', 'A', 'C'].includes(n) ? 1 : 2; return `${n}${o}:0.5 ${n}${o + 1}:0.5 ${n}${o}:0.5 ${n}${o + 1}:0.5`; }).join(' ') },
      { inst: 'drum', seq: Array(16).fill('K:0.5 H:0.5 S:0.5 H:0.5').join(' ') },
    ] },
    // Bosskampf gegen den Lila Tentakel: schneller, chromatisch drängend
    vaniaBoss: { bpm: 176, tracks: [
      { inst: 'chip', seq: 'A4:0.5 Bb4:0.5 A4:0.5 G#4:0.5 A4:0.5 D5:0.5 C5:0.5 Bb4:0.5 A4:0.5 Bb4:0.5 A4:0.5 G#4:0.5 A4:1 E5:1 ' +
        'F5:0.5 E5:0.5 D5:0.5 C#5:0.5 D5:0.5 F5:0.5 A5:0.5 G#5:0.5 A5:2 E5:1 A4:1' },
      { inst: 'nesbass', seq: Array(8).fill('A1:0.5 A2:0.5').join(' ') + ' ' + Array(4).fill('Bb1:0.5 Bb2:0.5').join(' ') + ' ' + Array(4).fill('A1:0.5 A2:0.5').join(' ') },
      { inst: 'drum', seq: Array(16).fill('K:0.5 S:0.5').join(' ') },
    ] },

    // Kellerjazz (eigene Komposition): schleichender Swing in c-Moll – Laufbass, gedämpfte Akkorde, freche Klarinette
    keller: { fill: true, swing: 0.16, bpm: 106, tracks: [
      { inst: 'clar', seq: '-:1 G4:0.5 F#4:0.5 G4:1 C5:1 -:1 Eb5:0.5 D5:0.5 C5:1 A4:1 -:0.5 G4:0.5 Bb4:0.5 C5:0.5 Eb5:1 C5:1 C5:1 Ab4:1 F4:2 ' +
        '-:1 Ab4:0.5 G4:0.5 Ab4:1 C5:1 Eb5:1.5 D5:0.5 C5:1 G4:1 Ab4:1 C5:1 Eb5:1 F#5:1 F5:1 D5:1 B4:2 ' +
        'C5:0.5 Eb5:0.5 F5:0.5 F#5:0.5 G5:1 Eb5:1 -:1 C5:0.5 Bb4:0.5 A4:1 G4:1 G5:0.5 F5:0.5 Eb5:0.5 C5:0.5 Bb4:1 C5:1 Ab4:0.5 C5:0.5 F5:1 Eb5:2 ' +
        'F5:0.5 Ab5:0.5 G5:0.5 F5:0.5 Eb5:1 C5:1 G4:0.5 C5:0.5 Eb5:1 D5:1 C5:1 F#5:1 F5:0.5 Eb5:0.5 C5:1 Ab4:1 G4:0.5 B4:0.5 D5:1 C5:2' },
      { inst: 'pizz', seq: ['C2 Eb2 G2 A2', 'Bb2 A2 G2 Eb2', 'C2 D2 Eb2 E2', 'F2 G2 Ab2 A2', 'F2 Ab2 C3 Ab2', 'C2 Eb2 G2 Eb2', 'Ab1 C2 Eb2 F#2', 'G1 B1 D2 F2',
        'C2 G2 Eb2 G2', 'C2 Bb1 A1 G1', 'C2 D2 Eb2 E2', 'F2 Eb2 D2 C2', 'F2 G2 Ab2 A2', 'C2 G2 C3 G2', 'Ab1 Eb2 C2 Ab1', 'G1 D2 C2 G1'].map(z => z.split(' ').map(n => n + ':1').join(' ')).join(' ') },
      { inst: 'epiano', seq: ['Eb3+G3+A3+D4', 'Eb3+G3+A3+D4', 'Eb3+G3+Bb3+D4', 'Ab3+C4+Eb4+G4', 'Ab3+C4+Eb4+G4', 'Eb3+G3+A3+D4', 'C3+Eb3+F#3+Bb3', 'B2+F3+Ab3+D4',
        'Eb3+G3+A3+D4', 'Eb3+G3+A3+D4', 'Eb3+G3+Bb3+D4', 'Ab3+C4+Eb4+G4', 'Ab3+C4+Eb4+G4', 'Eb3+G3+A3+D4', 'C3+Eb3+F#3+Bb3', 'B2+F3+G3+D4'].map(c => `-:1.5 ${c}:0.5 -:1 ${c}:1`).join(' ') },
      { inst: 'drum', seq: Array(16).fill('H:1 R:0.5 H:0.5 H:1 R:0.5 H:0.5').join(' ') },
      { inst: 'bell', lvl: 1, seq: Array(4).fill('-:3 G5:0.5 C6:0.5 -:7 F#5:0.5 G5:0.5 -:4').join(' ') },
    ] },
    // Scherzartikel-Messe (eigene Komposition): übermütiger Zirkus-Ragtime in C-Dur mit Tuba-Humptata
    messe: { fill: true, swing: 0.08, bpm: 138, tracks: [
      { inst: 'clar', seq: 'E5:0.5 D#5:0.5 E5:0.5 C5:0.5 G4:1 C5:1 D5:0.5 C#5:0.5 D5:0.5 B4:0.5 G4:2 F5:0.5 E5:0.5 F5:0.5 D5:0.5 B4:1 D5:1 E5:0.5 F5:0.5 F#5:0.5 G5:0.5 E5:2 ' +
        'A5:0.5 G#5:0.5 A5:0.5 E5:0.5 C5:1 A4:1 F5:0.5 A5:0.5 G5:0.5 F5:0.5 E5:1 D5:1 C5:0.5 E5:0.5 G5:1 F5:0.5 D5:0.5 B4:1 C5:1 G4:0.5 B4:0.5 C5:2 ' +
        'C5:0.5 -:0.5 C5:0.5 -:0.5 A4:0.5 C5:0.5 F5:1 E5:0.5 -:0.5 E5:0.5 -:0.5 C5:0.5 E5:0.5 G5:1 F#5:0.5 A5:0.5 C6:0.5 A5:0.5 F#5:1 D5:1 G5:0.5 F#5:0.5 F5:0.5 E5:0.5 D5:2 ' +
        'E5:0.5 D#5:0.5 E5:0.5 C5:0.5 G4:1 C5:1 A5:0.5 G5:0.5 F5:0.5 E5:0.5 D5:1 F5:1 E5:0.5 G5:0.5 C6:1 B5:0.5 A5:0.5 G5:0.5 F5:0.5 E5:0.5 D5:0.5 C5:0.5 B4:0.5 C5:2' },
      { inst: 'tuba', seq: [['C', 'G'], ['G', 'D'], ['G', 'D'], ['C', 'G'], ['A', 'E'], ['F', 'C'], ['G', 'D'], ['C', 'G'], ['F', 'C'], ['C', 'G'], ['D', 'A'], ['G', 'D'], ['C', 'G'], ['F', 'C'], ['C', 'G'], ['G', 'C']].map(([a, b]) => { const o = n => n + ({ C: 2, D: 2, E: 2, F: 2, G: 1, A: 1 }[n]); return `${o(a)}:1 -:1 ${o(b)}:1 -:1`; }).join(' ') },
      { inst: 'pluck', seq: ['E3+G3+C4', 'F3+G3+B3', 'F3+G3+B3', 'E3+G3+C4', 'E3+A3+C4', 'F3+A3+C4', 'F3+G3+B3', 'E3+G3+C4', 'F3+A3+C4', 'E3+G3+C4', 'F#3+A3+C4', 'F3+G3+B3', 'E3+G3+C4', 'F3+A3+D4', 'E3+G3+C4', 'F3+G3+B3'].map(c => `-:1 ${c}:1 -:1 ${c}:1`).join(' ') },
      { inst: 'drum', seq: Array(16).fill('K:1 S:0.5 H:0.5 K:1 S:1').join(' ') },
      { inst: 'brass', lvl: 1, seq: '-:28 G4:0.5 A4:0.5 B4:0.5 C5:0.5 -:2 -:28 G4+B4:1 C5+E5:1 -:2'.replace('-:2 -:28', '-:30') },
    ] },
    // Raumhafen-Funk (eigene Komposition): Slap-Bass in e-dorisch, E-Piano-Tupfer, Bläsersätze unter Neonlicht
    raumhafen: { fill: true, bpm: 108, tracks: [
      { inst: 'brass', seq: '-:0.5 E4:0.5 G4:0.5 A4:0.5 B4:1 D5:0.5 B4:0.5 C#5:1.5 A4:0.5 E4:2 -:0.5 E4:0.5 G4:0.5 A4:0.5 B4:0.5 D5:0.5 E5:1 F#5:0.5 E5:0.5 C#5:1 A4:2 ' +
        'G5:1 F#5:0.5 D5:0.5 B4:1 D5:1 C#5:1 B4:0.5 A4:0.5 F#4:1 A4:1 G4:0.5 A4:0.5 B4:0.5 D5:0.5 E5:1 D5:0.5 B4:0.5 A4:0.5 B4:0.5 C#5:1 E5:2 ' +
        'B5:1 A5:0.5 G5:0.5 E5:1 D5:1 C#5:0.5 E5:0.5 A5:1 G5:0.5 E5:0.5 C#5:1 B4:0.5 D5:0.5 E5:0.5 G5:0.5 F#5:1 D5:1 E5:1 C#5:0.5 A4:0.5 B4:2 ' +
        'G5:0.5 G5:0.5 F#5:0.5 D5:0.5 B4:1 G4:1 A4:0.5 C#5:0.5 E5:0.5 F#5:0.5 E5:1 C#5:1 C5:1 E5:1 G5:1 E5:1 D#5:0.5 F#5:0.5 B5:1 A5:0.5 F#5:0.5 D#5:1' },
      { inst: 'slap', seq: ['E', 'A', 'E', 'A', 'G', 'D', 'E', 'A', 'E', 'A', 'G', 'A', 'G', 'A', 'C', 'B'].map(n => { const o = { E: 2, A: 1, G: 1, D: 2, C: 2, B: 1 }[n], q = { E: 'B1', A: 'E2', G: 'D2', D: 'A1', C: 'G2', B: 'F#2' }[n]; return `${n}${o}:0.75 ${n}${o}:0.25 -:0.5 ${n}${o + 1}:0.5 -:0.25 ${n}${o}:0.75 ${q}:0.5 ${n}${o + 1}:0.5`; }).join(' ') },
      { inst: 'epiano', seq: ['G3+B3+D4+F#4', 'G3+A3+C#4+E4', 'G3+B3+D4+F#4', 'G3+A3+C#4+E4', 'G3+B3+D4+F#4', 'F#3+A3+D4+E4', 'G3+B3+D4+F#4', 'G3+A3+C#4+E4', 'G3+B3+D4+F#4', 'G3+A3+C#4+E4', 'G3+B3+D4+F#4', 'G3+A3+C#4+E4', 'G3+B3+D4+F#4', 'G3+A3+C#4+E4', 'G3+B3+C4+E4', 'F#3+A3+B3+D#4'].map(c => `-:0.5 ${c}:0.25 -:0.75 ${c}:0.5 -:0.75 ${c}:0.25 ${c}:1`).join(' ') },
      { inst: 'drum', seq: Array(16).fill('K:0.75 K:0.25 S:0.75 K:0.25 -:0.5 K:0.5 S:1').join(' ') },
      { inst: 'drum', seq: Array(64).fill('H:0.25 H:0.25 H:0.25 H:0.25').join(' ') },
      { inst: 'arp', lvl: 1, seq: Array(8).fill('E5:0.25 B4:0.25 D5:0.25 F#5:0.25 -:3 E5:0.25 C#5:0.25 A4:0.25 G4:0.25 -:3').join(' ') },
    ] },
    // Unter zwei Monden (Mars, eigene Komposition): einsamer Weltraum-Western in e-phrygisch, Theremin über gezupfter Gitarre
    mars: { bpm: 84, tracks: [
      { inst: 'theremin', seq: 'B4:3 E5:1 F5:1.5 E5:0.5 D5:2 C5:2 D5:1 E5:1 B4:4 A4:2 C5:1 E5:1 G5:1.5 F5:0.5 D5:2 F5:1 E5:1 D5:1 C5:1 B4:4 ' +
        'E5:2 G5:1 B5:1 A5:1.5 G5:0.5 F5:2 E5:2 C5:1 G5:1 F#5:4 A5:2 F5:1 D5:1 G5:2 E5:1 C5:1 F5:1 E5:1 D5:0.5 C5:0.5 D5:1 E5:4' },
      { inst: 'pluck', seq: ['E2 B2 E3 G3', 'F2 C3 F3 A3', 'C3 G3 C4 E4', 'E2 B2 E3 G3', 'A2 E3 A3 C4', 'D3 F3 A3 D4', 'F2 C3 F3 A3', 'E2 B2 E3 G#3', 'E2 B2 E3 G3', 'F2 C3 F3 A3', 'C3 G3 C4 E4', 'B2 F#3 B3 D4', 'D3 F3 A3 D4', 'C3 G3 C4 E4', 'F2 C3 F3 A3', 'E2 B2 E3 G#3'].map(z => { const [a, b, c, d] = z.split(' '); return `${a}:0.75 ${a}:0.25 ${c}:0.5 ${b}:0.5 ${d}:0.75 ${c}:0.25 ${d}:0.5 ${b}:0.5`; }).join(' ') },
      { inst: 'pad', seq: 'E3+G3+B3:4 F3+A3+C4:4 E3+G3+C4:4 E3+G3+B3:4 E3+A3+C4:4 F3+A3+D4:4 F3+A3+C4:4 E3+G#3+B3:4 E3+G3+B3:4 F3+A3+C4:4 E3+G3+C4:4 F#3+B3+D4:4 F3+A3+D4:4 E3+G3+C4:4 F3+A3+C4:4 E3+G#3+B3:4' },
      { inst: 'tuba', seq: 'E2:4 F2:4 C2:4 E2:4 A1:4 D2:4 F2:4 E2:4 E2:4 F2:4 C2:4 B1:4 D2:4 C2:4 F2:4 E2:4' },
      { inst: 'drum', seq: Array(16).fill('T:1.5 T:0.5 R:1 T:0.5 T:0.5').join(' ') },
      { inst: 'bell', lvl: 1, seq: Array(8).fill('B5:1 -:1 E6:1 -:5').join(' ') },
    ] },
    // Lila rastet aus (Bosskampf, eigene Komposition): c-Moll im Galopp, Orgel, Bläser und Gitarre, B-Teil über neapolitanischem Des
    lilaBoss: { fill: true, bpm: 164, tracks: [
      { inst: 'brass', seq: 'C5:1 -:0.5 C5:0.5 Eb5:1 D5:1 C5:0.5 B4:0.5 C5:1 G4:2 Ab4:1 -:0.5 Ab4:0.5 C5:1 Eb5:1 D5:0.5 C5:0.5 B4:1 G4:2 C5:1 -:0.5 C5:0.5 Eb5:1 G5:1 Ab5:0.5 G5:0.5 F5:1 Eb5:2 F5:0.5 Eb5:0.5 D5:0.5 C5:0.5 B4:1 D5:1 C5:3 -:1 ' +
        'Db5:1.5 F5:0.5 Ab5:1 F5:1 C5:1.5 Eb5:0.5 G5:1 Eb5:1 Db5:1 F5:1 Ab5:1 Bb5:1 G5:1.5 F5:0.5 Eb5:2 F#5:1 A5:1 C6:1 A5:1 G5:1 Eb5:1 C5:2 Ab5:0.5 G5:0.5 F#5:0.5 F5:0.5 Eb5:0.5 D5:0.5 C5:0.5 B4:0.5 G5:2 B5:2' },
      { inst: 'synbass', seq: ['C', 'C', 'Ab', 'G', 'C', 'F', 'G', 'C', 'Db', 'C', 'Db', 'C', 'F#', 'C', 'Ab', 'G'].map(n => { const o = /Ab|G|F/.test(n) ? 1 : 2; return Array(4).fill(`${n}${o}:0.5 ${n}${o}:0.25 ${n}${o + 1}:0.25`).join(' '); }).join(' ') },
      { inst: 'organ', seq: ['C3+Eb3+G3', 'C3+Eb3+G3', 'C3+Eb3+Ab3', 'B2+D3+G3', 'C3+Eb3+G3', 'C3+F3+Ab3', 'B2+D3+G3', 'C3+Eb3+G3', 'Db3+F3+Ab3', 'C3+Eb3+G3', 'Db3+F3+Ab3', 'C3+Eb3+G3', 'C3+Eb3+F#3', 'C3+Eb3+G3', 'C3+Eb3+Ab3', 'B2+D3+G3'].map(c => `${c}:3 ${c}:1`).join(' ') },
      { inst: 'chug', seq: ['C3+G3', 'C3+G3', 'Ab2+Eb3', 'G2+D3', 'C3+G3', 'F2+C3', 'G2+D3', 'C3+G3', 'Db3+Ab3', 'C3+G3', 'Db3+Ab3', 'C3+G3', 'F#2+C3', 'C3+G3', 'Ab2+Eb3', 'G2+D3'].map(c => `${c}:0.5 ${c}:0.5 -:0.5 ${c}:0.5 ${c}:0.5 -:0.5 ${c}:1`).join(' ') },
      { inst: 'drum', seq: Array(16).fill('K:0.5 K:0.5 S:0.5 K:0.5 K:0.5 K:0.5 S:0.5 S:0.5').join(' ') },
      { inst: 'drum', seq: Array(128).fill('H:0.5').join(' ') },
    ] },

    title: { bpm: 100, tracks: [
      { inst: 'tuba', seq: x2('E2:1 B2:1 E2:1 B2:1 E2:1 B2:1 E2:1 B2:1 C2:1 G2:1 C2:1 G2:1 B1:1 F#2:1 B1:1 F#2:1') },
      { inst: 'clar', seq: 'E4:0.5 F#4:0.5 G4:1 B4:1 -:1 A4:0.5 G4:0.5 F#4:1 E4:1 -:1 C5:1 B4:0.5 A4:0.5 G4:1 E4:1 F#4:1 D#4:1 B3:2 E4:0.5 F#4:0.5 G4:1 B4:1 E5:1 D5:0.5 C5:0.5 B4:1 A4:1 G4:1 C5:1 E5:1 D#5:1 B4:1 E5:2 -:2' },
      { inst: 'pad', seq: x2('E3+G3+B3:4 E3+G3+B3:4 C3+E3+G3:4 B2+D#3+F#3:4') },
      { inst: 'drum', seq: Array(32).fill('-:0.5 H:0.5').join(' ') },
    ] },
    past: { bpm: 132, tracks: [
      { inst: 'harp', seq: 'G4:1 B4:1 D5:1 C5:1 B4:0.5 A4:0.5 B4:1 A4:1 F#4:1 D4:1 G4:2 D5:1 E5:1 D5:1 C5:1 B4:1 A4:1 G4:1 A4:1 B4:0.5 A4:0.5 F#4:1 G4:3 B4:1 C5:1 D5:1 E5:2 D5:1 C5:1 B4:1 A4:1 B4:2 G4:1 A4:1 B4:1 C5:1 D5:1 C5:1 B4:1 A4:1 G4:1 F#4:1 G4:3' },
      { inst: 'harp', seq: 'G2:1 D3:1 B2:1 A2:1 D3:1 G2:1 D2:1 A2:1 F#2:1 G2:1 B2:1 D3:1 C3:1 E3:1 G2:1 G2:1 D3:1 B2:1 D2:1 F#2:1 A2:1 G2:1 D2:1 G2:1 G2:1 B2:1 D3:1 C3:1 E3:1 G3:1 A2:1 C3:1 E3:1 G2:1 B2:1 D3:1 F#2:1 A2:1 D3:1 G2:1 B2:1 D3:1 D2:1 F#2:1 A2:1 G2:1 D2:1 G1:1' },
      { inst: 'organ', seq: 'G3+B3+D4:3 A3+C4+D4:3 D3+F#3+A3:3 G3+B3+D4:3 C3+E3+G3:3 G3+B3+D4:3 D3+F#3+A3:3 G3+B3+D4:3 G3+B3+D4:3 C3+E3+G3:3 A2+C3+E3:3 G3+B3+D4:3 D3+F#3+A3:3 G3+B3+D4:3 D3+F#3+A3:3 G3+B3+D4:3' },
      { inst: 'clar', lvl: 1, seq: 'D5:3 C5:3 A4:3 B4:3 C5:3 B4:3 A4:3 G4:3 B4:3 C5:3 C5:3 B4:3 A4:3 B4:3 A4:3 G4:3' },
      { inst: 'drum', lvl: 2, seq: Array(16).fill('K:1 H:1 H:1').join(' ') },
    ] },
    // Zeitalter-Themen jetzt mit A- und B-Teil (16 Takte), damit der Loop nicht so schnell ermüdet
    present: { fill: true, bpm: 116, tracks: [
      { inst: 'pizz', seq: x2('D2:1 A2:1 D3:1 A2:1 D2:1 A2:1 D3:1 A2:1 Bb1:1 F2:1 Bb2:1 F2:1 A1:1 E2:1 A2:1 C#3:1') + ' ' + x2('G2:1 D3:1 G3:1 D3:1 F2:1 C3:1 F3:1 C3:1 Bb1:1 F2:1 Bb2:1 F2:1 A1:1 E2:1 A2:1 E2:1') },
      { inst: 'bassoon', seq: 'D4:0.5 -:0.5 F4:0.5 -:0.5 A4:1 G4:0.5 F4:0.5 E4:1 F4:0.5 E4:0.5 D4:2 Bb4:0.5 -:0.5 A4:0.5 -:0.5 G4:1 F4:1 E4:1 C#4:1 A3:2 D4:0.5 -:0.5 F4:0.5 -:0.5 A4:1 D5:1 C5:0.5 Bb4:0.5 A4:0.5 G4:0.5 A4:2 Bb4:1 G4:1 E4:1 C#4:1 D4:2 -:2 G4:1 Bb4:0.5 A4:0.5 G4:1 D4:1 F4:1 A4:0.5 G4:0.5 F4:2 D5:1 C5:0.5 Bb4:0.5 A4:1 F4:1 E4:2 C#4:2 G4:0.5 A4:0.5 Bb4:1 D5:1 Bb4:1 A4:0.5 G4:0.5 F4:1 A4:2 Bb4:1 A4:1 G4:1 E4:1 D4:4' },
      { inst: 'pad', seq: x2('D3+F3+A3:4 D3+F3+A3:4 Bb2+D3+F3:4 A2+C#3+E3:4') + ' ' + x2('G2+Bb2+D3:4 F2+A2+C3:4 Bb2+D3+F3:4 A2+C#3+E3:4') },
      { inst: 'drum', seq: Array(16).fill('K:1 H:1 S:1 H:1').join(' ') },
      { inst: 'bell', lvl: 1, seq: x2('A5:1 -:1 F5:1 -:1 D5:1 -:1 A4:1 -:1 F5:1 -:1 D5:1 -:1 E5:1 -:1 C#5:1 -:1') + ' ' + x2('G5:1 -:1 D5:1 -:1 F5:1 -:1 C5:1 -:1 F5:1 -:1 D5:1 -:1 E5:1 -:1 A4:1 -:1') },
      { inst: 'drum', lvl: 2, seq: Array(64).fill('-:0.5 H:0.5').join(' ') },
    ] },
    future: { fill: true, bpm: 124, tracks: [
      { inst: 'arp', seq: x2('A3:0.5 C4:0.5 E4:0.5 A4:0.5 E4:0.5 C4:0.5 A3:0.5 C4:0.5 F3:0.5 A3:0.5 C4:0.5 F4:0.5 C4:0.5 A3:0.5 F3:0.5 A3:0.5 C4:0.5 E4:0.5 G4:0.5 C5:0.5 G4:0.5 E4:0.5 C4:0.5 E4:0.5 G3:0.5 B3:0.5 D4:0.5 G4:0.5 D4:0.5 B3:0.5 G3:0.5 B3:0.5') + ' ' + x2('D4:0.5 F4:0.5 A4:0.5 D5:0.5 A4:0.5 F4:0.5 D4:0.5 F4:0.5 F3:0.5 A3:0.5 C4:0.5 F4:0.5 C4:0.5 A3:0.5 F3:0.5 A3:0.5 G3:0.5 B3:0.5 D4:0.5 G4:0.5 D4:0.5 B3:0.5 G3:0.5 B3:0.5 A3:0.5 C4:0.5 E4:0.5 A4:0.5 E4:0.5 C4:0.5 A3:0.5 C4:0.5') },
      { inst: 'synbass', seq: x2('A1:2 A2:2 F1:2 F2:2 C2:2 C3:2 G1:2 G2:2') + ' ' + x2('D2:2 D3:2 F1:2 F2:2 G1:2 G2:2 A1:2 A2:2') },
      { inst: 'bell', seq: 'E5:2 D5:1 C5:1 A4:4 G4:2 C5:1 E5:1 D5:4 E5:2 G5:1 E5:1 F5:2 E5:1 C5:1 D5:2 B4:2 A4:4 A5:2 G5:1 F5:1 D5:4 F5:2 E5:1 D5:1 B4:4 C5:1 D5:1 E5:2 F5:2 E5:1 D5:1 E5:2 G#4:2 A4:4' },
      { inst: 'pad', seq: x2('A3+C4+E4:4 F3+A3+C4:4 C4+E4+G4:4 G3+B3+D4:4') + ' ' + x2('D3+F3+A3:4 F3+A3+C4:4 G3+B3+D4:4 A3+C4+E4:4') },
      { inst: 'drum', seq: Array(16).fill('K:1 H:0.5 H:0.5 S:1 H:0.5 K:0.5').join(' ') },
      { inst: 'harp', lvl: 1, seq: x2('A4:1.5 E5:1.5 A5:1 F4:1.5 C5:1.5 F5:1 C5:1.5 G5:1.5 C6:1 G4:1.5 D5:1.5 G5:1') + ' ' + x2('D5:1.5 A5:1.5 D6:1 F4:1.5 C5:1.5 F5:1 G4:1.5 D5:1.5 G5:1 A4:1.5 E5:1.5 A5:1') },
      { inst: 'drum', lvl: 2, seq: Array(32).fill('-:0.5 H:0.25 H:0.25 -:0.5 H:0.5').join(' ') },
    ] },
    palace: { fill: true, bpm: 96, tracks: [
      { inst: 'tuba', seq: x2('C2:1 G2:1 C2:1 G2:1 Ab1:1 Eb2:1 Ab1:1 Eb2:1 F1:1 C2:1 F1:1 C2:1 G1:1 D2:1 G1:1 B1:1') },
      { inst: 'clar', seq: 'C4:1 Eb4:0.5 F4:0.5 G4:1 G4:1 Ab4:1 G4:0.5 F4:0.5 Eb4:2 F4:1 Ab4:0.5 G4:0.5 F4:1 Eb4:1 D4:1 B3:1 G3:2 C4:1 Eb4:0.5 F4:0.5 G4:1 C5:1 Bb4:0.5 Ab4:0.5 G4:1 F4:2 Eb4:1 D4:1 F4:1 B3:1 C4:2 -:2' },
      { inst: 'pad', seq: x2('C3+Eb3+G3:4 Ab2+C3+Eb3:4 F2+Ab2+C3:4 G2+B2+D3:4') },
      { inst: 'drum', seq: Array(8).fill('K:1 -:1 S:1 -:0.5 S:0.5').join(' ') },
      { inst: 'organ', lvl: 1, seq: x2('C5+G5:4 C5+Eb5:4 C5+F5:4 B4+D5:4') },
      { inst: 'drum', lvl: 2, seq: Array(16).fill('K:0.5 K:0.5 -:1').join(' ') },
    ] },
    tavern: { fill: true, bpm: 150, tracks: [
      { inst: 'fiddle', seq: 'A4:0.5 F#4:0.5 A4:0.5 D5:0.5 A4:0.5 F#4:0.5 B4:0.5 G4:0.5 B4:0.5 D5:0.5 B4:0.5 G4:0.5 A4:0.5 F#4:0.5 A4:0.5 F#5:0.5 E5:0.5 D5:0.5 E5:0.5 C#5:0.5 A4:0.5 E4:0.5 F#4:0.5 G4:0.5 A4:0.5 F#4:0.5 A4:0.5 D5:0.5 A4:0.5 F#4:0.5 B4:0.5 D5:0.5 G5:0.5 F#5:0.5 E5:0.5 D5:0.5 C#5:0.5 E5:0.5 A5:0.5 G5:0.5 E5:0.5 C#5:0.5 D5:1.5 A4:0.5 B4:0.5 C#5:0.5 ' +
        'F#5:0.5 D5:0.5 B4:0.5 F#5:0.5 D5:0.5 B4:0.5 G5:0.5 D5:0.5 B4:0.5 G5:0.5 D5:0.5 B4:0.5 F#5:0.5 E5:0.5 D5:0.5 A4:0.5 F#4:0.5 A4:0.5 E5:0.5 F#5:0.5 E5:0.5 C#5:0.5 B4:0.5 A4:0.5 B4:0.5 D5:0.5 F#5:0.5 B5:0.5 A5:0.5 F#5:0.5 G5:0.5 F#5:0.5 E5:0.5 D5:0.5 B4:0.5 G4:0.5 A4:0.5 C#5:0.5 E5:0.5 A5:0.5 G5:0.5 E5:0.5 D5:1.5 D4:1.5' },
      { inst: 'pluck', seq: CHORDS('D G D A D G A D Bm G D A Bm G A D', 'jig') },
      { inst: 'pizz', seq: 'D2:1.5 A2:1.5 G2:1.5 D2:1.5 D2:1.5 A2:1.5 A2:1.5 E2:1.5 D2:1.5 A2:1.5 G2:1.5 D2:1.5 A2:1.5 E2:1.5 D2:1.5 A2:1.5 B1:1.5 F#2:1.5 G2:1.5 D2:1.5 D2:1.5 A2:1.5 A2:1.5 E2:1.5 B1:1.5 F#2:1.5 G2:1.5 D2:1.5 A2:1.5 E2:1.5 D2:3' },
      { inst: 'drum', seq: Array(16).fill('T:1.5 T:0.5 T:0.5 T:0.5').join(' ') },
      { inst: 'clar', lvl: 1, seq: 'D5:3 D5:3 F#5:3 E5:3 D5:3 D5:3 C#5:3 D5:3 B4:3 B4:3 A4:3 C#5:3 D5:3 B4:3 C#5:3 D5:3' },
      { inst: 'drum', lvl: 2, seq: Array(16).fill('-:0.5 H:0.5 H:0.5 -:0.5 H:0.5 H:0.5').join(' ') },
    ] },
    lounge: { fill: true, swing: 0.1, bpm: 112, tracks: [
      { inst: 'epiano', seq: CHORDS('A3+C4+E4+G4 D3+F3+A3+C4 G3+B3+D4+F4 C4+E4+G4+B4 F3+A3+C4+E4 B3+D4+F4+A4 E3+G#3+B3+D4 A3+C4+E4+G4', 'bossa') },
      { inst: 'pizz', seq: 'A2:1.5 E2:0.5 A2:1.5 E2:0.5 D2:1.5 A2:0.5 D2:1.5 A2:0.5 G2:1.5 D2:0.5 G2:1.5 D2:0.5 C2:1.5 G2:0.5 C2:1.5 G2:0.5 F2:1.5 C2:0.5 F2:1.5 C2:0.5 B1:1.5 F2:0.5 B1:1.5 F2:0.5 E2:1.5 B1:0.5 E2:1.5 B1:0.5 A2:1.5 E2:0.5 A2:1.5 E2:0.5' },
      { inst: 'clar', seq: 'E5:1.5 D5:0.5 C5:1 B4:1 A4:2 C5:1 D5:1 F5:1.5 E5:0.5 D5:1 B4:1 E5:3 -:1 A5:1.5 G5:0.5 E5:1 C5:1 D5:1.5 C5:0.5 A4:1 F4:1 G#4:1 B4:1 D5:1 F5:1 E5:2 -:2' },
      { inst: 'drum', seq: Array(8).fill('K:1 H:0.5 R:0.5 H:0.5 K:0.5 R:0.5 H:0.5').join(' ') },
      { inst: 'strings', lvl: 1, seq: 'E4:4 F4:4 F4:4 E4:4 E4:4 D4:4 D4:4 C4:4' },
      { inst: 'drum', lvl: 2, seq: Array(16).fill('-:1.5 O:0.5').join(' ') },
    ] },
    ending: { fill: true, bpm: 126, tracks: [
      { inst: 'bell', seq: x2('C5:1 E5:1 G5:1 E5:1 F5:1 A5:1 G5:2 E5:1 C5:1 D5:1 B4:1 C5:4') },
      { inst: 'pizz', seq: x2('C3:1 G2:1 C3:1 G2:1 F2:1 C3:1 G2:2 C3:1 A2:1 G2:1 G2:1 C3:4') },
      { inst: 'pad', seq: x2('C4+E4+G4:4 F3+A3+C4:4 C4+E4+G4:4 G3+B3+D4:4') },
      { inst: 'drum', seq: Array(8).fill('K:1 H:1 S:1 H:1').join(' ') },
      { inst: 'brass', seq: 'G4:2 E4:2 A4:2 C5:2 G4:3 E4:1 D4:4 G4:2 E4:2 A4:2 C5:2 G4:2 E5:2 D5:4' },
      { inst: 'strings', seq: x2('C4+E4+G4:4 F3+A3+C4:4 C4+E4+G4:4 G3+B3+D4:4') },
      { inst: 'drum', seq: Array(8).fill('-:1 C:1 -:1 C:1').join(' ') },
      { inst: 'drum', seq: Array(64).fill('H:0.5').join(' ') },
    ] },
    // Ankunft vor der Villa (Vorspann-Kameraflug): eigene Komposition, A-Teil gotisch in d-Moll (Orgel, Streicher, Pauke wie
    // im Schloss-Prolog alter Vampirjagd-Spiele), B-Teil hell und heldenhaft in F-Dur mit Blech – darüber funkelnde Harfe wie
    // beim Flug um ein Prinzessinnenschloss; der Schluss kippt nach D-Dur
    ankunft: { bpm: 104, tracks: [
      { inst: 'organ', seq: 'D3+F3+A3:4 Bb2+D3+F3:4 C3+E3+G3:4 A2+C#3+E3:4 D3+F3+A3:4 G2+Bb2+D3:4 A2+C#3+E3:4 A2+C#3+E3:4 F3+A3+C4:4 C3+E3+G3:4 D3+F3+A3:4 Bb2+D3+F3:4 F3+A3+C4:4 C3+E3+G3:4 Bb2+D3+F3:2 A2+C#3+E3:2 D3+F#3+A3:4' },
      { inst: 'harp', seq: [['D4', 'A4', 'D5', 'F5'], ['Bb3', 'F4', 'Bb4', 'D5'], ['C4', 'G4', 'C5', 'E5'], ['A3', 'E4', 'A4', 'C#5'], ['D4', 'A4', 'D5', 'F5'], ['G3', 'D4', 'G4', 'Bb4'], ['A3', 'E4', 'A4', 'C#5'], ['A3', 'E4', 'A4', 'C#5'],
        ['F4', 'C5', 'F5', 'A5'], ['C4', 'G4', 'C5', 'E5'], ['D4', 'A4', 'D5', 'F5'], ['Bb3', 'F4', 'Bb4', 'D5'], ['F4', 'C5', 'F5', 'A5'], ['C4', 'G4', 'C5', 'E5'], ['Bb3', 'F4', 'A3', 'E4'], ['D4', 'A4', 'D5', 'F#5']]
        .map(([a, b, c, d]) => `${a}:0.5 ${b}:0.5 ${c}:0.5 ${d}:0.5 ${c}:0.5 ${b}:0.5 ${c}:0.5 ${b}:0.5`).join(' ') },
      { inst: 'strings', seq: 'A4:1.5 D5:0.5 F5:1 E5:1 D5:1.5 F5:0.5 Bb5:1 A5:1 G5:1 E5:0.5 C5:0.5 G4:1 C5:1 C#5:1 E5:1 A5:2 A5:1.5 F5:0.5 D5:1 F5:1 G5:1 Bb5:1 D6:1 Bb5:1 A5:1 G5:0.5 F5:0.5 E5:1 C#5:1 A4:4 -:32' },
      { inst: 'brass', seq: '-:32 C5:1 F5:1 A5:1.5 G5:0.5 G5:1 E5:1 C5:2 D5:1 F5:1 A5:1 D6:1 Bb5:1.5 A5:0.5 G5:1 F5:1 A5:1 C6:1 A5:1 F5:1 G5:1.5 F5:0.5 E5:1 C5:1 D5:1 F5:1 E5:1 C#5:1 D5:2 F#5:1 A5:1' },
      { inst: 'tuba', seq: 'D2:2 A1:2 Bb1:2 F2:2 C2:2 G2:2 A1:2 E2:2 D2:2 A1:2 G1:2 D2:2 A1:2 E2:2 A1:2 C#2:2 F2:2 C2:2 C2:2 G1:2 D2:2 A1:2 Bb1:2 F2:2 F2:2 C2:2 C2:2 G1:2 Bb1:2 A1:2 D2:2 A1:2' },
      { inst: 'drum', seq: Array(16).fill('K:1 -:1 K:1 -:0.5 K:0.5').join(' ') },
      { inst: 'bell', lvl: 1, seq: Array(8).fill('A6:1 -:1 D6:1 -:1 F6:1 -:1 E6:1 -:1').join(' ') },
      { inst: 'drum', lvl: 2, seq: Array(32).fill('-:1 H:0.5 H:0.5').join(' ') },
    ] },
    // Spuk-Walzer (Obergeschoss, Dachboden): eigene Komposition in e-Moll, 3/4 – Theremin über Orgel, Zupfbass auf der Eins,
    // Celesta-Tupfer und im zweiten Level ein Cembalo, das in Achteln die Akkorde zerlegt
    spuk: { bpm: 108, tracks: [
      { inst: 'theremin', seq: 'B4:2 E5:1 G5:2 F#5:1 E5:1.5 D5:0.5 C5:1 B4:3 B4:2 E5:1 G5:2 B5:1 A5:1.5 G5:0.5 F#5:1 D#5:3 ' +
        'D5:2 G5:1 F#5:2 A5:1 G5:1.5 F#5:0.5 E5:1 D#5:3 E5:2 C5:1 A4:2 C5:1 B4:1 D#5:1 F#5:1 E5:3' },
      { inst: 'pizz', seq: ['E2', 'E2', 'A1', 'B1', 'E2', 'C2', 'A1', 'B1', 'G1', 'D2', 'E2', 'B1', 'C2', 'A1', 'B1', 'E2'].map(n => `${n}:1 -:2`).join(' ') },
      { inst: 'organ', seq: ['E3+G3+B3', 'E3+G3+B3', 'A2+C3+E3', 'B2+D#3+F#3', 'E3+G3+B3', 'C3+E3+G3', 'A2+C3+E3', 'B2+D#3+A3', 'G2+B2+D3', 'D3+F#3+A3', 'E3+G3+B3', 'B2+D#3+F#3', 'C3+E3+G3', 'A2+C3+E3', 'B2+D#3+A3', 'E3+G3+B3'].map(c => `-:1 ${c}:1 ${c}:1`).join(' ') },
      { inst: 'bell', lvl: 1, seq: Array(8).fill(0).map((_, i) => `${['E6', 'B5', 'G6', 'D#6'][i % 4]}:3 -:3`).join(' ') },
      { inst: 'pluck', lvl: 2, seq: [['E3', 'B3', 'G4'], ['E3', 'B3', 'G4'], ['A2', 'E3', 'C4'], ['B2', 'F#3', 'D#4'], ['E3', 'B3', 'G4'], ['C3', 'G3', 'E4'], ['A2', 'E3', 'C4'], ['B2', 'F#3', 'A3'],
        ['G2', 'D3', 'B3'], ['D3', 'A3', 'F#4'], ['E3', 'B3', 'G4'], ['B2', 'F#3', 'D#4'], ['C3', 'G3', 'E4'], ['A2', 'E3', 'C4'], ['B2', 'F#3', 'A3'], ['E3', 'B3', 'G4']].map(([a, b, c]) => `${a}:0.5 ${b}:0.5 ${c}:0.5 ${b}:0.5 ${c}:0.5 ${b}:0.5`).join(' ') },
      { inst: 'drum', lvl: 2, seq: Array(16).fill('K:1 H:1 H:1').join(' ') },
    ] },
    // Uhrwerk (Castlevania-Stimmung, eigene Komposition): treibendes d-Moll, galoppierender Bass in Achteln, Orgel, Arpeggien,
    // Streicher mit der Melodie, im B-Teil heldenhaftes Blech mit einer dramatischen Wendung nach Es-Dur
    uhrwerk: { bpm: 140, tracks: [
      { inst: 'strings', seq: 'D5:1 A4:0.5 D5:0.5 F5:1 E5:1 D5:0.5 E5:0.5 F5:0.5 G5:0.5 A5:2 Bb5:1 A5:0.5 G5:0.5 F5:1 D5:1 E5:1 C5:1 G4:2 ' +
        'D5:1 A4:0.5 D5:0.5 F5:1 A5:1 D6:1.5 C6:0.5 A5:2 Bb5:1 A5:0.5 G5:0.5 F5:0.5 E5:0.5 D5:1 C#5:2 E5:1 A5:1 -:32' },
      { inst: 'brass', seq: '-:32 G5:1.5 F5:0.5 D5:1 Bb4:1 A4:1 D5:1 F5:2 Bb5:1.5 A5:0.5 F5:1 D5:1 E5:1 C#5:1 A4:2 G5:1 Bb5:1 D6:2 A5:1 F5:1 D5:2 Eb5:1 G5:1 Bb5:1 Eb6:1 C#6:2 A5:2' },
      { inst: 'synbass', seq: ['D', 'D', 'Bb', 'C', 'D', 'D', 'Bb', 'A', 'G', 'D', 'Bb', 'A', 'G', 'D', 'Eb', 'A'].map(n => { const o = ['Bb', 'A', 'Eb'].includes(n) ? 1 : 2; return Array(4).fill(`${n}${o}:0.5 ${n}${o + 1}:0.5`).join(' '); }).join(' ') },
      { inst: 'organ', seq: ['D3+F3+A3', 'D3+F3+A3', 'Bb2+D3+F3', 'C3+E3+G3', 'D3+F3+A3', 'D3+F3+A3', 'Bb2+D3+F3', 'A2+C#3+E3', 'G2+Bb2+D3', 'D3+F3+A3', 'Bb2+D3+F3', 'A2+C#3+E3', 'G2+Bb2+D3', 'D3+F3+A3', 'Eb3+G3+Bb3', 'A2+C#3+E3'].map(c => `${c}:4`).join(' ') },
      { inst: 'arp', lvl: 1, seq: [['D4', 'F4', 'A4'], ['D4', 'F4', 'A4'], ['Bb3', 'D4', 'F4'], ['C4', 'E4', 'G4'], ['D4', 'F4', 'A4'], ['D4', 'F4', 'A4'], ['Bb3', 'D4', 'F4'], ['A3', 'C#4', 'E4'],
        ['G3', 'Bb3', 'D4'], ['D4', 'F4', 'A4'], ['Bb3', 'D4', 'F4'], ['A3', 'C#4', 'E4'], ['G3', 'Bb3', 'D4'], ['D4', 'F4', 'A4'], ['Eb4', 'G4', 'Bb4'], ['A3', 'C#4', 'E4']].map(([a, b, c]) => `${a}:0.5 ${b}:0.5 ${c}:0.5 ${b}:0.5 ${a}:0.5 ${b}:0.5 ${c}:0.5 ${b}:0.5`).join(' ') },
      { inst: 'drum', seq: Array(16).fill('K:1 S:1 K:0.5 K:0.5 S:1').join(' ') },
      { inst: 'drum', lvl: 2, seq: Array(64).fill('H:0.5 H:0.5').join(' ') },
    ] },
    // Testkammer (eigene Komposition): kühle Elektronik in a-Moll, Arpeggien, Glocken-Melodie, Synthbass, knapper Beat
    kammer: { bpm: 112, tracks: [
      { inst: 'arp', seq: [['A3', 'C4', 'E4'], ['F3', 'A3', 'C4'], ['C4', 'E4', 'G4'], ['G3', 'B3', 'D4']].map(([a, b, c]) => Array(2).fill(`${a}:0.5 ${b}:0.5 ${c}:0.5 ${b}:0.5`).join(' ')).join(' ').repeat(1) + ' ' +
        [['A3', 'C4', 'E4'], ['F3', 'A3', 'C4'], ['C4', 'E4', 'G4'], ['G3', 'B3', 'D4']].map(([a, b, c]) => Array(2).fill(`${a}:0.5 ${b}:0.5 ${c}:0.5 ${b}:0.5`).join(' ')).join(' ') },
      { inst: 'bell', seq: 'E5:2 C5:1 A4:1 F5:2 E5:1 C5:1 G5:3 E5:1 D5:2 B4:2 A5:2 G5:1 E5:1 F5:1 E5:1 C5:2 E5:2 G5:1 E5:1 D5:4' },
      { inst: 'synbass', seq: 'A1:2 A2:2 F1:2 F2:2 C2:2 C3:2 G1:2 G2:2 A1:2 A2:2 F1:2 F2:2 C2:2 C3:2 G1:2 G2:2' },
      { inst: 'pad', seq: 'A3+C4+E4:4 F3+A3+C4:4 C4+E4+G4:4 G3+B3+D4:4 A3+C4+E4:4 F3+A3+C4:4 C4+E4+G4:4 G3+B3+D4:4' },
      { inst: 'drum', seq: Array(8).fill('K:1 H:0.5 H:0.5 S:1 H:0.5 H:0.5').join(' ') },
      { inst: 'drum', lvl: 2, seq: Array(32).fill('-:0.5 H:0.5').join(' ') },
    ] },
    // Dr. Freds Laborwalzer: schauriger 3/4-Takt mit Theremin, Zupfbass auf der Eins und Orgel auf zwei und drei
    lab: { bpm: 138, tracks: [
      { inst: 'theremin', seq: 'A4:2 D5:1 F5:2 E5:1 D5:1.5 C5:0.5 Bb4:1 A4:3 Bb4:2 D5:1 G5:2 F5:1 E5:1 C#5:1 E5:1 A5:3 F5:2 E5:1 C5:2 A4:1 Bb4:1 D5:1 G5:1 F5:3 D5:1 F5:1 Bb5:1 G5:2 Bb4:1 A4:1 C#5:1 E5:1 D5:3' },
      { inst: 'pizz', seq: 'D2:1 -:2 D2:1 -:2 G1:1 -:2 D2:1 -:2 Bb1:1 -:2 G1:1 -:2 A1:1 -:2 A1:1 -:2 D2:1 -:2 F1:1 -:2 G1:1 -:2 D2:1 -:2 Bb1:1 -:2 G1:1 -:2 A1:1 -:2 D2:1 -:2' },
      { inst: 'organ', seq: ['D3+F3+A3', 'D3+F3+A3', 'G2+Bb2+D3', 'D3+F3+A3', 'Bb2+D3+F3', 'G2+Bb2+D3', 'A2+C#3+E3', 'A2+C#3+E3', 'D3+F3+A3', 'F2+A2+C3', 'G2+Bb2+D3', 'D3+F3+A3', 'Bb2+D3+F3', 'G2+Bb2+D3', 'A2+C#3+E3', 'D3+F3+A3'].map(c => `-:1 ${c}:1 ${c}:1`).join(' ') },
      { inst: 'bell', lvl: 1, seq: 'A5:3 F5:3 G5:3 A5:3 F5:3 G5:3 E5:3 C#6:3 A5:3 A5:3 Bb5:3 F5:3 F5:3 D6:3 E5:3 D6:3' },
      { inst: 'drum', lvl: 2, seq: Array(16).fill('K:1 H:1 H:1').join(' ') },
    ] },
    // Wachparade: komischer Marsch für den Palast-Vorraum
    march: { fill: true, bpm: 112, tracks: [
      { inst: 'tuba', seq: x2('Bb1:1 F2:1 Bb1:1 F2:1 Eb2:1 Bb1:1 Eb2:1 Bb1:1 F2:1 C2:1 F2:1 C2:1 Bb1:1 F2:1 Bb1:2') },
      { inst: 'brass', seq: 'F4:1 Bb4:0.5 C5:0.5 D5:1 Bb4:1 Eb5:1 D5:0.5 C5:0.5 Bb4:1 G4:1 A4:1 C5:0.5 Bb4:0.5 A4:1 F4:1 Bb4:2 F4:1 -:1 D5:1 C5:0.5 Bb4:0.5 F4:1 Bb4:1 G4:1 Bb4:0.5 C5:0.5 Eb5:1 G5:1 F5:1 Eb5:0.5 D5:0.5 C5:1 A4:1 Bb4:3 -:1' },
      { inst: 'drum', seq: Array(16).fill('S:0.5 S:0.25 S:0.25 S:1').join(' ') },
      { inst: 'drum', seq: Array(8).fill('K:2 K:2').join(' ') },
      { inst: 'clar', lvl: 1, seq: x2('D5:4 Eb5:4 C5:4 D5:4') },
      { inst: 'drum', lvl: 2, seq: Array(32).fill('-:0.5 H:0.5').join(' ') },
    ] },
    // Hafen-Samba: eigene Komposition im Karnevals-Stil (D-Dur, A- und B-Teil) – Bläser-Melodie, Cavaquinho-Zupfakkorde
    // im Partido-alto-Muster, Samba-Bass (Grundton punktiert, Quinte auf zwei) und die ganze Bateria
    samba: { fill: true, bpm: 104, tracks: [
      { inst: 'brass', seq: 'A4:0.5 B4:0.25 D5:0.75 F#5:0.5 E5:0.5 D5:0.5 B4:0.5 A4:0.5 -:0.5 F#4:0.25 A4:0.25 D5:0.5 E5:0.5 F#5:1 E5:0.5 D5:0.5 ' +
        'G5:0.75 F#5:0.25 E5:0.5 D5:0.5 B4:0.75 G4:0.25 B4:0.5 D5:0.5 C#5:1 E5:0.5 A5:0.5 G5:0.5 E5:0.5 C#5:0.5 A4:0.5 ' +
        'B4:0.5 E5:0.25 G5:0.75 B5:0.5 A5:0.5 G5:0.5 E5:0.5 -:0.5 A5:0.75 G5:0.25 E5:0.5 C#5:0.5 E5:0.5 G5:0.5 F#5:0.5 E5:0.5 ' +
        'D5:0.5 F#5:0.25 A5:0.75 F#5:0.5 D5:0.5 A4:0.5 B4:0.5 C#5:0.5 D5:1.5 -:0.5 A4:0.5 D5:0.5 F#5:0.5 A5:0.5 ' +
        'B5:1 A5:0.5 G5:0.5 D5:0.75 B4:0.25 D5:0.5 G5:0.5 Bb5:1 A5:0.5 G5:0.5 D5:0.75 Bb4:0.25 D5:0.5 G5:0.5 ' +
        'A5:0.75 F#5:0.25 D5:0.5 A4:0.5 F#4:0.5 A4:0.5 D5:0.5 F#5:0.5 D#5:0.75 F#5:0.25 A5:0.5 B5:0.5 A5:0.5 F#5:0.5 D#5:0.5 B4:0.5 ' +
        'E5:0.5 G5:0.25 B5:0.75 G5:0.5 E5:0.5 B4:0.5 D5:0.5 E5:0.5 C#5:0.5 E5:0.25 G5:0.75 A5:0.5 G5:0.5 E5:0.5 C#5:0.5 A4:0.5 ' +
        'D5:0.5 E5:0.25 F#5:0.75 A5:0.5 F#5:0.5 E5:0.5 D5:0.5 E5:0.5 C#5:0.5 A4:0.25 E5:0.75 -:0.5 A4:0.25 B4:0.25 C#5:0.5 E5:1' },
      { inst: 'pluck', seq: ['D4+F#4+A4', 'D4+F#4+A4', 'D4+G4+B4', 'C#4+E4+G4', 'D4+G4+B4', 'C#4+E4+G4', 'D4+F#4+A4', 'D4+F#4+A4',
        'D4+G4+B4', 'D4+G4+Bb4', 'F#4+A4+D5', 'D#4+F#4+A4', 'D4+G4+B4', 'C#4+E4+G4', 'D4+F#4+A4', 'C#4+E4+G4'].map(c => `${c}:0.75 ${c}:0.75 ${c}:0.5 ${c}:0.5 ${c}:0.75 ${c}:0.75`).join(' ') },
      { inst: 'pizz', seq: [['D2', 'A1'], ['D2', 'A1'], ['E2', 'B1'], ['A1', 'E2'], ['E2', 'B1'], ['A1', 'E2'], ['D2', 'A1'], ['D2', 'A1'],
        ['G1', 'D2'], ['G1', 'D2'], ['F#2', 'A1'], ['B1', 'F#2'], ['E2', 'B1'], ['A1', 'E2'], ['D2', 'A1'], ['A1', 'E2']].map(([r, f]) => `${r}:0.75 ${r}:0.25 ${f}:1 ${r}:0.75 ${r}:0.25 ${f}:1`).join(' ') },
      { inst: 'drum', seq: Array(16).fill('Sm:1 Su:1 Sm:1 Su:1').join(' ') },
      { inst: 'drum', pan: 0.25, seq: Array(16).fill('Tb:0.5 Tb:0.25 Tb:0.5 Tb:0.5 Tb:0.25 Tb:0.5 Tb:0.25 Tb:0.5 Tb:0.5 Tb:0.25').join(' ') },
      { inst: 'drum', pan: -0.2, seq: Array(256).fill('Sh:0.25').join(' ') },
      { inst: 'drum', lvl: 1, pan: -0.35, seq: Array(16).fill('Ah:0.5 Al:0.5 Ah:0.25 Ah:0.25 Al:0.5 -:0.5 Ah:0.5 Al:0.5 Ah:0.5').join(' ') },
      { inst: 'drum', lvl: 2, pan: 0.35, seq: Array(8).fill('-:2.5 Cu:0.5 Cd:0.5 Cu:0.5 -:4').join(' ') },
      { inst: 'drum', lvl: 2, seq: x2('-:28 Wh:0.5 -:0.5 Wh:0.5 Wh:0.5 Wh:2') },
    ] },
    // Fecht-Turnier: drei eigene Arcade-Kampfthemen im 16-Bit-Stil (eigene Melodien und Harmonien)
    // Fliegerhorst-Fight: treibender Rock in e-Moll – Powerchords, Achtelbass, Bläser-Stöße, Gitarren-Lead
    kampf_basis: { fill: true, bpm: 150, tracks: [
      { inst: 'guitar', seq: 'E4:0.5 G4:0.5 B4:1 A4:0.5 G4:0.5 E4:1 D4:0.5 G4:0.5 B4:1 D5:1 B4:1 C#5:1 A4:0.5 B4:0.5 C#5:1 E5:1 D5:1.5 C5:0.5 B4:1 A4:1 ' +
        'G4:0.5 B4:0.5 E5:1 D5:0.5 B4:0.5 G4:1 A4:0.5 B4:0.5 D5:1 G5:1 F#5:1 E5:1 C#5:0.5 E5:0.5 A5:1 G5:0.5 E5:0.5 F#5:2 D#5:1 B4:1' },
      { inst: 'synbass', seq: [['E', 'E'], ['G', 'G'], ['A', 'A'], ['C', 'D'], ['E', 'E'], ['G', 'G'], ['A', 'A'], ['B', 'B']].map(([a, b]) => `${a}2:0.5 ${a}2:0.5 ${a}3:0.5 ${a}2:0.5 ${b}2:0.5 ${b}2:0.5 ${b}3:0.5 ${b}2:0.5`).join(' ') },
      { inst: 'chug', seq: [['E3+B3', 'E3+B3'], ['G2+D3', 'G2+D3'], ['A2+E3', 'A2+E3'], ['C3+G3', 'D3+A3'], ['E3+B3', 'E3+B3'], ['G2+D3', 'G2+D3'], ['A2+E3', 'A2+E3'], ['B2+F#3', 'B2+F#3']].map(([a, b]) => `${a}:0.5 ${a}:0.5 -:0.5 ${a}:0.5 ${b}:0.5 ${b}:0.5 -:0.5 ${b}:0.5`).join(' ') },
      { inst: 'brass', seq: ['E4+G4+B4', 'D4+G4+B4', 'C#4+E4+A4', 'C4+E4+G4', 'E4+G4+B4', 'D4+G4+B4', 'C#4+E4+A4', 'D#4+F#4+B4'].map(c => `${c}:0.5 -:1 ${c}:0.5 -:2`).join(' ') },
      { inst: 'drum', seq: Array(8).fill('K:0.5 K:0.5 S:1 K:0.5 K:0.5 S:0.5 S:0.5').join(' ') },
      { inst: 'drum', seq: Array(128).fill('H:0.25').join(' ') },
    ] },
    // Dschungel-Fight: d-dorisch, Samba-Trommeln mit Pauken-Schlägen, synkopierter Bass, Bläser und Marimba-Arpeggien
    kampf_dschungel: { fill: true, bpm: 140, tracks: [
      { inst: 'brass', seq: 'D4:0.5 F4:0.5 A4:0.5 C5:0.5 A4:1 G4:1 B4:0.5 A4:0.5 G4:0.5 F4:0.5 G4:2 A4:0.5 C5:0.5 D5:1 C5:0.5 A4:0.5 F4:1 E4:1 G4:1 C5:1.5 -:0.5 ' +
        'D5:0.5 C5:0.5 A4:0.5 C5:0.5 D5:1 F5:1 F5:0.5 E5:0.5 D5:0.5 Bb4:0.5 D5:2 E5:1 C5:0.5 G4:0.5 C5:1 E5:1 C#5:1.5 E5:0.5 A5:2' },
      { inst: 'harp', seq: ['D4 F4 A4 D5', 'G4 B4 D5 G5', 'D4 F4 A4 D5', 'C4 E4 G4 C5', 'D4 F4 A4 D5', 'Bb3 D4 F4 Bb4', 'C4 E4 G4 C5', 'A3 C#4 E4 A4'].map(c => { const n = c.split(' '); return [...n, ...n.slice().reverse()].map(x => x + ':0.5').join(' '); }).join(' ') },
      { inst: 'synbass', seq: [['D', 'A'], ['G', 'D'], ['D', 'A'], ['C', 'G'], ['D', 'A'], ['Bb', 'F'], ['C', 'G'], ['A', 'E']].map(([r, f]) => `${r}2:0.75 ${r}2:0.25 ${r}3:0.5 ${r}2:0.5 ${f}2:0.75 ${r}2:0.25 ${r}3:1`).join(' ') },
      { inst: 'drum', seq: Array(8).fill('K:1 Su:1 K:0.5 Sm:0.5 Su:1').join(' ') },
      { inst: 'drum', pan: 0.25, seq: Array(8).fill('Tb:0.5 Tb:0.25 Tb:0.5 Tb:0.5 Tb:0.25 Tb:0.5 Tb:0.25 Tb:0.5 Tb:0.5 Tb:0.25').join(' ') },
      { inst: 'drum', pan: -0.2, seq: Array(128).fill('Sh:0.25').join(' ') },
      { inst: 'drum', pan: -0.35, seq: Array(8).fill('Ah:0.5 Al:0.5 -:1 Ah:0.5 Al:0.5 U:0.5 M:0.5').join(' ') },
    ] },
    // Tempel-Fight: Pentatonik mit Koto-Zupfen, Taiko-Trommeln, Glocken und Streichern – fürs Finale im Garten
    kampf_tempel: { fill: true, bpm: 132, tracks: [
      { inst: 'fiddle', seq: 'E5:1 B4:0.5 C5:0.5 B4:1 G4:1 F#4:0.5 G4:0.5 B4:1 E4:2 C5:1 B4:0.5 G4:0.5 C5:1 E5:1 F#5:1.5 E5:0.5 B4:2 ' +
        'E5:0.5 G5:0.5 F#5:0.5 E5:0.5 B4:1 C5:1 A4:1 C5:0.5 B4:0.5 A4:1 E4:1 G4:0.5 B4:0.5 C5:1 E5:1 G5:1 F#5:1 E5:0.5 B4:0.5 E5:2' },
      { inst: 'pluck', seq: ['E4 B4 E5 B4', 'E4 G4 B4 G4', 'C4 G4 C5 G4', 'B3 F#4 B4 F#4', 'E4 B4 E5 B4', 'A3 E4 A4 E4', 'C4 G4 C5 G4', 'B3 F#4 E4 B3'].map(c => c.split(' ').map(x => x + ':0.5').join(' ') + ' ' + c.split(' ').map(x => x + ':0.5').join(' ')).join(' ') },
      { inst: 'strings', seq: 'E3+B3+E4:4 E3+G3+B3:4 C3+G3+C4:4 B2+F#3+B3:4 E3+B3+E4:4 A2+E3+A3:4 C3+G3+C4:4 B2+F#3+B3:2 E3+B3+E4:2' },
      { inst: 'bell', seq: 'B5:4 -:4 E6:4 -:4 B5:4 -:4 G5:4 E6:4' },
      { inst: 'drum', seq: Array(8).fill('U:1 -:0.5 U:0.5 M:1 U:0.5 K:0.5').join(' ') },
      { inst: 'drum', seq: Array(16).fill('-:1 R:0.5 R:0.5').join(' ') },
    ] },
    // Tentakel-Rock: Begleitung fürs Minispiel – die Lead-Gitarre spielt der Spieler selbst
    rock: { bpm: 120, tracks: [
      { inst: 'drum', seq: Array(16).fill('K:1 S:1 K:0.5 K:0.5 S:1').join(' ') },
      { inst: 'drum', seq: Array(128).fill('H:0.5').join(' ') },
      { inst: 'synbass', seq: Array(4).fill('E2:0.5 E2:0.5 E3:0.5 E2:0.5 G2:0.5 G2:0.5 A2:0.5 B2:0.5 E2:0.5 E2:0.5 E3:0.5 E2:0.5 D2:0.5 D2:0.5 B1:0.5 D2:0.5 C2:0.5 C2:0.5 C3:0.5 C2:0.5 C2:0.5 G2:0.5 C3:0.5 B2:0.5 D2:0.5 D2:0.5 D3:0.5 D2:0.5 D2:0.5 A2:0.5 D3:0.5 F#2:0.5').join(' ') },
      { inst: 'chug', seq: Array(4).fill('E3+B3:0.5 E3+B3:0.5 -:0.5 E3+B3:0.5 E3+B3:0.5 -:0.5 E3+B3:1 E3+B3:0.5 E3+B3:0.5 -:0.5 E3+B3:0.5 E3+B3:0.5 -:0.5 E3+B3:1 C3+G3:0.5 C3+G3:0.5 -:0.5 C3+G3:0.5 C3+G3:0.5 -:0.5 C3+G3:1 D3+A3:0.5 D3+A3:0.5 -:0.5 D3+A3:0.5 D3+A3:0.5 -:0.5 D3+A3:1').join(' ') },
    ] },
  };
  const RIFFS = {
    A: [[0, 'E4'], [0.5, 'G4'], [1, 'A4'], [1.5, 'B4'], [2.5, 'A4'], [3, 'G4']],
    B: [[0, 'B4'], [1, 'D5'], [1.5, 'B4'], [2, 'A4'], [3, 'G4']],
    C: [[0, 'E5'], [1, 'D5'], [1.5, 'B4'], [2, 'G4'], [3, 'A4']],
    D: [[0, 'D5'], [0.5, 'E5'], [1, 'D5'], [2, 'B4'], [2.5, 'A4'], [3, 'B4']],
  };
  const ROCK_CHART = (() => {
    const out = [];
    'ABCD ABCD BACD ABC'.replace(/ /g, '').split('').forEach((r, bar) => RIFFS[r].forEach(([b, n]) => out.push({ beat: bar * 4 + b, note: n })));
    out.push({ beat: 60, note: 'E5', len: 3 });
    return out;
  })();
  function parse(seq) {
    const ev = []; let b = 0;
    for (const tok of seq.trim().split(/\s+/)) {
      const [n, d] = tok.split(':'); const len = parseFloat(d || '1');
      if (n !== '-') ev.push({ b, n, len });
      b += len;
    }
    return { ev, len: b };
  }
  const PAN = { harp: -0.35, organ: 0.3, clar: 0.22, bell: -0.25, arp: 0.32, pizz: -0.18, bassoon: 0.15, strings: -0.12, brass: 0.2, epiano: -0.22, pluck: -0.32, fiddle: 0.26 };
  let partyOn = false;
  // Jede Spielfigur färbt die Leitmelodie: Bernard spielt sie auf dem E-Piano mit, Hoagie eine Oktave tiefer
  // auf der E-Gitarre, Laverne eine Oktave höher auf Glocken – beim Figurenwechsel wechselt die Klangfarbe sofort
  const LEAD = { title: 1, past: 0, present: 1, future: 2, palace: 1, tavern: 0, lounge: 2, ending: 0, march: 1, lab: 0, samba: 0, keller: 0, messe: 0, raumhafen: 0, mars: 0, ankunft: 2, uhrwerk: 0, kammer: 1 };
  const HERO_INST = { bernard: ['epiano', 0, 0.85], hoagie: ['guitar', -12, 0.55], laverne: ['bell', 12, 0.65] };
  let hero = null, heroLayers = [], loopT0 = 0, loopN = 0;
  function scheduleHero(t0, from) {
    const th = THEMES[cur], hi = HERO_INST[hero], tr = th && LEAD[cur] != null ? th.tracks[LEAD[cur]] : null;
    if (!hi || !tr || retro) return;
    const spb = 60 / th.bpm, p = tr._p || (tr._p = parse(tr.seq)), g = ac.createGain();
    if (from) { g.gain.setValueAtTime(0.0001, from); g.gain.exponentialRampToValueAtTime(hi[2], from + 0.5); } else g.gain.value = hi[2];
    let out = g;
    if (ac.createStereoPanner) { out = ac.createStereoPanner(); out.pan.value = -(PAN[tr.inst] || 0) || 0.18; out.connect(g); }
    g.connect(musicBus);
    for (const e of p.ev) { const t = t0 + (e.b + schwung(th, e.b)) * spb; if (!from || t >= from) queueNote(t, hi[0], e.n, e.len * spb, out, hi[1], true, anschlag(e.b)); }
    noteQ.sort((a, b) => a.t - b.t); flushNotes();
    heroLayers.push({ g, end: t0 + p.len * spb + 2 });
    heroLayers = heroLayers.filter(h => { if (h.end < ac.currentTime) { try { h.g.disconnect(); } catch (e) { /* ok */ } return false; } return true; });
  }
  function dropHero() {
    for (const h of heroLayers) { h.g.gain.setTargetAtTime(0.0001, ac.currentTime, 0.12); const g = h.g; later(() => { try { g.disconnect(); } catch (e) { /* ok */ } }, 1.2); }
    heroLayers = []; noteQ = noteQ.filter(e => e.layer !== true);
  }
  function setHero(id) {
    id = id || null; if (hero === id) return; hero = id;
    if (!ac) return;
    dropHero();
    if (cur && hero) scheduleHero(loopT0, ac.currentTime + 0.05);
  }
  const TAUSCH = { clar: 'epiano', bassoon: 'clar', bell: 'harp', fiddle: 'clar', epiano: 'clar', brass: 'strings', harp: 'pluck', theremin: 'bell', strings: 'bell', guitar: 'epiano', pluck: 'clar' };
  const schwung = (th, b) => th.swing && Math.abs(b % 1 - 0.5) < 0.01 ? th.swing : 0;
  const anschlag = (b, trommel, n) => retro ? 1 : (b % 4 === 0 ? 1.08 : b % 1 === 0 ? 0.98 : 0.86) * (trommel && n === 'H' ? 0.8 + Math.random() * 0.3 : 0.94 + Math.random() * 0.12);
  function spielRaum(name, out) {   // Flächen in den Chorus, Melodien ins Echo
    if (retro) return;
    if (chorIn && /^(pad|strings|organ|epiano)$/.test(name)) out.connect(chorIn);
    if (echoIn && /^(bell|clar|theremin|harp|arp|fiddle|epiano|pluck)$/.test(name)) out.connect(echoIn);
  }
  // Akkord des Stücks zu jeder Viertel (aus der Flächen- oder Begleitstimme) und Grundton aus der Bassstimme
  const NOTEN = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'], alsNote = m => NOTEN[m % 12] + (Math.floor(m / 12) - 1);
  function harmonie(th) {
    if (th._h) return th._h;
    let len = 0; const ps = th.tracks.map(tr => { const p = tr._p || (tr._p = parse(tr.seq)); len = Math.max(len, p.len); return [tr.inst, p]; });
    const akk = ps.filter(([, p]) => p.ev.some(e => e.n.includes('+'))), bass = ps.find(([i, p]) => /tuba|pizz|synbass|slap|nesbass/.test(i) && !p.ev[0].n.includes('+')), out = [];
    let a = null, g = null;
    for (let b = 0; b < len; b++) {
      for (const [, p] of akk) { const e = p.ev.find(e => e.n.includes('+') && e.b < b + 1 && e.b + e.len > b); if (e) { a = e.n.split('+').map(midi); break; } }
      if (bass) { const e = bass[1].ev.find(e => e.b >= b && e.b < b + 1); if (e) g = midi(e.n); }
      out.push({ a, g: g != null ? g : a && a[0] });
    }
    return (th._h = { len, out });
  }
  function zweiteStimme(th, p, t0, spb, ziel) {   // begleitet die Melodie mit dem nächsten Akkordton darunter
    const h = harmonie(th), g = ac.createGain(), pn = ac.createStereoPanner ? ac.createStereoPanner() : null; g.gain.value = 0.55; if (pn) { pn.pan.value = 0.4; g.connect(pn); pn.connect(ziel); } else g.connect(ziel);
    for (const e of p.ev) {
      if (e.len < 0.5 || e.n.includes('+')) continue; const c = h.out[Math.floor(e.b) % h.len]; if (!c || !c.a) continue;
      const m = midi(e.n); let best = null; for (const x of c.a) for (let y = x % 12; y < 100; y += 12) if (m - y >= 3 && m - y <= 9 && (best == null || y > best)) best = y;
      if (best != null) queueNote(t0 + (e.b + schwung(th, e.b)) * spb + 0.01, 'strings', alsNote(best), e.len * spb, g, 0, false, 0.9);
    }
  }
  // Cartoon-Ebene für jedes Stück: die Uhr tickt (es geht ja um Zeitreisen), das Fagott schleicht Grundton und Quinte,
  // Pizzicato antwortet in den Pausen der Melodie, und alle vier Takte kommt ein Gag: Xylofonlauf, Wah-Trompete,
  // Lotusflöte oder Theremin-Schlenker. Alles aus Akkord, Tonart und Takt des laufenden Stücks abgeleitet
  const OHNE_CARTOON = /^(vania|kampf_|rock|ending)/, LEISER = { spuk: 0.75, kammer: 0.7, future: 0.8, palace: 0.8, samba: 0.6, lilaBoss: 0.7 };
  function cartoonLage(th, name, t0, spb, len, ziel, runde) {
    if (retro || lite || OHNE_CARTOON.test(name) || len < 8) return;
    const h = harmonie(th), takt = TAKT[name] || 4, g = ac.createGain(); g.gain.value = 1.3 * (LEISER[name] || 1); g.connect(ziel);
    const seite = (v, w) => { if (!ac.createStereoPanner) return g; const n = ac.createStereoPanner(), a = ac.createGain(); n.pan.value = v; a.gain.value = w; n.connect(a); a.connect(g); return n; };
    const uhrL = seite(-0.5, 0.42), uhrR = seite(0.5, 0.42), tief = seite(0.12, 1), xyl = seite(-0.4, 0.8), blech = seite(0.45, 0.9); if (echoIn) xyl.connect(echoIn);
    const q = (b, i, n, d, out, v = 1) => queueNote(t0 + (b + schwung(th, b)) * spb, i, n, d * spb, out, 0, false, v), lead = LEAD[name] != null && th.tracks[LEAD[name]], mel = lead ? (lead._p || (lead._p = parse(lead.seq))) : null, gross = takt * 4;
    for (let b = 0; b < len; b++) {
      const c = h.out[b % h.len], z = b % takt; if (!c) continue;
      if (runde % 4 !== 2 || b < len / 2) q(b, 'drum', b % 2 ? 'Wb' : 'Wt', 0.1, b % 2 ? uhrR : uhrL, z === 0 ? 1.1 : 0.8);
      const gag = b >= Math.floor(b / gross) * gross + gross - takt && b % gross >= gross - takt;   // letzter Takt jeder Viergruppe
      if (c.g != null && !gag && (takt === 3 ? z === 0 : z % 2 === 0)) { let m = c.g; while (m > 50) m -= 12; while (m < 38) m += 12; q(b, 'fagott', alsNote(z && takt === 4 ? (m + 7 > 50 ? m - 5 : m + 7) : m), 0.6, tief, 0.95); if (runde % 2 && z === 2) q(b + 0.5, 'fagott', alsNote(m - 1), 0.4, tief, 0.7); }
      if (c.a && !gag && (takt === 3 ? z > 0 : z % 2 === 1)) q(b, 'pizz', c.a.map(m => { while (m < 60) m += 12; return alsNote(m); }).slice(0, 3).join('+'), 0.3, xyl, 0.4);
      if (mel && c.a && !gag && z !== 0 && !mel.ev.some(e => e.b < b + 0.95 && e.b + e.len > b + 0.05)) {   // Pause in der Melodie: freche Antwort
        const a = c.a.map(m => { while (m < 72) m += 12; while (m > 83) m -= 12; return m; }).sort((x, y) => x - y); q(b, 'xylo', alsNote(a[a.length - 1] - 1), 0.12, xyl, 0.55); q(b + 0.14, 'xylo', alsNote(a[a.length - 1]), 0.3, xyl, 0.8); q(b + 0.5, 'xylo', alsNote(a[0]), 0.3, xyl, 0.7);
      }
      if (gag && b % gross === gross - takt) {
        const art = (Math.floor(b / gross) + runde) % 4, nx = h.out[(b + takt) % h.len] || c; let zi = nx.g != null ? nx.g : c.g != null ? c.g : 60; while (zi < 72) zi += 12; while (zi > 83) zi -= 12;
        if (art === 0) for (let i = 0; i < takt * 4 - 2; i++) { const m = zi - (takt * 4 - 2) + i; q(b + i * 0.25, 'xylo', alsNote(m), 0.2, xyl, 0.5 + i * 0.035); }   // chromatisch hinauf zum nächsten Akkord
        else if (art === 1) [[0, 3], [1, 2], [2, 1]].slice(0, takt).forEach(([o, d]) => q(b + o, 'wah', alsNote(zi - 12 + d), o === 2 ? 1.1 : 0.8, blech, 0.9));   // Wah – wah – waaah
        else if (art === 2) { q(b, 'floete', alsNote(zi - 12), 1.1, blech, 0.8); q(b + 1.5, 'drum', 'Wt', 0.1, uhrL, 1.6); q(b + 1.75, 'drum', 'Wb', 0.1, uhrR, 1.6); q(b + 2, 'xylo', alsNote(zi), 0.4, xyl, 1); }
        else { q(b, 'theremin', alsNote(zi - 5), 1, blech, 0.7); q(b + 1, 'theremin', alsNote(zi - 1), 0.9, blech, 0.7); q(b + 2, 'theremin', alsNote(zi), 1, blech, 0.8); }
      }
    }
  }
  // Kampf-Ebene: treibendes Schlagzeug, Achtelbass und Bläserstöße in Tonart und Takt des laufenden Stücks –
  // so kippt jede Raummusik nahtlos ins Gefecht und wieder zurück
  const TAKT = { past: 3, lab: 3, spuk: 3, tavern: 3 }, OHNE_KAMPF = /^(vania|kampf_|rock|lilaBoss|title|ending|ankunft)/;
  let kampf = false, kampfLagen = [];
  function kampfLage(t0, from) {
    const th = THEMES[cur]; if (!th || OHNE_KAMPF.test(cur) || !ac) return;
    const h = harmonie(th), spb = 60 / th.bpm, takt = TAKT[cur] || 4, g = ac.createGain(), schnell = th.bpm >= 125 ? 1 : 0.5;
    if (from) { g.gain.setValueAtTime(0.0001, from); g.gain.exponentialRampToValueAtTime(1, from + 0.35); } else g.gain.value = 1;
    g.connect(musicBus);
    const q = (b, i, n, d, v) => { const t = t0 + (b + schwung(th, b)) * spb; if (!from || t >= from) queueNote(t, i, n, d * spb, g, 0, 'k', v); };
    for (let b = 0; b < h.len; b++) {
      const c = h.out[b], z = b % takt; if (!c) continue;
      q(b, 'drum', takt === 3 ? (z === 0 ? 'K' : 'S') : z % 2 ? 'S' : 'K', 0.2, takt === 3 && z === 1 ? 0.55 : 1); if (z === takt - 1) { q(b + 0.5, 'drum', 'U', 0.2, 0.9); q(b + 0.75, 'drum', 'M', 0.2, 0.9); } else if (z === 0) q(b + 0.5, 'drum', 'K', 0.2, 0.7);
      for (let k = 0; k < 1; k += schnell * 0.5) q(b + k, 'drum', 'H', 0.1, k ? 0.8 : 1.1);
      if (c.g != null) { let m = c.g; while (m > 43) m -= 12; while (m < 31) m += 12; for (let k = 0; k < 1; k += 0.5) q(b + k, 'synbass', alsNote(k && z % 2 ? m + 12 : m), 0.45, 0.9); }
      if (c.a && z === 0) { const st = c.a.map(m => alsNote(m < 55 ? m + 12 : m)).join('+'); q(b, 'brass', st, 0.4, 0.9); q(b + 1.5, 'brass', st, 0.3, 0.75); }
    }
    noteQ.sort((a, b) => a.t - b.t); flushNotes();
    kampfLagen.push(g);
  }
  function setKampf(on) {
    on = !!on; if (kampf === on) return; kampf = on; if (!ac) return;
    if (on) { if (cur) kampfLage(loopT0, ac.currentTime + 0.03); return; }
    noteQ = noteQ.filter(e => e.layer !== 'k');
    for (const g of kampfLagen) { g.gain.cancelScheduledValues(ac.currentTime); g.gain.setTargetAtTime(0.0001, ac.currentTime, 0.35); later(() => { try { g.disconnect(); } catch (e) { /* ok */ } }, 2.5); }
    kampfLagen = [];
  }
  // gemessene Lautheit ausgeglichen: kein Raum brüllt, keiner flüstert
  const PEGEL = {title: 0.95, lounge: 1.17, lab: 1.27, keller: 1.61, messe: 1.27, raumhafen: 1.19, mars: 0.58, lilaBoss: 0.99, past: 1.45, tavern: 1.13, future: 0.72, palace: 0.59, march: 1.05, uhrwerk: 1.08, spuk: 1.17, kammer: 0.8, samba: 1.08, present: 1.0, ending: 1.17, ankunft: 1.11};
  function scheduleLoop(t0) {
    const th = THEMES[cur]; if (!th) return;
    const spb = 60 / th.bpm;
    const lg = ac.createGain(); lg.connect(musicBus);
    if (fadeNext) { lg.gain.setValueAtTime(0.06, t0); lg.gain.exponentialRampToValueAtTime(1, t0 + 0.3); fadeNext = false; } else lg.gain.value = 1;
    const pegel = ac.createGain(); pegel.gain.value = retro ? 1 : PEGEL[cur] || 1; lg.disconnect(); lg.connect(pegel); pegel.connect(musicBus);
    let maxLen = 0; const teil = LEAD[cur] == null || retro ? 0 : loopN % 4;   // Arrangement: Thema – mit zweiter Stimme – ruhig, ohne Schlagzeug – volle Besetzung
    for (const tr of th.tracks) {
      const p = tr._p || (tr._p = parse(tr.seq));
      maxLen = Math.max(maxLen, p.len);
      if (tr.lvl && (intensity < (tr.lvl === 1 ? 0.25 : 0.6) || (lite && tr.lvl === 2))) continue;
      let out = lg; const pv = tr.pan != null ? tr.pan : PAN[tr.inst];
      if (pv && ac.createStereoPanner) { out = ac.createStereoPanner(); out.pan.value = pv; out.connect(lg); }
      spielRaum(tr.inst, out);
      const lead = LEAD[cur] != null && th.tracks[LEAD[cur]] === tr, trommel = tr.inst === 'drum', pause = teil === 2 && trommel && !th.dauer;
      const klang = teil === 2 && lead && TAUSCH[tr.inst] ? TAUSCH[tr.inst] : tr.inst;   // im ruhigen Teil übernimmt ein anderes Instrument die Melodie
      for (const e of p.ev) {
        if (pause && e.b < p.len / 2) continue;
        queueNote(t0 + (e.b + schwung(th, e.b)) * spb + (retro ? 0 : (Math.random() - 0.5) * (trommel ? 0.004 : 0.012)), klang, e.n, e.len * spb, out, 0, false, anschlag(e.b, trommel, e.n));
      }
      if (lead && (teil === 1 || teil === 3) && !lite) zweiteStimme(th, p, t0, spb, lg);
    }
    if (echoL && !retro) { const d = Math.min(1.4, spb * 0.75); echoL.delayTime.setTargetAtTime(d, ac.currentTime, 0.05); echoR.delayTime.setTargetAtTime(d, ac.currentTime, 0.05); }
    if (teil === 3 && !lite && !th.dauer && !th.tracks.some(x => x.inst === 'drum' && /Sh/.test(x.seq))) for (let b = 0; b < maxLen; b += 0.5) queueNote(t0 + (b + schwung(th, b)) * spb, 'drum', 'Sh', 0.1, lg, 0, false, b % 1 ? 0.9 : 0.5);
    // Schlagzeug-Fill im letzten Schlag und ein Becken, wenn der Loop von vorn beginnt – die Stücke wirken weniger wie eine Schleife
    if (th.fill && maxLen >= 8) {
      const fg = ac.createGain(); fg.gain.value = 0.7; fg.connect(lg);
      if (loopN > 0) queueNote(t0, 'drum', 'X', 1, fg);
      const e = t0 + (maxLen - 1) * spb;
      [['S', 0], ['S', 0.25], ['U', 0.5], ['M', 0.75]].forEach(([n, b]) => queueNote(e + b * spb, 'drum', n, 0.2, fg));
    }
    if (!th.dauer) cartoonLage(th, cur, t0, spb, maxLen, lg, loopN);
    loopN++;
    if (partyOn && cur !== 'rock' && maxLen > 0) {   // Party-Modus: Disco-Beat über dem laufenden Stück
      const pg = ac.createGain(); pg.gain.value = 0.55; pg.connect(lg);
      for (let b = 0; b < maxLen; b += 1) {
        queueNote(t0 + b * spb, 'drum', 'K', 0.2, pg);
        queueNote(t0 + (b + 0.5) * spb, 'drum', 'O', 0.2, pg);
        if (b % 2 === 1) queueNote(t0 + b * spb, 'drum', 'C', 0.2, pg);
      }
    }
    loopEnd = t0 + maxLen * spb; loopT0 = t0;
    noteQ.sort((a, b) => a.t - b.t);
    if (hero) scheduleHero(t0, 0);
    if (kampf) { kampfLagen = kampfLagen.slice(-1); kampfLage(t0, 0); }
    flushNotes(2.5);   // beim Start gleich etwas mehr vorbereiten, falls der neue Raum kurz den Hauptthread belegt
    loops.push({ g: lg, end: loopEnd + 1.5 });
    loops = loops.filter(l => { if (l.end < ac.currentTime) { try { l.g.disconnect(); } catch (e) { /* schon getrennt */ } return false; } return true; });
  }

  // ---------- Umgebungsgeräusche ----------
  const AMB = {
    clock: t => { const hi = (ambCount++ % 2) === 0; osc('triangle', hi ? 2000 : 1550, t, 0.035, 0.03, ambBus, { decay: true }); nz(t, 0.02, 0.035, ambBus, { type: 'highpass', f: 4500 }); return 1.0; },
    fire: t => { for (let i = 0; i < 3; i++) if (Math.random() < 0.6) nz(t + Math.random() * 0.2, 0.02 + Math.random() * 0.03, 0.05 + Math.random() * 0.06, ambBus, { type: 'highpass', f: 1500 + Math.random() * 2500 }); if (Math.random() < 0.15) nz(t, 0.6, 0.03, ambBus, { type: 'lowpass', f: 200 }); return 0.25; },
    lab: t => { if (Math.random() < 0.7) osc('sine', 260 + Math.random() * 400, t, 0.07, 0.035, ambBus, { f2: 800 + Math.random() * 700, decay: true }); if (Math.random() < 0.1) osc('sawtooth', 60, t, 1.2, 0.012, ambBus, { lp: 200, attack: 0.3 }); return 0.25 + Math.random() * 0.7; },
    birds: t => { if (Math.random() < 0.55) { const f = 2300 + Math.random() * 1700, n = 2 + Math.floor(Math.random() * 4); for (let i = 0; i < n; i++) osc('sine', f, t + i * 0.1, 0.07, 0.025, ambBus, { f2: f * (1.15 + Math.random() * 0.3), decay: true }); } return 0.7 + Math.random() * 1.8; },
    future: t => { osc('sine', 98 + Math.random() * 30, t, 3, 0.02, ambBus, { attack: 1, release: 1 }); if (Math.random() < 0.35) nz(t + Math.random(), 1.4, 0.025, ambBus, { type: 'bandpass', f: 300, f2: 1800, q: 5 }); return 2.2; },
    palace: t => { osc('sine', 65.4, t, 3.2, 0.028, ambBus, { attack: 1.2, release: 1.2 }); osc('sine', 98, t + 0.5, 2.8, 0.012, ambBus, { attack: 1, release: 1 }); return 2.8; },
    rain: t => { nz(t, 0.5, 0.035, ambBus, { type: 'bandpass', f: 2200 + Math.random() * 2400, q: 0.5, attack: 0.15 }); if (Math.random() < 0.3) osc('sine', 1800 + Math.random() * 900, t + Math.random() * 0.3, 0.04, 0.012, ambBus, { f2: 900, decay: true }); return 0.32; },
    beeps: t => { if (Math.random() < 0.6) { const n = 2 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) osc('square', [880, 1320, 1760, 2093][Math.floor(Math.random() * 4)], t + i * 0.09, 0.06, 0.01, ambBus, { decay: true }); } return 2.5 + Math.random() * 4; },
    traffic: t => { nz(t, 3.8, 0.045, ambBus, { type: 'lowpass', f: 260, f2: 700, q: 0.7, attack: 1.8 }); return 14 + Math.random() * 16; },
    moo: t => { if (Math.random() < 0.5) { osc('sawtooth', 128, t, 1.4, 0.035, ambBus, { f2: 96, lp: 650, q: 5, attack: 0.2 }); osc('sawtooth', 129.5, t, 1.4, 0.02, ambBus, { f2: 97, lp: 900, q: 3, attack: 0.25 }); } return 22 + Math.random() * 25; },
    crickets: t => { if (Math.random() < 0.7) { const f = 4200 + Math.random() * 600; for (let i = 0; i < 3; i++) osc('sine', f, t + i * 0.045, 0.03, 0.012, ambBus, { decay: true }); } return 0.5 + Math.random() * 0.9; },
    creak: t => { osc('sawtooth', 140 + Math.random() * 80, t, 0.5, 0.012, ambBus, { f2: 90 + Math.random() * 60, lp: 700, q: 6, attack: 0.08 }); return 5 + Math.random() * 8; },
    drip: t => { osc('sine', 1400 + Math.random() * 700, t, 0.09, 0.03, ambBus, { f2: 500, decay: true }); return 1.5 + Math.random() * 3.5; },
    owl: t => { if (Math.random() < 0.65) { osc('sine', 392, t, 0.42, 0.026, ambBus, { f2: 345, attack: 0.06 }); osc('sine', 370, t + 0.62, 0.2, 0.018, ambBus, { f2: 335, attack: 0.04 }); osc('sine', 380, t + 0.9, 0.55, 0.022, ambBus, { f2: 322, attack: 0.07 }); } return 9 + Math.random() * 13; },
    snore: t => { nz(t, 1.3, 0.045, ambBus, { type: 'bandpass', f: 300, f2: 520, q: 2, attack: 0.6 }); osc('sawtooth', 62, t + 1.45, 1.1, 0.028, ambBus, { f2: 48, lp: 380, q: 4, vib: 9, attack: 0.15 }); return 4.2 + Math.random() * 1.2; },
    hum: t => { osc('sine', 60, t, 4.2, 0.016, ambBus, { attack: 0.8, release: 0.8 }); osc('sine', 120, t, 4.2, 0.008, ambBus, { attack: 0.8, release: 0.8 }); if (Math.random() < 0.25) nz(t + Math.random() * 2, 0.6, 0.01, ambBus, { type: 'highpass', f: 6000 }); return 3.4; },   // Laborbrummen
    air: t => { nz(t, 4.4, 0.018, ambBus, { type: 'lowpass', f: 380, attack: 1.4, release: 1.4 }); return 3.6; },   // leise Lüftung / Raumton
    // Standuhr: ab und zu drei tiefe Schläge (Glocke mit unharmonischen Obertönen)
    chime: t => {
      if (Math.random() < 0.4) for (let i = 0; i < 3; i++) { const s = t + i * 1.3; osc('sine', 196, s, 2.6, 0.035, ambBus, { decay: true }); osc('sine', 196 * 2.76, s, 1.4, 0.012, ambBus, { decay: true }); osc('sine', 196 * 5.4, s, 0.7, 0.006, ambBus, { decay: true }); nz(s, 0.03, 0.02, ambBus, { type: 'bandpass', f: 1800, q: 2 }); }
      return 45 + Math.random() * 45;
    },
    // Gertrudes Kessel: ab und zu ein paar Blasen
    blub: t => { const n = 1 + (Math.random() * 3 | 0); for (let i = 0; i < n; i++) { const s = t + i * (0.12 + Math.random() * 0.15); osc('sine', 150 + Math.random() * 80, s, 0.09, 0.028, ambBus, { f2: 420 + Math.random() * 220, decay: true }); } return 1.8 + Math.random() * 3.5; },
    rainin: t => { nz(t, 0.6, 0.02, ambBus, { type: 'lowpass', f: 900 + Math.random() * 300, q: 0.4, attack: 0.2 }); if (Math.random() < 0.2) osc('sine', 900 + Math.random() * 500, t + Math.random() * 0.3, 0.03, 0.005, ambBus, { decay: true }); return 0.45; },
    wind: t => { nz(t, 2.6, 0.03, ambBus, { type: 'bandpass', f: 380 + Math.random() * 300, f2: 700 + Math.random() * 500, q: 1.4, attack: 1.1 }); return 2.1 + Math.random() * 1.2; },
  };
  // Hall-Impulsantwort: abklingendes Stereo-Rauschen, je Raumgröße einmal erzeugt
  // Je Raumgröße ein fertig vorbereiteter Faltungshall: beim Raumwechsel wird nur übergeblendet statt die
  // Impulsantwort neu zu laden (das kostete auf Handys spürbar Zeit und knackte); unbenutzte Knoten werden abgekoppelt
  let verbCur = null;
  function setReverb(sec, wet) {
    verbWanted = [sec, wet];
    if (lite) sec = Math.min(sec, 1.1);
    if (!ac) return;
    const key = sec.toFixed(2);
    let vn = verbCache[key];
    if (!vn) {
      const len = Math.max(1, Math.floor(ac.sampleRate * sec)), buf = ac.createBuffer(2, len, ac.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = buf.getChannelData(ch);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6) * (i < 60 ? i / 60 : 1);
      }
      const conv = ac.createConvolver(), g = ac.createGain(); conv.buffer = buf; g.gain.value = 0.0001; conv.connect(g); g.connect(master);
      vn = verbCache[key] = { conv, g, on: false };
    }
    if (verbCur !== vn) {
      const t = ac.currentTime, old = verbCur;
      if (old) { old.g.gain.setTargetAtTime(0.0001, t, 0.12); later(() => { if (verbCur !== old && old.on) { try { verbIn.disconnect(old.conv); } catch (e) { /* ok */ } old.on = false; } }, 1.0); }
      if (!vn.on) { verbIn.connect(vn.conv); vn.on = true; }
      vn.g.gain.setTargetAtTime(1, t, 0.12); verbCur = vn;
    }
    verbSend.gain.setTargetAtTime(wet, ac.currentTime, 0.2);
  }
  function ambience(list) {
    ambWanted = list || [];
    if (!ac) return;
    const key = ambWanted.join(',');
    if (ambList.key === key) return;
    ambList = ambWanted.map(n => ({ n, next: ac.currentTime + 0.1 + Math.random() * 0.4 })); ambList.key = key;
  }

  function tick() {
    if (!ac) return;
    const now = ac.currentTime;
    for (let i = pending.length - 1; i >= 0; i--) if (pending[i].at <= now) { const f = pending[i].fn; pending.splice(i, 1); f(); }
    if (cur && now > loopEnd - 4) scheduleLoop(Math.max(loopEnd, now + 0.05));   // 4 s Vorlauf: auch gedrosselte Hintergrund-Tabs bekommen rechtzeitig Nachschub
    flushNotes();
    for (const a of ambList) {
      if (a.next < now) a.next = now + 0.05;
      let guard = 0;
      while (a.next < now + 0.35 && guard++ < 10) a.next += (AMB[a.n] ? AMB[a.n](a.next) : 1);
    }
  }
  function stopMusic() {
    // alter Loop blendet kurz aus; der neue startet fast sofort darüber
    if (ac) for (const l of loops) { l.g.gain.setTargetAtTime(0, ac.currentTime, 0.22); const g = l.g; later(() => { try { g.disconnect(); } catch (e) { /* ok */ } }, 1.0); }
    loops = []; cur = null; noteQ = [];
    if (ac) for (const g of kampfLagen) { g.gain.setTargetAtTime(0.0001, ac.currentTime, 0.1); later(() => { try { g.disconnect(); } catch (e) { /* ok */ } }, 1); }
    kampfLagen = [];
    if (ac) dropHero();
  }
  function play(name) {
    if (!ac) { wanted = name; return; }
    if (cur === name) return;
    const had = !!cur;
    stopMusic(); cur = name; fadeNext = had; loopN = 0;
    if (name) { songT0 = ac.currentTime + (had ? 0.12 : 0.05); scheduleLoop(songT0); }
  }
  // Musikbox: Spektrum des Musik-Busses und Besetzung eines Stücks
  let an = null, anData = null;
  function spectrum() {
    if (!ac || !musicBus || !ac.createAnalyser) return null;
    if (!an) { an = ac.createAnalyser(); an.fftSize = 1024; an.smoothingTimeConstant = 0.75; an.minDecibels = -96; an.maxDecibels = -36; musicBus.connect(an); anData = new Uint8Array(an.frequencyBinCount); }
    an.getByteFrequencyData(anData); return anData;
  }
  function info(id) { const th = THEMES[id]; return th ? { bpm: th.bpm, inst: [...new Set(th.tracks.map(t => t.inst))], lead: LEAD[id] != null } : null; }
  // einzelner Ton auf dem Musik-Bus (z. B. die selbst gespielte Lead-Gitarre)
  function note(instName, n, sec) { if (ac) inst(instName, n, ac.currentTime + 0.005, sec || 0.3, musicBus); }
  function musicLevel() { return musicOn ? (ducked ? 0.1 : 0.2) : 0; }
  function setMusic(on) { musicOn = on; if (musicBus) musicBus.gain.setTargetAtTime(musicLevel(), ac.currentTime, 0.1); }
  function duck(on) { if (ducked === on) return; ducked = on; if (musicBus) musicBus.gain.setTargetAtTime(musicLevel(), ac.currentTime, 0.15); }

  // ---------- Effekte ----------
  const SFX = {
    // Action (js/kampf3d.js): jeder Schlag aus Anriss, Körper und Ausklang geschichtet
    toastwurf: t => { nz(t, 0.16, 0.13, sfxBus, { type: 'bandpass', f: 700, f2: 2600, q: 1.6, attack: 0.02 }); osc('triangle', 420, t, 0.12, 0.05, sfxBus, { f2: 780, decay: true }); nz(t + 0.09, 0.12, 0.04, sfxBus, { type: 'bandpass', f: 1500, f2: 800, q: 3 }); },
    knusper: t => { nz(t, 0.02, 0.3, sfxBus, { type: 'highpass', f: 2600, attack: 0.001 }); osc('sine', 190, t, 0.13, 0.2, sfxBus, { f2: 70, decay: true, attack: 0.002 }); for (let i = 0; i < 7; i++) nz(t + 0.015 + Math.random() * 0.11, 0.016, 0.12, sfxBus, { type: 'bandpass', f: 2200 + Math.random() * 3200, q: 2.5, attack: 0.001 }); },
    rempel: t => { osc('sine', 130, t, 0.22, 0.28, sfxBus, { f2: 42, decay: true, attack: 0.002 }); nz(t, 0.07, 0.22, sfxBus, { type: 'lowpass', f: 1100 }); osc('square', 260, t + 0.02, 0.16, 0.03, sfxBus, { f2: 520, lp: 1500 }); },
    boing: t => { osc('sine', 210, t, 0.42, 0.14, sfxBus, { f2: 620, decay: true, vib: 42, attack: 0.004 }); osc('triangle', 420, t, 0.3, 0.05, sfxBus, { f2: 1180, decay: true }); nz(t, 0.03, 0.12, sfxBus, { type: 'lowpass', f: 800 }); },
    flitz: t => { nz(t, 0.26, 0.17, sfxBus, { type: 'bandpass', f: 500, f2: 3400, q: 1.2, attack: 0.03 }); nz(t + 0.12, 0.2, 0.08, sfxBus, { type: 'bandpass', f: 2800, f2: 700, q: 1.4 }); osc('sawtooth', 110, t, 0.22, 0.03, sfxBus, { f2: 300, lp: 900 }); },
    schirm: t => { nz(t, 0.09, 0.18, sfxBus, { type: 'lowpass', f: 900, attack: 0.01 }); nz(t + 0.05, 0.4, 0.06, sfxBus, { type: 'bandpass', f: 500, f2: 900, q: 0.8, attack: 0.08 }); osc('sine', 330, t + 0.02, 0.22, 0.05, sfxBus, { f2: 495, decay: true }); },
    fiesHuh: t => { vowel(t, 0.16, 420, 700, [[420, 1100], [700, 1500]], 0.16); osc('square', 1180, t + 0.13, 0.12, 0.03, sfxBus, { f2: 1560, lp: 3000, decay: true }); },
    fiesAus: t => { vowel(t, 0.4, 260, 560, [[360, 900], [780, 1500]], 0.15); nz(t, 0.4, 0.03, sfxBus, { type: 'bandpass', f: 600, f2: 2400, q: 3, attack: 0.3 }); },
    fiesBiss: t => { nz(t, 0.035, 0.26, sfxBus, { type: 'bandpass', f: 1700, q: 1.5, attack: 0.001 }); osc('sine', 240, t, 0.1, 0.14, sfxBus, { f2: 90, decay: true }); vowel(t + 0.02, 0.14, 330, 210, [[700, 1300], [400, 900]], 0.12); },
    fiesNett: t => { osc('sine', 300, t, 0.2, 0.1, sfxBus, { f2: 900, decay: true }); ['G5', 'C6', 'E6', 'G6'].forEach((n, i) => { osc('triangle', freq(n), t + 0.12 + i * 0.07, 0.35, 0.07, sfxBus, { decay: true }); osc('sine', freq(n) * 2, t + 0.12 + i * 0.07, 0.25, 0.02, sfxBus, { decay: true }); }); for (let i = 0; i < 4; i++) vowel(t + 0.45 + i * 0.1, 0.08, 620 + (i % 2) * 60, 560, [[340, 2300], [320, 2200]], 0.07); },
    spuck: t => { nz(t, 0.09, 0.2, sfxBus, { type: 'bandpass', f: 900, f2: 2200, q: 2, attack: 0.006 }); osc('sine', 520, t, 0.16, 0.1, sfxBus, { f2: 190, decay: true }); },
    platsch: t => { nz(t, 0.18, 0.2, sfxBus, { type: 'lowpass', f: 1500, f2: 300 }); for (let i = 0; i < 4; i++) osc('sine', 300 + Math.random() * 300, t + 0.03 + i * 0.045, 0.06, 0.06, sfxBus, { f2: 700 + Math.random() * 400, decay: true }); },
    retour: t => { osc('triangle', 660, t, 0.2, 0.12, sfxBus, { f2: 1320, decay: true, attack: 0.002 }); osc('sine', 1980, t, 0.3, 0.06, sfxBus, { decay: true }); nz(t, 0.05, 0.2, sfxBus, { type: 'highpass', f: 2200 }); },
    stampf: t => { osc('sine', 95, t, 0.6, 0.42, sfxBus, { f2: 30, decay: true, attack: 0.003 }); nz(t, 0.14, 0.32, sfxBus, { type: 'lowpass', f: 700 }); nz(t + 0.05, 0.9, 0.1, sfxBus, { type: 'lowpass', f: 260, f2: 90 }); for (let i = 0; i < 6; i++) nz(t + 0.12 + Math.random() * 0.5, 0.03, 0.06, sfxBus, { type: 'bandpass', f: 1200 + Math.random() * 1500, q: 2 }); },
    aua: t => { osc('sine', 170, t, 0.2, 0.26, sfxBus, { f2: 55, decay: true, attack: 0.002 }); nz(t, 0.06, 0.2, sfxBus, { type: 'bandpass', f: 1200, q: 1 }); osc('sawtooth', 392, t + 0.03, 0.28, 0.045, sfxBus, { f2: 196, lp: 1600, decay: true }); osc('sawtooth', 415, t + 0.03, 0.28, 0.035, sfxBus, { f2: 208, lp: 1600, decay: true }); },
    umkippen: t => { [392, 370, 349, 262].forEach((f, i) => osc('sawtooth', f, t + i * 0.2, i === 3 ? 0.9 : 0.18, 0.06, sfxBus, { lp: 1100, vib: i === 3 ? 9 : 0, f2: i === 3 ? 240 : null })); osc('sine', 90, t + 0.75, 0.4, 0.25, sfxBus, { f2: 38, decay: true }); },   // Wah-wah-waaah
    befreit: t => { ['C5', 'E5', 'G5', 'C6', 'E6'].forEach((n, i) => { osc('sawtooth', freq(n), t + i * 0.085, i === 4 ? 0.7 : 0.14, 0.04, sfxBus, { lp: 700, lp2: 3200, lpT: 0.07 }); osc('triangle', freq(n), t + i * 0.085, 0.5, 0.05, sfxBus, { decay: true }); }); ['C4', 'G4', 'E5'].forEach(n => osc('sawtooth', freq(n), t + 0.34, 0.9, 0.028, sfxBus, { lp: 1800, release: 0.4 })); nz(t + 0.34, 1.1, 0.06, sfxBus, { type: 'highpass', f: 6000 }); },
    ...Object.fromEntries([0, 1, 2, 3, 4, 5].map(i => ['kombo' + i, t => { const f = 523 * Math.pow(2, [0, 2, 4, 7, 9, 12][i] / 12); osc('triangle', f, t, 0.16, 0.08, sfxBus, { decay: true, attack: 0.002 }); osc('sine', f * 3, t, 0.08, 0.02, sfxBus, { decay: true }); }])),
    rausch: t => { osc('sawtooth', 131, t, 0.6, 0.06, sfxBus, { f2: 523, lp: 2600, vib: 8 }); ['C5', 'G5', 'C6', 'E6', 'G6'].forEach((n, i) => osc('square', freq(n), t + 0.25 + i * 0.05, 0.22, 0.035, sfxBus, { lp: 3600, decay: true })); nz(t + 0.2, 0.7, 0.08, sfxBus, { type: 'highpass', f: 5000, attack: 0.2 }); },
    bruell: t => { vowel(t, 1.1, 150, 82, [[420, 900], [860, 1250]], 0.3); osc('sawtooth', 75, t, 1.1, 0.12, sfxBus, { f2: 48, lp: 420, vib: 14, attack: 0.06 }); nz(t, 1.0, 0.09, sfxBus, { type: 'bandpass', f: 700, f2: 350, q: 1, attack: 0.1 }); },
    bossSieg: t => { ['C5', 'C5', 'C5', 'Eb5', 'F5', 'G5', 'F5', 'G5', 'C6'].forEach((n, i) => { const at = t + [0, 0.12, 0.24, 0.36, 0.54, 0.72, 0.9, 1.02, 1.2][i]; osc('sawtooth', freq(n), at, i === 8 ? 1.3 : 0.13, 0.06, sfxBus, { lp: 800, lp2: 3400, lpT: 0.06 }); osc('triangle', freq(n) / 2, at, i === 8 ? 1.3 : 0.13, 0.06, sfxBus); }); ['C4', 'E4', 'G4'].forEach(n => osc('sawtooth', freq(n), t + 1.2, 1.4, 0.03, sfxBus, { lp: 1600, release: 0.5 })); nz(t + 1.2, 1.6, 0.09, sfxBus, { type: 'highpass', f: 5200 }); },
    click: t => { osc('sine', 1250, t, 0.05, 0.07, sfxBus, { f2: 820, decay: true, attack: 0.002 }); nz(t, 0.012, 0.05, sfxBus, { type: 'highpass', f: 3500 }); },
    tick: t => osc('triangle', 1400, t, 0.03, 0.04, sfxBus, { decay: true }),
    pick: t => { osc('square', 660, t, 0.07, 0.07, sfxBus, { decay: true }); osc('square', 990, t + 0.07, 0.12, 0.07, sfxBus, { decay: true }); },
    flush: t => {
      nz(t, 1.6, 0.35, sfxBus, { type: 'lowpass', f: 3200, f2: 180, q: 0.8 });
      for (let i = 0; i < 6; i++) osc('sine', 120 + Math.random() * 160, t + 0.3 + i * 0.17, 0.14, 0.12, sfxBus, { decay: true, f2: 300 + Math.random() * 200 });
      osc('sawtooth', 180, t + 1.1, 0.6, 0.05, sfxBus, { f2: 2400, lp: 3000 });
    },
    zap: t => { osc('sawtooth', 150, t, 0.35, 0.07, sfxBus, { f2: 1800, lp: 2500 }); osc('square', 1800, t + 0.3, 0.2, 0.035, sfxBus, { f2: 200, decay: true }); },
    coin: t => { osc('square', 988, t, 0.08, 0.06, sfxBus, { decay: true }); osc('square', 1319, t + 0.08, 0.28, 0.06, sfxBus, { decay: true }); },
    pour: t => nz(t, 1.2, 0.2, sfxBus, { type: 'bandpass', f: 700, f2: 1400, q: 3 }),
    slurp: t => nz(t, 0.7, 0.28, sfxBus, { type: 'bandpass', f: 300, f2: 1800, q: 6 }),
    chomp: t => [0, 0.22, 0.44].forEach(d => nz(t + d, 0.1, 0.4, sfxBus, { type: 'lowpass', f: 1100 })),
    dig: t => [0, 0.3, 0.6].forEach(d => nz(t + d, 0.16, 0.45, sfxBus, { type: 'lowpass', f: 500, f2: 200 })),
    splash: t => nz(t, 0.7, 0.35, sfxBus, { type: 'highpass', f: 900, f2: 3000 }),
    grow: t => { osc('sine', 220, t, 1.2, 0.12, sfxBus, { f2: 880 }); [0, 1, 2, 3, 4].forEach(i => osc('triangle', 1046 * Math.pow(1.122, i), t + 0.5 + i * 0.12, 0.25, 0.05, sfxBus, { decay: true })); },
    ding: t => { osc('sine', 1760, t, 1.2, 0.15, sfxBus, { decay: true }); osc('sine', 2637, t, 0.8, 0.06, sfxBus, { decay: true }); },
    pop: t => { osc('sine', 500, t, 0.15, 0.25, sfxBus, { f2: 160, decay: true }); osc('sine', 1568, t + 0.12, 0.6, 0.12, sfxBus, { decay: true }); },
    hum: t => { osc('sawtooth', 55, t, 1.8, 0.08, sfxBus, { lp: 300, attack: 0.2 }); osc('square', 110, t, 1.8, 0.03, sfxBus, { lp: 500, attack: 0.3 }); },
    door: t => {
      osc('sawtooth', 200, t, 0.42, 0.022, sfxBus, { f2: 340, lp: 900, q: 9, vib: 16, attack: 0.05 });   // Knarren
      nz(t + 0.38, 0.25, 0.4, sfxBus, { type: 'lowpass', f: 300 }); osc('sine', 90, t + 0.38, 0.2, 0.2, sfxBus, { f2: 50, decay: true });
    },
    firework: t => {
      osc('sine', 700, t, 0.55, 0.02, sfxBus, { f2: 2200, attack: 0.05 });   // Pfeifen beim Aufsteigen
      nz(t + 0.6, 0.5, 0.35, sfxBus, { type: 'lowpass', f: 1200, f2: 200 }); osc('sine', 70, t + 0.6, 0.4, 0.22, sfxBus, { f2: 40, decay: true });
      for (let i = 0; i < 10; i++) nz(t + 0.75 + Math.random() * 0.7, 0.025, 0.05 + Math.random() * 0.05, sfxBus, { type: 'highpass', f: 3000 + Math.random() * 3000 });
    },
    squeak: t => { for (let i = 0; i < 3; i++) osc('sine', 3200 + i * 300, t + i * 0.06, 0.05, 0.03, sfxBus, { f2: 4200, decay: true }); },
    wink: t => { osc('sine', 1200, t, 0.12, 0.05, sfxBus, { f2: 1800, decay: true }); osc('sine', 2400, t + 0.1, 0.25, 0.03, sfxBus, { decay: true }); },
    miss: t => osc('sawtooth', 110, t, 0.18, 0.05, sfxBus, { lp: 600, f2: 80, decay: true }),
    cheer: t => { nz(t, 2.2, 0.16, sfxBus, { type: 'bandpass', f: 1400, q: 0.6, attack: 0.25 }); for (let i = 0; i < 24; i++) nz(t + Math.random() * 1.8, 0.03, 0.08, sfxBus, { type: 'bandpass', f: 1800 + Math.random() * 1500, q: 2 }); },
    rustle: t => { nz(t, 0.16, 0.09, sfxBus, { type: 'bandpass', f: 2600 + Math.random() * 1200, q: 0.8 }); nz(t + 0.07, 0.12, 0.06, sfxBus, { type: 'highpass', f: 3500 }); },
    page: t => { nz(t, 0.16, 0.12, sfxBus, { type: 'bandpass', f: 2600, f2: 900, q: 1.2 }); nz(t + 0.12, 0.12, 0.08, sfxBus, { type: 'bandpass', f: 2000, f2: 700, q: 1.2 }); },
    menu: t => nz(t, 0.28, 0.05, sfxBus, { type: 'bandpass', f: 500, f2: 1700, q: 2, attack: 0.08 }),
    fanfare: t => ['C5', 'E5', 'G5', 'C6'].forEach((n, i) => osc('square', freq(n), t + i * 0.12, i === 3 ? 0.6 : 0.12, 0.06, sfxBus, { lp: 2500 })),
    solve: t => {
      ['G4', 'C5', 'E5', 'G5'].forEach((n, i) => osc('square', freq(n), t + i * 0.09, 0.12, 0.05, sfxBus, { lp: 2600, decay: true }));
      ['C5', 'E5', 'G5', 'C6'].forEach(n => osc('triangle', freq(n), t + 0.38, 0.9, 0.05, sfxBus, { decay: true }));
    },
    // Krümel: helle Plinks, bei schnellem Einsammeln Ton für Ton die Pentatonik hinauf
    ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7].map(i => ['kruemel' + i, t => {
      const f = 1047 * Math.pow(2, [0, 2, 4, 7, 9, 12, 14, 16][i] / 12);
      osc('triangle', f, t, 0.12, 0.05, sfxBus, { decay: true }); osc('sine', f * 2, t, 0.09, 0.018, sfxBus, { decay: true });
    }])),
    // Sprung (Cartoon-Flöte nach oben) und Landung (weiches Plumps)
    hopp: t => { osc('sine', 330, t, 0.16, 0.05, sfxBus, { f2: 880, attack: 0.01 }); nz(t, 0.06, 0.03, sfxBus, { type: 'highpass', f: 2000 }); },
    vsprung: t => osc('square', 220, t, 0.14, 0.04, sfxBus, { f2: 660 }),
    vnudel: t => { nz(t, 0.12, 0.08, sfxBus, { type: 'bandpass', f: 900, f2: 2400, q: 1.5 }); osc('square', 180, t, 0.08, 0.025, sfxBus, { f2: 90 }); },
    vwurf: t => { for (let i = 0; i < 3; i++) osc('square', 520 + i * 160, t + i * 0.04, 0.04, 0.03, sfxBus); },
    vkerze: t => { nz(t, 0.1, 0.07, sfxBus, { type: 'highpass', f: 1800 }); osc('square', 1320, t, 0.06, 0.03, sfxBus, { decay: true }); },
    vtreffer: t => osc('square', 300, t, 0.07, 0.05, sfxBus, { f2: 120 }),
    vweg: t => { for (let i = 0; i < 4; i++) osc('square', 600 - i * 110, t + i * 0.035, 0.035, 0.035, sfxBus); nz(t, 0.15, 0.05, sfxBus, { type: 'lowpass', f: 1200 }); },
    vschaden: t => { osc('square', 160, t, 0.18, 0.06, sfxBus, { f2: 70 }); osc('square', 110, t + 0.05, 0.15, 0.04, sfxBus); },
    vauf: t => { osc('square', 988, t, 0.06, 0.035, sfxBus); osc('square', 1480, t + 0.06, 0.1, 0.035, sfxBus); },
    vtot: t => { [523, 494, 466, 440, 415, 392, 370, 349].forEach((f, i) => osc('square', f, t + i * 0.11, 0.1, 0.04, sfxBus)); osc('triangle', 110, t + 0.9, 0.8, 0.12, sfxBus, { f2: 55 }); },
    vsieg: t => { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => osc('square', f, t + i * 0.12, 0.14, 0.04, sfxBus)); osc('triangle', 262, t, 0.9, 0.12, sfxBus); },
    hopp2: t => { osc('sine', 392, t, 0.18, 0.05, sfxBus, { f2: 1175, attack: 0.01 }); nz(t, 0.06, 0.03, sfxBus, { type: 'highpass', f: 2200 }); },
    hopp3: t => { osc('sine', 440, t, 0.3, 0.055, sfxBus, { f2: 1568, attack: 0.01 }); osc('triangle', 1760, t + 0.18, 0.2, 0.025, sfxBus, { f2: 2637, decay: true }); nz(t, 0.25, 0.03, sfxBus, { type: 'bandpass', f: 1800, f2: 4000, q: 2 }); },   // Salto: mit Wusch
    plumps: t => { osc('sine', 165, t, 0.16, 0.13, sfxBus, { f2: 52, decay: true, attack: 0.003 }); nz(t, 0.05, 0.07, sfxBus, { type: 'lowpass', f: 900 }); nz(t + 0.03, 0.16, 0.025, sfxBus, { type: 'bandpass', f: 1800, f2: 700, q: 0.7 }); },   // Aufprall, dann Staub

    // ein goldener Toast in der Nähe: zwei feine Glitzertöne
    funkeln: t => { const f = 2600 + Math.random() * 900; osc('triangle', f, t, 0.09, 0.012, sfxBus, { decay: true }); osc('sine', f * 1.5, t + 0.06, 0.12, 0.008, sfxBus, { decay: true }); },
    // Goldener Toast eingesammelt: eigene kleine Fanfare (Arpeggio nach oben), Funkeln, ein satter Bauch-Ton
    goldtoast: t => {
      [1047, 1319, 1568, 2093, 2637].forEach((f, i) => { osc('square', f, t + i * 0.065, 0.16, 0.03, sfxBus, { decay: true, lp: 4200 }); osc('sine', f * 2, t + i * 0.065, 0.22, 0.018, sfxBus, { decay: true }); });
      osc('sine', 523, t, 0.45, 0.06, sfxBus, { f2: 1046, decay: true });
      for (let i = 0; i < 9; i++) osc('triangle', 2800 + i * 240, t + 0.36 + i * 0.035, 0.1, 0.014, sfxBus, { decay: true });
    },
    achieve: t => { osc('sine', 1318, t, 0.3, 0.1, sfxBus, { decay: true }); osc('sine', 1976, t + 0.12, 0.6, 0.1, sfxBus, { decay: true }); for (let i = 0; i < 5; i++) osc('triangle', 2637 + i * 300, t + 0.25 + i * 0.05, 0.12, 0.03, sfxBus, { decay: true }); },
    warp: t => { osc('sawtooth', 1400, t, 0.55, 0.05, sfxBus, { f2: 90, lp: 2400, vib: 40 }); nz(t, 0.6, 0.12, sfxBus, { type: 'bandpass', f: 3000, f2: 300, q: 3 }); osc('sine', 80, t + 0.35, 0.4, 0.12, sfxBus, { f2: 900, decay: true }); },
    reveal: t => [0, 1, 2].forEach(i => osc('sine', 1568 * Math.pow(1.26, i), t + i * 0.05, 0.25, 0.04, sfxBus, { decay: true })),
    riff: t => {
      const seq = [['E2', 0.2], ['E2', 0.2], ['G2', 0.2], ['A2', 0.4], ['E2', 0.2], ['E2', 0.2], ['Bb2', 0.2], ['A2', 0.6]];
      let tt = t;
      for (const [n, d] of seq) {
        const f = freq(n);
        for (const m of [1, 1.5, 2]) { osc('sawtooth', f * m, tt, d * 0.9, 0.05, sfxBus, { lp: 1800, detune: -8 }); osc('sawtooth', f * m, tt, d * 0.9, 0.05, sfxBus, { lp: 1800, detune: 8 }); }
        nz(tt, 0.08, 0.3, sfxBus, { type: 'lowpass', f: 180 }); tt += d;
      }
      nz(tt, 0.6, 0.3, sfxBus, { type: 'highpass', f: 5000 });
    },
    run: t => { for (let i = 0; i < 8; i++) nz(t + i * 0.11, 0.05, 0.25, sfxBus, { type: 'bandpass', f: 600 + (i % 2) * 200, q: 2 }); },
    hearts: t => { for (let i = 0; i < 7; i++) osc('sine', 880 * Math.pow(1.19, i), t + i * 0.09, 0.3, 0.06, sfxBus, { decay: true }); },
    climb: t => { for (let i = 0; i < 5; i++) nz(t + i * 0.18, 0.12, 0.25, sfxBus, { type: 'bandpass', f: 1500, q: 1.5 }); },
    flutter: t => { for (let i = 0; i < 8; i++) nz(t + i * 0.042, 0.035, 0.09, sfxBus, { type: 'bandpass', f: 850 + (i % 3) * 380 + Math.random() * 220, q: 1.4 }); },
    chirp: t => { osc('sine', 1900, t, 0.07, 0.05, sfxBus, { f2: 2900, decay: true }); osc('sine', 2200, t + 0.09, 0.06, 0.045, sfxBus, { f2: 3200, decay: true }); },
    bake: t => ['E5', 'G5', 'C6'].forEach((n, i) => osc('sine', freq(n), t + i * 0.3, 0.5, 0.1, sfxBus, { decay: true })),
    bad: t => { osc('sawtooth', 220, t, 0.25, 0.07, sfxBus, { lp: 900, decay: true }); osc('sawtooth', 165, t + 0.25, 0.45, 0.07, sfxBus, { lp: 900, decay: true }); },
    click2: t => osc('triangle', 1200, t, 0.05, 0.08, sfxBus, { decay: true }),
    thunder: t => { nz(t, 0.25, 0.4, sfxBus, { type: 'lowpass', f: 900, f2: 300 }); nz(t + 0.15, 3.2, 0.32, sfxBus, { type: 'lowpass', f: 260, f2: 60, attack: 0.3 }); osc('sine', 48, t + 0.1, 2.6, 0.16, sfxBus, { f2: 32, attack: 0.25, release: 1.6 }); },
    open: t => { nz(t, 0.18, 0.18, sfxBus, { type: 'bandpass', f: 600, q: 2 }); osc('triangle', 220, t, 0.25, 0.06, sfxBus, { f2: 330, decay: true }); },
    whoosh: t => { nz(t, 1.1, 0.12, sfxBus, { type: 'bandpass', f: 400, f2: 2600, q: 2.5, attack: 0.35 }); osc('sawtooth', 90, t + 0.1, 0.9, 0.02, sfxBus, { f2: 220, lp: 600, attack: 0.3 }); },
    hover: t => osc('sine', 1900, t, 0.025, 0.012, sfxBus, { decay: true }),
    chapter: t => {
      [['C4', 'E4', 'G4'], ['D4', 'F4', 'A4'], ['E4', 'G4', 'C5']].forEach((ch, i) => ch.forEach(n => osc('sawtooth', freq(n), t + i * 0.16, i === 2 ? 0.9 : 0.15, 0.03, sfxBus, { lp: 600, lp2: 2600, lpT: 0.08, attack: 0.02 })));
      osc('sine', freq('C6'), t + 0.32, 1.2, 0.05, sfxBus, { decay: true }); nz(t + 0.32, 1.0, 0.06, sfxBus, { type: 'highpass', f: 6000 });
    },
    photo: t => { nz(t, 0.05, 0.3, sfxBus, { type: 'highpass', f: 3000 }); nz(t + 0.09, 0.08, 0.22, sfxBus, { type: 'bandpass', f: 1500, q: 2 }); },
    crystal: t => { ['E6', 'B5', 'G#6', 'E7'].forEach((n, i) => osc('sine', freq(n), t + i * 0.07, 0.5, 0.05, sfxBus, { decay: true })); osc('triangle', freq('E5'), t, 0.8, 0.04, sfxBus, { decay: true }); },
    sign: t => { ['G4', 'D5', 'G5', 'B5'].forEach((n, i) => osc('triangle', freq(n), t + i * 0.07, 1.0, 0.03, sfxBus, { decay: true })); nz(t, 0.6, 0.025, sfxBus, { type: 'highpass', f: 5500, attack: 0.12 }); },
    party: t => {
      osc('sawtooth', 520, t, 0.55, 0.05, sfxBus, { f2: 700, lp: 1800, vib: 22, attack: 0.03 });   // Partytröte
      osc('square', 523, t + 0.05, 0.5, 0.022, sfxBus, { f2: 690, lp: 1400, vib: 18 });
      nz(t + 0.5, 0.08, 0.3, sfxBus, { type: 'highpass', f: 1500 });   // Konfetti-Knall
      for (let i = 0; i < 12; i++) nz(t + 0.55 + Math.random() * 0.6, 0.02, 0.05, sfxBus, { type: 'highpass', f: 4000 + Math.random() * 3000 });
      ['C5', 'E5', 'G5', 'C6', 'G5', 'C6'].forEach((n, i) => osc('square', freq(n), t + 0.6 + i * 0.09, 0.1, 0.035, sfxBus, { lp: 3000, decay: true }));
    },
    unfold: t => { nz(t, 0.35, 0.1, sfxBus, { type: 'bandpass', f: 1200, f2: 3200, q: 1, attack: 0.05 }); nz(t + 0.18, 0.22, 0.07, sfxBus, { type: 'bandpass', f: 2600, f2: 1200, q: 1.4 }); },
    meow: t => { osc('sawtooth', 520, t, 0.55, 0.05, sfxBus, { f2: 760, lp: 1700, q: 4, vib: 6, attack: 0.05 }); osc('sawtooth', 720, t + 0.28, 0.32, 0.03, sfxBus, { f2: 470, lp: 1400, q: 3 }); },
    purr: t => { for (let i = 0; i < 12; i++) nz(t + i * 0.085, 0.07, 0.07, sfxBus, { type: 'lowpass', f: 240 }); },
    cluck: t => { [0, 0.11, 0.2, 0.46].forEach((d, i) => osc('square', i === 3 ? 520 : 780, t + d, i === 3 ? 0.2 : 0.06, 0.035, sfxBus, { f2: i === 3 ? 950 : 560, lp: 2400, decay: true })); },
    botbeep: t => { [1320, 1760, 1175, 1568].forEach((f, i) => osc('square', f, t + i * 0.075, 0.06, 0.03, sfxBus, { decay: true })); },
    shelf: t => nz(t, 0.22, 0.035, sfxBus, { type: 'bandpass', f: 900, f2: 2400, q: 1.5, attack: 0.06 }),
    sugar: t => { for (let i = 0; i < 7; i++) nz(t + i * 0.035 + Math.random() * 0.02, 0.018, 0.06, sfxBus, { type: 'highpass', f: 5000 + Math.random() * 3000 }); },
    slosh: t => { nz(t, 0.35, 0.12, sfxBus, { type: 'bandpass', f: 600, f2: 1400, q: 2.5, attack: 0.05 }); nz(t + 0.18, 0.25, 0.08, sfxBus, { type: 'bandpass', f: 1200, f2: 500, q: 2.5 }); },
    clank: t => { osc('square', 620, t, 0.18, 0.04, sfxBus, { f2: 590, lp: 3200, decay: true }); osc('triangle', 1870, t, 0.35, 0.03, sfxBus, { decay: true }); nz(t, 0.03, 0.12, sfxBus, { type: 'highpass', f: 3000 }); },
    knock: t => { [0, 0.09].forEach(d => { nz(t + d, 0.05, 0.18, sfxBus, { type: 'bandpass', f: 420, q: 3 }); osc('sine', 190, t + d, 0.08, 0.08, sfxBus, { f2: 140, decay: true }); }); },
    thunk: t => { osc('sine', 260, t, 0.12, 0.1, sfxBus, { f2: 150, decay: true }); nz(t, 0.04, 0.08, sfxBus, { type: 'lowpass', f: 900 }); },
    sparkle: t => { for (let i = 0; i < 6; i++) osc('sine', 2093 * Math.pow(1.12, i % 4), t + i * 0.05, 0.12, 0.025, sfxBus, { decay: true }); },
    // Leerlauf der Helden: Luftgitarren-Riff (leise, nur in Hoagies Kopf), Gähnen, Fliegensummen mit Klatsch, Brille, Grübeln
    airguitar: t => { [['E3', 0, 0.2], ['E3', 0.25, 0.2], ['G3', 0.5, 0.2], ['A3', 0.75, 0.4], ['E3', 1.3, 0.2], ['E3', 1.55, 0.2], ['B3', 1.8, 0.2], ['A3', 2.05, 0.2], ['G3', 2.3, 0.2], ['E3', 2.55, 0.55]].forEach(([n, d, l]) => { guitar(freq(n), t + 0.25 + d, l, 0.045, sfxBus); guitar(freq(n) * 1.498, t + 0.25 + d, l, 0.028, sfxBus); }); },
    yawn: t => { nz(t, 0.55, 0.035, sfxBus, { type: 'bandpass', f: 1300, f2: 700, q: 0.8, attack: 0.25 }); vowel(t + 0.5, 1.35, 340, 215, [[900, 1350], [560, 950]], 0.17); },
    buzz: t => {
      const s = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter(), l = ac.createOscillator(), lg = ac.createGain();
      s.type = 'sawtooth'; s.frequency.value = 215; l.frequency.value = 1.1; lg.gain.value = 45; l.connect(lg); lg.connect(s.frequency);
      f.type = 'bandpass'; f.frequency.value = 950; f.Q.value = 1.3;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.03, t + 0.4);
      for (let i = 1; i < 6; i++) g.gain.linearRampToValueAtTime(i % 2 ? 0.011 : 0.034, t + 0.4 + i * 0.5);
      g.gain.linearRampToValueAtTime(0.03, t + 3.2); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.3);
      s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t); l.start(t); s.stop(t + 3.4); l.stop(t + 3.4);
      nz(t + 3.27, 0.05, 0.16, sfxBus, { type: 'bandpass', f: 1500, q: 1 }); nz(t + 3.3, 0.12, 0.06, sfxBus, { type: 'bandpass', f: 1100, q: 0.9 });
    },
    // Nebenfiguren: Gertrude summt und wischt, Hancocks Feder kratzt, der Grüne Tentakel singt, Lila kichert, Dr. Freds Geistesblitz
    hummel: t => { [['G4', 0.5], ['A4', 0.4], ['B4', 0.6], ['A4', 0.4], ['G4', 0.5], ['E4', 0.8]].reduce((at, [n, d]) => { osc('sawtooth', freq(n), at, d, 0.028, sfxBus, { lp: 650, q: 1.2, attack: 0.06, release: 0.12, vib: 4 }); return at + d; }, t + 0.1); },
    wipe: t => { for (let i = 0; i < 5; i++) nz(t + i * 0.42, 0.34, 0.022, sfxBus, { type: 'bandpass', f: 1700 + (i % 2) * 700, q: 0.9, attack: 0.12 }); },
    quill: t => { for (let i = 0; i < 7; i++) nz(t + 0.15 + i * 0.17 + Math.random() * 0.04, 0.09, 0.03, sfxBus, { type: 'bandpass', f: 4200 + Math.random() * 2500, f2: 2600 + Math.random() * 1500, q: 4 }); osc('sine', 2637, t + 1.45, 0.5, 0.016, sfxBus, { decay: true }); },
    lala: t => { [['E4', 0.38], ['G4', 0.38], ['A4', 0.5], ['G4', 0.38], ['E4', 0.38], ['D4', 0.38], ['E4', 0.7]].reduce((at, [n, d]) => { const f = freq(n); vowel(at, d * 0.9, f, f * 0.97, [[420, 1100], [820, 1250]], 0.07); return at + d; }, t + 0.1); },
    scheme: t => { for (let i = 0; i < 4; i++) vowel(t + 0.1 + i * 0.19, 0.13, 175 - i * 14, 160 - i * 14, [[480, 1850], [430, 1750]], 0.09); },
    bulb: t => { osc('sawtooth', 120, t, 0.22, 0.012, sfxBus, { lp: 900 }); osc('sine', 1568, t + 0.12, 0.7, 0.04, sfxBus, { decay: true }); osc('sine', 3136, t + 0.12, 0.35, 0.014, sfxBus, { decay: true }); },
    bellydrum: t => { [0, 0.22, 0.44, 0.55, 0.77, 0.99, 1.21, 1.32, 1.6].forEach((d, i) => { osc('sine', i % 3 === 2 ? 105 : 145, t + 0.2 + d, 0.2, 0.09, sfxBus, { f2: i % 3 === 2 ? 70 : 95, decay: true }); nz(t + 0.2 + d, 0.05, 0.05, sfxBus, { type: 'lowpass', f: 600 }); }); },
    // Easter Eggs: Hamsterrad, Lichtschwert, Spinnrocken-Melodie, Schwan, Steinkugel, Gummihuhn, Kelch, Grog, Eichhörnchen, Meteor, Onkel Eds „Psst“
    wheel: t => { for (let i = 0; i < 10; i++) osc('triangle', 1400 + (i % 2) * 300, t + i * 0.11, 0.05, 0.012, sfxBus, { f2: 1800, decay: true }); },
    saberon: t => { osc('sawtooth', 70, t, 0.45, 0.06, sfxBus, { f2: 150, lp: 900, attack: 0.02 }); nz(t, 0.35, 0.05, sfxBus, { type: 'bandpass', f: 600, f2: 2400, q: 2 }); osc('sawtooth', 110, t + 0.35, 2.2, 0.04, sfxBus, { lp: 700, q: 3, vib: 2, attack: 0.1, release: 0.3 }); osc('sawtooth', 111.5, t + 0.35, 2.2, 0.03, sfxBus, { lp: 650, attack: 0.1, release: 0.3 }); },
    saberswing: t => { osc('sawtooth', 120, t, 0.35, 0.07, sfxBus, { f2: 190, lp: 1200, q: 4, attack: 0.03 }); nz(t, 0.3, 0.04, sfxBus, { type: 'bandpass', f: 800, f2: 1800, q: 1.5, attack: 0.05 }); },
    saberoff: t => { osc('sawtooth', 150, t, 0.4, 0.06, sfxBus, { f2: 50, lp: 900, attack: 0.01 }); nz(t, 0.3, 0.04, sfxBus, { type: 'bandpass', f: 2000, f2: 400, q: 2 }); },
    draft: t => { ['E5', 'G5', 'A5', 'C6'].forEach((n, i) => { osc('sine', freq(n), t + i * 0.38, 1.2, 0.06, sfxBus, { decay: true }); osc('sine', freq(n) * 2.01, t + i * 0.38, 0.8, 0.02, sfxBus, { decay: true }); osc('triangle', freq(n), t + i * 0.38, 0.9, 0.025, sfxBus, { decay: true, vib: 4 }); }); for (let i = 0; i < 8; i++) osc('sine', 2093 * Math.pow(1.122, i), t + 1.6 + i * 0.06, 0.4, 0.012, sfxBus, { decay: true }); },
    // Bobbins vier Töne (E5, G5, A5, C6 wie die Spinnrocken-Melodie): je ein Ton aus Standuhr, Kessel, Brunnen und Fass – und derselbe Ton rein auf dem Rocken (dn…)
    tonUhr: t => { const f = freq('E5'); [[1, 0.1], [2.76, 0.04], [5.4, 0.018]].forEach(([m, v]) => osc('sine', f * m, t, 2.4 / m ** 0.5, v, sfxBus, { decay: true })); nz(t, 0.05, 0.05, sfxBus, { type: 'lowpass', f: 900 }); },
    tonKessel: t => { const f = freq('G5'); osc('sine', f * 0.9, t, 1.3, 0.07, sfxBus, { f2: f, attack: 0.06, release: 0.3, vib: 6 }); osc('triangle', f * 2, t, 1.3, 0.012, sfxBus, { attack: 0.08, release: 0.3 }); nz(t, 1.2, 0.02, sfxBus, { type: 'bandpass', f: 3200, q: 3, attack: 0.1 }); },
    tonBrunnen: t => { const f = freq('A5'); [0, 0.2, 0.34].forEach((d, i) => osc('sine', f, t + d, 0.5, 0.08 / (1 + i * 1.6), sfxBus, { f2: f * 0.97, decay: true })); osc('sine', f * 1.6, t, 0.12, 0.05, sfxBus, { f2: f, decay: true }); },
    tonFass: t => { const f = freq('C6'); nz(t, 0.06, 0.08, sfxBus, { type: 'bandpass', f: 1100, q: 2 }); osc('sine', f, t, 0.5, 0.09, sfxBus, { f2: f * 0.98, decay: true }); osc('sine', f * 0.5, t, 0.22, 0.05, sfxBus, { decay: true }); },
    dnE: t => { const f = freq('E5'); osc('sine', f, t, 1.4, 0.07, sfxBus, { decay: true }); osc('sine', f * 2.01, t, 0.8, 0.022, sfxBus, { decay: true }); osc('triangle', f, t, 1.0, 0.025, sfxBus, { decay: true, vib: 4 }); },
    dnG: t => { const f = freq('G5'); osc('sine', f, t, 1.4, 0.07, sfxBus, { decay: true }); osc('sine', f * 2.01, t, 0.8, 0.022, sfxBus, { decay: true }); osc('triangle', f, t, 1.0, 0.025, sfxBus, { decay: true, vib: 4 }); },
    dnA: t => { const f = freq('A5'); osc('sine', f, t, 1.4, 0.07, sfxBus, { decay: true }); osc('sine', f * 2.01, t, 0.8, 0.022, sfxBus, { decay: true }); osc('triangle', f, t, 1.0, 0.025, sfxBus, { decay: true, vib: 4 }); },
    dnC: t => { const f = freq('C6'); osc('sine', f, t, 1.4, 0.07, sfxBus, { decay: true }); osc('sine', f * 2.01, t, 0.8, 0.022, sfxBus, { decay: true }); osc('triangle', f, t, 1.0, 0.025, sfxBus, { decay: true, vib: 4 }); },
    tonFalsch: t => { [233, 247, 311].forEach((f, i) => osc('triangle', f, t + i * 0.09, 0.7, 0.05, sfxBus, { f2: f * 0.94, decay: true })); nz(t + 0.2, 0.3, 0.02, sfxBus, { type: 'lowpass', f: 500 }); },
    swan: t => { for (let i = 0; i < 6; i++) nz(t + i * 0.42, 0.25, 0.035, sfxBus, { type: 'lowpass', f: 700, f2: 300, attack: 0.08 }); vowel(t + 1.1, 0.35, 520, 470, [[600, 1000], [560, 950]], 0.05); },
    boulder: t => { nz(t, 2.8, 0.12, sfxBus, { type: 'lowpass', f: 160, f2: 90, attack: 0.4 }); for (let i = 0; i < 8; i++) osc('sine', 48 + Math.random() * 10, t + i * 0.32, 0.3, 0.08, sfxBus, { decay: true }); },
    rubber: t => { osc('square', 900, t, 0.22, 0.035, sfxBus, { f2: 1500, lp: 2200, q: 6, attack: 0.01 }); osc('square', 1450, t + 0.24, 0.35, 0.03, sfxBus, { f2: 700, lp: 2000, q: 6, attack: 0.01 }); },
    // Lichtbogen im Labor: kurzes Knistern mit tiefem Netzbrummen
    crackle: t => { for (let i = 0; i < 8; i++) nz(t + i * 0.04 + Math.random() * 0.02, 0.025, 0.045, sfxBus, { type: 'highpass', f: 2500 + Math.random() * 3500 }); osc('sawtooth', 100, t, 0.4, 0.018, sfxBus, { f2: 60, lp: 1400, decay: true }); },
    rainbow: t => { ['C6', 'E6', 'G6', 'B6', 'D7', 'G7'].forEach((n, i) => { osc('sine', freq(n), t + i * 0.16, 2.2, 0.018, sfxBus, { attack: 0.05, decay: true }); osc('triangle', freq(n) * 2, t + i * 0.16 + 0.01, 0.9, 0.005, sfxBus, { decay: true }); }); nz(t, 1.6, 0.012, sfxBus, { type: 'highpass', f: 7000, attack: 0.5 }); },
    grail: t => { ['C5', 'E5', 'G5', 'C6', 'E6'].forEach((n, i) => osc('sine', freq(n), t + i * 0.12, 1.6, 0.03, sfxBus, { attack: 0.2, release: 0.6 })); },
    grog: t => { for (let i = 0; i < 9; i++) osc('sine', 220 + Math.random() * 300, t + i * 0.09 + Math.random() * 0.04, 0.06, 0.025, sfxBus, { f2: 500 + Math.random() * 400, decay: true }); },
    chatter: t => { for (let i = 0; i < 10; i++) osc('square', 2200 + Math.random() * 900, t + i * 0.07, 0.04, 0.012, sfxBus, { decay: true }); },
    meteor: t => { nz(t, 1.4, 0.05, sfxBus, { type: 'bandpass', f: 3000, f2: 300, q: 1.2, attack: 0.2 }); osc('sine', 900, t, 1.3, 0.015, sfxBus, { f2: 120, decay: true }); },
    psst: t => { nz(t, 0.35, 0.05, sfxBus, { type: 'highpass', f: 3500, attack: 0.05 }); },
    specs: t => { osc('sine', 2500, t + 0.45, 0.08, 0.014, sfxBus, { f2: 3300, decay: true }); nz(t + 0.42, 0.05, 0.02, sfxBus, { type: 'bandpass', f: 3000, q: 2 }); },
    hmm: t => { osc('sawtooth', 205, t + 0.35, 1.0, 0.05, sfxBus, { f2: 180, lp: 430, q: 2, attack: 0.1, vib: 3 }); osc('sawtooth', 236, t + 1.45, 0.4, 0.04, sfxBus, { f2: 262, lp: 520, q: 2, attack: 0.05 }); },
    // Kostüm-Kette: Lachi verliert die Luft, die Lach-Box (böses Lachen, Kichern), Gertrudes Turbo-Nähen, Plakat reißen, Furzkissen
    deflate: t => { osc('sawtooth', 820, t, 1.7, 0.045, sfxBus, { f2: 110, lp: 2200, q: 6, vib: 28 }); nz(t, 1.7, 0.09, sfxBus, { type: 'bandpass', f: 2400, f2: 350, q: 1.4 }); osc('square', 95, t + 1.55, 0.35, 0.05, sfxBus, { f2: 60, lp: 500, vib: 30, decay: true }); },
    evillaugh: t => {
      vowel(t, 0.42, 120, 150, [[320, 760], [700, 1150]], 0.17);   // „MUA…“
      for (let i = 0; i < 5; i++) {   // „…HA HA HA HA HA“, jedes Ha tiefer, mit Hauch davor
        const at = t + 0.48 + i * 0.27, f = 185 - i * 13;
        nz(at, 0.05, 0.05, sfxBus, { type: 'highpass', f: 2000 });
        vowel(at + 0.03, 0.19, f, f * 0.9, [[820, 1250], [760, 1180]], 0.16);
      }
      for (let i = 0; i < 3; i++) vowel(t + 1.95 + i * 0.32, 0.2, 140 - i * 10, 128 - i * 10, [[800, 1200], [740, 1100]], 0.05 / (i + 1));   // Echo
      osc('sine', 55, t + 0.4, 2.2, 0.08, sfxBus, { attack: 0.3, release: 0.8 });
    },
    giggle: t => { for (let i = 0; i < 7; i++) vowel(t + i * 0.1, 0.075, 520 + (i % 2) * 40, 470, [[340, 2300], [320, 2200]], 0.06); },
    sew: t => { for (let i = 0; i < 34; i++) { osc('square', 1700 + (i % 3) * 140, t + i * 0.06, 0.02, 0.018, sfxBus, { decay: true }); if (i % 2) nz(t + i * 0.06, 0.03, 0.05, sfxBus, { type: 'bandpass', f: 3200, q: 2 }); } osc('sawtooth', 70, t, 2.1, 0.02, sfxBus, { lp: 400, vib: 12 }); },
    rip: t => { nz(t, 0.45, 0.24, sfxBus, { type: 'bandpass', f: 1600, f2: 3600, q: 0.9, attack: 0.02 }); for (let i = 0; i < 10; i++) nz(t + i * 0.04, 0.02, 0.08, sfxBus, { type: 'highpass', f: 3000 + Math.random() * 2000 }); },
    fart: t => { osc('sawtooth', 92, t, 0.85, 0.11, sfxBus, { f2: 58, lp: 520, q: 7, vib: 34, attack: 0.02 }); nz(t, 0.8, 0.06, sfxBus, { type: 'lowpass', f: 400 }); },
  };
  // gesungener Vokal: Sägezahn durch zwei wandernde Formant-Filter (Gähnen)
  // ---------- Zeichentrick-Fassungen der Alltagsgeräusche: Lotusflöte, Holzblock, Sprungfeder, Wah-Trompete ----------
  const pfeif = (t, a, b, d, v = 0.075) => { osc('sine', a, t, d, v, sfxBus, { f2: b, attack: 0.012, release: 0.04, vib: 9 }); osc('triangle', a * 2, t, d, v * 0.16, sfxBus, { f2: b * 2, attack: 0.012 }); nz(t, d, 0.012, sfxBus, { type: 'bandpass', f: a * 2, f2: b * 2, q: 4, attack: 0.02 }); };
  const holz = (t, f = 1200, v = 0.16) => { osc('sine', f, t, 0.06, v, sfxBus, { f2: f * 0.86, decay: true, attack: 0.001 }); osc('sine', f * 2.7, t, 0.022, v * 0.35, sfxBus, { decay: true, attack: 0.001 }); nz(t, 0.012, v * 0.6, sfxBus, { type: 'bandpass', f: f * 1.3, q: 2 }); };
  const feder = (t, f = 160, d = 0.55, v = 0.13) => { for (let i = 0; i < 5; i++) osc('triangle', f * (1 + i * 0.16), t + i * d * 0.15, d * 0.3, v * (1 - i * 0.16), sfxBus, { f2: f * (2.1 + i * 0.12), decay: true, attack: 0.003, vib: 26 }); };
  const xyl = (t, n, v = 0.1) => { const f = freq(n); osc('sine', f, t, 0.3, v, sfxBus, { decay: true, attack: 0.001 }); osc('sine', f * 3.93, t, 0.07, v * 0.4, sfxBus, { decay: true, attack: 0.001 }); nz(t, 0.01, v * 0.5, sfxBus, { type: 'bandpass', f: 2600, q: 2 }); };
  const wah = (t, f, d, v = 0.085, f2) => { osc('sawtooth', f, t, d, v, sfxBus, { f2, lp: 420, lp2: 2200, lpT: d * 0.45, q: 6, attack: 0.02, release: 0.06, vib: d > 0.4 ? 7 : 0 }); };
  Object.assign(SFX, {
    click: t => { holz(t, 1320, 0.12); osc('sine', 520, t + 0.012, 0.07, 0.07, sfxBus, { f2: 1080, decay: true }); },
    tick: t => holz(t, 1700, 0.06), click2: t => holz(t, 1150, 0.12), hover: t => holz(t, 2100, 0.022),
    pick: t => { osc('sine', 380, t, 0.09, 0.13, sfxBus, { f2: 1150, decay: true, attack: 0.002 }); xyl(t + 0.08, 'E5'); xyl(t + 0.16, 'B5', 0.12); },
    menu: t => { pfeif(t, 520, 1180, 0.2, 0.05); holz(t + 0.2, 1300, 0.12); }, open: t => { pfeif(t, 440, 990, 0.2, 0.055); holz(t + 0.2, 900, 0.14); },
    shelf: t => { ['G4', 'A4', 'B4', 'D5', 'E5'].forEach((n, i) => xyl(t + i * 0.028, n, 0.045)); nz(t, 0.16, 0.03, sfxBus, { type: 'bandpass', f: 900, f2: 2600, q: 1.5, attack: 0.05 }); },
    hopp: t => { pfeif(t, 420, 980, 0.2, 0.06); osc('triangle', 170, t, 0.1, 0.08, sfxBus, { f2: 340, decay: true }); },
    hopp2: t => { pfeif(t, 620, 1480, 0.22, 0.06); feder(t, 210, 0.3, 0.05); },
    hopp3: t => { pfeif(t, 560, 1900, 0.3, 0.06); ['C6', 'E6', 'G6'].forEach((n, i) => xyl(t + 0.14 + i * 0.05, n, 0.06)); },
    plumps: t => { osc('sine', 150, t, 0.2, 0.2, sfxBus, { f2: 58, decay: true, attack: 0.002 }); holz(t, 520, 0.08); nz(t, 0.05, 0.07, sfxBus, { type: 'lowpass', f: 900 }); },
    boing: t => { feder(t, 170, 0.6, 0.17); osc('sine', 210, t, 0.4, 0.1, sfxBus, { f2: 640, decay: true, vib: 40, attack: 0.004 }); nz(t, 0.03, 0.12, sfxBus, { type: 'lowpass', f: 800 }); },
    bad: t => { wah(t, 233, 0.2); wah(t + 0.23, 220, 0.2); wah(t + 0.46, 208, 0.62, 0.1, 190); },
    miss: t => { wah(t, 220, 0.18, 0.07); wah(t + 0.2, 175, 0.4, 0.08, 165); },
    whoosh: t => { nz(t, 0.9, 0.1, sfxBus, { type: 'bandpass', f: 400, f2: 2600, q: 2.5, attack: 0.3 }); pfeif(t + 0.05, 320, 1250, 0.7, 0.035); },
    flitz: t => { nz(t, 0.24, 0.15, sfxBus, { type: 'bandpass', f: 500, f2: 3400, q: 1.2, attack: 0.03 }); for (let i = 0; i < 6; i++) holz(t + i * 0.024, 700 + i * 130, 0.05); pfeif(t + 0.12, 700, 1700, 0.16, 0.03); },   // Anlauf auf der Stelle, dann weg
    toastwurf: t => { nz(t, 0.14, 0.12, sfxBus, { type: 'bandpass', f: 700, f2: 2600, q: 1.6, attack: 0.02 }); pfeif(t, 620, 1500, 0.15, 0.045); },
    aua: t => { holz(t, 640, 0.2); osc('sine', 170, t, 0.2, 0.22, sfxBus, { f2: 55, decay: true, attack: 0.002 }); feder(t + 0.05, 240, 0.45, 0.08); },
    umkippen: t => { pfeif(t, 1500, 240, 0.85, 0.08); osc('sine', 95, t + 0.88, 0.45, 0.32, sfxBus, { f2: 36, decay: true, attack: 0.002 }); nz(t + 0.88, 0.4, 0.13, sfxBus, { type: 'highpass', f: 2500 }); holz(t + 0.88, 480, 0.16); wah(t + 1.15, 156, 0.5, 0.08, 140); for (let i = 0; i < 3; i++) xyl(t + 1.3 + i * 0.13, ['E6', 'C6', 'E6'][i], 0.05); },   // Sturz, Rumms, Sternchen
    schirm: t => { osc('sine', 260, t, 0.12, 0.16, sfxBus, { f2: 760, decay: true, attack: 0.002 }); nz(t, 0.09, 0.16, sfxBus, { type: 'lowpass', f: 900, attack: 0.01 }); pfeif(t + 0.08, 880, 620, 0.4, 0.03); },
    rempel: t => { holz(t, 420, 0.22); osc('sine', 130, t, 0.22, 0.28, sfxBus, { f2: 42, decay: true, attack: 0.002 }); feder(t + 0.03, 190, 0.32, 0.07); },
  });
  function vowel(t, dur, fa, fb, fmts, vol) {
    const src = ac.createOscillator(), g = ac.createGain(), vb = ac.createOscillator(), vg = ac.createGain();
    src.type = 'sawtooth'; src.frequency.setValueAtTime(fa, t); src.frequency.exponentialRampToValueAtTime(fb, t + dur);
    vb.frequency.value = 5; vg.gain.value = fa * 0.012; vb.connect(vg); vg.connect(src.frequency);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.25); g.gain.setValueAtTime(vol, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    [[0, 6, 1], [1, 10, 0.6]].forEach(([i, q, lv]) => { const bp = ac.createBiquadFilter(), bg = ac.createGain(); bp.type = 'bandpass'; bp.Q.value = q; bp.frequency.setValueAtTime(fmts[0][i], t); bp.frequency.linearRampToValueAtTime(fmts[1][i], t + dur); bg.gain.value = lv; src.connect(bp); bp.connect(bg); bg.connect(g); });
    g.connect(sfxBus); src.start(t); vb.start(t); src.stop(t + dur + 0.05); vb.stop(t + dur + 0.05);
  }
  const listeners = [];
  // Stereo-Position: der Effekt wird kurz über einen Panner auf den Effekt-Bus geleitet
  function panned(pan, fn) {
    if (pan == null || !ac.createStereoPanner) return fn();
    const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(sfxBus);
    const keep = sfxBus; sfxBus = p;
    try { fn(); } finally { sfxBus = keep; }
    later(() => { try { p.disconnect(); } catch (e) { /* ok */ } }, 4);
  }
  // Echte Geräusch-Aufnahmen (mit ElevenLabs erzeugt): ersetzen den Synthesizer, sobald sie geladen sind.
  // Im Klassik-Modus bleibt der alte Soundkarten-Klang; fehlt eine Datei, spielt weiter die Synthese.
  const SAMPLE_URLS = { chomp: ['sfx/chomp.mp3', 0.5] };
  const samples = {};
  function loadSamples() {
    for (const [k, [u]] of Object.entries(SAMPLE_URLS)) {
      if (samples[k]) continue;
      samples[k] = 'loading';
      fetch(u).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => ac.decodeAudioData(b)).then(buf => { samples[k] = buf; }).catch(() => { delete samples[k]; });
    }
  }
  function playSample(name, pan) {
    const s = ac.createBufferSource(), g = ac.createGain();
    s.buffer = samples[name]; s.playbackRate.value = 0.95 + Math.random() * 0.1;   // kleine Tonhöhen-Variation gegen Wiederholung
    g.gain.value = SAMPLE_URLS[name][1]; s.connect(g);
    if (pan != null && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(sfxBus); } else g.connect(sfxBus);
    s.start(ac.currentTime + 0.01);
  }
  const LAUT = { toastwurf: 1.9, knusper: 0.8, flitz: 1.7, schirm: 1.6, fiesAus: 2, fiesHuh: 1.2, spuck: 1.3, platsch: 1.5, kombo0: 1.4, kombo1: 1.4, kombo2: 1.4, kombo3: 1.4, kombo4: 1.4, kombo5: 1.4, hopp: 1.2, thunder: 0.7, stampf: 0.8, bruell: 0.8 };
  // Melodische Effekte bleiben gestimmt, alles andere klingt jedes Mal ein bisschen anders
  const TONAL = /^(fanfare|solve|kruemel|goldtoast|achieve|hearts|bake|chapter|crystal|sign|party|ton|dn|lala|hummel|draft|rainbow|grail|riff|airguitar|vsieg|vtot|befreit|fiesNett|kombo|rausch|bossSieg|coin|pick|shelf|bad|miss)/;
  function sfx(name, pan) {
    if (ac) {
      if (!retro && samples[name] instanceof AudioBuffer) playSample(name, pan);
      else { const f = SFX[name]; if (f) { jit = TONAL.test(name) || retro ? 1 : 0.94 + Math.random() * 0.12; vel = LAUT[name] || 1; try { panned(pan, () => f(ac.currentTime + 0.01)); } finally { jit = vel = 1; } } }
    }
    listeners.forEach(fn => fn(name));
  }
  function onSfx(fn) { listeners.push(fn); }

  // Plapperstimme: kurze Silben-Töne pro Figur (wenn keine Sprachausgabe aktiv ist)
  // Silbe = Sägezahn in Stimmlage durch zwei Bandpässe auf den Formanten eines zufälligen Vokals (a, e, i, o, u)
  const VOWELS = [[800, 1250], [450, 1900], [320, 2300], [520, 920], [360, 780]];
  function blip(v, pan) {
    const vi = Math.floor(Math.random() * VOWELS.length);   // der Vokal steuert auch die Mundform (engine.js)
    if (!ac || !v) return vi;
    const t = ac.currentTime + 0.005, f = (v.blip || 220) * (0.88 + Math.random() * 0.28);
    if (retro) {   // Klassik-Modus: altes Soundkarten-Piepsen
      panned(pan, () => { osc(v.wave || 'square', f, t, 0.065, 0.032, sfxBus, { lp: 1900, decay: true, attack: 0.004 }); });
      return vi;
    }
    const dur = 0.075 + Math.random() * 0.05, [f1, f2] = VOWELS[vi], k = v.formant || 1;
    panned(pan, () => {
      const src = ac.createOscillator(), g = ac.createGain();
      src.type = 'sawtooth'; src.frequency.setValueAtTime(f, t); src.frequency.linearRampToValueAtTime(f * (0.9 + Math.random() * 0.2), t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3 / k, t + 0.014); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      for (const [ff, q, lv] of [[f1 * k, 6, 1], [f2 * k, 10, 0.7]]) {
        const bp = ac.createBiquadFilter(), bg = ac.createGain(); bp.type = 'bandpass'; bp.frequency.value = ff; bp.Q.value = q; bg.gain.value = lv;
        src.connect(bp); bp.connect(bg); bg.connect(g);
      }
      g.connect(sfxBus); src.start(t); src.stop(t + dur + 0.02);
    });
    return vi;
  }
  // Schritte je nach Untergrund
  const STEP = { wood: { f: 900, q: 1.2, v: 0.1 }, tile: { f: 2400, q: 2, v: 0.07 }, grass: { f: 3800, q: 0.7, v: 0.045, type: 'highpass' }, marble: { f: 3000, q: 3, v: 0.06 }, carpet: { f: 380, q: 0.8, v: 0.06 } };
  // Schritt je nach Boden, Gewicht und Gangart: thud = schwere Stiefel, click = Absätze, scuff = Schlurfen, squish = Tentakel
  let tapp = 0;
  function step(kind, pan, weight = 1, wet, style) {
    if (!ac) return;
    if (!retro && !lite) { tapp++; const h = cur && THEMES[cur] ? harmonie(THEMES[cur]) : null, c = h && h.out[Math.floor((ac.currentTime - loopT0) / (60 / THEMES[cur].bpm)) % h.len]; let m = c && c.g != null ? c.g : 48; while (m > 59) m -= 12; while (m < 48) m += 12; panned(pan, () => osc('triangle', 440 * Math.pow(2, (m + (tapp % 2 ? 7 : 0) - 69) / 12), ac.currentTime + 0.005, 0.1, 0.028, sfxBus, { decay: true, attack: 0.002 })); }   // Schleichschritte zupfen im Akkord der Musik mit
    const s = STEP[kind] || STEP.wood, k = Math.max(0.6, Math.min(1.6, weight)), t = ac.currentTime + 0.005, hard = kind !== 'grass' && kind !== 'carpet';
    panned(pan, () => {
      if (style === 'thud') { osc('sine', 62, t, 0.13, 0.08 * k, sfxBus, { f2: 36, decay: true }); nz(t, 0.09, s.v * 0.8, sfxBus, { type: 'lowpass', f: 420 }); if (Math.random() < 0.3) osc('sawtooth', 160 + Math.random() * 60, t + 0.04, 0.09, 0.008, sfxBus, { lp: 700, q: 6, decay: true }); }
      else if (style === 'click' && hard) { osc('triangle', 2500 + Math.random() * 400, t, 0.025, 0.035, sfxBus, { decay: true }); nz(t, 0.02, s.v * 0.6, sfxBus, { type: 'highpass', f: 4000 }); }
      else if (style === 'scuff') nz(t + 0.045, 0.1, s.v * 0.35, sfxBus, { type: 'bandpass', f: s.f * 1.5, q: 0.6, attack: 0.03 });
      else if (style === 'squish') { nz(t, 0.12, 0.07, sfxBus, { type: 'lowpass', f: 700, f2: 300 }); osc('sine', 180, t, 0.08, 0.03, sfxBus, { f2: 90, decay: true }); return; }
      nz(ac.currentTime + 0.005, 0.06, s.v * (0.75 + 0.3 * k), sfxBus, { type: s.type || 'bandpass', f: s.f * (0.9 + Math.random() * 0.2) / k, q: s.q });
      if (k > 1.15) osc('sine', 70, ac.currentTime + 0.005, 0.08, 0.05 * k, sfxBus, { f2: 45, decay: true });   // schwere Schritte wummern
      if (wet) nz(ac.currentTime + 0.012, 0.1, s.v * 0.7, sfxBus, { type: 'highpass', f: 2400 + Math.random() * 1000 });   // nasse Schritte platschen
    });
  }

  // Kurzes Erkennungsmotiv, wenn ein Gespräch mit einer Figur beginnt
  const STING = {
    drfred: ['bell', 'C5:0.25 E5:0.25 G5:0.25 C6:0.5'], green: ['xylo', 'E5:0.25 G5:0.25 B5:0.25 G5:0.25 E6:0.5'], gertrude: ['harp', 'G4:0.5 B4:0.5 D5:1'],
    hancock: ['fagott', 'D4:0.5 G4:0.5 B4:1'], wache: ['tuba', 'G2:0.5 D2:1'], lila: ['wah', 'C4:0.5 B3:0.5 Bb3:0.5 A3:1'],
    // Erkennungsmotive der drei Helden beim Figurenwechsel
    bernard: ['epiano', 'C5:0.25 E5:0.25 G5:0.25 B5:0.25 C6:0.5'], hoagie: ['guitar', 'E3:0.25 E3:0.25 G3:0.25 A3:0.75'], laverne: ['bell', 'A4:0.25 C5:0.25 E5:0.25 G#5:0.75'],
  };
  function sting(id) {
    const s = STING[id]; if (!ac || !s) return;
    const lg = ac.createGain(); lg.gain.value = 0.9; lg.connect(musicBus);
    let t = ac.currentTime + 0.05; const spb = 0.42;
    for (const e of parse(s[1]).ev) inst(s[0], e.n, t + e.b * spb, e.len * spb, lg);
    later(() => { try { lg.disconnect(); } catch (e) { /* ok */ } }, 4);
  }
  // kurzes Motiv der Epoche, wenn ein Raum zum ersten Mal betreten wird (Gegenwart E-Piano, 1776 Harfe, Zukunft Glocken)
  const MOTIF = { present: ['wah', 'C4:0.25 G4:0.25 F#4:0.25 G4:0.6'], past: ['harp', 'G4:0.25 B4:0.25 D5:0.25 G5:0.5'], future: ['theremin', 'A4:0.4 E5:0.4 C#5:0.9'] };
  function motif(era) {
    const m = MOTIF[era]; if (!ac || !m || !musicOn) return;
    const lg = ac.createGain(); lg.gain.value = 0.7; lg.connect(musicBus);
    const t = ac.currentTime + 0.12, spb = 0.36;
    for (const e of parse(m[1]).ev) inst(m[0], e.n, t + e.b * spb, e.len * spb, lg);
    later(() => { try { lg.disconnect(); } catch (e) { /* ok */ } }, 3);
  }
  function muffle(on) {
    if (muffled === on) return; muffled = on;
    if (muffleF) muffleF.frequency.setTargetAtTime(on ? 650 : 20000, ac.currentTime, on ? 0.08 : 0.15);
  }
  // Fortschritt 0..1: schaltet zusätzliche Musik-Ebenen dazu (wirkt ab dem nächsten Loop-Durchlauf)
  function setIntensity(k) { intensity = Math.max(0, Math.min(1, k || 0)); }

  // Liefert den Spielton als MediaStream (z. B. für Trailer-Aufnahmen per MediaRecorder)
  function captureStream() {
    init(); if (!ac || !ac.createMediaStreamDestination) return null;
    const d = ac.createMediaStreamDestination(); master.connect(d); return d.stream;
  }

  // Retro-Klang umschalten: aktueller Loop wird sofort neu im passenden Stil gestartet
  function setRetro(on) {
    if (retro === on) return;
    retro = on;
    // Chiptunes klingen trocken am besten: Musik-Hall nur im HD-Modus
    if (ac && musicSend) musicSend.gain.setTargetAtTime(retro ? 0 : 0.06, ac.currentTime, 0.1);
    if (ac && cur) {
      const c = cur;
      // Stilwechsel: alter Loop endet sofort – sonst überlagern sich zwei Versionen desselben Stücks
      for (const l of loops) { try { l.g.disconnect(); } catch (e) { /* schon getrennt */ } }
      loops = [];
      cur = c; fadeNext = true;
      scheduleLoop(ac.currentTime + 0.06);
    } else if (ac && !cur && wanted) { const w = wanted; wanted = null; play(w); }   // Sicherheitsnetz: nie ohne Musik dastehen
  }

  // Für Trailer-Aufnahmen: Klang in einen OfflineAudioContext rendern, getaktet über tick()
  function initOffline(ctx) { init(ctx); }

  function setParty(on) { partyOn = !!on; }
  function setLite(on) { lite = on == null ? MOBILE : !!on; if (ac) setReverb(verbWanted[0], verbWanted[1]); }
  return { init, initOffline, tick, play, sfx, motif, setParty, setLite, get lite() { return lite; }, get mobile() { return MOBILE; }, setHero, spectrum, info, onSfx, setMusic, setKampf, get kampf() { return kampf; }, THEMES, parse, setRetro, setReverb, duck, ambience, blip, step, sting, muffle, setIntensity, captureStream, get musicOn() { return musicOn; }, get current() { return cur; }, get songT0() { return songT0; }, note, chart: ROCK_CHART, get ctx() { return ac; }, get out() { return master; } };
})();

// ---------- Sprachausgabe über die Web Speech API ----------
const Voice = (() => {
  const syn = window.speechSynthesis || null;
  let on = false, voice = null, fem = [], mal = [], lang = 'de';
  const LOCALE = { de: 'de-DE', en: 'en-US', fr: 'fr-FR', es: 'es-ES', ja: 'ja-JP', zh: 'zh-CN', ko: 'ko-KR' };
  // Stimmnamen der gängigen Systeme (Edge/Windows, Chrome, macOS/iOS, Android) nach Geschlecht
  // dazu die üblichen Stimmen für Englisch, Französisch, Spanisch, Japanisch, Chinesisch und Koreanisch
  const FEMALE = /katja|amala|seraphina|hedda|anna|petra|helena|ingrid|leni|elke|louisa|tanja|maja|gisela|klarissa|vicki|marlene|sabine|google deutsch|zira|aria|jenny|michelle|ana\b|sonia|libby|hazel|susan|samantha|karen|moira|tessa|denise|julie|hortense|amelie|am[ée]lie|brigitte|coralie|eloise|vivienne|elvira|laura|lucia|helena|paloma|monica|m[oó]nica|paulina|nanami|haruka|ayumi|sayaka|kyoko|aoi|xiaoxiao|xiaoyi|huihui|yaoyao|ting-?ting|mei-?jia|sin-?ji|sunhi|sun-?hi|heami|yuna|google us english|google uk english female|google fran[cç]ais|google 日本語|google 普通话|google 한국|\bfemale\b|weiblich/i;
  const MALE = /conrad|killian|florian|stefan|markus|yannick|martin|jonas|\bjan\b|ralf|bernd|kasper|christoph|hans|david|mark\b|guy\b|ryan|george|eric|daniel|alex\b|tom\b|fred\b|henri|paul\b|claude|thomas|remy|r[ée]my|alvaro|[áa]lvaro|pablo|jorge|diego|keita|ichiro|daichi|kangkang|yunxi|yunyang|yunjian|injoon|hyunsu|google uk english male|google español|\bmale\b|männlich/i;
  const quality = v => (/natural|neural|premium|enhanced|online/i.test(v.name) ? 4 : 0) + (/google/i.test(v.name) ? 2 : 0) + (v.lang.replace('_', '-').toLowerCase() === (LOCALE[lang] || '').toLowerCase() ? 1 : 0) + (v.localService ? 0 : 0.5);
  function best(list) {
    // natürliche Stimmen bevorzugen und nicht mit roboterhaften mischen
    const top = Math.max(...list.map(quality));
    return list.filter(v => quality(v) >= top - 1);
  }
  function pick() {
    if (!syn) return;
    const vs = syn.getVoices().filter(v => v.lang.toLowerCase().startsWith(lang) && (lang !== 'zh' || /cn|hans|zh$/i.test(v.lang) || !/tw|hk/i.test(v.lang))).sort((a, b) => quality(b) - quality(a));
    voice = vs[0] || null;
    fem = vs.length ? best(vs.filter(v => FEMALE.test(v.name) && !MALE.test(v.name))) : [];
    mal = vs.length ? best(vs.filter(v => MALE.test(v.name))) : [];
  }
  if (syn) { pick(); if ('onvoiceschanged' in syn) syn.onvoiceschanged = pick; }
  // Bühnenanweisungen, Großbuchstaben-Schilder und Auslassungen so umbauen, dass sie natürlich klingen
  function clean(t) {
    if (lang !== 'de') return t.replace(/\*([^*]+)\*/g, '$1,').replace(/\.\.\.|…/g, ', ').replace(/\s{2,}/g, ' ').trim();
    return t.replace(/\*([^*]+)\*/g, '$1,').replace(/\.\.\.|…/g, ', ')
      .replace(/\bDr\./g, 'Doktor').replace(/\b([A-ZÄÖÜ])([A-ZÄÖÜ]{2,})\b/g, (m, a, b) => a + b.toLowerCase())
      .replace(/\s*,\s*([,.!?])/g, '$1').replace(/\s{2,}/g, ' ').trim();
  }
  function cast(prof) {
    const tts = prof && prof.tts;
    if (!tts) return { v: voice, pitch: 1, rate: 1.02 };
    const pool = tts.g === 'f' ? fem : mal;
    if (pool.length) return { v: pool[tts.n % pool.length], pitch: tts.pitch, rate: tts.rate };
    // keine passende Stimme installiert: beste Stimme nehmen und die Tonlage leicht anpassen
    return { v: voice, pitch: Math.max(0.6, Math.min(1.5, tts.pitch * (tts.g === 'f' ? 1.2 : 0.85))), rate: tts.rate };
  }
  function speak(text, prof) {
    return new Promise(res => {
      if (!syn || !on) return res();
      try {
        syn.cancel();
        const c = cast(prof), u = new SpeechSynthesisUtterance(clean(text));
        u.lang = c.v ? c.v.lang : LOCALE[lang] || 'de-DE'; if (c.v) u.voice = c.v;
        u.pitch = c.pitch; u.rate = c.rate; u.volume = 1;
        u.onend = () => res(); u.onerror = () => res();
        syn.speak(u);
      } catch (e) { res(); }
    });
  }
  function stop() { try { if (syn) syn.cancel(); } catch (e) { /* ok */ } }
  return {
    get on() { return on; }, set on(v) { on = !!v && !!syn; if (!on) stop(); },
    get available() { return !!syn; }, speak, stop,
    setLang(id) { lang = LOCALE[id] ? id : 'de'; pick(); }, get lang() { return lang; },
    get hasVoice() { return !!voice; },
  };
})();
