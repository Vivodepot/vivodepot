'use strict';
/* Das Dokument als Gegenstand (Bauplan Dokumente einfach, Wagen L1, 07.11.2026).
   Ein Dokument ist der Datensatz in data.dokumente[]; die Datei liegt in data.mappe[] (mappeRef), der Ablageort im Register
   data.dokumentOrte. Geprüft wird:
   - [Migration] eine abgelegte Datei ohne Datensatz wird ein Dokument; eine Datei, auf die ein Feld zeigt (Profilfoto), nicht.
     Zweimal migrieren ergibt dasselbe, die Zahl der Dateien bleibt gleich (Bedingung 2 der Entscheidung E1).
   - [Suche] „Miet“ findet genau ein Dokument, die vorher nur abgelegte Datei „Mietvertrag“. Ohne L1 ist das rot: die Datei hat
     keinen Datensatz, und es gibt keine Liste über Dokumente.
   - [Ort] der Ablageort ist suchbar und steht in den Chips der benutzten Orte.
   - [Zuschnitt] der Ort geht nur mit dem weiten Baustein hinaus. Rot-Beweis zur Form: ein Feld am Datensatz ginge im engen
     Zuschnitt mit, weil der Datensatz dort ganz kopiert wird.
   - [Schema] Stufe 105 legt das leere Register an und ändert keinen Wert. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const PW = 'Dokument-Gegenstand-2026!';
const pdf = (marke) => 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4 ' + marke).toString('base64');
const png = 'data:image/png;base64,iVBORw0KGgo=';

function fuellen(d) {
  d.sektoren.identity = Object.assign({}, d.sektoren.identity, { givenName: 'Ilse', profilePhoto: { ref: 'm-foto', override: '' } });
  d.sektoren.housing = { ownedOrRented: 'miete' };
  d.mappe = [
    { id: 'm-miet', beschriftung: 'Mietvertrag', dateiname: 'mietvertrag.pdf', bereich: 'housing', mime: 'application/pdf', inhalt: pdf('MIET'), sensibel: false, hinzugefuegtAm: '2026-11-01' },
    { id: 'm-foto', beschriftung: 'Profilfoto', bereich: 'allgemein', mime: 'image/png', inhalt: png, sensibel: false },
    { id: 'm-pass', beschriftung: 'Reisepass-Scan', bereich: 'identity', mime: 'image/jpeg', inhalt: png, sensibel: false },
    { id: 'm-alt', beschriftung: 'Befund alt', bereich: 'health', mime: 'application/pdf', inhalt: pdf('ALT'), sensibel: true },
  ];
  d.dokumente = [
    { id: 'd-befund', typ: '', name: 'Befund mit Datei', sektorId: 'health', mappeRef: { ref: 'm-alt', override: null }, felder: [], sensibel: true, quelle: 'eigen' },
  ];
}
async function depot() {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  const d = V.getData();
  fuellen(d);
  V.setData(d);
  return V;
}

test('[Gegenstand·Migration] eine Datei ohne Datensatz wird ein Dokument, ein Profilfoto nicht; zweimal ergibt dasselbe', async () => {
  const V = await depot();
  const d = V.getData();
  const dateienVorher = JSON.stringify(d.mappe);
  assert.equal(V.dokumenteVerwaisteAufnehmen(d), 2, 'Mietvertrag und Reisepass-Scan bekommen einen Datensatz');
  const nachEins = JSON.stringify(d);
  assert.equal(V.dokumenteVerwaisteAufnehmen(d), 0, 'der zweite Lauf findet nichts');
  assert.equal(JSON.stringify(d), nachEins, 'zweimal migrieren ergibt dasselbe');
  assert.equal(JSON.stringify(d.mappe), dateienVorher, 'keine Datei verändert, keine verloren');
  const zuDatei = (id) => d.dokumente.filter((x) => x.mappeRef && x.mappeRef.ref === id);
  assert.equal(zuDatei('m-miet').length, 1);
  assert.equal(zuDatei('m-foto').length, 0, 'das Profilfoto ist kein Dokument');
  assert.equal(zuDatei('m-alt').length, 1, 'kein zweiter Datensatz zu einer Datei, die schon einen hat');
  const miet = zuDatei('m-miet')[0];
  assert.equal(miet.name, 'Mietvertrag');
  assert.equal(miet.sektorId, 'housing');
  assert.equal(miet.quelle, 'migration');
  assert.equal(miet.erstelltAm, '2026-11-01', 'das Datum der Ablage bleibt das Datum des Dokuments');
});

test('[Gegenstand·Migration·Öffnen] der Weg beim Öffnen nimmt die Datei auf, und ein zweites Öffnen ändert nichts', async () => {
  const V = await depot();
  const d = V.depotNormalisieren(V.getData());
  const einmal = JSON.stringify(d);
  assert.ok(d.dokumente.some((x) => x.mappeRef && x.mappeRef.ref === 'm-miet'));
  assert.equal(JSON.stringify(V.depotNormalisieren(d)), einmal, 'idempotent auch über depotNormalisieren');
});

test('[Gegenstand·Suche] „Miet“ findet genau ein Dokument: die abgelegte Datei „Mietvertrag“', async () => {
  const V = await depot();
  V.dokumenteVerwaisteAufnehmen(V.getData());
  const l = V.dokumenteListe({ suche: 'Miet' });
  assert.equal(l.anzahl, 1);
  const z = l.zuletzt.concat(l.baldFaellig)[0];
  assert.equal(z.name, 'Mietvertrag');
  assert.deepEqual(z.art, { datei: true, foto: false, ort: false });
  const pass = V.dokumenteListe({ suche: 'Reisepass' }).zuletzt[0];
  assert.deepEqual(pass.art, { datei: false, foto: true, ort: false }, 'ein Bild ist ein Foto');
  assert.equal(V.dokumenteListe({ bereich: 'housing' }).anzahl, 1, 'Filter nach Bereich');
});

test('[Gegenstand·Ort] der Ablageort ist suchbar, steht in den Chips und lässt sich entfernen', async () => {
  const V = await depot();
  const d = V.getData();
  V.dokumenteVerwaisteAufnehmen(d);
  const miet = d.dokumente.find((x) => x.name === 'Mietvertrag');
  const pass = d.dokumente.find((x) => x.name === 'Reisepass-Scan');
  assert.equal(V.dokumentOrtSetzen(miet.id, 'Keller, Ordner Wohnen'), true);
  assert.equal(V.dokumentOrtSetzen(pass.id, 'Keller, Ordner Wohnen'), true);
  assert.equal(V.dokumentOrtSetzen('gibt-es-nicht', 'Schublade'), false, 'kein Ort für ein unbekanntes Dokument');
  assert.equal(V.dokumenteListe({ suche: 'keller' }).anzahl, 2);
  assert.deepEqual(V.dokumenteListe({ suche: 'Miet' }).zuletzt[0].art, { datei: true, foto: false, ort: true });
  assert.deepEqual(V.ablageorteBenutzt(), ['Keller, Ordner Wohnen']);
  V.dokumentOrtSetzen(pass.id, '');
  assert.equal(V.dokumentOrt(pass.id), '');
  assert.ok(!Object.prototype.hasOwnProperty.call(d.dokumentOrte, pass.id), 'leer entfernt den Eintrag');
  assert.ok(!('ort' in miet), 'der Datensatz selbst trägt keinen Ort');
});

test('[Gegenstand·Ort·Löschen] ein gelöschtes Dokument nimmt seinen Ablageort mit, die anderen bleiben', async () => {
  const V = await depot();
  const d = V.getData();
  V.dokumenteVerwaisteAufnehmen(d);
  const miet = d.dokumente.find((x) => x.name === 'Mietvertrag');
  const pass = d.dokumente.find((x) => x.name === 'Reisepass-Scan');
  V.dokumentOrtSetzen(miet.id, 'Keller');
  V.dokumentOrtSetzen(pass.id, 'Schublade');
  assert.equal(V.dokumentLoeschen(miet.id), true);
  assert.ok(!Object.prototype.hasOwnProperty.call(d.dokumentOrte, miet.id), 'kein verwaister Ort');
  assert.equal(V.dokumentOrt(pass.id), 'Schublade');
  assert.deepEqual(V.ablageorteBenutzt(), ['Schublade']);
});

test('[Gegenstand·Zuschnitt] der Ort geht nur mit dem weiten Baustein hinaus', async () => {
  const V = await depot();
  const d = V.getData();
  V.dokumenteVerwaisteAufnehmen(d);
  const miet = d.dokumente.find((x) => x.name === 'Mietvertrag');
  V.dokumentOrtSetzen(miet.id, 'MARKER-ORT-KELLER');
  const eng = V.empfaengerZuschnittModell({ id: 'k-wohn', name: 'Vermieterin', bausteine: ['bereich:housing'] });
  assert.ok((eng.dokumente || []).some((x) => x.id === miet.id), 'Vorbedingung: das Dokument geht im engen Zuschnitt mit');
  assert.ok(!JSON.stringify(eng).includes('MARKER-ORT-KELLER'), 'der Ort bleibt im engen Zuschnitt zurück');
  const weit = V.empfaengerBausteineAlle().find((b) => b.weit);
  assert.ok(weit, 'Kontrolle: es gibt einen weiten Baustein');
  const z = V.empfaengerZuschnittModell({ id: 'k-erbe', name: 'Erbe', bausteine: [weit.id] });
  assert.equal((z.dokumentOrte || {})[miet.id], 'MARKER-ORT-KELLER', 'weit heißt weit (U2-ADR-156 §3)');
});

const QR_ZEILE = 'function empfaengerOhneDateien(subset) { delete subset.mappe; delete subset.dokumente; delete subset.dokumentOrte; }';
async function qrWeit(opts) {
  const { V } = ladeKern(opts);
  await V.depotAnlegen(PW);
  const d = V.getData();
  fuellen(d);
  V.setData(d);
  V.dokumenteVerwaisteAufnehmen(d);
  V.dokumentOrtSetzen(d.dokumente.find((x) => x.name === 'Mietvertrag').id, 'MARKER-ORT-QR');
  const weit = V.empfaengerBausteineAlle().find((b) => b.weit);
  return V.empfaengerZuschnittModell({ id: 'k-erbe', name: 'Erbe', bausteine: [weit.id] }, undefined, { ohneMitschrift: true, ohneDateien: true });
}
test('[Gegenstand·QR] der QR-Weg trägt auch beim weiten Baustein keinen Ablageort', async () => {
  const z = await qrWeit();
  assert.ok(!('dokumente' in z), 'Vorbedingung: der Code trägt keine Dokumente');
  assert.ok(!('dokumentOrte' in z) && !JSON.stringify(z).includes('MARKER-ORT-QR'), 'kein Ort ohne sein Dokument im Code');
});
test('[Gegenstand·QR·Rot-Beweis] ohne das Löschen im QR-Weg stünde der Ort im Code', async () => {
  const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  assert.equal(html.split(QR_ZEILE).length, 2, 'die Zeile steht nicht mehr an ihrem Ort, die Probe muss nachgezogen werden');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qr-dokumentorte-'));
  try {
    const ohne = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(ohne, html.replace(QR_ZEILE, QR_ZEILE.replace(' delete subset.dokumentOrte;', '')));
    const z = await qrWeit({ htmlPfad: ohne, backen: true });
    assert.ok(JSON.stringify(z).includes('MARKER-ORT-QR'), 'ohne den Fix trägt der Code den Ort');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('[Gegenstand·Zuschnitt·Rot-Beweis] ein Ort als Feld am Datensatz ginge im engen Zuschnitt mit', async () => {
  const V = await depot();
  const d = V.getData();
  V.dokumenteVerwaisteAufnehmen(d);
  d.dokumente.find((x) => x.name === 'Mietvertrag').ort = 'MARKER-ORT-AM-DATENSATZ';
  const eng = V.empfaengerZuschnittModell({ id: 'k-wohn', name: 'Vermieterin', bausteine: ['bereich:housing'] });
  assert.ok(JSON.stringify(eng).includes('MARKER-ORT-AM-DATENSATZ'),
    'der enge Zuschnitt kopiert den Datensatz ganz — darum steht der Ort in einem eigenen Register');
});

/* Die Markierung einer Datei wandert an ihren neuen Datensatz. Ein autoritativ eingelesener Befund aus der Zeit vor v832 trägt
   sensibel:false, ohne dass die Person das gewählt hat; _mappeGesundheitSensibelMigrieren hebt ihn beim Öffnen. Diese Migration
   muss VOR der Aufnahme laufen, sonst bekäme der Datensatz das alte false und ginge im engen Zuschnitt mit (Entscheidung 07.11.2026). */
const AUFNAHME_ZEILE = '  dokumenteVerwaisteAufnehmen(ziel);                // Bauplan Dokumente L1: jede Datei ohne Datensatz wird ein Dokument\n';
const SENSIBEL_ZEILE = '  _mappeGesundheitSensibelMigrieren(ziel);\n';
async function altbefundNachOeffnen(opts) {
  const { V } = ladeKern(opts);
  await V.depotAnlegen(PW);
  const d = V.getData();
  d.mappe = [{ id: 'm-lab', beschriftung: 'Laborbefund alt', bereich: 'health', mime: 'application/fhir+json', inhalt: pdf('LAB'),
    sensibel: false, autoritativ: true, gepruefteIG: V.FHIR_LAB_DOC_IG }];
  const n = V.depotNormalisieren(d);
  return n.dokumente.find((x) => x.mappeRef && x.mappeRef.ref === 'm-lab');
}
test('[Gegenstand·Sensibel·Reihenfolge] ein alter autoritativer Befund wird als sensibles Dokument aufgenommen', async () => {
  const doc = await altbefundNachOeffnen();
  assert.ok(doc, 'Vorbedingung: der Befund bekommt einen Datensatz');
  assert.equal(doc.sensibel, true);
});
test('[Gegenstand·Sensibel·Reihenfolge·Rot-Beweis] liefe die Aufnahme vor der Sensibel-Migration, wäre das Dokument nicht sensibel', async () => {
  const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  assert.equal(html.split(AUFNAHME_ZEILE).length, 2, 'die Aufnahme steht nicht mehr an ihrem Ort, die Probe muss nachgezogen werden');
  assert.equal(html.split(SENSIBEL_ZEILE).length, 2, 'die Sensibel-Migration steht nicht mehr an ihrem Ort');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sensibel-reihenfolge-'));
  try {
    const vertauscht = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(vertauscht, html.replace(AUFNAHME_ZEILE, '').replace(SENSIBEL_ZEILE, AUFNAHME_ZEILE + SENSIBEL_ZEILE));
    const doc = await altbefundNachOeffnen({ htmlPfad: vertauscht, backen: true });
    assert.ok(doc, 'Vorbedingung: der Befund bekommt einen Datensatz');
    assert.equal(doc.sensibel, false, 'mit vertauschter Reihenfolge trägt der Datensatz das alte false');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('[Gegenstand·Schema] Stufe 105 legt das leere Register an und ändert keinen Wert', async () => {
  const V = await depot();
  assert.ok(V.SCHEMA_VERSION_AKTUELL >= 105);
  const { STUFEN } = require('./fixtures/migrations-stufen.js');
  assert.ok(STUFEN.some((st) => st.nach === 105), 'die Stufe 105 steht in den Stufen-Fixtures');
});
