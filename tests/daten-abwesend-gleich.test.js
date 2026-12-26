'use strict';
/* DATEN ABWESEND AN EINER QUELLE (14.12.2026, Wagen Impfpass 113). Zwei Ausgabestellen schrieben das dataAbsentReason-Objekt
   wörtlich aus, obwohl `_datenAbwesend()` es liefert: die offene Fassung einer Codierung im IPS-Bündel (`coding._version`) und
   die unbekannte Autorschaft der KBV-PKA-Composition (`author`). Die erste ruft jetzt die Funktion; die zweite steht seit 23.12.2026 in der
   Vorlage des Format-Moduls und nimmt dieselbe Adresse aus der Zeile `fhir`. Diese Probe lädt den Kern
   zweimal, einmal wie er ist und einmal mit den beiden alten Schreibweisen zurückgesetzt, und vergleicht die Ausgaben beider
   Wege byte-gleich (nach Ersetzen der zufälligen UUIDs in Reihenfolge und der Uhrzeiten des Laufs). Rot-Beweis: eine Kopie mit anderem valueCode an
   einer der beiden Stellen weicht ab. Personen und Nummern sind erfunden. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { vorsorgeDepotAnlegen } = require('../tools/lib/ips-vorsorge-beispiel.js');
const { kvnr } = require('../tools/isik-validieren.js');
const { kernMitBibliotheken } = require('../tools/lib/bibliotheken-einsetzen.js');

const DAR = 'http://hl7.org/fhir/StructureDefinition/data-absent-reason';
const JETZT = '2026-10-02T12:00:00Z';
const ALT_VERSION = "{ _version: { extension: [{ url: '" + DAR + "', valueCode: '@' }] } }";
const ALT_AUTOR = '"author":[{"extension":[{"url":"' + DAR + '","valueCode":"@"}]}]';
const NEU_VERSION = '{ _version: fhir.absent() }';
const NEU_AUTOR = '"author":[{"extension":[{"url":"{{fhir.systeme.angabeFehlt}}","valueCode":"unknown"}]}]';

// Die Kopien des Kerns liegen in Wegwerf-Ordnern; sie werden nach den Proben geräumt.
const ORDNER = [];
after(() => { for (const d of ORDNER) fs.rmSync(d, { recursive: true, force: true }); });

function kopie(versionCode, autorCode) {
  const html = kernMitBibliotheken(ladeKern({ backen: true }).html);   // mit den Dateien aus formats/ (erste Stelle) und den Format-Modulen (zweite Stelle)
  assert.equal(html.split(NEU_VERSION).length, 2, 'Vorbedingung: genau eine Stelle _version über absent()');
  assert.equal(html.split(NEU_AUTOR).length, 2, 'Vorbedingung: genau eine Stelle author mit der Adresse aus der Zeile fhir');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'daten-abwesend-'));
  ORDNER.push(dir);
  const datei = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(datei, html.replace(NEU_VERSION, ALT_VERSION.replace('@', versionCode)).replace(NEU_AUTOR, ALT_AUTOR.replace('@', autorCode)));
  return datei;
}

function ohneZufall(obj) {
  const ids = new Map();
  return JSON.stringify(obj).replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, (u) => { if (!ids.has(u)) ids.set(u, '#' + ids.size); return ids.get(u); })
    .replace(/\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z/g, '#zeit');
}

async function ausgaben(htmlPfad) {
  const { V } = htmlPfad ? ladeKern({ htmlPfad }) : ladeKern({ backen: true });
  await vorsorgeDepotAnlegen(V);
  V.sektorFeldSetzen('health', 'insuranceNumber', kvnr('A', '12345678'));
  V.sektorFeldSetzen('identity', 'gender', 'w');
  Object.assign(V.getData().sektoren.advanceCare.provisionInstruments[0],
    { storageStreet: 'Rennweg', storageHouseNumber: '35', storagePostalCode: '56626', storageCity: 'Andernach' });
  // ein Altwert ohne Fassung in einem System mit Versionspflicht: die Fassung steht als offen da
  const liste = V.CODE_LISTEN.icd10;
  assert.ok(liste && liste.codingVersion, 'Vorbedingung: ICD-10-GM verlangt eine Fassung');
  const feld = { id: 'chronicConditionsDiagnoses' };
  assert.ok(/"id":"chronicConditionsDiagnoses"[^{}]*"codeListe":"icd10"/.test(JSON.stringify(V.bereicheAlle())),
    'Vorbedingung: das Feld Erkrankungen trägt die Liste ICD-10-GM');
  V.sektorFeldSetzen('health', feld.id, [{ text: 'Altwert', code: { system: liste.uri, code: 'I10.90' } }]);
  const ips = await V.fhirIpsBundle(JETZT, { sensibel: true });
  const pka = V.formatDocuments('kbv-pka', JETZT, { sensibel: true }).bundles;
  return { ips, pka };
}

function darZaehlen(obj) {
  let n = 0;
  const gehe = (o) => { if (!o || typeof o !== 'object') return; if (o.url === DAR && o.valueCode === 'unknown') n++; for (const v of Object.values(o)) gehe(v); };
  gehe(obj);
  return n;
}

test('[Daten abwesend·eine Quelle] IPS und KBV-PKA sind vor und nach der Ersetzung byte-gleich, dataAbsentReason an beiden Stellen', async () => {
  const jetzt = await ausgaben();
  const vorher = await ausgaben(kopie('unknown', 'unknown'));
  const version = JSON.stringify(jetzt.ips).match(/"_version":\{"extension":\[\{"url":"[^"]+","valueCode":"unknown"\}\]\}/);
  assert.ok(version, 'die offene Fassung der Codierung trägt dataAbsentReason im IPS-Bündel');
  assert.ok(jetzt.pka.length > 0, 'Vorbedingung: ein KBV-PKA-Bündel entsteht');
  const comp = jetzt.pka[0].entry.map((e) => e.resource).find((r) => r.resourceType === 'Composition');
  assert.deepEqual(comp.author, [{ extension: [{ url: DAR, valueCode: 'unknown' }] }], 'die Autorschaft der Composition trägt dataAbsentReason');
  assert.ok(darZaehlen(jetzt.ips) > 0 && darZaehlen(jetzt.pka) > 0);
  assert.equal(ohneZufall(jetzt.ips), ohneZufall(vorher.ips), 'IPS-Bündel byte-gleich');
  assert.equal(ohneZufall(jetzt.pka), ohneZufall(vorher.pka), 'KBV-PKA-Bündel byte-gleich');
});

test('[Daten abwesend·eine Quelle·Rot-Beweis] ein anderer valueCode an einer der Stellen weicht ab', async () => {
  const jetzt = await ausgaben();
  assert.notEqual(ohneZufall(jetzt.ips), ohneZufall((await ausgaben(kopie('asked-unknown', 'unknown'))).ips), 'Codierung');
  assert.notEqual(ohneZufall(jetzt.pka), ohneZufall((await ausgaben(kopie('unknown', 'asked-unknown'))).pka), 'Autorschaft');
});
