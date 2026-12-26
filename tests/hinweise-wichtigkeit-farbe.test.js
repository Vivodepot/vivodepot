'use strict';
/* hinweise-wichtigkeit-farbe.test.js — Hinweise und Zustände sind nach Wichtigkeit eingefärbt, nach der gängigen Konvention:
   kritisch rot, Warnung gelb/orange, Information neutral (Salbei-Fläche der Hinweisbox), erledigt grün
   (Produktentscheidung 17.11.2026, Hinweise nach Wichtigkeit). Geprüft wird die Zuordnung an der Quelle:
   - die Gestaltungsdefinition (tools/erscheinung/definition.json): welche Elementart welche Farb-Tokens trägt;
   - die Tokens (tools/erscheinung/vd-formate.css): der Farbton jedes Tokens liegt im Bereich seiner Stufe;
   - das Schutz-CSS des Kerns: die Speicheranzeige und der Hinweis „Keine Sicherungskopie“ stehen in den kritischen Zuständen rot
     (Module dürfen Warnfarben nicht setzen, darum stehen diese Regeln im Kern).
   Rot-Beweis: eine Warnmarke auf Salbei, eine Fehlermarke auf Bernstein und ein Token Rot im grünen Bereich fallen durch. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const lies = (p) => fs.readFileSync(path.join(wurzel, p), 'utf8');
const DEFINITION = JSON.parse(lies('tools/erscheinung/definition.json'));
const FORMATE = lies('tools/erscheinung/vd-formate.css');

// Stufe → erlaubte Farb-Tokens für Fläche und Schrift.
const STUFEN = {
  kritisch: { flaeche: ['--fehler-flaeche', '--error'], schrift: ['--error', '--feld-fehler-schrift', '--auf-fehler-kern'] },
  warnung: { flaeche: ['--flaeche-warnung'], schrift: ['--warten-text'] },
  information: { flaeche: ['--flaeche-hinweis', '--flaeche-neutral'], schrift: ['--ink', '--ink2', '--ink3'] },
  erledigt: { flaeche: ['--salbei-light'], schrift: ['--link', '--salbei-dunkel'] },
};
// Elementart → Stufe.
const ZUORDNUNG = {
  'status-marke-fehlt': 'kritisch',
  'fehlermeldung': 'kritisch',
  'status-marke-warten': 'warnung',
  'hinweis': 'information',
  'hinweisbox': 'information',
  'status-marke': 'information',
  'status-marke-ok': 'erledigt',
};
// Farbton (Grad) je Stufe für das Leit-Token: rot, gelb/orange, grün.
const TON = { kritisch: [[0, 20], [340, 360]], warnung: [[20, 55]], erledigt: [[60, 150]] };
const LEIT = { kritisch: ['--error', '--fehler-flaeche', '--feld-fehler-schrift'], warnung: ['--warten-text', '--gold-soft', '--warning'], erledigt: ['--salbei-dunkel', '--salbei-light'] };

const tokens = (wert) => [...String(wert).matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]);

function pruefeArt(art, regeln, stufe) {
  const s = STUFEN[stufe];
  const flaeche = tokens(regeln.background || regeln['background-color'] || '');
  const schrift = tokens(regeln.color || '');
  for (const t of flaeche) assert.ok(s.flaeche.includes(t), art + ' (' + stufe + '): Fläche ' + t + ' gehört nicht zur Stufe');
  for (const t of schrift) assert.ok(s.schrift.includes(t), art + ' (' + stufe + '): Schrift ' + t + ' gehört nicht zur Stufe');
  assert.ok(flaeche.length + schrift.length > 0, art + ': keine Farbe gefunden');
}

function farbton(hex) {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (d === 0) return null;
  let t = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  t *= 60;
  return t < 0 ? t + 360 : t;
}
function tokenWert(name, css) {
  const m = new RegExp(name.replace(/[-]/g, '\\-') + ':\\s*([^;]+);').exec(css);
  if (!m) return null;
  const v = m[1].trim();
  const ref = /^var\((--[\w-]+)\)$/.exec(v);
  return ref ? tokenWert(ref[1], css) : v;
}

test('[Wichtigkeit·Definition] jede Hinweis- und Zustandsart trägt die Farben ihrer Stufe', () => {
  const arten = new Map(DEFINITION.vorlagen.elemente.map((e) => [e.art, e]));
  for (const [art, stufe] of Object.entries(ZUORDNUNG)) {
    assert.ok(arten.has(art), 'Elementart fehlt in der Definition: ' + art);
    pruefeArt(art, arten.get(art).regeln, stufe);
  }
});

test('[Wichtigkeit·Tokens] Rot ist rot, Warnung gelb/orange, erledigt grün', () => {
  for (const [stufe, namen] of Object.entries(LEIT)) {
    for (const n of namen) {
      const v = tokenWert(n, FORMATE);
      assert.ok(v && /^#[0-9a-f]{6}$/i.test(v), n + ': kein Hex-Wert in vd-formate.css (' + v + ')');
      const t = farbton(v);
      assert.ok(t !== null && TON[stufe].some(([a, b]) => t >= a && t <= b), n + ' (' + stufe + '): Farbton ' + Math.round(t) + '° liegt außerhalb ' + JSON.stringify(TON[stufe]));
    }
  }
});

test('[Wichtigkeit·Kern] Speicheranzeige und „Keine Sicherungskopie“ stehen in den kritischen Zuständen rot', () => {
  const kern = require('../tools/lib/grundstil.js').mitGrundstil(lies('vivodepot.html'));
  const schutz = /<style id="schutz-stil">([\s\S]*?)<\/style>/.exec(kern);
  assert.ok(schutz, 'kein Schutz-CSS im Grundstil');
  const css = schutz[1];
  assert.match(css, /\.tb-save-status:is\(\.ist-ungespeichert, \.ist-unbestaetigt, \.ist-keine-datei\) \{ color: var\(--error\) !important; background: var\(--fehler-flaeche\) !important;/,
    'die Speicheranzeige ohne aktuelle Datei steht nicht rot');
  assert.match(css, /\.tb-save-status\.ist-fehlgeschlagen \{[^}]*background: var\(--error\) !important;/, 'ein Fehlschlag beim Speichern steht nicht rot');
  assert.match(css, /\.erledigen-whc\[data-erledigen-sicherung\] \{ background: var\(--fehler-flaeche\) !important; border-color: var\(--error\) !important; \}/,
    '„Keine Sicherungskopie“ steht nicht rot');
  assert.doesNotMatch(css, /\.tb-save-status\.ist-gespeichert \{[^}]*(--error|--fehler-flaeche|--flaeche-warnung)/, 'der gesicherte Zustand trägt eine Warnfarbe');
});

test('[Wichtigkeit·Rot-Beweis] falsche Zuordnungen fallen durch', () => {
  assert.throws(() => pruefeArt('status-marke-warten', { background: 'var(--salbei-light)', color: 'var(--link)' }, 'warnung'));
  assert.throws(() => pruefeArt('status-marke-fehlt', { background: 'var(--flaeche-warnung)', color: 'var(--warten-text)' }, 'kritisch'));
  assert.throws(() => pruefeArt('hinweisbox', { background: 'var(--fehler-flaeche)' }, 'information'));
  const t = farbton('#4f6539');
  assert.ok(!TON.kritisch.some(([a, b]) => t >= a && t <= b), 'Salbei läge im roten Bereich');
});
