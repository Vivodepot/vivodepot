'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Test — Wächter gegen ungültige CSS-Eigenschaftsnamen (K4 Zug 3, 10.08.2026)
   ────────────────────────────────────────────────────────────────────────
   Anlass: `grid-template- columns` (Leerzeichen im Property-Namen) stand
   jahrelang unbemerkt im Kern — ungültige, wirkungslose CSS-Regel, kein
   Linter deckte das <style>-Element ab. Der Wächter
   (`tools/css-eigenschaftsnamen-pruefen.js`) sucht Deklarationsanfänge mit
   einem mehrwortigen Property-Namen — das ist in gültigem CSS nie der Fall.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const fs = require('node:fs');
const { kernMitHeute } = require('./helfer/kern-mit-erscheinungsbild.js');   // v894: das Stylesheet kommt mit dem Erscheinungsbild
const { styleOhneKommentare, ungueltigeEigenschaftsnamen, erscheinungsbildQuellen } = require('../tools/css-eigenschaftsnamen-pruefen.js');

test('[K4 Zug 3] echter Kern: kein mehrwortiger CSS-Eigenschaftsname', () => {
  const { html } = ladeKern();
  assert.deepEqual(ungueltigeEigenschaftsnamen(html), []);
});

test('[K4 Zug 3] Positivkontrolle: das reale Muster (Leerzeichen nach Bindestrich) wird gefunden', () => {
  const quelle = '<style>.a { grid-template- columns: 1fr 1fr; color: red; }</style>';
  const funde = ungueltigeEigenschaftsnamen(quelle);
  assert.equal(funde.length, 1);
  assert.equal(funde[0].name, 'grid-template- columns');
});

test('[K4 Zug 3] Positivkontrolle: funktioniert auch innerhalb von @media (keine echte Klammertiefe nötig)', () => {
  const quelle = '<style>@media (max-width: 720px) { .a { background- color: blue; } }</style>';
  const funde = ungueltigeEigenschaftsnamen(quelle);
  assert.equal(funde.length, 1);
  assert.equal(funde[0].name, 'background- color');
});

test('[K4 Zug 3] Negativkontrolle: derselbe Selektor korrekt geschrieben bleibt grün', () => {
  const quelle = '<style>.a { grid-template-columns: 1fr 1fr; color: red; }</style>';
  assert.deepEqual(ungueltigeEigenschaftsnamen(quelle), []);
});

test('[K4 Zug 3] Negativkontrolle: Custom Properties (--irgendwas) bleiben grün', () => {
  const quelle = '<style>:root { --fokus-breite: 2px; --flaeche-warnung: var(--gold-soft); }</style>';
  assert.deepEqual(ungueltigeEigenschaftsnamen(quelle), []);
});

test('[K4 Zug 3] Negativkontrolle: Kommentare zählen nicht (Abgrenzung)', () => {
  // Deutsche Prosa in Kommentaren enthält reichlich "Wort Wort:" — darf nicht zählen.
  const quelle = '<style>/* Eine Regel: kaputte Eigenschaft hier */ .a { color: red; }</style>';
  assert.deepEqual(ungueltigeEigenschaftsnamen(quelle), []);
});

test('[K4 Zug 3] Negativkontrolle: nur der <style>-Block wird gescannt, nicht <script>', () => {
  const quelle = '<style>.a { color: red; }</style><script>let h = "text: text mit doppelpunkt";</script>';
  assert.deepEqual(ungueltigeEigenschaftsnamen(quelle), []);
});

test('[K4 Zug 3] styleOhneKommentare erreicht echtes CSS (Plausibilität, kein Leerlauf)', () => {
  const css = styleOhneKommentare(kernMitHeute(ladeKern().html));
  assert.ok(css.length > 5000, 'genug CSS extrahiert, kein leerer Lauf');
  assert.ok(css.includes('--fokus:'), 'trifft echte Token-Definitionen');
});

test('[K4 Zug 3·v894] die Erscheinungsbild-Quellen sind gedeckt: heute.css und jeder stil-Teil, alle grün', () => {
  const dateien = erscheinungsbildQuellen().map((d) => d.replace(/\\/g, '/'));
  assert.ok(dateien.some((d) => d.endsWith('tools/erscheinung/heute.css')), 'heute.css wird gelesen');
  assert.ok(dateien.some((d) => d.endsWith('tools/erscheinung/stil/grundlage.css')), 'stil/grundlage.css wird gelesen');
  for (const d of dateien) assert.deepEqual(ungueltigeEigenschaftsnamen(fs.readFileSync(d, 'utf8'), { rohesCss: true }), [], d);
});

test('[K4 Zug 3·v894·Rot-Beweis] rohes CSS (ohne <style>) mit mehrwortigem Namen wird gefunden', () => {
  const funde = ungueltigeEigenschaftsnamen('.a { grid-template- columns: 1fr; }', { rohesCss: true });
  assert.equal(funde.length, 1);
});

/* CSS-TOKEN-OHNE-DEFINITION (23.12.2026): `var(--name)` ohne Rückfallwert auf einen Namen, den niemand definiert, macht die Deklaration
   wirkungslos, ohne Meldung. Anlass: --radius-klein fiel am 26.11.2026 aus der Definition, vier Regeln lasen den Namen weiter, alle kleinen
   Knöpfe wurden eckig. Geprüft wird das gebaute Stylesheet je Auslieferung. Als definiert gilt eine Deklaration im Stil oder in den Ebenen des
   Moduls und ein Name, den das Dokument selbst zur Laufzeit setzt (setProperty). Gezählt wird, was eine echte Eigenschaft erreicht, auch über
   die Kette der Token; ein Token, das keine Regel liest, wirkt nirgends. */
function tokenOhneDefinition(css, gesetzt = new Set()) {
  const def = new Map(), regeln = [], funde = new Set();
  for (const [, name, wert] of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(?<=[;{]\s*)([\w-]+)\s*:\s*([^;{}]+)(?=[;}])/g)) {
    if (!name.startsWith('--')) regeln.push([name, wert]);
    else def.set(name, (def.get(name) || []).concat(wert));
  }
  const folgen = (wert, regel, weg) => {
    for (const [, name, ende] of wert.matchAll(/var\(\s*(--[\w-]+)\s*([,)])/g)) {
      if (weg.includes(name)) continue;
      if (def.has(name)) { for (const w of def.get(name)) folgen(w, regel, weg.concat(name)); continue; }
      if (ende === ')' && !gesetzt.has(name)) funde.add(regel + ' → ' + name);
    }
  };
  for (const [name, wert] of regeln) folgen(wert, name + ': ' + wert.trim(), []);
  return [...funde];
}
const styleBloecke = (html) => [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
const laufzeitNamen = (html) => new Set([...html.matchAll(/setProperty\(\s*['"](--[\w-]+)['"]/g)].map((m) => m[1]));
const REPO = require('node:path').join(__dirname, '..');
const lies = (rel) => fs.readFileSync(require('node:path').join(REPO, rel), 'utf8');
const { mitGrundstil } = require('../tools/lib/grundstil.js');
const ebeneText = (werte) => ':root {' + Object.entries(werte || {}).map(([n, w]) => n + ':' + w + ';').join('') + '}';

test('[CSS·Token ohne Definition] App mit jedem Erscheinungsbild: jedes var() ohne Rückfallwert hat eine Definition', () => {
  const kern = mitGrundstil(lies('vivodepot.html'));   // der Grundstil liegt seit „Kern leeren“ im Modul
  for (const id of ['heute', 'salbei-glas', 'dummy']) {
    const m = JSON.parse(lies('tools/erscheinung/erscheinungsbild-' + id + '-modul.json'));
    const css = [styleBloecke(kern), ebeneText(m.basis), ...Object.values(m.stil)].join('\n');
    assert.ok(css.includes('.btn-mini'), 'Vorbedingung: der Stil von ' + id + ' ist gelesen');
    assert.deepEqual(tokenOhneDefinition(css, laufzeitNamen(kern)), [], id);
  }
});

test('[CSS·Token ohne Definition] Lese-App, Studio und die Seiten zum Senden und Empfangen', () => {
  // Der öffentliche Zuschnitt trägt nicht jede dieser Dateien; geprüft wird, was da ist, die Lese-App immer.
  const dateien = ['vivodepot-lesen.html', 'vivodepot-studio.html', 'share/style.css', 'share/anfrage.css', 'share/empfangen.css']
    .filter((d) => fs.existsSync(require('node:path').join(REPO, d)));
  assert.ok(dateien.includes('vivodepot-lesen.html'), 'Vorbedingung: die Lese-App ist gelesen');
  // Lese-App und Studio tragen ihre Gestaltung in Modulen; ohne sie wäre der Vergleich leer.
  const ausModulen = {
    'vivodepot-lesen.html': () => [JSON.parse(lies('tools/lese-erscheinungsbild-modul.json')).stil.join('\n')],
    'vivodepot-studio.html': () => {
      const m = JSON.parse(lies('tools/erscheinung/erscheinungsbild-studio-modul.json')), g = JSON.parse(lies('tools/erscheinung/grundstil/studio-grundstil-modul.json'));
      return [g.geruest, g.schutz, ebeneText(m.basis), ...Object.values(m.stil)];
    },
  };
  for (const d of dateien) {
    const text = lies(d), html = d.endsWith('.html');
    const css = [html ? styleBloecke(text) : text, ...(ausModulen[d] ? ausModulen[d]() : [])].join('\n');
    assert.ok(/var\(/.test(css), 'Vorbedingung: der Stil von ' + d + ' ist gelesen');
    assert.deepEqual(tokenOhneDefinition(css, html ? laufzeitNamen(text) : new Set()), [], d);
  }
});

test('[CSS·Token ohne Definition·Rot-Beweis] der Stand vom 26.11.2026 fällt, auch über die Kette; Rückfallwert und Laufzeit tragen', () => {
  assert.deepEqual(tokenOhneDefinition(':root { --radius-5: 7px; } .btn-mini { border-radius: var(--radius-klein); }'), ['border-radius: var(--radius-klein) → --radius-klein']);
  assert.deepEqual(tokenOhneDefinition(':root { --a: var(--b); --frei: var(--c); } .x { color: var(--a); }'), ['color: var(--a) → --b']);
  assert.deepEqual(tokenOhneDefinition('.x { border-color: var(--weg, var(--auch-weg)); }'), ['border-color: var(--weg, var(--auch-weg)) → --auch-weg']);
  assert.deepEqual(tokenOhneDefinition(':root { --line: #ccc; } .x { border-color: var(--weg, var(--line)); color: var(--person); }', new Set(['--person'])), []);
});
