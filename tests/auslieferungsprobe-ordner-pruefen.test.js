'use strict';
/* Rot-Beweise der reinen Prüfungen, die tests/e2e/auslieferungsprobe-ordner.spec.js auf den Bytes eines Abnahme-Ordners fährt.
   Jede Prüfung bekommt ein gutes Stück (keine Befunde) und je Fehlerart ein schlechtes (genau dieser Befund). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const P = require('./e2e/auslieferungsprobe-ordner-pruefen.js');

const sicherung = (inhalt, kv = 4) => 'VIVODEPOT\n' + JSON.stringify({ kryptoVersion: kv, pbkdf2: { salt: 'c2FsdA==' }, daten: inhalt });

test('[Auslieferungsprobe·Sicherung] verschlüsselte Sicherung ohne Klartext besteht', () => {
  assert.deepEqual(P.sicherungPruefen(Buffer.from(sicherung('QmFzZTY0SW5oYWx0')), { klartext: ['Nora', 'Ramipril', '5 mg'] }), []);
});

test('[Auslieferungsprobe·Sicherung·Rot] Klartext, Klartext mit Umlaut, alte kryptoVersion und falscher Kopf werden gefunden', () => {
  assert.deepEqual(P.sicherungPruefen(Buffer.from(sicherung('Ramipril 5 mg')), { klartext: ['Ramipril'] }), ['Klartext in der Sicherung: Ramipril']);
  assert.deepEqual(P.sicherungPruefen(Buffer.from(sicherung('Größe')), { klartext: ['Größe'] }), ['Klartext in der Sicherung: Größe']);
  assert.deepEqual(P.sicherungPruefen(Buffer.from('VIVODEPOT\n{"kryptoVersion":4,"d":"Gr\\u00f6\\u00dfe"}'), { klartext: ['Größe'] }), ['Klartext in der Sicherung: Größe']);
  assert.deepEqual(P.sicherungPruefen(Buffer.from(sicherung('x', 3)), {}), ['kryptoVersion 3 < 4']);
  assert.deepEqual(P.sicherungPruefen(Buffer.from('{"kryptoVersion":4}'), {}), ['Kopf ist nicht VIVODEPOT: "{\\"kryptoVers"']);
  assert.deepEqual(P.sicherungPruefen(Buffer.from('VIVODEPOT\n{}'), {}), ['kryptoVersion fehlt']);
});

/* Befund SICHERUNG-PROBE-ZUFALLSTREFFER-BASE64 (05.12.2026): Eine V4-Sicherung trägt rund eine Million Base64-Zeichen Chiffrat.
   Ein Wort aus vier Zeichen steht darin mit etwa 6 % je Datei zufällig (1 − e^(−N/64⁴)); die Probe meldete dann Klartext, wo
   keiner war. Ein Wort, das zufällig im Chiffrat steht, ist kein Klartext; ein Wort außerhalb davon und ein Wort in einem nur
   base64-kodierten, nicht verschlüsselten Wert bleiben Klartext. */
test('[Auslieferungsprobe·Sicherung·Zufall] ein kurzes Wort, das zufällig im Base64-Chiffrat steht, ist kein Klartext', () => {
  const chiffrat = 'q7ZbW2kPx0dYv9TfNoraJ3mHc1sLr8uEa4Gi6Kn5Oo2Bp+Vw/Xy==';   // „Nora“ mitten im Chiffrat
  assert.deepEqual(P.sicherungPruefen(Buffer.from(sicherung(chiffrat)), { klartext: ['Nora'] }), []);
});

test('[Auslieferungsprobe·Sicherung·Zufall·Rot] Klartext neben Chiffrat, base64-kodierter Klartext und lange Wörter im Lauf bleiben Befunde', () => {
  const chiffrat = 'q7ZbW2kPx0dYv9TfJ3mHc1sLr8uEa4Gi6Kn5Oo2Bp+Vw/Xy==';
  // als eigener Wert neben dem Chiffrat
  assert.deepEqual(P.sicherungPruefen(Buffer.from('VIVODEPOT\n' + JSON.stringify({ kryptoVersion: 4, c: chiffrat, name: 'Nora' })), { klartext: ['Nora'] }),
    ['Klartext in der Sicherung: Nora']);
  // nur base64-kodiert, nicht verschlüsselt
  const kodiert = Buffer.from(JSON.stringify({ vorname: 'Nora', nachname: 'Neufassung' }), 'utf8').toString('base64');
  assert.deepEqual(P.sicherungPruefen(Buffer.from(sicherung(kodiert)), { klartext: ['Nora', 'Neufassung'] }),
    ['Klartext in der Sicherung: Nora', 'Klartext in der Sicherung: Neufassung']);
  // ein langes Wort ohne Leerzeichen sieht selbst aus wie Base64; ein Zufallstreffer ist bei dieser Länge ausgeschlossen
  assert.deepEqual(P.sicherungPruefen(Buffer.from(sicherung('Elisabethstrasse12Wredenhagen')), { klartext: ['Wredenhagen'] }),
    ['Klartext in der Sicherung: Wredenhagen']);
  // \u-maskiert neben dem Chiffrat (JSON mit ASCII-Ausgabe)
  assert.deepEqual(P.sicherungPruefen(Buffer.from('VIVODEPOT\n{"kryptoVersion":4,"c":"' + chiffrat + '","n":"J\\u00fcrgen"}'), { klartext: ['Jürgen'] }),
    ['Klartext in der Sicherung: Jürgen']);
  // direkt an das Chiffrat geklebt
  assert.deepEqual(P.sicherungPruefen(Buffer.from(sicherung(chiffrat + ' Nora')), { klartext: ['Nora'] }), ['Klartext in der Sicherung: Nora']);
});

const ips = (over = {}) => ({
  resourceType: 'Bundle', type: 'document', meta: { profile: [P.IPS_PROFIL] },
  entry: [
    { resource: { resourceType: 'Composition', type: { coding: [{ system: 'http://loinc.org', code: '60591-5' }] } } },
    { resource: { resourceType: 'MedicationStatement', medicationCodeableConcept: { coding: [{ code: 'C09AA05' }], text: 'Ramipril 5 mg' }, dosage: [{ text: 'morgens' }] } },
  ],
  ...over,
});
const erwartet = { medikament: 'Ramipril 5 mg', dosierung: 'morgens', atc: 'C09AA05' };

test('[Auslieferungsprobe·IPS] ein IPS-Bündel mit der Medikation besteht', () => {
  assert.deepEqual(P.ipsPruefen(JSON.stringify(ips()), erwartet), []);
});

test('[Auslieferungsprobe·IPS·Rot] falscher Typ, fehlendes Profil, falscher LOINC, fehlende oder andere Medikation werden gefunden', () => {
  assert.deepEqual(P.ipsPruefen(ips({ type: 'collection' }), erwartet), ['Bundle.type ist nicht document']);
  assert.deepEqual(P.ipsPruefen(ips({ meta: {} }), erwartet), ['IPS-Profil fehlt']);
  const b = ips(); b.entry[0].resource.type.coding[0].code = '11503-0';
  assert.deepEqual(P.ipsPruefen(b, erwartet), ['Composition ohne LOINC 60591-5']);
  const c = ips(); c.entry.pop();
  assert.deepEqual(P.ipsPruefen(c, erwartet), ['keine MedicationStatement']);
  const d = ips(); d.entry[1].resource.dosage = [{ text: 'abends' }];
  assert.deepEqual(P.ipsPruefen(d, erwartet), ['keine MedicationStatement mit Ramipril 5 mg / morgens / C09AA05']);
  assert.equal(P.ipsPruefen('{kein json', erwartet).length, 1);
});

const pdf = (teile) => Buffer.from('%PDF-1.7\n' + teile.join('\n'), 'latin1');

test('[Auslieferungsprobe·PDF] PDF/A mit Anhängen und Wort besteht; jede fehlende Eigenschaft wird gefunden', () => {
  const gut = ['<pdfaid:part>3</pdfaid:part>', '/Type /EmbeddedFile', '/Type /EmbeddedFile', '(Ramipril 5 mg)'];
  assert.deepEqual(P.pdfPruefen(pdf(gut), { wort: 'Ramipril', eingebettet: 2 }), []);
  assert.deepEqual(P.pdfPruefen(pdf(gut.slice(1)), { wort: 'Ramipril', eingebettet: 2 }), ['keine PDF/A-Kennung']);
  assert.deepEqual(P.pdfPruefen(pdf(gut.slice(0, 2).concat(gut[3])), { wort: 'Ramipril', eingebettet: 2 }), ['eingebettete Dateien 1 < 2']);
  assert.deepEqual(P.pdfPruefen(pdf(gut.slice(0, 3)), { wort: 'Ramipril', eingebettet: 2 }), ['Wort fehlt im PDF: Ramipril']);
  assert.deepEqual(P.pdfPruefen(Buffer.from('PK\u0003\u0004'), {}), ['kein PDF', 'keine PDF/A-Kennung', 'eingebettete Dateien 0 < 1']);
});

test('[Auslieferungsprobe·Prüfsummen] gleicher Ordner besteht; geänderte, fehlende und neue Datei werden gefunden', () => {
  const o = fs.mkdtempSync(path.join(os.tmpdir(), 'auslieferungsprobe-summen-'));
  try {
    fs.mkdirSync(path.join(o, 'privat-de'));
    fs.writeFileSync(path.join(o, 'privat-de', 'vivodepot.html'), 'a');
    fs.writeFileSync(path.join(o, 'START.html'), 'b');
    const vorher = P.pruefsummenLesen(o);
    assert.deepEqual(Object.keys(vorher).sort(), ['START.html', 'privat-de/vivodepot.html']);
    assert.deepEqual(P.pruefsummenVergleichen(vorher, P.pruefsummenLesen(o)), []);
    fs.writeFileSync(path.join(o, 'privat-de', 'vivodepot.html'), 'a ');
    fs.rmSync(path.join(o, 'START.html'));
    fs.writeFileSync(path.join(o, 'Mein-Vivodepot.vivodepot'), 'c');
    assert.deepEqual(P.pruefsummenVergleichen(vorher, P.pruefsummenLesen(o)).sort(),
      ['fehlt nachher: START.html', 'geändert: privat-de/vivodepot.html', 'neu nachher: Mein-Vivodepot.vivodepot']);
    assert.deepEqual(P.pruefsummenVergleichen({}, {}), ['Ordner leer']);
  } finally { fs.rmSync(o, { recursive: true, force: true }); }
});
