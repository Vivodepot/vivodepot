'use strict';
/* erledigen-kacheln-und-hinweise-nach-dummy.test.js — die Startseite „Was möchten Sie erledigen?“ steht in der Form des freigegebenen
   Dummys vom 13.11.2026 (DESIGN.md: „Flat. Cards have no shadow.“, „cards carry a hairline“; Komponenten kachel und hinweisbox).
   Anlass: Rückmeldung zur ausgelieferten App v1091 (en), die Seite folge nicht den Gestaltungsgrundsätzen.
   Der Block „Zielbild 04“ in tools/erscheinung/stil/grundlage.css (11.11.2026, vor dem Dummy) zeichnete die Anlass-Kacheln ohne Rand mit
   Schatten und Rundung 12, die Hinweise als grüne Leiste ohne Rand mit Pillenknopf, und „Keine Sicherungskopie“ grün statt rot
   (Entscheidung 17.11.2026: kritisch ist rot).
   Gelesen werden die Quelle, die drei gebauten Erscheinungsbild-Module und das Schutz-CSS des Kerns (die rote Zeile; „sicherung“ ist für
   Module geschützt).
   Rot-Beweis: gegen die Quelle und die Module des Kanons v1091 schlagen alle drei Fälle an. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const wurzel = path.join(__dirname, '..');
const lies = (p) => fs.readFileSync(path.join(wurzel, p), 'utf8');

function regeln(css, selektor) {
  const esc = selektor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Nur die Regel, deren Selektor genau so am Zeilenanfang oder nach `}` steht, nicht eine Nachfahren-Regel wie `html.dark-mode <selektor>`.
  const re = new RegExp('(^|\\n|\\})[ \\t]*' + esc + '\\s*\\{([^}]*)\\}', 'g');
  return [...css.matchAll(re)].map((m) => m[2]);
}
// Alle Regeln des genauen Selektors zusammen (Grundregel und Fassung in @media).
const letzte = (css, sel) => regeln(css, sel).join(';');

function pruefe(css, wo) {
  const kachel = letzte(css, '.anlass.anlass-seite');
  assert.ok(kachel, wo + ': keine Regel für die Anlass-Kachel');
  assert.match(kachel, /box-shadow:\s*none/, wo + ': die Anlass-Kachel trägt in Ruhe einen Schatten (DESIGN.md „Cards have no shadow“)');
  assert.match(kachel, /border:\s*var\(--karte-rahmen\)/, wo + ': die Anlass-Kachel trägt keine Haarlinie');
  assert.match(kachel, /border-radius:\s*var\(--radius-6\)/, wo + ': die Anlass-Kachel hat nicht die Rundung der Karte');
  assert.match(kachel, /min-height:\s*var\(--mass-kachel\)/, wo + ': die Anlass-Kachel hat nicht die Höhe der Kachel');

  const hinweis = letzte(css, '.erledigen-whc');
  assert.match(hinweis, /background:\s*var\(--flaeche-hinweis\)/, wo + ': der Hinweis steht nicht auf der Hinweisfläche');
  assert.match(hinweis, /border:\s*1px solid var\(--salbei-rand\)/, wo + ': der Hinweis trägt keine Linie wie die Hinweisbox');
  assert.match(hinweis, /border-radius:\s*var\(--radius-6\)/, wo + ': der Hinweis hat nicht die Rundung der Hinweisbox');
  const knopf = letzte(css, '.erledigen-whc .btn');
  assert.doesNotMatch(knopf, /radius-pill|flaeche-hover/, wo + ': der Knopf im Hinweis ist eine Pille statt des Nebenknopfs');

}

test('[Erledigen·Dummy] die Quelle zeichnet Kacheln flach mit Linie und Hinweise nach Wichtigkeit', () => {
  pruefe(lies('tools/erscheinung/stil/grundlage.css'), 'grundlage.css');
});

test('[Erledigen·Dummy] die drei gebauten Erscheinungsbild-Module tragen dieselben Regeln', () => {
  for (const id of ['heute', 'salbei-glas', 'dummy']) {
    const modul = JSON.parse(lies('tools/erscheinung/erscheinungsbild-' + id + '-modul.json'));
    const css = Object.values(modul.stil || {}).filter((v) => typeof v === 'string').join('\n');
    assert.ok(css.includes('.erledigen-whc'), id + ': Stil des Moduls nicht gefunden');
    pruefe(css, 'Modul ' + id);
  }
});

test('[Erledigen·Dummy] „Keine Sicherungskopie“ steht rot, im Schutz-CSS des Kerns (ein Modul darf Warnfarben nicht setzen)', () => {
  const kern = require('../tools/lib/grundstil.js').mitGrundstil(lies('vivodepot.html'));
  assert.match(kern, /<div class="erledigen-whc" data-erledigen-sicherung="1" role="note">/, 'die Zeile trägt die Markierung nicht mehr');
  const schutz = /<style id="schutz-stil">([\s\S]*?)<\/style>/.exec(kern);
  assert.ok(schutz, 'kein Schutz-CSS im Grundstil');
  const sicherung = letzte(schutz[1], '.erledigen-whc[data-erledigen-sicherung]');
  assert.match(sicherung, /background:\s*var\(--fehler-flaeche\)\s*!important/, '„Keine Sicherungskopie“ steht nicht rot (Entscheidung 17.11.2026)');
  assert.match(sicherung, /border-color:\s*var\(--error\)\s*!important/, '„Keine Sicherungskopie“ trägt keinen roten Rand');
});
