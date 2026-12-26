'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   Die Rechenregeln der Antragsdatei (tools/lib/herausgeber-form.js), 12.10.2026
   ────────────────────────────────────────────────────────────────────────────
   Drei Seiten rechnen dieselben Bytes. Diese Probe hält die eine Quelle an einem festen Beispiel fest: Eingaben,
   der Text der Angaben als Hex, die Abdrücke. Rechnet eine Seite anders, weicht sie von diesen Werten ab.
   Dazu je Regel ein Rot-Fall: Ein Text, der nicht gebunden werden darf, ergibt einen Grund und keine Zeilen.
   Das Beispiel trägt keinen Schlüssel und keine Signatur; der Fingerabdruck des Schlüssels ist ein Füllwert.
   ════════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const F = require('../tools/lib/herausgeber-form.js');

const hex = (text) => Buffer.from(text, 'utf8').toString('hex');
const DATEI = () => ({
  anbieterTyp: 'institution/stadtwerke-musterstadt-de',
  herausgeberin: { name: 'Stadtwerke Musterstadt', land: 'Deutschland', rechtsform: 'AöR', strasse: 'Am Markt 1', plz: '12345', ort: 'Musterstadt' },
});
const NACHWEIS = (mehr) => Object.assign({
  antragId: '0123456789abcdef0123456789abcdef',
  schluesselFingerabdruck: 'A'.repeat(43),
  angabenFingerabdruck: 'f331a4624f635c7fac128ef0174eb41c50cce4568ddac323b5a08f6d4ef3a704',
  konto: 'c4dc344096a453cff01e1682',
  ausstelltag: '2026-10-12',
}, mehr);
const grundVon = (fn) => { try { fn(); return null; } catch (e) { return e instanceof F.FormFehler ? e.feld + ':' + e.grund : 'anderer Fehler: ' + e.message; } };

test('[Herausgeber-Form·Beispiel] das Konto: Rand und Großschreibung der Adresse ändern es nicht', async () => {
  assert.equal(await F.kontoAus('  Register@Beispiel-Einrichtung.example '), 'c4dc344096a453cff01e1682');
  assert.equal(await F.kontoAus('register@beispiel-einrichtung.example'), 'c4dc344096a453cff01e1682');
  assert.notEqual(await F.kontoAus('register@beispiel-einrichtung.example.'), 'c4dc344096a453cff01e1682');
});

test('[Herausgeber-Form·Beispiel] die zehn Zeilen der Angaben, Byte für Byte, und ihr Fingerabdruck', async () => {
  const zeilen = F.angabenZeilen(DATEI());
  assert.equal(zeilen.split('\n').length, 10);
  assert.equal(zeilen.split('\n')[0], 'vivodepot-herausgeber-angaben/2');
  assert.equal(zeilen.endsWith('\n'), false);
  assert.equal(hex(zeilen), '7669766f6465706f742d68657261757367656265722d616e676162656e2f320a696e737469747574696f6e2f73746164747765726b652d6d757374657273746164742d64650a53746164747765726b65204d757374657273746164740a446575747363686c616e640a41c3b6520a416d204d61726b7420310a31323334350a4d757374657273746164740a6e6f2d7461782d69640a6e6f2d6a7572697364696374696f6e');
  assert.equal(await F.sha256Hex(zeilen), '1327139b4f4e688c5b307be46a6a8eaa984adf8196aab1f89a080c69d4e1ea08');
  // Mit USt-IdNr. und Rechtsraum stehen die Werte statt der Platzhalter da.
  const d = DATEI(); d.herausgeberin.taxId = 'DE123456789'; d.herausgeberin.rechtsraum = 'DE';
  assert.equal(await F.sha256Hex(F.angabenZeilen(d)), '455cc6c793d23e5132c57ca40c5536d23a8295e47590455258e8e2d69a5175f1');
});

test('[Herausgeber-Form·Beispiel] die sieben Zeilen des Nachweises, je Art', async () => {
  const zertifikat = F.nachweisZeilen(NACHWEIS({ art: 'zertifikat' }));
  assert.equal(zertifikat.split('\n').length, 7);
  assert.equal(zertifikat.split('\n')[0], 'vivodepot-herausgeber-besitznachweis/2');
  assert.equal(zertifikat.split('\n')[6], 'ohne-vorlage');
  assert.equal(Buffer.byteLength(zertifikat, 'utf8'), 229);
  assert.equal(await F.sha256Hex(zertifikat), '387b3482750947d19f03941ed4650e2c1ccf8f5ab9e29821ef6660897c111121');
  // Eine erfundene Zeichenfolge in der Form einer kompakten JWS; keine gültige Signatur.
  const vorlageSha256 = await F.sha256Hex('eyJhbGciOiJFZERTQSJ9.eyJ4IjoxfQ.AAAA');
  assert.equal(vorlageSha256, 'a8313dd6a56e11da42a6df2e755200cf8a53a413cf8834caf88838216bfe9f7d');
  const vorlage = F.nachweisZeilen(NACHWEIS({ art: 'vorlage', vorlageSha256 }));
  assert.equal(Buffer.byteLength(vorlage, 'utf8'), 281);
  assert.equal(await F.sha256Hex(vorlage), 'bd7645bf33b6f71b8960e8e8dba2785e65226e8b44a665e4687b10aa231a0d0b');
});

test('[Herausgeber-Form·Gebunden] je Grund ein Fall, in der festen Reihenfolge; was durchgeht, geht unverändert durch', () => {
  const faelle = [
    ['', 'leer'], [undefined, 'leer'], [7, 'leer'],
    ['Zeile\u000aZwei', 'zeilenvorschub'], ['Zeile\u000dZwei', 'zeilenvorschub'], ['Zeile\u0085Zwei', 'zeilenvorschub'],
    ['Zeile\u2028Zwei', 'zeilenvorschub'], ['Zeile\u2029Zwei', 'zeilenvorschub'],
    ['Tab\u0009drin', 'steuerzeichen'], ['Null\u0000drin', 'steuerzeichen'], ['Entf\u007fdrin', 'steuerzeichen'], ['C1\u009bdrin', 'steuerzeichen'],
    [' vorn', 'randleerraum'], ['hinten ', 'randleerraum'], ['\u00a0geschuetzt', 'randleerraum'], ['marke\ufeff', 'randleerraum'], ['\u3000breit', 'randleerraum'],
    ['Cafe\u0301', 'nicht-nfc'],
    ['A<B', 'spitze-klammer'], ['A>B', 'spitze-klammer'],
    // Zwei Mängel zugleich: der frühere Grund gilt.
    [' \u000a', 'zeilenvorschub'], ['\u0009 ', 'steuerzeichen'], [' Cafe\u0301', 'randleerraum'], ['Cafe\u0301 <b>', 'nicht-nfc'],
  ];
  for (const [wert, grund] of faelle) assert.equal(F.gebundenerTextGrund(wert), grund, JSON.stringify(wert));
  for (const wert of ['Stadtwerke Musterstadt', 'AöR', 'innen\u00a0geschuetzt', 'Café', '東京都', 'A & B']) {
    assert.equal(F.gebundenerTextGrund(wert), null, JSON.stringify(wert));
  }
  assert.deepEqual([...F.TEXT_GRUENDE], ['leer', 'zeilenvorschub', 'steuerzeichen', 'randleerraum', 'nicht-nfc', 'spitze-klammer']);
});

test('[Herausgeber-Form·Angaben·Rot-Fälle] kein Wert wird bereinigt; ein Mangel ergibt einen Grund und keine Zeilen', () => {
  const mit = (aendern) => { const d = DATEI(); aendern(d); return grundVon(() => F.angabenZeilen(d)); };
  assert.equal(grundVon(() => F.angabenZeilen(DATEI())), null);
  assert.equal(mit((d) => { d.herausgeberin.name = ' Stadtwerke'; }), 'herausgeberin.name:randleerraum');
  assert.equal(mit((d) => { d.herausgeberin.name = 'A'; }), 'herausgeberin.name:laenge');
  assert.equal(mit((d) => { d.herausgeberin.name = 'n'.repeat(201); }), 'herausgeberin.name:laenge');
  assert.equal(mit((d) => { d.herausgeberin.rechtsform = 'r'.repeat(121); }), 'herausgeberin.rechtsform:laenge');
  assert.equal(mit((d) => { d.herausgeberin.strasse = 'Am Markt 1\u000a12345 Musterstadt'; }), 'herausgeberin.strasse:zeilenvorschub');
  assert.equal(mit((d) => { delete d.herausgeberin.ort; }), 'herausgeberin.ort:leer');
  assert.equal(mit((d) => { d.herausgeberin.plz = 12345; }), 'herausgeberin.plz:leer');
  assert.equal(mit((d) => { delete d.herausgeberin; }), 'herausgeberin:leer');
  // Ein Feld, das die Zeilen nicht tragen, stünde ungezeichnet daneben; das gilt auch für das Feld der Fassung 1.
  assert.equal(mit((d) => { d.herausgeberin.ustIdNr = 'DE123456789'; }), 'herausgeberin.ustIdNr:unbekannt');
  assert.equal(mit((d) => { d.herausgeberin.anschrift = 'x'; }), 'herausgeberin.anschrift:unbekannt');
  // Die Art der Einrichtung: nur der abgeleitete Wert in seiner Form.
  for (const typ of ['kommune', 'vivodepot/ausgabestelle', 'vivodepot/signierstelle', 'behoerde', 'institution/', 'institution/Stadtwerke-de', 'institution/stadtwerke-', 'institution/stadtwerke-d', 'institution/a--b-de']) {
    assert.equal(mit((d) => { d.anbieterTyp = typ; }), 'anbieterTyp:form', typ);
  }
  assert.equal(mit((d) => { d.anbieterTyp = 'institution/' + 'a'.repeat(F.ANBIETER_TYP_HOECHSTLAENGE) + '-de'; }), 'anbieterTyp:form');
  assert.equal(mit((d) => { d.anbieterTyp = 'institution/' + 'a'.repeat(F.ANBIETER_TYP_HOECHSTLAENGE - 15) + '-de'; }), null);
  // USt-IdNr.: nur die Form, nichts wird entfernt oder groß geschrieben; der Platzhalter ist kein zulässiger Wert.
  for (const ust of ['de123456789', ' DE123456789', 'DE123456789 ', 'DE-123456789', 'D', 'no-tax-id', '', null]) {
    assert.equal(mit((d) => { d.herausgeberin.taxId = ust; }), 'herausgeberin.taxId:form', JSON.stringify(ust));
  }
  // Rechtsraum: klein, mit Bindestrich, neun Zeichen, leer und der Platzhalter selbst werden abgewiesen.
  for (const raum of ['de', 'DE-BY', 'ABCDEFGHI', '', 'D', 'no-jurisdiction', ' DE']) {
    assert.equal(mit((d) => { d.herausgeberin.rechtsraum = raum; }), 'herausgeberin.rechtsraum:form', JSON.stringify(raum));
  }
  assert.equal(mit((d) => { d.herausgeberin.rechtsraum = 'EUROPA'; }), null);
});

test('[Herausgeber-Form·Nachweis·Rot-Fälle] die siebte Zeile hängt an der Art; jede Zeile streng nach Form', () => {
  const h = 'a'.repeat(64);
  assert.equal(grundVon(() => F.nachweisZeilen(NACHWEIS({ art: 'zertifikat' }))), null);
  assert.equal(grundVon(() => F.nachweisZeilen(NACHWEIS({ art: 'vorlage', vorlageSha256: h }))), null);
  // Die zwei gekreuzten Fälle.
  assert.equal(grundVon(() => F.nachweisZeilen(NACHWEIS({ art: 'zertifikat', vorlageSha256: h }))), 'vorlageSha256:art');
  assert.equal(grundVon(() => F.nachweisZeilen(NACHWEIS({ art: 'vorlage' }))), 'vorlageSha256:form');
  assert.equal(grundVon(() => F.nachweisZeilen(NACHWEIS({ art: 'vorlage', vorlageSha256: 'ohne-vorlage' }))), 'vorlageSha256:form');
  assert.equal(grundVon(() => F.nachweisZeilen(NACHWEIS({ art: 'vorlage', vorlageSha256: h.toUpperCase() }))), 'vorlageSha256:form');
  assert.equal(grundVon(() => F.nachweisZeilen(NACHWEIS({ art: 'signatur' }))), 'art:form');
  assert.equal(grundVon(() => F.nachweisZeilen(NACHWEIS({}))), 'art:form');
  for (const [feld, wert] of [
    ['antragId', '0123456789ABCDEF0123456789abcdef'], ['antragId', '0123'], ['antragId', '0123456789abcdef0123456789abcdef\u000a'],
    ['schluesselFingerabdruck', 'A'.repeat(42)], ['schluesselFingerabdruck', 'A'.repeat(44)], ['schluesselFingerabdruck', 'A'.repeat(42) + '='],
    ['angabenFingerabdruck', 'f'.repeat(63)], ['konto', 'c4dc344096a453cff01e168'], ['konto', 'C4DC344096A453CFF01E1682'],
    ['ausstelltag', '2026-02-30'], ['ausstelltag', '2027-02-29'], ['ausstelltag', '2026-2-3'], ['ausstelltag', '20261012'],
    ['ausstelltag', '2026-10-12T00:00:00Z'], ['ausstelltag', '12.10.2026'], ['ausstelltag', ' 2026-10-12'], ['ausstelltag', ''], ['ausstelltag', '2026-13-01'], ['ausstelltag', '2026-10-00'],
  ]) {
    assert.equal(grundVon(() => F.nachweisZeilen(NACHWEIS({ art: 'zertifikat', [feld]: wert }))), feld + ':form', feld + ' ' + JSON.stringify(wert));
  }
  assert.equal(F.istKalendertag('2028-02-29'), true);
  assert.equal(F.istKalendertag('2026-12-31'), true);
});

test('[Herausgeber-Form·Grenze] die Quelle baut Zeilen und rechnet SHA-256: kein Zeichnen, kein Prüfen einer Signatur, kein Schlüssel, keine Datei, keine Uhr', () => {
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'tools', 'lib', 'herausgeber-form.js'), 'utf8');
  const code = quelle.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  for (const [name, muster] of [
    ['sign', /\.sign\(/], ['verify', /\.verify\(/], ['importKey', /\.importKey\(/], ['generateKey', /\.generateKey\(/],
    ['require', /\brequire\(/], ['Dateizugriff', /\bfs\./], ['Uhr', /Date\.now\(|new Date\(\)/], ['Netz', /\bfetch\(/],
  ]) assert.equal(muster.test(code), false, 'die Quelle darf das nicht: ' + name);
  // Rot-Beweis: die Muster greifen.
  assert.equal(/\.sign\(/.test('await crypto.subtle.sign(a, b, c)'), true);
  assert.equal(/\.verify\(/.test('crypto.subtle.verify(a, b, c, d)'), true);
  // Die Marken der Region stehen genau einmal da.
  assert.equal(quelle.split('// ==HERAUSGEBER_FORM:BEGIN==').length, 2);
  assert.equal(quelle.split('// ==HERAUSGEBER_FORM:END==').length, 2);
});
