'use strict';
/* FIM-Bezüge im Produkt (U2-ADR-456, 30.09.2026): Kennung, Fassung und Freigabestatus je Depot-Feld, aus bereiche/bezuege.json in das
   Inhalts-Modul fim-bezuege erzeugt, im fim-json-Export (unter dem Feld seit 07.10.2026 nicht mehr) — und der Export geprüft gegen die gepinnten Zeilen. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const R = require('../tools/fim-bezuege-region.js');
const { exportPruefen } = require('../tools/fim-export-pruefen.js');

const REPO = path.join(__dirname, '..');
const lesen = (p) => JSON.parse(fs.readFileSync(path.join(REPO, p), 'utf8'));
const TABELLE = lesen('bereiche/bezuege.json');
const LOCK = lesen('bereiche/bezuege-quellen.json');
const kopie = (o) => JSON.parse(JSON.stringify(o));

async function mitDepot() {
  const k = ladeKern();
  await k.V.depotAnlegen('Probe-Passwort-lang-genug-123!');
  k.V.akteurSelbstErklaeren('Tester');
  k.V.sektorFeldSetzen('identity', 'familyName', 'Muster');
  k.V.sektorFeldSetzen('identity', 'givenName', 'Erika');
  k.V.sektorFeldSetzen('identity', 'streetAddress', 'Hauptstraße 1');
  k.V.sektorFeldSetzen('identity', 'birthName', 'Beispiel');   // sensibel
  return k;
}

const MODUL_TEXT = fs.readFileSync(path.join(REPO, 'tools', 'inhalt-module', 'fim-bezuege-inhalt-modul.json'), 'utf8');
test('[FIM·Region] das Inhalts-Modul ist genau die Tabelle, und nur das Format-Modul nennt sie (tools/fim-bezuege-region.js)', () => {
  const kern = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  assert.ok(!/fim-bezuege|FIM_BEZUEGE|F0000/.test(kern), 'der Kern nennt weder die Tabelle noch eine Zeile daraus');
  const huelle = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'format-module', 'fim-json-format-modul.json'), 'utf8')).export.baue.mit.huelle;
  assert.equal(huelle.felder.tabelle, 'fim-bezuege');
  assert.equal(huelle.bezugsstand.tabelle, 'fim-bezuege');
  assert.equal(MODUL_TEXT, R.modulAusTabelle(R.zeilenAusTabelle(TABELLE, LOCK)));
});

test('[FIM·Region·Rot-Beweis] eine geänderte Tabellenzeile ergibt ein anderes Modul', () => {
  const t = kopie(TABELLE);
  t.zeilen.find((z) => z.datensatz === 'fim-baukasten').fassung = '9.9';
  assert.notEqual(MODUL_TEXT, R.modulAusTabelle(R.zeilenAusTabelle(t, LOCK)));
});

test('[FIM·Name] ohne belegte Freigabe steht in der Region kein Name — auch wenn die Tabelle einen trüge', () => {
  const t = kopie(TABELLE);
  t.fimNamenFreigabe = null;
  t.zeilen.find((z) => z.datensatz === 'fim-baukasten').name = 'erfundener Name';
  assert.ok(R.zeilenAusTabelle(t, LOCK).zeilen.every((z) => z.name === null));
  assert.ok(R.zeilenAusTabelle(TABELLE, LOCK).zeilen.every((z) => z.name), 'die echte Tabelle trägt je Zeile den Namen');
  t.fimNamenFreigabe = { datum: '2026-10-14', beleg: 'erfunden für die Probe' };
  assert.ok(R.zeilenAusTabelle(t, LOCK).zeilen.some((z) => z.name === 'erfundener Name'), 'Rot-Beweis: mit Freigabe käme der Name durch');
});

test('[FIM·Freigabe] fimNamenFreigabe trägt Datum und Beleg (Nachtrag 08.11.2026)', () => {
  const f = TABELLE.fimNamenFreigabe;
  assert.ok(f && /^\d{4}-\d{2}-\d{2}$/.test(f.datum) && typeof f.beleg === 'string' && f.beleg.length > 20, 'Datum und Beleg stehen da');
  assert.match(f.beleg, /FITKO/);
});

/* [FIM·Anzeige] entfällt seit 07.10.2026: der Bezug steht nicht mehr unter dem Feld (Entscheidung „keine technischen Markierungen in der
   Benutzersicht“, gehalten von der Benutzersicht-Probe). Er bleibt in den Daten und im Export (unten). */

test('[FIM·Export] fim-json trägt Bezugsdatensatz, Stand und je Wert den gepinnten Bezug — und der Prüfer findet nichts', async () => {
  const { V } = await mitDepot();
  const exp = V.kernAPI.exportiere('fim-json');
  assert.equal(exp.bezugsdatensatz, 'fim-baukasten');
  assert.equal(exp.fimSchema, undefined);
  const name = exp.felder.find((f) => f.kennung === 'identity.familyName');
  assert.deepEqual(name.fimFeld, { id: 'F60000227', fassung: '1.1', freigabestatus: '6', fest: true, name: 'Familienname' });
  assert.equal(exp.freigabestatusListe, 'urn:xoev-de:fim:codeliste:xdatenfelder.freigabestatus');
  assert.equal(name.wert, 'Muster');
  const strasse = exp.felder.find((f) => f.kennung === 'identity.streetAddress');
  assert.equal(strasse.fimFeld.fest, false);
  assert.equal(exp.felder.find((f) => f.kennung === 'identity.birthName'), undefined, 'sensibel nur mit Zustimmung');
  assert.deepEqual(exportPruefen(exp, TABELLE, LOCK), []);
  const mit = V.kernAPI.exportiere('fim-json', { sensibel: true });
  assert.ok(mit.felder.find((f) => f.kennung === 'identity.birthName'), 'mit Zustimmung steht der Geburtsname da');
  assert.deepEqual(exportPruefen(mit, TABELLE, LOCK), []);
});

test('[FIM·Export·Rot-Beweis] falsche Fassung, falscher Status, fest statt nicht fest, erfundene Zeile, Name, fehlender Stand — je ein Befund', async () => {
  const { V } = await mitDepot();
  const echt = V.kernAPI.exportiere('fim-json');
  const faelle = [
    (e) => { e.felder.find((f) => f.fimFeld.id === 'F60000227').fimFeld.fassung = '1.0'; },
    (e) => { e.felder.find((f) => f.fimFeld.id === 'F60000227').fimFeld.freigabestatus = '2'; },
    (e) => { delete e.freigabestatusListe; },
    (e) => { e.felder.find((f) => f.fimFeld.id === 'G00000587').fimFeld.fest = true; },
    (e) => { e.felder.push({ kennung: 'identity.familyName', wert: 'x', fimFeld: { id: 'F99999999', fassung: '1', freigabestatus: '6', fest: true } }); },
    (e) => { e.felder[0].fimFeld.name = 'erfundener Name'; },
    (e) => { e.bezugsstand = 'Abruf 2000-01-01'; },
    (e) => { e.fimSchema = 'fim-stammdaten-0001'; },
    // ein Wert ohne Code an einer Zeile, die das nicht erlaubt (ohneCode fehlt)
    (e) => { const f = e.felder.find((x) => x.fimFeld.id === 'F60000227'); f.wertHerkunft = 'optionswert-ohne-code'; delete f.codeliste; },
  ];
  for (const aendern of faelle) {
    const e = kopie(echt);
    aendern(e);
    assert.ok(exportPruefen(e, TABELLE, LOCK).length > 0, 'kein Befund für: ' + aendern.toString());
  }
});
