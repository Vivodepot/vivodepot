'use strict';
/* OEFFNEN-HAENGT-AN-MITSCHRIFT (22.12.2026): Trägt eine Datei ein nicht gewähltes Sprachmodul und eine Mitschrift derselben Sprache, deren
   Abdruck nicht in der Rezept-Liste steht, rechnete textsatzSpracheAktiv den Abdruck des ganzen Sprachmoduls bei jedem gelesenen Text neu.
   Das Öffnen stand minutenlang. Gemessen wird die Zahl der Lesungen, nicht die Zeit: der Zähler sitzt an den Texten der Mitschrift.
   ROT-BEWEIS: ein Kern, der an der Stelle wieder _abWerkHerkunft fragt, liest die Mitschrift bei jeder Frage. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const PW = 'mitschrift-einmal-pw-2026';
const FRAGEN = 40;
const mitZaehler = (ms) => {
  const z = { n: 0 };
  const texte = ms.texte, kopie = Object.assign({}, ms);
  delete kopie.texte;
  Object.defineProperty(kopie, 'texte', { enumerable: true, get() { z.n++; return texte; } });
  return { kopie, z };
};
const fremdesModul = (sprache) => ({ modulTyp: 'textsatz', sprache, moduleVersion: 1, texte: { 'strings:fussQuellcode.text': 'FREMD' } });

/* Eine Datei mit nicht gewähltem Sprachmodul wird geöffnet; danach steht die zählende Mitschrift an ihrer Stelle. `fremd`: eine kleine Mitschrift,
   die keiner Auslieferung gleicht; sonst die des Produkts selbst. */
async function fragen(opt, fremd) {
  const { V: Q } = ladeKern({ produkt: 'privat-de' });
  await Q.depotAnlegen(PW);
  const q = Q.getData();
  const ms = fremd ? { modulTyp: 'textsatz', sprache: 'fr', moduleVersion: 1, texte: { 'strings:fussQuellcode.text': 'Y' } }
    : JSON.parse(JSON.stringify(q.abWerkMitschrift.sprache));
  q.textsatzModule = [fremdesModul(ms.sprache)];
  q.textsprache = ms.sprache;
  Q.setData(q);
  const umschlag = JSON.parse(JSON.stringify(await Q.depotSerialisieren()));
  const { V } = ladeKern(Object.assign({ produkt: 'privat-de' }, opt));
  await V.depotLaden(umschlag, PW);
  assert.equal(V.nichtGewaehlteDepotModule().length, 1, 'Vorbedingung: das Sprachmodul ist nicht gewählt');
  const d = V.getData();
  const { kopie, z } = mitZaehler(ms);
  d.abWerkMitschrift = Object.assign({}, d.abWerkMitschrift, { sprache: kopie });
  z.n = 0;
  const erste = V.textsatzSpracheAktiv();
  for (let i = 1; i < FRAGEN; i++) assert.equal(V.textsatzSpracheAktiv(), erste, 'jede Frage bekommt dieselbe Antwort');
  return { V, sprache: erste, lesungen: z.n, ms };
}

test('[Öffnen·Mitschrift·fremd] die Mitschrift wird einmal verglichen, und ihre Sprache gilt nicht', async () => {
  const r = await fragen({}, true);
  assert.ok(r.lesungen <= 2, FRAGEN + ' Fragen, ' + r.lesungen + ' Lesungen der Mitschrift');
  assert.notEqual(r.sprache, 'fr');
});

test('[Öffnen·Mitschrift·gleich] eine mit der Auslieferung inhaltsgleiche Mitschrift wird ebenso einmal verglichen, und ihre Sprache gilt', async () => {
  const r = await fragen({}, false);
  assert.ok(r.lesungen <= 2, FRAGEN + ' Fragen, ' + r.lesungen + ' Lesungen der Mitschrift');
  assert.equal(r.sprache, r.ms.sprache);
});

test('[Öffnen·Mitschrift·Vertrauen] der Merker hebt kein Vertrauen: die Herkunft einer danach geänderten Mitschrift wird neu gerechnet', async () => {
  const { V } = ladeKern({ produkt: 'privat-de' });
  await V.depotAnlegen(PW);
  const ms = JSON.parse(JSON.stringify(V.getData().abWerkMitschrift.sprache));
  assert.equal(V._languageCopyFromFactory(ms), true);
  assert.equal(V._abWerkHerkunft(ms), true);
  ms.texte['strings:fussQuellcode.text'] = 'MANIPULIERT';
  assert.equal(V._abWerkHerkunft(ms), false, 'die Vertrauensfrage benutzt den Merker nicht');
  assert.equal(V._languageCopyFromFactory(JSON.parse(JSON.stringify(ms))), false, 'ein anderes Objekt erbt kein Ergebnis');
});

test('[Öffnen·Mitschrift·Rot-Beweis] ohne den Merker liest jede Frage die ganze Mitschrift', async () => {
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const stelle = '&& _languageCopyFromFactory(ms)))';
  assert.equal(kern.split(stelle).length, 2, 'Vorbedingung: die Stelle steht genau einmal im Kern');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'mitschrift-einmal-'));
  try {
    const pfad = path.join(ordner, 'vivodepot.html');
    fs.writeFileSync(pfad, kern.replace(stelle, '&& _abWerkHerkunft(ms)))'));
    const r = await fragen({ htmlPfad: pfad, backen: true }, true);
    assert.ok(r.lesungen >= FRAGEN, 'nur ' + r.lesungen + ' Lesungen');
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
});
