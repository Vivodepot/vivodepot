'use strict';
/* ═════════════════════════════════════════════════════════════════
   Weitergabe-Passwörter: nur „stark“ beim Setzen (14.12.2026)
   ─────────────────────────────────────────────────────────────────
   Entscheidung der Geschäftsführung vom 14.12.2026: schwache Passwörter für Fächer und
   Weitergaben werden abgelehnt. Fach, Empfänger-Datei und QR-Weitergabe werden offline
   geraten, ohne Fehlversuchs-Sperre, und das schwächste Passwort öffnet seinen Ausschnitt.
   Beim SETZEN gilt darum die Stufe „stark“ der Regel vom 18.10.2026 (passwortStaerke): der
   Wortvorschlag oder mindestens 16 Zeichen mit drei Zeichenarten. Das Öffnen prüft nichts;
   ein bestehendes Fach und eine bestehende Datei öffnen weiter. Das eigene Passwort bleibt
   bei pwGrundFehler (12 Zeichen, 08.10.2026, tests/passwort-min12.test.js).

   Drei Teile:
   (1) die Schranke pwWeitergabeFehler: zu kurz, zu schwach, stark;
   (2) die Funktionen, die Datei und QR verschlüsseln, lehnen ein schwaches Passwort ab, bevor
       sie etwas verschlüsseln;
   (3) die Klasse: jede Funktion, die ein Weitergabe-Passwortfeld liest oder einen Weitergabe-
       Schlüssel aus einem Passwort ableitet, ruft pwWeitergabeFehler — mit Rot-Beweis.
   ═════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const KERN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');

// Felder, in die ein Weitergabe-Passwort getippt wird (nicht die Bestätigungsfelder).
const FELDER_WEITERGABE = ['kreis-pw', 'kreis-qr-pw', 'kreis-fach-pw'];
// Funktionen, die aus einem Weitergabe-Passwort einen Schlüssel ableiten.
const SCHLUESSEL_WEGE = ['empfaengerDateiErzeugen', 'empfaengerQrPayloadBauen', 'empfaengerkreisFachEinrichten'];

function funktionsKoerper(quelltext) {
  const koerper = new Map();
  const re = /^(?:async\s+)?function\s+([A-Za-z0-9_$]+)\s*\(/gm;
  const treffer = [...quelltext.matchAll(re)];
  treffer.forEach((m, i) => {
    const ende = i + 1 < treffer.length ? treffer[i + 1].index : quelltext.length;
    koerper.set(m[1], quelltext.slice(m.index, ende));
  });
  return koerper;
}

function wegeOhneSchranke(quelltext) {
  const leser = new RegExp('document\\.getElementById\\(\\s*[\'"](' + FELDER_WEITERGABE.join('|') + ')[\'"]\\s*\\)\\s*\\|\\|\\s*\\{\\}\\)\\.value');
  const fehlend = [];
  const lesend = [];
  for (const [name, k] of funktionsKoerper(quelltext)) {
    const liest = leser.test(k) || SCHLUESSEL_WEGE.includes(name);
    if (!liest) continue;
    lesend.push(name);
    if (!/\bpwWeitergabeFehler\(/.test(k)) fehlend.push(name);
  }
  return { fehlend, lesend };
}

test('[Weitergabe·Schranke] zu kurz, zu schwach, stark', () => {
  const { V } = ladeKern();
  assert.equal(typeof V.pwWeitergabeFehler, 'function', 'pwWeitergabeFehler steht im Kern');
  assert.equal(V.pwWeitergabeFehler(''), 'kurz');
  assert.equal(V.pwWeitergabeFehler('Abcdefgh1!x'), 'kurz', '11 Zeichen');
  assert.equal(V.pwWeitergabeFehler('abcdefghijklmnop'), 'schwach', '16 Zeichen, eine Zeichenart');
  assert.equal(V.pwWeitergabeFehler('Abcdefghijklmnop'), 'schwach', '16 Zeichen, zwei Zeichenarten');
  assert.equal(V.pwWeitergabeFehler('Abcdefghijk12'), 'schwach', '13 Zeichen, drei Zeichenarten: 12 bis 15 bleiben „mittel“');
  assert.equal(V.pwWeitergabeFehler('Abcdefghijklmn12'), null, '16 Zeichen, drei Zeichenarten');
  const vorschlag = V.passwortVorschlag();
  assert.equal(V.pwWeitergabeFehler(vorschlag), null, 'der Wortvorschlag: ' + vorschlag);
});

test('[Weitergabe·Funktion] Datei und QR lehnen ein schwaches Passwort ab, bevor sie verschlüsseln', async () => {
  const { V } = ladeKern();
  const kreis = { id: 'k1', name: 'Familie', unterfelder: [] };
  for (const fn of ['empfaengerDateiErzeugen', 'empfaengerQrPayloadBauen']) {
    await assert.rejects(() => V[fn](kreis, 'abcdefghijklmnop'), (e) => {
      assert.match(String(e && e.message), /zu schwach.*Passwort vorschlagen/, fn + ': Ablehnung verweist auf den Wortvorschlag, nicht ein anderer Fehler');
      return true;
    }, fn);
  }
});

test('[Weitergabe·Klasse] jeder Weitergabe-Setzweg ruft pwWeitergabeFehler', () => {
  const { fehlend, lesend } = wegeOhneSchranke(KERN);
  for (const w of SCHLUESSEL_WEGE) assert.ok(lesend.includes(w), 'Schlüsselweg gefunden: ' + w);
  assert.ok(lesend.length >= SCHLUESSEL_WEGE.length + 3, 'die drei Dialoge (Datei, QR, Fach) gefunden: ' + lesend.join(', '));
  assert.deepEqual(fehlend, [], 'Setzwege ohne Schranke');
  // Die Ablehnung verweist auf „Passwort vorschlagen“: jeder der drei Dialoge trägt den Knopf (Form ohne `schlicht`).
  for (const feld of FELDER_WEITERGABE) assert.ok(KERN.includes("pwVorschlagHTML('" + feld + "')"), 'der Dialog zu #' + feld + ' zeigt „Passwort vorschlagen“');
});

test('[Weitergabe·Klasse·Rot-Beweis] ein Setzweg ohne Schranke fällt auf', () => {
  const start = KERN.indexOf('async function empfaengerDateiErzeugen(');
  const i = KERN.indexOf('pwWeitergabeFehler(', start);
  assert.ok(start >= 0 && i > start, 'Vorbedingung: empfaengerDateiErzeugen ruft die Schranke');
  const kopie = KERN.slice(0, i) + 'pwXFehler(' + KERN.slice(i + 'pwWeitergabeFehler('.length);
  assert.ok(wegeOhneSchranke(kopie).fehlend.includes('empfaengerDateiErzeugen'), 'die Messung erkennt den fehlenden Aufruf');
});
