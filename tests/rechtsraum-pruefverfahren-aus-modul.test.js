'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Prüfziffer-Verfahren kommen aus dem Rechtsraum-Modul, der Kern rechnet nur (Nachtrag 18.12.2026)
   ────────────────────────────────────────────────────────────────────────
   Ein neuer Rechtsraum bringt die Prüfverfahren seiner Kennungen als Modul mit, ohne Eingriff in den Kern: Das Modul beschreibt
   das Verfahren (`kennungsformen.*.pruefziffer`: Gewichte, Modulus, Abbildung der Buchstaben, Ergebnis, oder eine ISO-7064-Familie
   mit ihren Parametern) und die Felder, an denen beim Eintragen gemeldet wird (`melden`). Gehalten wird:
   · die allgemeinen Bausteine tragen die Beispiele der ISO/IEC 7064 und weisen jede andere letzte Ziffer ab;
   · ein erfundener Rechtsraum `XX` mit einem erfundenen Verfahren meldet einen Zahlendreher und schweigt beim gültigen Wert;
   · Rot-Beweise: eine falsche letzte Ziffer meldet; ein unbekanntes Verfahren, ein Verfahrensname statt einer Beschreibung, ein
     Wert außerhalb der Grenzen und `melden` ohne Verfahren weisen das Modul ab; ohne `melden` sagt der Kern am Feld nichts;
   · der Kern nennt kein Verfahren eines Rechtsraums.
   Alle Kennungen und Werte hier sind erfunden.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { ladeKern, HTML_PATH } = require('./load-kern.js');

const VERFAHREN_XX = Object.freeze({
  verfahren: 'gewichtet', buchstaben: 'ab-10', gewichte: [3, 7, 1], produkt: 'wert', modulus: 7, ergebnis: 'modulus-minus-rest',
});
function modulXX(form) {
  return {
    modulTyp: 'rechtsraum', rechtsraum: 'XX', moduleVersion: 1, typen: { 'enduring-power-of-attorney': { katalogVersion: 1 } },
    kennungsformen: {
      'xx-probe': Object.assign({ muster: '^[A-Z][0-9]{5}$', entfernen: ' ', pruefziffer: VERFAHREN_XX,
        melden: { felder: ['health.insuranceNumber'], art: 'xx-probe' } }, form || {}),
    },
  };
}
const GUELTIG = 'Q12344';   // Q → 26 (ab 10), Stellen 2 6 1 2 3 4, Gewichte 3 7 1 zyklisch: 80, Rest 3, 7 − 3 = 4

test('[Prüfziffer·Baustein] ISO/IEC 7064: MOD 11,10, MOD 97-10 und MOD 11-2 tragen die Beispiele der Norm', () => {
  const { V } = ladeKern();
  const faelle = [
    [{ verfahren: 'iso7064-hybrid', modulus: 10 }, '07945'],
    [{ verfahren: 'iso7064-rein', modulus: 97, radix: 10 }, '79444'],
    [{ verfahren: 'iso7064-rein', modulus: 11, radix: 2 }, '07940'],
  ];
  for (const [pz, gut] of faelle) {
    assert.equal(V.pruefzifferStimmt(pz, gut), true, JSON.stringify(pz) + ' ' + gut);
    for (let d = 0; d <= 9; d++) {
      const anders = gut.slice(0, -1) + d;
      if (anders !== gut) assert.equal(V.pruefzifferStimmt(pz, anders), false, JSON.stringify(pz) + ' ' + anders);
    }
  }
  assert.equal(V.pruefzifferStimmt(VERFAHREN_XX, GUELTIG), true);
  assert.equal(V.pruefzifferStimmt(Object.assign({}, VERFAHREN_XX, { buchstaben: 'zweistellig' }), GUELTIG), false,
    'die Abbildung der Buchstaben geht in die Rechnung ein');
  assert.equal(V.pruefzifferStimmt({ verfahren: 'gewichtet', gewichte: [1], modulus: 10 }, 'A1'), false,
    'ohne `buchstaben` trägt ein Buchstabe keine Prüfziffer');
});

test('[Prüfziffer·Modul] ein erfundenes Verfahren aus dem Modul meldet den Zahlendreher und schweigt beim gültigen Wert', () => {
  const { V } = ladeKern({ rechtsraumModule: [modulXX()] });
  assert.equal(V.validateRechtsraumModul(modulXX()), '');
  assert.equal(V.pruefzifferArtFuer('health', 'insuranceNumber'), 'xx-probe');
  assert.equal(V.pruefzifferHinweis('health', 'insuranceNumber', GUELTIG), null);
  assert.equal(V.pruefzifferHinweis('health', 'insuranceNumber', ' q1 2344 '), null, 'ohne Leerraum, in Großbuchstaben geprüft');
  assert.equal(V.pruefzifferHinweis('health', 'insuranceNumber', 'Q123'), null, 'eine unvollständige Form meldet nicht');
});

test('[Prüfziffer·Modul·Rot-Beweis] jede andere letzte Ziffer meldet', () => {
  const { V } = ladeKern({ rechtsraumModule: [modulXX()] });
  for (let d = 0; d <= 9; d++) {
    const w = GUELTIG.slice(0, -1) + d;
    if (w === GUELTIG) continue;
    assert.deepEqual(V.pruefzifferHinweis('health', 'insuranceNumber', w), { art: 'xx-probe', wert: w }, w);
  }
});

test('[Prüfziffer·Modul·Rot-Beweis] eine Beschreibung, die nicht trägt, weist das Modul ab', () => {
  const { V } = ladeKern();
  const falsch = [
    { pruefziffer: { verfahren: 'luhn' } },
    { pruefziffer: 'iso7064-mod11-10' },
    { pruefziffer: Object.assign({}, VERFAHREN_XX, { modulus: 1 }) },
    { pruefziffer: Object.assign({}, VERFAHREN_XX, { gewichte: [] }) },
    { pruefziffer: Object.assign({}, VERFAHREN_XX, { gewichte: [3, 100] }) },
    { pruefziffer: Object.assign({}, VERFAHREN_XX, { buchstaben: 'a-ist-1' }) },
    { pruefziffer: Object.assign({}, VERFAHREN_XX, { mehr: 1 }) },
    { pruefziffer: { verfahren: 'iso7064-hybrid', modulus: 10, radix: 2 } },
    { pruefziffer: undefined },
    { melden: { felder: ['health'], art: 'xx-probe' } },
    { melden: { felder: ['health.insuranceNumber'], art: 'XX Probe' } },
    { melden: { felder: ['health.insuranceNumber'], art: 'xx-probe', muster: '(' } },
  ];
  for (const f of falsch) {
    const m = modulXX(f);
    if ('pruefziffer' in f && f.pruefziffer === undefined) delete m.kennungsformen['xx-probe'].pruefziffer;
    assert.equal(V.validateRechtsraumModul(m), 'kennungsformen', JSON.stringify(f));
  }
});

test('[Prüfziffer·Modul·Rot-Beweis] ohne `melden` sagt der Kern an dem Feld nichts', () => {
  const m = modulXX();
  delete m.kennungsformen['xx-probe'].melden;
  const { V } = ladeKern({ rechtsraumModule: [m] });
  assert.equal(V.pruefzifferArtFuer('health', 'insuranceNumber'), null);
  assert.equal(V.pruefzifferHinweis('health', 'insuranceNumber', 'Q12345'), null);
});

test('[Prüfziffer·Kern] der Kern nennt kein Prüfverfahren eines Rechtsraums', () => {
  const kern = fs.readFileSync(HTML_PATH, 'utf8');
  assert.equal(/vkvv/i.test(kern), false);
  assert.equal(/'(iso7064-mod11-10|vkvv-versicherungsnummer)'/.test(kern), false);
});
