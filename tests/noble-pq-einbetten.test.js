'use strict';
/* tools/noble-pq-einbetten.js: fügt die ES-Module ab package/ml-dsa.js zu einem eingebetteten Block zusammen (U2-ADR-486, A3).
   Geprüft an erfundenen Modulen in tools/fixtures/noble-pq-einbetten/, die jede Form der gepinnten Fassung tragen:
   Import mit `as`, geteilte Abhängigkeit, `export { a as b }`, `export async function`, `export class`, ein Import-Beispiel im Kommentar. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const W = require('../tools/noble-pq-einbetten.js');

const FIXTURE = path.join(__dirname, '..', 'tools', 'fixtures', 'noble-pq-einbetten');
const ABH = { abhaengigkeiten: 'pakete' };

function laden(block) {
  const ctx = vm.createContext({});
  vm.runInContext(block, ctx);
  return { ctx, V: vm.runInContext('globalThis.vdNobleMlDsa65', ctx) };
}

test('[noble-pq·Zusammenfügen] der Block läuft für sich, reicht nur verify nach außen und bindet jede Abhängigkeit', () => {
  const r = W.zusammenfuegen(FIXTURE, ABH);
  const { ctx, V } = laden(r.block);
  assert.deepEqual(Object.keys(V), ['verify']);
  assert.equal(Object.isFrozen(V), true);
  assert.equal(vm.runInContext("Object.getOwnPropertyDescriptor(globalThis, 'vdNobleMlDsa65').writable", ctx), false);
  // Prüfsumme aus Nachricht [1, 2] und Schlüssel [3]: (1 + 2) + 3 = 6
  assert.equal(V.verify([6], [1, 2], [3]), true);
  assert.equal(V.verify([7], [1, 2], [3]), false);
  // Die geteilte Abhängigkeit @noble/hashes/utils.js steht genau einmal im Block.
  assert.equal(r.bibliothek.split('// ── Modul pakete/@noble/hashes/utils.js ──').length, 2);
  // Der Kommentar mit einem Import-Beispiel bleibt Byte für Byte stehen.
  assert.ok(r.bibliothek.includes(" * import { nicht } from 'diese Zeile ist ein Kommentar';"));
  assert.equal(r.roh.length, 6);
});

test('[noble-pq·deterministisch] zweimal derselbe Block; zwischen den Markierungen steht genau die Bibliothek', () => {
  const a = W.zusammenfuegen(FIXTURE, ABH), b = W.zusammenfuegen(FIXTURE, ABH);
  assert.equal(a.block, b.block);
  assert.equal(W.eingebettet('<script>\n' + a.block + '</script>'), a.bibliothek);
  assert.equal(W.eingebettet('kein Block'), null);
});

test('[noble-pq·unbekannte Form] eine Export- oder Importform außerhalb der gepinnten Fassung bricht ab', () => {
  for (const [datei, zusatz] of [['package/utils.js', 'export default 1;\n'], ['package/utils.js', "import * as alles from './x.js';\n"],
    ['package/ml-dsa.js', 'import { x } ' + 'from' + " 'fremdes-paket';\n"]]) {
    const ziel = fs.mkdtempSync(path.join(os.tmpdir(), 'noble-pq-einbetten-'));
    try {
      fs.cpSync(FIXTURE, ziel, { recursive: true });
      fs.appendFileSync(path.join(ziel, datei), zusatz);
      assert.throws(() => W.zusammenfuegen(ziel, ABH), /unbekannte|unbekannter/, datei + ': ' + zusatz.trim());
    } finally { fs.rmSync(ziel, { recursive: true, force: true }); }
  }
});

test('[noble-pq·Rot-Beweis] ein geändertes Byte in einem Modul ändert Block und Prüfsumme; ein verbogener Import rechnet falsch', () => {
  const echt = W.zusammenfuegen(FIXTURE, ABH);
  const ziel = fs.mkdtempSync(path.join(os.tmpdir(), 'noble-pq-einbetten-'));
  try {
    fs.cpSync(FIXTURE, ziel, { recursive: true });
    const utils = path.join(ziel, 'pakete', '@noble', 'hashes', 'utils.js');
    fs.writeFileSync(utils, fs.readFileSync(utils, 'utf8') + '// ein Byte mehr\n');
    const geaendert = W.zusammenfuegen(ziel, ABH);
    assert.notEqual(geaendert.bibliothek, echt.bibliothek, 'ein geändertes Modul muss den eingebetteten Teil ändern');
    assert.notDeepEqual(geaendert.roh.map((d) => d.sha256), echt.roh.map((d) => d.sha256));
    // Gegenprobe: der unveränderte Block rechnet richtig, ein Block mit vertauschter Bindung nicht mehr.
    const verbogen = echt.block.replace(/= __vdpq_(\d+);/, (m, n) => '= __vdpq_' + (Number(n) === 0 ? 1 : 0) + ';');
    assert.notEqual(verbogen, echt.block, 'Vorbedingung: eine Bindung ließ sich umbiegen');
    let falsch;
    try { falsch = laden(verbogen).V.verify([6], [1, 2], [3]); } catch (_) { falsch = 'abgebrochen'; }
    assert.notEqual(falsch, true, 'eine falsch gebundene Abhängigkeit darf nicht dasselbe Ergebnis liefern');
  } finally { fs.rmSync(ziel, { recursive: true, force: true }); }
});
