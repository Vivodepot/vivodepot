'use strict';
/* Feld-Umzüge für ältere Depots (W04b, 22.12.2026; Klasse Datenverlust, Befund FELD-UMZUEGE-OHNE-MODUL-STILL-GEHOBEN). Die Tabelle kommt
   aus dem Umzugsmodul des Rezepts. Gemessen vor dem Riegel, Kern mit leerem Platz und Depot der Stufe 93: die Kette hob das Depot auf die
   heutige Stufe und meldete die Umstellung, die Angaben blieben am alten Ort liegen, das Depot war beschreibbar.
   Verlangt wird:
   - fehlt das Modul, bleibt ein älteres Depot Zeichen für Zeichen, wie es war, ist nur lesend mit Hinweis, und das Speichern wird verweigert;
     mit dem Modul zieht dieselbe Datei danach vollständig um;
   - ein Modul mit leerer Liste ist eine Aussage des Rezepts („hier zieht nichts um“): das Depot wird gehoben und bleibt beschreibbar;
   - jedes Produkt trägt das Modul, und der Produktbau bricht ohne es ab. */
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
const tempOrdner = [];
after(() => { for (const d of tempOrdner) fs.rmSync(d, { recursive: true, force: true }); });

const QUELLE = require('../tools/lib/ab-werk-listen.js').listenFuellen(mitBibliothekenLesen(path.join(__dirname, '..', 'vivodepot.html')));
const PW = 'feld-umzuege-pw-2026!';
const PLATZ = /(\/\* AB_WERK_FELD_UMZUEGE:BEGIN \*\/\nconst AB_WERK_FELD_UMZUEGE = )(.*)(;\n)/;
const RIEGEL = "  if (!_FELD_UMZUG_MODULE.some((m) => Array.isArray(m.umzuege)) && !(ziel.schemaVersion >= SCHEMA_VERSION_AKTUELL)) throw new Error('feld-umzuege-fehlen');\n";
const LEERE_LISTE = Object.freeze({ modulTyp: 'feldUmzuege', kennung: 'feld-umzuege-probe', moduleVersion: 1, aufgeloest: [], umzuege: [] });

const VOLL = testProduktText(QUELLE, { slug: 'privat-de' });
const mitPlatz = (wert) => VOLL.replace(PLATZ, (_, a, b, c) => a + JSON.stringify(wert) + c);
const FAELLE = {
  'das Modul fehlt': mitPlatz([]),
  'das Modul trägt keine Liste': mitPlatz([{ ...LEERE_LISTE, umzuege: undefined }]),
};
const kopie = (o) => JSON.parse(JSON.stringify(o));
const ablage = new Map();
function kern(text, optionen) {
  if (!ablage.has(text)) {
    const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'feld-umzuege-'));
    tempOrdner.push(ordner);
    const p = path.join(ordner, 'vivodepot.html');
    fs.writeFileSync(p, text);
    ablage.set(text, p);
  }
  return ladeKern({ htmlPfad: ablage.get(text), kennungsPruefungAus: true, ...optionen });   // alte Orte sind hier Absicht
}
const ALT = Object.freeze({
  schemaVersion: 93,
  sektoren: { identity: { givenName: 'Maria', pets: [{ name: 'Bello' }] }, assets: { homeSize: '80' } },
});
function allesUmgezogen(d, wo) {
  assert.deepEqual(kopie(d.sektoren.pets.pets).map((t) => t.name), ['Bello'], wo + ': Tiere');
  assert.equal(d.sektoren.housing.homeSize, '80', wo + ': Wohnfläche');
  assert.equal('pets' in d.sektoren.identity, false, wo + ': nichts bleibt am alten Ort');
}
async function altdatei() {
  const { V } = kern(VOLL);
  await V.depotAnlegen(PW);
  Object.assign(V.getData(), kopie(ALT));
  return V.depotSerialisieren();
}
const stand = (d) => ({ schemaVersion: d.schemaVersion, sektoren: kopie(d.sektoren) });

test('[Feld-Umzüge] Vorbedingung: mit dem Modul wird das ältere Depot gehoben, und die Angaben ziehen um', async () => {
  const { V } = kern(VOLL);
  await V.depotLaden(await altdatei(), PW);
  assert.equal(V.getData().schemaVersion, V.SCHEMA_VERSION_AKTUELL);
  allesUmgezogen(V.getData(), 'voll');
});

for (const [name, text] of Object.entries(FAELLE)) {
  test('[Feld-Umzüge] ' + name + ': öffnen, speichern, wieder öffnen lässt ein älteres Depot unverändert und meldet es', async () => {
    const datei = await altdatei();
    const { V, document } = kern(text, { zusatzBindungen: ['neuereFassungHinweisZeigen'] });
    await V.depotLaden(datei, PW);
    assert.deepEqual(stand(V.getData()), kopie(ALT), 'weder umgeschrieben noch gehoben');
    assert.ok(!V.getData()._migrationHinweisNoetig, 'keine Meldung, das Depot sei umgestellt');
    assert.equal(V.neuereFassungNurLesen(), true);
    assert.equal(V.migrationFehlerErgebnis().fehler, 'feld-umzuege-fehlen');
    V.__zusatz.neuereFassungHinweisZeigen();
    assert.match(String(document.getElementById('modal-inhalt').innerHTML), /id="migration-fehler-hinweis"/, 'der Hinweis erscheint');
    await assert.rejects(async () => V.depotSerialisieren(), (e) => e.code === 'migration-fehler-nur-lesen');
    assert.deepEqual(stand(V.getData()), kopie(ALT), 'nach dem verweigerten Speichern unverändert');
    const heil = kern(VOLL).V;
    await heil.depotLaden(datei, PW);
    allesUmgezogen(heil.getData(), 'danach mit Modul');
  });
}

test('[Feld-Umzüge·Rot-Beweis] ohne den Riegel stiege die Stufe still, und die Angaben blieben am alten Ort', async () => {
  assert.equal(QUELLE.split(RIEGEL).length, 2, 'der Riegel steht genau einmal im Kern');
  const { V } = kern(FAELLE['das Modul fehlt'].replace(RIEGEL, ''));
  await V.depotLaden(await altdatei(), PW);
  assert.equal(V.getData().schemaVersion, V.SCHEMA_VERSION_AKTUELL);
  assert.equal(V.neuereFassungNurLesen(), false);
  assert.equal(V.getData()._migrationHinweisNoetig, true);
  assert.deepEqual(kopie(V.getData().sektoren.identity.pets).map((t) => t.name), ['Bello']);
});

test('[Feld-Umzüge] ein Rezept, das bewusst keine Umzüge hat: das Modul ist da, die Liste leer, das Depot wird gehoben und bleibt beschreibbar', async () => {
  const { V } = kern(mitPlatz([LEERE_LISTE]));
  await V.depotLaden(await altdatei(), PW);
  assert.equal(V.getData().schemaVersion, V.SCHEMA_VERSION_AKTUELL);
  assert.equal(V.neuereFassungNurLesen(), false);
  assert.equal(V.getData().sektoren.assets.homeSize, '80', 'nichts zieht um, nichts geht verloren');
  await V.depotSerialisieren();
});

test('[Feld-Umzüge] ein neues Depot und ein Depot der heutigen Stufe bleiben auch ohne Modul beschreibbar', async () => {
  const { V } = kern(FAELLE['das Modul fehlt']);
  await V.depotAnlegen(PW);
  const datei = await V.depotSerialisieren();
  const W = kern(FAELLE['das Modul fehlt']).V;
  await W.depotLaden(datei, PW);
  assert.equal(W.neuereFassungNurLesen(), false);
});

test('[Feld-Umzüge·Weg B] geruestMitErscheinungsbild trägt das gemeinsame Umzugsmodul, hebt ein älteres Depot und verliert keine Angabe', () => {
  const wegB = require('../tools/lib/pages-erzeugnis.js').geruestMitErscheinungsbild();
  assert.deepEqual(JSON.parse(PLATZ.exec(wegB)[2]), JSON.parse(PLATZ.exec(VOLL)[2]));
  const { V } = kern(wegB);
  const d = V.depotNormalisieren(kopie(ALT));
  assert.equal(d.schemaVersion, V.SCHEMA_VERSION_AKTUELL);
  // Die Bereiche kommen bei Weg B erst zur Laufzeit dazu. Umgezogen oder nicht: jede Angabe steht genau einmal, und das Produkt zieht sie um.
  const s = kopie(d.sektoren);
  assert.equal([s.identity.pets, (s.pets || {}).pets].filter(Boolean).length, 1);
  assert.equal([(s.assets || {}).homeSize, (s.housing || {}).homeSize].filter(Boolean).length, 1);
  allesUmgezogen(kern(VOLL).V.depotNormalisieren(kopie(d)), 'Weg B, danach im Produkt');
});

for (const produkt of PRODUKTE) {
  test('[Feld-Umzüge·Produktbau] ' + produkt.slug + ' trägt das Modul; ohne es bricht der Bau ab, mit leerer Liste baut er', () => {
    const module = modulDateienFuer(produkt).map((p) => ({ basisname: path.basename(p), roh: JSON.parse(fs.readFileSync(p, 'utf8')) }));
    const bauen = (liste) => P.produktTextErzeugen(QUELLE, { modulauswahl: [], vorDepotKonfigurationInhaltFn: () => 'window.__vorDepotKonfiguration = [];\n', unsignierteModule: liste }).text;
    const umzuege = module.filter((m) => m.roh.modulTyp === 'feldUmzuege');
    const rest = module.filter((m) => m.roh.modulTyp !== 'feldUmzuege');
    assert.ok(umzuege.length > 0 && umzuege.every((m) => m.roh.umzuege.length > 0));
    assert.deepEqual(JSON.parse(PLATZ.exec(bauen(module))[2]), umzuege.map((m) => m.roh));
    assert.throws(() => bauen(rest), /fehlt das Modul der Feld-Umzüge, nicht gebaut/);
    assert.throws(() => bauen(rest.concat({ basisname: 'x.json', roh: { ...LEERE_LISTE, umzuege: undefined } })), /fehlt das Modul der Feld-Umzüge, nicht gebaut/);
    assert.deepEqual(JSON.parse(PLATZ.exec(bauen(rest.concat({ basisname: 'x.json', roh: LEERE_LISTE })))[2]), [LEERE_LISTE]);
  });
}
