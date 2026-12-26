'use strict';
/* an8-11-abstand-umbruch.test.js — Abstand und Umbruch an vier Stellen (Entscheid 03.12.2026), Anlass: Bilder bei 1440 px.
   - Notfallkarte: die Beschriftung lief in ihrer 110-px-Spalte in den Wert hinein („VersichertennummerA…“). Sie bricht jetzt um.
   - Mehrfachauswahl (Patientenverfügung): eine lange Wahl stand in einem Oval und lief über dessen Rand. Der Radius ist jetzt die halbe
     Höhe einer Zeile; mehrzeilig wird die Pille ein gerundetes Rechteck.
   - Eingaben der Assistenten und .feld-input („Selbst zusammenstellen“): flach, ohne Innenabstand. Sie folgen jetzt dem Feldmuster
     (.feld-zeile input: Innenabstand und Feldhöhe).
   - Leerzustand (Sub-Depots): die Box klebte am Knopf darüber. Folgt sie auf ein Element, steht sie mit Abstand darunter.
   Gelesen werden die Quelle (tools/erscheinung/stil/grundlage.css) und die drei gebauten Erscheinungsbild-Module; die Profile darüber
   dürfen die Regeln nicht zurücknehmen. Die Notfallkarte ist vor dem Erscheinungsbild geschützt; ihre Regel steht im Kernstil
   (vivodepot.html).
   Rot-Beweis: dieselbe Prüfung gegen die Quelle ohne die vier Regeln meldet jede Stelle. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const lies = (p) => fs.readFileSync(path.join(wurzel, p), 'utf8');
// Der Kernstil steht im Grundstil-Modul; gelesen wird der Kern mit eingesetztem Text.
const kernstil = () => require('../tools/lib/grundstil.js').mitGrundstil(lies('vivodepot.html'));

/* Alle Regelkörper, deren Selektorliste einen Eintrag genau gleich `eintrag` trägt. */
function koerper(css, eintrag) {
  const ohne = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const aus = [];
  for (const m of ohne.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const liste = m[1].split(/,(?![^(]*\))/).map((s) => s.trim());
    if (liste.includes(eintrag)) aus.push(m[2]);
  }
  return aus;
}
const hat = (css, eintrag, re) => koerper(css, eintrag).some((k) => re.test(k));

function funde(css) {
  const f = [];
  if (!koerper(css, '.feld-mehrfach-pill').some((k) => /border-radius:\s*min\(var\(--radius-pill\),\s*calc\(0\.5lh \+ var\(--space-1\)\)\)/.test(k)))
    f.push('Pille: Radius ist kein halber Zeilenradius');
  for (const e of ['.wizard-eingabe input:not([type="checkbox"]):not([type="radio"])', 'input.feld-input', '.wizard-eingabe select']) {
    if (!hat(css, e, /padding:\s*var\(--space-2\)/) || !hat(css, e, /min-height:\s*var\(--feld-hoehe\)/)) f.push('Feldmuster fehlt: ' + e);
  }
  if (!hat(css, '.wizard-eingabe textarea', /padding:\s*var\(--space-2\)/)) f.push('Feldmuster fehlt: .wizard-eingabe textarea');
  if (!hat(css, '* + :is(.leer-platzhalter, .vd-leerzustand)', /margin-top:\s*var\(--space-4\)/)) f.push('Leerzustand ohne Abstand');
  return f;
}

/* Spätere Regeln eines Profils, die die neue Regel für dieselbe Stelle zurücknehmen. */
function zuruecknahmen(css) {
  const f = [];
  const ohne = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of ohne.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = m[1]; const k = m[2];
    if (/\.feld-mehrfach-pill(?![-\w])/.test(sel) && /border-radius:\s*var\(--radius-pill\)/.test(k)) f.push('Pille rund: ' + sel.trim());
  }
  return f;
}

test('[AN-8..11] die Quelle trägt Umbruch und Abstand an allen vier Stellen', () => {
  assert.deepEqual(funde(lies('tools/erscheinung/stil/grundlage.css')), []);
});

test('[AN-8..11] die drei gebauten Module tragen die Regeln, kein Profil nimmt sie zurück', () => {
  for (const id of ['heute', 'salbei-glas', 'dummy']) {
    const modul = JSON.parse(lies('tools/erscheinung/erscheinungsbild-' + id + '-modul.json'));
    const css = Object.values(modul.stil || {}).filter((v) => typeof v === 'string').join('\n');
    assert.ok(css.includes('.feld-zeile'), id + ': Stil des Moduls nicht gefunden');
    assert.deepEqual(funde(css), [], 'Modul ' + id);
    assert.deepEqual(zuruecknahmen(css), [], 'Modul ' + id);
  }
});

test('[AN-8..11·Rot-Beweis] ohne die vier Regeln meldet die Prüfung jede Stelle', () => {
  const alt = lies('tools/erscheinung/stil/grundlage.css')
    .replace('border-radius: min(var(--radius-pill), calc(0.5lh + var(--space-1)));', 'border-radius: var(--radius-pill);')
    .replace('input.feld-input, select.feld-input, .wizard-eingabe input:not([type="checkbox"]):not([type="radio"]), .wizard-eingabe select, ', '')
    .replace('textarea.feld-input, .wizard-eingabe textarea, ', '')
    .replace('  * + :is(.leer-platzhalter, .vd-leerzustand) { margin-top: var(--space-4); }\n', '');
  const f = funde(alt);
  assert.ok(f.includes('Pille: Radius ist kein halber Zeilenradius'));
  assert.ok(f.some((x) => x.startsWith('Feldmuster fehlt: .wizard-eingabe input')));
  assert.ok(f.includes('Feldmuster fehlt: input.feld-input'));
  assert.ok(f.includes('Leerzustand ohne Abstand'));
});

function notfallFunde(kern) {
  const stil = (kern.match(/<style[^>]*>[\s\S]*?<\/style>/g) || []).join('\n');
  return hat(stil, '.quick-card-list dt', /overflow-wrap:\s*anywhere/) && hat(stil, '.quick-card-list dt', /hyphens:\s*auto/)
    ? [] : ['Notfallkarte: Beschriftung bricht nicht um'];
}

test('[AN-11] Notfallkarte: die Beschriftung bricht im Kernstil um und läuft nicht in den Wert', () => {
  assert.deepEqual(notfallFunde(kernstil()), []);
});

test('[AN-11·Rot-Beweis] ohne Umbruch meldet die Prüfung die Notfallkarte', () => {
  const alt = kernstil().replace(' overflow-wrap: anywhere; hyphens: auto; }   /* bricht in der schmalen Spalte um', ' }   /* bricht in der schmalen Spalte um');
  assert.deepEqual(notfallFunde(alt), ['Notfallkarte: Beschriftung bricht nicht um']);
});
