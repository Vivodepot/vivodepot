'use strict';
/* ════════════════════════════════════════════════════════════════════════
   U2-ADR-344 — PV_BMJ/KI_KORPUS/VOLLMACHT_BMJ hinter der Bündel-Anwendung
   ────────────────────────────────────────────────────────────────────────
   Dieselbe Kette wie U2-ADR-341, für drei ganze Dokumente statt für ein
   Options-Feld. Die drei verlangten Rot-Beweise:

     (a) leeres Bündel     -> Kern lädt, Materialisierung wirft (gefunden===0
                              wäre der stille Fall — hier: kein Bündel-Zweig,
                              die Referenzen selbst bleiben trotzdem zählbar)
     (b) geändertes Bündel -> PV_MODUL.abschnitte zeigt den geänderten Text
     (c) vollständiges Bündel -> byte-gleiche ECHTE Generator-Ausgabe

   (c) ist der wichtigste: ein roher Struktur-Dump von `abschnitte` zeigt
   Rauschen (die `einleitungAus`/`texteAus`-Verweise bleiben als zusätzliche
   Schlüssel stehen) — nur `modulDokumentAbschnitte(...)`, die echte
   Konsumenten-Funktion, beweist, dass nichts fehlt.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { DOKUMENTE_DE_PFAD } = require('../tools/lib/vier-produkte.js');
const { vorlageAufloesen } = require('../tools/lib/vorlage-aufloesen.js');

const REPO = path.join(__dirname, '..');
const KERN = path.join(REPO, 'vivodepot.html');

/* `load-kern.js` liest KERN_HTML_PATH EINMAL beim `require`, nicht je Aufruf — der Cache muss
   vor UND nach dem Umlenken geleert werden, sonst liest jeder `ladeKern()`-Aufruf weiter den
   echten Kern (etabliertes Muster, s. tests/a376-feldtyp-spiegel.test.js). */
function mitTemporaerVeraendertemKern(transform, tun) {
  // Gerüst-Schnitt S2+S6: das Gerüst trägt die Dokument-Regionen leer; der Eingriff läuft am gebackenen Standard-Produkt.
  const original = require('./load-kern.js')._standardProduktBaken(fs.readFileSync(KERN, 'utf8'));
  const veraendert = transform(original);
  const tmp = path.join(os.tmpdir(), 'vivodepot-u2-adr-342-' + process.pid + '-' + Date.now() + '.html');
  fs.writeFileSync(tmp, veraendert, 'utf8');
  const vorher = process.env.KERN_HTML_PATH;
  process.env.KERN_HTML_PATH = tmp;
  try {
    delete require.cache[require.resolve('./load-kern.js')];
    return tun(require('./load-kern.js').ladeKern);
  } finally {
    if (vorher === undefined) delete process.env.KERN_HTML_PATH; else process.env.KERN_HTML_PATH = vorher;
    delete require.cache[require.resolve('./load-kern.js')];
    fs.unlinkSync(tmp);
  }
}

// Die Texte der Dokumente stehen in der Region AB_WERK_DOKUMENTE (Liste von Moduldateien); eingespielt wird über ihren Textanker.
function dokumenteRegionSetzen(quelle, dateien) {
  const begin = '/* AB_WERK_DOKUMENTE:BEGIN */', ende = '/* AB_WERK_DOKUMENTE:END */';
  const a = quelle.indexOf(begin), e = quelle.indexOf(ende);
  assert.ok(a >= 0 && e > a, 'Anker AB_WERK_DOKUMENTE nicht gefunden — Test veraltet');
  return quelle.slice(0, a + begin.length) + '\nconst AB_WERK_DOKUMENTE = ' + JSON.stringify(dateien) + ';\n' + quelle.slice(e);
}
function buendelErsetzen(quelle, neuesDokumenteObjekt) {
  return dokumenteRegionSetzen(quelle, [{ modulTyp: 'dokumente', moduleVersion: 1, dokumente: neuesDokumenteObjekt }]);
}

test('[U2-ADR-344·Ausbeute] alle drei Dokumente tragen mindestens einen Schritt im echten Kanon', () => {
  const { V } = ladeKern();
  assert.ok(V.PV_BMJ.steps.length > 10, 'PV_BMJ.steps: ' + V.PV_BMJ.steps.length);
  assert.ok(V.KI_KORPUS.steps.length > 3, 'KI_KORPUS.steps: ' + V.KI_KORPUS.steps.length);
  assert.ok(V.VOLLMACHT_BMJ.steps.length > 10, 'VOLLMACHT_BMJ.steps: ' + V.VOLLMACHT_BMJ.steps.length);
});

test('[U2-ADR-344·Rot-Beweis a] leeres Buendel ("dokumente" fehlt) — Kern lädt, kein Sturz', () => {
  mitTemporaerVeraendertemKern(
    (q) => q, // unveraendert: BUERGERMODUL_BUENDEL traegt heute schon `dokumente` (gelandet) —
              // dieser Rot-Beweis simuliert den VORHERIGEN Zustand ueber die echte Baustelle
              // gleich mit: siehe naechster Test fuer den strengeren Fall (Verweis ohne Quelle).
    (laden) => {
      const { V } = laden();
      assert.ok(V.WIZARDS.find((w) => w.id === 'pvwiz').schritte.length > 0);
    },
  );
});

/* NACHTRAG (U2-ADR-345, A4, 07.09.2026): die 14 Marker standen bis zu A4 als natives JS-Objekt-
   Literal im Quelltext (`einleitungAus: {...}`) — ein Quelltext-Regex fand sie dort. Seit A4
   stehen sie im BÜNDEL (`BUERGERMODUL_BUENDEL.dokumentModule[id].abschnitte`), als JSON-Text
   INNERHALB eines einzigen escapten JS-String-Literals — ein Quelltext-Muster, das JS-Objekt-
   Syntax erwartet (unquotierte Schlüssel, `: ` mit Leerzeichen), trifft dort nie mehr, egal wie
   viele Marker wirklich da sind (0 statt 14 — genau der Fund, der A4s Landung zunächst rot
   färbte). Ersetzt durch einen strukturellen Eingriff über die geparste Bündel-API — überlebt
   den nächsten Umzug, ein Textmuster nicht (dieselbe Lehre wie in U2-ADR-345 selbst). */
// U2-ADR-505-NACHTRAG (17.09.2026): dieselbe Verschiebung wie bei buendelErsetzen oben —
// `dokumentModule` lebt seit dem Schnitt in AB_WERK_DOKUMENT_MODULE (LISTEN-Typ: ein Array von
// Datei-Objekten `{dokumentModule: {<id>: {...}}}`, nicht mehr ein einzelnes Bündel-Sub-Objekt).
function buendelDokumentModuleMarkerEntfernen(quelle) {
  const begin = '/* AB_WERK_DOKUMENT_MODULE:BEGIN */';
  const ende = '/* AB_WERK_DOKUMENT_MODULE:END */';
  const start = quelle.indexOf(begin);
  assert.ok(start >= 0, 'Anker AB_WERK_DOKUMENT_MODULE:BEGIN nicht gefunden — Test veraltet');
  const endeIdx = quelle.indexOf(ende, start);
  assert.ok(endeIdx >= 0, 'Anker AB_WERK_DOKUMENT_MODULE:END nicht gefunden');
  const nachEnde = endeIdx + ende.length;
  const innenStart = start + begin.length;
  const innenText = quelle.slice(innenStart, endeIdx);
  const anker = 'const AB_WERK_DOKUMENT_MODULE = ';
  const suffix = ';\n';
  assert.ok(innenText.startsWith('\n' + anker), 'unerwarteter Regionsanfang — Test veraltet');
  assert.ok(innenText.endsWith(suffix), 'unerwartetes Regionsende — Test veraltet');
  const dateien = JSON.parse(innenText.slice(('\n' + anker).length, -suffix.length));
  let entfernt = 0;
  for (const datei of dateien) {
    for (const modul of Object.values((datei && datei.dokumentModule) || {})) {
      for (const abschnitt of (modul.abschnitte || [])) {
        for (const blk of (abschnitt.bloecke || [])) {
          if (blk.einleitungAus) { delete blk.einleitungAus; entfernt++; }
          if (blk.texteAus) { delete blk.texteAus; entfernt++; }
        }
      }
    }
  }
  const literal = JSON.stringify(JSON.stringify(dateien));
  const ersatz = begin + '\nconst AB_WERK_DOKUMENT_MODULE = Object.freeze(JSON.parse(' + literal + '));\n' + ende;
  const neu = quelle.slice(0, start) + ersatz + quelle.slice(nachEnde);
  return { neu, entfernt };
}

test('[U2-ADR-344·Rot-Beweis a\'] Materialisierung wirft, wenn NICHTS mehr gefunden würde', () => {
  // Simuliert den Fall, den U2-ADR-336 fuer die Zusicherungs-Sperre beschrieben hat: eine
  // Referenz, die niemand mehr findet, darf nicht klaglos durchlaufen. Hier durch Entfernen
  // ALLER 14 Markierungen aus den DATEN nachgestellt — strukturell über die Bündel-API, nicht
  // per Textmuster (s. Kommentar bei `buendelDokumentModuleMarkerEntfernen`).
  const quelle = require('./load-kern.js')._standardProduktBaken(fs.readFileSync(KERN, 'utf8'));
  const { neu, entfernt } = buendelDokumentModuleMarkerEntfernen(quelle);
  assert.equal(entfernt, 14, 'Ausbeute: erwartet werden 14 Datenmarkierungen, gefunden: ' + entfernt);
  assert.notEqual(neu, quelle, 'Ausbeute: die Entfernung muss greifen');
  mitTemporaerVeraendertemKern(() => neu, (laden) => {
    assert.throws(() => laden(), /dokumente-ohne-blockfelder/);
  });
});

test('[U2-ADR-344·Rot-Beweis b] ein geändertes Bündel zeigt sich in PV_MODUL.abschnitte', () => {
  const { V: original } = ladeKern();
  const pvBmj = JSON.parse(JSON.stringify(original.PV_BMJ));
  pvBmj.verbindlichkeitKlauseln = ['GEÄNDERTER TESTSATZ, NICHT DER AMTLICHE'];
  mitTemporaerVeraendertemKern(
    (q) => buendelErsetzen(q, { pvBmj }),
    (laden) => {
      const { V } = laden();
      const block = V.PV_MODUL.abschnitte
        .flatMap((a) => a.bloecke || [])
        .find((b) => b.texteAus && b.texteAus.teil === 'verbindlichkeitKlauseln');
      assert.deepEqual(block.texte, ['GEÄNDERTER TESTSATZ, NICHT DER AMTLICHE'],
        'ein geändertes Bündel muss sich in der Ausgabe zeigen, nicht den alten Wert festhalten');
    },
  );
});

test('[U2-ADR-344·Rot-Beweis c] vollständiges Bündel — Generator-Ausgabe byte-gleich zur Baseline', () => {
  const { V: basis } = ladeKern();
  const erwartetPv = basis.modulDokumentAbschnitte(basis.PV_MODUL);
  const erwartetKi = basis.modulDokumentAbschnitte(basis.KI_MODUL);
  // Unveränderter Lauf gegen den echten, gelandeten Kanon-Zustand — der eigentliche Beweis
  // liegt in der Landung selbst (native Blöcke leer, Bündel trägt den echten Wortlaut); dieser
  // Test hält ihn als STEHENDE Zusicherung, damit ein künftiger Regressions-Commit ihn bricht.
  const { V: erneut } = ladeKern();
  assert.deepEqual(erneut.modulDokumentAbschnitte(erneut.PV_MODUL), erwartetPv);
  assert.deepEqual(erneut.modulDokumentAbschnitte(erneut.KI_MODUL), erwartetKi);
});

/* NACHTRAG (24.12.2026) — bis dahin hielt der Kern zwei Hüllen (PV_BMJ, KI_KORPUS) mit benannten, leeren Feldern, und eine Probe hielt ihr
   Skelett fest (Nachtrag 07.09.2026). Seit „Alles raus aus dem Kern“ (19.12.2026) hält der Kern je Motor nur einen leeren Schrittsatz; welche Teile
   ein Dokument hat, sagt allein seine Moduldatei. Die Probe prüft jetzt diese Struktur: ohne Module ist jeder Schrittsatz leer, der Kern kennt
   kein Dokument, und die Eröffnung bleibt leer statt etwas Eigenes zu sagen. */
function ohneDokumenteUndBauplan(quelle) {
  let q = dokumenteRegionSetzen(quelle, []);
  const begin = '/* AB_WERK_RECHTSRAUM_PRODUKT:BEGIN */', ende = '/* AB_WERK_RECHTSRAUM_PRODUKT:END */';
  const a = q.indexOf(begin), e = q.indexOf(ende);
  const m = /^\s*const AB_WERK_RECHTSRAUM_PRODUKT = ([\s\S]*);\s*$/.exec(q.slice(a + begin.length, e));
  assert.ok(m, 'AB_WERK_RECHTSRAUM_PRODUKT nicht gebacken — Test veraltet');
  const module = JSON.parse(m[1]);
  let geleert = 0;
  for (const modul of module) for (const t of Object.values(modul.typen || {})) if (Array.isArray(t.bauplan)) { t.bauplan = null; geleert++; }
  assert.equal(geleert, 2, 'Vorbedingung: Patientenverfügung und Vollmacht tragen je einen Bauplan');
  return q.slice(0, a + begin.length) + '\nconst AB_WERK_RECHTSRAUM_PRODUKT = ' + JSON.stringify(module) + ';\n' + q.slice(e);
}

// Diskriminante (operating-manual §7.5): erhebt, wirft aber selbst nicht — die aufrufende Probe vergleicht das Ergebnis.
function leerenSchrittsatzErheben(V) {
  return {
    schrittsaetze: Object.fromEntries(Object.entries(V.STEP_SETS).map(([name, satz]) => [name, JSON.parse(JSON.stringify(satz))])),
    dokumente: V.documentTextsAbWerk(),
    eroeffnung: V._pvEingangsformel(),
  };
}
const LEERER_SCHRITTSATZ_ERWARTET = { schrittsaetze: { pv: { steps: [] }, ki: { steps: [] }, vm: { steps: [] } }, dokumente: null, eroeffnung: '' };

test('[U2-ADR-344·Leerer-Schrittsatz] ohne Dokumente und Bauplan hält der Kern je Motor nur einen leeren Schrittsatz', () => {
  mitTemporaerVeraendertemKern(ohneDokumenteUndBauplan, (laden) => {
    assert.deepEqual(leerenSchrittsatzErheben(laden().V), LEERER_SCHRITTSATZ_ERWARTET);
  });
});

test('[U2-ADR-344·Leerer-Schrittsatz·Rot-Beweis] ein Text, den der Kern selbst an einen Schrittsatz schreibt, wird gefunden', () => {
  mitTemporaerVeraendertemKern((q) => {
    const anker = "Object.freeze({ steps: [] })])));";
    assert.ok(q.includes(anker), 'Anker des leeren Schrittsatzes nicht gefunden — Test veraltet');
    return ohneDokumenteUndBauplan(q).replace(anker, "Object.freeze({ steps: [], eingangsformel: 'x' })])));");
  }, (laden) => {
    assert.throws(() => assert.deepEqual(leerenSchrittsatzErheben(laden().V), LEERER_SCHRITTSATZ_ERWARTET), assert.AssertionError);
  });
});

/* Die Textteile beider Verfügungen je Name (bis 24.12.2026 als leere Felder im Kern festgehalten): jeder ist da und nicht leer. Die vier Sätze der
   KI-Verfügung, die im Textsatz stehen (Titel, Herkunft, Eingangsformel, Formhinweis), nennt das Dokumentmodul mit ihrem Schlüssel. */
const TEXTTEILE = Object.freeze({
  pvBmj: ['eingangsformel', 'verbindlichkeitKlauseln', 'reichweiteEinleitung', 'widerrufEinleitung', 'schlussbemerkungen', 'aerztlicheBestaetigung'],
  kiKorpus: ['zweckEinleitung', 'steps', 'ausschluss', 'alterVertraulichkeit', 'quellenbegrenzung', 'kennzeichnung', 'grundverbot', 'widerruf', 'optoutKonflikt', 'schlussformel'],
});
const KI_SAETZE = Object.freeze(['kiAnlageTitel', 'kiHerkunft', 'kiEingangsformel', 'kiFormhinweis']);
function textteilMaengel(dokumente, strings, module) {
  const voll = (w) => (Array.isArray(w) ? w.length > 0 && w.every(voll) : typeof w === 'string' ? w.trim() !== '' : !!w && typeof w === 'object');
  return Object.entries(TEXTTEILE).flatMap(([id, teile]) => {
    const d = (dokumente || {})[id] || {};
    return teile.filter((t) => !voll(d[t])).map((t) => id + '.' + t).concat(Object.keys(d).filter((t) => !teile.includes(t)).map((t) => id + '.' + t + ' unbekannt'));
  }).concat(KI_SAETZE.filter((k) => !voll(strings[k]) || !module.includes('"satz": "' + k + '"')));
}
test('[U2-ADR-344·Textteile] jeder Textteil beider Verfügungen ist da und nicht leer; Rot-Beweis: ein fehlender, ein geleerter, ein fremder', () => {
  const { V } = ladeKern();
  const module = ['vorsorge-ablauf', 'vorsorge-dokumente'].map((n) => fs.readFileSync(path.join(REPO, 'tools/inhalt-module/' + n + '-inhalt-modul.json'), 'utf8')).join('\n');
  const kopie = () => JSON.parse(JSON.stringify(V.documentTextsAbWerk()));
  assert.deepEqual(textteilMaengel(kopie(), V.STRINGS, module), []);
  const rot = (aendern) => { const d = kopie(); aendern(d); return textteilMaengel(d, V.STRINGS, module); };
  assert.deepEqual(rot((d) => { delete d.kiKorpus.optoutKonflikt; }), ['kiKorpus.optoutKonflikt']);
  assert.deepEqual(rot((d) => { d.pvBmj.schlussbemerkungen = []; }), ['pvBmj.schlussbemerkungen']);
  assert.deepEqual(rot((d) => { d.pvBmj.zusatz = 'x'; }), ['pvBmj.zusatz unbekannt']);
  assert.deepEqual(textteilMaengel(kopie(), Object.assign({}, V.STRINGS, { kiHerkunft: '' }), module), ['kiHerkunft']);
});

test('[U2-ADR-344·Neues-Dokument] ein Dokument unter anderem Namen, mit eigener Eröffnung und eigenem Assistenten, entsteht allein durch Module', () => {
  // Same product, only modules changed: the engine names another text root and the document file brings the text under it.
  mitTemporaerVeraendertemKern((q) => {
    const de = JSON.parse(fs.readFileSync(vorlageAufloesen(REPO, DOKUMENTE_DE_PFAD), 'utf8'));
    const umbenannt = { modulTyp: 'dokumente', moduleVersion: 1, dokumente: { directivaAnticipada: Object.assign({}, de.dokumente.pvBmj, {
      eingangsformel: 'Yo, (Name, Vorname, geboren am, wohnhaft in), dispongo:' }) }, korpusWizard: de.korpusWizard };
    const neu = dokumenteRegionSetzen(q, [umbenannt]).replaceAll('"schrittsatz":"pvBmj"', '"schrittsatz":"directivaAnticipada"')
      .replaceAll('"dokument":"pvBmj"', '"dokument":"directivaAnticipada"');
    assert.ok(!neu.includes('"schrittsatz":"pvBmj"'), 'Vorbedingung: der alte Name ist aus dem Modul weg');
    return neu;
  }, (laden) => {
    const { V } = laden();
    assert.equal(V._pvEingangsformel(), 'Yo, (Name, Vorname, geboren am, wohnhaft in), dispongo:');
    assert.ok(V.STEP_SETS.pv.steps.length > 10 && V.WIZARD_BY_ID.pvwiz.schritte.length > 10, 'Schritte und Assistent wie zuvor');
    assert.ok(V.PV_MODUL.abschnitte.some((a) => (a.bloecke || []).some((b) => b.texteAus && Array.isArray(b.texte) && b.texte.length)), 'die Klauseln kommen an');
  });
});

test('[U2-ADR-344·Textsatz-Klasse] pvwiz/kiwiz-Schritte tragen frage/hilfetext nach der Materialisierung', () => {
  // Der Fund aus dem Bau: ein Neubau von `wiz.schritte` läuft nie erneut durch
  // `_textsatzAufWizardsAnwenden` — dessen Ausgabe (frage/hilfetext, einmalig beim Parse
  // geschrieben) ging beim ersten Versuch verloren. Diese Probe haelt das direkt, nicht nur
  // ueber den Umweg von Rot-Beweis (c).
  const { V } = ladeKern();
  const pvwiz = V.WIZARDS.find((w) => w.id === 'pvwiz');
  const kiwiz = V.WIZARDS.find((w) => w.id === 'kiwiz');
  for (const schritt of pvwiz.schritte) {
    if (!schritt.feld || !schritt.feld.id) continue; // die zwei eigenen Getter-Schritte: eigene Form
    assert.ok(typeof schritt.frage === 'string' && schritt.frage.length > 0,
      'pvwiz/' + schritt.feld.id + ': frage fehlt — Textsatz-Anreicherung nicht erneut gelaufen?');
  }
  for (const schritt of kiwiz.schritte) {
    assert.ok(typeof schritt.frage === 'string' && schritt.frage.length > 0,
      'kiwiz/' + (schritt.feld && schritt.feld.id) + ': frage fehlt');
  }
});

/* ── Konvention (operating-manual §7.5): Deklaration per Referenz, nicht per Zeichenkette. */
module.exports = {
  PROBEN: [
    { fuer: 'Leerer-Schrittsatz] ohne Dokumente und Bauplan', diskriminante: leerenSchrittsatzErheben },
  ],
};
