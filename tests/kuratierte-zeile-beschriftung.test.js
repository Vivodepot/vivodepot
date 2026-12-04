'use strict';
/* ═════════════════════════════════════════════════════════════════════
   Die kuratierte Zeile: Kommentar und Verhalten sagen dasselbe (Befund KOMMENTAR-WIDERSPRUCH-KURATIERTE-ZEILE, 10.10.2026)
   ─────────────────────────────────────────────────────────────────────
   In einer kuratierten Zeile (`zusammenfassungFelder`) tragen im Kern nur Datum und Häkchen ihre Beschriftung; ja/nein und die
   übrigen Werte stehen allein (U2-ADR-497 Punkt 5). Der Kommentar an listenEintragZusammenfassung sagte „nur ja/nein und Datum“.
   Geprüft: das Verhalten an beiden Funktionen und der Wortlaut des Kommentars, je mit Rot-Beweis.
   ═════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const JA_NEIN = [{ wert: 'ja', label: 'ja' }, { wert: 'nein', label: 'nein' }];
const FELD = {
  id: 'probe',
  typ: 'liste',
  zusammenfassungFelder: ['vorhanden', 'datum', 'haken', 'bank'],
  unterFelder: [
    { id: 'vorhanden', typ: 'auswahl', label: 'Vorhanden', optionen: JA_NEIN },
    { id: 'datum', typ: 'datum', label: 'Datum' },
    { id: 'haken', typ: 'checkbox', label: 'Beglaubigt' },
    { id: 'bank', typ: 'text', label: 'Institut' },
  ],
};
const EINTRAG = { vorhanden: 'ja', datum: '2026-10-09', haken: true, bank: 'Bank' };
const SOLL = 'ja · Datum: 09.10.2026 · Beglaubigt · Bank';
const SOLL_TEILE = [{ label: '', text: 'ja' }, { label: 'Datum', text: '09.10.2026', datum: true }, { label: 'Beglaubigt', text: '' }, { label: '', text: 'Bank' }];

const KOMMENTAR_SOLL = 'Dort tragen nur Datum und Häkchen ihre Beschriftung, ja/nein und die übrigen Werte stehen allein.';
const KOMMENTAR_ALT = 'tragen dort nur ja/nein und Datum ihre Beschriftung';
function kommentarFunde(quelle) {
  const f = [];
  if (quelle.split(KOMMENTAR_SOLL).length !== 2) f.push('der Satz zum Verhalten steht nicht genau einmal im Kern');
  if (quelle.includes(KOMMENTAR_ALT)) f.push('der alte Satz steht noch im Kern');
  return f;
}

test('[Kuratierte Zeile] nur Datum und Häkchen tragen ihre Beschriftung, ja/nein und die übrigen Werte stehen allein', () => {
  const { V } = ladeKern();
  assert.equal(V.listenEintragZusammenfassung(FELD, EINTRAG), SOLL);
  assert.deepEqual(JSON.parse(JSON.stringify(V.listenEintragTeile(FELD, EINTRAG))), SOLL_TEILE);
});

test('[Kuratierte Zeile·Rot-Beweis] eine Zeile ohne die Kuratierung trägt jede Beschriftung, das fällt auf', () => {
  const { V } = ladeKern();
  const offen = { ...FELD };
  delete offen.zusammenfassungFelder;
  assert.notEqual(V.listenEintragZusammenfassung(offen, EINTRAG), SOLL);
});

test('[Kuratierte Zeile] der Kommentar sagt, was der Code tut', () => {
  assert.deepEqual(kommentarFunde(fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8')), []);
});

test('[Kuratierte Zeile·Rot-Beweis] der alte Satz und ein fehlender Satz fallen auf', () => {
  assert.deepEqual(kommentarFunde(KOMMENTAR_SOLL), []);
  assert.deepEqual(kommentarFunde(KOMMENTAR_SOLL + ' ' + KOMMENTAR_ALT), ['der alte Satz steht noch im Kern']);
  assert.deepEqual(kommentarFunde(''), ['der Satz zum Verhalten steht nicht genau einmal im Kern']);
});
