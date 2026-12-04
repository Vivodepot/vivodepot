'use strict';
/* Die Anlass-Seiten der Lese-App nennen Feld und Bereich in der Sprache des Depots, aus derselben Stelle wie die Bereichsseite:
   erst der Textsatz (`<bereich>.<feld>.label`, Listenspalte `<bereich>.<liste>/<spalte>.label`, Personenregister
   `menschenRegister.label` wie im Kern), sonst die Beschriftung der Definition; der Bereich über `bereichNameLesen`. Vorher schrieb
   `situationModell` die eingebauten deutschen Beschriftungen roh, ein englisches Depot zeigte „Vorname · Identität & Person“.
   Proben am echten Weg einer Datei (Rezept konfektioniert, Kern schreibt, Lese-App liest):
     1. privat-en und pro-en: keine Zeile einer Anlass-Seite trägt einen deutschen Feld- oder Bereichsnamen, zu dem der englische
        Textsatz eine eigene Fassung hat; Vorname und Bereich der Identität stehen englisch, das Personenregister heißt englisch.
     2. privat-de: unverändert deutsch.
     3. Rot-Beweis: mit der alten Zeile (roh qF.label, qS.label) trägt pro-en wieder „Vorname“. */
const { after } = require('node:test');
const test = require('./helfer/nur-privat.js').testMitPrivat(__filename);   // nur-privat: s. tests/helfer/nur-privat.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { konfektionieren } = require('../tools/produkt-konfektionieren.js');
const L = require('../tools/lib/vier-produkte.js');
const LOAD_KERN = require.resolve('./load-kern.js');
const LOAD_LESEN = require.resolve('./load-lesen.js');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'lese-anlass-sprache-'));
after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const texte = (datei) => { const j = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', datei), 'utf8')); return j.texte || j; };
const EN = texte('textsatz-en-modul.json');
const DE = texte('textsatz-de-modul.json');
/* Deutsche Beschriftungen, zu denen es eine abweichende englische Fassung gibt. */
const DEUTSCH_MIT_ENGLISCH = new Set(Object.keys(DE).filter((k) => /\.label$/.test(k) && typeof EN[k] === 'string' && EN[k] !== DE[k]).map((k) => DE[k]));

function depotFuer(produkt) {
  const r = konfektionieren({
    ziel: path.join(TMP, produkt.slug), slug: produkt.slug, modulauswahl: [],
    vorDepotKonfigurationInhaltFn: () => 'window.__vorDepotKonfiguration = [];\n',
    unsignierteModulDateien: L.modulDateienFuer(produkt),
  });
  const vorher = process.env.KERN_HTML_PATH;
  process.env.KERN_HTML_PATH = path.join(r.ordner, 'vivodepot.html');
  delete require.cache[LOAD_KERN];
  try {
    const K = require(LOAD_KERN).ladeKern({ blank: true }).V;
    const d = K.leeresDepot();
    K._abWerkStrukturInsDepot(d);
    d.sektoren = d.sektoren || {};
    d.sektoren.identity = Object.assign({}, d.sektoren.identity, { givenName: 'Erika', familyName: 'Muster' });
    d.menschen = [{ id: 'm1', name: 'Anna Beispiel' }];
    return d;
  } finally {
    if (vorher === undefined) delete process.env.KERN_HTML_PATH; else process.env.KERN_HTML_PATH = vorher;
    delete require.cache[LOAD_KERN];
  }
}
function lesen(produkt, depot, leseDatei) {
  const kopie = JSON.parse(JSON.stringify(depot));
  if (produkt.sprache !== 'de') kopie.textsprache = produkt.sprache;
  const vorher = process.env.LESEN_HTML_PATH;
  if (leseDatei) process.env.LESEN_HTML_PATH = leseDatei;
  delete require.cache[LOAD_LESEN];
  let V;
  try { V = require(LOAD_LESEN).ladeLesen().V; } finally {
    if (vorher === undefined) delete process.env.LESEN_HTML_PATH; else process.env.LESEN_HTML_PATH = vorher;
    delete require.cache[LOAD_LESEN];
  }
  V._bereichsDefinitionenPruefenSynchronLesen(kopie);
  V.setData(kopie);
  V._textsatzModuleAusDepotAnmelden(V.getData());
  V._bereichsModuleAusDepotAnmeldenLesen(V.getData());
  return V;
}
function anlassZeilen(V) {
  const raus = [];
  for (const si of V.situationenAlleLesen()) {
    const m = V.situationModell(si.id);
    for (const b of ((m && m.bloecke) || [])) for (const z of (b.zeilen || [])) raus.push(Object.assign({ sit: si.id }, z));
  }
  return raus;
}
const produkt = (slug) => L.PRODUKTE.find((p) => p.slug === slug);

for (const slug of ['privat-en', 'pro-en']) {
  test('[Lese-App·Anlass·Sprache·' + slug + '] Feld- und Bereichsnamen der Anlass-Seiten englisch', () => {
    const V = lesen(produkt(slug), depotFuer(produkt(slug)));
    const zeilen = anlassZeilen(V);
    assert.ok(zeilen.length >= 5, slug + ': Testaufbau, die Anlass-Seiten tragen Zeilen: ' + zeilen.length);
    const deutsch = zeilen.filter((z) => DEUTSCH_MIT_ENGLISCH.has(z.label) || DEUTSCH_MIT_ENGLISCH.has(z.quelle))
      .map((z) => z.sit + ': ' + z.label + ' · ' + z.quelle);
    assert.deepEqual([...new Set(deutsch)], [], slug + ': deutsche Namen auf Anlass-Seiten');
    const vorname = zeilen.find((z) => z.label === EN['identity.givenName.label']);
    assert.ok(vorname, slug + ': der Vorname steht englisch');
    assert.equal(vorname.quelle, EN['identity.label'], slug + ': der Bereich der Identität steht englisch');
    const menschen = zeilen.filter((z) => z.label === EN['menschenRegister.label'] || z.label === DE['menschenRegister.label']);
    for (const z of menschen) assert.equal(z.label, EN['menschenRegister.label'], slug + ': Personenregister englisch');
  });
}

test('[Lese-App·Anlass·Sprache·privat-de] unverändert deutsch', () => {
  const V = lesen(produkt('privat-de'), depotFuer(produkt('privat-de')));
  const vorname = anlassZeilen(V).find((z) => z.label === DE['identity.givenName.label']);
  assert.ok(vorname, 'der Vorname steht deutsch');
  assert.equal(vorname.quelle, DE['identity.label']);
});

test('[Lese-App·Anlass·Sprache·Rot-Beweis] mit der alten Zeile (roh qF.label, qS.label) trägt pro-en wieder „Vorname“', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'vivodepot-lesen.html'), 'utf8');
  const neu = "        zeilen.push({ label: _anlassFeldNameLesen(eintrag.quelle, eintrag.feld, qF), wert: _wertTextMenschlich(qF || { typ: 'text' }, roh, eintrag.quelle), quelle: bereichNameLesen(qS) || eintrag.quelle });\n";
  assert.equal(html.split(neu).length, 2, 'die Zeile steht genau einmal in der Lese-App');
  const alt = "        zeilen.push({ label: (qF && qF.label) || eintrag.feld, wert: _wertTextMenschlich(qF || { typ: 'text' }, roh, eintrag.quelle), quelle: (qS && qS.label) || eintrag.quelle });\n";
  const datei = path.join(TMP, 'lesen-alt.html');
  fs.writeFileSync(datei, html.replace(neu, alt));
  const zeilen = anlassZeilen(lesen(produkt('pro-en'), depotFuer(produkt('pro-en')), datei));
  assert.ok(zeilen.some((z) => z.label === DE['identity.givenName.label']), 'die Mutation trägt den alten Fehler');
});
