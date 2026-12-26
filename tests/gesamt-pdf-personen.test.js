'use strict';
/* Befund GESAMT-PDF-OHNE-PERSONEN (22.12.2026, HOCH): das PDF des ganzen Depots ließ die Personen aus „Meine Menschen“ (U2-ADR-022) weg,
   führte den Bereich unter „Ohne Angaben“ und nannte sich trotzdem vollständig; ein Notfallkontakt stand ohne Nummer da.
   Geprüft wird am TEXT des erzeugten PDFs (eingebettetes jsPDF, poppler), auf dem Weg der Person: Übersicht, Häkchen, Ausgabe.
   ROT-BEWEIS: am Kern davor fehlen die Personen im Text und in der Übersicht, und der Vermerk heißt „Vollständiger Auszug“.
   Alle Angaben sind erfunden. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');
const { ohneZufallsKennungen } = require('./ohne-zufallskennungen.js');

const PW = 'gesamt-pdf-personen-pw-2026';
const LENA = { name: 'Lena Lindgrün', beziehung: 'Schwester', tel: '0221 555001', email: 'lena@beispiel.example', birthDate: '1971-04-09',
  street: 'Ahornweg', houseNumber: '4', postalCode: '50667', city: 'Köln', aufgabe: 'Schlüssel', anmerkung: 'Hat den Zweitschlüssel' };
const PAUL = { name: 'Paul Privatius', beziehung: 'Vertrauter', tel: '0221 555002', nichtMitgeben: true };

function pdfText(bytes) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gesamt-pdf-'));
  const p = path.join(dir, 'a.pdf');
  fs.writeFileSync(p, bytes);
  try {
    return execFileSync('pdftotext', ['-layout', p, '-'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).replace(/\s+/g, ' ');
  } catch (e) {
    if (e.code === 'ENOENT') assert.fail('poppler fehlt (`pdftotext`) — `brew install poppler`. Ein PDF-Test ohne Fremdwerkzeug ist rot, keine Auslassung.');
    throw e;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
async function depot() {
  const k = ladeMitAusgabe({ zusatzBindungen: ['empfaengerBausteineAlle', 'empfaengerPdfHerausgeben', '_pdfNichtGetragen', 'VOLLEXPORT_ZURUECKHALTEN_SCHLUESSEL', 'PDF_NICHT_GEZAEHLT'] });
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('Ida Inhaberin');
  return k;
}
const letztesPdf = async (k, n) => { assert.equal(await warteAufDateien(k, n, 15000), n, 'das PDF entsteht'); return pdfText(await k.bytes(n - 1)); };

/* Der Weg „Alle Daten als PDF“: im Sub-Depot kommt zuerst die Frage nach dem Namen der vertretenden Person, hier mit „ohne Namen“
   beantwortet. Dann öffnet sich die Übersicht, `waehle(zeile)` sagt je Zeile, ob ihr Häkchen sitzt. → { zeilen, text } */
async function gesamtPdf(k, waehle) {
  let dialog = null;
  k.V.ui.modal = (o) => { dialog = o; return () => {}; };
  const wahl = k.document.getElementById('modal-inhalt'), ohneNamen = {}, finden = wahl.querySelector;
  wahl.querySelector = (s) => (s === '#del-ohne' ? ohneNamen : null);
  k.V.flowVollDepotPdf();
  if (ohneNamen.onclick) ohneNamen.onclick();
  wahl.querySelector = finden;
  const zeilen = [...dialog.koerperHTML.matchAll(/<input type="checkbox" class="export-auswahl"[^>]*>/g)].map(([h]) => {
    const attr = (n) => (new RegExp(' ' + n + '="([^"]*)"').exec(h) || [])[1];
    return { sektor: attr('data-sektor'), feld: attr('data-feld'), aria: attr('aria-label') };
  });
  const boxen = zeilen.map((z) => ({ checked: !!waehle(z), getAttribute: (n) => (n === 'data-sektor' ? z.sektor : z.feld) }));
  const vorher = k.document.querySelectorAll;
  k.document.querySelectorAll = (s) => (s === '.export-auswahl' ? boxen : vorher.call(k.document, s));
  const n = k.gefangen.length + 1;
  await dialog.onPrimaer(() => {});
  k.document.querySelectorAll = vorher;
  return { zeilen, text: await letztesPdf(k, n) };
}
const alle = () => true;
/* Das PDF eines engen Empfängerkreises mit den Bausteinen dieser Bereiche. */
async function kreisBlatt(k, bereiche) {
  const ids = bereiche.map((b) => k.V.__zusatz.empfaengerBausteineAlle().find((x) => x.bereich === b).id), n = k.gefangen.length + 1;
  await k.V.__zusatz.empfaengerPdfHerausgeben({ id: 'k', name: 'Test', bausteine: ids, ausnahmen: [], stand: '2026-12-22' });
  return letztesPdf(k, n);
}

test('[Personen·Depot] eigenes Depot: Person mit ihren Angaben im PDF und in der Übersicht, der Auszug ist vollständig', async () => {
  const k = await depot();
  k.V.personHinzufuegen(LENA);
  const { zeilen, text } = await gesamtPdf(k, alle);
  assert.ok(zeilen.some((z) => z.aria.includes('Lena Lindgrün')), 'die Übersicht bietet die Person an');
  for (const w of ['Lena Lindgrün', 'Schwester', 'Adresse:', '0221 555001', 'lena@beispiel.example', '09.04.1971', 'Ahornweg 4', '50667 Köln', 'Schlüssel', 'Hat den Zweitschlüssel']) {
    assert.ok(text.includes(w), 'im PDF fehlt: ' + w + '\n' + text);
  }
  assert.ok(!new RegExp('Ohne Angaben:[^.]*Meine Menschen').test(text), 'der Bereich steht nicht unter „Ohne Angaben“');
  assert.ok(text.includes(k.V.STRINGS.pdfHerkunftVollstaendig), text);
});

test('[Personen·Sub-Depot] die Personen der vertretenen Person, nicht die der Vertretung', async () => {
  const k = await depot();
  k.V.personHinzufuegen({ name: 'Anton Ankerkontakt', tel: '0221 555009' });
  const e = await k.V.subDepotAnlegen({ bezeichnung: 'Depot von Anna', inhaberin: 'Anna Beispiel', verwaltungsTyp: 'verwaltet' }, 'sub-pw-2026');
  await k.V.subDepotVertrauenOeffnen(e.depotUUID, 'sub-pw-2026');
  k.V.subKontextBetreten(e.depotUUID);
  k.V.personHinzufuegen(LENA);
  const { zeilen, text } = await gesamtPdf(k, alle);
  assert.ok(text.includes('Lena Lindgrün') && text.includes('0221 555001'), text);
  assert.ok(!text.includes('Anton Ankerkontakt'), 'keine Person aus dem Depot der Vertretung');
  assert.ok(!zeilen.some((z) => z.aria.includes('Ida Inhaberin')), 'die Vertretung ist keine Angabe der vertretenen Person');
  assert.ok(!text.includes('Ida Inhaberin'), 'ohne Namen gewählt: die Vertretung steht nirgends im PDF');
});

test('[Personen·Notfallkontakt] der Notfallkontakt trägt seine Nummer beim Feld', async () => {
  const k = await depot();
  const id = k.V.personHinzufuegen(LENA);
  k.V.sektorFeldSetzen('health', 'emergencyContacts', [{ ref: id }]);
  // Nur das Feld gewählt, die Person nicht: die Nummer steht trotzdem beim Kontakt, der Rest des Eintrags nicht.
  const { text } = await gesamtPdf(k, (z) => z.feld === 'emergencyContacts');
  assert.match(text, /Lena Lindgrün · 0221 555001/);
  assert.ok(!text.includes('Hat den Zweitschlüssel'), text);
});

test('[Personen·Auswahl] eine abgewählte Person fehlt, und der Fuß nennt den Teilauszug', async () => {
  const k = await depot();
  k.V.personHinzufuegen(LENA);
  k.V.personHinzufuegen({ name: 'Otto Offenbach', tel: '0221 555003' });
  const { text } = await gesamtPdf(k, (z) => !z.aria.includes('Otto'));
  assert.ok(text.includes('Lena Lindgrün') && !text.includes('Otto') && !ohneZufallsKennungen(text).includes('555003'), text);
  assert.ok(text.includes(k.V.STRINGS.pdfHerkunftTeilauszugEins), text);
  assert.ok(!text.includes(k.V.STRINGS.pdfHerkunftVollstaendig));
  assert.deepEqual(Object.keys((k.V.getData().sensibelFelder || {}).people || {}), [], 'die Wahl bleibt nicht gespeichert');
});

test('[Personen·Privat] „Privat“ ist in der Übersicht gekennzeichnet; ohne Häkchen bleibt die Person weg, mit Häkchen geht sie mit', async () => {
  const k = await depot();
  k.V.personHinzufuegen(LENA); k.V.personHinzufuegen(PAUL);
  const ohne = await gesamtPdf(k, (z) => !z.aria.includes('Paul'));
  const zeile = ohne.zeilen.find((z) => z.aria.includes('Paul'));
  assert.ok(zeile.aria.includes(k.V.STRINGS.kontaktNichtMitgebenLabel), JSON.stringify(zeile));
  assert.ok(ohne.text.includes('Lena') && !ohne.text.includes('Paul') && !ohneZufallsKennungen(ohne.text).includes('555002'), ohne.text);
  assert.ok(ohne.text.includes(k.V.STRINGS.pdfHerkunftTeilauszugEins), ohne.text);
  const mit = await gesamtPdf(k, alle);
  assert.ok(mit.text.includes('Paul Privatius') && mit.text.includes('0221 555002'), mit.text);
});

test('[Personen·Geschützt] das Geschlecht ist eine eigene Zeile und bleibt ohne Häkchen weg', async () => {
  const k = await depot();
  k.V.personHinzufuegen(LENA);
  k.V.getData().menschen.find((p) => p.name === LENA.name).gender = 'w';
  const weg = await gesamtPdf(k, (z) => !z.feld.endsWith(':gender'));
  assert.ok(weg.zeilen.some((z) => z.feld.endsWith(':gender')) && weg.text.includes('Lena') && !/weiblich/i.test(weg.text), weg.text);
  assert.ok(weg.text.includes(k.V.STRINGS.pdfHerkunftTeilauszugEins));
  assert.match((await gesamtPdf(k, alle)).text, /weiblich/i);
});

test('[Personen·Kreis] der enge Kreis ohne privat markierte Person, der weite mit ihr; ohne den Bereich keine Personenliste', async () => {
  const k = await depot();
  const id = k.V.personHinzufuegen(LENA);
  k.V.getData().menschen.find((p) => p.id === id).gender = 'w';
  k.V.personHinzufuegen(PAUL);
  k.V.sektorFeldSetzen('housing', 'ownedOrRented', 'miete');
  k.V.sektorFeldSetzen('housing', 'landlordPropertyManagement', { ref: id });
  const bausteine = k.V.__zusatz.empfaengerBausteineAlle();
  const fuer = (b) => bausteine.find((x) => x.bereich === b).id, weit = bausteine.find((x) => x.weit).id;
  const blatt = async (ids) => {
    const n = k.gefangen.length + 1;
    await k.V.__zusatz.empfaengerPdfHerausgeben({ id: 'k', name: 'Test', bausteine: ids, ausnahmen: [], stand: '2026-12-22' });
    return letztesPdf(k, n);
  };
  const eng = await blatt([fuer('people')]);
  assert.ok(eng.includes('Lena Lindgrün') && eng.includes('0221 555001'), eng);
  assert.ok(!eng.includes('Paul') && !ohneZufallsKennungen(eng).includes('555002') && !/weiblich/i.test(eng), 'eng: nichts Privates, nichts Geschütztes\n' + eng);
  assert.ok((await blatt([weit])).includes('Paul Privatius'), 'weit heißt weit (U2-ADR-156 §3)');
  const wohnen = await blatt([fuer('housing')]);
  assert.ok(wohnen.includes('Lena Lindgrün') && !wohnen.includes('Hat den Zweitschlüssel') && !wohnen.includes('09.04.1971'), wohnen);
});

test('[Personen·Kreis·Notfallkontakt] enger Kreis mit Personenliste: ein privater Notfallkontakt steht mit Nummer beim Feld und fehlt in der Liste', async () => {
  const k = await depot();
  k.V.personHinzufuegen(LENA);
  const paul = k.V.personHinzufuegen(PAUL);
  k.V.sektorFeldSetzen('health', 'emergencyContacts', [{ ref: paul }]);
  const text = await kreisBlatt(k, ['people', 'health']);
  assert.ok(text.includes('Lena Lindgrün') && text.includes('Hat den Zweitschlüssel'), 'Kontrolle: die Personenliste steht da\n' + text);
  assert.match(text, /Paul Privatius · 0221 555002/);
  assert.equal(text.split('Paul Privatius').length - 1, 1, 'nur beim Feld, nicht in der Liste\n' + text);
  assert.ok(!text.includes('Vertrauter'), text);
});

test('[Personen·Kreis·Vollmacht] enger Kreis mit Personenliste: eine privat markierte bevollmächtigte Person steht als „Privat“ da, ohne Name und Nummer', async () => {
  const k = await depot();
  const lena = k.V.personHinzufuegen(LENA), paul = k.V.personHinzufuegen(PAUL), d = k.V.getData();
  d.sektoren.advanceCare = Object.assign({}, d.sektoren.advanceCare, { provisionInstruments: [{ id: 'v-1', instrument: 'enduring-power-of-attorney',
    typeOfPowerOfAttorney: 'vorsorge', authorizedPersons: [{ ref: paul }, { ref: lena }] }] });
  const text = await kreisBlatt(k, ['people', 'advanceCare']);
  assert.ok(text.includes(k.V.STRINGS.kontaktNichtMitgebenLabel + ', Lena Lindgrün'), text);
  assert.ok(!text.includes('Paul') && !ohneZufallsKennungen(text).includes('555002') && !text.includes('Vertrauter'), text);
});

test('[Personen·Alles auswählen] der Knopf selbst nimmt auch die privat markierte Person mit; vorher ist nichts gewählt', async () => {
  const k = await depot();
  k.V.personHinzufuegen(LENA); k.V.personHinzufuegen(PAUL);
  const knopf = {}, d = k.document, einzeln = d.getElementById, mehrere = d.querySelectorAll;
  let dialog = null, boxen = [];
  k.V.ui.modal = (o) => {
    dialog = o;
    boxen = [...o.koerperHTML.matchAll(/<input type="checkbox" class="export-auswahl"[^>]*>/g)].map(([h]) => ({
      checked: / checked[ >]/.test(h), disabled: / disabled[ >]/.test(h), getAttribute: (n) => (new RegExp(' ' + n + '="([^"]*)"').exec(h) || [])[1] }));
    return () => {};
  };
  d.getElementById = (id) => (id === 'modal-inhalt'
    ? { querySelector: (s) => (s === '#export-alles' ? knopf : null), querySelectorAll: (s) => (s === '.export-auswahl' ? boxen : []) } : einzeln.call(d, id));
  d.querySelectorAll = (s) => (s === '.export-auswahl' ? boxen : mehrere.call(d, s));
  k.V.flowVollDepotPdf();
  const paul = () => boxen.find((b) => b.getAttribute('aria-label').includes('Paul'));
  assert.ok(paul() && boxen.every((b) => !b.checked), 'nichts ist vorausgewählt');
  assert.equal(typeof knopf.onclick, 'function', 'der Knopf ist verdrahtet');
  knopf.onclick();
  assert.ok(boxen.every((b) => b.checked), 'jedes Kästchen sitzt');
  const n = k.gefangen.length + 1;
  await dialog.onPrimaer(() => {});
  d.getElementById = einzeln; d.querySelectorAll = mehrere;
  const text = await letztesPdf(k, n);
  assert.ok(text.includes('Paul Privatius') && text.includes('0221 555002') && text.includes('Lena Lindgrün'), text);
  assert.ok(text.includes(k.V.STRINGS.pdfHerkunftVollstaendig), text);
});

test('[Personen·Bereich] das PDF von „Meine Menschen“ und die Kontakte-Datei folgen derselben Wahl', async () => {
  const k = await depot();
  const lena = k.V.personHinzufuegen(LENA);
  k.V.personHinzufuegen({ name: 'Otto Offenbach', tel: '0221 555003' });
  const gewaehlt = new Set(['people/person:' + lena]);
  k.V.flowBereichPdf('people', undefined, { gewaehlt });
  const text = await letztesPdf(k, 1);
  assert.ok(text.includes('Lena Lindgrün') && !text.includes('Otto') && text.includes(k.V.STRINGS.pdfHerkunftTeilauszugEins), text);
  const m = k.V.exportUebersichtModell('people', 'vcard-menschen');
  assert.equal(m.enthalten.filter((e) => !e.formatOhneZiel).length, 2, 'die Kontakte-Datei nennt beide Personen');
  const aus = new Set(k.V.getData().menschen.filter((p) => p.name.startsWith('Otto')).map((p) => p.id));
  const vcf = String(k.V.vcardMenschen({ personenAus: aus }));
  assert.ok(vcf.includes('Lena') && !vcf.includes('Otto'));
});

test('[Vollständig·Klasse] jeder Schlüssel mit Angaben, den das PDF nicht trägt, nimmt dem Auszug das „vollständig“', async () => {
  const k = await depot();
  const { _pdfNichtGetragen: fehlt, VOLLEXPORT_ZURUECKHALTEN_SCHLUESSEL: schluessel, PDF_NICHT_GEZAEHLT: ausgenommen } = k.V.__zusatz;
  assert.equal(fehlt(), 0, 'ein frisches Depot trägt nichts, was fehlt');
  const d = k.V.getData();
  for (const s of schluessel.filter((x) => !ausgenommen.includes(x))) {
    const alt = d[s];
    d[s] = Array.isArray(alt) ? [{ id: 'x', wert: 'x' }] : (alt && typeof alt === 'object') || alt === null ? { x: { y: 'x' } } : 'x';
    assert.ok(fehlt() > 0, 'nicht gezählt: ' + s);
    d[s] = alt;
  }
  k.V.personHinzufuegen(LENA);
  d.institutionen.push({ id: 'i1', name: 'Praxis Beispiel', tel: '0221 555010' });
  const { text } = await gesamtPdf(k, alle);
  assert.ok(text.includes(k.V.STRINGS.pdfHerkunftTeilauszugEins), text);
});
