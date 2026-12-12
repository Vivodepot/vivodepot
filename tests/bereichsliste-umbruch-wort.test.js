'use strict';   // deckel-vorlauf: zählt — Verbot über den ganzen Kern-Text (09.12.2026; die Wagenstufe wählt sie bei jeder Kern-Änderung)
/* bereichsliste-umbruch-wort.test.js — die Liste eines Bereichs bricht am Handy nicht mitten im Wort (02.12.2026).
   Anlass: Bei 375 px stand in der Unterzeile „Ausweisdokume|nte“, „Familienst|and“, „Steuerkla|sse“, „Geburtsurk|unde“. Ursache war
   `overflow-wrap: anywhere` an .bereich-liste-inhalt, während der Titel nicht schrumpfen durfte (flex-shrink: 0): die Unterzeile wurde schmaler als
   ihr längstes Wort und brach an beliebiger Stelle. Jetzt teilen Titel und Unterzeile die Zeile, ein langes Wort trennt die Silbentrennung
   der Sprache (hyphens: auto, lang am Dokument), `overflow-wrap: break-word` greift nur, wo auch die Trennung nicht reicht.
   Gelesen werden die Quelle (tools/erscheinung/stil/grundlage.css, Block für schmale Breite) und die drei gebauten Erscheinungsbild-Module.
   Rot-Beweis: gegen die Quelle vor dem Fix schlagen alle Fälle an. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const lies = (p) => fs.readFileSync(path.join(wurzel, p), 'utf8');

function regel(css, selektor) {
  const re = new RegExp('(^|[\\s}])' + selektor.replace(/[.+]/g, (z) => '\\' + z) + '\\s*\\{([^}]*)\\}', 'g');
  return [...css.matchAll(re)].map((m) => m[2]);
}
function schmalerBlock(css) {
  const i = css.indexOf('.eintragebereich[data-detail-offen] > .bereich-liste { display: none; }');
  assert.ok(i > 0, 'Block für schmale Breite der Bereichsliste nicht gefunden');
  return css.slice(i, css.indexOf('\n  }', i));
}

function pruefe(css, wo) {
  const block = schmalerBlock(css);
  const inhalt = regel(block, '.bereich-liste-inhalt');
  const titel = regel(block, '.bereich-liste-titel');
  assert.equal(inhalt.length, 1, wo + ': genau eine Regel für .bereich-liste-inhalt am Handy');
  assert.doesNotMatch(inhalt[0], /overflow-wrap:\s*anywhere|word-break:\s*break-all/, wo + ': die Unterzeile bricht an beliebiger Stelle');
  assert.match(inhalt[0], /hyphens:\s*auto/, wo + ': ohne Silbentrennung bricht ein langes Wort nicht an einer Silbe');
  assert.doesNotMatch(inhalt[0], /min-width:\s*0/, wo + ': die Unterzeile darf nicht schmaler werden als ihr längstes Silbenstück');
  for (const t of titel) assert.doesNotMatch(t, /flex-shrink:\s*0|flex:\s*0 0/, wo + ': der Titel hält die ganze Zeile fest');
}

test('[Bereichsliste·Umbruch] die Quelle trennt am Handy nach Silben, nicht an beliebiger Stelle', () => {
  pruefe(lies('tools/erscheinung/stil/grundlage.css'), 'grundlage.css');
});

test('[Bereichsliste·Umbruch] die drei gebauten Erscheinungsbild-Module tragen dieselbe Regel', () => {
  for (const id of ['heute', 'salbei-glas', 'dummy']) {
    const modul = JSON.parse(lies('tools/erscheinung/erscheinungsbild-' + id + '-modul.json'));
    const css = JSON.stringify(modul).includes('bereich-liste-inhalt') ? Object.values(modul.stil || {}).filter((v) => typeof v === 'string').join('\n') : '';
    assert.ok(css.includes('.bereich-liste-inhalt'), id + ': Regel der Bereichsliste im Modul nicht gefunden');
    pruefe(css, 'Modul ' + id);
  }
});

test('[Bereichsliste·Umbruch] das Dokument trägt seine Sprache, damit die Silbentrennung greift', () => {
  assert.match(lies('vivodepot.html'), /<html lang="[a-z]{2}/, 'ohne lang am Dokument trennt hyphens: auto nicht');
});
