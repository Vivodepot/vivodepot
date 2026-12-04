'use strict';
/* Kreis gibt eine zurückgehaltene Datei frei (30.11.2026, Nachtrag zu U2-ADR-517). Zieht eine Datei beim Auflösen von `assets` nach
   Wohnen, hält ein Wohnen-Kreis, der sie vorher nicht sah, sie in `bereichOhne` zurück, und ihr Dokument folgt ihr. Ein reiner
   Wohnen-Kreis hatte keinen Weg, sie freizugeben. Jetzt sieht die Person im Dialog „Kreis bearbeiten“ die zurückgehaltenen Dateien des
   Kreises und gibt jede einzeln frei (`kreis.freigaben` mit `id:<id>`) oder nimmt die Freigabe zurück. Ohne Handlung bleibt alles, wie
   es war; eine als sensibel markierte Datei bleibt trotz Freigabe beim engen Baustein zurück.
   Rot-Beweis: eine Kern-Kopie, deren Zuschnitt die Freigabe für `id:` nicht liest. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const KERN = path.join(__dirname, '..', 'vivodepot.html');
const ZUSATZ = ['kreisZurueckgehalteneDateien', '_kreisUnterfelderZurueckHTML'];

function depot() {
  return {
    schemaVersion: 94,
    sektoren: { identity: { givenName: 'Erna' } },
    dokumente: [{ id: 'd-wohn', typ: 'test', name: 'Mietvertrag', sektorId: 'housing', mappeRef: { ref: 'm-a', override: null } }],
    mappe: [{ id: 'm-a', bereich: 'assets', dateiname: 'miete.pdf' }],
    bereichssatz: ['identity', 'assets', 'housing'],
    empfaengerkreise: [{ id: 'k-housing', name: 'Vermieter', bausteine: ['bereich:housing'], ausnahmen: [] }],
  };
}
function aufgeloest(V, aendern) {
  const d = depot();
  if (aendern) aendern(d);
  V.depotNormalisieren(d);
  return d;
}
const kreis = (d) => d.empfaengerkreise.find((k) => k.id === 'k-housing');
function sicht(V, d) {
  const s = V.empfaengerZuschnittModell(kreis(d), d);
  return { dokumente: (s.dokumente || []).map((x) => x.id), mappe: (s.mappe || []).map((x) => x.id) };
}

test('[Kreis·Datei·ohne Handlung] der Wohnen-Kreis bekommt die zurückgehaltene Datei und ihr Dokument nicht', () => {
  const { V } = ladeKern();
  const d = aufgeloest(V);
  assert.ok(kreis(d).bereichOhne.includes('id:m-a'), 'Vorbedingung: der Kreis hält die Datei zurück');
  assert.deepEqual(sicht(V, d), { dokumente: [], mappe: [] });
});

test('[Kreis·Datei·freigegeben] mit der Freigabe id:<datei> bekommt der Kreis die Datei und ihr Dokument', () => {
  const { V } = ladeKern();
  const d = aufgeloest(V);
  kreis(d).freigaben = ['id:m-a'];
  assert.deepEqual(sicht(V, d), { dokumente: ['d-wohn'], mappe: ['m-a'] });
});

test('[Kreis·Datei·zurückgenommen] ist die Freigabe wieder heraus, fehlen Datei und Dokument wieder', () => {
  const { V } = ladeKern();
  const d = aufgeloest(V);
  kreis(d).freigaben = ['id:m-a'];
  assert.deepEqual(sicht(V, d).mappe, ['m-a']);
  kreis(d).freigaben = [];
  assert.deepEqual(sicht(V, d), { dokumente: [], mappe: [] });
});

test('[Kreis·Datei·Dialog] der Kreis nennt seine zurückgehaltene Datei mit Namen; ein Kreis ohne Zurückgehaltenes nennt nichts', async () => {
  const { V } = ladeKern({ zusatzBindungen: ZUSATZ });
  const Z = V.__zusatz;
  assert.equal(typeof Z.kreisZurueckgehalteneDateien, 'function', 'der Dialog liest die zurückgehaltenen Dateien an einer Stelle');
  const d = aufgeloest(V);
  assert.deepEqual(Z.kreisZurueckgehalteneDateien(kreis(d), d), [{ adresse: 'id:m-a', label: 'miete.pdf' }]);
  assert.deepEqual(Z.kreisZurueckgehalteneDateien({ id: 'k-neu', name: 'Neu', bausteine: ['bereich:housing'], ausnahmen: [] }, d), [],
    'ohne bereichOhne: nichts anzubieten');
  // Der Dialog zeichnet diese Liste in dieselbe Liste wie die geschützten Angaben, je Datei ein Häkchen auf `freigegeben`.
  const quelle = fs.readFileSync(KERN, 'utf8');
  const zeichnen = quelle.slice(quelle.indexOf('function _kreisGeschuetztVerdrahten('), quelle.indexOf('function flowEmpfaengerkreisBearbeiten('));
  assert.match(zeichnen, /kreisZurueckgehalteneDateien\(/, 'der Dialog bietet die Dateien an');
  // Gespeichert wird die Freigabe über denselben Weg wie jede Freigabe des Kreises.
  await V.depotAnlegen('pw');
  V.setData(d);
  await V.empfaengerkreisSetzen({ id: 'k-housing', name: 'Vermieter', bausteine: ['bereich:housing'], ausnahmen: [], freigaben: ['id:m-a'] });
  assert.deepEqual(kreis(V.getData()).freigaben, ['id:m-a']);
  assert.deepEqual(kreis(V.getData()).bereichOhne, ['id:m-a'], 'das Zurückgehaltene bleibt vermerkt, die Freigabe steht daneben');
});

test('[Kreis·Datei·Kasten] „Nicht mitgeschickt“ nennt die zurückgehaltene Datei, bis die Person sie freigibt', async () => {
  const { V } = ladeKern({ zusatzBindungen: ZUSATZ });
  const Z = V.__zusatz;
  const d = aufgeloest(V);
  await V.depotAnlegen('pw');
  V.setData(d);
  const kasten = Z._kreisUnterfelderZurueckHTML(kreis(V.getData()));
  assert.ok(kasten.includes('miete.pdf'), 'zurückgehalten: der Kasten nennt sie');
  assert.ok(!/miete\.pdf[^<]*geschützt/.test(kasten), 'mit eigenem Satz, nicht als geschützte Angabe');
  kreis(V.getData()).freigaben = ['id:m-a'];
  assert.ok(!Z._kreisUnterfelderZurueckHTML(kreis(V.getData())).includes('miete.pdf'), 'freigegeben: nicht mehr im Kasten');
});

test('[Kreis·Datei·sensibel] eine als sensibel markierte Datei oder ihr sensibles Dokument bleibt trotz Freigabe beim engen Baustein zurück', () => {
  const { V } = ladeKern();
  const datei = aufgeloest(V, (x) => { x.mappe[0].sensibel = true; });
  kreis(datei).freigaben = ['id:m-a'];
  assert.deepEqual(sicht(V, datei), { dokumente: ['d-wohn'], mappe: [] }, 'die sensible Datei bleibt, die Freigabe hebt den Filter nicht auf');
  const dok = aufgeloest(V, (x) => { x.dokumente[0].sensibel = true; });
  kreis(dok).freigaben = ['id:m-a'];
  assert.deepEqual(sicht(V, dok), { dokumente: [], mappe: ['m-a'] }, 'das sensible Dokument bleibt; die freigegebene Datei selbst geht mit');
});

test('[Kreis·Datei·Rot-Beweis] ein Zuschnitt, der die Freigabe für id: nicht liest, hält die freigegebene Datei weiter zurück', () => {
  const src = fs.readFileSync(KERN, 'utf8');
  const neu = src.replace('const frei = (id) => !!(freiIds && freiIds.has(\'id:\' + id));', 'const frei = () => false;');
  assert.notEqual(neu, src, 'Vorbedingung: die Regel steht im Kern');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-kreis-datei-rot-'));
  try {
    const kopie = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(kopie, neu);
    const { V } = ladeKern({ htmlPfad: kopie, backen: true });
    const d = aufgeloest(V);
    kreis(d).freigaben = ['id:m-a'];
    assert.deepEqual(sicht(V, d), { dokumente: [], mappe: [] });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
