'use strict';
/* Die Lese-App trägt kein Aussehen im Quelltext: Stil, Farben und Zuordnungen kommen aus dem Modul `erscheinungsbild-lese-app`, das der Bau
   in den Platz AB_WERK_ERSCHEINUNGSBILD_LESE_APP setzt und boot in <style id="design-system"> schreibt. Prüffrage des Grundkonzepts: ein
   anderes Aussehen entsteht allein durch ein anderes Modul. Je Fall eine Gegenprobe. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeLesen } = require('./load-lesen.js');
const LF = require('../tools/lib/lese-fertigen.js');
const B = require('../tools/lesen-formate-backen.js');

const HTML = fs.readFileSync(path.join(__dirname, '..', 'vivodepot-lesen.html'), 'utf8');
const MODUL = JSON.parse(fs.readFileSync(B.LESEN_MODUL, 'utf8'));
const ohneKommentare = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map((z) => z.trimEnd()).filter((z) => z.trim()).join('\n');
const block = (html, id) => { const m = new RegExp('<style id="' + id + '">([\\s\\S]*?)</style>').exec(html); return m ? m[1] : null; };
// Farben, Maße, Abstände, Schriften und Rundungen im CSS eines Blocks.
const aussehen = (css) => (ohneKommentare(css).match(/#[0-9a-f]{3,8}\b(?=[^{]*})|\b(?:font|color|background|margin|padding|border|width|height|box-shadow)[a-z-]*\s*:/gi) || []);

function bootStil(opts) {
  const { V, document, sandbox } = ladeLesen(opts);
  const ziel = document.getElementById('design-system');
  sandbox._lesenGestaltungAnwenden();
  return { V, text: ziel && ziel.textContent };
}

test('[Lese·Gestaltung·Modul] (a) der Platz ist leer, der Stil ist leer, die Mechanik trägt kein Aussehen', () => {
  assert.equal(block(HTML, 'design-system'), '');
  assert.match(HTML, /const AB_WERK_ERSCHEINUNGSBILD_LESE_APP = null;/);
  assert.deepEqual(aussehen(block(HTML, 'mechanik')), []);
  assert.ok(aussehen('.a { color: red; }').length > 0, 'Gegenprobe: eine Farbe fiele auf');
});

test('[Lese·Gestaltung·Modul] (b) das Modul ist aus der Quelle gebaut und boot setzt genau seinen Stil', () => {
  const quelle = fs.readFileSync(B.LESEN_STIL, 'utf8');
  assert.equal(fs.readFileSync(B.LESEN_MODUL, 'utf8'), B.modulErzeugen(quelle), 'node tools/lesen-formate-backen.js');
  assert.equal(MODUL.stil.join('\n'), ohneKommentare(quelle));
  assert.equal(bootStil().text, MODUL.stil.join('\n'));
});

// Was am gezeigten Aussehen nicht aus dem übergebenen Modul stammt.
function gestaltungsAbweichungen({ text, V }, modul) {
  const v = [];
  if (text !== modul.stil.join('\n')) v.push('der gesetzte Stil ist nicht der des Moduls');
  if (V._LESEN_ERSCHEINUNG_AB_WERK['--flaeche'] !== modul.werte.abWerk['--flaeche']) v.push('die Fläche ist nicht die des Moduls');
  return v;
}
test('[Lese·Gestaltung·Modul] (c) ein anderes Modul allein ergibt ein anderes Aussehen', () => {
  const anders = { modulTyp: 'erscheinungsbild-lese-app', moduleVersion: 1, id: 'probe', stil: ['body { color: #123456; }'],
    werte: Object.assign({}, MODUL.werte, { modusFarbe: { anker: '#123456', sub: '#123456', notfall: '#123456' } }) };
  assert.deepEqual(gestaltungsAbweichungen(bootStil({ abWerkErscheinung: [anders] }), anders), []);
  // Rot-Beweis: das Aussehen des mitgelieferten Moduls gilt nicht als das des anderen; eine andere Fläche fällt ebenso auf.
  const flaeche = Object.assign({}, anders, { werte: Object.assign({}, anders.werte, { abWerk: Object.assign({}, anders.werte.abWerk, { '--flaeche': '#010203' }) }) });
  assert.deepEqual(gestaltungsAbweichungen(bootStil(), anders), ['der gesetzte Stil ist nicht der des Moduls']);
  assert.deepEqual(gestaltungsAbweichungen(bootStil({ abWerkErscheinung: [anders] }), flaeche), ['die Fläche ist nicht die des Moduls']);
});

test('[Lese·Gestaltung·Modul] (d) ohne Modul oder mit fremder Signatur zeigt die Lese-App die Datei weiter, ohne Gestaltung', () => {
  for (const liste of [[], [Object.assign({}, MODUL, { modulTyp: 'erscheinungsbild' })]]) {
    const { V, text } = bootStil({ abWerkErscheinung: liste });
    assert.ok(!text, 'kein Stil gesetzt');
    V.setData({ sektoren: { identity: { firstName: 'Mira' } }, menschen: [], brandingModule: [{ modulTyp: 'branding', moduleVersion: 1, name: 'Muster AG', farbePrimaer: '#1a5276' }] });
    assert.equal(V._markeName(), 'Muster AG');
    assert.doesNotThrow(() => { V.renderVollExport(); });
  }
});

test('[Lese·Gestaltung·Modul] (e) die ausgelieferte Lese-App trägt das Modul; der Bau je Produkt nimmt es dazu', () => {
  const fertig = LF.leseGefertigtLesen();
  if (LF.leseRezeptLesen(path.join(__dirname, '..', 'tools'))) assert.ok(fertig.includes('"modulTyp": "erscheinungsbild-lese-app"') || fertig.includes('"modulTyp":"erscheinungsbild-lese-app"'));
  assert.equal(LF.mitEigenenModulen([]).filter((m) => m.roh.modulTyp === 'erscheinungsbild-lese-app').length, 1);
  assert.ok(!HTML.includes('"erscheinungsbild-lese-app"'), 'Gegenprobe: der Quelltext trägt es nicht');
});

const KOPPLUNG = { PROBEN: [
  { fuer: '[Lese·Gestaltung·Modul] (c) ein anderes Modul allein ergibt ein anderes Aussehen', diskriminante: gestaltungsAbweichungen },
] };
void KOPPLUNG;
