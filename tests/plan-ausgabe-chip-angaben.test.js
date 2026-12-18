'use strict';
/* CHIP MIT SEINEN ANGABEN IM KONTEXT DER AUSGABE-VORLAGE (18.12.2026, Plan-Ausgabe aus dem Format-Modul)
   Ein Chip geht in den Kontext eines Bereichs (`bereichAusgabeKontext`) mit `text`, `code`, `system` und, neu, unter `angaben` mit genau
   den Angaben, die die Beschreibung des Felds nennt (`dosisAmChip`, `chipAngaben`), nie mit einem anderen Schlüssel des Eintrags
   (Bedingung Krypto K4). Rot-Beweis zweifach: ein nicht beschriebener Schlüssel bleibt draußen; ein Kern ohne den Aufruf liefert nichts.
   Rot-Beweis: ein Kern ohne den Aufruf von `_ausgabeChipAngaben` liefert keine `angaben`. Personen und Werte sind erfunden. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { testProduktText } = require('./produkt-test-backen.js');

const ORDNER = [];
after(() => { for (const d of ORDNER) fs.rmSync(d, { recursive: true, force: true }); });

const CHIP = {
  text: 'Probemittel', dosis: '2 x taeglich', strength: '5 mg', status: 'active', note: '  ',
  quark: 'nicht beschrieben', pzn: '01234567', _intern: 'geheim',
  ingredients: [{ substance: 'Probestoff', strength: '5 mg' }],
};

async function kontext(opts) {
  const k = ladeKern(opts);
  await k.V.depotAnlegen('pw');
  k.V.akteurSelbstErklaeren('Tester');
  k.V.sektorFeldSetzen('health', 'medicationOngoing', [Object.assign({}, CHIP)]);
  const kx = k.V.bereichAusgabeKontext('health', { sensibel: true });
  return kx && kx.felder && kx.felder.medicationOngoing;
}

test('[Plan·Chip·Angaben] ein Chip trägt genau die beschriebenen Angaben unter angaben, nie einen anderen Schlüssel', async () => {
  const chips = await kontext();
  assert.ok(Array.isArray(chips) && chips.length === 1, 'der Chip steht im Kontext');
  const c = chips[0];
  assert.equal(c.text, 'Probemittel');
  assert.equal(c.angaben.dosis, '2 x taeglich');
  assert.equal(c.angaben.strength, '5 mg');
  assert.equal(c.angaben.status, 'active', 'Unterangabe aus chipAngaben des Felds');
  assert.deepEqual(c.angaben.ingredients, [{ substance: 'Probestoff', strength: '5 mg' }]);
  assert.equal(c.angaben.pzn, '01234567', 'Schlüssel der Chipzuordnung (M6, feste Liste des Kerns)');
  for (const k of ['quark', '_intern', 'note', 'id', 'text', 'code']) assert.equal(Object.prototype.hasOwnProperty.call(c.angaben, k), false, k);   // note: nur Leerzeichen
});

// Bedingungen Krypto 18.12.2026 zu K4: Namen ohne __proto__/constructor/prototype; eine Kennung nie; eine sensible Unterangabe nur mit Freigabe.
async function kontextMitAngaben(opt) {
  const k = ladeKern();
  await k.V.depotAnlegen('pw');
  k.V.akteurSelbstErklaeren('Tester');
  const f = k.V.feldDefFuer('health', 'medicationOngoing');
  f.chipAngaben = (f.chipAngaben || []).concat([
    { id: '__proto__', typ: 'text' }, { id: 'geheimProbe', typ: 'text', sensibel: true }, { id: 'nummerProbe', typ: 'text', kennung: 'probe-nummer' },
  ]);
  const chip = Object.assign({}, CHIP, { geheimProbe: 'nur mit Freigabe', nummerProbe: 'K123' });
  Object.defineProperty(chip, '__proto__', { value: 'gepflanzt', enumerable: true, configurable: true, writable: true });
  k.V.sektorFeldSetzen('health', 'medicationOngoing', [chip]);
  return k.V.bereichAusgabeKontext('health', opt).felder.medicationOngoing[0].angaben;
}
test('[Plan·Chip·Angaben] __proto__ als Name setzt nie den Prototyp, eine Kennung geht nie hinein', async () => {
  const a = await kontextMitAngaben({ sensibel: true });
  assert.equal(Object.getPrototypeOf(a), Object.prototype, 'Prototyp unverändert');
  assert.equal(Object.prototype.hasOwnProperty.call(a, '__proto__'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(a, 'nummerProbe'), false, 'Kennung nie unter angaben');
});
test('[Plan·Chip·Angaben] eine sensible Unterangabe nur mit Einzelfreigabe', async () => {
  assert.equal((await kontextMitAngaben({ sensibel: true })).geheimProbe, 'nur mit Freigabe');
  const ohne = await kontextMitAngaben({ sensibel: true, nurKennungen: new Set(['health.medicationOngoing']) });
  assert.equal(Object.prototype.hasOwnProperty.call(ohne, 'geheimProbe'), false, 'Feld freigegeben, Unterangabe nicht');
  const mit = await kontextMitAngaben({ sensibel: true, nurKennungen: new Set(['health.medicationOngoing', 'health.medicationOngoing.geheimProbe']) });
  assert.equal(mit.geheimProbe, 'nur mit Freigabe');
});

test('[Plan·Chip·Angaben] Rot-Beweis: ohne die Projektion fehlen die Angaben', async () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const alt = '  const angaben = _ausgabeChipAngaben(feld, c, sektorId, opt);\n  if (angaben && Object.keys(o).length) o.angaben = angaben;\n';
  assert.ok(src.includes(alt), 'Stelle gefunden');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plan-chip-'));
  ORDNER.push(dir);
  const datei = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(datei, testProduktText(src.replace(alt, ''), { slug: 'privat-de' }));
  const chips = await kontext({ htmlPfad: datei });
  assert.equal(chips[0].angaben, undefined);
});
