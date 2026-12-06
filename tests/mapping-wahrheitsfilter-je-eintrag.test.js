'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Wahrheits-Filter je Eintrag am Mapping-Weg (05.12.2026, U2-ADR-030 Nachtrag)
   ────────────────────────────────────────────────────────────────────────
   `baueAusMapping` prüfte bei einer Liste nur den jüngsten Stempel des Felds. Kam nach einer Zeile aus einem geprüften Nachweis
   eine eigene Zeile, ging die ganze Liste in die Selbstauskunft, die geprüfte Zeile eingeschlossen. Gehalten wird:
   · eine Zeile mit eigenem Stempel `verifiziert: true` bleibt draußen, gemeldet mit ihrer Kennung; die übrigen gehen hinaus;
   · das gilt für den Textweg (auch `alsListe` eines Formatmoduls) und für Zeilen mit `ausRohwert`;
   · ist jede Zeile geprüft, entfällt das Ziel;
   · ohne geprüfte Zeile und mit `ohneWahrheitsFilter` bleibt die Ausgabe wie bisher (Positivkontrolle).
   ROT-BEWEIS: ohne den Filter je Eintrag steht „Frau Beispiel“ in jeder Ausgabe unten. Die Angaben sind erfunden.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const ZEILEN = [
  { id: 'zeile-geprueft', authority: 'Finanzamt Mitte', contactPerson: 'Frau Beispiel', deadline: '2027-03-01' },
  { id: 'zeile-eigen', authority: 'Bürgeramt', contactPerson: 'Herr Muster', deadline: '2027-04-15' },
];
const JSON_MODUL = { modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'faelle-als-liste', richtung: 'export',
  sektor: 'administration', label: 'Fälle als Liste',
  zuordnung: [{ feld: 'ongoingAdministrativeCases', ziel: 'faelle', alsListe: true }] };
const MAPPING_TEXT = [{ feld: 'ongoingAdministrativeCases', ziel: 'faelle' }];
const MAPPING_ROH = [{ feld: 'ongoingAdministrativeCases', ziel: 'personen', ausRohwert: true,
  transform: (roh) => (Array.isArray(roh) ? roh.map((r) => r.contactPerson) : undefined) }];

// stempel: je Zeile der eigene Stempel, in dieser Reihenfolge; der letzte ist der jüngste des Felds.
async function kern(stempel, module) {
  const { V } = ladeKern();
  await V.depotAnlegen('wahrheitsfilter-je-eintrag-2026');
  const d = V.getData();
  d.sektoren.administration = Object.assign({}, d.sektoren.administration, { ongoingAdministrativeCases: ZEILEN.map((z) => Object.assign({}, z)) });
  d.urheberschaft = Object.assign({}, d.urheberschaft, { administration: { ongoingAdministrativeCases: stempel } });
  if (module) d.formatModule = (Array.isArray(d.formatModule) ? d.formatModule : []).concat(module);
  V.setData(d);
  return V;
}
const GEMISCHT = [{ eintragId: 'zeile-geprueft', verifiziert: true }, { eintragId: 'zeile-eigen' }];

test('[Mapping·je Eintrag·Rot-Beweis] Textweg: die geprüfte Zeile bleibt draußen, auch wenn nach ihr eine eigene kam', async () => {
  const V = await kern(GEMISCHT);
  const opt = { _zurueck: [] };
  const out = V.baueAusMapping('administration', MAPPING_TEXT, opt);
  assert.ok(typeof out.faelle === 'string' && out.faelle, 'die eigene Zeile geht hinaus');
  assert.match(out.faelle, /Herr Muster/);
  assert.ok(!/Frau Beispiel/.test(out.faelle), 'die Zeile aus dem geprüften Nachweis geht nicht in die Selbstauskunft');
  assert.deepEqual(opt._zurueck, [{ feld: 'ongoingAdministrativeCases', ziel: 'faelle', eintragId: 'zeile-geprueft' }]);
});

test('[Mapping·je Eintrag·Rot-Beweis] ausRohwert: die Abbildung bekommt nur die übrigen Zeilen', async () => {
  const V = await kern(GEMISCHT);
  const opt = { _zurueck: [] };
  assert.deepEqual(V.baueAusMapping('administration', MAPPING_ROH, opt), { personen: ['Herr Muster'] });
  assert.deepEqual(opt._zurueck, [{ feld: 'ongoingAdministrativeCases', ziel: 'personen', eintragId: 'zeile-geprueft' }]);
});

test('[Mapping·je Eintrag·Rot-Beweis] Formatmodul mit alsListe: die Datei trägt die geprüfte Zeile nicht', async () => {
  const V = await kern(GEMISCHT, [JSON_MODUL]);
  const k = V.exportFormatFuerId('faelle-als-liste');
  assert.ok(k, 'Kanal entsteht');
  const opt = { _zurueck: [] };
  const text = k.baue(opt);
  assert.match(text, /Herr Muster/);
  assert.ok(!/Frau Beispiel/.test(text), 'die Zeile aus dem geprüften Nachweis geht nicht in die Datei');
  assert.deepEqual(opt._zurueck.filter((e) => e.eintragId), [{ feld: 'ongoingAdministrativeCases', ziel: 'faelle', eintragId: 'zeile-geprueft' }]);
});

test('[Mapping·je Eintrag] ist jede Zeile geprüft, entfällt das Ziel', async () => {
  // Der jüngste Stempel des Felds ist ein eigener ohne Kennung; erst die Stempel je Zeile halten beide zurück.
  const V = await kern([{ eintragId: 'zeile-geprueft', verifiziert: true }, { eintragId: 'zeile-eigen', verifiziert: true }, {}]);
  const opt = { _zurueck: [] };
  assert.deepEqual(V.baueAusMapping('administration', MAPPING_TEXT.concat(MAPPING_ROH), opt), {});
  assert.equal(opt._zurueck.length, 4, 'beide Zeilen je Ziel gemeldet: ' + JSON.stringify(opt._zurueck));
});

test('[Mapping·je Eintrag·Positivkontrolle] ohne geprüfte Zeile und mit ohneWahrheitsFilter bleibt alles drin', async () => {
  const ohne = await kern([{ eintragId: 'zeile-geprueft' }, { eintragId: 'zeile-eigen' }]);
  const a = { _zurueck: [] };
  assert.deepEqual(ohne.baueAusMapping('administration', MAPPING_ROH, a), { personen: ['Frau Beispiel', 'Herr Muster'] });
  assert.deepEqual(a._zurueck, []);
  const mit = await kern(GEMISCHT);
  const b = { _zurueck: [], ohneWahrheitsFilter: true };
  assert.deepEqual(mit.baueAusMapping('administration', MAPPING_ROH, b), { personen: ['Frau Beispiel', 'Herr Muster'] });
  assert.match(mit.baueAusMapping('administration', MAPPING_TEXT, b).faelle, /Frau Beispiel/);
  assert.deepEqual(b._zurueck, []);
});
