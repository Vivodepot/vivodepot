'use strict';
/* Befund FORMATMODUL-ZEILEN-STILL-VERWORFEN (HOCH, 06.10.2026).

   `baueFormatModul` warf halb ausgefüllte Zeilen still weg: eine Zuordnung mit Feld, aber ohne Ziel, einen
   Erkennungs-Eintrag mit Wert, aber ohne Pfad. Die Prüfung (`pruefeFormat`) sah nur das schon gefilterte Modul
   und meldete nichts, solange eine Zeile gültig blieb. Das Modul wird signiert und gelangt über den geprüften
   Weg ins Depot; dort fehlt dem Export- bzw. Import-Kanal die Zuordnung. Dasselbe in `baueAnfrage`: ein gewähltes
   Feld ohne Zweck fiel aus der signierten Anfrage.

   Jetzt: eine halb ausgefüllte Zeile ist ein Blocker mit Namen, vor der Signatur. Eine ganz leere Zeile fällt
   weiter still weg, sie trägt keine Angabe.

   Rot-Beweis: gegen das Studio ohne diesen Fix (d8337ffe3) fallen die vier Verhaltensproben zu Format-Modul und
   Anfrage, jede an ihrer Behauptung; die Probe zu leeren Zeilen und die beiden Inventur-Proben bleiben dort grün.

   Die Klassenprobe unten führt JEDE `.filter`-Stelle des Studios mit ihrer Art: `leer` (verwirft nur leere
   Einträge), `gemeldet` (verwirft Inhalt, die genannte Prüfstelle meldet es, eine Probe hält es),
   `kein-ausgabeweg` (Suche, Anzeige, Prüfung — nichts davon geht in eine Datei). Eine neue Stelle fällt auf. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeGenerator } = require('./load-generator.js');

const REPO = path.join(__dirname, '..');
const { V: G } = ladeGenerator();
const j = (x) => JSON.parse(JSON.stringify(x));

const formatState = (zusatz) => ({ format: Object.assign({
  format: 'probe-format', moduleVersion: 1, richtung: 'export', sektor: 'identity', label: 'Probe', sprache: 'de',
  erkennen: [], zuordnung: [{ feld: 'givenName', ziel: 'vn', alsListe: false }],
}, zusatz) });

test('[Format-Modul] eine Zuordnung mit Feld, aber ohne Ziel, ist ein Blocker mit dem Feldnamen', () => {
  const r = j(G.pruefeFormat(formatState({ zuordnung: [
    { feld: 'givenName', ziel: 'vn', alsListe: false },
    { feld: 'birthDate', ziel: '  ', alsListe: false }] })));
  assert.ok(r.blocker.some((b) => b.includes('birthDate')), JSON.stringify(r.blocker));
});

test('[Format-Modul] ein Ziel ohne Feld ist ein Blocker', () => {
  const r = j(G.pruefeFormat(formatState({ zuordnung: [
    { feld: 'givenName', ziel: 'vn' }, { feld: '', ziel: 'geb.datum' }] })));
  assert.ok(r.blocker.some((b) => b.includes('geb.datum')), JSON.stringify(r.blocker));
});

test('[Format-Modul] ein Erkennungs-Eintrag mit Wert, aber ohne Pfad, ist ein Blocker', () => {
  const r = j(G.pruefeFormat(formatState({ erkennen: [
    { pfad: 'resourceType', vergleich: 'gleich', gleichWert: 'Bundle' }, { pfad: '', vergleich: 'gleich', gleichWert: 'Patient' }] })));
  assert.ok(r.blocker.some((b) => b.includes('Patient')), JSON.stringify(r.blocker));
});

test('[Format-Modul] ganz leere Zeilen bleiben ohne Meldung', () => {
  const ohne = j(G.pruefeFormat(formatState({}))).blocker;
  const mit = j(G.pruefeFormat(formatState({
    erkennen: [{ pfad: '', vergleich: 'vorhanden', gleichWert: '' }],
    zuordnung: [{ feld: 'givenName', ziel: 'vn' }, { feld: '', ziel: '', alsListe: false }] }))).blocker;
  assert.deepEqual(ohne, [], 'die Grundform ist gültig');
  assert.deepEqual(mit, ohne);
});

test('[Anfrage] ein gewähltes Feld ohne Zweck ist ein Blocker mit der Kennung', () => {
  const r = j(G.pruefeAnfrage({ anfrage: { zweck: 'Probe', felder: [
    { kennung: 'identity.name', zweck: 'Vertrag', pflicht: true }, { kennung: 'identity.birthDate', zweck: '', pflicht: true }] } }));
  assert.ok(r.blocker.some((b) => b.includes('identity.birthDate')), JSON.stringify(r.blocker));
});

/* ── Klassenprobe über das ganze Studio ────────────────────────────────────────────────────── */
const { studioLesefassung } = require('./studio-lesefassung.js');
const STUDIO = studioLesefassung(fs.readFileSync(path.join(REPO, 'vivodepot-studio.html'), 'utf8'));   // Wortlaut an seiner Stelle, aus dem Studio-Textsatz
const L = 'leer', M = 'gemeldet', K = 'kein-ausgabeweg';
/* Schlüssel: „<funktion> | <prädikat>". Bei `gemeldet` nennt `stelle` die Funktion, die den Verlust meldet. */
const FILTER = {
  'rechtsraumModulPruefen | Boolean': [K, 'Bereich FORMAT-MODUL-PRUEFER (Kern wörtlich, 17.12.2026 M6): _formatChipzuordnungKopie baut die Liste erlaubter Angaben-Schlüssel eines Chip-Felds, verwirft keine Angabe'],
  'rechtsraumModulPruefen | (w) => /^[A-Za-z]{1,6}$/.test(w)': [K, 'Bereich FORMAT-MODUL-PRUEFER (Kern wörtlich, 24.12.2026): _datePatternLetters liest die Bausteine eines Datumsmusters aus den Format-Angaben des Produkts; einen ungültigen weist schon der Bau ab (module-form.dateParts), verwirft keine Angabe'],
  'rechtsraumModulPruefen | (z) => z.anhang': [K, 'Bereich FORMAT-MODUL-PRUEFER (Kern wörtlich, 11.12.2026): zählt Anhang-Rollen auf Doppel, verwirft keine Angabe'],
  'rechtsraumModulPruefen | (s) => s.index === \'*\'': [K, 'Bereich FORMAT-MODUL-PRUEFER (Kern wörtlich, 17.12.2026): _formatSternGruppen nennt die Wiederholungsgruppen eines Ziels, um Zuordnungen gleicher Gruppe zu vergleichen; verwirft keine Angabe'],
  'rechtsraumModulPruefen | (s) => [\'ziel\', \'anhang\', \'pflicht\', \'vertreter\', \'angabe\']': [K, 'Bereich FORMAT-MODUL-PRUEFER (Kern wörtlich): prüft, ob ein Eintrag allein steht, verwirft keine Angabe'],
  'rechtsraumModulPruefen | (m) => m && typeof m === \'object\' && m.art === art': [K, 'Bereich FORMAT-MODUL-PRUEFER (Kern wörtlich, 15.12.2026): pruefmoduleDerArt wählt die Prüfmodule einer Art, etwa einheiten@1, verwirft keine Angabe'],
  '_rechtsraumModulUebersetzenMirror | (z) => typeof z === \'string\'': [L, 'Zweck-Liste: nur Einträge, die keine Zeichenkette sind — das Schema kennt keine anderen'],
  '_rechtsraumModulUebersetzen | z => typeof z === \'string\'': [L, 'dasselbe, Kern-Spiegel'],
  'csvParseZeilen | (z) => z.some((x) => String(x).trim() !== \'\')': [L, 'ganz leere CSV-Zeilen'],
  'feldAbzustreifen | (k) => !Object.prototype.hasOwnProperty.call(FELD_NICHT_DURCHGEREICHT, k)': [K, 'baut eine Schlüsselliste, verwirft keine Angabe'],
  'parseCodeWerte | Boolean': [L, 'ganz leere Teile der Zelle'],
  '_codeAusText | Boolean': [L, 'leere Wortteile beim Ableiten eines Codes'],
  '_codeWerteNormalisieren | _codeWertHatInhalt': [L, 'ganz leere Options-Zeilen; fehlt nur der Code, wird er abgeleitet'],
  '_codeWerteNormalisieren | Boolean': [L, 'leere Codes beim Sammeln der vergebenen'],
  '_normalisiereFeldRein | Boolean': [L, 'leere Marken nach trim'],
  '_normalisiereFeldRein | (u) => u.feldname': [M, 'Unterfeld ohne Namen', { stelle: 'normalisiereFeldBefund' }],
  'anfrageFelderSuchen | (f) => _anfrageSuchForm(f.label).indexOf(q) >= 0': [K, 'Suche in der Palette'],
  'baueAnfrage | (f) => f && f.kennung && f.zweck': [M, 'gewähltes Feld ohne Zweck', { stelle: 'pruefeAnfrage' }],
  'baueRechtsraumModul | Boolean': [L, 'leere Teile der Zweck-Eingabe'],
  'baueFormatModul | (e) => e && e.pfad && e.pfad.trim()': [M, 'Erkennungs-Eintrag ohne Pfad', { stelle: 'pruefeFormat' }],
  'baueFormatModul | (z) => z && z.feld && z.feld.trim() && z.ziel && z.ziel.trim()': [M, 'Zuordnung ohne Feld oder Ziel', { stelle: 'pruefeFormat' }],
  '_kanonisch | (k) => x[k] !== undefined': [K, 'kanonische Form zum Vergleichen; undefined wird in JSON ohnehin nicht geschrieben'],
  'feldUebernehmen | _codeWertHatInhalt': [K, 'zählt Optionen für die Editor-Prüfung'],
  'fehlstellenAuskunft | (k) => k !== \'_typRoh\' && !KERN_TORWAECHTER.FELD_SCHLUESSEL.has(k)': [K, 'die Auskunft selbst: sammelt, was der Kern verwirft'],
  '_kennungNameSlug | Boolean': [L, 'leere Wortteile einer Kennung'],
  'wegAktualisieren | istFeldMeldung': [K, 'Anzeige der Blocker'],
  'renderefPruefung | (b) => !meldungErkennen(\'studio:pruef.esWurdeNochKeinSchluesselpaar\', b)': [K, 'Anzeige der Blocker in „Fertig“: der fehlende Schlüssel entsteht in derselben Ansicht; das Tor zählt ihn weiter'],
  'anfrageAssistentTrefferZeigen | (t) => !drin.has(t.kennung)': [K, 'Suche im Assistenten Anfrage: blendet schon gewählte Angaben aus der Trefferliste aus'],
  'paletteEintraege | (e) => e.kennung.indexOf(\'/\') < 0 && e.kennung.indexOf(\'[\') < 0': [K, 'Palette'],
  // Steht nach paletteEintraege in der Konstante STUDIO_GRUPPEN, die Klassenprobe ordnet sie dieser Funktion zu.
  'paletteEintraege | (b) => g.proBereicheOhne.indexOf(b) < 0': [K, 'Palette: eine Gruppe nimmt die Pro-Bereiche ohne die im Inhaltsmodul genannten auf (Nachweise ohne die Pro-Finanzen, die unter „Zahlung“ stehen); verwirft keine Angabe'],
  // S-2 (Wort der Gegenlesung 16.11.2026, je Eintrag einzeln): Gruppen der Bausteinliste, Suche je Gruppe, abgelegte Bausteine — nur Anzeige
  'katalogIndexeGenutzt | (i) => i >= 0': [K, 'Palette: abgelegte Bausteine'],
  'paletteRendern | (e) => studioGruppeVon(e) === g.id': [K, 'Palette: Gruppe'],
  'paletteRendern | (e) => g.haeufig.indexOf(e.kennung) < 0': [K, 'Palette: Weitere'],
  'paletteRendern | (e) => !qq || e.label.toLowerCase().indexOf(qq) >= 0': [K, 'Suche in der Gruppe'],
  'rendereFelder | Boolean': [K, 'Vorschlagsliste der Gruppen'],
  // S-4 (16.11.2026): die Kopfzeile des Vorlage-PDFs baut jetzt studioPdfBauen (nächster Eintrag); hier bleibt die Zeile der Quelle.
  '_vorlagePdfAbschnitte | Boolean': [L, 'leere Teile der Zeile zur Quelle des Wortlauts im Vorlage-PDF (Titel, Behörde, Lizenz)'],
  'studioPdfBauen | Boolean': [L, 'leere Teile der Kopfzeile eines Ausgabe-PDFs (Anbieter, Herkunft); die Angaben selbst stehen in den Anhängen'],
  '_studioPdfAnhang | (a) => a.spec != null': [K, 'Anhänge des PDFs: nennt im Katalog nur die schon geschriebenen Dateibeschreibungen, verwirft keine Angabe'],
  '_brandingStapelTeile | (t) => t && !/^var\\(/i.test(t)': [K, 'zerlegt den Schriftstapel des Erscheinungsbilds, um eine Schriftart zu beurteilen (Einlass-Bereich aus dem Kern)'],
  // Übersetzungsmaske und „Als Beitrag einreichen“ (Studio, Zug v1080): Zählen, Prüfen, Anzeige; keine Angabe geht verloren
  'uebersetzungFortschritt | (k) => Object.prototype.hasOwnProperty.call(stand.quelle, k)': [K, 'zählt übersetzte Zeilen für die Fortschrittsanzeige'],
  'uebersetzungFunde | (x) => b.indexOf(x) < 0': [K, 'Prüfung: Platzhalter, die in der Übersetzung fehlen'],
  'uebersetzungFunde | (x) => a.indexOf(x) < 0': [K, 'Prüfung: Platzhalter, die nur in der Übersetzung stehen'],
  'uebersetzungZeilen | (k) => {': [K, 'Anzeige der Übersetzungsmaske: Suche und „nur offene“; die Texte bleiben im Stand'],
  'einreichungVorlagenKennungen | (k) => typeof k === \'string\'': [K, 'ermittelt, welche Kennungen Vorlagen-Wortlaut sind, für die Haken-Art; verwirft keine Angabe'],
  // Signierstelle unter v3 (13.12.2026): sucht je assertionMethod genau einen Eintrag in verificationMethod; kein Treffer oder mehrere lehnen ab
  // Zertifikatsende (14.12.2026): ein fehlendes Ende (null) zählt nicht; ein unlesbares gilt als abgelaufen, ohne Filter
  '_fruehestesEnde | (e) => e != null': [L, 'Zertifikat ohne Ende: kein Ablauf angegeben, keine Angabe des Studios'],
  '_cidSchluesselLesen | (m) => m && typeof m === \'object\' && m.id === id': [K, 'Zertifikat der Signierstelle: Schlüssel zur assertionMethod nachschlagen; verwirft keine Angabe'],
  'beitragNennungZeile | (t) => t !== \'\'': [L, 'Nennungszeile im Beitrags-PDF: entfernt ausschließlich die leere ORCID-Stelle; Probe [Haken·Nennungszeile] in studio-beitrag-haken'],
  // Check before the output (2026-12-23): the check is a source file and puts nothing into a file; the studio only selects its modules
  'studioCheckModules | (m) => m && typeof m === \'object\' && m.art === DOCUMENT_CHECK.kind()': [K, 'wählt die Prüfmodule einer Prüfer-Art'],
  // Register des Studios (Wort der Gegenlesung 22.12.2026 16:01); die ersten beiden stehen in Konstanten nach studioModule, die Klassenprobe ordnet sie dieser Funktion zu
  // Gestaltung, Marke und Texte des Studios als Module, vom Bau eingesetzt (23.12.2026): Auswahl unter den Modulen des Studios; keine Angabe geht verloren
  '_ebRegelnOben | Boolean': [K, 'zerlegt einen Stil-Teil des Erscheinungsbilds, leere Stücke (Mechanik aus dem Kern)'],
  '_ebRueckfall | function (b) { return b !== _ebModulBlatt; }': [K, 'nimmt das Stylesheet des Moduls zurück (Mechanik aus dem Kern)'],
  "_validateSchema | (m) => !!m && typeof m === 'object'": [K, 'Konstante STUDIO_MODULE: die vom Bau eingesetzten Module'],
  'studioModule | (m) => m.modulTyp === modulTyp': [K, 'wählt die Module des Studios nach ihrer Signatur'],
  'studioMarkeSetzen | (m) => abWerk.indexOf(m) >= 0': [K, 'Marke nur aus einem Modul des Baus oder ab Werk; Probe studio-marke-nur-geprueftes-modul'],
  "studioErscheinungAnwenden | (m) => !!m && typeof m === 'object'": [K, 'wählt das Erscheinungsbild des Studios'],
  'uiSymbolsFill | (p) => p[1]': [L, 'Bereichs-Namen je Sprache: ein Bereich ohne Namen in dieser Sprache; angezeigt wird dann der der Quellsprache'],
  'uiSymbolsFill | (b) => b.pro': [K, 'wählt die Bereiche des Bereichsersatzes aus den Ziel-Bereichen; die Liste der Ziele bleibt vollständig'],
  // The sheet of the studio, drawn by the core (2026-12-23); the probes are in studio-ausgabewege-questionnaire and pdf-flow-sheet
  '_sheetFooter | (n) => !named.includes(n)': [K, 'nennt die Pflichtteile der Fußzeile, die eine Beschreibung auslässt, und stellt sie dazu; der Bau bricht dann ab; Probe [Flow sheet·Build]'],
  '_sheetAsRows | (k) => !done.includes(k) && !_SHEET_NOT_FOR_PAPER.includes(k)': [K, 'sammelt Teile, die noch nicht auf dem Blatt stehen, für das Blattende; Probe [Studio sheet·Loaded] every part stands on the sheet'],
  '_sheetEach | _sheetHasValue': [K, 'trennt Zeilen ohne Angabe ab und nennt sie in der Liste des Fehlenden; im Studio stehen sie als Zeile auf dem Blatt; Probe [Studio sheet·Loaded] a row without a value'],
  "_sheetList | (x) => x && typeof x === 'object'": [K, 'Einträge einer Beschreibung ohne Objektform; der Bau bricht dann ab und nennt Blatt und Stelle; Probe [Studio sheet·Build]'],
  '_sheetFooter | (n, i, all) => known.includes(n) && all.indexOf(n) === i': [K, 'unbekannte und doppelte Namen der Fußzeile; der Bau bricht dann ab und nennt Blatt und Namen; Proben [Flow sheet·Build·Shape], [Studio sheet·Build]'],
  // Legal form and tax fields of a provider come from the module of the area of law (2026-12-24). The three places stand in constants; the probe names the function before them.
  'leseStammdatenForm | (f) => f.invalid': [K, 'Konstante: ordnet die Meldung eines Felds seiner Stelle im Formular zu; verwirft keine Angabe'],
  'fertigKarteZuruecksetzen | (f) => f.invalid': [K, 'Konstante: ordnet die Meldung eines Felds seiner Anzeige zu; verwirft keine Angabe'],
  'assistentRechtsformVorschlagen | (f) => f.start': [K, 'Konstante: Felder, die der Assistent schon am Anfang zeigt; die übrigen stehen im Formular'],
  'anfrageAssistentBeispiel | (f) => f.ausBeispiel === undefined': [K, 'ein weiteres Beispiel ersetzt die unveränderten Angaben des vorigen; eigene und geänderte bleiben; Probe [Anfrage-Assistent · Beispiel]'],
  'fertigungLuecken | (x) => x[1]': [K, 'nennt, was einer nicht gefertigten Datei fehlt; keine Angabe des Studios'],
};

function filterStellen(quelle) {
  const raus = [];
  const re = /\.filter\(/g;
  let m;
  while ((m = re.exec(quelle))) {
    let tiefe = 1, k = m.index + m[0].length;
    while (k < quelle.length && tiefe) { if (quelle[k] === '(') tiefe++; else if (quelle[k] === ')') tiefe--; k++; }
    const praedikat = quelle.slice(m.index + m[0].length, k - 1).replace(/\s+/g, ' ').trim();
    const vor = quelle.slice(0, m.index);
    const fn = [...vor.matchAll(/\n(?:async )?function (\w+)\(/g)].pop();
    raus.push({ fn: fn ? fn[1] : '?', praedikat, zeile: vor.split('\n').length });
  }
  return raus;
}
// Lange Prädikate werden am Listenschlüssel gekürzt: der Schlüssel muss ein Anfang des Prädikats sein.
function schluesselFuer(s) {
  return Object.keys(FILTER).find((k) => { const [fn, p] = k.split(' | '); return fn === s.fn && s.praedikat.startsWith(p); });
}

test('[Klassenprobe] jede .filter-Stelle im Studio steht mit ihrer Art in der Liste', () => {
  const stellen = filterStellen(STUDIO);
  const fehlend = stellen.filter((s) => !schluesselFuer(s));
  assert.deepEqual(fehlend.map((s) => 'Z. ' + s.zeile + ' ' + s.fn + ' | ' + s.praedikat), [],
    'neue .filter-Stelle: verwirft sie Inhalt, braucht sie eine Meldung in der Prüfstelle und eine Probe; dann hier eintragen');
  const benutzt = new Set(stellen.map(schluesselFuer));
  assert.deepEqual(Object.keys(FILTER).filter((k) => !benutzt.has(k)), [], 'Eintrag ohne Stelle im Code — Liste nachziehen');
});

test('[Klassenprobe] jede verwerfende Stelle nennt eine Prüfstelle, die es gibt', () => {
  for (const [k, [art, , zusatz]] of Object.entries(FILTER)) {
    assert.ok([L, M, K].includes(art), k);
    if (art !== M) continue;
    assert.ok(zusatz && zusatz.stelle && new RegExp('\\nfunction ' + zusatz.stelle + '\\(').test(STUDIO), k + ': Prüfstelle fehlt');
  }
});

/* Art K für die Stellen des Einlass-Bereichs (EINLASS-REGELN, aus dem Kern erzeugt), etwa _brandingStapelTeile: ihr Ergebnis fließt in
   kein Modul und keine Datei. Das Studio liest die Urteile des Bereichs an genau einer Stelle, einlassUrteil, und nimmt davon
   gueltig, grund und verworfene für die Anzeige der Vorprüfung — vom geprüften Inhalt nie mehr als für die Anzeige nötig.
   Branding v2 (U2-ADR-473 W2, 21.10.2026): einlassUrteil liest zusätzlich r.branding.name und r.branding.domain und gibt sie als
   `marke` zurück, damit die Vorprüfung Name und Marke des Partners zeigt. Geprüft, nicht nur die Erwartung erweitert: `marke` liest
   allein einlassUrteilZeigen als Text (u.marke), und das Urteil (`einlass`) nutzen die Aufrufer nur über .urteil und
   einlassUrteilZeigen — die Datei bauen sie aus dem State (baue…Signiert), nie aus dem Urteil. Beides hält die Probe fest; ein
   weiteres Feld des geprüften Inhalts (etwa r.branding.logo) oder ein anderer Weg des Urteils fällt auf. */
function einlassLeser(quelle) {
  const ohneKommentar = quelle.replace(/\/\*[\s\S]*?\*\//g, '');
  const stellen = [...ohneKommentar.matchAll(/STUDIO_EINLASS_PRUEFEN/g)].length;
  const a = quelle.indexOf('function einlassUrteil(');
  const e = quelle.indexOf('\nfunction ', a + 1);
  const koerper = a >= 0 ? quelle.slice(a, e) : '';
  const gelesen = [];
  for (const m of koerper.matchAll(/\br\.([A-Za-z_$][\w$]*)(?:\.([A-Za-z_$][\w$]*))?/g)) { gelesen.push(m[1]); if (m[2]) gelesen.push(m[1] + '.' + m[2]); }
  // Wohin `marke` geht: jede Lesestelle mit ihrer Funktion.
  const marke = [];
  for (const m of quelle.matchAll(/\b(\w+)\.marke\b/g)) {
    const fn = [...quelle.slice(0, m.index).matchAll(/\n(?:async )?function (\w+)\(/g)].pop();
    marke.push((fn ? fn[1] : '?') + ':' + m[1]);
  }
  // Wie die Aufrufer das Urteil nutzen: außer der Zuweisung nur .urteil und einlassUrteilZeigen(…, einlass).
  const nutzung = [...quelle.matchAll(/(?<![\w'])einlass(?![\w'])(\.\w+)?/g)]
    .map((m) => { const vor = quelle.slice(Math.max(0, m.index - 40), m.index); return /const $/.test(vor) ? 'const' : /einlassUrteilZeigen\(\w+, $/.test(vor) ? 'zeigen' : (m[1] || '(roh)'); });
  return { stellen, gelesen: [...new Set(gelesen)].sort(), marke: [...new Set(marke)].sort(), nutzung: [...new Set(nutzung)].sort() };
}
test('[Klassenprobe·Art K] die Urteile des Einlass-Bereichs fließen nur als Anzeige ins Studio, nie in ein Modul oder eine Datei', () => {
  const l = einlassLeser(STUDIO);
  assert.equal(l.stellen, 4, 'genau: Definition, typeof-Prüfung und Aufruf in einlassUrteil, Prüfung der eigenen Marke in studioMarkeSetzen');
  assert.deepEqual(l.gelesen, ['branding', 'branding.domain', 'branding.name', 'grund', 'gueltig', 'verworfene']);
  assert.deepEqual(l.marke, ['einlassUrteil:aus', 'einlassUrteilZeigen:u'], 'marke entsteht in einlassUrteil und wird nur angezeigt');
  assert.deepEqual(l.nutzung, ['.urteil', 'const', 'zeigen'], 'das Urteil geht nur in die Anzeige');
});
test('[Klassenprobe·Art K·Rot-Beweis] liest einlassUrteil mehr vom geprüften Inhalt oder geht das Urteil in eine Datei, fällt die Probe', () => {
  const mehr = STUDIO.replace('aus.marke = { name: r.branding.name,', 'aus.marke = { logo: r.branding.logo, name: r.branding.name,');
  assert.notEqual(mehr, STUDIO, 'Vorbedingung: die Stelle steht im Studio');
  assert.ok(einlassLeser(mehr).gelesen.includes('branding.logo'));
  const datei = STUDIO.replace('(k) => baueBrandingSigniert(state, k)', '(k) => baueBrandingSigniert(Object.assign({}, state, einlass.marke), k)');
  assert.notEqual(datei, STUDIO, 'Vorbedingung: der Signierweg steht im Studio');
  assert.ok(einlassLeser(datei).nutzung.includes('.marke'));
  const alt = STUDIO.replace('if (!r.gueltig) zeilen.push(', 'if (r.typen) zeilen.push(r.typen); if (!r.gueltig) zeilen.push(');
  assert.notEqual(alt, STUDIO, 'Vorbedingung: die Stelle steht im Studio');
  assert.ok(einlassLeser(alt).gelesen.includes('typen'));
});

/* Die Quelldateien, die der Bau ins Studio einsetzt: Der Text des Studios oben zeigt sie nicht. Schlüssel: Datei und Anfang des Prädikats. */
const FILTER_QUELLDATEIEN = {
  'checks/name-id.js | Boolean': 'zerlegt eine Kennung in Zeichen, leere Stücke',
  'checks/name-id.js | (sign) => SIGN.test(sign)': 'Zeichen einer Kennung; die Angabe selbst bleibt',
  'checks/fhir-structure-check.js | (m) => m && m !== rules && m.profile': 'wählt die Regeln der Prüfung',
  "checks/fhir-structure-check.js | (r) => String(r.i).split('.')[0] === typ": 'wählt die Regeln der Prüfung',
  "checks/fhir-structure-check.js | (s) => { const kk = path === 'resource'": 'wählt die Regeln der Prüfung',
  'checks/fhir-structure-check.js | Boolean': 'wählt die Regeln der Prüfung',
  "checks/fhir-structure-check.js | (c) => c && typeof c.code === 'string'": 'Codes ohne Text gehen nicht in den Vergleich; die Ausgabe ändert die Prüfung nicht',
};
test('[Klassenprobe·Quelldateien] jede .filter-Stelle in den eingesetzten Quelldateien steht mit Grund in der Liste, mit Rot-Beweis', () => {
  const { sourceTexts, textsWithPlanted } = require('./helfer/source-functions.js');
  const eingesetzt = [...STUDIO.matchAll(/SOURCE-FILE:BEGIN (\S+)/g)].map((m) => m[1]);
  assert.ok(eingesetzt.includes('checks/name-id.js') && eingesetzt.includes('checks/fhir-structure-check.js'), 'Vorbedingung: die Plätze des Studios sind gelesen');
  const stellen = (texte) => eingesetzt.flatMap((datei) => filterStellen(texte[datei]).map((s) => datei + ' | ' + s.praedikat));
  const schluessel = (s) => Object.keys(FILTER_QUELLDATEIEN).find((k) => s.startsWith(k));
  const ist = stellen(sourceTexts());
  assert.deepEqual(ist.filter((s) => !schluessel(s)), [], 'neue .filter-Stelle: verwirft sie Inhalt, braucht sie eine Meldung in der Prüfstelle; dann hier eintragen');
  assert.deepEqual(Object.keys(FILTER_QUELLDATEIEN).filter((k) => !ist.some((s) => schluessel(s) === k)), [], 'Eintrag ohne Stelle im Code');
  const gepflanzt = stellen(textsWithPlanted('outputs/fhir-questionnaire.js', 'fields = fields.filter((f) => f.label);')).filter((s) => !schluessel(s));
  assert.deepEqual(gepflanzt, ['outputs/fhir-questionnaire.js | (f) => f.label']);
});
