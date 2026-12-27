'use strict';
/* Der letzte Tag einer Frist zählt ganz mit (Befund FRIST-LETZTER-TAG-ABGELAUFEN).
   Der Fristhinweis teilte (Ziel 00:00 UTC − Uhrzeit) durch einen Tag und rundete: ab dem Mittag des letzten Tages stand
   „Frist abgelaufen seit <heute>“. Verglichen werden Kalendertage, „heute“ in Ortszeit. Dieselbe Rechnung trug der Ablauf der
   Notvertretung; das reine Datum eines gehaltenen Nachweises galt schon ab 00:00 UTC seines letzten Tages als abgelaufen.
   Die Zeitzone steht je Unterprozess fest (TZ), die Uhrzeiten sind Ortszeit. Alle Daten sind erfunden. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { ladeKern } = require('./load-kern.js');

const ZONEN = ['Europe/Berlin', 'America/New_York', 'Pacific/Auckland'];
/* [letzter Tag, Beginn der Frist von drei Wochen, Beginn der sechs Monate]: Winterzeit, Sommerzeit, die zwei Umstellungstage in Berlin. */
const TAGE = [
  ['2026-12-22', '2026-12-01', '2026-06-22'],
  ['2026-07-22', '2026-07-01', '2026-01-22'],
  ['2026-03-29', '2026-03-08', '2025-09-29'],
  ['2026-10-25', '2026-10-04', '2026-04-25'],
];
/* Je Zeitpunkt: Tage nach dem letzten Tag, Stunde, Minute, abgelaufen? */
const UHR = [[0, 0, 30, false], [0, 12, 30, false], [0, 23, 30, false], [1, 0, 30, true]];

/* Der Satz steht im Sprachmodul, das Datum darin an der Stelle {datum}: verglichen wird der Teil davor. */
function stand(V, text, abgelaufen, laeuft) {
  const davor = (s) => V.STRINGS[s].split('{datum}')[0];
  return text.startsWith(davor(abgelaufen)) ? true : (text.startsWith(davor(laeuft)) ? false : text);
}
/* Dauer und Bezug der Notvertretung stehen in einem Modul, das der öffentliche Zuschnitt nicht trägt; dort rechnet der Kern keinen Ablauf. */
const NOTVERTRETUNG_IM_BAUM = fs.existsSync(path.join(__dirname, '..', 'tools', 'inhalt-module', 'representation-rules-inhalt-modul.json'));

function messen() {
  const { V } = ladeKern();
  const zeilen = [];
  for (const [ende, beginn, seit] of TAGE) {
    const [j, m, t] = ende.split('-').map(Number);
    for (const [plus, h, min, soll] of UHR) {
      const heute = new Date(j, m - 1, t + plus, h, min);
      const frist = V._fristHinweisFuerFeld({ id: 'probe', fristRegel: { dauer: 'P3W', quelle: 'Probe' } }, { probe: beginn }, null, heute);
      const notv = V.representationExpiryText({ basisOfRepresentation: 'ehegattennotvertretung', validSince: seit, rechtsraum: 'DE' }, heute);
      const nachweis = V.nachweisGueltigkeit({ validFrom: ende, validUntil: ende }, heute);
      zeilen.push({ ende, uhr: `Tag +${plus} ${h}:${min}`, soll,
        frist: stand(V, frist, 'fristAbgelaufen', 'fristFaelligAm'),
        notvertretung: stand(V, notv, 'notvertretungAbgelaufen', 'notvertretungLaeuftAb'),
        nachweis: nachweis.abgelaufen, nachweisNochNicht: nachweis.nochNicht });
    }
  }
  return { zone: Intl.DateTimeFormat().resolvedOptions().timeZone, zeilen };
}
module.exports = { messen };

/* Die Funktionen, in denen Zeit durch einen Tag geteilt und gerundet wird. */
const orte = (kern) => [...kern.matchAll(/Math\.round\([^;\n]*\/ ?(?:86400000|864e5)\b/g)]
  .map((m) => [...kern.slice(0, m.index).matchAll(/\nfunction ([\w$]+)\(/g)].pop()[1]);

for (const zone of ZONEN) {
  const lauf = () => JSON.parse(execFileSync(process.execPath,
    ['-e', `process.stdout.write('\\n@@' + JSON.stringify(require(${JSON.stringify(__filename)}).messen()))`],
    { env: Object.assign({}, process.env, { TZ: zone, VD_FRIST_KIND: '1' }), encoding: 'utf8', timeout: 120000, maxBuffer: 1 << 26 })
    .split('\n@@').pop());
  if (process.env.VD_FRIST_KIND) break;   // im Unterprozess nur messen, keine Proben anmelden
  test(`[Frist·letzter Tag] ${zone}: bis zum Ende des letzten Tages nicht abgelaufen, am Folgetag abgelaufen`, () => {
    const { zone: gemessen, zeilen } = lauf();
    assert.equal(gemessen, zone, 'Vorbedingung: der Unterprozess rechnet in der verlangten Zeitzone');
    assert.equal(zeilen.length, TAGE.length * UHR.length);
    const falsch = [];
    for (const z of zeilen) {
      for (const art of NOTVERTRETUNG_IM_BAUM ? ['frist', 'notvertretung', 'nachweis'] : ['frist', 'nachweis']) if (z[art] !== z.soll) falsch.push(`${art} ${z.ende}, ${z.uhr}: ${z[art]}`);
      if (z.nachweisNochNicht !== false) falsch.push(`nachweis „noch nicht gültig“ ${z.ende}, ${z.uhr}`);
    }
    assert.deepEqual(falsch, []);
  });
}

if (!process.env.VD_FRIST_KIND) {
  test('[Frist·letzter Tag] ein Nachweis mit Uhrzeit läuft weiter zu genau diesem Zeitpunkt ab', () => {
    const { V } = ladeKern();
    const g = (jetzt) => V.nachweisGueltigkeit({ validUntil: '2026-12-22T10:00:00Z' }, new Date(jetzt)).abgelaufen;
    assert.equal(g('2026-12-22T09:59:00Z'), false);
    assert.equal(g('2026-12-22T10:01:00Z'), true);
  });

  test('[Frist·letzter Tag·Klasse] der Kern rundet Tage nur zwischen zwei Kalendertagen (_erTageBis)', () => {
    const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
    assert.deepEqual(orte(kern), ['_erTageBis'], 'eine Uhrzeit gegen einen Kalendertag gerundet, verkürzt den letzten Tag');
    // Rot-Beweis: die frühere Rechnung, in den Kern zurückgesetzt, wird an ihrem Ort gemeldet.
    const kopf = '\nfunction _fristHinweisFuerFeld(';
    assert.equal(kern.split(kopf).length, 2, 'Vorbedingung: der Fristhinweis steht genau einmal im Kern');
    const frueher = kern.replace(kopf, () => '\nfunction _fristHinweisAlt(ziel, jetzt) {\n  return Math.round((ziel - jetzt) / 86400000);\n}' + kopf);
    assert.ok(orte(frueher).includes('_fristHinweisAlt'), 'die frühere Rechnung bliebe unbemerkt');
  });
}
