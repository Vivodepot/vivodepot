'use strict';
/* geruest-anordnung-pruefen.test.js — Ratsche „Anordnung im Gerüst“ (U2-ADR-473 W6, 05.10.2026)
   Hält tools/geruest-anordnung-pruefen.js: der echte Kern entspricht der Grundlinie, und jede Form, Rahmen-Markup fest zu schreiben,
   wird erkannt — nach Regel, nicht nach Namen (Bedingungen der Gegenlesung 1–4). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const W = require('../tools/geruest-anordnung-pruefen.js');

const REPO = path.join(__dirname, '..');
const KERN = require('../tools/lib/ab-werk-listen.js').gefuelltLesen(path.join(REPO, 'vivodepot.html'));
const GL = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'geruest-anordnung-grundlinie.json'), 'utf8'));
const mitSkript = (js) => KERN.replace('</body>', '<script>\n' + js + '\n</script>\n</body>');
const neue = (html, opt) => W.abgleichen(W.messen(html, opt), GL).filter((f) => f.startsWith('neu'));

test('[Anordnung im Gerüst] der echte Kern entspricht der Grundlinie genau', () => {
  assert.deepEqual(W.abgleichen(W.messen(KERN), GL), []);
  assert.ok(GL.funktionen.length > 0 && GL.kopf.anzahl > 0 && GL.tabLeiste.anzahl > 0, 'Testvoraussetzung: es gibt Bestand');
});

test('[Anordnung im Gerüst·Rot-Beweis] jeder Schreibweg in den Rahmen wird erkannt, direkt und über einen Alias', () => {
  const formen = {
    'innerHTML direkt': "function probeA() { document.getElementById('sidebar').innerHTML = '<b>x</b>'; }",
    'innerHTML +=': "function probeB() { document.querySelector('.topbar').innerHTML += '<i>y</i>'; }",
    'outerHTML': "function probeC() { document.getElementById('app-fuss').outerHTML = '<footer></footer>'; }",
    'insertAdjacentHTML': "function probeD() { document.getElementById('app-fuss').insertAdjacentHTML('beforeend', '<span>z</span>'); }",
    'appendChild über const-Alias': "function probeE() { const sb = document.getElementById('sidebar'); const b = document.createElement('button'); sb.appendChild(b); }",
    'append über let-Alias, später zugewiesen': "function probeF() { let t; t = document.querySelector('#bottom-tabs'); t.append(document.createElement('a')); }",
    'replaceChildren': "const probeG = () => { const f = document.querySelector('.app-fuss'); f.replaceChildren(document.createElement('p')); };",
    'prepend': "async function probeH() { const k = document.querySelector('.topbar'); k.prepend(document.createElement('div')); }",
  };
  for (const [name, js] of Object.entries(formen)) {
    const f = neue(mitSkript(js));
    assert.equal(f.length, 1, name + ': ' + JSON.stringify(f));
    assert.match(f[0], /^neu: probe[A-H] schreibt fest in den Rahmen/, name);
  }
});

test('[Anordnung im Gerüst·Rot-Beweis] wer die Layout-Beschreibung nur liest, die Reihenfolge aber fest schreibt, bleibt rot', () => {
  const js = "function probeL() { const L = ERSCHEINUNGSBILD_REGELN.layout; const fach = L.faecher[1]; document.getElementById('sidebar').innerHTML = '<a>Notfall</a><a>Hilfe</a>'; return fach; }";
  assert.equal(neue(mitSkript(js)).length, 1, 'ein Verweis auf das Layout reicht nicht');
  // Gegenprobe: derselbe Schreibweg über einen eingetragenen Layout-Schreiber zählt nicht.
  const gut = "function probeM() { document.getElementById('sidebar').innerHTML = layoutFachSchreiben('seitenrand'); }";
  assert.equal(neue(mitSkript(gut), { schreiber: ['layoutFachSchreiben'] }).length, 0);
  assert.equal(neue(mitSkript(gut)).length, 1, 'ohne Eintrag in LAYOUT_SCHREIBER bleibt auch er rot');
});

test('[Anordnung im Gerüst·Rot-Beweis] ein neues Element im statischen Kopf ist rot, ein verschobener Zeilenbereich nicht', () => {
  const neuesElement = KERN.replace(/(<header\s+class="topbar"[^>]*>)/, '$1<button id="tb-probe" class="probe">x</button>');
  assert.ok(W.abgleichen(W.messen(neuesElement), GL).some((f) => f === 'neu im statischen Markup (kopf): button#tb-probe.probe'));
  const verschoben = KERN.replace('<body', '\n\n\n\n<!-- Zeilen davor -->\n<body');
  assert.deepEqual(W.abgleichen(W.messen(verschoben), GL), []);
  const neuInTabs = KERN.replace(/(<nav\s+class="bottom-tabs"[^>]*>)/, '$1<a id="bt-probe">x</a>');
  assert.ok(W.abgleichen(W.messen(neuInTabs), GL).some((f) => f.startsWith('neu im statischen Markup (tabLeiste)')));
});

test('[Anordnung im Gerüst·Rot-Beweis] eine Funktion, die nicht mehr fest schreibt, lässt die Grundlinie als Luft stehen', () => {
  const gl = JSON.parse(JSON.stringify(GL)); gl.funktionen.push('gibtEsNicht');
  assert.ok(W.abgleichen(W.messen(KERN), gl).includes('Luft: gibtEsNicht schreibt nicht mehr fest — Grundlinie senken (--grundlinie-schreiben)'));
});

test('[Anordnung im Gerüst] Schutz ist eine benannte Liste mit Grund, nicht still im Grundbestand', () => {
  for (const s of GL.schutz) {
    assert.ok(s.name && s.grund && s.grund.length > 20, JSON.stringify(s));
    assert.ok(!GL.funktionen.includes(s.name), s.name + ' steht doppelt');
  }
  // Die Liste ist seit der Seite „Über und Hinweise“ (1.11.2026) leer — der Fall „Eintrag ohne Grund“ wird an einem erfundenen Namen gezeigt.
  const ohneGrund = JSON.parse(JSON.stringify(GL)); ohneGrund.schutz = [{ name: 'schutzOhneBegruendung' }];
  assert.ok(W.abgleichen(W.messen(KERN), ohneGrund).includes('Schutz ohne Grund: schutzOhneBegruendung'));
});

