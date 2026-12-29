'use strict';
/* Kern leeren, W06 (22.12.2026; Entscheidung 19.12.2026 „Alles raus aus dem Kern“; Klasse Datenverlust): die Tabellen, mit denen der Kern
   ältere Dateien liest (frühere Felder samt Beschriftung, Format der Vorgänger-App, frühere Kennungen, Angaben der Schemastufen), kommen aus
   Inhalts-Modulen (tools/inhalt-module/). Der Kern behält den Ablauf.
   Verlangt wird:
   - der Kern trägt keine dieser Tabellen als Literal;
   - fehlt eines der Module, hält der Kern vor der ersten Stufe an: das ältere Depot bleibt Zeichen für Zeichen, wie es war, ist nur lesend
     mit Hinweis, das Speichern wird verweigert; mit den Modulen öffnet dieselbe Datei danach vollständig;
   - das gilt für ein Depot jeder früheren Stufe (tests/fixtures/migrations-stufen.js, Referenzdepot Schema 19). Dass sie mit den Modulen
     keine Angabe verlieren, misst eine eigene Probe;
   - eine Datei der Vorgänger-App wird ohne die Tabellen als nicht lesbar abgewiesen, nicht halb übernommen;
   - jedes Produkt trägt die Module, und der Produktbau bricht ohne eines davon ab. */
const { test, after } = require('node:test');
const { listenFuellen } = require('../tools/lib/ab-werk-listen.js');
const mitBibliothekenLesen = (datei) => listenFuellen(require('../tools/lib/bibliotheken-einsetzen.js').mitBibliothekenLesen(datei));   // wie der Bau: Bibliotheken und Listen
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { testProduktText } = require('./produkt-test-backen.js');
const { PRODUKTE, modulDateienFuer } = require('../tools/lib/vier-produkte.js');
const P = require('../tools/lib/produkt-text-erzeugen.js');
const { STUFEN } = require('./fixtures/migrations-stufen.js');
const tempOrdner = [];
after(() => { for (const d of tempOrdner) fs.rmSync(d, { recursive: true, force: true }); });

const REPO = path.join(__dirname, '..');
const QUELLE = mitBibliothekenLesen(path.join(REPO, 'vivodepot.html'));
const PW = 'altbestand-pw-2026!';
const PLATZ = /(\/\* AB_WERK_INHALT_QUELLEN:BEGIN \*\/\nconst AB_WERK_INHALT_QUELLEN = )(.*)(;\n)/;
const RIEGEL = "  if (!_altbestandVollstaendig() && !(ziel.schemaVersion >= SCHEMA_VERSION_AKTUELL)) throw new Error('altbestand-fehlt');\n";
// Kennung des Moduls → Name der Tabelle im Kern. `hebt`: ohne sie wird kein älteres Depot gehoben.
const TABELLEN = Object.freeze({
  'fruehere-felder': { name: 'ALT_LABEL_REGISTER' },
  'b16-felder': { name: 'B16_FELDER', b16: true },
  'b16-instrumente': { name: 'B16_INSTRUMENT_IMPORT', hebt: true, b16: true },
  'b16-schritte': { name: 'B16_SCHRITTE', b16: true },
  'bereichsnamen-frueher': { name: '_BEREICH_ALT_LABEL' },
  'akzente-frueher': { name: 'SUBDEPOT_AKZENTE_FRUEHER' },
  'dokumenttypen-frueher': { name: '_DOKUMENTTYPEN_FRUEHER', hebt: true },
  'pro-identitaet-frueher': { name: '_PRO_IDENTITAET_FRUEHER', hebt: true },
  'altbestand-stufen': { name: '_ALTBESTAND_STUFEN', hebt: true },
  'kennungs-zuordnung': { name: 'KENNUNG_MAPPING', hebt: true, platz: 'let KENNUNG_MAPPING = [];' },   // 23.12.2026 (W27)
  'situationsfelder-frueher': { name: '_SITUATIONSFELDER_FRUEHER', hebt: true },   // 23.12.2026: Stufen 85 und 89
});
const HEBT = Object.keys(TABELLEN).filter((k) => TABELLEN[k].hebt);
const B16 = Object.keys(TABELLEN).filter((k) => TABELLEN[k].b16);

const VOLL = testProduktText(QUELLE, { slug: 'privat-de' });
const mitModulen = (waehlen) => VOLL.replace(PLATZ, (_, a, b, c) => a + JSON.stringify(waehlen(JSON.parse(b))) + c);
const ohne = (kennung) => mitModulen((m) => m.filter((x) => x.inhalt !== kennung));
const kopie = (o) => JSON.parse(JSON.stringify(o));
const mitAngaben = (kennung, aendern) => mitModulen((m) => m.map((x) => (x.inhalt === kennung ? { ...x, eintraege: aendern(kopie(x.eintraege)) } : x)));
const zuletzt = new Map();
function kern(text, optionen) {
  if (!zuletzt.has(text)) {
    const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'altbestand-'));
    tempOrdner.push(ordner);
    const p = path.join(ordner, 'vivodepot.html');
    fs.writeFileSync(p, text);
    zuletzt.set(text, p);
  }
  return ladeKern({ htmlPfad: zuletzt.get(text), kennungsPruefungAus: true, ...optionen });   // alte Kennungen sind hier Absicht
}
/* Ein Depot der Stufe 38, an dem jede Tabelle etwas zu tun hat: Vollmacht-Liste (39), KI-Verfügung mit Konflikt (40), Gate mit Ablageort (52),
   Katalog-Freitext (55), Dokumenttyp (86). */
const ALT = Object.freeze({
  schemaVersion: 38,
  dokumente: [{ id: 'd1', typ: 'testament', titel: 'Testament 2020' }],
  sektoren: {
    identitaet: { vorname: 'Maria', steuerklasse: 'vier mit Faktor' },
    vorsorge: {
      vollmachten: [{ id: 'v1', art: 'gesundheit', bevollmaechtigter: [{ override: 'Ida Beispiel' }] }],
      testament_vorhanden: 'ja', testament_ort: 'Notariat Dr. Beispiel',
    },
    verwaltung: { ki_zweck: 'Fragen der Familie' },
  },
});
const ANGABEN = ['Maria', 'vier mit Faktor', 'Ida Beispiel', 'Notariat Dr. Beispiel', 'Fragen der Familie', 'Testament 2020'];
function vollstaendig(d, wo) {
  const text = JSON.stringify(d);
  for (const a of ANGABEN) assert.ok(text.includes(a), wo + ': ' + a);
  const zeilen = d.sektoren.advanceCare.provisionInstruments;
  assert.equal(zeilen.length, 3, wo + ': Vollmacht, Testament, KI-Verfügung');
  assert.ok(zeilen.some((z) => z.instrument === 'enduring-power-of-attorney'), wo);
  assert.ok(zeilen.find((z) => z.purpose === 'Fragen der Familie').instrument, wo + ': die KI-Verfügung hat ihre Zeile');
  assert.equal(zeilen.find((z) => z.instrument === 'will').storageLocation, 'Notariat Dr. Beispiel', wo);
  assert.equal(d.dokumente[0].typ, 'will', wo);
  assert.equal('vorsorge' in d.sektoren, false, wo + ': nichts bleibt am alten Ort');
}
async function altdatei() {
  const { V } = kern(VOLL);
  await V.depotAnlegen(PW);
  const d = V.getData();
  Object.assign(d, kopie(ALT));
  return V.depotSerialisieren();
}
const stand = (d) => ({ schemaVersion: d.schemaVersion, dokumente: kopie(d.dokumente), sektoren: kopie(d.sektoren) });

test('[Altbestand] der Kern trägt keine dieser Tabellen als Literal, nur den Zugriff auf ihr Modul', () => {
  for (const [kennung, { name, platz }] of Object.entries(TABELLEN)) {
    // Jede Zuweisung an den Namen zählt; `platz`: der leere Platz vor dem Leser (tools/build-kennung-mapping-region.js), er steht genau einmal da.
    const alle = QUELLE.split('\n').filter((z) => new RegExp('^\\s*(?:(?:const|let|var) )?' + name.replace(/\$/g, '\\$') + ' = ').test(z));
    if (platz) assert.equal(alle.filter((z) => z === platz).length, 1, name + ': leerer Platz');
    const zeilen = alle.filter((z) => z !== platz);
    assert.equal(zeilen.length, 1, name);
    assert.match(zeilen[0], new RegExp("^\\s*(?:const )?[\\w$]+ = (_tiefEingefroren\\()?inhaltAusModul\\('" + kennung + "', '(liste|objekt)'\\)\\)?;"), name);
  }
});

test('[Altbestand] Vorbedingung: mit den Modulen wird das ältere Depot gehoben, und alle Angaben stehen am neuen Ort', async () => {
  const { V } = kern(VOLL);
  await V.depotLaden(await altdatei(), PW);
  assert.equal(V.getData().schemaVersion, V.SCHEMA_VERSION_AKTUELL);
  assert.equal(V.neuereFassungNurLesen(), false);
  vollstaendig(V.getData(), 'voll');
});

const FAELLE = Object.fromEntries(HEBT.map((k) => [k + ' fehlt', ohne(k)]).concat([
  ['altbestand-stufen ist verworfen', mitModulen((m) => m.map((x) => (x.inhalt === 'altbestand-stufen' ? { ...x, eintraege: [] } : x)))],
  ['in altbestand-stufen fehlt eine Angabe', mitModulen((m) => m.map((x) => (x.inhalt === 'altbestand-stufen'
    ? { ...x, eintraege: Object.fromEntries(Object.entries(x.eintraege).filter(([s]) => s !== 'kataloge')) } : x)))],
  // Einzelne Angaben, die eine Stufe braucht: der Schritt der Kinder (42), Dokumenttypen (84), Namen im Personenregister (88), Unterfelder.
  ['der Schritt für die Kinder fehlt', mitAngaben('altbestand-stufen', (e) => { delete e.stufen['42']; return e; })],
  ...['schema84', 'schema86'].map((k) => ['in dokumenttypen-frueher fehlt ' + k, mitAngaben('dokumenttypen-frueher', (e) => { delete e[k]; return e; })]),
  ['die früheren Namen im Personenregister fehlen', mitAngaben('bereich-ablauf', (e) => { delete e.personEntries.previousKeys; return e; })],
  ['die früher anders benannten Unterfelder fehlen', mitAngaben('bereich-ablauf', (e) => { delete e.subfieldsKeptUnderFormerKey; return e; })],
]));
for (const [name, text] of Object.entries(FAELLE)) {
  test('[Altbestand] ' + name + ': ein älteres Depot bleibt unverändert, nur lesend, mit Hinweis; mit den Modulen danach vollständig', async () => {
    const datei = await altdatei();
    const { V, document } = kern(text, { zusatzBindungen: ['neuereFassungHinweisZeigen'] });
    await V.depotLaden(datei, PW);
    assert.deepEqual(stand(V.getData()), kopie(ALT), 'weder umgeschrieben noch gehoben');
    assert.ok(!V.getData()._migrationHinweisNoetig, 'keine Meldung, das Depot sei umgestellt');
    assert.equal(V.neuereFassungNurLesen(), true);
    assert.equal(V.migrationFehlerErgebnis().fehler, 'altbestand-fehlt');
    V.__zusatz.neuereFassungHinweisZeigen();
    assert.match(String(document.getElementById('modal-inhalt').innerHTML), /id="migration-fehler-hinweis"/, 'der Hinweis erscheint');
    await assert.rejects(async () => V.depotSerialisieren(), (e) => e.code === 'migration-fehler-nur-lesen');
    assert.deepEqual(stand(V.getData()), kopie(ALT), 'nach dem verweigerten Speichern unverändert');
    const heil = kern(VOLL).V;
    await heil.depotLaden(datei, PW);
    vollstaendig(heil.getData(), 'danach mit Modulen');
  });
}

test('[Altbestand·Rot-Beweis] ohne den Riegel stiege die Stufe still, und Angaben gingen am neuen Ort verloren', async () => {
  assert.equal(QUELLE.split(RIEGEL).length, 2, 'der Riegel steht genau einmal im Kern');
  const { V } = kern(ohne('b16-instrumente').replace(RIEGEL, ''));
  await V.depotLaden(await altdatei(), PW);
  assert.equal(V.getData().schemaVersion, V.SCHEMA_VERSION_AKTUELL, 'gehoben');
  assert.equal(V.neuereFassungNurLesen(), false, 'und beschreibbar');
  assert.throws(() => vollstaendig(V.getData(), 'ohne Riegel'), 'das Testament hat keine Zeile');
});

test('[Altbestand] ein neues Depot und ein Depot der heutigen Stufe bleiben auch ohne die Module beschreibbar', async () => {
  const text = mitModulen((m) => m.filter((x) => !TABELLEN[x.inhalt]));
  const { V } = kern(text);
  await V.depotAnlegen(PW);
  V.getData().sektoren.identity = { givenName: 'Maria' };
  const datei = await V.depotSerialisieren();
  const W = kern(text).V;
  await W.depotLaden(datei, PW);
  assert.equal(W.neuereFassungNurLesen(), false);
  assert.equal(W.getData().sektoren.identity.givenName, 'Maria');
});

const FRUEHERE = [
  ...STUFEN.filter((s) => typeof s.baue === 'function').map((s) => ['Stufe ' + s.nach + ' — ' + s.was.slice(0, 60), s.baue]),
  ['Referenzdepot Schema 19', () => require('./fixtures/referenzdepot-schema19.js').baueDepotSchema19()],
];
test('[Altbestand] ohne die Module hält der Kern bei einem Depot jeder früheren Stufe an und fasst es nicht an', () => {
  const { V } = kern(ohne('altbestand-stufen'));
  assert.ok(FRUEHERE.length > 40, 'der Suchraum ist besetzt');
  for (const [name, bauen] of FRUEHERE) {
    const d = kopie(bauen());
    const vorher = JSON.stringify(d);
    assert.throws(() => V.depotNormalisieren(d), /altbestand-fehlt/, name);
    assert.equal(JSON.stringify(d), vorher, name + ': unverändert');
  }
});

test('[Altbestand·Vorgänger-App] ohne eine der Tabellen wird die Datei abgewiesen, nicht halb übernommen; mit ihnen geht keine Angabe verloren', async () => {
  const roh = JSON.stringify({ vorname: 'Anna', nachname: 'Beispiel', facharzt_1: 'Dr. Herz', konto_iban: 'DE02', notizen_start: 'Eigene Notiz' });   // erfunden
  for (const k of B16) {
    const { V } = kern(ohne(k));
    await V.depotAnlegen(PW);
    const plan = V.importPlan('vivodepot-beta', roh);
    assert.deepEqual([plan.ungueltig, (plan.zeilen || []).length, (plan.listen || []).length], [true, 0, 0], k);
  }
  const { V } = kern(VOLL);
  await V.depotAnlegen(PW);
  const plan = V.importPlan('vivodepot-beta', roh);
  assert.ok(!plan.ungueltig && plan.zeilen.length > 0 && plan.listen.length > 0);
});

test('[Altbestand·Vorgänger-App] ein Schritt, dessen Art der Kern nicht kennt, verliert nichts: seine Angaben stehen in den weiteren Angaben', () => {
  const { V } = kern(mitModulen((m) => m.map((x) => (x.inhalt === 'b16-schritte'
    ? { ...x, eintraege: x.eintraege.map((s) => (s.art === 'sammeln' ? { ...s, art: 'gibt-es-nicht' } : s)) } : x))));
  const r = V._b16Felder({ data: { vorname: 'Anna', facharzt_1: 'Dr. Herz', konto_iban: 'DE02', notizen_start: 'Eigene Notiz' } });
  const notiz = r.felder.find((f) => f.feldId === 'furtherDetails').wert;
  for (const a of ['Dr. Herz', 'DE02', 'Eigene Notiz']) assert.ok(String(notiz).includes(a), a);
});

for (const produkt of PRODUKTE) {
  test('[Altbestand·Produktbau] ' + produkt.slug + ' trägt jede Tabelle; fehlt eines der Module, bricht der Bau ab und nennt es', () => {
    const module = modulDateienFuer(produkt).map((p) => ({ basisname: path.basename(p), roh: JSON.parse(fs.readFileSync(p, 'utf8')) }));
    const bauen = (liste) => P.produktTextErzeugen(QUELLE, { modulauswahl: [], vorDepotKonfigurationInhaltFn: () => 'window.__vorDepotKonfiguration = [];\n', unsignierteModule: liste }).text;
    const gebacken = JSON.parse(PLATZ.exec(bauen(module))[2]).map((m) => m.inhalt);
    for (const k of Object.keys(TABELLEN)) {
      assert.ok(gebacken.includes(k), k);
      assert.throws(() => bauen(module.filter((m) => m.roh.inhalt !== k)), new RegExp('fehlen Inhalts-Module, nicht gebaut: ' + k), k);
    }
  });
}

/* Lese-App (23.12.2026, W27): die Zuordnung früherer Kennungen stand auch dort als Literal. Sie bekommt aus dem Rezept genau die Tabellen,
   die sie liest; fehlt eine, wird sie nicht gebaut, statt ein älteres Depot leer anzuzeigen. */
const LESEN = mitBibliothekenLesen(path.join(REPO, 'vivodepot-lesen.html'));
for (const produkt of PRODUKTE) {
  test('[Altbestand·Lese-App] ' + produkt.slug + ': die Tabellen kommen aus den Modulen des Rezepts; ohne eine bricht der Bau ab', () => {
    const module = modulDateienFuer(produkt).map((p) => ({ basisname: path.basename(p), roh: JSON.parse(fs.readFileSync(p, 'utf8')) }));
    const bauen = (liste) => P.leseTextErzeugen(LESEN, { unsignierteModule: require('../tools/lib/lese-fertigen.js').mitEigenenModulen(liste) }).text;
    // Genau die Tabellen, die die Lese-App liest: ihre eigenen (lese-*) und die gemeinsamen mit dem Kern.
    const gelesen = [...new Set([...LESEN.matchAll(/\binhaltAusModul\('([a-z0-9-]+)'/g)].map((m) => m[1]))].sort();
    assert.deepEqual(JSON.parse(PLATZ.exec(bauen(module))[2]).map((m) => m.inhalt).sort(), gelesen);
    // Eigene Tabellen der Lese-App bringt ihr eigenes Rezept mit, kein Produktrezept: lese-* und das Blatt der Lese-App (sheet-reader).
    const eigene = gelesen.filter((k) => k.startsWith('lese-') || k === 'sheet-reader');
    assert.deepEqual(module.filter((m) => eigene.includes(m.roh.inhalt)).map((m) => m.roh.inhalt), [], 'kein Produktrezept nennt sie');
    const gemeinsam = gelesen.filter((k) => !eigene.includes(k));
    assert.deepEqual(gemeinsam, ['acting-person', 'altbestand-stufen', 'bereich-ablauf', 'card', 'dokumenttypen-frueher', 'entry-kinds', 'kennungs-zuordnung', 'korb1-gruppen', 'list-row-filters', 'pro-identitaet-frueher', 'quick-view', 'row-references', 'situationsfelder-frueher', 'sprach-rahmen', 'vorsorge-ablauf']);
    for (const k of gemeinsam) {
      assert.throws(() => bauen(module.filter((m) => m.roh.inhalt !== k)), new RegExp('vivodepot-lesen.html: dem Rezept fehlen Inhalts-Module, nicht gebaut: ' + k), k);
    }
    // Fehlt eine eigene, bricht der Bau genauso ab.
    const alle = require('../tools/lib/lese-fertigen.js').mitEigenenModulen(module);
    for (const k of eigene) {
      assert.throws(() => P.leseTextErzeugen(LESEN, { unsignierteModule: alle.filter((m) => m.roh.inhalt !== k) }), new RegExp('vivodepot-lesen.html: dem Rezept fehlen Inhalts-Module, nicht gebaut: ' + k), k);
    }
  });
}

test('[Altbestand·Lese-App] ein älteres Depot erscheint unter den heutigen Kennungen; ohne das Modul bliebe es am alten Ort (Rot-Beweis)', () => {
  const { ladeLesen, _feldUmzuegeEinsetzen } = require('./load-lesen.js');
  const lesen = (html, opt) => ladeLesen({ html, ...opt }).V._foldVollmachtenLesen({ schemaVersion: 80, sektoren: { identitaet: { vorname: 'Maria' } } }).sektoren;
  assert.equal(PLATZ.exec(LESEN)[2], 'Object.freeze([])', 'die Quelle trägt keine Tabelle');
  assert.equal(lesen(_feldUmzuegeEinsetzen(LESEN, 'privat-de')).identity.givenName, 'Maria');
  // Ohne die Tabellen bleibt die Datei, wie sie ist (_umzugsModuleDa), keine Angabe geht verloren.
  assert.deepEqual(JSON.parse(JSON.stringify(lesen(LESEN, { abWerkInhalt: [] }))), { identitaet: { vorname: 'Maria' } });
});

/* Themenangaben der Umstellung (23.12.2026): Sie stehen nur im Modul. Ein erfundener Eintrag wirkt, ohne dass sich der Kern ändert. */

test('[Altbestand·Themenangaben] fehlt eine der Pflichtangaben, wird kein älteres Depot gehoben', () => {
  for (const angabe of ['instrument', 'anschrift', 'nurMitWert', 'umschlagFelderFrueher']) {
    const { V } = kern(mitAngaben('altbestand-stufen', (e) => { delete e[angabe]; return e; }));
    const d = kopie(ALT);
    assert.throws(() => V.depotNormalisieren(d), /altbestand-fehlt/, angabe);
    assert.deepEqual(d, kopie(ALT), angabe + ': unverändert');
  }
});

test('[Altbestand·Themenangaben] ein erfundener Eintrag wirkt ohne Änderung am Kern: Feld nur mit Wert, früheres Umschlagfeld', async () => {
  const { V } = kern(mitAngaben('altbestand-stufen', (e) => {
    e.nurMitWert.push('erfundenesFrueheresFeld'); e.umschlagFelderFrueher.push('erfundeneAbschrift'); return e;
  }));
  assert.equal(V.felderNurMitWert().has('erfundenesFrueheresFeld'), true);
  await V.depotAnlegen(PW);
  const u = await V.depotSerialisieren();
  V.markiereGespeichert();
  await V.depotLaden(kopie(u), PW);
  assert.equal(V.istUngespeichert(), false, 'Gegenprobe: ohne das frühere Feld gibt es nichts zu speichern');
  await V.depotLaden({ ...kopie(u), erfundeneAbschrift: [1] }, PW);
  assert.equal(V.istUngespeichert(), true, 'das frühere Feld wird erkannt, das nächste Speichern schreibt ohne es');
  assert.equal('erfundeneAbschrift' in await V.depotSerialisieren(), false);
});

/* Finding ALTER-NOTFALLCACHE-BLEIBT-IM-KLARTEXT (27.12.2026): the test above opens a file of today, whose fields are bound. An old file has no
   such binding, and the cache without a password came back with every save. */
test('[Altbestand·Umschlag] the old cache of a file without bound fields is gone after the next save, a field of a newer version stays', async () => {
  const { V } = kern(VOLL);
  await V.depotAnlegen(PW);
  const old = { ...kopie(await V.depotSerialisierenV3()), notfallCache: { bloodType: 'A' }, fieldOfTomorrow: { a: 1 } };
  await V.depotLaden(kopie(old), PW);
  assert.equal(V.istUngespeichert(), true, 'the next save is asked for');
  const saved = await V.depotSerialisieren();
  assert.equal('notfallCache' in saved, false);
  assert.deepEqual(kopie(saved.fieldOfTomorrow), { a: 1 });
  await V.depotLaden(kopie(saved), PW);
  assert.equal('notfallCache' in await V.depotSerialisieren(), false);
  /* A file that a version until v1118 has saved carries the cache and has bound it. */
  const { V: before } = kern(VOLL.replace(" || former.includes(k)", ''));
  await before.depotAnlegen(PW);
  await before.depotLaden({ ...kopie(await before.depotSerialisierenV3()), notfallCache: { bloodType: 'A' } }, PW);
  const bound = await before.depotSerialisieren();
  assert.equal('notfallCache' in bound, true, 'without the fix it is written back');
  await V.depotLaden(kopie(bound), PW);
  assert.equal('notfallCache' in await V.depotSerialisieren(), false);
});

test('[Altbestand·Vorgänger-App] ein erfundenes Kind-Feld kommt über das Modul an, ohne die Zuordnung steht es in den weiteren Angaben', () => {
  const roh = { data: { vorname: 'Anna', kinder_liste: [{ vorname: 'Mia', nachname: 'Beispiel', spielplatz: 'Am Teich' }] } };   // erfunden
  const mit = kern(mitAngaben('b16-schritte', (s) => s.map((x) => (x.von === 'kinder_liste' ? { ...x, zeile: { ...x.zeile, spielplatz: 'erfundenesFeld' } } : x)))).V._b16Felder(roh);
  assert.match(JSON.stringify(mit), /"erfundenesFeld":"Am Teich"/);
  const ohneZuordnung = kern(VOLL).V._b16Felder(roh);
  assert.doesNotMatch(JSON.stringify(ohneZuordnung), /erfundenesFeld/);
  assert.match(String(ohneZuordnung.felder.find((f) => f.feldId === 'furtherDetails').wert), /Am Teich/, 'nichts geht verloren');
});

test('[Depot-Schlüssel] ein angemeldeter Schlüssel steht im neuen Depot, wird zurückgehalten und zieht beim Umzug mit; ein unbekannter bleibt zurück', async () => {
  const MARKE = "\nif (CARD_STORE) _depotSchluesselAnmelden(CARD_STORE, ";
  assert.equal(VOLL.split(MARKE).length, 2, 'die Anmeldung steht genau einmal da');
  const { V } = kern(VOLL.replace(MARKE, () => "\n_depotSchluesselAnmelden('erfundenesThema', () => ({ wahl: null }));" + MARKE));
  assert.deepEqual(kopie(V.leeresDepot().erfundenesThema), { wahl: null });
  assert.ok(V.VOLLEXPORT_ZURUECKHALTEN_SCHLUESSEL.includes('erfundenesThema'));
  assert.ok(V.VOLLIMPORT_MITNEHMEN_SCHLUESSEL.includes('erfundenesThema'));
  await V.depotAnlegen(PW);
  const d = V.getData();
  d.erfundenesThema = { wahl: 'Angabe eins' }; d.nieEingeordnet = { text: 'Angabe zwei' };
  const ohneSensibles = JSON.stringify(V.vollExportJSON()), umzug = JSON.stringify(V.vollExportJSON({ sensibel: true }));
  for (const a of ['Angabe eins', 'Angabe zwei']) {
    assert.equal(ohneSensibles.includes(a), false, a + ': ohne Freigabe geht sie nicht mit');
    assert.equal(umzug.includes(a), true, a + ': der Umzug nimmt sie mit');
  }
});

test('[Depot-Schlüssel] die eingelesenen Begriffe gehen wie bisher auch ohne Freigabe mit; ohne die Angabe im Format-Modul bleiben sie zurück', async () => {
  const ANGABE = '"depotKey":"kdlEingelesen"';
  assert.equal(VOLL.split(ANGABE).length, 2, 'den Namen nennt allein die Zeile des Format-Moduls');
  for (const [text, geht] of [[VOLL, true], [VOLL.replace(ANGABE, () => '"depotKey":""'), false]]) {
    const { V } = kern(text);
    assert.equal(V.VOLLEXPORT_STRUKTURELL_SCHLUESSEL.includes('kdlEingelesen'), geht);
    await V.depotAnlegen(PW);
    V.getData().kdlEingelesen = { form: 3, fassung: '2025', begriffe: { erfunden: 'Begriff aus der Datei' } };
    assert.equal(JSON.stringify(V.vollExportJSON()).includes('Begriff aus der Datei'), geht);
    assert.equal(JSON.stringify(V.vollExportJSON({ sensibel: true })).includes('Begriff aus der Datei'), true, 'der Umzug nimmt sie immer mit');
  }
});
