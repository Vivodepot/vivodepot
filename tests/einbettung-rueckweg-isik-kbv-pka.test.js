'use strict';
/* Rückweg der eingebetteten Fachstandard-Dateien für KBV-PKA (U2-ADR-471) und ISiK (U2-ADR-468).
   Ein PDF eines Wegs trägt die Datei, die sein Datei-Weg ausgibt; der Einleseweg liest sie zurück. Hier der Rundweg auf
   Dateiebene: erzeugen → erkennen → einlesen → die Werte kommen an. Die Einbettung ins PDF prüft die Rundweg-Probe über alle
   Erzeuger. Rot-Beweis: vor dem Rückweg erkannte importFormatErkennen beide Bündel als fhir-ips (dessen Erkenner jedes
   Bundle nimmt), und der Plan trug keine Vollmacht. Die Personen, Anschriften und Nummern sind erfunden. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { vorsorgeDepotAnlegen } = require('../tools/lib/ips-vorsorge-beispiel.js');
const { kvnr } = require('../tools/isik-validieren.js');

const JETZT = '2026-10-02T12:00:00Z';
const KVNR = kvnr('A', '12345678');
const ANSCHRIFT = { storageStreet: 'Rennweg', storageHouseNumber: '35', storagePostalCode: '56626', storageCity: 'Andernach' };

async function pkaDepot() {
  const { V } = ladeKern();
  await vorsorgeDepotAnlegen(V);
  V.sektorFeldSetzen('health', 'insuranceNumber', KVNR);
  V.sektorFeldSetzen('identity', 'gender', 'w');
  Object.assign(V.getData().sektoren.advanceCare.provisionInstruments[0], ANSCHRIFT);
  return V;
}
async function leer() {
  const { V } = ladeKern();
  await V.depotAnlegen('rueckweg-probe-2026!');
  V.akteurSelbstErklaeren('Erika Beispiel');
  return V;
}

test('[Rückweg·PKA] ein KBV-PKA-Bündel wird als kbv-pka erkannt, auch mit Ziel health — nicht als fhir-ips', async () => {
  const V = await pkaDepot();
  const bundles = V.formatDocuments('kbv-pka', JETZT, { sensibel: true }).bundles;
  assert.ok(bundles.length > 0, 'Positivkontrolle: das Tor ist offen');
  const text = JSON.stringify(bundles[0]);
  for (const ziel of ['advanceCare', 'health', undefined]) assert.equal(V.importFormatErkennen(text, ziel), 'kbv-pka', 'Ziel ' + ziel);
});

test('[Rückweg·PKA] Rundweg: Datum, Ablageort und bevollmächtigte Person kommen in eine Vollmacht-Zeile zurück', async () => {
  const A = await pkaDepot();
  const quelle = A.getData().sektoren.advanceCare.provisionInstruments[0];
  const bundles = A.formatDocuments('kbv-pka', JETZT, { sensibel: true }).bundles;
  const namen = bundles.map((b) => b.entry.map((e) => e.resource).filter((r) => r.resourceType === 'Consent')
    .map((r) => (((r.provision || {}).actor || [])[0] || {}).reference).filter(Boolean)[0].display);
  const B = await leer();
  for (const b of bundles) {
    const plan = B.kernAPI.importVorschau('kbv-pka', JSON.stringify(b));
    B.importAnwenden(plan, { alleKonflikte: true });
  }
  const zeilen = (B.getData().sektoren.advanceCare || {}).provisionInstruments || [];
  const vm = zeilen.filter((z) => z.instrument === 'enduring-power-of-attorney');
  assert.ok(vm.length >= 1, 'eine Vollmacht-Zeile ist angekommen');
  for (const k of Object.keys(ANSCHRIFT)) assert.equal(vm[0][k], ANSCHRIFT[k], k);
  assert.equal(vm[0].dateOfLastChange, quelle.dateOfLastChange);
  const angekommen = vm.flatMap((z) => (z.authorizedPersons || []).map((p) => B.personName(p)));
  for (const n of namen) assert.ok(angekommen.includes(n), 'bevollmächtigte Person ' + n);
  assert.equal(B.getData().sektoren.health.insuranceNumber, KVNR);
});

test('[Rückweg·PKA·Rot] ein FHIR-Bündel ohne KBV- oder ISiK-Profil geht nicht an die neuen Leser; ein PKA-Bündel ohne Vertretung trägt keine Zeile', async () => {
  const V = await pkaDepot();
  const ips = JSON.stringify(V.fhirIpsBundle(new Date(JETZT), { sensibel: true }));
  const id = V.importFormatErkennen(ips, 'advanceCare');
  assert.ok(id && !['kbv-pka', 'isik'].includes(id), 'der Rang greift nur beim Profil: ' + id);
  const b = V.formatDocuments('kbv-pka', JETZT, { sensibel: true }).bundles[0];
  const ohne = Object.assign({}, b, { entry: b.entry.filter((e) => !(e.resource.resourceType === 'Consent' && e.resource.provision)) });
  const r = V.formatListe('import').find((f) => f.id === 'kbv-pka').parse(JSON.stringify(ohne));
  assert.equal(r.angenommen, false);
  assert.deepEqual(r.listen, []);
});

// ── ISiK ──
function platzhalter(V) {
  const kdl = Object.fromEntries(Object.entries(V.termSource('kdl').codes).map(([k, code]) => [k, { system: V.termSource('kdl').system, code }]));
  const T = Object.assign({}, V.TERMINOLOGY.isik, kdl);
  const aus = {};
  for (const k of ['kdlVollmacht', 'kdlPatienteneigen', 'xdsTyp', 'xdsKlasse', 'einrichtung', 'fachrichtung']) aus[T[k].system + '|' + T[k].code] = 'Platzhalter ' + k;
  return aus;
}
const pdfInhalt = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4\nUrschrift\n%%EOF').toString('base64');
async function isikDepot() {
  const { V } = ladeKern();
  await V.depotAnlegen('isik-rueckweg-2026!');
  V.akteurSelbstErklaeren('Maria Mustermann');
  V.sektorFeldSetzen('identity', 'givenName', 'Maria');
  V.sektorFeldSetzen('identity', 'familyName', 'Mustermann');
  V.sektorFeldSetzen('identity', 'birthDate', '1950-03-14');
  V.sektorFeldSetzen('health', 'insuranceNumber', KVNR);
  const mappeId = V.mappeEintragHinzufuegen({ beschriftung: 'Vollmacht', dateiname: 'vollmacht.pdf', mime: 'application/pdf', groesse: 100, bereich: 'advanceCare', inhalt: pdfInhalt });
  const doc = V.dokumentAnlegen({ typ: 'enduring-power-of-attorney', sektorId: 'advanceCare', name: 'Vorsorgevollmacht', gueltigAb: '2025-03-01' });
  V.dokumentSetzen(doc.id, 'mappeRef', { ref: mappeId });
  const r = V.formatBundle('isik', new Date(JETZT), { sensibel: true, urschriftBestaetigt: mappeId, anzeigetexte: platzhalter(V) });
  return { V, r };
}

test('[Rückweg·ISiK] ein ISiK-Bündel wird als isik erkannt, auch mit Ziel advanceCare — nicht als fhir-ips', async () => {
  const { V, r } = await isikDepot();
  assert.ok(r.bundle, 'Positivkontrolle: mit Texten entsteht das Bündel');
  const text = JSON.stringify(r.bundle);
  for (const ziel of ['health', 'advanceCare', undefined]) assert.equal(V.importFormatErkennen(text, ziel), 'isik', 'Ziel ' + ziel);
});

test('[Rückweg·ISiK] Rundweg: die IPS geht durch den einen fhir-ips-Leser, die Urschrift kommt Byte für Byte zurück', async () => {
  const { V, r } = await isikDepot();
  const aus = V.importFormatFuerId('isik').parse(JSON.stringify(r.bundle));
  assert.equal(aus.angenommen, true);
  const erwartet = V._fhirIpsFelder(r.summary, []);
  assert.ok(erwartet.length > 0, 'Positivkontrolle: die Kurzakte trägt Felder');
  for (const f of erwartet) assert.ok(aus.felder.some((g) => g.sektorId === f.sektorId && g.feldId === f.feldId), f.sektorId + '.' + f.feldId);
  assert.ok(aus.felder.some((f) => f.sektorId === 'health' && f.feldId === 'insuranceNumber' && f.wert === KVNR), 'Versichertennummer');
  assert.equal(aus.dokumente.length, 1, 'die Urschrift');
  assert.equal(aus.dokumente[0].typ, 'enduring-power-of-attorney');
  assert.equal(aus.dokumente[0].inhaltB64, pdfInhalt.slice(pdfInhalt.indexOf(',') + 1));
});

test('[Rückweg·ISiK·Ablage] nach der Übernahme liegt die Urschrift einmal in der Mappe, mit Datensatz; ohne Übernahme nichts', async () => {
  const { V, r } = await isikDepot();
  const text = JSON.stringify(r.bundle);
  const B = await leer();
  const ohne = B.kernAPI.importVorschau('isik', text);
  assert.equal(typeof ohne._nachUebernahme, 'function', 'der Plan trägt den Ablage-Schritt');
  assert.equal((B.getData().dokumente || []).length, 0, 'vor der Übernahme liegt nichts');
  const plan = B.kernAPI.importVorschau('isik', text);
  B.importAnwenden(plan, { alleKonflikte: true });
  plan._nachUebernahme();
  plan._nachUebernahme();   // ein zweites Mal: keine Dublette
  const doks = (B.getData().dokumente || []).filter((d) => d.typ === 'enduring-power-of-attorney');
  assert.equal(doks.length, 1);
  assert.ok(doks[0].mappeRef && doks[0].mappeRef.ref, 'Datensatz zeigt auf die Datei');
  assert.equal(B.mappeEintrag(doks[0].mappeRef.ref).inhalt, pdfInhalt, 'Byte für Byte');
  assert.equal(B.getData().sektoren.health.insuranceNumber, KVNR);
});
