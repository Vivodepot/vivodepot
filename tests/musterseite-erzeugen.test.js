'use strict';
/* Musterseite aus der Gestaltungsdefinition (Plan Gestaltung, Schritt 3): jede Elementart der Definition hat ein Muster,
   die Seite zeigt sie hell, dunkel und schmal, und die Form kommt aus dem Block VD-FORMATE.
   ROT-BEWEIS: eine neue Elementart ohne Muster lässt den Erzeuger abbrechen. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const M = require('../tools/musterseite-erzeugen.js');
const { definitionLaden } = require('../tools/gestaltung-definition.js');
const { formateErzeugen } = require('../tools/studio-erscheinung-backen.js');

test('[Musterseite·1] jede Elementart der Definition hat ein Muster', () => {
  assert.deepEqual(M.fehlendeMuster(definitionLaden()), []);
});

test('[Musterseite·2] hell, dunkel, schmal; Form aus VD-FORMATE', () => {
  const html = M.seiteErzeugen();
  assert.match(html, /aria-label="hell"/); assert.match(html, /aria-label="dunkel"/); assert.match(html, /<iframe title="schmal"/);
  assert.ok(html.includes(formateErzeugen()), 'Block VD-FORMATE fehlt');
  assert.match(html, /<body class="vd-formate">/);
});

test('[Musterseite·Rot-Beweis] eine Elementart ohne Muster bricht ab', () => {
  const d = definitionLaden();
  d.vorlagen.elemente = d.vorlagen.elemente.concat([{ art: 'neu-ohne-muster', selektor: '.vd-neu', regeln: {} }]);
  assert.deepEqual(M.fehlendeMuster(d), ['neu-ohne-muster']);
  assert.throws(() => M.seiteErzeugen(d), /ohne Muster: neu-ohne-muster/);
});
