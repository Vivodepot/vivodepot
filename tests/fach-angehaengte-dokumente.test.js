'use strict';
/* Befund FACH-DOKUMENTE-OHNE-DATEI (23.12.2026, HOCH): Im Fach eines Empfängerkreises fehlte jeder Dokument-Datensatz, sobald das Depot einen
   weiteren enthielt, und ein Verweis (Profilfoto, Vollmacht) kam ohne seine Datei an. Gehalten wird: das Fach trägt dieselben Datensätze wie die
   Datei für den Kreis, kein Verweis auf eine Datei reist ohne sein Ziel, und die Übersicht nennt jede geschützte Datei. Die Dateien selbst
   kommen im Fach nur an, wenn der Kreis alle sieht (Nachtrag zu U2-ADR-156 vom 23.12.2026). Alle Angaben sind erfunden. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { changedCore } = require('./helfer/changed-core.js');

const PW = 'Dokumente-Inhaberin-2026!';
const PW_KREIS = 'Dokumente-Kreis-2026!';
const kopie = (o) => JSON.parse(JSON.stringify(o));
const dateiVon = (id) => 'data:application/pdf;base64,' + Buffer.from('INHALT-' + id).toString('base64');
const dokument = (id, bereich, sensibel) => ({ id, beschriftung: 'Dokument ' + id, bereich, mime: 'application/pdf', inhalt: dateiVon(id), sensibel: !!sensibel });
const DATEIEN = ['foto', 'arzt', 'arzt-geschuetzt', 'steuer', 'vollmacht', 'vollmacht-geschuetzt'];

async function depot(opts) {
  const { V } = ladeKern({ ...opts, zusatzBindungen: ['circleProtectedFiles', '_kreisUnterfelderZurueckHTML', 'compartmentLacksFiles'] });
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Ida Inhaberin');
  const d = V.getData();
  d.mappe = [dokument('foto', 'identity'), dokument('arzt', 'health'), dokument('arzt-geschuetzt', 'health', true), dokument('steuer', 'finance'),
    dokument('vollmacht', 'advanceCare'), dokument('vollmacht-geschuetzt', 'advanceCare', true)];
  d.dokumente = [{ id: 'dok-arzt', typ: 'sonstiges', name: 'Arztbrief', sektorId: 'health', mappeRef: { ref: 'arzt', override: null } },
    { id: 'dok-steuer', typ: 'sonstiges', name: 'Steuerbescheid', sektorId: 'finance', mappeRef: { ref: 'steuer', override: null } }];
  d.sektoren.identity = Object.assign({}, d.sektoren.identity, { givenName: 'Ida', profilePhotoCoverPage: { ref: 'foto' } });
  d.sektoren.health = Object.assign({}, d.sektoren.health, { bloodType: 'A+', verweisTest: { ref: 'arzt-geschuetzt' } });
  d.sektoren.advanceCare = { provisionInstruments: [{ id: 'v-offen', instrument: 'enduring-power-of-attorney', attachedDocument: { ref: 'vollmacht' } },
    { id: 'v-zu', instrument: 'living-will', attachedDocument: { ref: 'vollmacht-geschuetzt' } }] };
  V.setData(d);
  return V;
}
async function wege(V, bausteine) {
  const kreis = { id: 'k', name: 'Kreis', bausteine };
  const datei = (await V.empfaengerJweOeffnen((await V.empfaengerDateiErzeugen(kreis, PW_KREIS)).jwe, [PW_KREIS])).inhalt;
  const d = kopie(V.getData()); d.empfaengerkreise = []; V.setData(d);
  await V.empfaengerkreisSetzen({ name: 'Kreis', bausteine });
  await V.empfaengerkreisFachEinrichten(V.empfaengerkreiseListe()[0], PW_KREIS);
  const F = ladeKern().V;
  await F.depotLaden(kopie(await V.depotSerialisierenV4()), PW_KREIS);
  return { datei, fach: F.getData() };
}
const mappe = (o) => Object.fromEntries((o.mappe || []).map((m) => [m.id, m.inhalt]).sort());
const verweise = (o) => { const text = JSON.stringify([o.sektoren, o.dokumente]); return DATEIEN.filter((id) => text.includes('"ref":"' + id + '"')); };

test('[Fach·Dokumente·Klasse] jeder enge Baustein: das Fach trägt dieselben Dokument-Datensätze wie die Datei für den Kreis', async () => {
  const V = await depot();
  const enge = V.empfaengerBausteineAlle().filter((b) => !b.weit).map((b) => b.id), anders = [];
  let mitDatensatz = 0;
  for (const id of enge) {
    const { datei, fach } = await wege(V, [id]);
    const namen = (o) => (o.dokumente || []).map((x) => x.id + ':' + x.name);
    if (namen(datei).length) mitDatensatz++;
    if (JSON.stringify(namen(datei)) !== JSON.stringify(namen(fach))) anders.push(id + ': Datei ' + namen(datei) + ' · Fach ' + namen(fach));
  }
  assert.ok(mitDatensatz >= 2, 'Kontrolle: mehrere Bausteine tragen einen Datensatz');
  assert.deepEqual(anders, []);
});

async function verweiseOhneDatei(V) {
  const ohne = [];
  for (const b of V.empfaengerBausteineAlle().filter((x) => !x.weit)) {
    for (const [weg, inhalt] of Object.entries(await wege(V, [b.id]))) for (const id of verweise(inhalt)) if (!(id in mappe(inhalt))) ohne.push(b.id + '/' + weg + ': ' + id);
  }
  return ohne;
}
test('[Verweis·Ohne-Datei·Klasse] in Datei und Fach steht kein Verweis auf eine Datei, die nicht mitkommt', async () => {
  assert.deepEqual(await verweiseOhneDatei(await depot()), []);
});

test('[Verweis·Ohne-Datei·Rot-Beweis] ohne die Regel am Ausgang findet dieselbe Messung Verweise ohne Datei', async () => {
  const V = await changedCore('if (!istWeit) _dropFileReferences(', 'if (false) _dropFileReferences(', depot);
  assert.ok((await verweiseOhneDatei(V)).some((x) => x.includes('/datei: arzt-geschuetzt')));
});

test('[Fach·Dokumente] eine geschützte Datei kommt in keinem engen Kreis an, und die Übersicht vor dem Export nennt sie', async () => {
  const V = await depot();
  const kreis = { id: 'k', name: 'Kreis', bausteine: ['bereich:health', 'bereich:advanceCare'] };
  assert.ok(!JSON.stringify(await wege(V, kreis.bausteine)).includes(Buffer.from('INHALT-arzt-geschuetzt').toString('base64')));
  const geschuetzt = ['Dokument arzt-geschuetzt', 'Dokument vollmacht-geschuetzt'];
  assert.deepEqual(V.__zusatz.circleProtectedFiles(kreis).sort(), geschuetzt);
  const kasten = V.__zusatz._kreisUnterfelderZurueckHTML(kreis);
  for (const name of geschuetzt) assert.ok(kasten.includes(name), name);
  assert.ok(!kasten.includes('Dokument steuer'), 'eine Datei aus einem Bereich ohne Baustein nennt der Kasten nicht');
});

test('[Rückweg] kommt die Datei des Kreises zur Inhaberin zurück, behält ihr Depot jeden Verweis und jede Datei', async () => {
  const V = await depot();
  const vorher = kopie(V.getData());
  const kreis = { id: 'k', name: 'Kreis', bausteine: ['bereich:identity', 'bereich:health', 'bereich:advanceCare'] };
  const { jwe } = await V.empfaengerDateiErzeugen(kreis, PW_KREIS);
  const zurueck = (await V.empfaengerJweOeffnen(jwe, [PW_KREIS])).inhalt;
  assert.ok(!verweise(zurueck).includes('arzt-geschuetzt') && verweise(vorher).includes('arzt-geschuetzt'), 'Kontrolle: der Datei fehlt ein Verweis');
  V.fassungenZusammenfuehren(V.fassungenVergleichen(zurueck, V.getData()), {});
  assert.deepEqual(verweise(V.getData()), verweise(vorher));
  assert.deepEqual(mappe(V.getData()), mappe(vorher));
  assert.deepEqual(V.getData().sektoren.advanceCare.provisionInstruments.map((z) => z.attachedDocument), vorher.sektoren.advanceCare.provisionInstruments.map((z) => z.attachedDocument));
});

test('[Fach·Dokumente·Alle] sieht der Kreis alle Dateien, kommen sie samt Verweis im Fach an', async () => {
  const V = await depot();
  const d = V.getData();
  d.mappe = d.mappe.filter((m) => m.id === 'foto'); d.dokumente = [];
  delete d.sektoren.health.verweisTest; delete d.sektoren.advanceCare;
  V.setData(d);
  const { fach } = await wege(V, ['bereich:identity']);
  assert.deepEqual(mappe(fach), { foto: dateiVon('foto') });
  assert.deepEqual(fach.sektoren.identity.profilePhotoCoverPage, { ref: 'foto' });
});

test('[Verweis·Ohne-Datei] die Angabe neben dem Verweis bleibt', async () => {
  const { datei, fach } = await wege(await depot(), ['bereich:advanceCare']);
  for (const inhalt of [datei, fach]) assert.deepEqual(inhalt.sektoren.advanceCare.provisionInstruments.map((z) => z.instrument), ['enduring-power-of-attorney', 'living-will']);
});

// Ein Listeneintrag nur aus dem Verweis auf die geschützte Datei (n3): In der Datei für den Kreis fällt der Verweis weg, damit ist nichts übrig, und die
// Zeile fehlt. Das Fach öffnet eine Liste ohne eigene Einheit nur ganz und unverändert, sonst fehlte sie samt n1 und n2. Dort bleibt die Zeile; hinaus
// geht mit ihr nur die Kennung der Datei, nicht ihr Name und nicht ihr Inhalt.
test('[Fach·Ohne eigene Einheit] eine Angabe mit einem Dateiverweis darin steht ganz im Fach, auch wenn die Datei geschützt ist', async () => {
  const V = await depot();
  const d = V.getData();
  d.sektoren.pets = { listeTest: [{ id: 'n1', document: { ref: 'steuer' } }, { id: 'n2', name: 'Eintrag zu', document: { ref: 'arzt-geschuetzt' } }, { id: 'n3', document: { ref: 'arzt-geschuetzt' } }],
    objektTest: { name: 'Objekt offen', anlage: { ref: 'steuer' } }, objektZu: { name: 'Objekt zu', anlage: { ref: 'arzt-geschuetzt' } }, feldTest: { ref: 'arzt-geschuetzt' } };
  V.setData(d);
  const { datei, fach } = await wege(V, ['bereich:pets']);
  for (const [weg, inhalt] of Object.entries({ datei, fach })) {
    const pets = inhalt.sektoren.pets;
    assert.deepEqual((pets.listeTest || []).map((z) => z.id), weg === 'fach' ? ['n1', 'n2', 'n3'] : ['n1', 'n2'], weg);
    assert.deepEqual([pets.objektTest, pets.objektZu].map((o) => o && o.name), ['Objekt offen', 'Objekt zu'], weg);
    assert.ok(!('feldTest' in pets), weg + ': ein Feld, das selbst der Verweis ist, fällt weg');
    for (const geheim of ['Dokument arzt-geschuetzt', dateiVon('arzt-geschuetzt')]) assert.ok(!JSON.stringify(inhalt).includes(geheim), weg + ': Name und Inhalt der geschützten Datei');
  }
  assert.deepEqual(kopie(fach.sektoren.pets.listeTest[2]), { id: 'n3', document: { ref: 'arzt-geschuetzt' } }, 'im Fach trägt die Zeile nur ihre Kennung und die der Datei');
  assert.deepEqual(verweise(datei), ['steuer'], 'in der Datei steht der Verweis auf die geschützte nicht');
});

test('[Fach·Hinweis·Klasse] der Hinweis steht genau dann, wenn das Fach eine Datei nicht öffnet, die in der Datei für den Kreis steht', async () => {
  const V = await depot(), anders = [];
  let ja = 0, nein = 0;
  for (const b of V.empfaengerBausteineAlle()) {
    const { datei, fach } = await wege(V, [b.id]);
    const fehlt = Object.keys(mappe(datei)).some((id) => !(id in mappe(fach)));
    if (fehlt) ja++; else nein++;
    if (V.__zusatz.compartmentLacksFiles({ id: 'k', name: 'Kreis', bausteine: [b.id] }) !== fehlt) anders.push(b.id);
  }
  assert.ok(ja >= 4 && nein >= 2, 'Kontrolle: beide Fälle kommen vor');
  assert.deepEqual(anders, []);
});
