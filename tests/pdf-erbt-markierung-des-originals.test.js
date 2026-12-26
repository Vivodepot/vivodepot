'use strict';
/* Befund PDF-NEBEN-ORIGINAL-OHNE-MARKIERUNG (22.12.2026, HOCH): Eine PDF mit eingebettetem Gesundheitsdokument legt zwei Einträge ab,
   das Original und die PDF. Das Original war als sensibel markiert, die PDF nicht, obwohl sie dieselben Angaben trägt. In einem Kreis mit
   dem Bereich Gesundheit blieb das Original zurück, und die PDF ging mit. Gemessen am echten Einlese-Weg und an der entschlüsselten
   Datei für den Kreis. Alle Angaben sind Beispieldaten.
   Rot-Beweis: am Stand davor steht die PDF in der Datei für den Kreis. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const PW = 'pdf-erbt-pw-2026';
const PW_KREIS = 'Wolke-Tisch-Lampe-Regen-94-Kreis!';
const BUENDEL = { 'kurzakte': 'eigenprobe-ips.json', 'laborbefund': 'eigenprobe-eu-lab.json' };

// Eine PDF mit einem Anhang, gebaut mit der Einbettung des Kerns (Muster: tests/pdf-einlesen-datenfassung.test.js).
function kernPdf(V, inhalt, dateiname) {
  const abos = {}; let id = 10; const zeilen = [];
  const doc = { internal: { events: { subscribe: (n, fn) => { (abos[n] = abos[n] || []).push(fn); } },
    newObject: () => { const i = id++; zeilen.push(i + ' 0 obj'); return i; }, out: (z) => zeilen.push(z) } };
  V._pdfAnhangEinbetten(doc, inhalt, dateiname, 'Data', null, 'application/fhir+json');
  zeilen.push('%PDF-1.7', '2 0 obj', '<< /Type /Pages /Kids [] /Count 0 >>', 'endobj');
  const teil = (n) => { (abos[n] || []).forEach((fn) => fn()); return zeilen.splice(0); };
  const kopf = zeilen.splice(0), objekte = teil('putAdditionalObjects'), katalog = teil('putCatalog');
  return new Uint8Array(Buffer.from([...kopf, ...objekte, '1 0 obj', '<<', '/Type /Catalog', '/Pages 2 0 R', ...katalog, '>>', 'endobj',
    'trailer', '<< /Size 40 /Root 1 0 R >>', 'startxref', '0', '%%EOF', ''].join('\n'), 'latin1'));
}
async function eingelesen(fixture, name) {
  const k = ladeKern({ backen: true });
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('Tester');
  k.V.betreteApp();
  const u8 = kernPdf(k.V, fs.readFileSync(path.join(__dirname, 'fixtures', fixture), 'utf8'), name + '.json');
  k.V.flowImportAuto('health');
  k.document.getElementById('i-datei-auto').files = [{ name: name + '.pdf', type: 'application/pdf', size: u8.length,
    arrayBuffer: async () => u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.length) }];
  await k.document.getElementById('m-ok').onclick();
  // Ein selbst abgelegtes Dokument ohne Markierung: die Wahl der Person gilt weiter.
  k.V.mappeEintragHinzufuegen({ beschriftung: 'Impfpass', dateiname: 'impfpass.pdf', mime: 'application/pdf', bereich: 'health', sensibel: false,
    groesse: 9, inhalt: 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4x').toString('base64') });
  return k.V;
}
async function inKreisDatei(V) {
  await V.empfaengerkreisSetzen({ name: 'Tochter', bausteine: ['bereich:identity', 'bereich:health'] });
  const { jwe } = await V.empfaengerDateiErzeugen(V.empfaengerkreiseListe()[0], PW_KREIS);
  return (await V.empfaengerJweOeffnen(jwe, PW_KREIS)).inhalt;
}
const namen = (d) => (d.mappe || []).map((m) => m.dateiname).sort();

for (const [name, fixture] of Object.entries(BUENDEL)) {
  test('[PDF-Markierung·Ablage] ' + name + ': die PDF trägt die Markierung des Originals', async () => {
    const V = await eingelesen(fixture, name);
    const m = V.getData().mappe;
    assert.equal(m.length, 3, 'Original, PDF und das selbst abgelegte Dokument');
    assert.equal(m[0].sensibel, true, 'Kontrolle: das Original ist markiert');
    assert.equal(m[1].dateiname, name + '.pdf');
    assert.equal(m[1].sensibel, true, 'die PDF erbt die Markierung');
  });
  test('[PDF-Markierung·Kreis] ' + name + ': weder Original noch PDF stehen in der Datei für einen Kreis mit dem Bereich Gesundheit', async () => {
    const V = await eingelesen(fixture, name);
    const d = await inKreisDatei(V);
    assert.deepEqual(namen(d), ['impfpass.pdf'], 'nur das selbst abgelegte, nicht markierte Dokument geht mit');
  });
}

/* Altbestand: ein Depot aus einer Fassung vor dem Fix, gespeichert und wieder geöffnet. `aendern` stellt den Stand davor her. */
async function altbestand(aendern) {
  const V = await eingelesen('eigenprobe-eu-lab.json', 'laborbefund');
  const d = V.getData();
  d.mappe[1].sensibel = false;
  delete d.mappe[1].markierungGeerbt;
  d.dokumente = (d.dokumente || []).filter((x) => !(x.mappeRef && x.mappeRef.ref === d.mappe[1].id));
  d.dokumente.push({ id: 'dok-pdf', typ: 'anderes', name: 'laborbefund.pdf', sektorId: 'health', mappeRef: { ref: d.mappe[1].id, override: null },
    felder: [], sensibel: false, quelle: 'migration' });
  if (aendern) aendern(d);
  V.setData(d);
  return V;
}
async function gespeichertUndGeoeffnet(V) {
  const datei = JSON.parse(JSON.stringify(await V.depotSerialisierenV4()));
  const { V: neu } = ladeKern({ backen: true });
  await neu.depotLaden(datei, PW);
  return neu;
}
const wiederGeoeffnet = async (aendern) => gespeichertUndGeoeffnet(await altbestand(aendern));
const pdfDaraus = (V) => V.getData().mappe.find((m) => m.dateiname === 'laborbefund.pdf');

test('[PDF-Markierung·Altbestand] eine früher neben das Original gelegte PDF bekommt die Markierung beim Öffnen nach und bleibt im Kreis zurück', async () => {
  const V = await wiederGeoeffnet();
  assert.equal(pdfDaraus(V).sensibel, true, 'die PDF ist markiert');
  assert.equal(V.getData().dokumente.find((x) => x.id === 'dok-pdf').sensibel, true, 'ihr Dokument auch');
  V.akteurSelbstErklaeren('Tester');
  const d = await inKreisDatei(V);
  assert.deepEqual(namen(d), ['impfpass.pdf']);
  assert.ok(!JSON.stringify(d.dokumente || []).includes('laborbefund'), 'auch ihr Name steht nicht in der Datei für den Kreis');
});

const EIGENE = {
  'ein anderer Eintrag liegt dazwischen': (d) => { d.mappe.splice(1, 0, d.mappe.pop()); },
  'an einem anderen Tag abgelegt': (d) => { d.mappe[1].hinzugefuegtAm = '2026-01-02'; },
  'selbst beschriftet': (d) => { d.mappe[1].beschriftung = 'Mein Befund'; },
  'der Anhang gleicht dem Original nicht': (d) => { d.mappe[1].inhalt = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4 ohne Anhang').toString('base64'); },
};
for (const [fall, aendern] of Object.entries(EIGENE)) {
  test('[PDF-Markierung·Angabe der Person] ' + fall + ': die Angabe bleibt, wie sie ist', async () => {
    assert.equal(pdfDaraus(await wiederGeoeffnet(aendern)).sensibel, false);
  });
}

/* Die Person nimmt die Markierung der PDF zurück; das Original bleibt markiert. Das gilt für nachgetragene wie für frisch eingelesene PDF. */
for (const [fall, oeffnen] of [['nachgetragen', () => wiederGeoeffnet()], ['frisch eingelesen', () => eingelesen('eigenprobe-eu-lab.json', 'laborbefund')]]) {
  test('[PDF-Markierung·Rücknahme] ' + fall + ': nimmt die Person die Markierung zurück, bleibt sie nach Speichern und Öffnen zurückgenommen', async () => {
    const V = await oeffnen();
    assert.equal(pdfDaraus(V).sensibel, true, 'Vorbedingung: markiert');
    pdfDaraus(V).sensibel = false;
    const zweites = await gespeichertUndGeoeffnet(V);
    assert.equal(pdfDaraus(zweites).sensibel, false);
    assert.equal(zweites.getData().mappe[0].sensibel, true, 'das Original bleibt markiert');
    assert.equal(pdfDaraus(await gespeichertUndGeoeffnet(zweites)).sensibel, false, 'auch beim übernächsten Öffnen');
  });
}

const DEFEKT = {
  'die PDF ist abgeschnitten': (d) => { d.mappe[1].inhalt = d.mappe[1].inhalt.slice(0, 400); },
  'die PDF hat keinen Inhalt': (d) => { d.mappe[1].inhalt = ''; },
  'das Feld Inhalt fehlt': (d) => { delete d.mappe[1].inhalt; },
  'der Inhalt ist kein Base64': (d) => { d.mappe[1].inhalt = 'data:application/pdf;base64,***'; },
  'das Original hat keinen Inhalt': (d) => { d.mappe[0].inhalt = ''; },
};
for (const [fall, aendern] of Object.entries(DEFEKT)) {
  test('[PDF-Markierung·Öffnen] ' + fall + ': das Depot öffnet, und nichts wird markiert', async () => {
    const V = await wiederGeoeffnet(aendern);
    assert.equal(V.getData().mappe.length, 3);
    assert.equal(pdfDaraus(V).sensibel, false);
    assert.equal(V.migrationFehlerErgebnis(), null, 'das Öffnen meldet keinen Fehler');
  });
}

/* Ein verwaltetes Depot aus einer früheren Fassung: markiert, sobald es entsiegelt ist, also vor jedem Betreten und jeder Ausgabe. */
async function mitSub(aendern) {
  const inhalt = JSON.parse(JSON.stringify((await altbestand(aendern)).getData()));
  const { V } = ladeKern({ backen: true });
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Tester');
  const umschlag = await V.subDepotVersiegeln(inhalt, 'sub-pdf-erbt-pw-2026');
  const e = V.subDepotEinhaengen(V.depotDateiAusUmschlag(umschlag), { bezeichnung: 'Sub', inhaberin: 'Hedwig Brandt' });
  return { V, e, entsiegelt: await V.subDepotVertrauenOeffnen(e.depotUUID, 'sub-pdf-erbt-pw-2026') };
}
test('[PDF-Markierung·Sub-Depot] im verwalteten Depot steht die Markierung schon nach dem Entsiegeln, und nach dem Betreten ohne Warten', async () => {
  const { V, e, entsiegelt } = await mitSub();
  assert.equal(entsiegelt.mappe[1].sensibel, true, 'vor dem Betreten');
  V.subKontextBetreten(e.depotUUID);
  assert.equal(pdfDaraus(V).sensibel, true, 'ohne einen weiteren Schritt dazwischen');
});
test('[PDF-Markierung·Sub-Depot·älter] war auch das Original noch nicht markiert, holt das Betreten beides in einem Schritt nach', async () => {
  const { V, e, entsiegelt } = await mitSub((d) => { d.mappe[0].sensibel = false; });
  assert.equal(entsiegelt.mappe[1].sensibel, false, 'Vorbedingung: das Original trägt noch keine Markierung');
  V.subKontextBetreten(e.depotUUID);
  assert.deepEqual(V.getData().mappe.slice(0, 2).map((m) => m.sensibel), [true, true]);
});

/* Kein Original abgelegt, nur Angaben übernommen (Knopf eines Formats): Die PDF trägt sie weiter, also gilt ihre Markierung auch für sie. */
test('[PDF-Markierung·Angaben] eine PDF, aus der sensible Angaben übernommen wurden, bleibt im Kreis zurück; ohne sensible Angaben geht sie mit', () => {
  const { V } = ladeKern({ backen: true });
  const sensibel = [], frei = [];
  for (const s of V.bereicheAlle()) for (const sek of (s.sektionen || [])) for (const f of (sek.felder || [])) {
    if (f.unterFelder) continue;
    (V.feldIstSensibel(f, s.id) ? sensibel : frei).push({ sektorId: s.id, feldId: f.id });
  }
  assert.ok(sensibel.length && frei.length, 'Kontrolle: beide Arten kommen vor');
  assert.equal(V._pdfTraegtSensibles(null, { zeilen: [frei[0], sensibel[0]], listen: [] }), true);
  assert.equal(V._pdfTraegtSensibles(null, { zeilen: [frei[0]], listen: [] }), false);
  assert.equal(V._pdfTraegtSensibles(null, null), false);
});
