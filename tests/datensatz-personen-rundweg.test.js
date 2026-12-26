'use strict';
/* Befund BEREICHDATENSATZ-OHNE-PERSONEN (30.11.2026, HOCH): eine Person, auf die ein herausgegebenes Feld verweist (Bevollmächtigte
   einer Vollmacht, Kontakt im Notfall), kommt mit ihrem Namen an, wenn der Datensatz (Hülle vivodepot-anlass@1) in ein leeres Depot
   eingelesen wird. `roh` trägt nur die Kennung ins Personenregister des Quelldepots; den Namen trägt der Block `personen`
   (antwort-schema.json, derselbe Block wie in der Antwort auf eine Anfrage), und der Datensatz-Leser setzt ihn ein.
   Je Weg: als Datei und als PDF (der eingebettete Datensatz, aus dem echten PDF gelesen), für
     - den Bereichsdatensatz (bereichDatensatz) mit der Vollmacht und einen Bereich ohne Standard mit einem Personenverweis (dessen
       PDF den Datensatz selbst einbettet, flowBereichPdf → _bereicheAusgabeRoh),
     - den Anlassdatensatz (anlassDatensatz) mit der Vollmacht (anlassPdfAusgeben mit dem Datensatz als Anhang, wie der Herausgabe-Weg).
   Gelesen wird über die Vorschau: importPlan schreibt nichts, erst importAnwenden. Weitere Personenangaben (Anschrift,
   Geburtsdatum, Telefon) reisen nicht mit (Verweis-Export-Regel D0).
   ROT: ohne Block `personen` oder ohne Datensatz-Leser kommt die Person ohne Namen oder gar nicht an. Die Angaben sind erfunden. */
const { test } = require('node:test');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
const assert = require('node:assert/strict');
const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');

const PW = 'datensatz-personen-rundweg-pw-2026';
const NAME = 'Ottilie Brennnessel';
const BEREICHE_OHNE_STANDARD = ['emergencyPreparedness', 'pets', 'personal', 'housing'];
const BINDUNGEN = ['bereichDatensatz', 'anlassPdfAusgeben', 'formatSerialisieren'];
const ohneTor = (f) => f && !f.sichtbarWenn && !f.verborgenWenn;

async function depot() {
  const k = ladeMitAusgabe({ zusatzBindungen: BINDUNGEN });
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('Tester');
  return k;
}

async function quelle() {
  const k = await depot();
  const V = k.V;
  V.personHinzufuegen({ name: NAME, birthDate: '1961-11-02', adresse: 'Musterweg 1, 50667 Köln', tel: '0221 123456' });
  const d = V.getData();
  const p = d.menschen.find((m) => m.name === NAME);
  d.sektoren.advanceCare = Object.assign({}, d.sektoren.advanceCare, {
    provisionInstruments: [{ id: 'vm-1', instrument: 'enduring-power-of-attorney', authorizedPersons: [{ ref: p.id }] }],
  });
  V.setData(d);
  return { k, ref: p.id };
}

/* Der Name, der im Zieldepot an einem Verweis steht: als Namenseingabe (override) oder als Person im Register. */
function namenAm(Z, wert) {
  const menschen = Z.getData().menschen || [];
  return (Array.isArray(wert) ? wert : [wert]).filter(Boolean)
    .map((x) => (typeof x === 'string' ? x : x.override || ((menschen.find((m) => m && m.id === x.ref) || {}).name) || ''));
}

async function einlesen(text, wo) {
  const z = await depot();
  const Z = z.V;
  assert.equal(Z.importFormatErkennen(text, undefined), 'vivodepot-datensatz', wo + ': der Datensatz-Leser erkennt die Datei');
  const vorher = JSON.stringify({ s: Z.getData().sektoren, m: Z.getData().menschen });
  const plan = Z.importPlan('vivodepot-datensatz', text);
  assert.ok(plan && !plan.ungueltig, wo + ': gültiger Plan');
  assert.equal(JSON.stringify({ s: Z.getData().sektoren, m: Z.getData().menschen }), vorher, wo + ': die Vorschau schreibt nichts');
  Z.importAnwenden(plan, {});
  return Z;
}

function pruefeVollmacht(Z, wo) {
  const zeilen = ((Z.getData().sektoren.advanceCare || {}).provisionInstruments) || [];
  const z = zeilen.find((r) => r && r.instrument === 'enduring-power-of-attorney');
  assert.ok(z, wo + ': die Vollmacht kommt an');
  assert.deepEqual(namenAm(Z, z.authorizedPersons), [NAME], wo + ': die Bevollmächtigte kommt mit Namen an');
  const alles = JSON.stringify({ s: Z.getData().sektoren, m: Z.getData().menschen });
  for (const nie of ['Musterweg', '1961-11-02', '0221 123456']) assert.ok(!alles.includes(nie), wo + ': „' + nie + '“ reist nicht mit');
}

/* Das eingebettete JSON aus einem echten PDF. */
async function pdfDatensatz(k, n, wo) {
  const anh = await k.V.pdfAnhaengeLesen(await k.bytes(n));
  const json = (anh || []).filter((a) => /\.json$/i.test(a.dateiname || ''))
    .map((a) => Buffer.from(a.bytes).toString('utf8')).find((t) => { try { return JSON.parse(t).format; } catch (_) { return false; } });
  assert.ok(json, wo + ': am PDF hängt ein Datensatz (' + JSON.stringify((anh || []).map((a) => a.dateiname)) + ')');
  return json;
}

test('[Personen·Rundweg·Bereich·Datei] Bereichsdatensatz mit Vollmacht: die Bevollmächtigte kommt mit Namen an', async () => {
  const { k } = await quelle();
  const ds = k.V.__zusatz.bereichDatensatz('advanceCare', { sensibel: true });
  assert.ok(ds, 'Vorbedingung: ein Bereichsdatensatz');
  pruefeVollmacht(await einlesen(k.V.__zusatz.formatSerialisieren(ds), 'Bereich/Datei'), 'Bereich/Datei');
});

test('[Personen·Rundweg·Anlass·Datei und PDF] Anlassdatensatz mit Vollmacht: als Datei und aus dem PDF mit Namen', async () => {
  const { k } = await quelle();
  const V = k.V;
  const a = (V.ANLAESSE || []).find((x) => x && (V.anlassEintraege(x.id) || []).some((e) => e.quelle === 'advanceCare' && e.feld === 'provisionInstruments'));
  assert.ok(a, 'Vorbedingung: ein Anlass nennt die Vollmachten');
  const ds = V.anlassDatensatz(a.id, { sensibel: true });
  assert.ok(ds && ds.felder.some((f) => f.feld === 'provisionInstruments'), 'Vorbedingung: die Vollmacht steht im Anlassdatensatz');
  const datei = JSON.stringify(ds, null, 2);   // wie der Datei-Weg der Herausgabe
  pruefeVollmacht(await einlesen(datei, 'Anlass/Datei'), 'Anlass/Datei');
  const vorher = k.gefangen.length;
  const weg = await V.__zusatz.anlassPdfAusgeben(ds, 'Anlass-Probe', { zweck: 'aufbewahren', anhang: { inhalt: ds, name: 'Anlass-Probe.json', mime: 'application/json' } });
  assert.ok(weg !== 'kein-jspdf' && weg !== 'kein-modell' && weg !== 'schrift-luecke' && weg !== 'abgebrochen', 'Vorbedingung: ein PDF (' + weg + ')');
  assert.ok(await warteAufDateien(k, vorher + 1, 8000) >= vorher + 1, 'Vorbedingung: das PDF ist ausgegeben');
  pruefeVollmacht(await einlesen(await pdfDatensatz(k, vorher, 'Anlass/PDF'), 'Anlass/PDF'), 'Anlass/PDF');
});

test('[Personen·Rundweg·Bereich ohne Standard·Datei und PDF] ein Personenverweis kommt mit Namen an', async () => {
  const { k, ref } = await quelle();
  const V = k.V;
  let gefunden = null;
  for (const id of BEREICHE_OHNE_STANDARD) {
    const f = (V.bereichFelder(id) || []).find((x) => ohneTor(x) && x.typ === 'ref' && (x.entitaet || 'person') === 'person' && !V.feldIstSensibel(x, id));
    if (f) { gefunden = { id, f }; break; }
  }
  assert.ok(gefunden, 'Vorbedingung: ein Bereich ohne Standard hat ein Personenfeld');
  V.sektorFeldSetzen(gefunden.id, gefunden.f.id, { ref });
  const ds = V.__zusatz.bereichDatensatz(gefunden.id, {});
  assert.ok(ds && ds.felder.some((x) => x.feld === gefunden.f.id), 'Vorbedingung: der Verweis steht im Datensatz');
  const pruefe = (Z, wo) => {
    assert.deepEqual(namenAm(Z, (Z.getData().sektoren[gefunden.id] || {})[gefunden.f.id]), [NAME], wo + ': die Person kommt mit Namen an');
  };
  pruefe(await einlesen(V.__zusatz.formatSerialisieren(ds), 'Bereich ohne Standard/Datei'), 'Bereich ohne Standard/Datei');
  const vorher = k.gefangen.length;
  V.flowBereichPdf(gefunden.id, { zweck: 'aufbewahren' });
  assert.ok(await warteAufDateien(k, vorher + 1, 8000) >= vorher + 1, 'Vorbedingung: das PDF ist ausgegeben');
  pruefe(await einlesen(await pdfDatensatz(k, vorher, 'Bereich ohne Standard/PDF'), 'Bereich ohne Standard/PDF'), 'Bereich ohne Standard/PDF');
});

/* Rot-Beweis: ein Kern, dessen Datensatz den Block `personen` nicht trägt (die eine Stelle am Ende von _datensatzAusEintraegen fehlt).
   Dann kommt die Bevollmächtigte nicht mit Namen an. */
test('[Personen·Rundweg·Rot-Beweis] ohne Block personen an der Quelle kommt die Bevollmächtigte nicht mit Namen an', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const STELLE = '  _antwortVerweiseAufloesen(ds, [], new Set(), inklSensibel);\n  return ds;\n}';
  const kern = mitBibliothekenLesen(path.join(__dirname, '..', 'vivodepot.html'));
  assert.equal(kern.split(STELLE).length - 1, 1, 'Vorbedingung: die eine Stelle steht genau einmal');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-personen-rundweg-rot-'));
  const kopie = path.join(ordner, 'vivodepot.html');
  fs.writeFileSync(kopie, kern.split(STELLE).join('  return ds;\n}'), 'utf8');
  try {
    const lade = async () => {
      const k = ladeMitAusgabe({ zusatzBindungen: BINDUNGEN, htmlPfad: kopie, backen: true });
      await k.V.depotAnlegen(PW);
      k.V.akteurSelbstErklaeren('Tester');
      return k;
    };
    const q = await lade();
    q.V.personHinzufuegen({ name: NAME });
    const d = q.V.getData();
    const p = d.menschen.find((m) => m.name === NAME);
    d.sektoren.advanceCare = Object.assign({}, d.sektoren.advanceCare, {
      provisionInstruments: [{ id: 'vm-1', instrument: 'enduring-power-of-attorney', authorizedPersons: [{ ref: p.id }] }],
    });
    q.V.setData(d);
    const text = q.V.__zusatz.formatSerialisieren(q.V.__zusatz.bereichDatensatz('advanceCare', { sensibel: true }));
    const z = await lade();
    const Z = z.V;
    Z.importAnwenden(Z.importPlan('vivodepot-datensatz', text), {});
    const zeile = (((Z.getData().sektoren.advanceCare || {}).provisionInstruments) || []).find((r) => r && r.instrument === 'enduring-power-of-attorney');
    assert.notDeepEqual(namenAm(Z, (zeile && zeile.authorizedPersons) || []), [NAME], 'ohne Block personen kam die Bevollmächtigte trotzdem mit Namen an');
  } finally {
    fs.rmSync(ordner, { recursive: true, force: true });
  }
});
