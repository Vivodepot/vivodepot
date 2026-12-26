'use strict';
/* trefferflaechen-handbuch.test.js — Trefferflächen nach dem Designhandbuch (§4 Raster, §10 Zugänglichkeit): am Handy und mit dem Finger
   mindestens 44 px, am Rechner mit Maus ein Knopf 34 px, geschützte Stellen nie unter 24 × 24. Gemessen waren in der ausgelieferten
   Fassung zu klein: der Textknopf „Warum?“ und „Oder lassen Sie sich ein Passwort vorschlagen“ im Anlegen-Dialog, „Alle Anlässe“ in der
   Übersicht (22 px hoch), der Aufklapper „Wofür sind Sub-Depots da?“ (24 px) und die Zweitknöpfe der Einstellungen (Modul einlassen,
   Währungsliste laden).
   Geprüft wird das gebaute Erscheinungsbild-Modul (Stilsatz „dummy“, gelesen über das Modul, nicht über den Pfad der Quelle) und dass die
   betroffenen Knöpfe im Kern die Klassen tragen, an denen die Regeln greifen.
   Rot-Beweis: ohne die Regeln für die Trefferflächen im Stilsatz dummy schlagen die Prüfungen an. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const lies = (p) => fs.readFileSync(path.join(wurzel, p), 'utf8');
const modul = JSON.parse(lies('tools/erscheinung/erscheinungsbild-dummy-modul.json'));
const dummy = (modul.stil && modul.stil.dummy) || '';

// Das Modul trägt die Regeln ohne Kommentare; gesucht wird die Regel je Selektorliste.
function regel(css, selektorliste) {
  const esc = selektorliste.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('(^|\\n)' + esc + '\\s*\\{([^}]*)\\}', 'g');
  return [...css.matchAll(re)].map((m) => m[2]);
}
const KNOPF = '.btn-text, .vd-knopf--text, .btn-sek';
const AUFKLAPPER = '.weitere-angaben-kopf';

test('[Treffer·Handbuch] Textknopf und Zweitknopf messen am Rechner --treffer-knopf (am Handy steigt das Token auf --treffer)', () => {
  assert.ok(regel(dummy, KNOPF).some((r) => /min-height:\s*var\(--treffer-knopf\)/.test(r)),
    KNOPF + ': keine Mindesthöhe aus dem Token --treffer-knopf im Stilsatz dummy des Moduls');
});

test('[Treffer·Handbuch] der Aufklapper „Weitere Angaben“ trägt die Höhe der Elementvorlage aufklapper (--treffer)', () => {
  assert.ok(regel(dummy, AUFKLAPPER).some((r) => /min-height:\s*var\(--treffer\)/.test(r)),
    AUFKLAPPER + ': keine Mindesthöhe aus dem Token --treffer im Stilsatz dummy des Moduls');
});

test('[Treffer·Handbuch] die Regeln ändern nur die Höhe (Optik bleibt), nur aus Tokens, ohne !important', () => {
  const rumpf = [...regel(dummy, KNOPF), ...regel(dummy, AUFKLAPPER)].filter((r) => /--treffer/.test(r));
  assert.ok(rumpf.length >= 2, 'die Trefferflächen-Regeln fehlen');
  for (const r of rumpf) {
    const eigenschaften = r.split(';').map((d) => d.split(':')[0].trim()).filter(Boolean);
    assert.deepEqual(eigenschaften, ['min-height'], 'die Regel ändert mehr als die Höhe: ' + r);
    assert.doesNotMatch(r, /!important/);
    assert.doesNotMatch(r, /\b\d+(\.\d+)?(px|rem|em)\b/, 'freie Länge statt Token: ' + r);
  }
});

test('[Treffer·Handbuch] der Stilsatz dummy des Moduls trägt kein !important und keinen Notfall-Selektor', () => {
  assert.doesNotMatch(dummy, /!important/);
  assert.doesNotMatch(dummy, /notfall/i);
});

test('[Treffer·Handbuch] die gemessenen Knöpfe tragen im Kern die Klassen, an denen die Regeln greifen', () => {
  const kern = lies('vivodepot.html');
  const muss = [
    [/class="btn-text" id="id-pw-warum"/, '„Warum?“ im Anlegen-Dialog'],
    [/class="btn-text" id="id-pw-vorschlag-knopf"/, 'Passwort-Vorschlag im Anlegen-Dialog'],
    [/class="btn-text" data-uebersicht-alle-anlaesse="1"/, '„Alle Anlässe“ in der Übersicht'],
    [/class="[^"]*\bbtn-sek\b[^"]*" id="einst-modul-einlassen"/, 'Modul einlassen in den Einstellungen'],
    [/class="[^"]*\bbtn-sek\b[^"]*" id="einst-official-list-load"/, 'Währungsliste laden in den Einstellungen'],
    [/class="weitere-angaben-kopf" id="' \+ escapeAttr\(kopfId\)/, 'Kopf des Aufklappers „Weitere Angaben“'],
  ];
  for (const [re, was] of muss) assert.match(kern, re, was + ': die Klasse fehlt, die Regel greift nicht');
});
