'use strict';
// ============================================================
//  Tentakel-Toast – Wilma, Pelle, Juno und die Baronin reden wie sie selbst
//  Wilma Zwirn: Aufzugführerin a. D., sagt Stockwerke an und drückt jeden Knopf. Pelle Pauke: Paketbote, trägt alles,
//  fürchtet Türklingeln. Juno Quint: Klavierstimmerin, hört, ob etwas schief klingt. Gilt nur mit den neuen Helden
//  (Extras → „Helden“); mit den alten bleibt jeder Satz, wie er war.
// ============================================================
{
  const eigen = (liste, neu) => { for (const id in neu) { const alt = liste[id]; Object.defineProperty(liste, id, { configurable: true, enumerable: true, get: () => eigeneAn() ? neu[id] : alt }); } };
  eigen(BIOS, {
    bernard: { role: 'Aufzugführerin a. D. · Gegenwart', bio: 'Wilma, 71. Muss jeden Knopf drücken, der rote zählt doppelt. Was sie braucht, zieht sie aus dem Haar.' },
    hoagie: { role: 'Paketbote · Jahr 1776', bio: 'Pelle, 44. Trägt Pakete, Klaviere und Kollegen. Vergisst nur, wohin. Fürchtet sich vor Türklingeln.' },
    laverne: { role: 'Klavierstimmerin · Zukunft', bio: 'Juno, 29. Hört, wo die Zeit verstimmt ist. Kann nicht lügen, ohne schief zu singen.' },
    lila: { role: 'Herrscherin der Welt · Zukunft', bio: 'Knäckebrot, weit über dem Datum. Will alles Brot der Weltgeschichte trocknen. Größte Angst: ein Glas Milch.' },
  });
  eigen(IDLE, {
    bernard: ['Zwischenstopp. Bitte nicht an die Türen lehnen.', 'Irgendwo hier muss doch ein Knopf sein …', 'Vierzig Jahre Aufzug. Warten kann ich.', 'Nächster Halt: irgendwas. Hauptsache, es geht weiter.'],
    hoagie: ['Kurze Verschnaufpause. Das Paket verschnauft auch.', 'Wo wollte ich das noch mal abgeben?', 'Hat da was geklingelt? Sag, dass da nichts geklingelt hat.', 'Ich stell mich mal hier ab. Vorsicht, zerbrechlich.'],
    laverne: ['Hörst du das? Eben. Nichts. In Fis.', 'Der Boden knarzt einen Viertelton zu tief.', 'La, la, laaa … nein, der Raum hat keine Ahnung.', 'Ich könnte die Stille nachstimmen.'],
  });
  eigen(LOOK_AGAIN, {
    bernard: ['Da waren wir schon. Gleiche Etage, gleiche Auslage.', 'Kein Knopf dran. Auch beim dritten Mal nicht.', 'Wir halten hier nicht noch einmal.'],
    hoagie: ['Schon zugestellt. Der Nächste bitte.', 'Immer noch dasselbe Ding. Immer noch keine Unterschrift.', 'Wenn ich es noch länger anschaue, muss ich es tragen.'],
    laverne: ['Klingt genau wie vorhin.', 'Da capo? Na gut. Nein, wirklich nichts Neues.', 'Dritte Wiederholung. Das Publikum wird unruhig.'],
  });
  eigen(FUNK_REPLY, {
    bernard: ['Rohrpost! Wie im Kaufhaus, nur feuchter.', 'Angekommen im richtigen Stockwerk.', 'Ich antworte, sobald ich den richtigen Knopf finde.'],
    hoagie: ['Empfang bestätigt. Ohne Klingeln. Danke.', 'Zustellung durchs Klo. Und ich schleppe mich ab.', 'Ich schreib zurück. Mit Feder. Dauert.'],
    laverne: ['Das Rauschen war in A-Dur. Schön.', 'Ich antworte mit einem Ton. Halt das Ohr ans Rohr.', 'Post! Für mich!'],
  });
  eigen(FALLBACK, {
    bernard: { pick: ['Das passt nicht mehr ins Haar.', 'Das bleibt schön auf dieser Etage.'], open: ['Die Tür klemmt. Und ich kenne mich mit Türen aus.'], close: ['Ist schon geschlossen. Bitte zurücktreten.'], push: ['Ich drücke ja schon. Es ist nur leider kein Knopf.'], pull: ['Rührt sich nicht. Muss von der Haustechnik kommen.'], talk: ['Guten Tag! In welches Stockwerk? … Schweigsamer Fahrgast.'], use: ['Dafür hat mir keiner den Schlüssel gegeben.', 'Das fährt so nirgendwohin.'], give: ['Das brauche ich noch. Es hält die Frisur.'], look: ['Ganz gewöhnliche Auslage.'] },
    hoagie: { pick: ['Dafür hab ich keinen Lieferschein.', 'Nicht adressiert. Nehm ich nicht mit.'], open: ['Ich öffne grundsätzlich keine fremden Sachen.'], close: ['Schon zugeklebt.'], push: ['Und … hopp! Nein. Das ist festgewachsen.'], pull: ['Kommt nicht mit. Und mit mir kommt sonst sogar ein Klavier mit.'], talk: ['Hallo? Paket für … dich? Nein? Auch gut.'], use: ['Steht nichts von in der Dienstanweisung.'], give: ['Das ist noch nicht zugestellt.'], look: ['Etwa zwölf Kilo. Sperrgut.'] },
    laverne: { pick: ['Nein. Es klingt, als wollte es bleiben.', 'Das lasse ich liegen. Es brummt.'], open: ['Geht nicht auf. Klemmt in Moll.'], close: ['Schon zu. Schöner satter Schluss.'], push: ['Es gibt keinen Ton von sich. Unhöflich.'], pull: ['Nichts. Nicht mal ein Quietschen. Schade, ich mag Quietschen.'], talk: ['Es schweigt. Aber sehr sauber gestimmt.'], use: ['Diese beiden ergeben zusammen eine furchtbare Harmonie.'], give: ['Meins. Und das war jetzt nicht gelogen, hörst du?'], look: ['Hm. Klingt langweiliger, als es aussieht.'] },
  });
  const neu = {
    'Bernard. Genie, Nerd, Hüter des Gut-O-Maten.': 'Wilma. Aufzugführerin, Knopfdrückerin, Hüterin des Gut-O-Maten.',
    'Hoagie. Roadie, Philosoph, Feinschmecker.': 'Pelle. Paketbote, Lastenträger, Klingelflüchtling.',
    'Laverne. Medizinstudentin mit sehr eigenen Interessen.': 'Juno. Klavierstimmerin mit sehr feinen Ohren.',
    'Mein Stethoskop. Aus der Uni mitgehen lassen. Für die Wissenschaft.': 'Mein Stethoskop. Eigentlich für Klaviere. Die lügen nämlich, wenn man nur zuhört.',
    'Hey, meine Kappe wird nass!': 'Hey, mein Schnurrbart wird nass!',
    // Ankunft an der Villa
    'Endstation! Alle aussteigen – die Tour ist hiermit offiziell vorbei.': 'Lieferung an die Villa: zwei Personen, ein Paket, einmal Übergepäck. Das Übergepäck bin ich.',
    'Sieben Schlaglöcher. Ich habe jedes einzelne gezählt. Mit dem Kopf.': 'Sieben Schlaglöcher. In der Reihenfolge fast eine Melodie. Das vierte war zu tief.',
    'Laut Brief erwartet uns Dr. Fred im Labor. „SOFORT!!!“ – mit drei Ausrufezeichen. Für seine Verhältnisse ist das fast höflich.': 'Erdgeschoss, bitte aussteigen! Laut Brief erwartet uns Dr. Fred im Labor. „SOFORT!!!“ Drei Ausrufezeichen. Also Kellergeschoss.',
    'Alter. Guckt mal nach oben. Da filmt uns ein Tentakel. Von einer Wolke.': 'Guckt mal nach oben. Da filmt uns ein Tentakel. Von einer Wolke. Wo soll ich da klopfen?',
    'Huhu, Kamera! Darf ich dich später füttern?': 'Huhu, Kamera! Du surrst ein bisschen schief. Ich hab da was für dich.',
    'Na schön. Rein da, bevor es noch Autogramme will.': 'Na schön. Rein da! Und die Klingel überlasst ihr mir, das ist ein Knopf.',
    // Wie alles begann
    'Bruder, trink das nicht! Das kommt aus Dr. Freds Glibber-O-Mat!': 'Nicht trinken, Baronin! Das kommt aus Dr. Freds Glibber-O-Mat!',
    'Ach was. Ein Schlückchen Fluss hat noch keinem geschadet.': 'Ach was. Ich bin Knäckebrot. Mich weicht nichts auf.',
    'Oh nein. Nicht schon wieder Arme.': 'Oh nein. Jetzt krümelt sie auch noch vor Größenwahn.',
    // Aufbruch in die Zeit
    'Exakt! Hoagie holt das Brot bei meiner Ur-Ur-Ur-Ur-Oma Gertrude, Jahr 1776. Laverne holt die Energiezelle.': 'Exakt! Pelle holt das Brot bei meiner Ur-Ur-Ur-Ur-Oma Gertrude, Jahr 1776. Juno holt die Energiezelle.',
    'Klassiker.': 'Den hab ich mal geliefert. Der hat damals schon gebrummt.',
    'Also: Strom aus der Zukunft, Brot aus der Vergangenheit. Und ich darf den Tentakel füttern?': 'Also: Strom aus der Zukunft, Brot aus der Vergangenheit. Klingt nach einem Dreiklang.',
    'Warum muss ICH immer hierbleiben?': 'Und ich bleibe hier? Bei all den Knöpfen? … Einverstanden.',
    'Dixi-Klos mit Antenne. Das ist so ziemlich das Coolste, was ich je gesehen habe.': 'Dixi-Klos mit Antenne. Ohne Klingel. Das ist die schönste Tür, die ich je gesehen habe.',
    'Bis gleich, Leute! Oder bis vor 250 Jahren.': 'Expresslieferung! Bis gleich. Oder bis vor 250 Jahren.',
    'Ich nehme mein Stethoskop mit. Falls die Zukunft einen Herzschlag hat.': 'Ich nehme mein Stethoskop mit. Falls die Zukunft aus dem Takt ist.',
    'Und mein Klo?': 'Und mein Aufzug? Pardon, mein Klo?',
    'Whoa. 1776. Riecht nach Pferd. Und nach Freiheit. Aber hauptsächlich nach Pferd.': 'So. 1776. Riecht nach Pferd. Und kein einziges Haus hat eine Klingel. Ich bleibe hier.',
    'Funktioniert. Schade, ich hatte gehofft, er explodiert wenigstens ein bisschen.': 'Funktioniert. Und hört ihr das? Reiner Akkord.',
    // Klo-Funk
    'Mann, hier gibt’s keinen Kühlschrank. Nur einen Keller. Mit Rüben.': 'Hier gibt’s keine Hausnummern. Ich stelle jetzt einfach überall Rüben zu.',
    'Grüß die Zukunft! Gibt’s da Hoverboards? Sag Ja.': 'Grüß die Zukunft! Gibt’s da noch Türklingeln? Sag Nein.',
    'Hast du dir die Hände gewaschen, bevor du das Klo benutzt hast? Also … das andere Klo?': 'Hast du dein Klo auf dieser Etage abgeschlossen? Es zieht bis in die Gegenwart.',
    'Bitte nichts Lebendiges durchs Klo schicken. Dr. Fred bekommt sonst wieder Ideen.': 'Ich habe im Labor einen roten Knopf gefunden. Und noch einen. Es ist der schönste Tag meines Lebens.',
    'Mir ist langweilig. Darf ich die Wache sezieren? Nur ein bisschen?': 'Die Wache schnarcht in Es-Dur. Darf ich sie umstimmen? Nur ein bisschen?',
    'Ich hab einen Tentakel gefragt, ob er Knochen hat. Er war beleidigt.': 'Ich hab einem Tentakel gesagt, er singt schief. Er war beleidigt. Er sang gar nicht.',
    // Die Baronin
    'Die Welt gehört mir! Und der Rest auch!': 'Die Welt gehört mir! Und alles, was darin noch weich ist, nicht mehr lange!',
    'Muahaha. Ha. Hm. Das muss ich noch üben.': 'Muahaha. Ha. *krümel* Verflixt.',
    'Unterwerfung ist auch nur eine Form von Ordnung.': 'Weichheit ist eine Phase. Ich bin das Ergebnis.',
    'Wer hat meine Statue geputzt? Sie glänzt nicht genug!': 'Riecht hier jemand nach Milch? WER HAT MILCH?',
  };
  for (const k in neu) EIGEN_SATZ.set(k, neu[k]);
}
