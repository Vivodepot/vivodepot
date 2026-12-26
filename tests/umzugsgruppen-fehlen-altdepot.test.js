'use strict';
/* Umzugsgruppen für ältere Depots (W04, 22.12.2026; Klasse Datenverlust). Bis dahin stand die Tabelle im Kern, seither kommt sie aus
   dem Inhalts-Modul `korb1-gruppen`. Gemessen vor dem Riegel, Kern mit leerem Steckplatz und Depot der Stufe 66: die Kette hob das Depot
   auf die heutige Stufe und meldete die Umstellung, die flachen Altfelder blieben unsichtbar liegen, das Depot war beschreibbar.
   Verlangt wird:
   - ohne Umzugsgruppen bleibt ein älteres Depot Zeichen für Zeichen, wie es war (Stufe, Bereiche, keine Umstellungsmeldung), ist nur
     lesend mit Hinweis, das Speichern wird verweigert, und die unveränderte Datei öffnet mit den Gruppen danach vollständig;
   - dasselbe für ein Sub-Depot und für „Ganzes Depot“ einlesen;
   - die Lese-App zieht dieselben Werte um, ob das Modul im Rezept steht oder nicht (sie trägt die Tabelle noch selbst);
   - jedes Produkt trägt das Modul, und der Produktbau bricht ohne es ab. */
const { test, after } = require('node:test');
const { listenFuellen } = require('../tools/lib/ab-werk-listen.js');
const mitBibliothekenLesen = (datei) => listenFuellen(require('../tools/lib/bibliotheken-einsetzen.js').mitBibliothekenLesen(datei));   // wie der Bau: Bibliotheken und Listen
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { ladeLesen, _feldUmzuegeEinsetzen } = require('./load-lesen.js');
const { testProduktText } = require('./produkt-test-backen.js');
const { PRODUKTE, modulDateienFuer } = require('../tools/lib/vier-produkte.js');
const P = require('../tools/lib/produkt-text-erzeugen.js');
const tempOrdner = [];
after(() => { for (const d of tempOrdner) fs.rmSync(d, { recursive: true, force: true }); });

const REPO = path.join(__dirname, '..');
const QUELLE = require('../tools/lib/ab-werk-listen.js').listenFuellen(mitBibliothekenLesen(path.join(REPO, 'vivodepot.html')));
const PW = 'umzugsgruppen-pw-2026!';
const PLATZ = /(\/\* AB_WERK_INHALT_QUELLEN:BEGIN \*\/\nconst AB_WERK_INHALT_QUELLEN = )(.*)(;\n)/;
const RIEGEL = "  if (!_KORB1_GRUPPEN.length && !(ziel.schemaVersion >= SCHEMA_VERSION_AKTUELL)) throw new Error('umzugsgruppen-fehlen');\n";

const VOLL = testProduktText(QUELLE, { slug: 'privat-de' });
const mitModulen = (waehlen) => VOLL.replace(PLATZ, (_, a, b, c) => a + JSON.stringify(waehlen(JSON.parse(b))) + c);
const FAELLE = {
  'leerer Steckplatz': mitModulen(() => []),
  'nur das Modul fehlt': mitModulen((m) => m.filter((x) => x.inhalt !== 'korb1-gruppen')),
  'das Modul ist verworfen': mitModulen((m) => m.map((x) => (x.inhalt === 'korb1-gruppen' ? { ...x, eintraege: {} } : x))),
};
const kopie = (o) => JSON.parse(JSON.stringify(o));
const zuletzt = new Map();
function kern(text, optionen) {
  if (!zuletzt.has(text)) {
    const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'umzugsgruppen-'));
    tempOrdner.push(ordner);
    const p = path.join(ordner, 'vivodepot.html');
    fs.writeFileSync(p, text);
    zuletzt.set(text, p);
  }
  return ladeKern({ htmlPfad: zuletzt.get(text), kennungsPruefungAus: true, ...optionen });   // alte Kennungen sind hier Absicht
}
const ALT = Object.freeze({
  schemaVersion: 66,
  sektoren: {
    identitaet: { vorname: 'Maria', ausweis_nr: 'L01X00T47', ausweis_gueltig: '2031-05-04' },
    gesundheit: { krankenkassenkarte_ort: 'Schrank im Flur' },
    sozialversicherung: { pflegekasse_nr: 'P-77' },
  },
});
const UMGEZOGEN = [['identity', 'idDocuments', 'documentNumber', 'L01X00T47'], ['health', 'healthInsuranceCards', 'storageLocation', 'Schrank im Flur'],
  ['socialInsurance', 'longTermCareFundNumbers', 'longTermCareFundNumber', 'P-77']];
function allesUmgezogen(d, wo) {
  for (const [s, l, u, wert] of UMGEZOGEN) assert.equal(((d.sektoren[s] || {})[l] || [{}])[0][u], wert, wo + ': ' + s + '.' + l);
}
async function altdatei() {
  const { V } = kern(VOLL);
  await V.depotAnlegen(PW);
  Object.assign(V.getData(), kopie(ALT));
  return V.depotSerialisieren();
}
const stand = (d) => ({ schemaVersion: d.schemaVersion, sektoren: kopie(d.sektoren) });

test('[Umzugsgruppen] Vorbedingung: mit dem Modul wird das ältere Depot gehoben, und alle Angaben ziehen um', async () => {
  const { V } = kern(VOLL);
  await V.depotLaden(await altdatei(), PW);
  assert.equal(V.getData().schemaVersion, V.SCHEMA_VERSION_AKTUELL);
  assert.equal(V.neuereFassungNurLesen(), false);
  allesUmgezogen(V.getData(), 'voll');
});

for (const [name, text] of Object.entries(FAELLE)) {
  test('[Umzugsgruppen] ' + name + ': öffnen, speichern, wieder öffnen lässt ein älteres Depot unverändert und meldet es', async () => {
    const datei = await altdatei();
    const { V, document } = kern(text, { zusatzBindungen: ['neuereFassungHinweisZeigen'] });
    assert.equal(V._KORB1_GRUPPEN.length, 0);
    await V.depotLaden(datei, PW);
    assert.deepEqual(stand(V.getData()), kopie(ALT), 'weder umgeschrieben noch gehoben');
    assert.ok(!V.getData()._migrationHinweisNoetig, 'keine Meldung, das Depot sei umgestellt');
    assert.equal(V.neuereFassungNurLesen(), true);
    assert.equal(V.migrationFehlerErgebnis().fehler, 'umzugsgruppen-fehlen');
    V.__zusatz.neuereFassungHinweisZeigen();
    assert.match(String(document.getElementById('modal-inhalt').innerHTML), /id="migration-fehler-hinweis"/, 'der Hinweis erscheint');
    await assert.rejects(async () => V.depotSerialisieren(), (e) => e.code === 'migration-fehler-nur-lesen');
    assert.deepEqual(stand(V.getData()), kopie(ALT), 'nach dem verweigerten Speichern unverändert');

    const nochmal = kern(text).V;
    await nochmal.depotLaden(datei, PW);
    assert.deepEqual(stand(nochmal.getData()), kopie(ALT));
    const heil = kern(VOLL).V;
    await heil.depotLaden(datei, PW);
    allesUmgezogen(heil.getData(), 'danach mit Modul');
  });
}

test('[Umzugsgruppen·Rot-Beweis] ohne den Riegel stiege die Stufe still, und die Altfelder blieben liegen', async () => {
  assert.equal(QUELLE.split(RIEGEL).length, 2, 'der Riegel steht genau einmal im Kern');
  // Nur dieses Modul fehlt: bei leerem Steckplatz hielte der Riegel für den übrigen Altbestand (22.12.2026) den Kern trotzdem an.
  const { V } = kern(FAELLE['nur das Modul fehlt'].replace(RIEGEL, ''));
  await V.depotLaden(await altdatei(), PW);
  assert.equal(V.getData().schemaVersion, V.SCHEMA_VERSION_AKTUELL);
  assert.equal(V.neuereFassungNurLesen(), false);
  assert.equal(V.getData()._migrationHinweisNoetig, true);
  assert.equal(V.getData().sektoren.identity.ausweis_nr, 'L01X00T47');
});

test('[Umzugsgruppen] ein neues Depot und ein Depot der heutigen Stufe bleiben auch ohne Gruppen beschreibbar', async () => {
  const text = FAELLE['leerer Steckplatz'];
  const { V } = kern(text);
  await V.depotAnlegen(PW);
  const datei = await V.depotSerialisieren();
  const W = kern(text).V;
  await W.depotLaden(datei, PW);
  assert.equal(W.neuereFassungNurLesen(), false);
});

test('[Umzugsgruppen] ein älteres Sub-Depot bleibt unverändert und nur lesend, sein Umschlag Byte für Byte', async () => {
  const { V } = kern(FAELLE['leerer Steckplatz']);
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Tochter');
  const inhalt = { ...kopie(ALT), menschen: [{ id: 'p-sub', name: 'Ida Sub', birthDate: '1940-01-01' }] };
  const umschlag = await V.subDepotVersiegeln(inhalt, 'sub-pw-2026-lang!');
  const { depotUUID } = V.subDepotEinhaengen(V.depotDateiAusUmschlag(umschlag), { bezeichnung: 'Ida', inhaberin: 'Ida Sub' });
  const eintrag = () => V.getData().verwalteteDepots.find((x) => x.depotUUID === depotUUID);
  const vorher = JSON.stringify(eintrag().umschlag);
  await V.subDepotVertrauenOeffnen(depotUUID, 'sub-pw-2026-lang!');
  V.subKontextBetreten(depotUUID);
  assert.deepEqual(stand(V.getData()), kopie(ALT));
  assert.equal(V.neuereFassungNurLesen(), true);
  await V.subKontextVerlassen();
  assert.equal(JSON.stringify(eintrag().umschlag), vorher);
});

test('[Umzugsgruppen] „Ganzes Depot“ weist einen älteren Export mit eigenem Satz ab und übernimmt nichts', async () => {
  const export_ = JSON.stringify({ _typ: 'vivodepot-klartext-export', depot: kopie(ALT) });
  const { V } = kern(FAELLE['leerer Steckplatz']);
  await V.depotAnlegen(PW);
  const plan = V.importPlan('json', export_);
  assert.deepEqual([plan.ungueltig, plan.grund, plan.zeilen.length, plan.listen.length], [true, 'migration-fehler', 0, 0]);
  assert.equal(V.importUngueltigNachricht(plan), V.STRINGS.importMigrationFehler);
  const { V: heil } = kern(VOLL);
  await heil.depotAnlegen(PW);
  assert.equal(heil.importPlan('json', export_).ungueltig, false, 'Gegenprobe: mit dem Modul liest er die Datei');
});

test('[Umzugsgruppen] die Lese-App zieht dieselben Angaben um; ohne die Umzugsgruppen im Rezept wird sie nicht gebaut', () => {
  const lesen = mitBibliothekenLesen(path.join(REPO, 'vivodepot-lesen.html'));
  const module = modulDateienFuer(PRODUKTE.find((p) => p.slug === 'privat-de')).map((p) => ({ basisname: path.basename(p), roh: JSON.parse(fs.readFileSync(p, 'utf8')) }));
  const eigene = ['kennungs-zuordnung', 'pro-identitaet-frueher', 'situationsfelder-frueher'];   // diese liest die Lese-App selbst (tests/kern-raus-altbestand-modul-probe.test.js)
  const ohne = module.filter((m) => m.roh.modulTyp !== 'inhalt' || eigene.includes(m.roh.inhalt) || /^card-/.test(m.roh.inhalt));   // die Notfallkarte hat einen eigenen Platz
  assert.ok(ohne.length < module.length);
  const bauen = (liste) => P.leseTextErzeugen(lesen, { unsignierteModule: require('../tools/lib/lese-fertigen.js').mitEigenenModulen(liste) }).text;
  assert.ok(bauen(module).length > lesen.length, 'Gegenprobe: mit den Modulen baut sie');
  assert.throws(() => bauen(ohne), /vivodepot-lesen\.html: dem Rezept fehlen Inhalts-Module, nicht gebaut: .*korb1-gruppen/);
  const { V: L } = ladeLesen({ html: _feldUmzuegeEinsetzen(lesen, 'privat-de') });
  allesUmgezogen(L._foldVollmachtenLesen(kopie(ALT)), 'Lese-App');
});

/* Bedingung R3 der Krypto-Gegenlesung (22.12.2026): Weg B (module-apps/*) baut aus dem Gerüst. Er trägt dieselben Inhalts-Module wie
   privat-de und hebt ein älteres Depot. Rot-Beweis: dasselbe Erzeugnis mit leerem Steckplatz lässt es liegen. */
test('[Umzugsgruppen·Weg B] geruestMitErscheinungsbild trägt dieselben Inhalts-Module wie privat-de und hebt ein älteres Depot', () => {
  const wegB = require('../tools/lib/pages-erzeugnis.js').geruestMitErscheinungsbild();
  const module = (text) => JSON.parse(PLATZ.exec(text)[2]);
  // Das Rezept nennt mehr als den wörtlichen Aufruf: die Blätter (sheet-<name>, der Kern setzt den Namen zusammen) und Tabellen, die ein Format-Modul nennt.
  const rezept = modulDateienFuer(PRODUKTE.find((p) => p.slug === 'privat-de')).map((p) => JSON.parse(fs.readFileSync(p, 'utf8')))
    .filter((m) => m.modulTyp === 'inhalt' && !/^card-/.test(m.inhalt)).map((m) => m.inhalt).sort();   // die Notfallkarte hat einen eigenen Platz
  assert.deepEqual(module(wegB).map((m) => m.inhalt).sort(), rezept);
  assert.deepEqual(gefragt.filter((k) => !rezept.includes(k)), [], 'jede Tabelle, die der Kern wörtlich abfragt, ist dabei');
  const jeKennung = (liste) => Object.fromEntries(liste.map((m) => [m.inhalt, m]));
  assert.deepEqual(jeKennung(module(wegB)), jeKennung(module(VOLL)));
  const { V } = kern(wegB);
  const d = V.depotNormalisieren(kopie(ALT));
  assert.equal(d.schemaVersion, V.SCHEMA_VERSION_AKTUELL);
  allesUmgezogen(d, 'Weg B');
  const { V: L } = kern(wegB.replace(PLATZ, (_, a, b, c) => a + '[]' + c));
  assert.throws(() => L.depotNormalisieren(kopie(ALT)), /umzugsgruppen-fehlen/);
});

// Der Bau, wie ihn alle Wege gehen (produktTextErzeugen); jede Tabelle, die der Kern abfragt, braucht ihr Modul.
const gefragt = [...new Set([...QUELLE.matchAll(/\binhaltAusModul\('([a-z0-9-]+)'/g)].map((m) => m[1]))].sort();
for (const produkt of PRODUKTE) {
  test('[Umzugsgruppen·Produktbau] ' + produkt.slug + ' trägt das Modul; ohne es, und ohne jedes andere Inhalts-Modul, bricht der Bau ab', () => {
    const module = modulDateienFuer(produkt).map((p) => ({ basisname: path.basename(p), roh: JSON.parse(fs.readFileSync(p, 'utf8')) }));
    const bauen = (liste) => P.produktTextErzeugen(QUELLE, { modulauswahl: [], vorDepotKonfigurationInhaltFn: () => 'window.__vorDepotKonfiguration = [];\n', unsignierteModule: liste }).text;
    assert.ok(gefragt.includes('korb1-gruppen'));
    const gebacken = JSON.parse(PLATZ.exec(bauen(module))[2]);
    assert.ok(gebacken.find((m) => m.inhalt === 'korb1-gruppen').eintraege.length > 0);
    for (const k of gefragt) {
      assert.throws(() => bauen(module.filter((m) => m.roh.inhalt !== k)), new RegExp('fehlen Inhalts-Module, nicht gebaut: ' + k + '$'), k);
    }
    assert.throws(() => bauen(module.map((m) => (m.roh.inhalt === 'korb1-gruppen' ? { ...m, roh: { ...m.roh, eintraege: [] } } : m))), /nicht gebaut: korb1-gruppen$/, 'ein leeres Modul zählt nicht');
  });
}
