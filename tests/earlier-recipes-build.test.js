'use strict';
/* A recipe that was delivered keeps building (24.12.2026). The delivery service builds the version that is out from its own recipe with the build code of
   today. Up to v1113 the own wording of a document came as a file of its own kind, 'kiKorpus', and the kernel had a place of its own for it. Held here:
   every kind of module that a recipe of v1110 names is still known; the earlier file goes into the earlier place byte for byte; the list of ingredients
   takes it; a recipe of today names it no longer. Rot-Beweis: a kind that never existed is refused, and without the file the place stays as it was. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const P = require('../tools/lib/produkt-text-erzeugen.js');
const PRODUCTS = require('../tools/lib/vier-produkte.js');

// Read from the four recipes of v1110 (tag quelle-v1.0.1110).
const KINDS_V1110 = ['amtlicheVorlagen', 'angehoerigenVorlage', 'bereich', 'bereicheBekannt', 'bereicheBenennen', 'bereicheNativ', 'branding', 'dokumentModul',
  'dokumente', 'erscheinungsbild', 'feldUmzuege', 'format', 'hilfeThemen', 'ips-begleittext', 'kiKorpus', 'lebenslagen', 'logikModul', 'pruefmodul', 'rechtsraum',
  'rechtsraumBauplan', 'rechtsraumTextsatz', 'situation', 'sprachangebot', 'standardVorlage', 'textsatz', 'wizard'];
const OFFICIAL = { modulTyp: 'dokumente', dokumente: { pvBmj: { steps: [] } }, korpusWizard: {} };
const EARLIER = { modulTyp: 'kiKorpus', id: 'x', kiKorpus: { steps: [{ key: 'a' }] }, korpusWizard: { b: 1 } };
const place = (name) => '/* ' + name + ':BEGIN */\nconst ' + name + ' = null;\n/* ' + name + ':END */\n';
const KERNEL = place('AB_WERK_DOKUMENTE_DE') + place('AB_WERK_KI_KORPUS');
const file = (raw, name) => P._unsigniertesModulKlassifizieren(JSON.parse(JSON.stringify(raw)), name);
const filled = (text, name) => JSON.parse(new RegExp('const ' + name + ' = (.*);\\n').exec(text)[1]);

test('[Earlier recipes·Kinds] every kind of module that a recipe of v1110 names is known, also in the list of ingredients', () => {
  for (const kind of KINDS_V1110) {
    assert.ok(file({ modulTyp: kind, inhalt: '', dokumente: {} }, kind + '.json'), kind);
    assert.ok(P.ZUTATEN_ARTEN.includes(kind), kind);
  }
  assert.throws(() => file({ modulTyp: 'neverThere' }, 'x.json'), /Unbekannter modulTyp/);
});

test('[Earlier recipes·Place] the earlier file goes into the earlier place byte for byte, beside the official wording', () => {
  const { quelle } = P._abWerkModuleAufText(KERNEL, [file(OFFICIAL, 'de.json'), file(EARLIER, 'ki.json')], 'vivodepot.html');
  assert.equal(JSON.stringify(filled(quelle, 'AB_WERK_DOKUMENTE_DE')), JSON.stringify(OFFICIAL));
  assert.equal(JSON.stringify(filled(quelle, 'AB_WERK_KI_KORPUS')), JSON.stringify(EARLIER), 'same order of the keys');
  const without = P._abWerkModuleAufText(KERNEL, [file(OFFICIAL, 'de.json')], 'vivodepot.html').quelle;
  assert.equal(filled(without, 'AB_WERK_KI_KORPUS'), null);
});

test('[Earlier recipes·Twice] a file that is read twice, as on the way of the delivery, keeps its kind and the order of its keys', () => {
  const twice = file(file(EARLIER, 'ki.json').roh, 'ki.json');
  assert.equal(JSON.stringify(twice.roh), JSON.stringify(EARLIER), 'the list of ingredients reads the kind from here');
  const { quelle } = P._abWerkModuleAufText(KERNEL, [file(OFFICIAL, 'de.json'), twice], 'vivodepot.html');
  assert.equal(JSON.stringify(filled(quelle, 'AB_WERK_KI_KORPUS')), JSON.stringify(EARLIER), 'same order of the keys');
});

test('[Earlier recipes·Today] a recipe of today names the kind of before nowhere, and the kernel of today reads the earlier file as document texts', () => {
  for (const product of PRODUCTS.PRODUKTE) for (const path of PRODUCTS.modulDateienFuer(product)) assert.notEqual(JSON.parse(fs.readFileSync(path, 'utf8')).modulTyp, 'kiKorpus', path);
  const read = file(EARLIER, 'ki.json');
  assert.equal(read.region.modulTyp, 'dokumente');
  const today = P._abWerkModuleAufText('/* AB_WERK_DOKUMENTE:BEGIN */\nconst AB_WERK_DOKUMENTE = Object.freeze([]);\n/* AB_WERK_DOKUMENTE:END */\n', [read], 'vivodepot.html').quelle;
  assert.deepEqual(filled(today, 'AB_WERK_DOKUMENTE'), [{ modulTyp: 'dokumente', id: 'x', korpusWizard: { b: 1 }, dokumente: { kiKorpus: { steps: [{ key: 'a' }] } } }]);
});
