'use strict';
/* Der Template-Generator trägt zwei Listen von Typ-Codes, die ein Produkt ebenfalls kennt:
     RECHTSRAUM_TYPEN_BEKANNT   (Generator)  ↔  Dokumenttypen des Produkts (_RECHTSRAUM_TYPEN)
     KERN_TORWAECHTER.ENTITAET_BEKANNT (Generator, erzeugt)  ↔  _TEMPLATE_ENTITAET_BEKANNT (Kern)
   Beide Seiten sind Handkopien beziehungsweise Zeilen im Erzeuger; ein neuer oder umbenannter Typ im Kern
   fehlte im Generator still. Der Wächter prüft beide Richtungen: kein Typ im Kern ohne Zeile im Generator,
   keine Zeile im Generator ohne Typ im Kern. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { ladeGenerator } = require('./load-generator.js');

function abweichung(kern, generator) {
  const k = new Set(kern), g = new Set(generator);
  return {
    nurImKern: [...k].filter((x) => !g.has(x)).sort(),
    nurImGenerator: [...g].filter((x) => !k.has(x)).sort(),
  };
}
const gleich = { nurImKern: [], nurImGenerator: [] };

test('[Generator·Typlisten] Rechtsraum-Typen des Generators == Dokumenttypen des Produkts, mit und ohne Rechtsraum ab Werk', () => {
  const { V } = ladeKern();
  const G = ladeGenerator().V;
  const abWerk = [...V._RECHTSRAUM_TYPEN];
  assert.ok(abWerk.length > 0 && abWerk.every((t) => V._rechtsraumTypBekannt(t)), 'das Produkt trägt Dokumenttypen, und der Kern kennt sie');
  assert.ok(V.AB_WERK_RECHTSRAUM_PRODUKT.flatMap((m) => Object.keys(m.typen)).every((t) => abWerk.includes(t)), 'jeder Typ des Rechtsraum-Moduls ab Werk ist einer davon');
  assert.deepEqual([...ladeKern({ rechtsraumModule: [] }).V._RECHTSRAUM_TYPEN], abWerk, 'ohne Rechtsraum ab Werk dieselben');
  assert.ok(Array.isArray(G.RECHTSRAUM_TYPEN_BEKANNT) && G.RECHTSRAUM_TYPEN_BEKANNT.length > 0, 'Generator-Liste lesbar');
  assert.deepEqual(abweichung(abWerk, G.RECHTSRAUM_TYPEN_BEKANNT), gleich);
});

test('[Generator·Typlisten] Entitäten des Generators == Entitäten, die der Kern im Template zulässt', () => {
  const { V } = ladeKern();
  const G = ladeGenerator().V;
  const gen = G.KERN_TORWAECHTER && G.KERN_TORWAECHTER.ENTITAET_BEKANNT;
  assert.ok(Array.isArray(V._TEMPLATE_ENTITAET_BEKANNT) && V._TEMPLATE_ENTITAET_BEKANNT.length > 0, 'Kern-Liste lesbar');
  assert.ok(Array.isArray(gen) && gen.length > 0, 'Generator-Liste lesbar');
  assert.deepEqual(abweichung(V._TEMPLATE_ENTITAET_BEKANNT, gen), gleich);
});

test('[Generator·Typlisten·Rot-Beweis] ein Typ nur im Kern und ein Typ nur im Generator werden beide gefunden', () => {
  assert.deepEqual(abweichung(['a', 'b', 'c'], ['a', 'b']), { nurImKern: ['c'], nurImGenerator: [] });
  assert.deepEqual(abweichung(['a', 'b'], ['a', 'b', 'x']), { nurImKern: [], nurImGenerator: ['x'] });
  assert.deepEqual(abweichung(['a', 'b'], ['a', 'b']), gleich);
});
