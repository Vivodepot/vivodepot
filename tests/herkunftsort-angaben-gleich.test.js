'use strict';
/* ═════════════════════════════════════════════════════════════════
   Die Angabe der Urheberin steht in EINEM Modul, und der Bau setzt sie in jedes Produkt ein (Spezifikation 34.7, U2-ADR-431)
   ─────────────────────────────────────────────────────────────────
   Name der Urheberin und Lizenzkennung stehen in tools/herkunftsort-angaben.json. Kern und Lese-App tragen den leeren Platz HERKUNFTSORT-ANGABEN mit der
   Prüfsumme des Moduls. Diese Datei ist rot, wenn die Quelldatei die Angabe trägt, wenn ein gebautes Produkt sie nicht oder anders trägt, wenn der Bau
   ohne das Modul oder mit einem anderen durchläuft, oder wenn ein Branding, ein Sprachmodul oder ein angedocktes Modul sie ersetzt.
   Das Werkzeug wird als PROZESS gefahren; sein Exit-Code ist das Ergebnis.
   ═════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const L = require('../tools/lib/herkunftsort-angaben.js');
const B = require('../tools/lib/bibliotheken-einsetzen.js');
const P = require('../tools/lib/produkt-text-erzeugen.js');
const { TRAEGER } = require('../tools/herkunftsort-angaben-schreiben.js');

const REPO = path.join(__dirname, '..');
const WERKZEUG = path.join(REPO, 'tools', 'herkunftsort-angaben-schreiben.js');
const lese = (d) => fs.readFileSync(path.join(REPO, d), 'utf8');
const fahre = (args) => spawnSync(process.execPath, [WERKZEUG, ...args], { encoding: 'utf8', timeout: 60000 });
/* Der Wortlaut, den jedes Produkt trägt: fest, damit eine Änderung am Modul oder am Einsetzen nicht unbemerkt nach außen geht. */
const ZEILE = "const HERKUNFTSORT_ANGABEN = Object.freeze({ urheberin: Object.freeze({ name: 'Vivodepot GmbH', marke: 'Vivodepot', ort: 'Berlin' }), lizenz: 'EUPL-1.2', schluessel: Object.freeze({ "
  + "herkunftPoweredBy: Object.freeze(['{urheberin}']), ausgabeErstelltMit: Object.freeze(['{urheberin}']), herkunftLizenzhinweis: Object.freeze(['{urheberin}', '{lizenz}']), "
  + "standardVorlageSigniertVon: Object.freeze(['{urheberin}']), modulSignierstelleGeprueftZusatz: Object.freeze(['{urheberin}']), modulSignierstelleGeprueftOhneNamen: Object.freeze(['{urheberin}']) }) });";
const zeilen = (text) => text.split('\n').filter((z) => /\bHERKUNFTSORT_ANGABEN = /.test(z));
const holen = (roh) => Object.assign((name) => fs.readFileSync(path.join(REPO, 'bibliotheken', name + '.js'), 'utf8'),
  { datei: (pfad) => (pfad === B.AUTHORSHIP_FILE ? roh : fs.existsSync(path.join(REPO, pfad)) ? lese(pfad) : null) });

test('[Herkunftsort-Angaben] jeder Träger trägt den leeren Platz mit der Prüfsumme des Moduls (Exit 0)', () => {
  const r = fahre(['--check']);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(TRAEGER.map((t) => t.datei).sort(), ['vivodepot-lesen.html', 'vivodepot.html']);
  assert.equal((r.stdout.match(/: gleich/g) || []).length, TRAEGER.length, 'Positivkontrolle: jeder Träger wurde verglichen');
  for (const t of TRAEGER) assert.deepEqual(zeilen(lese(t.datei)), [B.AUTHORSHIP_EMPTY], t.datei);
});

test('[Herkunftsort-Angaben] die Angabe steht nicht in der Quelldatei, und im gebauten Text genau einmal, im Wortlaut', () => {
  for (const t of TRAEGER) {
    const quelle = lese(t.datei);
    assert.ok(!quelle.includes("'Vivodepot GmbH'") && !quelle.includes("lizenz: 'EUPL-1.2'"), t.datei + ': die Angabe steht als Literal in der Quelldatei');
    const gebaut = B.kernMitBibliotheken(quelle);
    assert.deepEqual(zeilen(gebaut), [ZEILE], t.datei);
    assert.equal(L.blockFinden(gebaut).text, L.blockErzeugen(L.quelleRoh()), t.datei);
    assert.equal(gebaut.split("'Vivodepot GmbH'").length, 2, t.datei + ': der Name steht auch außerhalb des Platzes (zwei Wahrheiten)');
    assert.equal(B.kernMitBibliotheken(gebaut), gebaut, t.datei + ': ein gefüllter Text bleibt, wie er ist');
  }
  assert.match(lese('vivodepot-lesen.html'), /const URHEBER_LESEN = Object\.freeze\(\{ name: HERKUNFTSORT_ANGABEN\.urheberin\.name,/, 'URHEBER_LESEN ist abgeleitet, kein eigenes Literal');
});

test('[Herkunftsort-Angaben] jedes gebaute Produkt, die Lese-App und die Modul-Apps tragen den Wortlaut', () => {
  const V = require('../tools/lib/vier-produkte.js');
  const Pages = require('../tools/lib/pages-erzeugnis.js');
  for (const p of V.PRODUKTE) assert.deepEqual(zeilen(Pages.produktFuerPages(p.slug)), [ZEILE], p.slug);
  assert.deepEqual(zeilen(Pages.geruestMitErscheinungsbild()), [ZEILE], 'Modul-Apps');
  assert.deepEqual(zeilen(require('../tools/lib/lese-fertigen.js').leseGefertigtLesen(null, { pflicht: true })), [ZEILE], 'Lese-App');
});

test('[Herkunftsort-Angaben·Rot-Beweis] der Bau bricht ab, wenn das Modul fehlt, unvollständig ist, abweicht oder der Platz schon anders gefüllt ist', () => {
  const roh = L.quelleRoh();
  const q = JSON.parse(roh);
  const mit = (aendern) => { const k = JSON.parse(roh); aendern(k); return JSON.stringify(k, null, 2) + '\n'; };
  for (const t of TRAEGER) {
    const text = lese(t.datei);
    const bau = (r, x = text) => () => B.kernMitBibliotheken(x, { holen: holen(r) });
    assert.doesNotThrow(bau(roh), t.datei + ': Positivkontrolle');
    assert.throws(bau(null), /is missing/, t.datei + ': Modul fehlt');
    assert.throws(bau('{'), /is no JSON/, t.datei);
    assert.throws(bau(mit((k) => { k.urheberin.name = 'Fremdfirma GmbH'; })), /has the checksum/, t.datei + ': anderer Name');
    assert.throws(bau(roh + ' '), /has the checksum/, t.datei + ': jedes andere Byte');
    assert.throws(bau(mit((k) => { delete k.urheberin.name; })), /urheberin\.name is missing/, t.datei);
    assert.throws(bau(mit((k) => { k.lizenz = ''; })), /lizenz is missing/, t.datei);
    assert.throws(bau(mit((k) => { k.schluessel.herkunftPoweredBy = ['{marke}']; })), /no known placeholder/, t.datei);
    assert.throws(bau(mit((k) => { k.modulTyp = 'branding'; })), /lacks modulTyp/, t.datei);
    assert.throws(bau(roh, text.replace(B.AUTHORSHIP_EMPTY, ZEILE.replace(q.urheberin.name, 'Fremdfirma GmbH'))), /holds another name/, t.datei + ': von Hand gefüllt');
    assert.throws(bau(roh, text.replace(/ sha256-[0-9a-f]{64} \*\/\n\/\* Die Angaben, die/, ' */\n/* Die Angaben, die')), /names no checksum/, t.datei + ': Platz ohne Prüfsumme');
  }
});

test('[Herkunftsort-Angaben·Rot-Beweis] der Konfektionierer nimmt keinen Kern und keine Lese-App mit leerem Platz an', () => {
  const kern = B.kernMitBibliotheken(lese('vivodepot.html')).replace(ZEILE, B.AUTHORSHIP_EMPTY);
  const lesen = B.kernMitBibliotheken(lese('vivodepot-lesen.html')).replace(ZEILE, B.AUTHORSHIP_EMPTY);
  assert.throws(() => P.produktTextErzeugen(kern, { modulauswahl: [], unsignierteModule: [] }, 'probe'), /Angabe der Urheberin ist nicht eingesetzt/);
  assert.throws(() => P.leseTextErzeugen(lesen, { unsignierteModule: [] }, 'probe'), /Angabe der Urheberin ist nicht eingesetzt/);
});

test('[Herkunftsort-Angaben·Rot-Beweis] kein Branding, kein Sprachmodul und kein angedocktes Modul ersetzt die Angabe', () => {
  const V = require('../tools/lib/vier-produkte.js');
  const { vorlageAufloesen } = require('../tools/lib/vorlage-aufloesen.js');
  const p = V.PRODUKTE[0];
  const kern = B.kernMitBibliotheken(require('../tools/lib/ab-werk-listen.js').gefuelltLesen(path.join(REPO, 'vivodepot.html')));
  const module = V.modulDateienFuer(p).map((pfad) => ({ basisname: path.basename(pfad), roh: JSON.parse(fs.readFileSync(vorlageAufloesen(REPO, pfad), 'utf8')) }));
  const fremd = { modulTyp: 'authorship', urheberin: { name: 'Fremdfirma GmbH', marke: 'Fremdfirma', ort: 'Bonn' }, lizenz: 'MIT', schluessel: { herkunftPoweredBy: ['{urheberin}'] } };
  const inhalt = require('./load-issuer.js').ladeIssuer().V.vorDepotKonfigurationDateiInhalt;
  const bauen = (liste) => P.produktTextErzeugen(kern, { modulauswahl: [], vorDepotKonfigurationInhaltFn: inhalt, unsignierteModule: liste }, 'probe').text;
  // Im Rezept: ein eigenes Modul der Urheberin wird abgewiesen, Felder in Marke und Sprachmodul erreichen den Platz nicht.
  assert.throws(() => bauen([...module, { basisname: 'fremd.json', roh: fremd }]), /fremd\.json/);
  const unterwandert = module.map((m) => (['branding', 'textsatz'].includes(m.roh.modulTyp) ? { ...m, roh: { ...m.roh, urheberin: fremd.urheberin, HERKUNFTSORT_ANGABEN: fremd } } : m));
  assert.ok(module.some((m) => m.roh.modulTyp === 'branding') && module.some((m) => m.roh.modulTyp === 'textsatz'), 'Vorbedingung: Marke und Sprache sind im Rezept');
  let text = null;
  try { text = bauen(unterwandert); } catch (e) { assert.match(e.message, /urheberin|HERKUNFTSORT_ANGABEN|Schlüssel|Feld/i); }
  if (text !== null) assert.deepEqual(zeilen(text), [ZEILE]);
  // Zur Laufzeit: der geladene Kern lässt ein solches Modul nicht ein, und die Konstante ist eingefroren.
  const K = require('./load-kern.js').ladeKern().V;
  for (const herausgeber of [undefined, 'fremdfirma']) {
    const r = K.modulEinlassen(JSON.stringify(fremd), K.leeresDepot(), herausgeber);
    assert.equal(r.angenommen, false, 'angedockt: ' + JSON.stringify(r).slice(0, 200));
  }
  assert.match(K._ueberHinweiseAbschnitteHTML(), /Vivodepot/);
  assert.doesNotMatch(K._ueberHinweiseAbschnitteHTML(), /Fremdfirma/);
});

test('[Herkunftsort-Angaben·Rot-Beweis] eine andere Prüfsumme, eine Angabe im Platz und ein fehlender Platz sind rot (Exit 1), Schreiben behebt es', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'herkunftsort-angaben-'));
  try {
    for (const t of TRAEGER) fs.copyFileSync(path.join(REPO, t.datei), path.join(tmp, t.datei));
    const lesen = path.join(tmp, 'vivodepot-lesen.html');
    const kern = path.join(tmp, 'vivodepot.html');
    const orig = fs.readFileSync(lesen, 'utf8');
    const summe = / sha256-[0-9a-f]{64} \*\/\n\/\* Die Angaben, die/;
    assert.match(orig, summe, 'Pflanzung ohne Anker');
    for (const gepflanzt of [orig.replace(summe, ' sha256-' + '0'.repeat(64) + ' */\n/* Die Angaben, die'), orig.replace(B.AUTHORSHIP_EMPTY, ZEILE)]) {
      fs.writeFileSync(lesen, gepflanzt);
      const abw = fahre(['--check', '--depot', tmp]);
      assert.equal(abw.status, 1, abw.stdout + abw.stderr);
      assert.match(abw.stdout, /vivodepot-lesen\.html: ABWEICHUNG/);
      assert.match(abw.stdout, /vivodepot\.html: gleich/);
    }
    fs.writeFileSync(lesen, orig);
    const kernText = fs.readFileSync(kern, 'utf8');
    const b = L.blockFinden(kernText);
    fs.writeFileSync(kern, kernText.slice(0, b.start) + kernText.slice(b.ende));
    const fehlt = fahre(['--check', '--depot', tmp]);
    assert.equal(fehlt.status, 1);
    assert.match(fehlt.stdout, /vivodepot\.html: Block FEHLT/);
    assert.equal(fahre(['--depot', tmp]).status, 0);
    assert.equal(fahre(['--check', '--depot', tmp]).status, 0);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('[Herkunftsort-Angaben] der Konfektionierer liest DIESELBE Schlüsselmenge aus dem Kern-Text (rezeptPruefen)', () => {
  const kern = B.kernMitBibliotheken(lese('vivodepot.html'));
  const a = L.angabenLesen(kern);
  assert.ok(a, 'der gebaute Kern trägt den Block HERKUNFTSORT_ANGABEN nicht');
  // ausgabeErstelltMit seit dem U2-ADR-400-Nachtrag vom 18.10.2026: „Erstellt mit {urheberin}“ auf jeder Ausgabe.
  // standardVorlageSigniertVon seit 06.11.2026 (TREUHAND-BEHOERDENNAME, mit Wort vom 06.11.2026): Signatur stammt vom Vorlagenschlüssel der Urheberin, nicht von der Marke.
  // modulSignierstelleGeprueft* seit 30.11.2026: geprüft hat die Signierstelle der Urheberin (U2-ADR-498), nicht die Marke.
  assert.deepEqual(Object.keys(a.schluessel).sort(), ['ausgabeErstelltMit', 'herkunftLizenzhinweis', 'herkunftPoweredBy', 'modulSignierstelleGeprueftOhneNamen', 'modulSignierstelleGeprueftZusatz', 'standardVorlageSigniertVon']);
  const modul = (texte) => [{ modulTyp: 'textsatz', sprache: 'xx', texte }];
  assert.deepEqual(L.rezeptPruefen(kern, modul({ 'strings:herkunftPoweredBy.text': 'Made by {urheberin}' })), []);
  assert.equal(L.rezeptPruefen(kern, modul({ 'strings:herkunftPoweredBy.text': 'Made by someone' })).length, 1);
  assert.equal(L.rezeptPruefen(kern, modul({ 'strings:herkunftLizenzhinweis.text': '{urheberin} under {marke}' })).length >= 2, true);
  assert.deepEqual(L.rezeptPruefen(kern, modul({ 'strings:anderer.text': 'ohne Bezug' })), [], 'ein anderer Schlüssel ist kein Verstoß');
  assert.equal(L.rezeptPruefen('kein Block hier', modul({})).length, 1, 'ein Kern ohne Block ist nicht prüfbar — nicht grün');
});
