'use strict';
/* an-kartenrand-felder.test.js — Karten und Felder einer Bereichsseite stehen wie die Seite „Gesundheit“ (Entscheid 02.12.2026).
   Anlass: Bilder bei 1440 px im ausgelieferten Erscheinungsbild. Drei Abweichungen hatten eine Ursache im Stil:
   - Abschnitte, die selbst als Karte stehen („Auch in anderen Bereichen hinterlegt“, die Personenliste in „Meine Menschen“,
     „Dokumente in diesem Bereich“), trugen keinen Innenabstand: Salbei mit Glas legt .sektion ohne Seitenabstand an, das Profil des
     Dummys zeichnet Fläche und Rand wieder, den Abstand nicht.
   - Das mehrzeilige Feld trug keinen Innenabstand, das einzeilige daneben schon (.feld-zeile input, .feld-zeile select).
   - Das Kästchen eines Felds stand im Systemblau, weil kein accent-color für Kästchen allgemein galt.
   - Ein Schalter „auch im Druck“ an einem Blatt gibt es nicht mehr (Rückmeldung zum Blatt 17.12.2026: „hunderte von Kästchen“); was
     mitgeht, entscheidet die Regel der Herausgabe (eigene Probe zur Druckfreigabe am Blatt). Geprüft wird hier, dass keine Stilregel
     und kein Render-Helfer für ihn zurückkommt.
   Gelesen werden die Quelle (tools/erscheinung/stil/grundlage.css), die drei gebauten Erscheinungsbild-Module und die Render-Stellen
   in vivodepot.html.
   Rot-Beweis: gegen die Quelle vor dem Fix schlagen die Fälle zu Kartenrand, mehrzeiligem Feld und Kästchen an; gegen den Kern und die
   Quelle vor dem Rückbau schlägt der Fall zum Schalter „auch im Druck“ an (Regel .blatt-druck-zeile, Helfer _blattDruckSchalterHTML). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const lies = (p) => fs.readFileSync(path.join(wurzel, p), 'utf8');

function regeln(css, selektor) {
  const esc = selektor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('(^|[\\s},])' + esc + '\\s*\\{([^}]*)\\}', 'g');
  return [...css.matchAll(re)].map((m) => m[2]);
}

const KARTE = 'html:not(.high-contrast) #app .content .sektion:not(:has(.feldgruppen-karte))';

function pruefe(css, wo) {
  const karte = regeln(css, KARTE);
  assert.equal(karte.length, 1, wo + ': genau eine Regel für den Innenabstand eines Abschnitts als Karte');
  assert.match(karte[0], /padding:\s*var\(--abstand-gruppe-innen,\s*var\(--space-5\)\)/, wo + ': der Abschnitt als Karte trägt keinen Innenabstand wie die Rubrik-Karte');

  const mehrzeilig = regeln(css, '.feld-zeile textarea');
  assert.ok(mehrzeilig.length >= 1, wo + ': keine Regel für das mehrzeilige Feld');
  assert.ok(mehrzeilig.some((r) => /padding:\s*var\(--space-2\)/.test(r)), wo + ': das mehrzeilige Feld trägt nicht den Innenabstand des einzeiligen');
  assert.ok(mehrzeilig.some((r) => /resize:\s*vertical/.test(r)), wo + ': das mehrzeilige Feld lässt sich in der Breite ziehen');

  const haken = regeln(css, 'input[type="checkbox"], input[type="radio"]');
  assert.ok(haken.some((r) => /accent-color:\s*var\(--salbei-dunkel\)/.test(r)), wo + ': das Kästchen steht ohne Markenfarbe (Systemblau)');

  assert.ok(!/\.blatt-druck(-zeile|-schalter)?\b/.test(css), wo + ': eine Stilregel für den Schalter „auch im Druck“ ist zurück');
}

test('[Kartenrand·Felder] die Quelle trägt Kartenabstand, Feldabstand und Häkchenfarbe', () => {
  pruefe(lies('tools/erscheinung/stil/grundlage.css'), 'grundlage.css');
});

test('[Kartenrand·Felder] die drei gebauten Erscheinungsbild-Module tragen dieselben Regeln', () => {
  for (const id of ['heute', 'salbei-glas', 'dummy']) {
    const modul = JSON.parse(lies('tools/erscheinung/erscheinungsbild-' + id + '-modul.json'));
    const css = Object.values(modul.stil || {}).filter((v) => typeof v === 'string').join('\n');
    assert.ok(css.includes('.feld-zeile'), id + ': Stil des Moduls nicht gefunden');
    pruefe(css, 'Modul ' + id);
  }
});

test('[Kartenrand·Felder] die drei Karten sind Abschnitte ohne Rubrik-Karte, die Regel erreicht sie', () => {
  const kern = lies('vivodepot.html');
  assert.match(kern, /'<div class="sektion sektion-fremd">/, 'Kasten „Auch in anderen Bereichen hinterlegt“ ist kein .sektion mehr');
  assert.match(kern, /'<div class="sektion sektion-mappe dok-liste-karte"/, 'Karte „Dokumente in diesem Bereich“ ist kein .sektion mehr');
  assert.match(kern, /let h = '<div class="feld-liste menschen-register"/, 'Personenliste nicht gefunden');
  assert.match(kern, /<main class="content" id="content"/, 'der Inhalt trägt .content nicht mehr, die Regel griffe nicht');
});

test('[Kartenrand·Felder] am Blatt gibt es keinen Schalter „auch im Druck“: kein Render-Helfer, keine Verdrahtung', () => {
  const kern = lies('vivodepot.html');
  for (const spur of ['_blattDruckSchalterHTML', '_blattDruckZeileHTML', '_mitBlattDruck', 'blattDruckFreigabeSetzen', 'data-blatt-druck', 'blatt-druck-zeile']) {
    assert.ok(!kern.includes(spur), 'der Schalter „auch im Druck“ ist zurück: ' + spur);
  }
});
