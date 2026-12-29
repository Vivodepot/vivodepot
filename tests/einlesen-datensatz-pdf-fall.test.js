'use strict';
/* PDF-Fall Datensatz + KBV-PKA (30.11.2026, Befund PDF-FALL-PERSONEN, HOCH, Datenverlust-Klasse).
   Das PDF der Vorsorge trägt den Datensatz des Bereichs und das KBV-PKA-Bündel der Vollmacht. Wer es einliest, wer es zweimal
   einliest oder wer es in das Depot liest, aus dem es stammt, bekommt jede Vollmacht genau einmal und jede bevollmächtigte Person
   mit ihrem Namen, keine doppelt und keine still angelegt.
   Gemessen vor dem Fix: ins leere Depot kamen die Vollmachten mit Personen ohne Namen an (der Datensatz trug nur die Kennungen des
   Quelldepots), das KBV-PKA-Bündel legte daneben eine dritte Zeile an, ein zweites Einlesen machte aus zwei Zeilen fünf, und ins
   Quelldepot zurückgelesen wurden aus zwei Zeilen vier. Der Leser nimmt eine Kennung nur, wo sie hier eine Person ist, sonst den Namen
   aus dem Block `personen` des Datensatzes.
   Rot-Beweise: [PDF-Fall·Rot-Beweis·Personen] lädt den Kern, dessen Leser den Block `personen` nicht liest; dann fehlt die Person.
   [PDF-Fall·Rot-Beweis·Zeilen] lädt den Kern, dessen Leser die Vollmacht-Zeilen nicht als „dieselbe Zeile“ markiert; dann verdoppeln
   zweimal Einlesen und das Einlesen ins Quelldepot die Zeilen.
   Die Proben „zweimal“ und „Quelldepot“ brauchen den KBV-PKA-Leser und die Regel „dieselbe Instrument-Zeile“ (_instrumentZeileGleich)
   aus dem Rückweg der Einbettung; sie laufen am Kopf, wo beide stehen. Personen, Anschriften und Nummern sind erfunden. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const WEGWERF = [];   // jedes Wegwerf-Verzeichnis dieser Datei wird am Ende geräumt
function wegwerfVerzeichnis(vorsatz) { const d = require('node:fs').mkdtempSync(require('node:path').join(require('node:os').tmpdir(), vorsatz)); WEGWERF.push(d); return d; }
after(() => { for (const d of WEGWERF) require('node:fs').rmSync(d, { recursive: true, force: true }); });
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { vorsorgeDepotAnlegen } = require('../tools/lib/ips-vorsorge-beispiel.js');
const { kvnr } = require('../tools/isik-validieren.js');

const JETZT = '2026-10-02T12:00:00Z';
const VM = 'enduring-power-of-attorney';
const EINTRAG = [{ block: '', quelle: 'advanceCare', feld: 'provisionInstruments', abgeleitet: false, kennung: 'advanceCare.provisionInstruments' }];

async function quelle(opts) {
  const { V } = ladeKern(Object.assign({ zusatzBindungen: ['_datensatzAusEintraegen'] }, opts || {}));
  await vorsorgeDepotAnlegen(V);
  V.sektorFeldSetzen('health', 'insuranceNumber', kvnr('A', '12345678'));
  V.sektorFeldSetzen('identity', 'gender', 'w');
  Object.assign(V.getData().sektoren.advanceCare.provisionInstruments[0],
    { storageStreet: 'Rennweg', storageHouseNumber: '35', storagePostalCode: '56626', storageCity: 'Andernach' });
  return V;
}
async function leer(opts) {
  const { V } = ladeKern(opts || {});
  await V.depotAnlegen('pdf-fall-2026!');
  V.akteurSelbstErklaeren('Erika Beispiel');
  return V;
}
// Was das PDF der Vorsorge trägt: der Datensatz des Bereichs (er trägt den Block `personen`, antwort-schema.json) und, wo das Tor offen
// ist, die KBV-PKA-Bündel. Derselbe Datensatz ist die Datei eines Bereichs oder Anlasses ohne PDF: derselbe Leser, dieselbe Probe.
function pdfDateien(A, mitPka) {
  const ds = A.__zusatz._datensatzAusEintraegen(EINTRAG, { id: 'bereich:advanceCare', titel: 'Vorsorge' }, { sensibel: true });
  const pka = (mitPka && typeof A.formatDocuments === 'function') ? (A.formatDocuments('kbv-pka', JETZT, { sensibel: true }).bundles || []) : [];
  return [JSON.stringify(ds)].concat(pka.map((b) => JSON.stringify(b)));
}
function einlesen(V, texte) {
  for (const t of texte) {
    const id = V.importFormatErkennen(t, 'advanceCare');
    V.importAnwenden(V.kernAPI.importVorschau(id, t), { alleKonflikte: true });
  }
}
const vollmachten = (V) => (((V.getData().sektoren.advanceCare || {}).provisionInstruments) || []).filter((z) => z.instrument === VM);
const personen = (V) => vollmachten(V).flatMap((z) => (z.authorizedPersons || []).map((p) => V.personName(p))).sort();
const menschen = (V) => (V.getData().menschen || []).length;

test('[PDF-Fall·Personen] der Datensatz bringt jede bevollmächtigte Person mit Namen in ein anderes Depot, ohne sie still anzulegen', async () => {
  const A = await quelle();
  const soll = personen(A);
  assert.ok(soll.length >= 2, 'Vorbedingung: die Quelle trägt bevollmächtigte Personen');
  const B = await leer();
  const vorher = menschen(B);
  einlesen(B, pdfDateien(A, false));
  assert.equal(vollmachten(B).length, vollmachten(A).length, 'jede Vollmacht kommt an');
  assert.deepEqual(personen(B), soll, 'jede Person mit ihrem Namen, keine ohne');
  assert.equal(menschen(B), vorher, 'keine Person still angelegt');
  for (const z of vollmachten(B)) for (const p of z.authorizedPersons || []) assert.ok(!p.ref, 'kein Verweis ins Leere: ' + JSON.stringify(p));
});

// Am Kopf steht die Regel „dieselbe Instrument-Zeile“ im Kern; grün ist dann ihr Weg, nicht der Schutz für einen Kern ohne sie.
const KERN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
function regelDa() { assert.ok(/function _instrumentZeileGleich\(/.test(KERN), 'die Regel _instrumentZeileGleich steht im Kern'); }

test('[PDF-Fall·zweimal] Datensatz und KBV-PKA zweimal eingelesen: jede Vollmacht einmal, jede Person einmal', async () => {
  regelDa();
  const A = await quelle();
  const texte = pdfDateien(A, true);
  assert.ok(texte.length >= 2, 'Positivkontrolle: das KBV-PKA-Tor ist offen');
  const B = await leer();
  einlesen(B, texte);
  const einmal = { zeilen: vollmachten(B).length, personen: personen(B) };
  assert.equal(einmal.zeilen, vollmachten(A).length, 'das KBV-PKA-Bündel legt keine Zeile neben die aus dem Datensatz');
  assert.deepEqual(einmal.personen, personen(A));
  einlesen(B, texte);
  assert.equal(vollmachten(B).length, einmal.zeilen, 'zweites Einlesen legt keine zweite Vollmacht-Zeile an');
  assert.deepEqual(personen(B), einmal.personen, 'keine bevollmächtigte Person doppelt');
});

test('[PDF-Fall·Quelldepot] das PDF in das Depot, aus dem es stammt: keine zweite Vollmacht-Zeile, keine doppelte Person', async () => {
  regelDa();
  const A = await quelle();
  const vorher = { zeilen: vollmachten(A).length, personen: personen(A), menschen: menschen(A) };
  einlesen(A, pdfDateien(A, true));
  assert.equal(vollmachten(A).length, vorher.zeilen, 'die vorhandenen Vollmachten bekommen keinen Zwilling');
  assert.deepEqual(personen(A), vorher.personen, 'keine bevollmächtigte Person doppelt');
  assert.equal(menschen(A), vorher.menschen, 'keine Person neu angelegt');
});

test('[PDF-Fall·Rot-Beweis·Personen] liest der Leser den Block personen nicht, fehlt die Person', async () => {
  const kern = KERN;
  const mitNamen = 'const namen = _datensatzPersonenNamen(ds);';
  assert.equal(kern.split(mitNamen).length, 2, 'die Stelle gibt es genau einmal');
  const datei = path.join(wegwerfVerzeichnis('pdf-fall-'), 'vivodepot.html');
  fs.writeFileSync(datei, kern.replace(mitNamen, 'const namen = new Map();'));
  const opts = { htmlPfad: datei, backen: true };
  const A = await quelle(opts);
  const B = await leer(opts);
  einlesen(B, pdfDateien(A, false));
  assert.notDeepEqual(personen(B), personen(A), 'ohne den Block fehlt die Person');
});

test('[PDF-Fall·Rot-Beweis·Zeilen] ohne die Markierung „dieselbe Zeile“ verdoppeln zweimal Einlesen und das Quelldepot die Vollmachten', async () => {
  regelDa();
  const markiert = '(instrumente ? Object.assign(z, { _gleicheZeile: true }) : z)';
  assert.equal(KERN.split(markiert).length, 2, 'die Stelle gibt es genau einmal');
  const datei = path.join(wegwerfVerzeichnis('pdf-fall-'), 'vivodepot.html');
  // Seit dem Abgleich nach der Kennung (_importListMatch, tests/import-eigene-datei-zweimal.test.js) hält auch er den Zwilling ab:
  // für den Beweis fällt er mit weg, damit die Markierung allein geprüft ist.
  const abgleich = "present.findIndex((r) => r && r.id === e.id)";
  assert.equal(KERN.split(abgleich).length, 2, 'den Abgleich gibt es genau einmal');
  fs.writeFileSync(datei, KERN.replace(markiert, 'z').replace(abgleich, '-1'));
  const opts = { htmlPfad: datei, backen: true };
  const A = await quelle(opts);
  const texte = pdfDateien(A, true);
  const B = await leer(opts);
  einlesen(B, texte);
  const einmal = vollmachten(B).length;
  einlesen(B, texte);
  assert.ok(vollmachten(B).length > einmal, 'zweimal: ohne die Markierung kommt eine zweite Zeile');
  const vorher = vollmachten(A).length;
  einlesen(A, texte);
  assert.ok(vollmachten(A).length > vorher, 'Quelldepot: ohne die Markierung bekommt die Vollmacht einen Zwilling');
});

/* Kann der Leser eine Person nicht auflösen (keine Person dieser Kennung hier, kein Name im Block `personen`), fällt sie nicht still:
   die Vorschau nennt sie je Person als nicht zuzuordnen. Rot-Beweis: ohne die Meldung steht nichts in der Vorschau. */
function ohneNamen(A) {
  const ds = A.__zusatz._datensatzAusEintraegen(EINTRAG, { id: 'bereich:advanceCare', titel: 'Vorsorge' }, { sensibel: true });
  delete ds.personen;
  return JSON.stringify(ds);
}
test('[PDF-Fall·nicht zuordenbar] eine Person ohne Namen kommt nicht an und steht je Person in der Vorschau', async () => {
  const A = await quelle();
  const anzahl = vollmachten(A).reduce((n, z) => n + (z.authorizedPersons || []).length, 0);
  const B = await leer();
  const plan = B.kernAPI.importVorschau('vivodepot-datensatz', ohneNamen(A));
  const offen = (plan.verworfeneFelder || []).filter((v) => v.grund === 'person-nicht-zuordenbar');
  assert.equal(offen.length, anzahl, 'je Person eine Zeile');
  assert.ok(offen.every((v) => v.ausDatei && v.name), 'mit der Beschriftung des Felds, in der Vorschau gezeigt');
  const text = B.importAnzeigeText(B.importAnzeigeModell('vorlage', { defVerworfen: offen }));
  assert.match(text, new RegExp(B.STRINGS.importGrundPersonNichtZuordenbar.replace('{name}', '.+').replace(/[()]/g, '\\$&')), 'der Satz nennt sie');
  B.importAnwenden(plan, { alleKonflikte: true });
  for (const z of vollmachten(B)) for (const p of z.authorizedPersons || []) assert.ok(!p.ref, 'kein Verweis ins Leere');
});
test('[PDF-Fall·Rot-Beweis·nicht zuordenbar] ohne die Meldung fällt die Person still', async () => {
  const melden = "if (!name && Array.isArray(offen)) offen.push(uf);";
  assert.equal(KERN.split(melden).length, 2, 'die Stelle gibt es genau einmal');
  const datei = path.join(wegwerfVerzeichnis('pdf-fall-'), 'vivodepot.html');
  fs.writeFileSync(datei, KERN.replace(melden, ''));
  const opts = { htmlPfad: datei, backen: true };
  const A = await quelle(opts);
  const B = await leer(opts);
  const plan = B.kernAPI.importVorschau('vivodepot-datensatz', ohneNamen(A));
  assert.equal((plan.verworfeneFelder || []).filter((v) => v.grund === 'person-nicht-zuordenbar').length, 0, 'ohne die Meldung: still');
});

/* Gleichnamige Personen bleiben getrennt: zwei verschiedene Menschen mit demselben Namen in einer Vollmacht kommen als zwei Einträge an,
   nicht als einer; der Name wird keiner anderen Person dieses Depots zugeschlagen. */
test('[PDF-Fall·gleichnamig] zwei verschiedene Personen mit demselben Namen bleiben zwei', async () => {
  const A = await quelle();
  const zeile = vollmachten(A).find((z) => (z.authorizedPersons || []).length >= 2);
  assert.ok(zeile, 'Vorbedingung: eine Vollmacht mit zwei Bevollmächtigten');
  const [p1, p2] = zeile.authorizedPersons.map((p) => (A.getData().menschen || []).find((m) => m.id === p.ref));
  assert.ok(p1 && p2 && p1.id !== p2.id, 'Vorbedingung: zwei verschiedene Menschen');
  for (const k of ['name', 'givenName', 'familyName']) if (k in p1) p2[k] = p1[k];
  const B = await leer();
  B.akteurSelbstErklaeren('Erika Beispiel');
  einlesen(B, pdfDateien(A, false));
  const ziel = vollmachten(B).find((z) => (z.authorizedPersons || []).length >= 2);
  assert.ok(ziel, 'die Vollmacht kommt mit beiden an');
  assert.equal(ziel.authorizedPersons.length, 2, 'zwei Einträge, nicht einer');
  assert.equal(B.personName(ziel.authorizedPersons[0]), B.personName(ziel.authorizedPersons[1]), 'beide mit demselben Namen');
  for (const p of ziel.authorizedPersons) assert.ok(!p.ref, 'keiner wird einer Person dieses Depots zugeschlagen');
});
