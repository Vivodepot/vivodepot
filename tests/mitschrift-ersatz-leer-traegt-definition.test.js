'use strict';
/* Ein Pro-Produkt schreibt die ersetzte Menge ab Werk mit: `bereichsErsatz = { ersetzt: [zwölf Kennungen], neu: {} }`. Stufe 5 der
   Mitschrift im Kern (die bekannten Bereiche, „beim Sichern trägt die Datei sie selbst“) schrieb die benutzten Definitionen bisher nur
   in ein Fach OHNE `neu`. Mit dem leeren `neu` griff sie nie mehr: eine Datei mit Werten in einem Bereich, den nur die bekannte Region
   beschreibt, stünde nach dem Sichern ohne Definition da, und in einem Produkt ohne die Region parkten die Werte verwaist.
   Proben:
     1. Privat-Produkt, Datei mit dem Ersatz-Fach eines Pro-Produkts und einem Wert im bekannten Pro-Bereich: nach dem Öffnen trägt das
        Fach die Definition, `ersetzt` bleibt unverändert, und das zweite Anmelden gilt nicht als „aus der Datei“.
     2. Ein Fach, dessen `neu` schon eine Definition trägt, bleibt wie bisher unberührt.
     3. Echter Weg: Pro-Datei mit Wert im Pro-Bereich, im Privat-Produkt geöffnet und gesichert, trägt die Definition in der Mitschrift.
     4. Rot-Beweis: ohne den Zweig für das leere `neu` bleibt das Fach in Probe 1 leer. */
const { after } = require('node:test');
const test = require('./helfer/nur-privat.js').testMitPrivat(__filename);   // nur-privat: s. tests/helfer/nur-privat.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { produktHtml, kernAus, depotImProduktAnlegen, depotImProduktLaden } = require('./produkt-html-erzeugen.js');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ersatz-leer-'));
after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const PW = 'probe-passwort-ersatz-leer-2026-12-01';
const kopie = (x) => JSON.parse(JSON.stringify(x));
const BEKANNT = () => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'vivodepot-bereiche-bekannt.json'), 'utf8')).neu;
const PRO_BEREICH = 'pro-register-meldungen';
const ERSETZT = ['people', 'mobility', 'finance', 'health', 'education', 'socialInsurance', 'advanceCare', 'administration',
  'housing', 'emergencyPreparedness', 'pets', 'personal'];

const proDatei = () => ({
  sektoren: { [PRO_BEREICH]: { irgendein: 'Wert' } },
  abWerkMitschrift: { bereichsErsatz: { modulTyp: 'bereichsErsatz', ersetzt: ERSETZT.slice(), neu: {} } },
});
async function saat(V, d) {
  await V._depotModuleAbWerkPruefen(d, true);
  V.BEREICHS_MODUL_VERWORFEN.length = 0;
  return V._bereichModulAbWerkSeed(d);
}
const definitionInMitschrift = (ms, id) => !!((ms && ms.bereichsErsatz && ms.bereichsErsatz.neu && ms.bereichsErsatz.neu[id])
  || (ms && Array.isArray(ms.bereich) && ms.bereich.some((m) => m && m.bereiche && m.bereiche[id])));

test('[Mitschrift·Ersatz leer] das Privat-Produkt trägt die bekannte Definition in ein Fach mit leerem neu ein, ersetzt bleibt', async () => {
  const { V } = kernAus(produktHtml('privat-de'));
  assert.ok(BEKANNT()[PRO_BEREICH], 'Vorbedingung: der Pro-Bereich steht in der bekannten Region');
  const d = proDatei();
  const ids = (await saat(V, d)).map((b) => b.id);
  assert.ok(ids.includes(PRO_BEREICH), 'Stufe 5 sät den bekannten Bereich: ' + ids.join(','));
  const fach = d.abWerkMitschrift.bereichsErsatz;
  assert.ok(fach.neu[PRO_BEREICH], 'das Fach trägt die Definition');
  assert.deepEqual(fach.ersetzt, ERSETZT, 'ersetzt bleibt unverändert');
  assert.deepEqual(V._bereichModulAbWerkSeed(d).filter((b) => V._bereichAusDatei(b)).map((b) => b.id), [], 'zweites Anmelden: nichts „aus der Datei“');
});

test('[Mitschrift·Ersatz leer] ein Fach mit Definition in neu bleibt unberührt', async () => {
  const { V } = kernAus(produktHtml('privat-de'));
  const d = proDatei();
  const vorher = { andere: kopie(BEKANNT()[PRO_BEREICH]) };
  d.abWerkMitschrift.bereichsErsatz.neu = kopie(vorher);
  await saat(V, d);
  assert.deepEqual(Object.keys(d.abWerkMitschrift.bereichsErsatz.neu), ['andere'], 'nichts dazugeschrieben');
});

test('[Mitschrift·Ersatz leer] echter Weg: Pro-Datei mit Wert, im Privat-Produkt gesichert, trägt die Definition', async () => {
  let feld = null;
  const { umschlag } = await depotImProduktAnlegen('pro-de', PW, (V) => {
    V.akteurSelbstErklaeren('Amina');
    const def = V._sektorIndexHalter()[PRO_BEREICH];
    for (const s of def.sektionen) for (const f of s.felder) if (!feld && f.typ === 'text') feld = f.id;
    assert.ok(feld, 'Vorbedingung: der Pro-Bereich führt ein Textfeld');
    V.sektorFeldSetzen(PRO_BEREICH, feld, 'Probe-Wert');
  });
  const privat = await depotImProduktLaden('privat-de', kopie(umschlag), PW);
  assert.ok(Array.isArray(privat.d.abWerkMitschrift.bereichsErsatz.ersetzt), 'Vorbedingung: die Pro-Datei trägt die ersetzte Menge');
  privat.V.akteurSelbstErklaeren('Amina');
  privat.V.sektorFeldSetzen('identity', 'givenName', 'Amina');
  const wieder = await depotImProduktLaden('privat-de', kopie(await privat.V.depotSerialisieren()), PW);
  assert.equal(wieder.d.sektoren[PRO_BEREICH][feld], 'Probe-Wert');
  assert.ok(definitionInMitschrift(wieder.d.abWerkMitschrift, PRO_BEREICH), 'die gesicherte Datei trägt die Definition des Pro-Bereichs');
});

test('[Mitschrift·Ersatz leer·Rot-Beweis] ohne den Zweig für das leere neu bleibt das Fach leer', async () => {
  const html = fs.readFileSync(produktHtml('privat-de'), 'utf8');
  const zweig = '        } else if (!Object.keys(fach.neu).length) {\n';
  assert.equal(html.split(zweig).length, 2, 'der Zweig steht genau einmal im Kern');
  const p = path.join(TMP, 'vivodepot.html');
  fs.writeFileSync(p, html.replace(zweig, '        } else if (false) {\n'));
  const { V } = kernAus(p);
  const d = proDatei();
  await saat(V, d);
  assert.deepEqual(d.abWerkMitschrift.bereichsErsatz.neu, {}, 'die Mutation trägt den Fehler');
});
