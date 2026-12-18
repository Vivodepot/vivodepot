'use strict';
/* M1 Geräte-Import (U2-ADR-530): ein Format-Modul mit Messreihe liest einen Geräte-Export in das Register messwerte.
   Gegenstand: der erfundene Apple-Health-Export aus tools/geraete-export-synthetisch.js (fester Seed) und das Modul
   dem Format-Modul ab Werk für Apple Health. Die erwarteten Tageswerte rechnet die Probe unabhängig nach: aus derselben Datei über
   xml@1 (den Baum-Leser), nicht über den Strom-Leser.
   [Messreihe·Modul]      das Modul ist gültig, sein Kanal hat die Art messreihe und steht nicht unter den Feld-Formaten
   [Messreihe·Tageswerte] sieben Tage: jeder Tageswert (Summe oder Mittel, Min, Max, Anzahl) und jeder Einzelwert wie nachgerechnet
   [Messreihe·Herkunft]   Gerät, App, Datei mit Prüfsumme und Zeitpunkt des Imports an jedem Wert
   [Messreihe·Unbekannt]  ein Typ ohne Regel fällt nicht still weg, er wird gezählt
   [Messreihe·Register]   die Werte kommen ohne Abweisung ins Register; ein zweiter Import derselben Datei ändert nichts
   [Messreihe·Keine Bewertung] extreme Werte ergeben nur Werte, keine Warnung, keine Ampel (E4)
   [Messreihe·Kern allgemein] im Kern steht kein Name eines Geräts oder Formats aus dem Modul
   [Messreihe·Jahr]       ein Jahr Export: alle Tage kommen an, Laufzeit steht im Protokoll
   [Messreihe·Ab Werk]    das Rezept Privat trägt das Modul ab Werk, ein Modul des Depots mit demselben Format geht vor
   [Messreihe·Lesestelle] die Einlesestelle gibt einen Export nach Modul in die Vorschau, auch über ihrer Größengrenze; ohne Modul der bisherige Weg
   Rot-Beweise: Modul mit Bereich, unbekannter Leser, falsche Regel; Datei mit fremder Wurzel; ZIP ohne den Eintrag. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { ladeKern } = require('./load-kern.js');
const { PRODUKTE } = require('../tools/lib/vier-produkte.js');
// Öffentlicher Weg: ohne Pro-Produkt im Zuschnitt entfällt der Pro-Fall; Privat läuft.
function baubar(slug) { return PRODUKTE.some((p) => p.slug === slug); }
const G = require(path.join(__dirname, '..', 'tools', 'geraete-export-synthetisch.js'));

const MODUL = JSON.parse(fs.readFileSync(require('../tools/lib/vorlage-aufloesen.js').vorlageAufloesen(path.join(__dirname, '..'), path.join(__dirname, '..', 'tools', 'geraete-apple-health-modul.json')), 'utf8')); // zuschnitt-privat: öffentlich das erfundene Gegenstück
const KERN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
const { V } = ladeKern();
const kanal = () => { const g = V.formatModulPruefen(MODUL); assert.equal(g.grund, null); return g.kanal; };
const herkunft = (zip) => ({ datei: { name: 'export.zip', sha256: crypto.createHash('sha256').update(zip).digest('hex') }, importiert: '2026-12-05T10:00:00Z' });
const rund4 = (x) => Math.round(x * 1e4) / 1e4;
const rund6 = (x) => Math.round(x * 1e6) / 1e6;
const iso = (s) => s.replace(' ', 'T').replace(/ \+0000$/, '+00:00');
const regelFuer = (typ) => MODUL.messreihe.find((r) => r.wenn.type === typ);

// Die Erwartung aus xml@1: je Regel mit art 'tag' und je Tag Summe/Mittel/Min/Max/Anzahl; je Regel mit art 'einzel' die Werte.
function erwartung(text) {
  const o = V.FORMAT_LESER['xml@1'].lies(text);
  const records = [].concat(o.Record || []);
  const tage = new Map(), einzel = [];
  const plus = (r, w, beginn) => {
    const s = r.code.code + '|' + beginn.slice(0, 10);
    if (!tage.has(s)) tage.set(s, { regel: r, werte: [] });
    tage.get(s).werte.push(w);
  };
  for (const rec of records) {
    const r = regelFuer(rec['@type']);
    if (!r) continue;
    if (r.dauer) {
      if (r.nurWerte.indexOf(rec['@value']) < 0) continue;
      plus(r, rund6((Date.parse(iso(rec['@endDate'])) - Date.parse(iso(rec['@startDate']))) / 60000), rec['@startDate']);
    } else if (r.art === 'tag') plus(r, rund6(Number(rec['@value']) * (r.faktor || 1)), rec['@startDate']);
    else einzel.push({ code: r.code.code, wert: rund6(Number(rec['@value']) * (r.faktor || 1)), beginn: iso(rec['@startDate']) });
  }
  for (const c of [].concat(o.Correlation || [])) {
    const r = regelFuer(c['@type']);
    const kinder = [].concat(c.Record || []);
    einzel.push({ code: r.code.code, beginn: iso(c['@startDate']), komponenten: r.komponenten.map((k) => ({ code: k.code.code, wert: Number(kinder.find((x) => x['@type'] === k.wenn.type)['@value']) })) });
  }
  const tagwerte = [...tages(tage)];
  return { tagwerte, einzel };
}
function* tages(tage) {
  for (const [s, t] of tage) {
    const summe = t.werte.reduce((a, b) => a + b, 0);
    yield { schluessel: s, wert: t.regel.tag === 'summe' ? rund4(summe) : rund4(summe / t.werte.length), min: rund4(Math.min(...t.werte)), max: rund4(Math.max(...t.werte)), anzahl: t.werte.length };
  }
}

test('[Messreihe·Modul] das Apple-Modul ist gültig, sein Kanal ist eine Messreihe und kein Feld-Format', () => {
  const k = kanal();
  assert.equal(k.art, 'messreihe');
  assert.equal(k.leser, 'zip@1');
  assert.equal(k.innererLeser, 'xml-strom@1');
  assert.equal(V.formatModulZuImportKanal(MODUL), null, 'kein Eintrag in den Feld-Formaten');
  assert.deepEqual(V.messreiheKanaele({ formatModule: [MODUL] }).map((x) => x.format), ['apple-health-export']);
});

test('[Messreihe·Modul·Rot] ein Modul mit Bereich, mit unbekanntem Leser oder mit einer falschen Regel wird benannt abgewiesen', () => {
  const mit = (aenderung) => V.formatModulPruefen(Object.assign(JSON.parse(JSON.stringify(MODUL)), aenderung)).grund;
  assert.equal(mit({ sektor: 'health' }), 'messreihe-form');
  assert.equal(mit({ zuordnung: [] }), 'messreihe-form');
  assert.equal(mit({ richtung: 'export' }), 'messreihe-form');
  assert.equal(mit({ leser: 'xml@1' }), 'messreihe-leser');
  assert.equal(mit({ innererLeser: 'zip@1' }), 'messreihe-leser');
  assert.equal(mit({ eintrag: '../export.xml' }), 'messreihe-leser');
  assert.equal(mit({ einheiten: [] }), 'messreihe-leser');
  const regel = (r) => mit({ messreihe: [Object.assign({}, MODUL.messreihe[0], r)] });
  assert.equal(regel({ art: 'woche' }), 'messreihe-regel');
  assert.equal(regel({ tag: undefined }), 'messreihe-regel');
  assert.equal(regel({ code: { system: 'http://loinc.org' } }), 'messreihe-regel');
  assert.equal(regel({ wert: '__proto__' }), 'messreihe-regel');
  assert.equal(regel({ beginn: undefined }), 'messreihe-regel');
  assert.equal(regel({ wenn: {} }), 'messreihe-regel');
  assert.equal(mit({ messreihe: [] }), 'messreihe-form');
});

test('[Messreihe·Tageswerte] sieben Tage aus dem ZIP: jeder Tageswert und jeder Einzelwert wie unabhängig nachgerechnet', async () => {
  const { zip, xml } = G.appleExportZip({ tage: 7, seed: 4 });
  const r = await V.messreiheLesen(kanal(), new Uint8Array(zip), herkunft(zip));
  assert.equal(r.grund, null);
  const soll = erwartung(xml.toString('utf8'));
  const ist = r.eintraege;
  const istTag = ist.filter((e) => e.art === 'tag').map((e) => ({ schluessel: e.code.code + '|' + e.beginn.slice(0, 10), wert: e.wert, min: e.statistik.min, max: e.statistik.max, anzahl: e.statistik.anzahl }));
  const ordnen = (a) => a.slice().sort((x, y) => (x.schluessel < y.schluessel ? -1 : 1));
  assert.deepEqual(ordnen(istTag), ordnen(soll.tagwerte));
  const istEinzel = ist.filter((e) => e.art === 'einzel').map((e) => (e.komponenten
    ? { code: e.code.code, beginn: e.beginn, komponenten: e.komponenten.map((k) => ({ code: k.code.code, wert: k.wert })) }
    : { code: e.code.code, wert: e.wert, beginn: e.beginn }));
  const o2 = (a) => a.slice().sort((x, y) => ((x.code + x.beginn) < (y.code + y.beginn) ? -1 : 1));
  assert.deepEqual(o2(istEinzel), o2(soll.einzel));
  assert.equal(istEinzel.filter((e) => e.code === '85354-9').length, 7, 'Blutdruck je Messung einzeln');
  assert.equal(istEinzel.filter((e) => e.code === '29463-7').length, 7, 'Gewicht je Messung einzeln');
  for (const e of ist.filter((x) => x.art === 'tag')) assert.match(e.beginn, /T00:00:00\+00:00$/, 'der Tag in der Zeitzone des Zeitstempels');
});

test('[Messreihe·Herkunft] jeder Wert trägt Datei mit Prüfsumme und Zeitpunkt des Imports, Gerät und App, wo der Export sie nennt', async () => {
  const { zip } = G.appleExportZip({ tage: 2, seed: 1 });
  const h = herkunft(zip);
  const r = await V.messreiheLesen(kanal(), new Uint8Array(zip), h);
  for (const e of r.eintraege) {
    assert.deepEqual(e.herkunft.datei, h.datei);
    assert.equal(e.herkunft.importiert, h.importiert);
    assert.ok(e.herkunft.app, 'App aus sourceName');
  }
  const puls = r.eintraege.find((e) => e.code.code === '8867-4');
  assert.ok(puls.herkunft.geraet.startsWith('<<HKDevice'), 'das Gerät steht, wie der Export es nennt');
});

test('[Messreihe·Unbekannt] ein Typ ohne Regel wird gezählt, nicht still verworfen', async () => {
  const { zip } = G.appleExportZip({ tage: 2, seed: 1 });
  const r = await V.messreiheLesen(kanal(), new Uint8Array(zip), herkunft(zip));
  const energie = r.unbekannt.find(([s]) => s === 'HKQuantityTypeIdentifierActiveEnergyBurned');
  assert.ok(energie, 'Energieumsatz hat im Modul keine Regel');
  assert.equal(energie[1], 96 * 2);
});

test('[Messreihe·Register] die Werte kommen ohne Abweisung ins Register; ein zweiter Import derselben Datei ändert nichts', async () => {
  const k = ladeKern().V;
  await k.depotAnlegen('Messreihe-Register-2026!');
  const { zip } = G.appleExportZip({ tage: 3, seed: 2 });
  const r = await k.messreiheLesen(k.messreiheKanaele({ formatModule: [MODUL] })[0], new Uint8Array(zip), herkunft(zip));
  const a = k.messwerteAufnehmen(r.eintraege);
  assert.deepEqual([a.neu, a.abgewiesen.length, a.grund], [r.eintraege.length, 0, null]);
  const b = k.messwerteAufnehmen((await k.messreiheLesen(kanal(), new Uint8Array(zip), Object.assign(herkunft(zip), { importiert: '2026-12-06T08:00:00Z' }))).eintraege);
  assert.deepEqual([b.neu, b.schonDa], [0, r.eintraege.length]);
});

test('[Messreihe·Keine Bewertung] extreme Werte ergeben nur Werte: kein Hinweis, keine Ampel, keine Schwelle (E4)', () => {
  const k = kanal();
  const roh = ['10', '250'].map((w) => V.messreiheEinheitLesen(k, { name: 'Record', attrs: { type: 'HKQuantityTypeIdentifierHeartRate', value: w, startDate: '2026-01-01 03:00:00 +0100', endDate: '2026-01-01 03:01:00 +0100', sourceName: 'Uhr' }, kinder: [] }));
  const [e] = V.messreiheTageswerte(roh, { importiert: '2026-12-05T10:00:00Z' });
  // einheitSystem kommt aus dem Modul (U2-ADR-530 Nr. 8), keine Bewertung.
  assert.deepEqual(Object.keys(e).sort(), ['art', 'beginn', 'code', 'einheit', 'einheitSystem', 'ende', 'herkunft', 'statistik', 'wert']);
  assert.deepEqual(e.statistik, { min: 10, max: 250, anzahl: 2, mittel: 130 });
  assert.equal(e.beginn, '2026-01-01T00:00:00+01:00');
});

test('[Messreihe·Kern allgemein] im Kern steht kein Name eines Geräts oder Formats aus dem Modul', () => {
  for (const wort of ['HealthData', 'HKQuantityTypeIdentifier', 'HKCorrelationTypeIdentifier', 'apple_health_export']) {
    assert.ok(!KERN.includes(wort), 'der Kern nennt ' + wort + '; Gerätespezifisches gehört ins Modul');
  }
});

test('[Messreihe·Rot] fremde Wurzel: nicht erkannt; ZIP ohne den Eintrag: benannt; nichts wirft', async () => {
  const fremd = G.zipBauen([{ name: 'apple_health_export/export.xml', daten: Buffer.from('<?xml version="1.0"?><Andere><Record type="x"/></Andere>') }]);
  assert.equal((await V.messreiheLesen(kanal(), new Uint8Array(fremd), herkunft(fremd))).grund, 'messreihe-nicht-erkannt');
  const ohne = G.zipBauen([{ name: 'anderer/export.xml', daten: Buffer.from('<HealthData/>') }]);
  assert.equal((await V.messreiheLesen(kanal(), new Uint8Array(ohne), herkunft(ohne))).grund, 'messreihe-eintrag-fehlt');
  assert.equal((await V.messreiheLesen(kanal(), new Uint8Array(Buffer.from('kein zip')), herkunft(Buffer.from('x')))).grund, 'kein-zip');
});

test('[Messreihe·Jahr] ein Jahr Export: alle Tage kommen an; die Laufzeit steht im Protokoll', async () => {
  const { zip } = G.appleExportZip({ tage: 365, seed: 1 });
  const t0 = Date.now();
  const r = await V.messreiheLesen(kanal(), new Uint8Array(zip), herkunft(zip));
  const ms = Date.now() - t0;
  console.log('[Messreihe·Jahr] ' + zip.length + ' Bytes ZIP, ' + r.bytes + ' Bytes XML, ' + r.rohwerte + ' Rohwerte, ' + r.eintraege.length + ' Einträge, ' + ms + ' ms');
  assert.equal(r.grund, null);
  const tage = (code) => new Set(r.eintraege.filter((e) => e.code.code === code).map((e) => e.beginn.slice(0, 10))).size;
  for (const code of ['8867-4', '41950-7', '2708-6', '9279-1']) assert.equal(tage(code), 365, code);
  assert.equal(r.eintraege.filter((e) => e.code.code === '85354-9').length, 365);
});

// Eine gewählte Datei, wie der Browser sie gibt: Name, Größe, slice() und arrayBuffer(). `groesse` setzt die gemeldete Größe.
function datei(name, bytes, groesse) {
  const buf = Buffer.from(bytes);
  const ab = (a, b) => buf.buffer.slice(buf.byteOffset + a, buf.byteOffset + Math.min(b, buf.length));
  return { name, size: groesse == null ? buf.length : groesse, slice: (a, b) => ({ arrayBuffer: async () => ab(a, b) }), arrayBuffer: async () => ab(0, buf.length) };
}
async function einlesen(k, d) {
  const gesehen = { dialoge: [], meldungen: [], geschlossen: 0 };
  const modal = k.ui.modal, toast = k.ui.toast;
  k.ui.modal = (opt) => { gesehen.dialoge.push(opt); return () => {}; };
  k.ui.toast = (text, art) => { gesehen.meldungen.push([text, art || null]); };
  try { await k.importAutoDatei(d, null, () => { gesehen.geschlossen++; }); } finally { k.ui.modal = modal; k.ui.toast = toast; }
  return gesehen;
}

test('[Messreihe·Lesestelle] mit Modul geht der Export, auch über der Größengrenze, in die Vorschau und erst mit „Übernehmen“ ins Register', async () => {
  const k = ladeKern().V;
  await k.depotAnlegen('Messreihe-Lesestelle-2026!');
  k.getData().formatModule = [MODUL];
  const { zip } = G.appleExportZip({ tage: 3, seed: 2 });
  const erwartet = await k.messreiheLesen(kanal(), new Uint8Array(zip), herkunft(zip));
  assert.ok(k.EINGANG_DATEI_MAX_BYTES + 1 < 1024 * 1024 * 1024, 'die Probe braucht eine Größe zwischen beiden Grenzen');
  const g = await einlesen(k, datei('export.zip', zip, k.EINGANG_DATEI_MAX_BYTES + 1));   // gemeldet: über der Grenze der Einlesestelle
  assert.deepEqual(g.meldungen, [], 'keine Meldung vor der Vorschau');
  assert.equal(g.geschlossen, 1, 'der Dialog, aus dem die Datei kam, ist zu');
  assert.equal(g.dialoge.length, 1);
  const [dlg] = g.dialoge;
  // Die Beschriftung zeigt der Kern in der Sprache der Anzeige (Textsatz, _formatModulText); im öffentlichen Zuschnitt ist MODUL das erfundene Gegenstück.
  assert.ok(dlg.titel.includes(k.messreiheKanaele({ formatModule: [MODUL] })[0].label), 'der Titel nennt das Modul');
  assert.ok(dlg.koerperHTML.includes(String(erwartet.eintraege.length)), 'die Vorschau nennt die Zahl der Werte');
  assert.equal((k.getData().messwerte || []).length, 0, 'vor „Übernehmen“ steht nichts im Register');
  dlg.onPrimaer(() => {});
  const mw = k.getData().messwerte;
  assert.equal(mw.length, erwartet.eintraege.length);
  const sha = crypto.createHash('sha256').update(zip).digest('hex');
  assert.ok(mw.every((e) => e.herkunft.datei.name === 'export.zip' && e.herkunft.datei.sha256 === sha), 'jeder Wert trägt Datei und Prüfsumme');
  const zweit = await einlesen(k, datei('export.zip', zip));
  zweit.dialoge[0].onPrimaer(() => {});
  assert.equal(k.getData().messwerte.length, mw.length, 'ein zweites Einlesen derselben Datei fügt nichts hinzu');
});

test('[Messreihe·Lesestelle·Rot] ohne Modul, mit fremdem ZIP oder einer Datei ohne Wurzel-Erkennung bleibt der bisherige Weg', async () => {
  const k = ladeKern({ ohneFormatModule: true }).V;   // das Produkt ohne das Modul ab Werk
  await k.depotAnlegen('Messreihe-Lesestelle-Rot-2026!');
  const { zip } = G.appleExportZip({ tage: 1, seed: 3 });
  const ohneModul = await einlesen(k, datei('export.zip', zip));
  assert.equal(ohneModul.dialoge.length, 0, 'ohne Modul keine Vorschau einer Messreihe');
  assert.deepEqual(ohneModul.meldungen.map((m) => m[0]), [k.STRINGS.importNichtErkannt]);
  const gross = await einlesen(k, datei('export.zip', zip, k.EINGANG_DATEI_MAX_BYTES + 1));
  assert.deepEqual(gross.meldungen.map((m) => m[0]), [k.STRINGS.importDateiZuGross], 'ohne Modul gilt die Größengrenze der Einlesestelle');
  k.getData().formatModule = [MODUL];
  const fremd = G.zipBauen([{ name: 'anderer/daten.xml', daten: Buffer.from('<Andere/>') }]);
  const f = await einlesen(k, datei('fremd.zip', fremd));
  assert.equal(f.dialoge.length, 0);
  assert.deepEqual(f.meldungen.map((m) => m[0]), [k.STRINGS.importNichtErkannt], 'ein ZIP ohne den Eintrag des Moduls geht den bisherigen Weg');
  assert.deepEqual(k.getData().messwerte, [], 'das Register bleibt leer');
});

test('[Messreihe·Ab Werk] Privat und Pro tragen das Modul ab Werk; ein Modul des Depots mit demselben Format geht vor', async () => {
  const k = ladeKern().V;
  await k.depotAnlegen('Messreihe-Ab-Werk-2026!');
  const ab = k.messreiheKanaele();
  // Die Beschriftung des Kanals kommt aus dem Textsatz, solange das Modul dem ab Werk gleicht (_formatModulText); verglichen wird darum
  // das eingesetzte Modul selbst (im öffentlichen Zuschnitt das erfundene Gegenstück).
  assert.deepEqual(ab.map((x) => x.format), [MODUL.format], 'ohne Modul im Depot gilt das Modul ab Werk');
  assert.ok(typeof ab[0].label === 'string' && ab[0].label.length > 0, 'der Kanal trägt eine Beschriftung');
  assert.deepEqual(Array.from(k.AB_WERK_FORMATMODUL_QUELLEN).filter((m) => m.format === MODUL.format).map((m) => m.label), [MODUL.label], 'eingesetzt ist dasselbe Modul');   // daneben ab Werk das Ausgabe-Modul der Messwerte
  const eigen = Object.assign(JSON.parse(JSON.stringify(MODUL)), { label: 'Eigene Fassung' });
  assert.deepEqual(k.messreiheKanaele({ formatModule: [eigen] }).map((x) => x.label), ['Eigene Fassung'], 'das Modul des Depots geht vor, kein zweiter Kanal');
  if (baubar('pro-de')) {   // im öffentlichen Zuschnitt fehlt Pro; dort prüft die Probe nur Privat
    const pro = ladeKern({ produkt: 'pro-de' }).V;
    // Seit dem 09.12.2026 dazu das Ausgabe-Modul der Messwerte (U2-ADR-530 Nr. 8, tools/fhir-messwerte-ausgabe-modul.json).
    const AUSGABE = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'fhir-messwerte-ausgabe-modul.json'), 'utf8'));
    assert.deepEqual(pro.AB_WERK_FORMATMODUL_QUELLEN.map((m) => m.format), [MODUL.format, AUSGABE.format], 'Pro trägt dieselben Module ab Werk');
  }
  const ohne = ladeKern({ ohneFormatModule: true }).V;
  await ohne.depotAnlegen('Messreihe-Ab-Werk-2026!');
  assert.deepEqual(ohne.messreiheKanaele(), [], 'das Gerüst trägt kein Modul; ohne Rezept keine Messreihe');
  assert.deepEqual(Array.from(ohne.AB_WERK_FORMATMODUL_QUELLEN || []), []);
});
