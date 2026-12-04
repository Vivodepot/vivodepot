'use strict';
/* pw-vorschlag-abstand.test.js — Der Knopf „Passwort vorschlagen“ überlappt das Passwortfeld nicht (Entscheid 03.12.2026).
   Anlass: Bild der Sicht „Wiederherstellungs-Code“ bei 1440 px; der Knopf lag über der Unterkante des Felds „Neues Passwort“,
   weil .pw-vorschlag einen negativen oberen Abstand trug. Nur Stil, keine Logik.
   Gelesen werden die Quelle (tools/erscheinung/stil/grundlage.css) und die drei gebauten Erscheinungsbild-Module: keine Regel für
   .pw-vorschlag trägt einen negativen Abstand nach oben.
   Rot-Beweis: die Quelle mit dem alten Abstand meldet die Regel. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const lies = (p) => fs.readFileSync(path.join(wurzel, p), 'utf8');

function negativOben(css) {
  const ohne = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const f = [];
  for (const m of ohne.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!m[1].split(',').some((s) => /(^|\s)\.pw-vorschlag$/.test(s.trim()))) continue;
    const k = m[2];
    const margin = /(?:^|;|\s)margin:\s*([^;]+)/.exec(k);
    const oben = /(?:^|;|\s)margin-top:\s*([^;]+)/.exec(k);
    const erster = margin ? margin[1].trim().split(/\s+(?![^(]*\))/)[0] : null;
    if ((erster && /^(-|calc\(\s*-)/.test(erster)) || (oben && /^(-|calc\(\s*-)/.test(oben[1].trim()))) f.push(m[1].trim());
  }
  return f;
}

test('[Passwort vorschlagen·Abstand] die Quelle zieht den Knopf nicht über das Feld', () => {
  const css = lies('tools/erscheinung/stil/grundlage.css');
  assert.ok(/\.pw-vorschlag \{ margin: var\(--space-2\) 0 var\(--space-4\); \}/.test(css), 'Vorbedingung: die Regel steht mit positivem Abstand');
  assert.deepEqual(negativOben(css), []);
});

test('[Passwort vorschlagen·Abstand] die drei gebauten Module tragen keinen negativen Abstand', () => {
  for (const id of ['heute', 'salbei-glas', 'dummy']) {
    const modul = JSON.parse(lies('tools/erscheinung/erscheinungsbild-' + id + '-modul.json'));
    const css = Object.values(modul.stil || {}).filter((v) => typeof v === 'string').join('\n');
    assert.ok(css.includes('.pw-vorschlag'), id + ': Regel nicht gefunden');
    assert.deepEqual(negativOben(css), [], 'Modul ' + id);
  }
});

test('[Passwort vorschlagen·Abstand·Rot-Beweis] der alte negative Abstand wird gemeldet', () => {
  const alt = lies('tools/erscheinung/stil/grundlage.css')
    .replace('.pw-vorschlag { margin: var(--space-2) 0 var(--space-4); }', '.pw-vorschlag { margin: calc(-1 * var(--space-2)) 0 var(--space-4); }');
  assert.deepEqual(negativOben(alt), ['.pw-vorschlag']);
});
