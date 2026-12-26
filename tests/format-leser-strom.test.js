'use strict';
/* K2 Geräte-Import: XML und CSV strömend lesen (xml-strom@1 und csv-strom@1 aus formats/). Gegenstand ist der erfundene Apple-Health-Export
   aus tools/geraete-export-synthetisch.js (fester Seed). Geprüft wird, dass der Strom-Leser am selben kleinen Fall dieselben Records
   liefert wie xml@1 und der Erzeuger, gleich wie die Bytes in Stücke geschnitten sind, auch direkt aus dem ZIP; dass die Wurzel früh
   gemeldet wird; dass der CSV-Strom dieselben Zeilen liefert wie csv@1; und dass jede Gefahr einen benannten Grund ergibt, ohne Wurf. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const G = require(path.join(__dirname, '..', 'tools', 'geraete-export-synthetisch.js'));

const { V } = ladeKern();
const EINHEITEN = ['Record', 'Correlation'];

// Bytes in Stücke der Größe n schneiden (auch mitten in einem UTF-8-Zeichen).
const stuecke = (buf, n) => { const out = []; for (let i = 0; i < buf.length; i += n) out.push(new Uint8Array(buf.subarray(i, i + n))); return out; };
const xmlLesen = (buf, n, extra) => {
  const einheiten = [];
  const l = V.STROM_LESER['xml-strom@1'].neu(Object.assign({ einheiten: EINHEITEN, beiEinheit: (e) => { einheiten.push(e); } }, extra || {}));
  for (const s of stuecke(buf, n)) if (l.schreib(s) === false) break;
  return Object.assign(l.ende(), { liste: einheiten });
};
// Records in Dokumentfolge: eine Correlation trägt ihre Records als Kinder.
const flach = (liste) => {
  const out = [];
  for (const e of liste) {
    if (e.name === 'Record') out.push(e.attrs);
    else for (const k of e.kinder) if (k.name === 'Record') out.push(k.attrs);
  }
  return out.map((a) => ({ type: a.type, value: a.value, startDate: a.startDate }));
};
const attrsAusXml1 = (o) => { const a = {}; for (const k of Object.keys(o)) if (k.charAt(0) === '@') a[k.slice(1)] = o[k]; return a; };
const alsListe = (w) => (w === undefined ? [] : Array.isArray(w) ? w : [w]);

test('[Strom·xml@1] ein Tag Export: dieselben Records und Correlations wie xml@1 und wie der Erzeuger, in jeder Stückgröße', () => {
  const { text, records } = G.exportXml({ tage: 1, seed: 5 });
  const buf = Buffer.from(text, 'utf8');
  const o = V.FORMAT_LESER['xml@1'].lies(text);
  assert.equal(o['#name'], 'HealthData');
  const xml1Records = alsListe(o.Record).map(attrsAusXml1);
  const xml1Korr = alsListe(o.Correlation).map((c) => ({ attrs: attrsAusXml1(c), kinder: alsListe(c.Record).map(attrsAusXml1) }));
  for (const n of [1, 7, 4096, buf.length]) {
    const r = xmlLesen(buf, n);
    assert.equal(r.grund, null, 'Stück ' + n);
    assert.equal(r.wurzel, 'HealthData');
    assert.equal(r.bytes, buf.length);
    const strRecords = r.liste.filter((e) => e.name === 'Record').map((e) => Object.assign({}, e.attrs));
    const strKorr = r.liste.filter((e) => e.name === 'Correlation').map((e) => ({ attrs: Object.assign({}, e.attrs), kinder: e.kinder.map((k) => Object.assign({}, k.attrs)) }));
    assert.deepEqual(strRecords, xml1Records, 'Records gleich xml@1, Stück ' + n);
    assert.deepEqual(strKorr, xml1Korr, 'Correlations gleich xml@1, Stück ' + n);
    assert.deepEqual(flach(r.liste), records, 'Records gleich Erzeuger, Stück ' + n);
    assert.equal(r.einheiten, r.liste.length);
  }
  // Das Gerät steht mit Entitäten im Export (&lt; …); beide Leser lösen sie gleich auf.
  assert.ok(xml1Records.some((a) => a.device && a.device.startsWith('<<HKDevice')));
});

test('[Strom·ZIP] sieben Tage aus dem ZIP: die Stücke von zipEintragLesen gehen direkt in den Strom-Leser, Records gleich Erzeuger', async () => {
  for (const stored of [false, true]) {
    const { zip, records } = G.appleExportZip({ tage: 7, seed: 1, stored });
    const e = V.zipVerzeichnisLesen(zip).eintraege[0];
    const liste = [];
    const l = V.STROM_LESER['xml-strom@1'].neu({ einheiten: EINHEITEN, beiEinheit: (x) => { liste.push(x); } });
    let stueckZahl = 0;
    const z = await V.zipEintragLesen(zip, e, { jeStueck: (s) => { stueckZahl++; return l.schreib(s); } });
    assert.equal(z.grund, null);
    assert.ok(stueckZahl > 1, 'mehr als ein Stück');
    const r = l.ende();
    assert.equal(r.grund, null);
    assert.equal(r.bytes, z.laenge);
    assert.deepEqual(flach(liste), records, stored ? 'stored' : 'deflate');
  }
});

test('[Strom·Wurzel] die Wurzel kommt mit dem ersten Stück, ohne dass die Datei gelesen ist; false bricht benannt ab', () => {
  const buf = Buffer.from(G.exportXml({ tage: 1, seed: 2 }).text, 'utf8');
  let wurzel = null, attrs = null, einheiten = 0;
  const l = V.STROM_LESER['xml-strom@1'].neu({ einheiten: EINHEITEN, beiWurzel: (n, a) => { wurzel = n; attrs = a; return false; }, beiEinheit: () => { einheiten++; } });
  assert.equal(l.schreib(new Uint8Array(buf.subarray(0, 120))), false);
  assert.equal(wurzel, 'HealthData');
  assert.equal(attrs.locale, 'de_DE');
  assert.equal(l.ende().grund, 'strom-abgebrochen');
  assert.equal(einheiten, 0, 'nach dem Abbruch keine Einheit');
});

test('[Strom·XML-Form] Kommentar, CDATA, Verarbeitungsanweisung, > im Attribut, Namensraum-Präfix, BOM und Umlaute über Stückgrenzen', () => {
  const text = '﻿<?xml version="1.0"?>\n<!-- ein > im Kommentar --><h:HealthData xmlns:h="urn:x"><![CDATA[ <Record type="falsch"/> ]]>' +
    '<h:Record type="a&amp;b" note="x > y" ort=\'Köln\' value="1"/><Record type="ä" value="2"></Record></h:HealthData>';
  const o = V.FORMAT_LESER['xml@1'].lies(text.slice(1));
  for (const n of [1, 3, 1000]) {
    const r = xmlLesen(Buffer.from(text, 'utf8'), n);
    assert.equal(r.grund, null, 'Stück ' + n);
    assert.equal(r.wurzel, 'HealthData');
    assert.deepEqual(r.liste.map((e) => Object.assign({}, e.attrs)), [{ type: 'a&b', note: 'x > y', ort: 'Köln', value: '1' }, { type: 'ä', value: '2' }]);
    assert.deepEqual(r.liste.map((e) => e.attrs.type), alsListe(o.Record).map((x) => x['@type']), 'gleich xml@1');
  }
});

/* ── Rot-Beweise: jede Gefahr ein benannter Grund, kein Wurf ── */

test('[Strom·Rot] DOCTYPE wird abgewiesen (keine eigenen Entitäten, keine Entitätsbombe)', () => {
  const t = '<?xml version="1.0"?><!DOCTYPE l [<!ENTITY a "aaaa"><!ENTITY b "&a;&a;&a;">]><HealthData><Record type="&b;"/></HealthData>';
  const r = xmlLesen(Buffer.from(t), 16);
  assert.equal(r.grund, 'xml-doctype');
  assert.equal(r.liste.length, 0);
});

test('[Strom·Rot] mehr Einheiten oder Bytes als die Grenze: strom-zu-gross; eine Grenze lässt sich nur senken', () => {
  const buf = Buffer.from(G.exportXml({ tage: 1, seed: 1 }).text, 'utf8');
  assert.equal(xmlLesen(buf, 4096, { grenzen: { einheiten: 10 } }).grund, 'strom-zu-gross');
  assert.equal(xmlLesen(buf, 4096, { grenzen: { bytes: 1000 } }).grund, 'strom-zu-gross');
  assert.equal(xmlLesen(buf, 4096, { grenzen: { einheiten: Number.MAX_SAFE_INTEGER, bytes: Number.MAX_SAFE_INTEGER } }).grund, null, 'Heben wirkt nicht, die Datei bleibt lesbar');
  const zeilen = ['a;b'];
  for (let i = 0; i < 20; i++) zeilen.push(i + ';x');
  const c = V.STROM_LESER['csv-strom@1'].neu({ grenzen: { einheiten: 5 } });
  c.schreib(Buffer.from(zeilen.join('\n')));
  assert.equal(c.ende().grund, 'strom-zu-gross');
});

test('[Strom·Rot] abgeschnittenes oder falsch verschachteltes XML: xml-kaputt', () => {
  const buf = Buffer.from(G.exportXml({ tage: 1, seed: 1 }).text, 'utf8');
  for (const ende of [buf.length - 5, Math.floor(buf.length / 2)]) assert.equal(xmlLesen(buf.subarray(0, ende), 4096).grund, 'xml-kaputt', 'abgeschnitten bei ' + ende);
  assert.equal(xmlLesen(Buffer.from('<HealthData><Correlation></HealthData></Correlation>'), 5).grund, 'xml-kaputt');
  assert.equal(xmlLesen(Buffer.from('<HealthData/><HealthData/>'), 5).grund, 'xml-kaputt', 'zwei Wurzeln');
  assert.equal(xmlLesen(Buffer.from(''), 5).grund, 'xml-kaputt', 'leer');
});

test('[Strom·Rot] Bytes, die kein UTF-8 sind: strom-kodierung (XML und CSV), auch am Dateiende', () => {
  const kaputt = Buffer.concat([Buffer.from('<HealthData><Record type="'), Buffer.from([0xC3, 0x28]), Buffer.from('"/></HealthData>')]);
  assert.equal(xmlLesen(kaputt, 3).grund, 'strom-kodierung');
  const halb = Buffer.concat([Buffer.from('<HealthData/>'), Buffer.from([0xE2, 0x82])]);
  assert.equal(xmlLesen(halb, 100).grund, 'strom-kodierung', 'halbes Zeichen am Ende');
  const c = V.STROM_LESER['csv-strom@1'].neu({});
  c.schreib(Buffer.concat([Buffer.from('a;b\n1;'), Buffer.from([0xFF]), Buffer.from('\n')]));
  assert.equal(c.ende().grund, 'strom-kodierung');
});

test('[Strom·CSV] dieselben Zeilen wie csv@1: Anführungszeichen, verdoppelte "", Zeilenumbruch im Feld, CRLF, BOM, doppelte Spalte — in jeder Stückgröße', () => {
  const text = '﻿Datum;Wert;Notiz;Wert\r\n2026-01-01;72;"Ruhe; ""sitzend""";a\r\n\r\n2026-01-02; 75 ;"zwei\nZeilen";b\r2026-01-03;Köln;;c';
  const erwartet = V.FORMAT_LESER['csv@1'].lies(text)['#zeilen'].map((z) => Object.assign({}, z));
  assert.equal(erwartet.length, 3);
  for (const n of [1, 2, 5, 1000]) {
    const zeilen = [];
    const c = V.STROM_LESER['csv-strom@1'].neu({ beiZeile: (z) => { zeilen.push(Object.assign({}, z)); } });
    for (const s of stuecke(Buffer.from(text, 'utf8'), n)) c.schreib(s);
    const r = c.ende();
    assert.equal(r.grund, null, 'Stück ' + n);
    assert.deepEqual(r.kopf, ['Datum', 'Wert', 'Notiz', 'Wert#2']);
    assert.deepEqual(zeilen, erwartet, 'gleich csv@1, Stück ' + n);
  }
});

test('[Strom·Rot] ein am Dateiende offenes Anführungszeichen: csv-kaputt; ein Rückruf mit false: strom-abgebrochen', () => {
  const c = V.STROM_LESER['csv-strom@1'].neu({});
  c.schreib(Buffer.from('a;b\n1;"offen\n2;3\n'));
  assert.equal(c.ende().grund, 'csv-kaputt');
  const d = V.STROM_LESER['csv-strom@1'].neu({ beiZeile: () => false });
  d.schreib(Buffer.from('a;b\n1;2\n3;4\n'));
  const r = d.ende();
  assert.equal(r.grund, 'strom-abgebrochen');
  assert.equal(r.zeilen, 1);
});
