'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Eine Kennung je Wiederholung (U2-ADR-465, Nachtrag 02.12.2026)
   ────────────────────────────────────────────────────────────────────────
   Fachschemas verlangen je wiederholtem Element eine eigene Kennung (etwa ein xs:ID je Bankverbindung); dieselbe Kennung zweimal
   macht die Datei ungültig. Die Ableitung `uuid` gibt an einem Ziel mit `[*]` je Wiederholung einen eigenen Wert. Gehalten wird:
   · zwei Wiederholungen tragen zwei verschiedene Kennungen mit dem Präfix, ein fester Wert an `[*]` bleibt in jeder gleich;
   · innerhalb eines Erzeugens bleibt die Kennung je Wiederholung stabil (Vorlauf und Datei tragen dieselbe);
   · ohne `[*]` bleibt es bei einem Wert je Präfix (Rot-Beweis: so stünde dieselbe Kennung zweimal).
   Die Angaben sind erfunden.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

function modul() {
  return {
    modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'probe-uuid-je-wiederholung', richtung: 'export', schreiber: 'xml@1',
    sektor: 'identity', label: 'Probe Kennung je Wiederholung', wurzel: 'antrag',
    zuordnung: [
      { feld: 'familyName', ziel: 'person.name' },
      { feld: 'liste:formerNames:*:name', ziel: 'vorname[*].wert' },
      { abgeleitet: { regel: 'uuid', praefix: 'v-' }, ziel: 'vorname[*].@id' },
      { fest: '1.0', ziel: 'vorname[*].@fassung' },
      { abgeleitet: { regel: 'uuid', praefix: 'd-' }, ziel: 'kopf.@id' },
      { abgeleitet: { regel: 'uuid', praefix: 'd-' }, ziel: 'kopf.@bezug' },
    ],
  };
}
async function depot() {
  const { V } = ladeKern();
  V.setData(V.leeresDepot());
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Probe');
  V.betreteApp();
  V.sektorFeldSetzen('identity', 'familyName', 'Muster');
  V.listenEintragHinzufuegen('identity', 'formerNames', { name: 'Erika Alt', reason: 'sonstiges' });
  V.listenEintragHinzufuegen('identity', 'formerNames', { name: 'Erika Älter', reason: 'sonstiges' });
  return V;
}
const ids = (xml) => Array.from(xml.matchAll(/<vorname id="([^"]+)" fassung="1\.0">/g)).map((m) => m[1]);

test('[Format·uuid je Wiederholung] zwei Wiederholungen tragen zwei verschiedene Kennungen; der feste Wert bleibt gleich', async () => {
  const V = await depot();
  const kanal = V.formatModulZuExportKanal(modul());
  assert.ok(kanal, 'das Modul ergibt einen Kanal');
  const xml = kanal.baue({ sensibel: true, _antragGruende: [], _unabgebildet: [] });
  const v = ids(xml);
  assert.equal(v.length, 2, xml);
  assert.notEqual(v[0], v[1]);
  for (const id of v) assert.match(id, /^v-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test('[Format·uuid je Wiederholung] innerhalb eines Erzeugens stabil: Vorlauf und Datei tragen dieselben Kennungen', async () => {
  const V = await depot();
  const kanal = V.formatModulZuExportKanal(modul());
  const o = { sensibel: true, _antragGruende: [], _unabgebildet: [] };
  const eins = ids(kanal.baue(o));
  const zwei = ids(kanal.baue(Object.assign({}, { _uuids: o._uuids, sensibel: true, _antragGruende: [], _unabgebildet: [] })));
  assert.equal(eins.length, 2, 'Vorbedingung: zwei Wiederholungen');
  assert.deepEqual(zwei, eins);
});

test('[Format·uuid je Wiederholung·Rot-Beweis] ohne `[*]` bleibt es bei einem Wert je Präfix', async () => {
  const V = await depot();
  const xml = V.formatModulZuExportKanal(modul()).baue({ sensibel: true, _antragGruende: [], _unabgebildet: [] });
  const m = /<kopf id="([^"]+)" bezug="([^"]+)"/.exec(xml);
  assert.ok(m, xml);
  assert.equal(m[1], m[2], 'gleiches Präfix ohne Wiederholung: derselbe Wert');
});
