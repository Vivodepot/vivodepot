'use strict';
/* BEFUNDE FORMAT-PDF-TRAEGT-NICHT-GEWAEHLTES und NAME-IM-FUSS-BEIM-SPEICHERN (22.12.2026, HOCH). Die Auswahl der Übersicht galt am Depot nur,
   bis das Fenster mit den Wegen offen stand. Das PDF entsteht erst beim Klick auf „Als PDF“ oder „Speichern“ und las dann wieder die
   gespeicherten Markierungen: eine nicht gewählte Angabe stand im PDF und in seinem Anhang, ein nicht gewählter Nachname im Fuß.
   Rot-Beweis: am Stand vor dem Fix (02dece0580) sind die Weg-Proben dieser Datei rot. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');
const { createIdbMock } = require('./idb-mock.js');

const KERN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

function pdfText(bytes) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'auswahl-pdf-'));
  const p = path.join(dir, 'a.pdf');
  fs.writeFileSync(p, bytes);
  try { return execFileSync('pdftotext', ['-layout', p, '-'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); }
  catch (e) {
    if (e.code === 'ENOENT') assert.fail('poppler fehlt (`pdftotext`) — `brew install poppler`. Ein PDF-Test ohne Fremdwerkzeug ist ein roter Befund.');
    throw e;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

async function depot() {
  const k = ladeMitAusgabe({ produkt: 'privat-de', indexedDB: createIdbMock(), location: { protocol: 'https:', href: 'https://vivodepot.example/app' },
    zusatzBindungen: ['_anfrageHerausgeben', 'AUSWAHL_DER_ANTWORT', '_antwortPdfMeta'] });
  const V = k.V;
  await V.depotAnlegen('auswahl-pdf-probe');
  V.akteurSelbstErklaeren('Erika');
  for (const [f, w] of Object.entries({ givenName: 'Erika', familyName: 'Probeheim', birthDate: '1960-05-05', telephone: '0309998877', city: 'Musterstadt' })) {
    V.sektorFeldSetzen('identity', f, w);
  }
  V.ankerNameAusIdentitaetSpeisen();
  k.dialoge = [];
  V.ui.modal = (o) => { k.dialoge.push(o); return () => {}; };
  return k;
}
/* Öffnet die Übersicht so, dass `feld` darin nicht angekreuzt ist, ohne eine gespeicherte Markierung zu hinterlassen, und geht dann
   durch die Dialoge: „Als PDF“, wo es angeboten wird, sonst der erste Knopf. */
async function ohneFeld(k, feld, starten) {
  const { V, dialoge } = k;
  if (feld) V.sensibelFeldSetzen('identity', feld, true);
  await starten();
  await pause(100);
  if (feld) V.sensibelFeldSetzen('identity', feld, false);
  const vorher = JSON.stringify(V.getData().sensibelFelder);
  for (let i = 0; i < dialoge.length && i < 6; i++) {
    const o = dialoge[i];
    if (o.zweitAktion && o.zweitAktion.label === V.STRINGS.antwortPdfKnopf) { o.zweitAktion.handler(() => {}); await pause(1200); break; }
    if (o.onPrimaer) { await Promise.race([Promise.resolve(o.onPrimaer(() => {})), pause(3000)]); await pause(300); }
  }
  assert.equal(JSON.stringify(V.getData().sensibelFelder), vorher, 'die Auswahl hinterlässt keine Markierung am Depot');
}
// Die Auswahl, wie die Übersicht sie weiterreicht: `feld` ist nicht angekreuzt.
async function auswahlOhne(V, feld) {
  let auswahl = null;
  await V.exportAuswahlEphemerAnwenden([{ sektor: 'identity', feld }], new Set(), (o) => { auswahl = o._auswahl; });
  return auswahl;
}
async function dasPdf(k) {
  const i = k.gefangen.findIndex((g) => g.name.endsWith('.pdf'));
  assert.ok(i >= 0, 'Vorbedingung: ein PDF kam heraus; Dialoge: ' + k.dialoge.map((d) => d.titel).join(' | '));
  const bytes = await k.bytes(i);
  const anhaenge = (await k.V.pdfAnhaengeLesen(bytes)).map((a) => Buffer.from(a.bytes).toString('utf8'));
  return { text: pdfText(bytes), anhaenge };
}

test('[Auswahl·PDF] Format-Weg „Als PDF“: eine nicht gewählte Angabe steht weder im PDF noch in einem Anhang', async () => {
  for (const [feld, wert] of [['telephone', '0309998877'], ['birthDate', '1960-05-05'], ['familyName', 'Probeheim']]) {
    const k = await depot();
    await ohneFeld(k, feld, () => k.V.flowFormatExport('sd-jwt-vc-identitaet'));
    const { text, anhaenge } = await dasPdf(k);
    assert.ok(anhaenge.length > 1, 'Vorbedingung: Datei und Datensatz hängen am PDF');
    assert.ok(anhaenge.some((a) => a.includes('Musterstadt')), 'das Gewählte geht mit');
    assert.ok(!text.includes(wert) && !anhaenge.some((a) => a.includes(wert)), feld);
  }
});

test('[Auswahl·PDF·Gegenprobe] alles gewählt: dieselbe Angabe steht im PDF und im Anhang', async () => {
  const k = await depot();
  await ohneFeld(k, null, () => k.V.flowFormatExport('sd-jwt-vc-identitaet'));
  const { text, anhaenge } = await dasPdf(k);
  assert.ok(text.includes('0309998877') && text.includes('Probeheim') && anhaenge.some((a) => a.includes('0309998877')));
});

test('[Auswahl·PDF] Anlass „Speichern“: der nicht gewählte Nachname steht nicht im Fuß', async () => {
  const k = await depot();
  const knoepfe = {};
  const knopf = () => ({ addEventListener() {}, setAttribute() {}, getAttribute() { return null; },
    classList: { add() {}, remove() {}, contains() { return false; } }, querySelectorAll() { return []; }, querySelector() { return null; } });
  k.document.getElementById('content').querySelector = (s) => (knoepfe[s] = knoepfe[s] || knopf());
  await ohneFeld(k, 'familyName', () => k.V.flowAnlassExport('hauskauf'));
  await pause(1500);
  const speichern = knoepfe['[data-ergebnis-weg="pdf"]'];
  assert.ok(speichern && speichern.onclick, 'Vorbedingung: „Speichern“ am PDF steht da');
  speichern.onclick();
  await pause(1500);
  const { text } = await dasPdf(k);
  assert.ok(text.includes('Erika') && !text.includes('Probeheim'), text);
});

test('[Auswahl·PDF] Patientenkurzakte „Als PDF“: der nicht gewählte Nachname steht nicht im Fuß', async () => {
  const k = await depot();
  const { V } = k;
  V.sektorFeldSetzen('health', 'bloodType', 'A+');
  const auswahl = await auswahlOhne(V, 'familyName');
  const bundle = auswahl(() => V.fhirIpsBundle(new Date(2026, 11, 22), {}));
  await V.documentPdfOutput(bundle, 'Probe', { _auswahl: auswahl, zweck: 'aufbewahren' });
  const { text } = await dasPdf(k);
  assert.ok(text.includes('Erika') && !text.includes('Probeheim'), text);
});

test('[Auswahl·PDF] Antwort auf eine Anfrage: PDF an die Stelle und eigene Kopie nennen den nicht gewählten Nachnamen nicht', async () => {
  const k = await depot();
  const { V } = k;
  const anfrage = { modulTyp: 'anfrage', anfrageVersion: 1, von: 'Beispielstelle', zweck: 'Probe', grundlage: 'Probe', vorgang: 'AUSWAHL-1',
    gestelltAm: '2026-12-22', gueltigBis: '2099-12-31', antwort: { art: 'einmalpasswort', an: 'probe@beispiel.invalid' },
    felder: [{ kennung: 'identity.givenName', zweck: 'Probe', pflicht: true }, { kennung: 'identity.familyName', zweck: 'Probe', pflicht: false }] };
  const auswahl = await auswahlOhne(V, 'familyName');
  await V.__zusatz._anfrageHerausgeben({ id: 'anfrage-probe', von: anfrage.von, anfrage });
  await k.dialoge[0].onPrimaer(() => {});
  await pause(300);
  assert.ok(k.dialoge.length > 1, 'Vorbedingung: nach der Übersicht kommt der nächste Schritt');
  const ds = {};
  assert.equal(V.__zusatz._antwortPdfMeta({ titel: 'Probe' }, ds).generierer, 'Erika Probeheim', 'Vorbedingung: ohne die Auswahl stünde er da');
  V.__zusatz.AUSWAHL_DER_ANTWORT.set(ds, auswahl);
  assert.equal(V.__zusatz._antwortPdfMeta({ titel: 'Probe' }, ds).generierer, 'Erika');
  // Der Schritt nach der Übersicht reicht denselben Datensatz an beide PDF; seine Fuß-Angaben gelten unter der Auswahl.
  assert.match(KERN, /AUSWAHL_DER_ANTWORT\.set\(ds, o\._auswahl\);[\s\S]{0,900}_anfrageAntwortAusgeben\(eintrag, ds\)/);
  for (const f of ['antwortPdfAusgeben', 'antwortKopiePdfAusgeben']) {
    const rumpf = KERN.slice(KERN.indexOf('function ' + f + '('), KERN.indexOf('function ' + f + '(') + 700);
    assert.ok(rumpf.includes('_antwortPdfMeta(m, ds)') && !rumpf.includes('situationPdfMeta('), f);
  }
});

test('[Auswahl·PDF] die festgehaltene Auswahl gilt nur für ihren Schritt und nur für ihr Depot', async () => {
  const k = await depot();
  const { V } = k;
  const auswahl = await auswahlOhne(V, 'familyName');
  assert.equal(auswahl(() => V.vollDepotPdfMeta().generierer), 'Erika');
  assert.equal(V.vollDepotPdfMeta().generierer, 'Erika Probeheim');
  assert.throws(() => auswahl(() => { throw new Error('Bau'); }), /Bau/);
  assert.equal(V.vollDepotPdfMeta().generierer, 'Erika Probeheim', 'auch nach einem Fehler stehen die Markierungen des Depots');
  V.setData(JSON.parse(JSON.stringify(V.getData())));
  assert.equal(auswahl(() => assert.fail('kein Bau aus einem anderen Depot')), 'abgebrochen');
});

/* Die Klasse: jeder Aufruf eines PDF-Erzeugers, der erst nach der Übersicht laufen kann, bekommt die Auswahl mit. Wer hier ohne sie steht,
   baut noch im Fenster der Übersicht oder gibt nichts aus dem Depot aus. */
const OHNE_AUSWAHL = {
  planAusgabePdf: 'läuft selbst schon unter der Auswahl ihres Aufrufers',
  documentPdfOutput: 'reicht ihre Optionen ganz weiter',
  flowOriginalPdf: 'ein eingelesenes Dokument, keine Übersicht',
  originalPdfBlob: 'ein eingelesenes Dokument, keine Übersicht',
  flowZusammenstellungHerausgeben: 'baut im Fenster der Übersicht',
  flowSummaryExport: 'die Optionen der Übersicht gehen ganz mit (delegationsOpt)',
  _formatOhneStandardDatei: 'die Optionen der Übersicht gehen ganz mit (delegationsOpt), auch auf dem Weg zurück zur Frage',
  _formatExportDownload: 'die Optionen der Übersicht gehen ganz mit (delegationsOpt)',
  herausgabeFormStarten: 'öffnet die Übersicht erst',
};
test('[Auswahl·PDF·Klasse] jeder Aufrufer eines späten PDF reicht die Auswahl mit', () => {
  const offen = [];
  let gesehen = 0;
  const zeilen = KERN.split('\n');
  zeilen.forEach((z, i) => {
    if (!/(?<!function )\b(anlassPdfAusgeben|documentPdfOutput|documentPdfBlob|questionSheetPdf|planAusgabePdf|planAusgabeSeiten|flowBereichPdf|_formatInhaltPdfBytes)\(/.test(z) || /^\s*(\/\/|\*|\/\*)/.test(z)) return;
    if (/^(async )?function /.test(z) || /\) return mitAuswahl\(/.test(z)) return;
    gesehen++;
    if (/_auswahl:|unterAuswahl\(/.test(z)) return;
    let name = '';
    for (let j = i; j >= 0 && !name; j--) { const m = /^(?:async )?function ([A-Za-z_$][\w$]*)/.exec(zeilen[j]); if (m) name = m[1]; }
    if (!OHNE_AUSWAHL[name]) offen.push(name + ' (Zeile ' + (i + 1) + ')');
  });
  assert.ok(gesehen >= 7, 'die Suche findet die Aufrufer: ' + gesehen);
  assert.deepEqual(offen, []);
});

/* BEFUND AUSWAHL-WIRD-DAUERHAFT-GESPEICHERT (22.12.2026, HOCH): die Auswahl stand während des Exports im Depot; ein Speichern in dieser Zeit
   schrieb sie fest. */
test('[Auswahl·Depot] ein Speichern während des Exports schreibt die Auswahl nicht fest', async () => {
  const k = await depot();
  const { V } = k;
  V.sektorFeldSetzen('health', 'allergiesMedicationFoodOther', [{ text: 'Probe-Allergie' }]);
  const vorher = JSON.stringify(V.getData().sensibelFelder || {});
  const zeile = { sektor: 'health', feld: 'allergiesMedicationFoodOther' };
  let galt = null, umschlag = null;
  await V.exportAuswahlEphemerAnwenden([zeile, { sektor: 'identity', feld: 'familyName' }], new Set(['health/allergiesMedicationFoodOther']), async () => {
    galt = [V.feldSensibelUeberschreibung(zeile.sektor, zeile.feld), V.feldSensibelUeberschreibung('identity', 'familyName')];
    umschlag = await V.depotSerialisieren();
  });
  assert.deepEqual(galt, [false, true], 'Vorbedingung: während des Exports gilt die Auswahl');
  assert.equal(JSON.stringify(V.getData().sensibelFelder || {}), vorher);
  await V.depotLaden(JSON.parse(JSON.stringify(umschlag)), 'auswahl-pdf-probe');
  assert.equal(JSON.stringify(V.getData().sensibelFelder || {}), vorher, 'nach dem Laden dieselben Markierungen wie vor dem Export');
});

test('[Auswahl·Depot] zwei Übersichten zugleich, oder ein Fehler im Bau, hinterlassen nichts', async () => {
  const { V } = await depot();
  let endeA, endeB;
  const a = V.exportAuswahlEphemerAnwenden([{ sektor: 'identity', feld: 'familyName' }], new Set(), () => new Promise((r) => { endeA = r; }));
  const b = V.exportAuswahlEphemerAnwenden([{ sektor: 'identity', feld: 'city' }], new Set(), () => new Promise((r) => { endeB = r; }));
  // Solange beide laufen, gilt jede für die Felder, die ihre Übersicht zeigte.
  assert.equal(V.feldSensibelUeberschreibung('identity', 'familyName'), true, 'die ältere Auswahl gilt weiter');
  assert.equal(V.feldSensibelUeberschreibung('identity', 'city'), true);
  assert.equal(V.feldSensibelUeberschreibung('identity', 'familyName', JSON.parse(JSON.stringify(V.getData()))), undefined, 'für ein anderes Depot gilt keine');
  endeA(); await a; endeB(); await b;
  await assert.rejects(V.exportAuswahlEphemerAnwenden([{ sektor: 'identity', feld: 'city' }], new Set(), () => { throw new Error('Bau'); }), /Bau/);
  assert.equal(V.feldSensibelUeberschreibung('identity', 'familyName'), undefined);
  assert.equal(V.feldSensibelUeberschreibung('identity', 'city'), undefined);
  assert.equal(JSON.stringify(V.getData().sensibelFelder || {}), '{}');
});

test('[Auswahl·PDF] was die Person nach der Übersicht zurückhält, bleibt auch in dieser Ausgabe draußen', async () => {
  const { V } = await depot();
  let auswahl = null;
  await V.exportAuswahlEphemerAnwenden([{ sektor: 'identity', feld: 'familyName' }], new Set(['identity/familyName']), (o) => { auswahl = o._auswahl; });
  assert.equal(auswahl(() => V.vollDepotPdfMeta().generierer), 'Erika Probeheim');
  V.sensibelFeldSetzen('identity', 'familyName', true);
  assert.equal(auswahl(() => V.vollDepotPdfMeta().generierer), 'Erika');
});

test('[Auswahl·Kreis] ein Zuschnitt, der während eines Exports entsteht, folgt den Markierungen des Depots, nicht der Auswahl', async () => {
  const { V } = await depot();
  V.sektorFeldSetzen('health', 'allergiesMedicationFoodOther', [{ text: 'Probe-Allergie' }]);
  const kreis = { name: 'Probe', bausteine: ['bereich:health'], ausnahmen: [] };
  const traegt = () => JSON.stringify(V.empfaengerZuschnittModell(kreis)).includes('Probe-Allergie');
  assert.equal(traegt(), false, 'Vorbedingung: die sensible Angabe bleibt im Bereichsbaustein draußen');
  let waehrend = null;
  await V.exportAuswahlEphemerAnwenden([{ sektor: 'health', feld: 'allergiesMedicationFoodOther' }], new Set(['health/allergiesMedicationFoodOther']), () => { waehrend = traegt(); });
  assert.equal(waehrend, false);
});

test('[Auswahl·Kreis] Kreis-PDF und Angehörigen-Blätter folgen während eines Exports ebenso dem Depot', async () => {
  const { V } = await depot();
  V.sensibelFeldSetzen('identity', 'familyName', true);
  const pdf = () => JSON.stringify(V.empfaengerPdfModell({ name: 'Probe', bausteine: ['bereich:identity'], ausnahmen: [] }).modell);
  const blaetter = () => JSON.stringify(V.angehoerigenCacheModell());
  const vorher = [pdf(), blaetter()];
  assert.ok(vorher[1].includes('Erika'), 'Vorbedingung: der Vorname steht im Angehörigen-Blatt');
  let waehrend = null;
  await V.exportAuswahlEphemerAnwenden([{ sektor: 'identity', feld: 'familyName' }, { sektor: 'identity', feld: 'givenName' }], new Set(['identity/familyName']),
    () => { waehrend = [pdf(), blaetter()]; });
  assert.deepEqual(waehrend, vorher);
});

test('[Auswahl·PDF] Gesprächsblatt „Als PDF“: der nicht gewählte Nachname steht nicht im Fuß', async () => {
  const k = await depot();
  const { V } = k;
  const bank = V.institutionHinzufuegen({ name: 'Beispielbank Nord', art: 'bank' });
  V.listenEintragHinzufuegen('finance', 'accounts', { institution: { ref: bank, override: '' }, accountType: 'Girokonto' });
  V.frageAnlegen({ ziel: { bereich: 'finance', feld: 'accounts', eintragId: V.getData().sektoren.finance.accounts[0].id },
    frage: 'Fallen neue Gebühren an?', an: { ref: bank }, gestellt: '2026-12-08' });
  const auswahl = await auswahlOhne(V, 'familyName');
  V.questionSheetHandOut(V.questionSheetModel({ ref: bank }, null, {}), null, auswahl);
  k.dialoge[k.dialoge.length - 1].zweitAktion.handler(() => {});
  assert.equal(await warteAufDateien(k, 1, 8000), 1, 'das PDF kommt heraus');
  const { text } = await dasPdf(k);
  assert.ok(text.includes('Erika') && !text.includes('Probeheim'));
});

/* Der Plan aus einem Format-Modul baut Seiten und PDF erst in seinem eigenen Fenster. */
async function planMit(gewaehlt, frei) {
  const { planProbeModul, dataMatrixLaden } = require('./helfer/plan-probe-modul.js');
  dataMatrixLaden();
  const k = await depot();
  const { V } = k;
  V.sektorFeldSetzen('health', 'medicationOngoing', [{ text: 'Mittel1', dosis: '1-0-1' }]);
  V.sektorFeldSetzen('health', 'bloodType', 'A+');
  V.sektorFeldSetzen('health', 'allergiesMedicationFoodOther', [{ text: 'Probe-Allergie' }]);
  for (const f of frei) V.sensibelFeldSetzen('health', f, false);
  const m = planProbeModul();
  V.getData().formatModule = [m];
  await V.flowFormatExport(m.format, undefined, { gewaehlt: new Set(gewaehlt) });
  await pause(300);
  await k.dialoge[k.dialoge.length - 1].onPrimaer(() => {});
  await pause(1200);
  return k;
}
const GESUNDHEIT = ['medicationOngoing', 'allergiesMedicationFoodOther', 'bloodType'];
test('[Auswahl·PDF] Plan aus einem Format-Modul: Nichtgewähltes steht weder im Plan noch in einem Anhang, Gewähltes geht mit', async () => {
  const ohne = await planMit(['health/bloodType'], GESUNDHEIT);
  for (let i = 0; i < ohne.gefangen.length; i++) {
    const b = await ohne.bytes(i);
    const alles = pdfText(b) + (await ohne.V.pdfAnhaengeLesen(b)).map((a) => Buffer.from(a.bytes).toString('utf8')).join('');
    assert.ok(!alles.includes('Mittel1') && !alles.includes('Probe-Allergie'), 'abgewählt');
  }
  const { text, anhaenge } = await dasPdf(await planMit(['health/medicationOngoing'], []));
  assert.ok(text.includes('Mittel1') && !anhaenge.some((a) => a.includes('Probe-Allergie')), 'angekreuzt, auch wenn ab Werk sensibel');
});
