'use strict';
/* Die Urschrift aus einem ISiK-Bündel (Einbettung, 30.11.2026, Hinweise der Gegenlesung): die Vorschau nennt sie, bevor sie abgelegt
   wird, und in die Mappe geht nur eine Datei, deren Art geprüft ist (PDF, Bild ohne Skript). Eine andere Art wird nicht abgelegt und
   steht in der Vorschau als nicht abgelegt. Personen und Nummern sind erfunden. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { kvnr } = require('../tools/isik-validieren.js');

const JETZT = '2026-10-02T12:00:00Z';
const KVNR = kvnr('A', '12345678');
const pdfInhalt = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4\nUrschrift\n%%EOF').toString('base64');

function platzhalter(V) {
  const kdl = Object.fromEntries(Object.entries(V.termSource('kdl').codes).map(([k, code]) => [k, { system: V.termSource('kdl').system, code }]));
  const T = Object.assign({}, V.TERMINOLOGY.isik, kdl);
  const aus = {};
  for (const k of ['kdlVollmacht', 'kdlPatienteneigen', 'xdsTyp', 'xdsKlasse', 'einrichtung', 'fachrichtung']) aus[T[k].system + '|' + T[k].code] = 'Platzhalter ' + k;
  return aus;
}
async function isikBuendel() {
  const { V } = ladeKern();
  await V.depotAnlegen('isik-urschrift-2026!');
  V.akteurSelbstErklaeren('Maria Mustermann');
  V.sektorFeldSetzen('identity', 'givenName', 'Maria');
  V.sektorFeldSetzen('identity', 'familyName', 'Mustermann');
  V.sektorFeldSetzen('identity', 'birthDate', '1950-03-14');
  V.sektorFeldSetzen('health', 'insuranceNumber', KVNR);
  const mappeId = V.mappeEintragHinzufuegen({ beschriftung: 'Vollmacht', dateiname: 'vollmacht.pdf', mime: 'application/pdf', groesse: 100, bereich: 'advanceCare', inhalt: pdfInhalt });
  const doc = V.dokumentAnlegen({ typ: 'enduring-power-of-attorney', sektorId: 'advanceCare', name: 'Vorsorgevollmacht', gueltigAb: '2025-03-01' });
  V.dokumentSetzen(doc.id, 'mappeRef', { ref: mappeId });
  return V.formatBundle('isik', new Date(JETZT), { sensibel: true, urschriftBestaetigt: mappeId, anzeigetexte: platzhalter(V) }).bundle;
}
// Das Bündel mit einer anderen Dateiart an der Urschrift (alles außer der Patientenkurzakte).
// `typ` null: die Angabe fehlt ganz. `inhalt`: andere Bytes an der Urschrift.
function mitDateiart(bundle, typ, inhalt) {
  const b = JSON.parse(JSON.stringify(bundle));
  let n = 0;
  for (const e of b.entry || []) {
    const r = e && e.resource;
    const a = r && r.resourceType === 'DocumentReference' && r.content && r.content[0] && r.content[0].attachment;
    if (a && a.contentType !== 'application/fhir+json') {
      if (typ === null) delete a.contentType; else a.contentType = typ;
      if (inhalt !== undefined) a.data = Buffer.from(inhalt).toString('base64');
      n++;
    }
  }
  assert.equal(n, 1, 'Vorbedingung: genau eine Urschrift im Bündel');
  return JSON.stringify(b);
}
async function leer() {
  const k = ladeKern();
  await k.V.depotAnlegen('urschrift-ziel-2026!');
  k.V.akteurSelbstErklaeren('Erika Beispiel');
  return k;
}
function vorschauHTML(k, plan) {
  k.V.flowImportVorschau(plan);
  const box = k.document.getElementById('modal-inhalt');
  assert.ok(box, 'Vorbedingung: der Dialog ist offen');
  return String(box.innerHTML);
}
const abgelegt = (V) => (V.getData().dokumente || []).filter((d) => d.typ === 'enduring-power-of-attorney');

test('[Urschrift·Vorschau] die Vorschau nennt die Urschrift, die nach der Übernahme abgelegt wird', async () => {
  const text = JSON.stringify(await isikBuendel());
  const k = await leer();
  const plan = k.V.kernAPI.importVorschau('isik', text);
  assert.equal((plan.dokumente || []).length, 1, 'Vorbedingung: der Plan trägt die Urschrift');
  const html = vorschauHTML(k, plan);
  const satz = k.V.STRINGS.importDokumentWirdAbgelegt;
  assert.ok(typeof satz === 'string' && satz.length > 0, 'der Satz steht im Textsatz');
  assert.match(html, /id="import-dokumente"/, 'eine eigene Zeile für die Dokumente');
  assert.ok(html.includes(k.V.escapeHTML(satz)), 'die Zeile sagt, dass die Urschrift abgelegt wird');
});

for (const typ of ['text/html', 'image/svg+xml', 'application/javascript']) {
  test('[Urschrift·Dateiart] eine Urschrift als ' + typ + ' geht nicht in die Mappe, die Vorschau sagt es', async () => {
    const text = mitDateiart(await isikBuendel(), typ);
    const k = await leer();
    const plan = k.V.kernAPI.importVorschau('isik', text);
    assert.equal((plan.dokumente || []).length, 0, 'kein Dokument zum Ablegen');
    assert.equal((plan.dokumenteNichtAbgelegt || []).length, 1, 'das Dokument steht als nicht abgelegt da, nicht still verworfen');
    k.V.importAnwenden(plan, { alleKonflikte: true });
    if (typeof plan._nachUebernahme === 'function') plan._nachUebernahme();
    assert.equal(abgelegt(k.V).length, 0, 'nichts in der Mappe');
    assert.ok(!(k.V.getData().mappe || []).some((m) => String(m.inhalt || '').startsWith('data:' + typ)), 'keine Datei dieser Art');
    assert.ok(vorschauHTML(k, plan).includes(k.V.escapeHTML(k.V.STRINGS.importDokumentNichtAbgelegt)), 'die Vorschau nennt es');
  });
}

test('[Urschrift·Dateiart·Ohne] fehlt die Dateiart, wird nur ein Inhalt mit der PDF-Kennung abgelegt; anderes nennt die Vorschau', async () => {
  const buendel = await isikBuendel();
  const gut = await leer();
  const planGut = gut.V.kernAPI.importVorschau('isik', mitDateiart(buendel, null, '%PDF-1.4\nUrschrift\n%%EOF'));
  gut.V.importAnwenden(planGut, { alleKonflikte: true });
  planGut._nachUebernahme();
  const doks = abgelegt(gut.V);
  assert.equal(doks.length, 1, 'PDF-Inhalt ohne Angabe wird abgelegt');
  assert.ok(String(gut.V.mappeEintrag(doks[0].mappeRef.ref).inhalt).startsWith('data:application/pdf;base64,'), 'als PDF');
  const k = await leer();
  const plan = k.V.kernAPI.importVorschau('isik', mitDateiart(buendel, null, '<html><script>alert(1)</script></html>'));
  assert.equal((plan.dokumente || []).length, 0, 'kein PDF-Inhalt: nichts zum Ablegen');
  assert.equal((plan.dokumenteNichtAbgelegt || []).length, 1, 'steht als nicht abgelegt da');
  k.V.importAnwenden(plan, { alleKonflikte: true });
  if (typeof plan._nachUebernahme === 'function') plan._nachUebernahme();
  assert.equal(abgelegt(k.V).length, 0, 'nichts in der Mappe');
  assert.ok(vorschauHTML(k, plan).includes(k.V.escapeHTML(k.V.STRINGS.importDokumentNichtAbgelegt)), 'die Vorschau nennt es');
});

test('[Urschrift·Dateiart·Gut] PDF mit Zusatz und Bild gehen in die Mappe, mit der Grundart', async () => {
  for (const [typ, soll] of [['application/pdf; charset=binary', 'application/pdf'], ['image/png', 'image/png']]) {
    const text = mitDateiart(await isikBuendel(), typ);
    const k = await leer();
    const plan = k.V.kernAPI.importVorschau('isik', text);
    k.V.importAnwenden(plan, { alleKonflikte: true });
    plan._nachUebernahme();
    const doks = abgelegt(k.V);
    assert.equal(doks.length, 1, typ + ': abgelegt');
    assert.ok(String(k.V.mappeEintrag(doks[0].mappeRef.ref).inhalt).startsWith('data:' + soll + ';base64,'), typ + ': Grundart ' + soll);
  }
});

/* Eine Kern-Kopie mit genau einer Änderung, als volles Produkt geladen; das Wegwerf-Verzeichnis wird geräumt. */
async function mitKernKopie(stelle, ersatz, opts, fn) {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  assert.equal(kern.split(stelle).length, 2, 'die Mutationsstelle steht genau einmal');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rot-kopie-'));
  try {
    const datei = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(datei, kern.replace(stelle, ersatz));
    return await fn(ladeKern(Object.assign({ htmlPfad: datei, backen: true }, opts)));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

test('[Urschrift·Dateiart·Rot-Beweis] ohne die Prüfung der Dateiart käme eine Urschrift als text/html zum Ablegen', async () => {
  const text = mitDateiart(await isikBuendel(), 'text/html');
  await mitKernKopie('const dokumente = dokumenteRoh.filter((d) => _eingelesenesDokumentMimeErlaubt(d))', 'const dokumente = dokumenteRoh.filter((d) => !!d)', {}, async (k) => {
    await k.V.depotAnlegen('urschrift-ziel-2026!');
    k.V.akteurSelbstErklaeren('Erika Beispiel');
    const plan = k.V.kernAPI.importVorschau('isik', text);
    assert.equal((plan.dokumente || []).length, 1, 'die HTML-Datei stünde zum Ablegen bereit: die Probe [Urschrift·Dateiart] fiele');
  });
});
