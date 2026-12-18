'use strict';
/* K1 Geräte-Import: ein ZIP lesen (zipVerzeichnisLesen, zipEintragLesen im Kern). Gegenstand ist ein erfundener Apple-Health-Export
   aus tools/geraete-export-synthetisch.js (fester Seed). Geprüft wird, dass der Export ohne Verlust ankommt — gepackt, ungepackt,
   in der ZIP64-Form und in Stücken —, und dass jede bekannte Gefahr eines ZIP einen benannten Grund ergibt, ohne Wurf. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const G = require(path.join(__dirname, '..', 'tools', 'geraete-export-synthetisch.js'));

const { V } = ladeKern();
const NAME = 'apple_health_export/export.xml';

// Stellen im gebauten ZIP (ohne ZIP64): Ende des Verzeichnisses und erster Verzeichniseintrag.
const cdOffset = (zip) => zip.readUInt32LE(zip.length - 22 + 16);
const kopie = (zip) => Buffer.from(zip);

test('[ZIP·Rundlauf] der gepackte Export kommt Byte für Byte an, Name und Größen stimmen', async () => {
  const { zip, xml } = G.appleExportZip({ tage: 7, seed: 1 });
  const v = V.zipVerzeichnisLesen(new Uint8Array(zip));
  assert.equal(v.grund, null);
  assert.equal(v.eintraege.length, 1);
  const e = v.eintraege[0];
  assert.equal(e.name, NAME);
  assert.equal(e.methode, 8);
  assert.equal(e.entpackt, xml.length);
  assert.ok(e.komprimiert < xml.length, 'gepackt');
  const r = await V.zipEintragLesen(new Uint8Array(zip), e);
  assert.equal(r.grund, null);
  assert.equal(Buffer.compare(Buffer.from(r.bytes), xml), 0, 'export.xml byte-gleich');
});

test('[ZIP·Rundlauf] ungepackt (stored) und in der ZIP64-Form kommt derselbe Export an', async () => {
  const { xml } = G.appleExportZip({ tage: 2, seed: 3 });
  for (const opt of [{ stored: true }, { zip64: true }, { stored: true, zip64: true }]) {
    const { zip } = G.appleExportZip(Object.assign({ tage: 2, seed: 3 }, opt));
    const v = V.zipVerzeichnisLesen(zip);
    assert.equal(v.grund, null, JSON.stringify(opt));
    assert.equal(v.eintraege[0].methode, opt.stored ? 0 : 8);
    assert.equal(v.eintraege[0].entpackt, xml.length, JSON.stringify(opt));
    const r = await V.zipEintragLesen(zip, v.eintraege[0]);
    assert.equal(r.grund, null, JSON.stringify(opt));
    assert.equal(Buffer.compare(Buffer.from(r.bytes), xml), 0, JSON.stringify(opt));
  }
});

test('[ZIP·Strom] mit jeStueck kommt der Export in Stücken, zusammen byte-gleich; die ganze Datei entsteht nie als ein Stück', async () => {
  const { zip, xml } = G.appleExportZip({ tage: 7, seed: 1 });
  for (const stored of [false, true]) {
    const z = stored ? G.appleExportZip({ tage: 7, seed: 1, stored: true }).zip : zip;
    const e = V.zipVerzeichnisLesen(z).eintraege[0];
    const stuecke = [];
    const r = await V.zipEintragLesen(z, e, { jeStueck: (s) => { stuecke.push(Buffer.from(s)); } });
    assert.equal(r.grund, null);
    assert.equal(r.bytes, null, 'im Strom sammelt der Leser nichts');
    assert.equal(r.laenge, xml.length);
    assert.ok(stuecke.length > 1, 'mehr als ein Stück');
    assert.ok(Math.max(...stuecke.map((s) => s.length)) < xml.length, 'kein Stück ist die ganze Datei');
    assert.equal(Buffer.compare(Buffer.concat(stuecke), xml), 0);
  }
  // jeStueck kann abbrechen: dann kommt kein Grund und keine Prüfsumme, nur das Abbrechen.
  const e = V.zipVerzeichnisLesen(zip).eintraege[0];
  let n = 0;
  const halt = await V.zipEintragLesen(zip, e, { jeStueck: () => (++n < 2) });
  assert.equal(halt.grund, null);
  assert.equal(halt.abgebrochen, true);
});

test('[ZIP·Erzeuger] gleicher Seed ergibt dieselben Bytes, ein anderer Seed andere', () => {
  const a = G.appleExportZip({ tage: 3, seed: 7 }).zip;
  const b = G.appleExportZip({ tage: 3, seed: 7 }).zip;
  const c = G.appleExportZip({ tage: 3, seed: 8 }).zip;
  assert.equal(Buffer.compare(a, b), 0);
  assert.notEqual(Buffer.compare(a, c), 0);
  const { text, records } = G.exportXml({ tage: 1, seed: 1 });
  assert.match(text, /^<\?xml[^>]*>\n<HealthData /);
  for (const typ of ['HKQuantityTypeIdentifierHeartRate', 'HKQuantityTypeIdentifierStepCount', 'HKQuantityTypeIdentifierBodyMass',
    'HKQuantityTypeIdentifierOxygenSaturation', 'HKQuantityTypeIdentifierRespiratoryRate', 'HKQuantityTypeIdentifierActiveEnergyBurned',
    'HKQuantityTypeIdentifierBloodPressureSystolic', 'HKQuantityTypeIdentifierBloodPressureDiastolic', 'HKCategoryTypeIdentifierSleepAnalysis']) {
    assert.ok(records.some((r) => r.type === typ), typ + ' kommt im Export vor');
  }
  assert.match(text, /<Correlation type="HKCorrelationTypeIdentifierBloodPressure"/);
});

test('[ZIP·Rot-Beweis·Bombe] mehr Entpacktes als angegeben oder als die Grenze des Aufrufers bricht mit zip-zu-gross ab', async () => {
  const { zip } = G.appleExportZip({ tage: 1, seed: 1 });
  // Das Verzeichnis behauptet 1000 Bytes; der Strom liefert weit mehr.
  const z = kopie(zip);
  z.writeUInt32LE(1000, cdOffset(z) + 24);
  const e = V.zipVerzeichnisLesen(z).eintraege[0];
  assert.equal(e.entpackt, 1000);
  assert.equal((await V.zipEintragLesen(z, e)).grund, 'zip-zu-gross');
  // Ungepackt dasselbe.
  const s = kopie(G.appleExportZip({ tage: 1, seed: 1, stored: true }).zip);
  s.writeUInt32LE(1000, cdOffset(s) + 24);
  assert.equal((await V.zipEintragLesen(s, V.zipVerzeichnisLesen(s).eintraege[0])).grund, 'zip-zu-gross');
  // Die Grenze des Aufrufers senkt, hebt aber nie über ZIP_GRENZEN.
  const echt = V.zipVerzeichnisLesen(zip).eintraege[0];
  assert.equal((await V.zipEintragLesen(zip, echt, { max: 1000 })).grund, 'zip-zu-gross');
  const riesig = Object.assign({}, echt, { entpackt: V.ZIP_GRENZEN.eintragBytes + 1 });
  assert.equal((await V.zipEintragLesen(zip, riesig, { max: Number.MAX_SAFE_INTEGER })).grund, 'zip-zu-gross');
});

test('[ZIP·Rot-Beweis·Pfad] ein Name mit .., absolut, mit \\ oder : wird nicht gelesen', async () => {
  for (const name of ['../export.xml', 'a/../../export.xml', '/etc/export.xml', 'a\\export.xml', 'C:/export.xml']) {
    const zip = G.zipBauen([{ name, daten: Buffer.from('<HealthData/>') }]);
    const v = V.zipVerzeichnisLesen(zip);
    assert.equal(v.grund, null, name);
    assert.equal(v.eintraege[0].abgewiesen, 'zip-pfad', name);
    assert.equal((await V.zipEintragLesen(zip, v.eintraege[0])).grund, 'zip-pfad', name);
  }
  // Gegenprobe: ein gewöhnlicher Unterordner ist kein Pfadfehler.
  assert.equal(V.zipVerzeichnisLesen(G.zipBauen([{ name: 'apple_health_export/export.xml', daten: Buffer.from('x') }])).eintraege[0].abgewiesen, null);
});

test('[ZIP·Rot-Beweis·Verschlüsselt und Methode] ein verschlüsselter Eintrag und eine fremde Methode werden benannt abgewiesen', async () => {
  const zip = G.zipBauen([{ name: 'export.xml', daten: Buffer.from('<HealthData/>') }]);
  const verschl = kopie(zip);
  verschl.writeUInt16LE(verschl.readUInt16LE(cdOffset(verschl) + 8) | 1, cdOffset(verschl) + 8);
  const e1 = V.zipVerzeichnisLesen(verschl).eintraege[0];
  assert.equal(e1.abgewiesen, 'zip-verschluesselt');
  assert.equal((await V.zipEintragLesen(verschl, e1)).grund, 'zip-verschluesselt');
  const methode = kopie(zip);
  methode.writeUInt16LE(12, cdOffset(methode) + 10);   // bzip2
  assert.equal(V.zipVerzeichnisLesen(methode).eintraege[0].abgewiesen, 'zip-methode');
});

test('[ZIP·Rot-Beweis·Überlappung] zwei Einträge auf denselben Daten ergeben zip-ueberlappend', () => {
  const zip = G.zipBauen([{ name: 'a.xml', daten: Buffer.from('<a/>') }, { name: 'b.xml', daten: Buffer.from('<b/>') }]);
  assert.equal(V.zipVerzeichnisLesen(zip).grund, null);
  const z = kopie(zip);
  // Den lokalen Versatz des zweiten Verzeichniseintrags auf den ersten setzen.
  const zweiter = cdOffset(z) + 46 + z.readUInt16LE(cdOffset(z) + 28) + z.readUInt16LE(cdOffset(z) + 30) + z.readUInt16LE(cdOffset(z) + 32);
  z.writeUInt32LE(0, zweiter + 42);
  const v = V.zipVerzeichnisLesen(z);
  assert.equal(v.grund, 'zip-ueberlappend');
  assert.deepEqual(v.eintraege, []);
});

test('[ZIP·Rot-Beweis·Prüfsumme und Strom] eine falsche CRC und ein zerstörter Deflate-Strom werden benannt', async () => {
  const { zip } = G.appleExportZip({ tage: 1, seed: 1 });
  const crc = kopie(zip);
  crc.writeUInt32LE((crc.readUInt32LE(cdOffset(crc) + 16) ^ 1) >>> 0, cdOffset(crc) + 16);
  assert.equal((await V.zipEintragLesen(crc, V.zipVerzeichnisLesen(crc).eintraege[0])).grund, 'zip-pruefsumme');
  const kaputt = kopie(zip);
  const e = V.zipVerzeichnisLesen(kaputt).eintraege[0];
  kaputt.fill(0xFF, e.daten + 10, e.daten + 200);
  assert.ok(['zip-unlesbar', 'zip-pruefsumme', 'zip-zu-gross'].includes((await V.zipEintragLesen(kaputt, e)).grund));
});

test('[ZIP·Rot-Beweis·Kein ZIP] abgeschnitten, fremd, leer, zu viele Einträge: ein Grund, nie ein Wurf', async () => {
  const { zip } = G.appleExportZip({ tage: 1, seed: 1 });
  assert.equal(V.zipVerzeichnisLesen(zip.subarray(0, zip.length - 30)).grund, 'kein-zip');
  assert.equal(V.zipVerzeichnisLesen(Buffer.from('<HealthData/>')).grund, 'kein-zip');
  assert.equal(V.zipVerzeichnisLesen(new Uint8Array(0)).grund, 'kein-zip');
  assert.equal(V.zipVerzeichnisLesen(null).grund, 'kein-zip');
  assert.equal(V.zipVerzeichnisLesen('kein zip').grund, 'kein-zip');
  // Das Ende ist da, der Anfang fehlt: das Verzeichnis zeigt aus der Datei hinaus.
  const ohneAnfang = Buffer.concat([Buffer.alloc(0), zip.subarray(1000)]);
  assert.ok(['zip-verzeichnis-kaputt', 'zip-ueberlappend'].includes(V.zipVerzeichnisLesen(ohneAnfang).grund));
  assert.equal(V.zipVerzeichnisLesen(zip, { eintraege: 0 }).grund, 'zip-zu-viele-eintraege');
  // Zufällige Bytes mit einer EOCD-Kennung am Ende: kein Wurf.
  const zufall = Buffer.alloc(4096, 7);
  zufall.writeUInt32LE(0x06054b50, zufall.length - 22);
  zufall.writeUInt16LE(3, zufall.length - 22 + 10);
  zufall.writeUInt32LE(4000, zufall.length - 22 + 12);
  assert.doesNotThrow(() => V.zipVerzeichnisLesen(zufall));
  assert.ok(V.zipVerzeichnisLesen(zufall).grund);
  assert.equal((await V.zipEintragLesen(zip, null)).grund, 'zip-verzeichnis-kaputt');
});
