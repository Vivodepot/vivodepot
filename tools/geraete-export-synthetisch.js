#!/usr/bin/env node
'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   geraete-export-synthetisch — ein erfundener Geräte-Export für die Proben des Geräte-Imports
   ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────
   Baut einen Export im Aufbau, den Apple Health für „Alle Gesundheitsdaten exportieren“ schreibt: eine Datei export.xml mit
   der Wurzel HealthData und je Messpunkt einem Record (type, sourceName, device, unit, startDate, endDate, value), Blutdruck als
   Correlation mit zwei Records, Schlaf als Kategorie. Dazu das ZIP darum (apple_health_export/export.xml), wahlweise
   gepackt (deflate) oder ungepackt (stored), wahlweise in der ZIP64-Form.

   Alle Werte sind erfunden und hängen nur vom Seed ab: gleicher Seed, gleiche Tage → gleiche Bytes. Es gibt keine Person und
   kein echtes Gerät dahinter. Die Häufigkeiten je Tag sind eine Annahme (Uhr alle 5 Minuten usw.), keine Messung.

   Aufruf:
     node tools/geraete-export-synthetisch.js [--tage N] [--seed S] [--start JJJJ-MM-TT] [--stored] [--zip64] --aus <ordner>
   Ohne --aus schreibt das Werkzeug nichts und nennt nur Records und Bytes (7 Tage, Seed 1).
   Probe: tests/format-leser-zip.test.js.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

// Ein kleiner, fester Zufall (mulberry32): dieselbe Folge auf jeder Maschine.
function zufall(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const QUELLE_UHR = 'Uhr der Beispielperson';
const GERAET_UHR = '&lt;&lt;HKDevice: 0x0&gt;, name:Beispieluhr, manufacturer:Beispielhersteller, model:Uhr, hardware:Uhr1,1, software:1.0&gt;';
const QUELLE_WAAGE = 'Beispielwaage';
const QUELLE_MANSCHETTE = 'Beispielmanschette';

// Je Messgröße: Apples Typkennung, Einheit, Anzahl je Tag und ein Wertebereich.
const REIHEN = Object.freeze([
  { typ: 'HKQuantityTypeIdentifierHeartRate', einheit: 'count/min', jeTag: 288, min: 52, max: 128, stellen: 0, quelle: QUELLE_UHR },
  { typ: 'HKQuantityTypeIdentifierStepCount', einheit: 'count', jeTag: 120, min: 0, max: 400, stellen: 0, quelle: QUELLE_UHR },
  { typ: 'HKQuantityTypeIdentifierActiveEnergyBurned', einheit: 'kcal', jeTag: 96, min: 0.1, max: 9, stellen: 3, quelle: QUELLE_UHR },
  { typ: 'HKQuantityTypeIdentifierOxygenSaturation', einheit: '%', jeTag: 24, min: 0.93, max: 1, stellen: 2, quelle: QUELLE_UHR },
  { typ: 'HKQuantityTypeIdentifierRespiratoryRate', einheit: 'count/min', jeTag: 30, min: 11, max: 19, stellen: 1, quelle: QUELLE_UHR },
  { typ: 'HKQuantityTypeIdentifierBodyMass', einheit: 'kg', jeTag: 1, min: 70, max: 74, stellen: 1, quelle: QUELLE_WAAGE },
]);

const zwei = (n) => String(n).padStart(2, '0');
function zeit(ms) {
  const d = new Date(ms);
  return d.getUTCFullYear() + '-' + zwei(d.getUTCMonth() + 1) + '-' + zwei(d.getUTCDate()) + ' ' + zwei(d.getUTCHours()) + ':' +
    zwei(d.getUTCMinutes()) + ':' + zwei(d.getUTCSeconds()) + ' +0000';
}

/* Der Export als Text. Gibt auch die erwarteten Records zurück (für die Gegenprobe der Leser): je Record type, value, startDate. */
function exportXml(opt) {
  const o = Object.assign({ tage: 7, seed: 1, start: '2026-01-01' }, opt || {});
  const z = zufall(o.seed);
  const beginn = Date.parse(o.start + 'T00:00:00Z');
  const tagMs = 24 * 3600 * 1000;
  const zeilen = [];
  const records = [];
  zeilen.push('<?xml version="1.0" encoding="UTF-8"?>');
  zeilen.push('<HealthData locale="de_DE">');
  zeilen.push(' <ExportDate value="' + zeit(beginn + o.tage * tagMs) + '"/>');
  zeilen.push(' <Me HKCharacteristicTypeIdentifierBiologicalSex="HKBiologicalSexNotSet"/>');
  const record = (r, wert, von, bis, einrueck) => {
    const w = wert.toFixed(r.stellen);
    records.push({ type: r.typ, value: w, startDate: zeit(von) });
    const geraet = r.quelle === QUELLE_UHR ? ' device="' + GERAET_UHR + '"' : '';
    return einrueck + '<Record type="' + r.typ + '" sourceName="' + r.quelle + '" sourceVersion="1.0"' + geraet + ' unit="' + r.einheit +
      '" creationDate="' + zeit(bis) + '" startDate="' + zeit(von) + '" endDate="' + zeit(bis) + '" value="' + w + '"/>';
  };
  for (let t = 0; t < o.tage; t++) {
    const tag = beginn + t * tagMs;
    for (const r of REIHEN) {
      const schritt = Math.floor(tagMs / r.jeTag);
      for (let i = 0; i < r.jeTag; i++) {
        const von = tag + i * schritt + (r.jeTag === 1 ? 7 * 3600 * 1000 : 0);
        zeilen.push(record(r, r.min + z() * (r.max - r.min), von, von + Math.min(schritt, 60000), ' '));
      }
    }
    // Blutdruck einmal am Tag, als Correlation mit zwei Records.
    const bd = tag + 8 * 3600 * 1000;
    const sys = { typ: 'HKQuantityTypeIdentifierBloodPressureSystolic', einheit: 'mmHg', stellen: 0, quelle: QUELLE_MANSCHETTE };
    const dia = { typ: 'HKQuantityTypeIdentifierBloodPressureDiastolic', einheit: 'mmHg', stellen: 0, quelle: QUELLE_MANSCHETTE };
    zeilen.push(' <Correlation type="HKCorrelationTypeIdentifierBloodPressure" sourceName="' + QUELLE_MANSCHETTE + '" sourceVersion="1.0" creationDate="' +
      zeit(bd) + '" startDate="' + zeit(bd) + '" endDate="' + zeit(bd) + '">');
    zeilen.push(record(sys, 112 + z() * 30, bd, bd, '  '));
    zeilen.push(record(dia, 68 + z() * 20, bd, bd, '  '));
    zeilen.push(' </Correlation>');
    // Schlaf als Kategorie: eine Nacht in vier Abschnitten.
    const phasen = ['HKCategoryValueSleepAnalysisAsleepCore', 'HKCategoryValueSleepAnalysisAsleepDeep', 'HKCategoryValueSleepAnalysisAsleepREM', 'HKCategoryValueSleepAnalysisAsleepCore'];
    let s = tag - 2 * 3600 * 1000;
    for (const ph of phasen) {
      const dauer = (60 + Math.floor(z() * 60)) * 60000;
      records.push({ type: 'HKCategoryTypeIdentifierSleepAnalysis', value: ph, startDate: zeit(s) });
      zeilen.push(' <Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="' + QUELLE_UHR + '" sourceVersion="1.0" device="' + GERAET_UHR +
        '" creationDate="' + zeit(s + dauer) + '" startDate="' + zeit(s) + '" endDate="' + zeit(s + dauer) + '" value="' + ph + '"/>');
      s += dauer;
    }
  }
  zeilen.push('</HealthData>');
  return { text: zeilen.join('\n') + '\n', records };
}

// CRC-32 wie im ZIP-Format (Polynom 0xEDB88320).
const CRC_TABELLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); t[n] = c >>> 0; }
  return t;
})();
function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = CRC_TABELLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

/* Ein ZIP aus Einträgen [{ name, daten: Buffer }] bauen. opt.stored: ungepackt; opt.zip64: Größen und Versatz stehen als
   0xFFFFFFFF und im ZIP64-Zusatz, das Verzeichnis endet mit ZIP64-Ende und Locator (wie bei Dateien über 4 GB). */
function zipBauen(eintraege, opt) {
  const o = opt || {};
  const teile = [];
  const verzeichnis = [];
  let versatz = 0;
  for (const e of eintraege) {
    const name = Buffer.from(e.name, 'utf8');
    const roh = Buffer.isBuffer(e.daten) ? e.daten : Buffer.from(e.daten);
    const methode = o.stored ? 0 : 8;
    const gepackt = o.stored ? roh : zlib.deflateRawSync(roh, { level: 6 });
    const crc = crc32(roh);
    const z64 = !!o.zip64;
    const extraLokal = z64 ? Buffer.alloc(20) : Buffer.alloc(0);
    if (z64) { extraLokal.writeUInt16LE(1, 0); extraLokal.writeUInt16LE(16, 2); extraLokal.writeBigUInt64LE(BigInt(roh.length), 4); extraLokal.writeBigUInt64LE(BigInt(gepackt.length), 12); }
    const lokal = Buffer.alloc(30);
    lokal.writeUInt32LE(0x04034b50, 0); lokal.writeUInt16LE(z64 ? 45 : 20, 4); lokal.writeUInt16LE(0x0800, 6); lokal.writeUInt16LE(methode, 8);
    lokal.writeUInt32LE(0, 10); lokal.writeUInt32LE(crc, 14);
    lokal.writeUInt32LE(z64 ? 0xFFFFFFFF : gepackt.length, 18); lokal.writeUInt32LE(z64 ? 0xFFFFFFFF : roh.length, 22);
    lokal.writeUInt16LE(name.length, 26); lokal.writeUInt16LE(extraLokal.length, 28);
    teile.push(lokal, name, extraLokal, gepackt);
    const extraZentral = z64 ? Buffer.alloc(28) : Buffer.alloc(0);
    if (z64) {
      extraZentral.writeUInt16LE(1, 0); extraZentral.writeUInt16LE(24, 2);
      extraZentral.writeBigUInt64LE(BigInt(roh.length), 4); extraZentral.writeBigUInt64LE(BigInt(gepackt.length), 12); extraZentral.writeBigUInt64LE(BigInt(versatz), 20);
    }
    const zentral = Buffer.alloc(46);
    zentral.writeUInt32LE(0x02014b50, 0); zentral.writeUInt16LE(z64 ? 45 : 20, 4); zentral.writeUInt16LE(z64 ? 45 : 20, 6);
    zentral.writeUInt16LE(0x0800, 8); zentral.writeUInt16LE(methode, 10); zentral.writeUInt32LE(0, 12); zentral.writeUInt32LE(crc, 16);
    zentral.writeUInt32LE(z64 ? 0xFFFFFFFF : gepackt.length, 20); zentral.writeUInt32LE(z64 ? 0xFFFFFFFF : roh.length, 24);
    zentral.writeUInt16LE(name.length, 28); zentral.writeUInt16LE(extraZentral.length, 30);
    zentral.writeUInt32LE(z64 ? 0xFFFFFFFF : versatz, 42);
    verzeichnis.push(zentral, name, extraZentral);
    versatz += lokal.length + name.length + extraLokal.length + gepackt.length;
  }
  const cd = Buffer.concat(verzeichnis);
  const ende = [];
  if (o.zip64) {
    const e64 = Buffer.alloc(56);
    e64.writeUInt32LE(0x06064b50, 0); e64.writeBigUInt64LE(44n, 4); e64.writeUInt16LE(45, 12); e64.writeUInt16LE(45, 14);
    e64.writeBigUInt64LE(BigInt(eintraege.length), 24); e64.writeBigUInt64LE(BigInt(eintraege.length), 32);
    e64.writeBigUInt64LE(BigInt(cd.length), 40); e64.writeBigUInt64LE(BigInt(versatz), 48);
    const loc = Buffer.alloc(20);
    loc.writeUInt32LE(0x07064b50, 0); loc.writeBigUInt64LE(BigInt(versatz + cd.length), 8); loc.writeUInt32LE(1, 16);
    ende.push(e64, loc);
  }
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(o.zip64 ? 0xFFFF : eintraege.length, 8); eocd.writeUInt16LE(o.zip64 ? 0xFFFF : eintraege.length, 10);
  eocd.writeUInt32LE(o.zip64 ? 0xFFFFFFFF : cd.length, 12); eocd.writeUInt32LE(o.zip64 ? 0xFFFFFFFF : versatz, 16);
  return Buffer.concat(teile.concat([cd], ende, [eocd]));
}

function appleExportZip(opt) {
  const o = opt || {};
  const x = exportXml(o);
  const xml = Buffer.from(x.text, 'utf8');
  const zip = zipBauen([{ name: 'apple_health_export/export.xml', daten: xml }], { stored: !!o.stored, zip64: !!o.zip64 });
  return { zip, xml, records: x.records };
}

module.exports = { exportXml, zipBauen, appleExportZip, crc32, REIHEN };

if (require.main === module) {
  const arg = (name) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined; };
  const tage = Number(arg('--tage') || 7);
  const seed = Number(arg('--seed') || 1);
  const start = arg('--start') || '2026-01-01';
  if (!Number.isInteger(tage) || tage < 1 || !Number.isInteger(seed)) { console.error('geraete-export-synthetisch: --tage und --seed sind ganze Zahlen'); process.exit(2); }
  const r = appleExportZip({ tage, seed, start, stored: process.argv.includes('--stored'), zip64: process.argv.includes('--zip64') });
  const aus = arg('--aus');
  if (aus) {
    fs.mkdirSync(aus, { recursive: true });
    fs.writeFileSync(path.join(aus, 'export.xml'), r.xml);
    fs.writeFileSync(path.join(aus, 'export.zip'), r.zip);
  }
  console.log('geraete-export-synthetisch: ' + tage + ' Tage, Seed ' + seed + ' — ' + r.records.length + ' Records, export.xml ' + r.xml.length +
    ' Bytes, export.zip ' + r.zip.length + ' Bytes' + (aus ? ' — geschrieben nach ' + aus : ''));
}
