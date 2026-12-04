'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Siebtes Register — Erbschein-Vorbereitungsauszug als echtes .json-Bundle,
   Byte-Gleichheit gegen den vorher fest verdrahteten Stand
   ────────────────────────────────────────────────────────────────────────
   Dasselbe Nachweis-Muster wie K8 (tests/k8-byte-gleichheit.test.js): die
   Fixtures in tests/fixtures/siebtes-register-vorher/*.html sind VOR jeder
   Änderung an diesem Auftrag eingefroren worden (echtes dokumentHTML() der
   damals noch fest verdrahteten ERBSCHEIN_MODUL, Rezept identisch mit dem
   „Zug 2 · Positiv"-Test in erbschein-modul-mechanik.test.js).

   Das Bundle (tests/fixtures/erbschein-vorbereitung-logikmodul.json) läuft
   NICHT über einen Testpfad, sondern über den ECHTEN Fremdmodul-Einlass
   (modulEinlassen) — genau der Weg, den ein Sprachmodul auch nimmt (Zug 2
   des Auftrags: „ein Testdepot dockt das Erbschein-Modul über den
   regulären Fremdmodul-Einlass an, nicht über eine feste Kern-Verdrahtung").
   ════════════════════════════════════════════════════════════════════════ */
const { einlassenSigniert } = require('./helfer/modul-signiert-einlassen');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { senkeSchluessel } = require('./helfer/texte-sachlich-heben.js');

const BUNDLE_TEXT = fs.readFileSync(
  path.join(__dirname, 'fixtures', 'erbschein-vorbereitung-logikmodul.json'), 'utf8');

/* escapeHTML maskiert seit 16.09.2026 auch Anführungszeichen (v1-Blocker Sicherheit). Die Fixtures bleiben
   der Stand VOR dem Umbau; verglichen wird beidseitig mit `&quot;`/`&#39;` als Zeichen — eng, jede
   andere Abweichung bleibt rot. Im Browser rendern beide Formen gleich. */
/* Teil C (27.09.2026, U2-ADR-439, Wortlaut gegengelesen) ist ein GEWOLLTER Zusatz nach dem eingefrorenen Stand: die Urkunden
   für den Nachweis nach § 352 Abs. 3 FamFG. Verglichen wird darum der Auszug OHNE genau diesen einen Abschnitt — alles
   andere bleibt byte-gleich — und der Abschnitt selbst muss da sein, sonst wäre das Herausschneiden eine stille Lücke. */
const TEIL_C = /<section class="pv-dok-abschnitt"><h2>Teil C — Urkunden für den Nachweis<\/h2>[\s\S]*?<\/section>/;
function ohneTeilC(html) {
  assert.match(html, TEIL_C, 'Teil C fehlt im Auszug — dann wäre der Vergleich unten keiner');
  return html.replace(TEIL_C, '');
}
/* Haftung C (HAFTUNG-C-FEHLT-IM-DOKUMENT-PDF, 08.10.2026) ist ebenfalls ein GEWOLLTER Zusatz: der Dokument-Fuß trägt seine Segmente
   [Rechtsraum-Satz, Quelle, C] je in einem <div>. Verglichen wird der Fuß in der eingefrorenen Form (die Quelle allein); C muss als
   letztes Segment dastehen, sonst wäre das Zurückführen eine stille Lücke. */
const FUSS_NEU = /<footer class="pv-dok-fuss">((?:<div>[^<]*<\/div>)*)<\/footer>/;
function fussWieVorher(html, C) {
  const m = html.match(FUSS_NEU);
  assert.ok(m, 'der Dokument-Fuß fehlt');
  const segmente = [...m[1].matchAll(/<div>([^<]*)<\/div>/g)].map((x) => x[1]);
  assert.equal(segmente[segmente.length - 1], C, 'Haftung C steht als letztes Segment im Fuß');
  return html.replace(FUSS_NEU, '<footer class="pv-dok-fuss">' + segmente.slice(0, -1).join('') + '</footer>');
}
/* Erbvertrag (18.10.2026, entschieden 26.09.2026) ist ebenfalls ein GEWOLLTER Eingriff: der eingefrorene Stand trug den Hinweis, die
   Anwendung kenne keinen Erbvertrag-Typ — das ist mit dem Instrument `contract-of-inheritance` falsch geworden und fällt weg. An seine
   Stelle tritt die Frage nach dem Erbvertrag, in Teil B kommen seine bedachten Personen dazu. Zurückgeführt wird genau das: beide
   neuen Absätze müssen dastehen und der alte Satz darf nicht mehr vorkommen, sonst wäre das Zurückführen eine stille Lücke. */
const ERBVERTRAG_HINWEIS_VORHER = '<p>Hinweis: Diese Anwendung kennt heute keinen eigenen Erbvertrag-Typ — ein vorhandener Erbvertrag lässt sich hier nicht strukturiert eintragen und erscheint darum immer als Lücke, auch wenn tatsächlich einer besteht.</p>';
const ERBVERTRAG_FRAGE = /<p>Gibt es daneben einen Erbvertrag\? [^<]*<\/p>/;
const ERBVERTRAG_BEDACHTE = /<p>Im Erbvertrag bedachte Person\(en\)\? [^<]*<\/p>/;
function erbvertragWieVorher(html) {
  assert.ok(!html.includes('keinen eigenen Erbvertrag-Typ'), 'der überholte Erbvertrag-Hinweis steht noch im Auszug');
  assert.match(html, ERBVERTRAG_FRAGE, 'die Frage nach dem Erbvertrag fehlt im Auszug');
  assert.match(html, ERBVERTRAG_BEDACHTE, 'die im Erbvertrag bedachten Personen fehlen im Auszug');
  return html.replace(ERBVERTRAG_FRAGE, ERBVERTRAG_HINWEIS_VORHER).replace(ERBVERTRAG_BEDACHTE, '');
}
/* Verständlichkeit (31.10.2026, Oberflächentexte in Alltagssprache) ist ebenfalls ein GEWOLLTER Eingriff: der Satz
   zur Lücke bei Enkeln, Urenkeln und Voreltern sagt dasselbe ohne „Datenmodell“ und „Pflegestand“. Zurückgeführt wird genau dieser
   Absatz: der neue Satz muss dastehen und der alte darf nicht mehr vorkommen, sonst wäre das Zurückführen eine stille Lücke. */
const LUECKE_VORHER = '<p>Enkel, Urenkel sowie Eltern/Voreltern der Erblasserin kennt das Datenmodell dieser Anwendung heute nicht strukturiert — diese Angaben bleiben grundsätzlich Lücke, unabhängig vom Pflegestand des Depots.</p>';
const LUECKE_NEU = '<p>Für Enkel, Urenkel, Eltern und Voreltern der verstorbenen Person hat die App keine eigenen Felder. Diese Angaben bleiben deshalb immer offen, auch wenn Sie Ihr Depot gut gepflegt haben.</p>';
function lueckeWieVorher(html) {
  assert.ok(!html.includes('kennt das Datenmodell dieser Anwendung'), 'der alte Satz zur Lücke steht noch im Auszug');
  assert.ok(html.includes(LUECKE_NEU), 'der Satz zur Lücke fehlt im Auszug');
  return html.replace(LUECKE_NEU, LUECKE_VORHER);
}
/* Verständlichkeit, zweiter Wagen (31.10.2026): vier weitere Sätze des Auszugs sagen dasselbe kürzer — Herkunft, Einleitung
   zu Teil A und Teil B, die Frage nach den Kindern. Zurückgeführt wird genau dieser Wortlaut: der neue Satz muss dastehen und
   der alte darf nicht mehr vorkommen. */
const VERSTAENDLICH_NEU_ALT = [
  ['Diese Anwendung hat das Blatt aus Ihren Depot-Angaben zusammengestellt. Es ist keine amtliche Vorlage und stammt nicht von service.justiz.de.', 'Zusammenstellung dieser Anwendung aus Ihren Depot-Angaben — keine amtliche Vorlage, keine Verbindung zu service.justiz.de.'],
  ['Diese sechs Fragen stellt der amtliche Erbschein-Wegweiser. Er klärt, ob überhaupt ein Erbschein nötig ist. Reihenfolge und Wortlaut folgen dem Wegweiser mit Stand 27.08.2026.', 'Diese sechs Fragen stellt der amtliche Erbschein-Wegweiser, um zu klären, ob überhaupt ein Erbschein nötig ist. Reihenfolge und Wortlaut-Grundlage: Stand 27.08.2026.'],
  ['Diese Angaben gehören zum eigentlichen Antragsformular. Es ist auf service.justiz.de noch nicht online. Sein amtlicher Wortlaut kann sich bis zur Veröffentlichung noch ändern. Was folgt, hat diese Anwendung aus Ihren Depot-Angaben zusammengestellt. Amtlich bestätigt ist diese Formulierung nicht.', 'Diese Angaben beziehen sich auf das eigentliche Antragsformular, das auf service.justiz.de noch NICHT online ist — der amtliche Wortlaut kann sich bis zur Veröffentlichung ändern. Was folgt, ist die Zusammenstellung dieser Anwendung der zugrundeliegenden Depot-Angaben, keine geprüfte amtliche Formulierung.'],
  ['Kinder der verstorbenen Person?', 'Kinder/Abkömmlinge (erste Generation)?'],
];
function verstaendlichWieVorher(html) {
  for (const [neu, alt] of VERSTAENDLICH_NEU_ALT) {
    assert.ok(html.includes(neu), 'der neue Satz fehlt im Auszug: ' + neu);
    assert.ok(!html.includes(alt), 'der alte Satz steht noch im Auszug: ' + alt);
    html = html.split(neu).join(alt);
  }
  return html;
}
function anfuehrungszeichenGleich(html) {
  // Dazu seit 16.09.2026 die typografische Umstellung der eigenen Sätze (tools/lib/anfuehrung-gleich.js).
  return require('../tools/lib/anfuehrung-gleich.js').anfuehrungGleich(html.replace(/&quot;/g, '"').replace(/&#39;/g, "'"));
}
function golden(name) {
  return fs.readFileSync(path.join(__dirname, 'fixtures', 'siebtes-register-vorher', name + '.html'), 'utf8');
}

async function leeresDepotMitBundle(V) {
  await V.depotAnlegen('K8-Erbschein-Leer!');
  // U2-ADR-288 (05.09.2026): depotAnlegen() seedet das Bundle seither selbst ab Werk — geleert,
  // damit der folgende manuelle Einlass ein echter Erst-Einlass bleibt (sonst "aeltere-fassung",
  // weil dieselbe moduleVersion bereits steht) und dieser Test weiterhin den vollen, echten
  // Einlassweg von Grund auf prüft.
  V.getData().logikModule = [];
  const ergebnis = (await einlassenSigniert(V, BUNDLE_TEXT, V.getData()));
  assert.equal(ergebnis.angenommen, true, 'Vorbedingung: das Bundle muss angenommen werden — sonst prüft dieser Test nichts');
  return ergebnis;
}

async function volles_depotMitBundle(V) {
  await V.depotAnlegen('K8-Erbschein-Voll!');
  const kindId = V.personHinzufuegen({ name: 'Tochter Beispiel' });
  const erbeId = V.personHinzufuegen({ name: 'Neffe Beispiel' });
  const bedachtId = V.personHinzufuegen({ name: 'Freundin Beispiel' });
  const d0 = V.getData();
  d0.sektoren.identity = Object.assign({}, d0.sektoren.identity, {
    nationality: 'deutsch', streetAddress: 'Musterweg 1', postcodeCity: '80331 München',
    maritalStatus: 'verh',
  });
  // U2-ADR-248: `childrenAndDependants` lebt im Sektor 'people', nicht 'identity'.
  d0.sektoren['people'] = Object.assign({}, d0.sektoren['people'], {
    childrenAndDependants: [{ id: 'k1', person: { ref: kindId }, art: 'leiblich' }],
  });
  d0.sektoren.advanceCare = Object.assign({}, d0.sektoren.advanceCare, {
    provisionInstruments: [
      { id: 't1', instrument: 'will', form: 'beurkundet', personsNamedInTheWill: [{ ref: bedachtId }] },
    ],
    heirsBriefOverview: [{ ref: erbeId }],
  });
  V.setData(d0);
  // U2-ADR-288: s. Kommentar in leeresDepotMitBundle — derselbe Grund.
  V.getData().logikModule = [];
  const ergebnis = (await einlassenSigniert(V, BUNDLE_TEXT, V.getData()));
  assert.equal(ergebnis.angenommen, true, 'Vorbedingung: das Bundle muss angenommen werden — sonst prüft dieser Test nichts');
  return ergebnis;
}

test('[Siebtes-Register·Byte-Gleichheit] leeres Depot — das Bundle ueber den echten Einlassweg liefert BYTE-GLEICH dasselbe wie die vorher fest verdrahtete ERBSCHEIN_MODUL', async () => {
  const { V } = await ladeKern();
  await leeresDepotMitBundle(V);
  const html = senkeSchluessel(V.dokumentHTML('erbschein-vorbereitung'), 'dok:erbschein-vorbereitung');   // Texte sachlich 28.11.2026: erst auf den Wortlaut vor der Pflege zurück, dann wie bisher auf den eingefrorenen Stand
  assert.equal(anfuehrungszeichenGleich(fussWieVorher(ohneTeilC(erbvertragWieVorher(lueckeWieVorher(verstaendlichWieVorher(html)))), V.escapeHTML(V._dokFussHaftungMitMarke()))), anfuehrungszeichenGleich(golden('erbschein-leer')));
});

test('[Siebtes-Register·Byte-Gleichheit] volles Depot — das Bundle ueber den echten Einlassweg liefert BYTE-GLEICH dasselbe wie die vorher fest verdrahtete ERBSCHEIN_MODUL', async () => {
  const { V } = await ladeKern();
  await volles_depotMitBundle(V);
  const html = senkeSchluessel(V.dokumentHTML('erbschein-vorbereitung'), 'dok:erbschein-vorbereitung');   // Texte sachlich 28.11.2026: erst auf den Wortlaut vor der Pflege zurück, dann wie bisher auf den eingefrorenen Stand
  assert.equal(anfuehrungszeichenGleich(fussWieVorher(ohneTeilC(erbvertragWieVorher(lueckeWieVorher(verstaendlichWieVorher(html)))), V.escapeHTML(V._dokFussHaftungMitMarke()))), anfuehrungszeichenGleich(golden('erbschein-voll')));
});

test('[Siebtes-Register] das Bundle wird ANGENOMMEN, ohne einen einzigen verworfenen Schluessel', async () => {
  const { V } = await ladeKern();
  const ergebnis = await leeresDepotMitBundle(V);
  assert.deepEqual(ergebnis.verworfene, [], 'ein Bundle, das etwas verliert, waere kein Nachweis fuer verlustfreie Uebersetzung');
});

test('[Siebtes-Register] das Bundle landet im logikModule-Slot, unsigniert (Selbst-Einlass)', async () => {
  const { V } = await ladeKern();
  await V.depotAnlegen('K8-Erbschein-Slot!');
  V.modulEinlassen(BUNDLE_TEXT, V.getData());
  const d = V.getData();
  assert.ok(Array.isArray(d.logikModule));
  /* U2-ADR-326: `depotAnlegen()` seedet mehrere Ab-Werk-Auszuege — die Zahl 1 wuerde hier nur
     zufaellig stimmen. Gemessen wird, was die Probe wirklich meint: der Erbschein steht GENAU
     EINMAL im Slot (der Einlass oben hat ihn nicht verdoppelt) und traegt `ungeprueft`. */
  const erbschein = d.logikModule.filter((m) => m && m.id === 'erbschein-vorbereitung');
  assert.equal(erbschein.length, 1, 'genau ein Erbschein-Eintrag — kein Duplikat durch den Einlass');
  assert.equal(erbschein[0].ungeprueft, true);
});

test('[Siebtes-Register] nach Einlass steht das Bundle in moduleMitGenerator() — sonst verdrahtet die K8-Klickschleife seinen Oeffnen-Knopf nie', async () => {
  /* Root-Cause des E2E-Fundes 27.08.2026: die K8-Klickschleife (vivodepot.html ~40560) iteriert
     `moduleMitGenerator()`, das VOR diesem Fix nur VORSORGE_MODULE filterte — ein eingelassenes
     logikModul kam darin nie vor, der Knopf blieb ohne onclick, egal wie knopfAttr lautete. */
  const { V } = await ladeKern();
  await V.depotAnlegen('K8-Erbschein-Wiring!');
  (await einlassenSigniert(V, BUNDLE_TEXT, V.getData()));
  const treffer = V.moduleMitGenerator().find((m) => m.id === 'erbschein-vorbereitung');
  assert.ok(treffer, 'das eingelassene logikModul fehlt in moduleMitGenerator() — der Oeffnen-Knopf bleibt unverdrahtet');
  assert.equal(treffer.dokAusgabe.knopfAttr, 'erbschein-dokument');
});

test('[Siebtes-Register·Rot-Beweis] OHNE Einlass ist das Modul nicht ueber dokumentHTML erreichbar', async () => {
  /* Der Gegenbeweis zur Byte-Gleichheit: ein Depot, das das Bundle nicht (mehr) traegt,
     kennt 'erbschein-vorbereitung' nicht — der Lookup haengt am echten Registry-Eintrag, nicht an
     fester Verdrahtung wie frueher (ERBSCHEIN_MODUL stand damals fest in VORSORGE_MODULE).
     Schema 87 (21.09.2026): der Erbschein-Auszug ist Saat des PRODUKTS (Template im Rezept), nicht des Kerns — der
     Standard-Testkern ist ein gebackenes privat-de und kennt ihn darum ab Werk. „Kein Einlass" heißt darum: weder im Depot
     noch in der Ab-Werk-Saat (die Liste wird für diese Probe geleert, wie es die Rangfolge-Proben tun). */
  const { V } = await ladeKern();
  await V.depotAnlegen('K8-Erbschein-Kein-Einlass!');
  V.getData().logikModule = [];
  V._abWerkLogikModule = [];
  assert.equal(V._modulOderVorlage('erbschein-vorbereitung'), null,
    'ohne Einlass darf das Modul nicht auffindbar sein — sonst waere es weiterhin fest verdrahtet');
});

test('[Siebtes-Register·Erbvertrag·Rot-Beweis] kommt der überholte Hinweis zurück oder fehlt eine der neuen Fragen, ist die Rückführung rot', () => {
  const frage = '<p>Gibt es daneben einen Erbvertrag? — nicht erfasst —</p>';
  const bedachte = '<p>Im Erbvertrag bedachte Person(en)? — nicht erfasst —</p>';
  assert.throws(() => erbvertragWieVorher(frage + bedachte + ERBVERTRAG_HINWEIS_VORHER), /überholte Erbvertrag-Hinweis/);
  assert.throws(() => erbvertragWieVorher(bedachte), /Frage nach dem Erbvertrag fehlt/);
  assert.throws(() => erbvertragWieVorher(frage), /bedachten Personen fehlen/);
  assert.equal(erbvertragWieVorher(frage + bedachte), ERBVERTRAG_HINWEIS_VORHER, 'Gegenprobe: beide neuen Absätze da, der alte Satz fort — die Rückführung gelingt');
});
