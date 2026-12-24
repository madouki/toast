'use strict';
// ============================================================
//  Tentakel-Toast – Story: Figuren, Gegenstände, Rätsel,
//  Dialoge und Zwischensequenzen
// ============================================================

function mkA(id, name, kind, color, h, bw, o = {}) {
  const sp = o.speed || 170;
  return Object.assign({ id, name, kind, color, h, bw, room: null, x: 0, y: 0, dir: 1, visible: true, walking: false, talking: false, phase: 0, seed: Math.random() * 6, speed: sp, baseSpeed: sp, target: null, _res: null }, o);
}

const ACT = {
  bernard: mkA('bernard', 'Bernard', 'bernard', '#8fd6ff', 214, 46, { voice: { pitch: 1.45, rate: 1.08, blip: 310, wave: 'square' }, look: 'Bernard. Genie, Nerd, Hüter des Gut-O-Maten.' }),
  hoagie: mkA('hoagie', 'Hoagie', 'hoagie', '#ffb15a', 186, 72, { voice: { pitch: 0.55, rate: 0.92, blip: 115, wave: 'sawtooth' }, look: 'Hoagie. Roadie, Philosoph, Feinschmecker.' }),
  laverne: mkA('laverne', 'Laverne', 'laverne', '#a6ff8f', 212, 48, { voice: { pitch: 1.7, rate: 1.12, blip: 430, wave: 'triangle' }, look: 'Laverne. Medizinstudentin mit sehr eigenen Interessen.' }),
  drfred: mkA('drfred', 'Dr. Fred', 'drfred', '#ffffff', 172, 58, {
    voice: { pitch: 1.25, rate: 1.3, blip: 250, wave: 'square' },
    look: 'Dr. Fred Edison. Erfinder des Chrono-Klos, des Gut-O-Mats und einer Frisur, die die Schwerkraft ignoriert.',
    refuse: 'Behalt das, Junge. Ich habe schon genug Kram. Ich habe sogar Kram für meinen Kram.',
  }),
  green: mkA('green', 'Grüner Tentakel', 'green', '#9dff7a', 160, 64, {
    voice: { pitch: 1.5, rate: 1.05, blip: 360, wave: 'triangle' }, talkDist: 92,
    look: 'Grüner Tentakel. Der nette Bruder. Träumt von einer Karriere als Rockstar.',
    refuse: 'Danke, aber ich brauche nur Applaus. Und vielleicht ein Mikrofon.',
  }),
  gertrude: mkA('gertrude', 'Gertrude', 'gertrude', '#ffc4e1', 190, 84, {
    voice: { pitch: 1.35, rate: 1.0, blip: 380, wave: 'triangle' }, talkDist: 92,
    look: 'Gertrude Edison. Wirtin, Bäckerin, Ur-Ur-Ur-Ur-Oma von Dr. Fred. Sie sieht sehr viel netter aus als er.',
    refuse: () => fl().brot ? 'Lieb von dir, Junge, aber ich habe alles, was ich brauche.' : 'Wie lieb! Aber was soll ich damit? Für mein Brot brauche ich Zucker!',
  }),
  hancock: mkA('hancock', 'John Hancock', 'hancock', '#c6d4ff', 200, 56, {
    voice: { pitch: 0.8, rate: 0.95, blip: 165, wave: 'square' },
    look: 'John Hancock. Er übt seine Unterschrift. Sie ist schon jetzt größer als ich.',
    refuse: 'Oh, ein Geschenk! Ich unterschreibe es Euch! *kritzel* So. Jetzt ist es wertvoll. Behaltet es.',
  }),
  wache: mkA('wache', 'Tentakel-Wache', 'guard', '#ffb070', 196, 72, {
    voice: { pitch: 0.6, rate: 0.9, blip: 105, wave: 'sawtooth' }, fixedDir: true,
    look: 'Eine Tentakel-Wache mit Helm und Speer. Sie sieht aus, als hätte sie seit vierzig Jahren nicht geschlafen.',
    refuse: 'Bestechung? Nur mit Kaffee. ...Ich meine: Nein! Keine Bestechung!',
  }),
  lila: mkA('lila', 'Lila Tentakel', 'purple', '#e3a6ff', 186, 84, {
    voice: { pitch: 0.45, rate: 0.95, blip: 135, wave: 'sawtooth' }, scaleMul: 1.1, talkDist: 96,
    look: 'Lila Tentakel. Herrscher der Welt, Besitzer zweier Arme, Erfinder der schlechten Laune.',
    refuse: 'Pfui. Bring mir was Knuspriges. Oder knie nieder. Beides wäre okay.',
  }),
};

const START_POS = {
  bernard: { room: 'labor', x: 250, y: 404, dir: 1 },
  hoagie: { room: 'labor', x: 548, y: 398, dir: -1 },
  laverne: { room: 'labor', x: 650, y: 414, dir: -1 },
  drfred: { room: 'labor', x: 340, y: 388, dir: 1 },
  green: { room: 'lobby', x: 380, y: 378, dir: 1 },
  gertrude: { room: 'gasthaus', x: 196, y: 398, dir: 1 },
  hancock: { room: 'gasthaus', x: 706, y: 392, dir: -1 },
  wache: { room: 'vorraum', x: 485, y: 388, dir: 1 },
  lila: { room: 'thron', x: 656, y: 338, dir: -1 },
};
function newState() {
  return {
    cur: 'bernard', flags: { regler: 'bad', beet: 0 }, inv: { bernard: ['rechner'], hoagie: ['sticks'], laverne: ['steth'] },
    looked: {}, talked: {}, stats: { sent: 0, ms: 0 }, progress: 0,
  };
}
const NPCS = ['drfred', 'green', 'gertrude', 'hancock', 'wache', 'lila'];
// Meilensteine für die Fortschrittsanzeige und den "Rätsel gelöst"-Jingle
const MILESTONES = ['kaffee', 'brot', 'tree', 'zelle', 'cellIn', 'breadIn', 'toast', 'fahne', 'kostuem', 'lachkiste', 'guardGone'];
function milestoneDone(m) { const f = fl(); return !!(m === 'breadIn' ? (f.breadIn || f.toast) : f[m]); }
function progress() { return MILESTONES.filter(milestoneDone).length; }
// Kapitel-Titelkarten: erscheinen, sobald ein Meilenstein erreicht ist
const CHAPTERS = {
  brot: 'Das Freundlichkeits-Brot', tree: 'Ein Baum für die Zukunft', zelle: 'Strom aus der Laterne', cellIn: 'Der Gut-O-Mat hat Saft',
  breadIn: 'Brot im Schlitz', toast: 'Der Gut-Toast', kaffee: 'Ein Kaffee zum Mitnehmen', guardGone: 'Der Weg zum Thron',
  fahne: 'Die Ur-Fahne von 1776', kostuem: 'Kostümprobe', lachkiste: 'Luft raus!',
};
// Dr. Fred kommentiert das Gut-O-Mat-Minispiel
const TOAST_LINES = {
  raw: ['Das ist kein Toast, das ist ein warmes Brot mit Hoffnungen.', 'Blass! Wie ein Labor ohne Explosionen.'],
  good: ['Goldbraun! Die Wissenschaft hat gesiegt!', 'Perfekt. Ich nenne ihn: Toast Nummer Eins!', 'Exzellent! Fast so gut wie meine Haare.'],
  burnt: ['Verkohlt! Gut, dass der Feuerlöscher schon kaputt war.', 'Das ist jetzt Kunst. Abstrakte Kohle.'],
};
// Notizbuch im Menü: Meilensteine in Story-Reihenfolge
const NOTES = [
  ['brot', 'Gertrude hat das Freundlichkeits-Brot gebacken.'],
  ['tree', 'Hoagie hat 1776 einen Apfelbaum gepflanzt und gegossen.'],
  ['zelle', 'Laverne hat die Energiezelle aus der Laterne geholt.'],
  ['cellIn', 'Die Energiezelle steckt im Gut-O-Mat.'],
  ['breadIn', 'Das Brot liegt im Gut-O-Mat.'],
  ['toast', 'Der Gut-Toast ist fertig gebacken.'],
  ['kaffee', 'Bernard hat am KAFFEE-O-MAT einen Kaffee gezogen.'],
  ['fahne', 'Gertrude hat im Kaffeerausch ein Tentakel-Kostüm genäht – Hancock hat es zur Nationalfahne erklärt.'],
  ['kostuem', 'Laverne hat die Ur-Fahne im Zukunftsgarten eingeholt: Sie ist ein Tentakel-Kostüm.'],
  ['lachkiste', 'Bernard hat den Clown im Konferenzsaal entlüftet und die Lach-Box geborgen.'],
  ['guardGone', 'Die Wache hat Laverne im Kostüm für Seine Lilaheit gehalten und den Weg zum Thron freigegeben.'],
];
// Nebenbei-Sprüche der NPCs (laufen nicht blockierend, wenn gerade nichts passiert)
const BARKS = {
  drfred: ['Hmm, die Flux-Spule braucht mehr... Flux.', 'Wo habe ich nur meinen Schraubenzieher hingelegt?', 'Der Gut-O-Mat rettet die Welt. Oder macht wenigstens sehr guten Toast.', 'Nicht anfassen! Doch, anfassen. Nein! Doch.', 'Ich spüre eine Erfindung kommen...'],
  green: ['Ba-dum-tss. Ich übe Schlagzeug ohne Schlagzeug.', 'Lalala... nein, das reimt sich nicht.', 'Mein Bruder war früher auch nett. Ehrlich.', 'Wenn ich berühmt bin, schreibe ich ein Lied über euch.', 'Hat jemand Lust auf ein Tentakel-Duett?'],
  gertrude: ['Ein Gasthaus ohne Brot ist wie ein Brot ohne Gasthaus.', 'Alle wollen Freiheit, keiner wischt die Tische.', 'Der Ofen ist heiß, das Herz ist warm.', 'Wer hat schon wieder Schlamm reingetragen?'],
  hancock: ['John... Han... cock. Zu klein. Nochmal.', 'Eines Tages liest man meine Unterschrift vom Mond aus.', 'Mehr Tinte! Größere Feder!', 'Hmm. Vielleicht mit Schnörkel?'],
  wache: ['*gähn*', 'Nicht... einschlafen... nicht...', 'Wer da? Ach, niemand. Wie immer.', 'Vierzig Jahre Dienst. Kein einziger Kaffee.'],
  lila: ['Die Welt gehört mir! Und der Rest auch!', 'Muahaha. Ha. Hm. Das muss ich noch üben.', 'Unterwerfung ist auch nur eine Form von Ordnung.', 'Wer hat meine Statue geputzt? Sie glänzt nicht genug!'],
};
// wer dasselbe Ding zu oft anschaut, bekommt einen genervten Kommentar
const LOOK_AGAIN = {
  bernard: ['Ich habe es mir jetzt dreimal angesehen. Es hat sich nicht verändert. Wissenschaftlich bestätigt.', 'Falls es sich bewegt, sage ich Bescheid.', 'Mein Gedächtnis ist ausgezeichnet. Leider.'],
  hoagie: ['Mann, das hab ich doch schon gesehen.', 'Immer noch dasselbe Ding, Alter.', 'Wenn ich noch länger hingucke, guckt es zurück.'],
  laverne: ['Ich glaube, es fühlt sich langsam beobachtet.', 'Noch einmal und wir sind verlobt.', 'Spannend. Beim vierten Mal sogar noch spannender. Nicht.'],
};
// Spielfigur meldet sich, wenn 40 Sekunden lang nichts passiert
// kleine Zwiegespräche: statt eines einzelnen Nebenbei-Spruchs unterhalten sich ab und zu zwei Figuren im selben Raum
const NPC_CHATS = {
  gasthaus: [
    [['gertrude', 'Herr Hancock, Ihr kleckert schon wieder Tinte auf meinen Tisch.'], ['hancock', 'Das ist keine Kleckserei, Madam. Das ist Geschichte.'], ['gertrude', 'Dann wischt die Geschichte gefälligst selbst weg.']],
    [['hancock', 'Gertrude, wie findet Ihr dieses „J“? Zu bescheiden?'], ['gertrude', 'Es ist größer als meine Küche.'], ['hancock', 'Perfekt.']],
    [['gertrude', 'Noch eine Suppe, Herr Hancock?'], ['hancock', 'Erst nach der Unterschrift. Oder nach zwei.']],
  ],
  labor: [
    [['drfred', 'Bernard! Hast du meinen Flux-Kompensator gesehen?'], ['bernard', 'Meinen Sie den Toaster?'], ['drfred', 'Psst! Nicht so laut, er hört mit.']],
    [['drfred', 'Bernard, halt mal das hier. Und nicht loslassen.'], ['bernard', 'Was passiert, wenn ich loslasse?'], ['drfred', 'Das finden wir dann gemeinsam heraus!']],
  ],
  lobby: [
    [['green', 'Bernard, willst du mein neues Lied hören?'], ['bernard', 'Hab ich eine Wahl?'], ['green', 'Nein! Eins, zwei, drei, vier …']],
    [['green', 'Glaubst du, Tentakel können Gitarre spielen?'], ['bernard', 'Arme hättet ihr ja genug.'], ['green', 'Tentakel, Bernard. Das heißt Tentakel.']],
  ],
  vorraum: [
    [['wache', 'Halt! Wer da?'], ['laverne', 'Niemand. Schlaf ruhig weiter.'], ['wache', 'Okay … zzz …']],
  ],
  thron: [
    [['lila', 'Mensch! Knie nieder vor deinem Herrscher!'], ['laverne', 'Hast du überhaupt Knie?'], ['lila', '… Das tut nichts zur Sache!']],
  ],
};
const IDLE = {
  bernard: ['Wenn ich nur wüsste, was als Nächstes kommt...', 'Ich könnte ja mal auf den Tipp-Knopf drücken.', 'Mein Taschenrechner und ich langweilen uns.', '*räusper* Ich warte.'],
  hoagie: ['Ich mach mal kurz Pause, Mann.', 'Hey, ist hier irgendwo was zu essen?', 'Tsss tsss tsss... Schlagzeug-Solo im Kopf.', 'Joa. Chillen kann ich.', 'Hinter dir! Ein dreiköpfiger Affe! ...Mist, schon weg.'],
  laverne: ['Ich zähle Staubkörner. Bin bei 4711.', 'Ob Pflanzen träumen? Ich frage für eine Freundin.', 'Langweilig. Ich könnte jemanden untersuchen.', 'Hallo? Ist da draußen jemand?'],
};
// Sprachausgabe: Stimmlage pro Figur [Geschlecht der Stimme, Tonhöhe, Tempo]
const TTS = {
  bernard: ['m', 1.15, 1.08], hoagie: ['m', 0.8, 0.94], laverne: ['f', 1.15, 1.1], drfred: ['m', 1.08, 1.2], green: ['m', 1.22, 1.04],
  gertrude: ['f', 0.98, 0.98], hancock: ['m', 0.9, 0.95], wache: ['m', 0.75, 0.9], lila: ['m', 0.72, 0.96],
};
for (const [id, [g, pitch, rate]] of Object.entries(TTS)) ACT[id].voice.tts = { g, pitch, rate, n: Object.keys(TTS).filter(k => TTS[k][0] === g).indexOf(id) };
// Plapperstimme: Formant-Lage pro Figur (kleiner = dunklere, größere Klangfarbe)
for (const [id, k] of Object.entries({ bernard: 1.08, hoagie: 0.84, laverne: 1.18, drfred: 1.0, green: 1.12, gertrude: 1.1, hancock: 0.9, wache: 0.8, lila: 0.78 })) ACT[id].voice.formant = k;
const ACH = [
  { id: 'post', name: 'Klo-Express', desc: 'Den ersten Gegenstand durch die Zeit geschickt.' },
  { id: 'apfel', name: 'Vitamin Kolonie', desc: 'Hoagie hat einen Apfel aus dem Jahr 1776 gegessen.' },
  { id: 'baum', name: 'Gärtner der Geschichte', desc: 'Einen Baum gepflanzt, der 200 Jahre lang wächst.' },
  { id: 'kaffee', name: 'Koffein-Kurier', desc: 'Oma Gertrude mit Kaffee zur Turbo-Näherin gemacht.' },
  { id: 'kostuem', name: 'Kostümprobe', desc: 'Die Wache mit Kostüm und bösem Lachen hereingelegt.' },
  { id: 'clown', name: 'Luft raus', desc: 'Lachi, den aufblasbaren Clown, entlüftet.' },
  { id: 'boese', name: 'Fast superböse', desc: 'Den Gut-O-Mat auf SUPERBÖSE starten wollen.' },
  { id: 'sticks', name: 'Archäologe', desc: 'Hoagies Drumsticks nach 250 Jahren gefunden.' },
  { id: 'rock', name: 'Tentakel-Rock', desc: 'Dem Grünen Tentakel zu seinem ersten Solo verholfen.' },
  { id: 'plausch', name: 'Plaudertasche', desc: 'Mit allen sechs Figuren gesprochen.' },
  { id: 'neugier', name: 'Neugiernase', desc: '25 verschiedene Dinge angeschaut.' },
  { id: 'kristalle', name: 'Kristallklar', desc: 'Alle sechs Chrono-Kristalle eingesammelt.' },
  { id: 'rockstar', name: 'Tentakel-Rockstar', desc: 'Im Minispiel mindestens 80 % der Töne getroffen.' },
  { id: 'toastmeister', name: 'Toast-Meister', desc: 'Im Gut-O-Mat-Minispiel mindestens 400 Punkte geröstet.' },
  { id: 'reise', name: 'Weltenbummler', desc: 'Alle Orte in drei Zeiten besucht.' },
  { id: 'party', name: 'Partytier', desc: 'Den geheimen Code gefunden. Hütchen auf!', secret: true },
  { id: 'tierfreund', name: 'Tierfreund', desc: 'Katze, Huhn und Saugroboter gestreichelt.' },
  { id: 'eier', name: 'Easter-Egg-Jäger', desc: 'Alle Verbeugungen vor den Klassikern entdeckt.', secret: true },
  { id: 'geduld', name: 'Geduldsprobe', desc: 'Alle Leerlauf-Ticks der Helden gesehen.' },
  { id: 'brieffreund', name: 'Brieffreund', desc: 'Drei Nachrichten per Klo-Post bekommen.' },
  { id: 'regenbogen', name: 'Nach dem Regen', desc: 'Den Regenbogen über dem Plumpsklo gesehen.' },
  { id: 'ende', name: 'Weltretter', desc: 'Lila Tentakel mit einem Toast geheilt.' },
];
// Figuren-Steckbriefe (Menü → Extras); NPCs erscheinen erst, wenn man sie angeschaut oder angesprochen hat
const BIOS = {
  bernard: { role: 'Superhirn · Gegenwart', bio: 'Plant alles, sogar Spontaneität. Sein Taschenrechner kann „hELLO“ sagen – mehr Party braucht er nicht.' },
  hoagie: { role: 'Roadie · Jahr 1776', bio: 'Trägt Verstärker wie andere Leute Einkaufstüten. Findet das 18. Jahrhundert erstaunlich entspannt.' },
  laverne: { role: 'Medizinstudentin · Zukunft', bio: 'Untersucht alles, was nicht schnell genug wegläuft. Klettert lieber auf Bäume als auf Karriereleitern.' },
  drfred: { role: 'Erfinder · Gegenwart', bio: 'Baute das Chrono-Klo und den Gut-O-Mat. Seine Frisur ist physikalisch nicht erklärbar.' },
  green: { role: 'Rockstar in spe · Gegenwart', bio: 'Der nette Tentakel. Probt Schlagzeug ohne Schlagzeug und Lieder ohne Reime.' },
  gertrude: { role: 'Wirtin · Jahr 1776', bio: 'Backt das beste Brot der Kolonien – wenn jemand Zucker bringt. Ur-Ur-Ur-Ur-Oma von Dr. Fred.' },
  hancock: { role: 'Gründervater · Jahr 1776', bio: 'Übt seine Unterschrift, bis man sie vom Mond aus lesen kann. Verbraucht dabei Federn im Akkord.' },
  wache: { role: 'Palastwache · Zukunft', bio: 'Bewacht seit vierzig Jahren den Thronsaal. Ohne Pause. Ohne Kaffee. Größter Wunsch: Feierabend.' },
  lila: { role: 'Herrscher der Welt · Zukunft', bio: 'Bekam durch einen sehr ungesunden Schluck Arme und schlechte Laune. Schwäche: alles Knusprige.' },
};
// Tierische Mitbewohner: laufen herum, reagieren auf die Figuren – keine Rätsel, nur Leben und Gags
const CRITTERS = {
  katze: { name: 'Katze Mozzarella', room: 'lobby', kind: 'cat', speed: 60, h: 34, w: 46, sound: 'meow', idles: ['sleep', 'groom', 'sit'] },
  huhn: { name: 'Huhn Henriette', room: 'garten1776', kind: 'hen', speed: 48, h: 40, w: 36, sound: 'cluck', idles: ['peck', 'peck', 'sit'] },
  saugbot: { name: 'Saugroboter Staubi 3000', room: 'vorraum', kind: 'bot', speed: 75, h: 18, w: 42, sound: 'botbeep', idles: ['sit', 'sit'] },
};
// ---------- Klo-Funk: die Helden schicken sich ab und zu kleine Nachrichten durch die Zeit ----------
const KLO_FUNK = [
  ['hoagie', 'bernard', 'Mann, hier gibt’s keinen Kühlschrank. Nur einen Keller. Mit Rüben.'],
  ['hoagie', 'laverne', 'Grüß die Zukunft! Gibt’s da Hoverboards? Sag Ja.'],
  ['hoagie', 'bernard', 'Benjamin Franklin hat mir einen Drachen geliehen. Ich glaub, der will was mit Blitzen machen.'],
  ['hoagie', 'laverne', 'Hier riecht alles nach Pferd. Und nach Geschichte. Hauptsächlich nach Pferd.'],
  ['bernard', 'hoagie', 'Hast du dir die Hände gewaschen, bevor du das Klo benutzt hast? Also … das andere Klo?'],
  ['bernard', 'laverne', 'Bitte nichts Lebendiges durchs Klo schicken. Dr. Fred bekommt sonst wieder Ideen.'],
  ['bernard', 'hoagie', 'Hier ist alles normal. Dr. Fred redet mit seinem Toaster. Also: normal.'],
  ['bernard', 'laverne', 'Die Lobby-Katze schaut mich schon wieder so an. Ich glaube, sie weiß Dinge.'],
  ['laverne', 'bernard', 'Mir ist langweilig. Darf ich die Wache sezieren? Nur ein bisschen?'],
  ['laverne', 'hoagie', 'In der Zukunft gibt es keine Rüben mehr. Ich hab nachgesehen. Gern geschehen.'],
  ['laverne', 'bernard', 'Ich hab einen Tentakel gefragt, ob er Knochen hat. Er war beleidigt.'],
  ['laverne', 'hoagie', 'Schick mir mal was aus 1776. Etwas Altes. Etwas Klebriges.'],
];
// kurze Reaktion des Empfängers, nachdem die Klo-Post eingeblendet wurde
const FUNK_REPLY = {
  bernard: ['Klo-Post. Die zuverlässigste Post der Welt.', 'Notiert. Und gleich desinfiziert.', 'Ich antworte später. Vielleicht in 200 Jahren.'],
  hoagie: ['Ha! Guter Witz, Alter.', 'Ich schreib zurück. Mit Feder. Dauert.', 'Klo-Post. Rock’n’Roll.'],
  laverne: ['Hihi. Die heb ich mir auf.', 'Ich antworte mit einem Bild. Von einem Käfer.', 'Post! Für mich!'],
};
// Sommerregen im Garten von 1776: Spruch beim Schauer und beim Regenbogen danach
const SHOWER_BARKS = {
  wet: ['Regen! Und kein Schirm in Sicht.', 'Gratis-Dusche. Wird auch Zeit.', 'Hey, meine Kappe wird nass!'],
  bow: ['Ein Regenbogen! Und am Ende steht … das Plumpsklo. Typisch.', 'Whoa. Sieht aus wie ein Albumcover.'],
};
// Laverne kommentiert den Zukunftsregen (höchstens alle anderthalb Minuten)
const FUTURE_RAIN_BARKS = {
  wet: ['Regen! Die Glühwürmchen verstecken sich schon wieder.', 'Ob der Regen hier auch lila ist? … Nein. Schade.'],
  dry: ['Regen vorbei. Die Glühwürmchen trauen sich wieder raus.', 'Schon aufgehört? Ich hatte mich gerade dran gewöhnt.'],
};
// Hologramm-Werbung über dem Turm im Zukunftsgarten
const HOLO_ADS = ['Huldigt Lila!', 'Lila-Cola – lilaer geht’s nicht', 'Toast? Verboten!', 'Klo 3000: schneller als die Zeit'];
// ---------- Easter Eggs: Verbeugungen vor Maniac Mansion, Zak McKracken, Indiana Jones, Loom, Monkey Island und Star Wars ----------
const EGGS = {
  mumie: { name: 'Cousin Ted', kind: 'mummy', room: 'labor', x: 682, y: 340, w: 56, h: 176, walk: [612, 396], dv: 'look',
    look: ['Cousin Ted, die Familienmumie. Dr. Fred sagt, er „hängt hier nur so rum“.', 'Eine Mumie im Sarkophag. An den Ellbogen sind die Binden schon ziemlich durchgescheuert.'],
    talk: ['Hallo, Ted. ... Er ist der beste Zuhörer im ganzen Haus.', 'Ted, blinzel einmal für Ja. ... Hat er gerade geblinzelt?!'],
    use: ['Ich wickle ihn nicht aus. Unter so vielen Binden ist garantiert nichts Gutes.'],
    pick: ['Ich schleppe doch keinen toten Cousin durchs Haus. Nicht schon wieder.'],
    push: ['Ich schubs Ted nicht. Der ist älter als ich. Viel, viel älter.'] },
  hamster: { name: 'Onkel Eds Hamster', kind: 'hamster', room: 'labor', x: 186, y: 362, w: 66, h: 62, walk: [186, 404], dv: 'look',
    look: ['Onkel Eds Hamster. Am Käfig klebt ein Zettel: „NICHT in die Mikrowelle! – Ed“.', 'Er rennt in seinem Laufrad. Er hat ein Ziel. Nur weiß keiner, welches.'],
    use: async p => { G.eggFx.hamster = G.t; Sound.sfx('wheel', panX(EGGS.hamster.x)); await say(p, 'Ich geb ihm einen Krümel. Jetzt rennt er doppelt so schnell. Zucker ist eine Droge.'); },
    talk: ['Hallo, Kleiner. ... Er rennt einfach weiter. Respekt.'],
    pick: ['Nein. Ich weiß genau, wie Geschichten mit Hamstern in diesem Haus enden.'],
    give: 'Er nimmt nur Krümel. Und Rache, falls man ihm zu nahe kommt.' },
  saber: { name: 'Lichtschwert-Prototyp', kind: 'saber', room: 'labor', x: 344, y: 334, w: 24, h: 48, walk: [330, 392], dv: 'use',
    look: ['Ein Griff mit der Aufschrift „Lichtschwert, Prototyp 3 – nicht in Richtung Gesicht halten“. Dr. Fred bastelt wohl an Lampen.'],
    use: async p => {
      const a = me(); a.pose = { kind: 'saber', t0: G.t, dur: 2600, puff: 0 }; G.saber = { id: p, t0: G.t, dur: 2600 };
      Sound.sfx('saberon', panX(a.x)); await wait(900); Sound.sfx('saberswing', panX(a.x)); await wait(500); Sound.sfx('saberswing', panX(a.x)); await wait(800);
      Sound.sfx('saberoff', panX(a.x)); G.saber.off = G.t; await wait(400); G.saber = null; a.pose = null;
      await say(p, 'Ich hab da ein ganz mieses Gefühl bei der Sache.');
    },
    pick: ['Lieber nicht einstecken. Sonst schneid ich mir noch ein Loch in die Hosentasche.'],
    push: ['Ich stups es an. Es summt kurz beleidigt.'] },
  chuck: { name: 'Chuck, die Topfpflanze', kind: 'chuck', room: 'lobby', x: 246, y: 242, w: 32, h: 54, walk: [246, 398], dv: 'look',
    look: ['Eine Topfpflanze. Auf dem Schild steht „Chuck“. Ich hab das Gefühl, wir sind uns schon mal begegnet.', 'Chuck sieht gesünder aus als in seinen alten Tagen.'],
    talk: ['Hallo, Chuck. ... Chuck sagt nichts. Chuck sagt nie was.'],
    use: ['Ich gieße Chuck mit dem Rest aus meiner Tasse. Er wirkt jetzt irgendwie koffeiniert.'],
    pick: ['Chuck bleibt hier. Er hat Wurzeln geschlagen. Wortwörtlich.'] },
  ed: { name: 'Onkel Ed', kind: 'ed', room: 'lobby', x: 928, y: 300, w: 44, h: 190, walk: [870, 392], dv: 'talk', when: () => edPeek(G.t) > 0.6,
    look: ['Onkel Ed lugt aus der Bürotür. Er bewacht sein Päckchen. Und seinen Hamster.', 'Onkel Ed. Er grüßt nie. Er späht nur.'],
    talk: async p => { Sound.sfx('psst', panX(EGGS.ed.x)); await say(p, pick(['Onkel Ed flüstert: „Hast du mein Päckchen gesehen? Ich warte seit Jahren auf dieses Päckchen!“', 'Onkel Ed zischt: „Finger weg von meinem Hamster!“ – und schon ist er wieder weg.'])); },
    use: ['Ich winke Onkel Ed. Er zieht sich hinter den Türrahmen zurück. Sehr langsam.'] },
  grail: { name: 'Holzbecher', kind: 'grail', room: 'gasthaus', x: 226, y: 192, w: 20, h: 22, walk: [226, 400], dv: 'look',
    look: ['Ein schlichter Holzbecher. Sieht aus wie der Becher eines Zimmermanns. Ich würde weise wählen – den hier.', 'Zwischen all dem Zinn ist der unscheinbare Holzbecher irgendwie der spannendste.'],
    use: async p => { act(p, 'eat', 1400); Sound.sfx('slurp'); G.eggFx.grail = G.t; await wait(900); Sound.sfx('grail'); const a = me(); puff(a.x, a.y - 120, '#ffe066', 8, { vy: -30, r: 2.4, spread: 30 }); await say(p, 'Ein Schluck Wasser – und ich fühl mich zehn Jahre jünger! Okay. Zehn Minuten.'); },
    pick: ['Den lass ich hier. Ich hab das Gefühl, der darf über eine bestimmte Linie nicht hinaus.'] },
  grog: { name: 'Krug Grog', kind: 'grog', room: 'gasthaus', x: 404, y: 290, w: 28, h: 34, walk: [404, 400], dv: 'look',
    look: ['Ein Krug Grog. Laut Etikett: Rum, Batteriesäure und Dinge, über die man besser nicht redet.', 'Der Grog frisst sich schon langsam durch den Krugboden. Starkes Zeug.'],
    use: async p => { Sound.sfx('grog', panX(EGGS.grog.x)); await say(p, 'Ich riech nur kurz dran ... Meine Augenbrauen sind weg. Mann.'); },
    pick: ['Den nehm ich nicht mit. Der Krug hält höchstens noch fünf Minuten.'] },
  chicken: { name: 'Gummihuhn mit Rolle', kind: 'chicken', room: 'gasthaus', x: 812, y: 128, w: 36, h: 108, walk: [800, 400], dv: 'use',
    look: ['Ein Gummihuhn mit einer Umlenkrolle in der Mitte. Wofür braucht man so was bloß?', 'Das Gummihuhn baumelt am Balken. Es sieht aus, als wäre es für eine Seilbahn gebaut.'],
    use: async p => { G.eggFx.chicken = G.t; Sound.sfx('rubber', panX(EGGS.chicken.x)); await wait(500); await say(p, 'Quiiietsch! Okay. Das war das beste Geräusch des ganzen Tages.'); },
    talk: ['Hey, Huhn. ... Es quietscht nicht mal zurück.'],
    pick: ['Ich lass es hängen. Ich hab das Gefühl, es gehört in eine ganz andere Geschichte. Eine mit Piraten.'] },
  distaff: { name: 'Spinnrocken', kind: 'distaff', room: 'gasthaus', x: 370, y: 340, w: 28, h: 142, walk: [370, 400], dv: 'use',
    look: ['Ein Spinnrocken. Wer darauf vier Töne spielt, kann angeblich die Welt neu verweben. Oder wenigstens Socken.'],
    use: async p => { G.eggFx.draft = G.t; Sound.sfx('draft', panX(EGGS.distaff.x)); await wait(1700); G.eggFx.swan = G.t; Sound.sfx('swan'); await wait(1200); await say(p, 'Vier Töne – und quer durchs Gasthaus fliegt ein Schwan. Mann. Das war echt magisch.'); },
    pick: ['Der bleibt hier. Ich kann nicht mal stricken.'] },
  squirrel: { name: 'Zweiköpfiges Eichhörnchen', kind: 'squirrel', room: 'garten1776', x: 655, y: 232, w: 34, h: 38, walk: [655, 404], dv: 'look',
    look: ['Ein Eichhörnchen mit zwei Köpfen. Beide gucken mich an, als hätte ich ihre Nüsse geklaut.', 'Die zwei Köpfe streiten sich gerade, wer die Eichel halten darf.'],
    talk: ['Hallo? – „Hallo!“ – „Nein, ICH zuerst!“ – Die beiden Köpfe streiten sich.'],
    use: async p => { G.eggFx.squirrel = G.t; Sound.sfx('chatter', panX(EGGS.squirrel.x)); await say(p, 'Ich biete ihm eine Nuss an. Beide Köpfe greifen zu. Jetzt gibt’s Streit.'); },
    pick: ['Mit zwei Köpfen beißt es auch doppelt. Lieber nicht.'] },
  idol: { name: 'Goldenes Götzenbild', kind: 'idol', room: 'vorraum', x: 895, y: 352, w: 46, h: 90, walk: [835, 396], dv: 'look',
    look: ['Ein goldenes Götzenbild auf einem Steinsockel. Es lächelt mich an. Das gefällt mir nicht.', 'Unter dem Sockel sind Druckplatten. Wer das Ding anhebt, sollte schnell rennen können.'],
    pick: async p => { G.eggFx.idol = G.t; Sound.sfx('boulder'); shake(1600, 4); rumble(800, 0.8, 0.4); await wait(700); await say(p, 'Ich heb es nur ein winziges bisschen an ... Es grollt! Ich stell es sofort wieder hin.'); },
    use: ['Ich könnte es gegen einen Sack Sand tauschen. Hab nur gerade keinen dabei.'] },
};
const CRITTER_LINES = {
  katze: {
    look: ['Die Lobby-Katze Mozzarella. Sie gehört niemandem. Alle gehören ihr.', 'Eine Katze. Statistisch schläft sie 16 Stunden am Tag. In den anderen acht plant sie etwas.'],
    talk: ['Miez, miez? ...Sie ignoriert mich mit beeindruckender Professionalität.', 'Ich: „Hallo, Katze.“ Katze: „...“ Gutes Gespräch.'],
    use: ['*streichel* Sie schnurrt! Ich glaube, ich bin gerade ein Level aufgestiegen.', 'Sie lässt sich kraulen. Genau drei Sekunden lang. Dann ist Schluss.'],
    pick: ['Ich hebe keine Katzen hoch. Katzen heben mich hoch. Emotional.'],
    push: ['Eine Katze schubsen? So endet man als Kratzbaum.'],
    give: { zucker: 'Katzen mögen keinen Zucker. Katzen mögen Rache.', any: 'Sie schnuppert daran und schaut mich zutiefst enttäuscht an.' },
  },
  huhn: {
    look: ['Ein Huhn. Es pickt. Es guckt. Es pickt wieder. Ein Leben voller Klarheit.', 'Henriette, das Huhn von Oma Gertrude. Sie hat mehr Würde als der halbe Kontinentalkongress.'],
    talk: ['Bok? ...Bok bok. Mann, ich glaube, wir verstehen uns.', 'Ey, Huhn. Was geht? ...Picken. Verstehe.'],
    use: ['Ich streichle das Huhn. Es lässt es zu. Wir sind jetzt Freunde fürs Leben.', 'Das Gefieder ist total weich. Wie ein Kissen, das einen bewertet.'],
    pick: ['Ich versuche, das Huhn zu fangen. Das Huhn gewinnt.'],
    push: ['Ein Huhn schubsen? Nicht im Jahr 1776. Nicht in irgendeinem Jahr.'],
    give: { apfel: 'Henriette pickt am Apfel. Gutes Huhn. Gesundes Huhn.', butzen: 'Henriette beäugt den Butzen. Den brauche ich noch, Federvieh!', brot: 'Nix da, das ist Omas Freundlichkeits-Brot. Schnabel weg.', any: 'Henriette pickt einmal dagegen und verliert das Interesse. Harte Kritikerin.' },
  },
  saugbot: {
    look: ['Ein Saugroboter mit Tentakel-Logo. Er saugt seit Jahren denselben Fleck. Hingabe.', 'Staubi 3000. Laut Aufkleber „der Stolz der Tentakel-Haushaltsflotte“.'],
    talk: ['BIEP. STAUB ERKANNT. STAUB GEHASST. ...Charmant.', 'Ich frage ihn, wie es ihm geht. Er antwortet mit einem dreistimmigen Piepen. Klingt nach „gut“.'],
    use: ['*tätschel* Er piept zufrieden und fährt eine Ehrenrunde.'],
    pick: ['Er ist schwerer, als er aussieht. Und er saugt nach meinen Schnürsenkeln.'],
    push: ['Ich schubse ihn an. Er nimmt es persönlich und fährt beleidigt gegen die Wand.'],
    give: { any: 'Er saugt kurz daran und spuckt es wieder aus. Ein Feinschmecker.' },
  },
};
// Party-Modus: die NPCs feiern mit
const PARTY_BARKS = {
  drfred: ['Eine Party? In MEINEM Labor? ...Großartig!', 'Konfetti! Ich muss das unbedingt analysieren.'],
  green: ['Endlich Publikum! Eins, zwei, drei, vier!', 'Party! Ich hab sogar einen Hut. Und kein Schlagzeug.'],
  gertrude: ['Wer hat hier Konfetti verstreut? Ach, egal – Tanz!', 'So ein Fest hatten wir nicht mehr seit der Teesteuer.'],
  hancock: ['Ich unterschreibe euch jedes Partyhütchen!', 'Eine Feier! Darauf setze ich meinen Namen. Groß.'],
  wache: ['Party? Im Dienst? ...Na gut, ein Tänzchen.', '*gähn* Selbst das Konfetti ist wacher als ich.'],
  lila: ['Wer hat diese Fröhlichkeit genehmigt?!', 'Muahaha! Eine Party! ...Ich meine: Verboten! ...Hut ab.'],
};

const byChar = m => () => m[curId()] || m.bernard;
const ITEMS = {
  rechner: { name: 'Taschenrechner', look: 'Mein Taschenrechner. Wenn man 0.7734 eintippt und ihn umdreht, steht da "hELLO". Ich bin ein Partylöwe.' },
  muenze: { name: 'Münze', look: 'Ein Vierteldollar. Damit bin ich praktisch reich.' },
  kaffee: { name: 'Kaffee', look: 'KAFFEE-O-MAT Extra Stark. Auf dem Becher steht: "Wirkung garantiert in 3 Sekunden." Er blubbert. Kaffee sollte nicht blubbern.' },
  zucker: { name: 'Würfelzucker', look: byChar({ bernard: 'Sechs Zuckerwürfel. Perfekt geometrisch. So mag ich das.', hoagie: 'Zuckerwürfel aus der Zukunft! Oma Gertrude wird ausflippen.', laverne: 'Zucker. Nicht mein Ding. Ich bin von Natur aus aufgedreht.' }) },
  sticks: { name: 'Drumsticks', look: 'Meine Glücks-Drumsticks. Die haben drei Tourneen überlebt. Und einen Bassisten.' },
  altsticks: { name: 'Uralte Drumsticks', look: 'Hoagies Drumsticks. 250 Jahre lang in der Standuhr gelegen. Sie riechen nach Geschichte. Und nach Motte.' },
  apfel: { name: 'Apfel', alone: true, look: 'Ein knackiger Kolonial-Apfel. Ohne Spritzmittel, ohne Aufkleber, ohne Plan.' },
  butzen: { name: 'Apfelbutzen', look: 'Was vom Apfel übrig ist. Die Kerne sind noch drin. Irgendwie traurig. Irgendwie hoffnungsvoll.' },
  schaufel: { name: 'Schaufel', look: 'Eine Schaufel. Für Löcher. Und für Leute, die Löcher brauchen.' },
  eimer: { name: 'Eimer', look: 'Ein leerer Holzeimer.' },
  wasser: { name: 'Eimer mit Wasser', look: 'Ein Eimer voll frischem Brunnenwasser. Mit einer Note von Frosch.', nosend: 'Wasser ins Klo kippen? Das ist dann einfach... spülen.' },
  brot: { name: 'Freundlichkeits-Brot', look: byChar({ hoagie: 'Gertrudes Freundlichkeits-Brot. Es riecht nach Umarmung. Ich darf es nicht essen. Ich darf es nicht essen.', bernard: 'Gertrudes Freundlichkeits-Brot, frisch aus dem Jahr 1776. Es ist noch warm. Wissenschaftlich unerklärlich.', laverne: 'Ein Brot aus der Vergangenheit. Es lächelt mich an. Glaube ich.' }) },
  steth: { name: 'Stethoskop', look: 'Mein Stethoskop. Aus der Uni mitgehen lassen. Für die Wissenschaft.' },
  zelle: { name: 'Energiezelle', look: 'Eine Tentakel-Energiezelle. Sie summt, leuchtet und ist ein bisschen warm. Wie ein Haustier.' },
  lapfel: { name: 'Zukunfts-Apfel', alone: true, look: 'Ein Apfel von Hoagies Baum. 200 Jahre alt und trotzdem knackig.' },
  toast: { name: 'Gut-Toast', look: 'Der Gut-Toast. Warm, knusprig, und er sieht einen irgendwie freundlich an.' },
  schnittmuster: { name: 'Kostüm-Schnittmuster', look: byChar({ laverne: 'Die Rückseite des Plakats: „Werde ein Tentakel! – Bürger-Kostüm zum Selbernähen, Größe M (Mensch)“. Ich kann nicht nähen. Ich kann nur auftrennen.', hoagie: 'Ein Schnittmuster für ein Tentakel-Kostüm. Aus der Zukunft. Riecht nach Schleim. Oma Gertrude kann bestimmt nähen.', bernard: 'Ein Bastelbogen: „Werde ein Tentakel!“ Mit Schnittlinien und Augenlöchern. Ich bin eher der Typ „Werde ein Taschenrechner“.' }) },
  schere: { name: 'Schneiderschere', look: byChar({ hoagie: 'Oma Gertrudes Schneiderschere. Schwer, scharf und aus echtem Kolonial-Eisen.', bernard: 'Gertrudes Schneiderschere, Baujahr 1776. Scharf genug, um Geschichte zuzuschneiden. Oder Luftballons.', laverne: 'Eine Schere. Ich muss mich beherrschen, nichts aufzuschneiden.' }) },
  lachkiste: { name: 'Lach-Box', look: 'Die Lach-Box aus Lachis Bauch. Schalter: KICHERN – LACHEN – BÖSES LACHEN. Er klemmt auf BÖSES LACHEN.' },
  kostuem: { name: 'Tentakel-Kostüm', look: 'Gertrudes Tentakel-Kostüm aus Fahnenstoff: rot-weiß gestreift, oben blau mit Sternen, zwei Augenlöcher. Am Saum hat Hancock unterschrieben. Riesig.', nosend: 'Das Kostüm passt nur mir. Hoagie würde es sprengen, und Bernard würde darin verschwinden.' },
};

const KLO_NEEDED = {
  bernard: 'Dafür muss ich ins Labor, zum Chrono-Klo.',
  hoagie: 'Dafür muss ich raus zum Plumpsklo im Garten.',
  laverne: 'Dafür muss ich zum Chrono-Klo im Garten.',
};
const KLO_SELF = {
  bernard: 'Selbst reingehen? Dr. Fred sagt, es ist nur noch für Gegenstände kalibriert. Und ich habe gesehen, was mit dem letzten Hamster passiert ist.',
  hoagie: 'Da rein? Ohne dass Lila geheilt ist? Nee, Mann. Ich bleibe, bis der Job erledigt ist.',
  laverne: 'Das Klo bringt mich erst zurück, wenn Lila geheilt ist. So lange will ich da nicht drinsitzen.',
};
const SEND_LINES = {
  zucker: to => to === 'hoagie' ? 'Zucker für 1776! Hoagie, verbrauch nicht alles auf einmal.' : 'Zucker durch die Zeit. Zeit-Zucker, sozusagen.',
  kaffee: () => 'Ein Kaffee durchs Klo. Das schreibe ich besser nicht ins Laborbuch.',
  brot: () => 'Mach\'s gut, Brot. Ich werde dich vermissen. Und riechen.',
  zelle: () => 'Strom per Klo-Express. Die Zukunft ist eklig, aber praktisch.',
  toast: to => to === 'laverne' ? 'Flieg, kleiner Toast! Flieg zu Laverne!' : 'Hm. Ob das die richtige Adresse war?',
  muenze: () => 'Ein Vierteldollar quer durch die Zeit. Trinkgeld.',
  schnittmuster: to => to === 'hoagie' ? 'Flieg, Schnittmuster! Hoagie, such jemanden mit Nadel und Faden.' : 'Ein Bastelbogen auf Zeitreise. Hoffentlich knickt er nicht.',
  schere: to => to === 'bernard' ? 'Eine Schere für Bernard. Lauf damit bloß nicht, Mann.' : 'Schere durchs Klo. Hoffentlich schneidet sie kein Loch in die Zeit.',
  lachkiste: to => to === 'laverne' ? 'Eine kichernde Kiste für Laverne. Sie wird sie lieben. Das macht mir Angst.' : 'Eine Lach-Box durch die Kanalisation der Zeit. Klingt nach einem Albtraum.',
};
const FALLBACK = {
  bernard: { pick: ['Das kann ich nicht nehmen.', 'Physikalisch unmöglich. Ich habe es durchgerechnet.'], open: ['Das lässt sich nicht öffnen.'], close: ['Das lässt sich nicht schließen.'], push: ['Es bewegt sich nicht. Die Hebelgesetze sind gegen mich.'], pull: ['Es rührt sich nicht.'], talk: ['Ich rede nicht mit Gegenständen. Zumindest nicht, wenn jemand zuschaut.'], use: ['Das funktioniert so nicht.', 'Das ergibt wissenschaftlich keinen Sinn.'], give: ['Das gebe ich lieber nicht her.'], look: ['Sieht ganz normal aus.'] },
  hoagie: { pick: ['Nee, Mann.', 'Zu schwer. Und ich hab Rücken.'], open: ['Geht nicht auf, Alter.'], close: ['Ist schon zu, Mann.'], push: ['Ich drück und drück... nix.'], pull: ['Bewegt sich nicht. Und ich hab schon Verstärker geschleppt!'], talk: ['Hey... du. Hallo? Nee, redet nicht.'], use: ['Keine Ahnung, wie das gehen soll, Mann.'], give: ['Das behalte ich lieber.'], look: ['Joa. Sieht aus wie ein Ding.'] },
  laverne: { pick: ['Nö.', 'Das lasse ich liegen. Es könnte beißen.'], open: ['Geht nicht auf. Habe es mit Gedankenkraft versucht.'], close: ['Schon zu.'], push: ['Ich drücke. Es drückt nicht zurück. Langweilig.'], pull: ['Nichts. Nicht mal ein Quietschen.'], talk: ['Es ignoriert mich. Wie alle Gegenstände.'], use: ['Das ergibt keinen Sinn. Nicht mal für mich.'], give: ['Meins.'], look: ['Hm. Interessant. Nein, eigentlich nicht.'] },
};

const s = text => say(curId(), text);
const line = text => () => s(typeof text === 'function' ? text() : text);
const multi = (verbs, key, fn) => verbs.forEach(v => { RULES[`${v} ${key}`] = fn; });

// ============================================================
//  Rätsel-Regeln: "verb a b" -> async Funktion
// ============================================================
const RULES = {};

// ---------- Gegenwart: Lobby ----------
multi(['push', 'use'], 'o:klingel', async () => { Sound.sfx('ding'); await wait(400); await s('Niemand kommt. Wie immer.'); });
RULES['look o:klingel'] = line('Eine Rezeptionsklingel. Man drückt drauf, und nichts passiert. Wie bei fast allem hier.');
RULES['look o:zucker'] = line(() => fl().zucker ? 'Die Zuckerdose ist leer. Ich habe alles genommen. Ich bin ein Zuckermonster.' : 'Eine Zuckerdose voller Würfelzucker. Gratis für Gäste. Wie alles, was keiner will.');
RULES['pick o:zucker'] = async () => {
  if (fl().zucker) return s('Die Dose ist leer.');
  fl().zucker = true; addItem('zucker');
  await s('Würfelzucker. Man weiß nie, wann man ihn braucht.');
};
RULES['open o:zucker'] = line('Sie ist schon offen. Zuckerdosen sind sehr vertrauensselig.');
RULES['look o:uhr_heute'] = line(() => fl().sticksInClock && !fl().altsticks ? 'Moment... unten im Uhrkasten liegt etwas. Das war vorhin noch nicht da!' : 'Eine alte Standuhr. Laut Plakette von 1776. Sie geht immer noch. Meistens rückwärts.');
RULES['open o:uhr_heute'] = async () => {
  if (fl().sticksInClock && !fl().altsticks) {
    fl().altsticks = true; addItem('altsticks'); unlock('sticks');
    await s('Uralte Drumsticks! Mit Spinnweben! Hoagie, hast du die 1776 hier reingelegt?');
    await s('Das ist das Erstaunlichste, was ich je gesehen habe. Und ich habe Dr. Fred beim Frühstück gesehen.');
  } else await s('Im Uhrkasten: Staub, eine tote Motte und ein Zettel: "Hier nichts verstecken. – Fred".');
};
RULES['close o:uhr_heute'] = line('Ist schon zu. Die Uhr ist sehr verschlossen. Emotional auch.');
const searchSofa = async () => {
  if (fl().muenze) return s('Nur noch Krümel. Und eine Büroklammer von 1987.');
  await s('Ich durchsuche die Sofaritzen...');
  fl().muenze = true; addItem('muenze'); Sound.sfx('coin');
  await s('Eine Münze! Und eine Büroklammer von 1987. Ich nehme die Münze.');
};
multi(['pull', 'pick', 'use', 'open', 'push'], 'o:sofa', searchSofa);
RULES['look o:sofa'] = line('Ein Sofa, das schon bessere Jahrzehnte gesehen hat. Die Kissen sehen aus, als hätten sie Geheimnisse.');
RULES['look o:automat'] = line('Der KAFFEE-O-MAT 5000. "Extra stark, Wirkung garantiert in 3 Sekunden." Was auch immer das heißt.');
RULES['use o:automat'] = line(() => has('muenze') ? 'Ich sollte erst die Münze einwerfen.' : fl().kaffee ? 'Ein Kaffee reicht. Ich will keinen Weltrekord im Zittern aufstellen.' : 'Er will Geld sehen. Ich habe keins. Ich bin Wissenschaftler.');
RULES['push o:automat'] = line('Ich trete ihn nicht. Er ist größer als ich. Und er hat Kaffee.');
RULES['open o:automat'] = line('Abgeschlossen. Mit Schild: "Wer mich aufbricht, kriegt Koffein-Entzug."');
RULES['use i:muenze o:automat'] = async () => {
  takeItem('muenze'); Sound.sfx('coin'); await wait(400); Sound.sfx('pour'); await wait(1100);
  addItem('kaffee'); fl().kaffee = true;
  await s('*Klonk* *Gluckgluck* ... Ein Becher Kaffee. Er blubbert. Kaffee sollte nicht blubbern.');
};
RULES['give i:altsticks a:green'] = async () => {
  await say('green', 'Drumsticks?! Aus dem Jahr 1776?! Bernard, das ist der Anfang meiner Band! Darf ich mal?');
  ACT.green.talking = true; Sound.sfx('riff'); shake(1800, 3); await wait(2300); ACT.green.talking = false;
  await say('green', 'WOOOH! TENTAKEL-ROCK LEBT!');
  unlock('rock');
  await say('green', '...Behalt sie lieber. Mir fällt gerade ein, dass ich keine Hände habe. Das war Telekinese.');
};

// ---------- Gegenwart: Labor ----------
function machineStatus() {
  const f = fl();
  if (f.toast) return 'Der Gut-O-Mat hat seine Arbeit getan. Er dampft zufrieden.';
  return `Der Gut-O-Mat. Energieschacht: ${f.cellIn ? 'voll' : 'leer'}. Brotschlitz: ${f.breadIn ? 'voll' : 'leer'}. Regler: ${f.regler === 'good' ? 'GUT' : 'SUPERBÖSE'}.`;
}
RULES['look o:gutomat'] = line(machineStatus);
RULES['use o:gutomat'] = line('Dafür gibt es den Hebel. Aber erst muss alles drin sein: Energiezelle, Brot, und der Regler auf GUT.');
RULES['open o:gutomat'] = line('Lieber nicht. Das letzte Mal kam ein Hamster raus. Ein sehr freundlicher Hamster.');
RULES['use i:zelle o:gutomat'] = async () => {
  takeItem('zelle'); fl().cellIn = true; Sound.sfx('zap');
  await s('Energiezelle eingesetzt. Der Gut-O-Mat summt zufrieden. Oder bedrohlich. Schwer zu sagen.');
};
RULES['use i:brot o:gutomat'] = async () => {
  takeItem('brot'); fl().breadIn = true; Sound.sfx('click2');
  await s('Das Brot passt genau in den Schlitz. Als hätte Gertrude es geahnt.');
};
RULES['use i:toast o:gutomat'] = line('Doppelt getoastet wird er zu nett. Dann umarmt Lila die ganze Welt. Mit Gewalt.');
RULES['use i:kaffee o:gutomat'] = line('Kaffee in den Toaster? So hat mein letzter Toaster auch geendet.');
RULES['look o:regler'] = line(() => fl().regler === 'good' ? 'Der Regler steht auf GUT. So gehört sich das.' : 'Der Regler steht auf SUPERBÖSE. Hat da etwa jemand dran gedreht? Jemand Lilanes?');
multi(['push', 'pull', 'use'], 'o:regler', async () => {
  const f = fl(); f.regler = f.regler === 'good' ? 'bad' : 'good'; Sound.sfx('click2');
  await s(f.regler === 'good' ? 'Klick. Der Regler steht jetzt auf GUT.' : 'Klick. SUPERBÖSE. Das fühlt sich falsch an.');
});
RULES['look o:hebel'] = line('Der große Hebel. Laut Dr. Fred: "Erst ziehen, wenn alles drin ist. Dann WEGRENNEN."');
async function LEVER() {
  const f = fl();
  if (f.toast) return s('Ein Toast reicht. Mehr Freundlichkeit verträgt die Welt nicht.');
  act(curId(), 'pull', 700); G.leverT = G.t; Sound.sfx('click2'); await wait(300);
  if (!f.cellIn) { Sound.sfx('bad'); return s('Nichts passiert. Der Gut-O-Mat hat keinen Strom.'); }
  if (!f.breadIn) { Sound.sfx('hum'); return s('Er brummt, aber ohne Brot kommt kein Toast raus. Das ist Wissenschaft.'); }
  if (f.regler !== 'good') {
    Sound.sfx('bad'); shake(400, 4); unlock('boese');
    await say('drfred', 'HALT! STOPP! Der Regler steht auf SUPERBÖSE!');
    await say('drfred', 'Willst du Lila etwa noch böser machen? Dann kriegt er zu den Armen auch noch Beine!');
    await s('Hups.');
    return;
  }
  G.machineShake = G.t; Sound.sfx('hum'); shake(1700, 2.5); await wait(1700);
  Sound.sfx('pop'); G.toastPop = G.t; shake(300, 6); await wait(900);
  f.toast = true; f.breadIn = false; addItem('toast');
  await s('Der Gut-Toast! Er ist warm. Und irgendwie... freundlich.');
  await say('drfred', 'JAAA! Schnell, schick ihn zu Laverne, solange er knusprig ist!');
}
multi(['pull', 'push', 'use'], 'o:hebel', LEVER);
RULES['look o:klo_heute'] = line('Das Chrono-Klo. Benutze einen Gegenstand damit, und ab geht er zu Hoagie oder Laverne.');

// ---------- 1776: Gasthaus ----------
async function BAKE() {
  takeItem('zucker', 'hoagie');
  await say('hoagie', 'Oma Gertrude, ich hab Zucker! Aus der Zukunft! Na ja, aus der Gegenwart. Ist kompliziert.');
  await say('gertrude', 'ZUCKER! Echte, steuerfreie Würfel! Und so schön eckig!');
  await say('gertrude', 'Wartet hier, ich backe sofort!');
  ACT.gertrude.fixedDir = false;
  await walkTo('gertrude', 130, 384); ACT.gertrude.dir = -1;
  await fadeTo(1, 300, 'black'); G.caption = 'Etwas später ...'; Sound.sfx('bake'); await wait(1800); G.caption = null;
  ACT.gertrude.x = 150; await fadeTo(0, 300);
  await walkTo('gertrude', 196, 398); ACT.gertrude.dir = 1;
  fl().brot = true; addItem('brot', 'hoagie');
  await say('gertrude', 'Bitte sehr: mein Freundlichkeits-Brot! Ein Bissen, und jeder Griesgram wird zum Schmusekätzchen.');
  await say('hoagie', 'Es riecht nach... Umarmung.');
  await say('hoagie', 'Ich würde es ja essen. Aber die Welt geht vor. Knapp.');
}
RULES['give i:zucker a:gertrude'] = BAKE;
// Gertrude näht das Kostüm aus dem Schnittmuster – aber nur mit Kaffee im Blut (beides in beliebiger Reihenfolge)
async function GERTRUDE_NAEHT() {
  const g = 'gertrude', h = 'hoagie', j = 'hancock';
  await say(g, 'Na dann: Kaffee und Muster. Mehr braucht eine Frau nicht.');
  Sound.sfx('slurp'); act(g, 'eat', 900); await wait(1000);
  await say(g, 'Mmh. Bitter. Blubbernd. Und hier steht: „Wirkung garantiert in drei Sekunden“?');
  await wait(300); Sound.sfx('zap'); shake(900, 4); G.kaffeeRausch = G.t;
  await say(g, 'OH! OH! ICH SEHE GERÄUSCHE! ICH HÖRE FARBEN! WO IST MEINE NADEL?!');
  ACT.gertrude.fixedDir = false;
  await fadeTo(1, 250, 'black'); G.caption = 'Drei Sekunden später ...'; Sound.sfx('sew'); await wait(2300); G.caption = null;
  fl().fahne = true; Object.assign(ACT.gertrude, { x: 640, y: 398, dir: 1 }); ACT.hancock.dir = 1;
  await fadeTo(0, 300);
  await say(g, 'FERTIG! Ein Tentakel zum Anziehen: rot und weiß gestreift, oben blau mit Sternen. Ich hab ihn auf den Besenstiel gesteckt, damit er nicht knittert.');
  await say(g, 'Das war der Stoff, den ich für eine Fahne zurückgelegt hatte. Aber wer braucht schon eine Fahne?');
  Sound.sfx('fanfare'); await wait(400);
  await say(j, 'MADAM! Was ist DAS?!');
  await say(g, 'Ein Tentakel, Mister Hancock. Für den Jungen.');
  await say(j, 'Sterne! Streifen! Und diese stolze, aufrechte Form! Das ist sie: die Fahne unserer neuen Nation!');
  await say(h, 'Äh. Das ist eigentlich ein Kostüm.');
  await say(j, 'Und darauf setze ich meinen Namen. GROSS!');
  Sound.sfx('quill'); await wait(1500);
  await say(j, 'Diese Fahne wird auf ewig über diesem Land wehen! Oder wenigstens, bis jemand sie klaut.');
  await say(h, 'Hm. In zweihundert Jahren hängt die bestimmt immer noch irgendwo. Laverne sollte mal nach Fahnen gucken.');
  await say(g, 'Hier, mein Junge, nimm meine Schneiderschere mit. Sonst nähe ich in diesem Rausch noch die Vorhänge zu Fahnen.');
  addItem('schere', 'hoagie'); unlock('kaffee');
  // Zeitsprung: im Zukunftsgarten tauscht der Fahnenmast Lilas Wappen gegen die Ur-Fahne von 1776
  await fadeTo(1, 300, 'black');
  G.viewRoom = 'fgarten'; G.caption = 'Unterdessen, zweihundert Jahre später ...';
  await fadeTo(0, 300); await wait(900);
  Sound.sfx('reveal'); G.fahneBlitz = G.t; fl().urFahne = 1; await wait(1500);
  if (ACT.laverne.room === 'fgarten') await say('laverne', 'Huch! Seit wann weht da ein gestreifter Tentakel am Fahnenmast?');
  else await wait(800);
  await fadeTo(1, 300, 'black'); G.viewRoom = null; G.caption = null; await fadeTo(0, 300);
  walkTo('gertrude', 196, 398).then(() => { ACT.gertrude.dir = 1; });
}
RULES['give i:schnittmuster a:gertrude'] = async () => {
  takeItem('schnittmuster', 'hoagie'); fl().musterBeiGertrude = 1;
  await say('hoagie', 'Oma Gertrude, kannst du mir das hier nähen? Ist für eine Freundin. In der Zukunft.');
  await say('gertrude', '„Werde ein Tentakel“? Was um alles in der Welt ist ein Tentakel?');
  await say('hoagie', 'So eine Art … sehr selbstbewusster Gartenschlauch.');
  if (fl().kaffeeBeiGertrude) return GERTRUDE_NAEHT();
  await say('gertrude', 'Ich würde ja, mein Junge. Aber ich bin hundemüde. Ich habe die ganze Nacht Hancocks Unterschriften vom Tisch geschrubbt.');
  await say('gertrude', 'Seit der Tee-Party trinken anständige Patrioten nur noch Kaffee – und deshalb gibt es in den ganzen Kolonien keine einzige Bohne mehr.');
  await say('gertrude', 'Bring mir einen Kaffee, dann nähe ich dir, was du willst. Das Muster behalte ich solange hier.');
};
RULES['give i:kaffee a:gertrude'] = async () => {
  takeItem('kaffee', 'hoagie'); fl().kaffeeBeiGertrude = 1;
  await say('hoagie', 'Oma Gertrude, ich hab dir einen Kaffee mitgebracht. Aus der Zukunft. Er blubbert, das ist normal.');
  if (fl().musterBeiGertrude) return GERTRUDE_NAEHT();
  await say('gertrude', 'KAFFEE?! Echter Kaffee! Den hebe ich mir auf, bis es richtig was zu tun gibt.');
  await say('gertrude', 'Wenn ich den jetzt trinke, putze ich vor lauter Schwung das ganze Haus. Zweimal. Und danach Mister Hancock.');
};
RULES['look o:fahne1776'] = line('Die neue Nationalfahne der Kolonien. Sie hat Augenlöcher. Hancock sagt, das macht sie „wachsam“.');
multi(['pick', 'pull', 'push', 'use'], 'o:fahne1776', async () => { await say('hancock', 'Finger weg von der Fahne, Bürger! Die gehört jetzt der Geschichte. Und ein bisschen mir.'); });
RULES['give i:apfel a:gertrude'] = async () => {
  await say('gertrude', 'Den hast du doch aus meiner Schale! Iss ihn ruhig.');
  await say('gertrude', 'Die Kerne pflanze ich immer im Garten. Ein Baum für die Ur-Ur-Enkel!');
};
RULES['look o:obstschale'] = line('Eine Schale mit Äpfeln. Gertrude sagt, sie sind gratis. Hancock sagt, sie sind steuerfrei. Beides gefällt mir.');
RULES['pick o:obstschale'] = async () => {
  if (fl().apfel) return s('Einer reicht. Ich bin auf Diät. Seit fünf Sekunden.');
  fl().apfel = true; addItem('apfel');
  await s('Einen für den Hoagie.');
};
RULES['use i:apfel'] = async () => {
  act(curId(), 'eat', 1500); Sound.sfx('chomp'); await wait(1500);
  takeItem('apfel'); addItem('butzen', curId(), true); unlock('apfel');
  await s('Mampf... mampf... Lecker. Den Rest hebe ich auf. Man weiß nie.');
};
RULES['look o:uhr_1776'] = line('Eine nagelneue Standuhr. Sie tickt laut und stolz. Ich wette, die steht hier noch in 250 Jahren.');
RULES['open o:uhr_1776'] = line(() => fl().sticksInClock ? 'Da liegen meine Drumsticks. Gut aufgehoben. Für die nächsten 250 Jahre.' : 'Unten im Uhrkasten ist ein kleines Fach. Leer. Und sehr stabil gebaut. Das hält bestimmt ein paar Jahrhunderte.');
RULES['use i:sticks o:uhr_1776'] = async () => {
  takeItem('sticks'); fl().sticksInClock = true; Sound.sfx('door');
  await s('Ich deponiere meine Drumsticks hier. Mal sehen, ob Bernard sie in 250 Jahren findet.');
  await s('Haha. Zeitreise-Humor.');
};
RULES['use i:brot o:uhr_1776'] = line('Das Brot 250 Jahre lagern? Dann ist es kein Freundlichkeits-Brot mehr. Dann ist es ein Ziegelstein.');
RULES['use i:sticks o:tisch'] = async () => {
  for (let i = 0; i < 6; i++) { Sound.sfx('click2'); await wait(140); }
  await s('Ba-dum-tss!');
  await say('hancock', 'Bravo, Bürger! Das unterschreibe ich!');
};
multi(['pick', 'push', 'pull'], 'o:tisch', line('Der Tisch ist schwerer als ich. Fast.'));

// ---------- 1776: Garten ----------
RULES['pick o:eimer'] = async () => { fl().eimer = true; addItem('eimer'); await s('Ein Holzeimer. Riecht nach Brunnen.'); };
RULES['look o:eimer'] = line('Ein Holzeimer steht auf dem Brunnenrand.');
RULES['use i:eimer o:brunnen'] = async () => {
  await s('Ich lasse den Eimer runter...');
  act(curId(), 'rope', 1600); Sound.sfx('splash'); await wait(1600);
  takeItem('eimer'); addItem('wasser');
  await s('...und ziehe ihn wieder hoch. Hoagie, der Brunnenmeister.');
};
RULES['use i:wasser o:brunnen'] = line('Der Eimer ist schon voll.');
RULES['use o:brunnen'] = line('Ich brauche etwas zum Schöpfen. Meine Hände sind dafür zu... behaart.');
RULES['pick o:schaufel'] = async () => { fl().schaufel = true; addItem('schaufel'); await s('Eine Schaufel. Endlich ein Werkzeug, das ich verstehe.'); };
RULES['look o:schaufel'] = line('Eine Schaufel lehnt am Zaun.');
RULES['look o:beet'] = line(() => [
  'Ein Fleck Erde. Steinhart. Hier hat noch nie jemand etwas gepflanzt.',
  'Ein schönes Loch. Mein bestes Werk seit Langem.',
  'Hier liegt mein Apfelbutzen begraben. Er sieht durstig aus. Also, der Hügel.',
  'Ein kleiner Apfelbaum-Setzling! Wachse, kleiner Freund. Wachse für die Zukunft!',
][fl().beet || 0]);
multi(['pick', 'use'], 'o:beet', line('Mit bloßen Händen graben? Bin ich ein Maulwurf? ...Antwort lieber nicht.'));
RULES['use i:schaufel o:beet'] = async () => {
  if (fl().beet) return s('Das Loch ist tief genug. Tiefer, und ich komme in China raus. Oder im Jahr 1500.');
  act(curId(), 'dig', 1300); Sound.sfx('dig'); await wait(1300); fl().beet = 1;
  await s('Hau ruck... hau ruck... Ein Loch!');
};
RULES['use i:butzen o:beet'] = async () => {
  const b = fl().beet || 0;
  if (b === 0) return s('Der Boden ist steinhart. Ich brauche erst ein Loch.');
  if (b > 1) return s('Da ist schon was gepflanzt.');
  act(curId(), 'pick', 800); takeItem('butzen'); fl().beet = 2; Sound.sfx('dig'); await wait(500);
  await s('Rein mit dir, kleiner Butzen. Werd groß und stark. Und lecker.');
};
RULES['use i:apfel o:beet'] = line('Einen ganzen Apfel vergraben? Erst essen, dann pflanzen. So hat es meine Oma gemacht.');
RULES['use i:eimer o:beet'] = line('Der Eimer ist leer. Ich bräuchte Wasser.');
RULES['use i:brot o:beet'] = line('Brot pflanzen? Dann wächst ein Brotbaum. ...Moment, das ist eigentlich genial. Nein. Fokus, Hoagie.');
async function PLANT_WATER() {
  takeItem('wasser'); addItem('eimer', curId(), true);
  act(curId(), 'pour', 1500); Sound.sfx('splash'); await wait(900);
  await s('Ein bisschen Wasser für den kleinen Kerl...');
  fl().beet = 3; fl().tree = true; Sound.sfx('grow'); unlock('baum'); await wait(900);
  await s('Er wächst! Okay, nur ein winziges bisschen. Aber in zweihundert Jahren ist der riesig!');
  await fadeTo(1, 300, 'black');
  G.viewRoom = 'fgarten'; G.caption = 'Unterdessen, zweihundert Jahre später ...'; G.treeGrowT = G.t + 500;
  await fadeTo(0, 300);
  Sound.sfx('grow');
  await wait(2300);
  if (ACT.laverne.room === 'fgarten') await say('laverne', 'Huch! Wo kommt DER Baum denn her?');
  else await wait(800);
  await fadeTo(1, 300, 'black'); G.viewRoom = null; G.caption = null; await fadeTo(0, 300);
}
RULES['use i:wasser o:beet'] = async () => {
  const b = fl().beet || 0;
  if (b === 3) return s('Der ist schon gegossen. Zu viel Wasser, und er wird ein Sumpfbaum.');
  if (b < 2) return s('Erst muss da was gepflanzt werden. Sonst gieße ich bloß Dreck.');
  return PLANT_WATER();
};

// ---------- Zukunft: Garten ----------
async function CLIMB() {
  if (!fl().tree) return s('Da ist kein Baum. Nur ein kahler Fleck. Auf einen Fleck kann ich schlecht klettern.');
  if (fl().zelle) return s('Da oben gibt es nichts mehr für mich. Außer Äpfeln. Und Aussicht.');
  const l = ACT.laverne;
  await walkTo(l, 628, 356); l.dir = -1;
  await s('Hoch hinaus!');
  // Kletterpose: Größe bleibt wie am Boden, der Schatten bleibt unten, Arme und Beine greifen abwechselnd
  Sound.sfx('climb'); l.speed = 95; l.climbY = 356; l.climb = true;
  await walkTo(l, 604, 190, true);
  l.walking = false;
  await s('Nur noch ein kleines Stück... hab sie!');
  addItem('zelle'); fl().zelle = true; Sound.sfx('zap');
  await walkTo(l, 604, 356, true); l.speed = l.baseSpeed; l.climb = false; l.climbY = null;
  await s('Die Laterne ist aus. Die Tentakel werden es überleben. Im Dunkeln.');
}
RULES['look o:laterne'] = line(() => fl().zelle ? 'Die Laterne ist aus. Ups.' : 'Eine Tentakel-Laterne. Ganz oben leuchtet eine Energiezelle. Viel zu hoch für mich.');
multi(['pick', 'use', 'pull', 'push'], 'o:laterne', async () => {
  if (fl().zelle) return s('Da ist nichts mehr zu holen.');
  if (fl().tree) return CLIMB();
  return s('Die Energiezelle hängt viel zu hoch. Ich bräuchte eine Leiter. Oder einen Baum. Oder Flügel.');
});
RULES['look o:baum'] = line('Ein riesiger Apfelbaum! Hoagie, du alter Gärtner. Seine Äste reichen bis zur Laterne.');
multi(['use', 'push'], 'o:baum', CLIMB);
RULES['pick o:baum'] = async () => {
  if (has('lapfel')) return s('Ein Apfel reicht mir.');
  addItem('lapfel'); await s('Ein Zukunfts-Apfel. Er ist 200 Jahre alt und trotzdem knackig.');
};
RULES['use i:lapfel'] = line('Ich esse doch keinen Apfel, den Hoagie gepflanzt hat. Wer weiß, was der vorher angefasst hat.');
RULES['use o:baumplatz'] = line('Hier etwas pflanzen? Bis das groß ist, bin ich alt. Und das hier ist schon die Zukunft.');
// Fahnenmast: erst Lilas Wappen, nach Gertrudes Näherei 1776 die „Ur-Fahne“ – in Wahrheit das Tentakel-Kostüm
RULES['look o:fahnenmast'] = line(() => fl().kostuem ? 'Ein leerer Fahnenmast. Die Fahne habe ich. Lila wird toben. Ich freue mich schon.'
  : fl().urFahne ? 'Die Ur-Fahne der Menschen von 1776! Ein Schild sagt: „Beutestück Seiner Lilaheit. Durfte hängen bleiben, weil sie aussieht wie ein Tentakel.“ Sie hat … Augenlöcher?'
    : 'Ein Fahnenmast mit Lilas Wappen: ein Tentakel mit Krone in einem goldenen Kreis. Bescheidenheit ist nicht so sein Ding.');
async function FAHNE_EINHOLEN() {
  if (!fl().urFahne) return s('Lilas Fahne? Die will ich nicht. Die ist mir zu lila.');
  if (fl().kostuem) return s('Da hängt nichts mehr. Außer dem Seil. Und meinem Ruf.');
  await s('Dann hole ich die Fahne mal ein. Für die Menschheit!');
  act('laverne', 'pull', 1500); Sound.sfx('climb'); await wait(1400);
  fl().kostuem = 1; addItem('kostuem'); Sound.sfx('unfold');
  await s('Moment. Das ist gar keine Fahne. Das ist ein Tentakel-Kostüm! Mit Augenlöchern!');
  await s('Und am Saum steht in riesiger Schrift: „John Hancock“. Oma Gertrude hat ganze Arbeit geleistet.');
}
multi(['pull', 'pick', 'use', 'open'], 'o:fahnenmast', FAHNE_EINHOLEN);
RULES['push o:fahnenmast'] = line('Der Mast steht bombenfest. Lila baut nichts, was umfallen könnte. Außer Ausreden.');
RULES['use i:kostuem'] = async () => {
  const f = fl();
  if (curId() !== 'laverne') return s('Das passt mir nicht.');
  f.kostuemAn = !f.kostuemAn; Sound.sfx('unfold');
  if (!f.kostuemAn) return s('Und wieder raus. Da drin war es warm und roch nach 1776.');
  if (f.kostuemProbe) return s('Wieder rein. Ich bin ein Tentakel. Ein stolzer, gestreifter Tentakel.');
  f.kostuemProbe = 1;
  await s('Passt wie angegossen. Ich sehe aus wie ein Tentakel, der sich als Fahne verkleidet hat. Oder umgekehrt.');
  await s('Meine Nase guckt raus. Das gehört so. Das ist … Kunst.');
};
RULES['use i:steth o:statue'] = line('Kein Herzschlag. Wie beim Original, vermute ich.');
RULES['use i:steth o:laterne'] = line('Sie summt in C-Dur. Faszinierend.');

// ---------- Zukunft: Palast ----------
// Die Wache lässt nur Tentakel durch – und erkennt sie am bösen Lachen Seiner Lilaheit
async function WACHE_PRUEFT() {
  const f = fl();
  if (!f.kostuemAn) {
    await say('wache', 'HALT! Niemand betritt den Thronsaal Seiner Lilaheit! Schon gar kein Mensch!');
    if (f.kostuem) await say('laverne', 'Vielleicht sollte ich mich etwas … tentakeliger anziehen.');
    return;
  }
  await say('wache', 'HALT! Ah … ein Tentakel. Ein ziemlich gestreifter Tentakel. Mit Nase.');
  await say('wache', 'Jeder kann sich ein Kostüm nähen. Beweis es! Lach wie Seine Lilaheit!');
  await say('laverne', 'Hihi?');
  await say('wache', 'Das war ein Kichern. Tentakel kichern nicht. Seine Lilaheit lacht BÖSE. Aus dem Bauch heraus. Mit Echo.');
  f.lachTest = 1;
  if (has('lachkiste', 'laverne')) await say('laverne', 'Mit Echo. Da hätte ich vielleicht was in der Tasche.');
}
multi(['walk', 'open', 'use'], 'o:thron_tuer', async () => {
  if (!fl().guardGone) return WACHE_PRUEFT();
  Sound.sfx('door');
  return goRoom('laverne', 'thron', 130, 402, 1);
});
async function LACH_WACHE() {
  const f = fl();
  act('laverne', 'reach', 900); Sound.sfx('click2'); await wait(300);
  Sound.sfx('evillaugh'); shake(1800, 4); G.boesLachT = G.t; await wait(2300);
  if (!f.kostuemAn) {
    await say('wache', 'Huch! … Ach, nur ein Mensch mit einem Lachkasten. Netter Versuch. Ein Tentakel bist du trotzdem nicht.');
    await say('laverne', 'Das Lachen stimmt. Fehlt nur noch der Tentakel drumherum.');
    return;
  }
  await say('wache', 'D-d-diese Lache! So lacht nur … SEINE LILAHEIT?!');
  await say('wache', 'Eure Lilaheit! Inkognito! In einem Kostüm aus Menschenfahne! Wie raffiniert!');
  await say('laverne', '… Genau. Inkognito. Und jetzt: Dienstpause. Sofort.');
  await say('wache', 'JAWOHL, EURE LILAHEIT! Ich habe nichts gesehen! Ich war nie hier! DIENSTPAUSE!');
  Sound.sfx('run'); shake(700, 3); ACT.wache.speed = 460;
  await walkTo('wache', -90, 400, true);
  ACT.wache.visible = false; ACT.wache.room = 'nirgendwo'; ACT.wache.speed = ACT.wache.baseSpeed;
  f.guardGone = true; f.wacheGelacht = 1; unlock('kostuem');
  await say('laverne', 'Ich bin also Lila. Das erklärt die Gänsehaut.');
}
RULES['give i:lachkiste a:wache'] = LACH_WACHE;
RULES['use i:lachkiste'] = async () => {
  if (curId() === 'laverne' && ACT.laverne.room === 'vorraum' && !fl().guardGone) return LACH_WACHE();
  act(curId(), 'reach', 700); Sound.sfx('click2'); await wait(250); Sound.sfx('evillaugh'); await wait(2100);
  return s(byChar({
    bernard: 'MUAHAHAHA! … Huch. Klingt wie Lila an einem guten Tag. Oder an einem schlechten. Bei Lila weiß man das nie.',
    hoagie: 'Alter! Das klingt wie mein alter Bassist, wenn er die Gage nachzählt.',
    laverne: 'Wunderschön. So lacht ein echter Schurke. Ich bekomme Gänsehaut. Und ein bisschen Neid.',
  })());
};
// Kaffee ist im Palast verboten: die Wache traut sich nicht – in der Vergangenheit dagegen …
RULES['give i:kaffee a:wache'] = async () => {
  await say('laverne', 'Hier, ein Kaffee. Er kam durch ein Klo, aber das muss dich nicht stören.');
  await say('wache', 'KAFFEE?! Bist du wahnsinnig? Seine Lilaheit hat überall Kameras!');
  await say('wache', 'Wer im Dienst Kaffee trinkt, wird zum Fußhocker degradiert. Das ist ein sehr harter Job. Für die Füße.');
  await say('laverne', 'Schade. Dann kriegt ihn eben jemand, der Kaffee noch zu schätzen weiß. Jemand von früher.');
};
// Plakat „LILA IST DEIN FREUND“: auf der Rückseite ist ein Bastelbogen für ein Tentakel-Kostüm
async function PLAKAT_AB() {
  if (fl().plakatWeg) return s('Da hängen nur noch Schleimspuren. Die Wand sieht jetzt sauberer aus als vorher.');
  await s('Igitt, Tentakelschleim. Aber für die Wissenschaft ziehe ich.');
  act('laverne', 'pull', 900); Sound.sfx('rip'); await wait(700);
  fl().plakatWeg = 1; addItem('schnittmuster');
  if (!fl().guardGone) {
    await say('wache', 'HEY! Das ist Staatseigentum!');
    await say('wache', '… Ach, nimm es mit. Wir haben noch viertausend davon im Keller. Seine Lilaheit druckt gern.');
  }
  await s('Auf der Rückseite ist ein Bastelbogen: „Werde ein Tentakel! – Bürger-Kostüm zum Selbernähen.“');
  await s('Ich kann nicht nähen. Ich kann nur auftrennen. Aber Hoagie kennt da jemanden mit Nadel und Faden.');
}
multi(['pick', 'pull', 'open', 'use'], 'o:plakat', PLAKAT_AB);
RULES['look o:plakat'] = line(() => fl().plakatWeg ? 'Nur noch Schleimspuren und vier abgerissene Ecken. Moderne Kunst, würde ich sagen.'
  : '"LILA IST DEIN FREUND". Darunter, ganz klein: "Widerspruch ist zwecklos und außerdem unhöflich." Und ganz unten: "Bastelbogen auf der Rückseite!"');
RULES['give i:lapfel a:wache'] = () => say('wache', 'Ein Apfel? Ich habe Saugnäpfe, keine Zähne.');
RULES['use i:steth a:wache'] = async () => { await s('Ich horche mal...'); await s('Sein Herz schlägt ganz langsam. Der Typ braucht dringend Koffein.'); };
multi(['push', 'pull'], 'a:wache', line('Ich schubse keine bewaffneten Tentakel. Das ist so eine Regel von mir.'));

// ---------- Zukunft: Thronsaal ----------
async function ENDING() {
  takeItem('toast', 'laverne');
  await say('laverne', 'Hier. Toast. Gebacken in der Vergangenheit, getoastet in der Gegenwart, serviert in der Zukunft.');
  await say('lila', 'Toast? TOAST?! ...Na gut. Aber nur, weil ich gnädig bin.');
  Sound.sfx('chomp'); await wait(1000);
  await say('lila', 'Mmmh. Knusprig. Mit einer Note von... Moment. Was ist das für ein Gefühl?');
  ACT.lila.nice = G.t; Sound.sfx('hearts'); shake(500, 3); await wait(1400);
  await say('lila', 'Ist das... NETTIGKEIT?!');
  await say('lila', 'Ich will niemanden mehr unterjochen! Ich will Blumen gießen! Und alten Damen über die Straße helfen!');
  await say('laverne', 'Funktioniert. Schade, ich hatte gehofft, er explodiert wenigstens ein bisschen.');
  await say('lila', 'Laverne! Darf ich dich umarmen? Mit beiden Armen? Ich habe extra welche!');
  await say('laverne', 'Nein.');
  await fadeTo(1, 700, 'black');
  G.state.cur = 'bernard';
  Object.assign(ACT.bernard, { room: 'labor', x: 290, y: 404, dir: 1, visible: true });
  Object.assign(ACT.drfred, { room: 'labor', x: 470, y: 388, dir: -1 });
  Object.assign(ACT.hoagie, { room: 'labor', x: 640, y: 398, dir: -1, visible: true });
  Object.assign(ACT.laverne, { room: 'labor', x: 730, y: 414, dir: -1, visible: true });
  Object.assign(ACT.green, { room: 'labor', x: 150, y: 396, dir: 1 });
  G.caption = 'Zurück in der Gegenwart ...'; Sound.play('ending');
  if (typeof TRIO_GAG === 'function') ACT.hoagie.visible = ACT.laverne.visible = false;   // kommen gleich durchs Klo (gaeste.js)
  await fadeTo(0, 700); await wait(1600); G.caption = null;
  if (typeof TRIO_GAG === 'function') await TRIO_GAG();
  await say('drfred', 'Erfolg! Die Zukunft ist gerettet! Die Vergangenheit ist gefüttert! Die Gegenwart ist... auch da.');
  await say('hoagie', 'Oma Gertrude lässt grüßen. Sie hat mir noch drei Brote eingepackt.');
  await say('green', 'Mein Bruder hat mir gerade eine Postkarte aus der Zukunft geschickt. Mit Herzchen!');
  await say('laverne', 'Ich habe ihm meine Ringelsocken dagelassen. Er wollte unbedingt welche.');
  await say('drfred', 'Wunderbar! Und jetzt: Wer hat Hunger? Ich mache uns allen Toast!');
  await say('bernard', 'NEIN!');
  await wait(400);
  await fadeTo(1, 900, 'black');
  G.endStats = { ms: G.state.stats.ms, sent: G.state.stats.sent };
  clearSave(); G.saved = null; G.screen = 'end'; G.fade = 0; music();
  unlock('ende');
}
RULES['give i:toast a:lila'] = ENDING;
RULES['give i:brot a:lila'] = () => say('lila', 'Ungetoastetes Brot? Wofür hältst du mich, für eine Ente? Ich will TOAST!');
RULES['give i:lapfel a:lila'] = () => say('lila', 'Ein Apfel aus MEINEM Garten? Den habe ich nicht genehmigt! Weg damit.');
RULES['use i:steth a:lila'] = line('Sein Herz schlägt im Takt von Marschmusik. Wie erwartet.');
multi(['push', 'pull'], 'a:lila', line('Lieber nicht. Er hat Arme. Und eine Wache. Na gut, die ist auf dem Klo.'));

// ============================================================
//  Dialoge
// ============================================================
ACT.green.talk = async () => {
  const g = 'green', b = 'bernard';
  if (!fl().metGreen) { fl().metGreen = true; await say(g, 'Bernard! Mein Bruder ist abgehauen und regiert jetzt die Zukunft. Mama wird SO sauer sein.'); }
  else await say(g, 'Hey, Bernard! Was geht?');
  for (;;) {
    const c = await choose([
      { id: 'tipp', text: 'Hast du einen Tipp für mich?' },
      { id: 'warum', text: 'Warum ist dein Bruder eigentlich so böse?' },
      { id: 'was', text: 'Was machst du hier in der Lobby?' },
      { id: 'bye', text: 'Bis später, Grüner.' },
    ]);
    if (c === 'bye') { await say(b, 'Bis später, Grüner.'); await say(g, 'Rock on, Bernard!'); return; }
    if (c === 'tipp') { await say(b, 'Hast du einen Tipp für mich?'); await say(g, hintText()); }
    if (c === 'warum') { await say(b, 'Warum ist dein Bruder eigentlich so böse?'); await say(g, 'Er hat mal Giftschlamm getrunken. Seitdem hat er Arme und schlechte Laune.'); await say(g, 'Vorher hatte er nur schlechte Laune.'); }
    if (c === 'was') { await say(b, 'Was machst du hier in der Lobby?'); await say(g, 'Ich übe für mein Comeback. Tentakel-Rock! Fehlt nur noch eine Band. Und Fans. Und Songs.'); await say(b, 'Also... alles.'); await say(g, 'Alles außer Leidenschaft, Bernard!'); }
  }
};
ACT.drfred.talk = async () => {
  const f = 'drfred', b = 'bernard';
  await say(f, 'Was ist, Junge? Ich denke gerade nach. Mit beiden Gehirnhälften!');
  for (;;) {
    const c = await choose([
      { id: 'how', text: 'Wie funktioniert der Gut-O-Mat?' },
      { id: 'cell', text: 'Wo kriege ich Strom für das Ding her?' },
      { id: 'bread', text: 'Und was ist mit dem Brot?' },
      { id: 'back', text: 'Wann kommen Hoagie und Laverne zurück?' },
      typeof GUESTS !== 'undefined' && { id: 'riss', text: fl().rissZu ? 'Wie geht es dem Dimensions-Tor?' : 'Wer sind die ganzen komischen Gäste überall?' },
      { id: 'bye', text: 'Ich lasse Sie dann mal denken.' },
    ]);
    if (c === 'bye') { await say(b, 'Ich lasse Sie dann mal denken.'); await say(f, 'Endlich! ...Wo war ich? Ach ja. Toast.'); return; }
    if (c === 'how') {
      await say(b, 'Wie funktioniert der Gut-O-Mat?');
      await say(f, 'Kinderleicht! Energiezelle rein, Freundlichkeits-Brot in den Schlitz, Regler auf GUT, Hebel ziehen!');
      await say(b, 'Und warum machen Sie das nicht selbst?');
      await say(f, 'Ich bin ein Genie, Junge. Genies delegieren.');
    }
    if (c === 'cell') {
      await say(b, 'Wo kriege ich Strom für das Ding her?');
      await say(f, 'Lila hat meine Energiezelle geklaut! In der Zukunft betreiben die Tentakel alles mit solchen Zellen. Laternen, Zahnbürsten, Socken.');
      await say(f, 'Laverne soll eine besorgen und durchs Klo schicken.');
    }
    if (c === 'bread') {
      await say(b, 'Und was ist mit dem Brot?');
      await say(f, 'Nur das Freundlichkeits-Brot meiner Ur-Ur-Ur-Ur-Oma Gertrude wirkt! Das Rezept ist leider verschollen.');
      await say(f, 'Aber Hoagie ist ja gerade bei ihr im Gasthaus, im Jahr 1776. Soll er sich halt eins backen lassen!');
      await say(b, 'Praktisch.'); await say(f, 'Wissenschaft, mein Junge!');
    }
    if (c === 'riss' && fl().rissZu) {
      await say(b, 'Wie geht es dem Dimensions-Tor?');
      await say(f, 'Prächtig! Gestern kam ein Pinguin mit Gummihandschuh durch. Ich habe ihm Tee angeboten. Er hat abgelehnt.');
      if (!fl().bobbinFertig || !fl().zakFertig) await say(f, 'Und das Tor summt heute besonders: ein Signal aus dem Gasthaus 1776, eins vom Landeplatz der Zukunft. Soll Hoagie nachsehen – und Laverne auch!');
      else await say(f, 'Die beiden letzten Gäste haben sich auch eingetragen. Die zweite Gästebuch-Seite ist mein ganzer Stolz. Neben der Seite mit dem Affen.');
    } else if (c === 'riss') {
      await say(b, 'Wer sind die ganzen komischen Gäste überall?');
      await say(f, 'Ah, das! Der Gut-O-Mat zieht so viel Strom, dass das Chrono-Klo leckt. Durch den Riss fallen Leute aus anderen Welten!');
      await say(f, 'Piraten, Polizisten, ein Roboter, eine sehr unhöfliche Maschine … Sie sind über alle drei Zeiten verteilt.');
      await say(f, 'Wenn jeder von ihnen in mein Gästebuch unterschreibt, kann ich den Riss berechnen. Hilf ihnen ein bisschen – dann unterschreiben sie bestimmt.');
      await say(b, 'Und wo ist das Gästebuch?'); await say(f, 'Im Menü unter Extras! Wo denn sonst?');
      fl().gbHint = 1;
    }
    if (c === 'back') {
      await say(b, 'Wann kommen Hoagie und Laverne zurück?');
      await say(f, 'Sobald Lila geheilt ist! Bis dahin sind die Klos nur für Gegenstände kalibriert.');
      await say(f, 'Benutz einen Gegenstand mit dem Chrono-Klo, oder gib ihn am Klo direkt an Hoagie oder Laverne. Ihre Gesichter siehst du unten rechts.');
    }
  }
};
ACT.gertrude.talk = async () => {
  const g = 'gertrude', h = 'hoagie';
  if (!fl().metGertrude) {
    fl().metGertrude = true;
    await say(g, 'Willkommen im Gasthaus "Zum Krummen Kamin"! Ihr seht aus wie ein Reisender. Ein sehr... behaarter Reisender.');
    await say(h, 'Danke! Hab ich mir lange wachsen lassen.');
  } else await say(g, fl().brot ? 'Na, mein Junge? Schmeckt das Brot?' : 'Na, mein Junge? Hunger?');
  for (;;) {
    const c = await choose([
      { id: 'who', text: 'Sind Sie Gertrude Edison?' },
      !fl().brot && { id: 'brot', text: 'Ich brauche Ihr berühmtes Freundlichkeits-Brot!' },
      !fl().brot && fl().knowsSugar && { id: 'zucker', text: 'Warum gibt es keinen Zucker?' },
      fl().musterBeiGertrude && !fl().fahne && { id: 'naehen', text: 'Wie läuft es mit dem Nähen?' },
      { id: 'hancock', text: 'Wer ist der Typ mit der Feder?' },
      { id: 'bye', text: 'Bis später, Oma Gertrude.' },
    ]);
    if (c === 'bye') {
      await say(h, 'Bis später, Oma Gertrude.'); await say(g, 'Oma? Ich bin vierunddreißig!');
      await say(h, '...Ur-Ur-Ur-Ur-Oma, um genau zu sein.'); await say(g, 'Bitte?'); await say(h, 'Nix. Tschüss!');
      return;
    }
    if (c === 'who') {
      await say(h, 'Sind Sie Gertrude Edison?');
      await say(g, 'Höchstpersönlich! Wirtin, Bäckerin und Erfinderin des selbstumrührenden Löffels.');
      await say(g, 'Er rührt allerdings nur gegen den Uhrzeigersinn. Und nur Suppe, die er mag.');
      await say(h, 'Klingt total nach Familie Edison.');
    }
    if (c === 'brot') {
      await say(h, 'Ich brauche Ihr berühmtes Freundlichkeits-Brot!');
      await say(g, 'Ach, mein Freundlichkeits-Brot! Ein Bissen, und selbst der grimmigste Rotrock wird lammfromm.');
      await say(g, 'Aber ohne Zucker geht gar nichts. Und Zucker gibt es keinen mehr.');
      fl().knowsSugar = true;
    }
    if (c === 'zucker') {
      await say(h, 'Warum gibt es keinen Zucker?');
      await say(g, 'Die Briten haben eine Zuckersteuer erhoben. Dann eine Steuer auf die Zuckersteuer.');
      await say(g, 'Jetzt gibt es im ganzen Land keinen Krümel mehr. Nur noch Steuerbescheide.');
      await say(h, 'Hmm. Ich kenne da wen in der Gegenwart. Mit Zucker.');
    }
    if (c === 'naehen') {
      await say(h, 'Wie läuft es mit dem Nähen?');
      await say(g, 'Ohne Kaffee keine Naht, mein Junge. Meine Augen fallen schon beim Einfädeln zu.');
      await say(g, 'Seit der Tee-Party gibt es keine Bohne mehr. Wenn du irgendwo einen Kaffee auftreibst – dann fliegen hier die Nadeln!');
    }
    if (c === 'hancock') {
      await say(h, 'Wer ist der Typ mit der Feder?');
      await say(g, 'Das ist Mister Hancock. Er übt seine Unterschrift. Seit drei Wochen.');
      await say(g, 'Er sagt, sie muss so groß sein, dass der König sie ohne Brille lesen kann.');
    }
  }
};
ACT.hancock.talk = async () => {
  const j = 'hancock', h = 'hoagie';
  await say(j, 'Ah, ein Bürger! Seht her: meine Unterschrift! Ist sie groß genug?');
  for (;;) {
    const c = await choose([
      { id: 'wofuer', text: 'Wofür üben Sie denn?' },
      { id: 'essen', text: 'Gibt es hier was zu essen?' },
      { id: 'garten', text: 'Gibt es hier einen Garten?' },
      { id: 'bye', text: 'Weitermachen!' },
    ]);
    if (c === 'bye') { await say(h, 'Weitermachen!'); await say(j, 'Mit Vergnügen! J... O... H... N...'); return; }
    if (c === 'wofuer') {
      await say(h, 'Wofür üben Sie denn?');
      await say(j, 'Für etwas Großes! Ich spüre es. Eines Tages unterschreibe ich etwas, das die Welt verändert.');
      await say(h, 'Und bis dahin?'); await say(j, 'Speisekarten. Zollformulare. Hühner.');
    }
    if (c === 'essen') {
      await say(h, 'Gibt es hier was zu essen?');
      await say(j, 'Die Obstschale auf dem Tisch! Gertrudes Äpfel sind die besten der Kolonien.');
      await say(j, 'Die Kerne wirft sie in den Garten. Sie sagt, irgendwann wächst da ein ganzer Wald.');
    }
    if (c === 'garten') {
      await say(h, 'Gibt es hier einen Garten?');
      await say(j, 'Hinter dem Haus. Brunnen, Beet, Abort. Alles, was ein freier Mensch braucht.');
    }
  }
};
ACT.wache.talk = async () => {
  const w = 'wache', l = 'laverne';
  if (!fl().metWache) { fl().metWache = true; await say(w, 'HALT! Niemand betritt den Thronsaal Seiner Lilaheit! Schon gar kein... wie heißt das... Mensch.'); }
  else await say(w, 'Immer noch HALT.');
  for (;;) {
    const c = await choose([
      { id: 'zu', text: 'Ich muss zu Lila Tentakel.' },
      { id: 'muede', text: 'Du siehst müde aus.' },
      { id: 'wer', text: 'Wen lässt du denn überhaupt rein?' },
      { id: 'pause', text: 'Machst du nie Pause?' },
      { id: 'bye', text: 'Bis dann.' },
    ]);
    if (c === 'bye') { await say(l, 'Bis dann.'); await say(w, 'Ich bleibe hier. Für immer. Juhu.'); return; }
    if (c === 'zu') {
      await say(l, 'Ich muss zu Lila Tentakel.');
      await say(w, 'Das sagen alle. Die meisten werden dann Hofnarr. Oder Fußhocker.');
      await say(l, 'Ich wäre ein toller Fußhocker.'); await say(w, 'Das sagen auch alle.');
    }
    if (c === 'muede') {
      await say(l, 'Du siehst müde aus.');
      await say(w, 'Dreifachschicht. Seit vierzig Jahren.');
      await say(w, 'Und Kaffee ist verboten. Seine Lilaheit sagt, Kaffee macht Menschen aufmüpfig. Und Wachen auch.');
      await say(l, 'Und wenn ich dir einen bringe?');
      await say(w, 'Dann müsste ich dich melden. Mit zitternden Saugnäpfen. Aber ich würde es tun.');
    }
    if (c === 'wer') {
      await say(l, 'Wen lässt du denn überhaupt rein?');
      await say(w, 'Nur Tentakel. Echte Tentakel! Die erkenne ich sofort: an der Form, an der Farbe – und am Lachen.');
      await say(w, 'Seine Lilaheit lacht so: MUAHAHA… ha. Hm. Bei ihm klingt das böser. Mit Echo. Ich kann das nicht.');
      await say(w, 'Wer nicht lacht wie Seine Lilaheit, kommt nicht rein. Deshalb stehe ich auch hier draußen.');
      fl().lachTest = 1;
    }
    if (c === 'pause') {
      await say(l, 'Machst du nie Pause?');
      await say(w, 'Pause gibt es nur, wenn Seine Lilaheit es befiehlt. Persönlich. Ist in vierzig Jahren nicht passiert.');
      await say(l, 'Persönlich. Merke ich mir.');
    }
  }
};
ACT.lila.talk = async () => {
  const p = 'lila', l = 'laverne';
  await say(p, 'Was willst du, Mensch? Ich bin beschäftigt. Mit Herrschen.');
  for (;;) {
    const c = await choose([
      { id: 'auf', text: 'Gib auf, Lila!' },
      { id: 'hunger', text: 'Hast du eigentlich Hunger?' },
      { id: 'warum', text: 'Warum willst du immer die Welt erobern?' },
      { id: 'bye', text: 'Ich gehe dann mal.' },
    ]);
    if (c === 'bye') { await say(l, 'Ich gehe dann mal.'); await say(p, 'Ja, lauf nur! Ich herrsche dann hier weiter. Allein.'); await say(p, '...Ganz allein.'); return; }
    if (c === 'auf') {
      await say(l, 'Gib auf, Lila!');
      await say(p, 'Aufgeben? ICH? Ich habe einen Thron, eine Statue und ARME! Was hast du? Ringelsocken.');
      await say(l, 'Die Socken sind sehr gut.');
    }
    if (c === 'hunger') {
      await say(l, 'Hast du eigentlich Hunger?');
      await say(p, 'Ich habe Hunger nach MACHT!');
      await say(p, '...Und nach Toast. Aber das bleibt unter uns.');
    }
    if (c === 'warum') {
      await say(l, 'Warum willst du immer die Welt erobern?');
      await say(p, 'Weil sie da ist! Und weil mein Bruder sonst sagt, ich hätte keine Hobbys.');
    }
  }
};

// ============================================================
//  Räume betreten, Ankunft, Intro, Tipps
// ============================================================
ROOMS.vorraum.onEnter = async () => {
  if (!fl().guardGone && !fl().seenGuard) { fl().seenGuard = true; await say('wache', 'HALT! Wer da? Ach, ein Mensch. Bleib, wo du bist. Ich habe einen Speer. Und Dienstvorschriften.'); }
};
ROOMS.thron.onEnter = async () => {
  if (fl().seenLila) return;
  fl().seenLila = true;
  if (!fl().wacheGelacht) {   // alte Spielstände: die Wache ist noch mit Kaffee weggelockt worden
    await say('lila', 'Ein Mensch in meinem Thronsaal? Wie bist du an der Wache vorbei... Ach. Kaffee, was?');
    await say('lila', 'Ich habe es immer gesagt: Kaffee ist der Untergang der Disziplin!');
    return;
  }
  await say('lila', 'Ein Tentakel in Flaggenstoff? … Moment. Da guckt eine NASE raus! Ein Mensch im Kostüm!');
  await say('lila', 'Wie bist du an meiner Wache vorbeigekommen?');
  await say('laverne', 'Ich habe gelacht wie du.');
  await say('lila', 'MUAHAHAHA?');
  Sound.sfx('evillaugh'); await wait(2100);
  await say('laverne', 'Ungefähr so.');
  await say('lila', '… Deins ist besser. Das ist unverzeihlich.');
};
const ARRIVALS = {
  hoagie: async () => {
    await say('hoagie', 'Whoa. 1776. Riecht nach Pferd. Und nach Freiheit. Aber hauptsächlich nach Pferd.');
    await say('hoagie', 'Dr. Fred meinte, Oma Gertrude wohnt hier im Gasthaus. Ich soll mir ihr Freundlichkeits-Brot besorgen.');
  },
  laverne: async () => {
    await say('laverne', 'Lila Himmel, lila Türme, lila Statue. Ich glaube, ich bin richtig.');
    await say('laverne', 'Irgendwo hier thront Lila. Und Dr. Fred braucht eine Energiezelle für seinen Toaster.');
  },
};
async function INTRO() {
  G.inIntro = true;
  fl().kloH = fl().kloL = 1;   // im Labor stehen drei Chrono-Klos (js/kostuem.js)
  await warmRoom(me().room);   // im Echtzeit-3D erst das Labor laden, dann einblenden
  G.titelKarte = { t0: G.t, dauer: 4600, text: 'Fünf Jahre nach dem großen Tentakel-Tag ...', kapitel: 'Kapitel 1' };   // Kapitelkarte (js/vorspann.js)
  await fadeTo(0, 700);
  await wait(3900); G.titelKarte = null;
  await say('drfred', 'ENDLICH! Mein Gut-O-Mat ist fertig!');
  await say('drfred', 'Ein Toast daraus, und selbst der bösartigste Schurke wird lieb und nett!');
  await say('bernard', 'Es ist ein... Toaster, Dr. Fred.');
  await say('drfred', 'Ein GUT-O-MAT! Und keine Sekunde zu früh: Lila Tentakel ist durchs Chrono-Klo abgehauen.');
  await say('drfred', 'Laut meinen Berechnungen regiert er in zweihundert Jahren schon wieder die Welt.');
  await say('hoagie', 'Klassiker.');
  await say('drfred', 'Leider hat Lila meine Energiezelle geklaut und das letzte Freundlichkeits-Brot aufgefressen.');
  await say('drfred', 'Das Rezept stammt von meiner Ur-Ur-Ur-Ur-Oma Gertrude. Aus dem Jahr 1776.');
  await say('laverne', 'Also: Strom aus der Zukunft, Brot aus der Vergangenheit. Und ich darf den Tentakel füttern?');
  await say('drfred', 'Exakt! Hoagie reist ins Jahr 1776, Laverne in die Zukunft. Bernard bleibt hier am Gut-O-Mat.');
  await say('bernard', 'Warum muss ICH immer hierbleiben?');
  await say('drfred', 'Weil du als Einziger die Gebrauchsanweisung lesen kannst.');
  await say('drfred', 'Und damit keiner drängelt: Für jeden ein eigenes Chrono-Klo! Drei Stück, im Großhandel. Mit Mengenrabatt!');
  await say('hoagie', 'Dixi-Klos mit Antenne. Das ist so ziemlich das Coolste, was ich je gesehen habe.');
  await say('bernard', 'Sie haben drei Zeitmaschinen aus Baustellenklos gebaut.');
  await say('drfred', 'Aus den BESTEN Baustellenklos! Los, los, ab ins Klo!');
  // jeder in sein Klo: die Reise-Klos fliegen mit in ihre Zeit (dort stehen sie als Plumpsklo und als Klo 3000)
  const reise = async (who, klo, flag, x) => {
    G.camFokus = x;   // Kamera schwenkt mit zum Klo (breite Bildschirme zeigen nur einen Teil des Labors)
    await walkTo(who, x, 362);
    ACT[who].visible = false; Sound.sfx('door'); await wait(450);
    Sound.sfx('flush'); G.kloAnim = { obj: klo, t: G.t }; await wait(700);
    fl()[flag] = 0; Sound.sfx('warp'); shake(500, 3); await wait(900);
    G.camFokus = null;
  };
  await say('hoagie', 'Bis gleich, Leute! Oder bis vor 250 Jahren.');
  await reise('hoagie', 'reiseklo_h', 'kloH', 905);
  Object.assign(ACT.hoagie, { room: 'garten1776', x: 750, y: 394, dir: -1, visible: true });
  await say('drfred', 'Das Klo reist natürlich mit. Im Jahr 1776 tarnt es sich als Plumpsklo. Niemand wird etwas merken!');
  await say('laverne', 'Ich nehme mein Stethoskop mit. Falls die Zukunft einen Herzschlag hat.');
  await reise('laverne', 'reiseklo_l', 'kloL', 669);
  Object.assign(ACT.laverne, { room: 'fgarten', x: 220, y: 394, dir: 1, visible: true });
  await say('drfred', 'Und Lavernes Klo landet im Zukunftsgarten. Dort heißt es Klo 3000. Mit Sitzheizung!');
  await say('bernard', 'Und mein Klo?');
  await say('drfred', 'Deins bleibt hier, Junge. Es ist die Poststelle!');
  await say('drfred', 'Ach, übrigens: Die Klos sind jetzt nur noch für Gegenstände kalibriert.');
  await say('bernard', 'Das heißt?');
  await say('drfred', 'Ihr könnt euch Sachen hin- und herschicken. Selbst zurückkommen geht erst, wenn Lila geheilt ist.');
  await say('bernard', 'Das hätten Sie vielleicht VORHER sagen können.');
  await say('drfred', 'Hätte, hätte, Zeitmaschinenkette!');
  fl().kloH = fl().kloL = 0; G.camFokus = null;
  G.inIntro = false;
}
async function INTRO_TIP() {
  if (HK.an) {   // hochkant: das Pult erklären
    await say(null, 'Links der Stick zum Laufen, rechts der grüne Pfeil zum Springen: zweimal für den Doppelsprung, halten zum Gleiten.');
    await say(null, 'Der breite Knopf oben im Pult benutzt, was gerade in der Nähe ist. Toast wirft, der blaue Pfeil flitzt.');
    await say(null, 'Gegenstand im Pult antippen, dann ein Ziel im Bild – oder ein Gesicht: ab durchs Chrono-Klo in eine andere Zeit.');
    return;
  }
  if (modernUI() && (G.pointer === 'touch' || COARSE)) {
    await say(null, 'Tippen: hingehen oder die passende Aktion. Lange drücken: Standard-Aktion. Mit dem Stick links läufst du selbst, rechts springst du.');
    await say(null, 'Tasche unten links antippen, Gegenstand wählen, dann ein Ziel – oder ein Gesicht unten rechts: ab durchs Chrono-Klo in eine andere Zeit.');
    return;
  }
  if (modernUI() && typeof echt3dAktiv === 'function' && echt3dAktiv() && G.pointer !== 'touch') {   // 3D: direkt steuern
    const pad = G.pointer === 'pad';
    await say(null, pad ? 'Linker Stick: laufen. A: springen, zweimal für den Doppelsprung, halten zum Gleiten. X: benutzen. LT: flitzen. RT: Toast werfen.'
      : 'WASD: laufen. Leertaste: springen, zweimal für den Doppelsprung, halten zum Gleiten. E: benutzen. Umschalt: flitzen. Q: Toast werfen.');
    await say(null, 'Klicken geht genauso: links = hingehen oder benutzen, rechts = alle Aktionen. Nicht weiter? ' + (pad ? 'Y' : 'H') + ' gibt einen Tipp.');
    await say(null, 'Gegenstand in der Tasche anklicken (I), dann ein Ziel – oder ein Gesicht unten rechts: ab durchs Chrono-Klo in eine andere Zeit.');
    return;
  }
  if (modernUI()) {
    await say(null, 'Linksklick: hingehen oder die passende Aktion. Rechtsklick: alle Aktionen für ein Ding.');
    await say(null, 'Inventar: Maus an den unteren Rand oder Taste I. Gegenstand anklicken, dann ein Ziel – oder ein Gesicht unten rechts: ab durchs Chrono-Klo in eine andere Zeit.');
    return;
  }
  await say(null, 'Unten rechts wechselst du zwischen Bernard, Hoagie und Laverne.');
  await say(null, 'Gegenstände schickst du am Chrono-Klo durch die Zeit: "Gib" anklicken, Gegenstand wählen, dann ein Gesicht.');
}
function hintText() {
  const f = fl(), w = whereItem;
  if (!f.zucker) return 'Gertrude im Jahr 1776 fehlt Zucker. Bernard: An der Rezeption in der Lobby steht eine Zuckerdose.';
  if (!f.brot) {
    const z = w('zucker');
    if (z === 'bernard') return 'Bernard soll den Würfelzucker im Labor durchs Chrono-Klo an Hoagie schicken.';
    if (z === 'laverne') return 'Laverne hat den Zucker? Schick ihn weiter an Hoagie!';
    return 'Hoagie: Gib Gertrude im Gasthaus den Würfelzucker.';
  }
  if (!f.tree) {
    const pre = 'Die Energiezelle in der Zukunft hängt zu hoch. Ein Baum, den man 1776 pflanzt, wäre heute riesig. ';
    if (!f.apfel) return pre + 'Hoagie: Nimm einen Apfel aus der Obstschale.';
    if (has('apfel', 'hoagie') || w('apfel')) return 'Hoagie: Iss den Apfel (Benutze Apfel). Die Kerne brauchst du noch.';
    if (!f.schaufel) return 'Hoagie: Im Garten lehnt eine Schaufel am Zaun.';
    if (!f.beet) return 'Hoagie: Grab mit der Schaufel ein Loch in den Erdfleck im Garten.';
    if (f.beet === 1) return 'Hoagie: Pflanz den Apfelbutzen ins Loch.';
    if (!w('wasser')) return 'Hoagie: Nimm den Eimer vom Brunnen und benutze ihn mit dem Brunnen.';
    return 'Hoagie: Gieß den Erdhügel mit dem Eimer voll Wasser.';
  }
  if (!f.zelle) return 'Laverne: Kletter auf den riesigen Apfelbaum im Zukunftsgarten und hol die Energiezelle aus der Laterne.';
  if (!f.cellIn) {
    const z = w('zelle');
    if (z === 'bernard') return 'Bernard: Setz die Energiezelle in den Gut-O-Mat ein.';
    return 'Schick die Energiezelle durchs Chrono-Klo an Bernard.';
  }
  if (!f.breadIn && !f.toast) {
    const b = w('brot');
    if (b === 'bernard') return 'Bernard: Steck das Freundlichkeits-Brot in den Gut-O-Mat.';
    if (b === 'hoagie') return 'Hoagie: Schick das Brot vom Plumpsklo im Garten an Bernard.';
    return 'Schick das Brot an Bernard.';
  }
  if (!f.toast && f.regler !== 'good') return 'Bernard: Der Regler am Gut-O-Mat steht auf SUPERBÖSE. Dreh ihn um!';
  if (!f.toast) return 'Bernard: Zieh den Hebel am Gut-O-Mat.';
  if (!f.guardGone) {
    // Kostüm: Schnittmuster vom Plakat, Gertrude näht es mit Kaffee, es wird zur Ur-Fahne und weht in der Zukunft
    if (!f.fahne) {
      if (!f.musterBeiGertrude) {
        if (!f.plakatWeg) return f.lachTest ? 'Laverne: Die Wache lässt nur Tentakel durch. Lies das Plakat im Palast-Vorraum genau – ganz unten steht etwas Kleingedrucktes.'
          : 'Die Wache im Palast lässt nur Tentakel durch. Laverne: Lies das Plakat im Palast-Vorraum ganz genau.';
        const m = w('schnittmuster');
        if (m === 'hoagie') return 'Hoagie: Gib Oma Gertrude im Gasthaus das Schnittmuster. Sie kann nähen.';
        return `${m === 'bernard' ? 'Bernard' : 'Laverne'}: Schick das Schnittmuster durchs Klo an Hoagie. Oma Gertrude im Jahr 1776 kann nähen.`;
      }
      if (!f.muenze) return 'Oma Gertrude ist zu müde zum Nähen – sie braucht Kaffee. Bernard: In Sofaritzen findet man oft Kleingeld.';
      if (!f.kaffee) return 'Bernard: Kauf mit der Münze einen Kaffee am KAFFEE-O-MAT in der Lobby.';
      if (w('kaffee') !== 'hoagie') return 'Schick den Kaffee an Hoagie. Oma Gertrude näht nur mit Koffein.';
      return 'Hoagie: Gib Oma Gertrude den Kaffee.';
    }
    if (!f.kostuem) return 'Laverne: Am Fahnenmast im Zukunftsgarten weht jetzt die Ur-Fahne von 1776. Hol sie ein – sie sieht sehr nach Kostüm aus.';
    if (!f.lachkiste) {
      if (!f.clownPlatt) {
        const sc = w('schere');
        if (sc === 'hoagie') return 'Hoagie: Schick Gertrudes Schneiderschere an Bernard.';
        if (sc === 'laverne') return 'Laverne: Schick die Schneiderschere an Bernard.';
        if (!f.lachHinweis) return 'Die Wache will ein böses Lachen hören. Bernard: Im Konferenzsaal neben der Lobby steht ein aufblasbarer Clown, der lacht. Drück mal auf seine Nase.';
        return 'Bernard: Die Lach-Box steckt im Bauch des aufblasbaren Clowns. Stich ihn mit Gertrudes Schneiderschere an.';
      }
      return 'Bernard: Nimm die Lach-Box aus dem platten Clown im Konferenzsaal.';
    }
    if (w('lachkiste') !== 'laverne') return 'Schick die Lach-Box an Laverne. Ihr Schalter steht auf BÖSES LACHEN.';
    if (!f.kostuemAn) return 'Laverne: Zieh das Tentakel-Kostüm an (Benutze Kostüm).';
    return 'Laverne: Spiel der Wache im Palast-Vorraum die Lach-Box vor.';
  }
  if (w('toast') !== 'laverne') return 'Schick den Gut-Toast an Laverne!';
  return 'Laverne: Ab in den Thronsaal und gib Lila den Toast!';
}
async function showHint() { await cutscene(() => say(null, 'Tipp: ' + hintText())); }

// Test- und Debug-Zugang (z. B. für automatische Durchspiel-Tests)
window.TT = { G, ACT, ROOMS, OBJ, ITEMS, runSentence, switchChar, startNew, goRoom, fl: () => fl(), hintText };

// Start erst, wenn alle Skripte geladen sind (gaeste.js ergänzt Figuren und Räume)
window.addEventListener('DOMContentLoaded', boot);
