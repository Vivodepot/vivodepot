'use strict';
/* ═════════════════════════════════════════════════════════════════
   Lese-App je Rezept (Stufe 2 „Weg hinaus aus dem Kern“, 04.12.2026)
   ─────────────────────────────────────────────────────────────────
   Jedes Rezept hat seine Lese-App, gebacken aus demselben Rezept wie der Kern, aber nur in den Plätzen, die AB_WERK_REGIONEN für
   sie nennt (Feld `dateien`, zuerst AB_WERK_BRANDING_PRODUKT). Seit 07.12.2026 ist sie ein eigenes Erzeugnis
   (leseAppKonfektionieren), nicht Teil des Produkts: ein Produkt ist eine html-Datei (Produktentscheidung 10.09.2026,
   U2-ADR-361 Nachtrag). Die allgemeine Lese-App ohne Produkt ist die ungebackene Datei des Repos.
   - [Rezept] Die Lese-App eines Fixture-Rezepts trägt das Fixture-Modul und zeigt seinen Namen.
   - [Gerüst] Außerhalb der Plätze ist die Lese-App zweier Produkte byte-gleich (gerüstByteGleich je Datei).
   - [Ohne Rezept] Die Lese-App des Repos startet und zeigt den nativen Namen.
   - [Rot-Beweis] Eine Kopie mit eingebackenem Namen außerhalb des Platzes bewegt sich nicht mit dem Modul: dieselbe Prüfung fällt.
   ═════════════════════════════════════════════════════════════════ */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { konfektionieren, leseAppKonfektionieren, gerüstByteGleich, PRODUKT_DATEISATZ, LESE_DATEISATZ } = require('../tools/produkt-konfektionieren.js');
const { ladeLesen } = require('./load-lesen.js');
const { vorlageAufloesen } = require('../tools/lib/vorlage-aufloesen.js');

const REPO = path.join(__dirname, '..');
const LESE = fs.readFileSync(path.join(REPO, 'vivodepot-lesen.html'), 'utf8');

let TEMP;
let fn;
before(() => {
  TEMP = fs.mkdtempSync(path.join(os.tmpdir(), 'lese-app-konfektion-'));
  fn = require('./load-issuer.js').ladeIssuer().V.vorDepotKonfigurationDateiInhalt;
});
after(() => { if (TEMP) fs.rmSync(TEMP, { recursive: true, force: true }); });

function brandingModul(name) {
  const pfad = path.join(TEMP, 'branding-' + name.replace(/\W+/g, '-') + '.json');
  fs.writeFileSync(pfad, JSON.stringify({ modulTyp: 'branding', moduleVersion: 1, name, domain: 'praxis.example', herkunft: 'partner' }));
  return pfad;
}
// Die Inhaltstabellen bringt jedes Produktrezept mit; ohne sie wird keine Lese-App gebaut. Hier die aus dem Rezept der allgemeinen Lese-App.
const REZEPT_ORDNER = path.join(REPO, 'tools');
const INHALTE = JSON.parse(fs.readFileSync(path.join(REZEPT_ORDNER, 'lib', 'lese-rezept-oeffentlich.json'), 'utf8')).module
  .filter((m) => /^inhalt-module\/|^feld-umzuege/.test(m)).map((m) => vorlageAufloesen(REPO, path.join(REZEPT_ORDNER, m)));
function bauen(slug, eigene, leseQuelle) {
  const dateien = INHALTE.concat(eigene);
  return leseAppKonfektionieren({ ziel: TEMP, slug, unsignierteModulDateien: dateien, leseQuelle }).ordner;
}
const leseName = (ordner) => ladeLesen({ html: fs.readFileSync(path.join(ordner, 'vivodepot-lesen.html'), 'utf8') }).V._markeName();

/* Die Prüfung: zwei Produkte mit verschiedenem Namen im Rezept zeigen in ihrer Lese-App je ihren Namen. Gibt die Abweichungen zurück. */
function nameFolgtDemRezept(leseQuelle) {
  const a = bauen('lk-a', [brandingModul('Praxis Aurelia')], leseQuelle);
  const b = bauen('lk-b', [brandingModul('Praxis Birkenhain')], leseQuelle);
  const fehler = [];
  if (leseName(a) !== 'Praxis Aurelia') fehler.push('a zeigt ' + leseName(a));
  if (leseName(b) !== 'Praxis Birkenhain') fehler.push('b zeigt ' + leseName(b));
  return fehler;
}

test('[Lese-App·Konfektion·Rezept] die Lese-App eines Fixture-Rezepts trägt das Fixture-Modul und zeigt seinen Namen', () => {
  const ordner = bauen('lk-rezept', [brandingModul('Praxis Aurelia')]);
  assert.deepEqual(fs.readdirSync(ordner), LESE_DATEISATZ, 'das Erzeugnis der Lese-App ist genau die Lese-App');
  const text = fs.readFileSync(path.join(ordner, 'vivodepot-lesen.html'), 'utf8');
  const platz = text.slice(text.indexOf('/* AB_WERK_BRANDING_PRODUKT:BEGIN */'), text.indexOf('/* AB_WERK_BRANDING_PRODUKT:END */'));
  assert.match(platz, /"name":"Praxis Aurelia"/, 'das Modul steht im Platz');
  assert.equal(leseName(ordner), 'Praxis Aurelia');
  assert.deepEqual(nameFolgtDemRezept(), []);
});

test('[Lese-App·Konfektion·Gerüst] außerhalb der Plätze ist die Lese-App zweier Produkte byte-gleich', () => {
  const a = bauen('lk-g-a', [brandingModul('Praxis Aurelia')]);
  const b = bauen('lk-g-b', []);
  assert.notEqual(fs.readFileSync(path.join(a, 'vivodepot-lesen.html'), 'utf8'), fs.readFileSync(path.join(b, 'vivodepot-lesen.html'), 'utf8'),
    'Vorbedingung: die zwei Lese-Apps unterscheiden sich im Platz');
  assert.deepEqual(gerüstByteGleich(a, b, LESE_DATEISATZ), { gleich: true, abweichungen: [] });
  // Gegenprobe: ein Byte außerhalb der Plätze fällt auf.
  const p = path.join(b, 'vivodepot-lesen.html');
  fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace('</html>', '<!-- x --></html>'));
  assert.deepEqual(gerüstByteGleich(a, b, LESE_DATEISATZ).abweichungen, ['vivodepot-lesen.html']);
});

test('[Lese-App·Konfektion·Ohne Rezept] die Lese-App des Repos startet und zeigt den nativen Namen', () => {
  const { V } = ladeLesen({ html: LESE });
  assert.equal(V._markeName(), 'Vivodepot');
  assert.equal(V._markeDomain(), '', 'die Quelldatei nennt keine Domain; gefertigt folgt sie aus dem Impressum der Urheberin (tests/lese-app-marke.test.js)');
  const ohne = bauen('lk-ohne', []);
  assert.equal(leseName(ohne), 'Vivodepot', 'ein Produkt ohne Branding-Modul: nativer Name');
});

test('[Lese-App·Konfektion·Rot-Beweis] eine Kopie mit eingebackenem Namen außerhalb des Platzes bewegt sich nicht mit dem Modul', () => {
  const zeile = "  return _abWerkMarkeLesen('name') || HERKUNFTSORT_ANGABEN.urheberin.marke;";
  assert.equal(LESE.split(zeile).length, 2, 'Vorbedingung: die Zeile steht genau einmal in der Lese-App');
  const kopie = LESE.replace(zeile, "  return 'Praxis Aurelia';");
  const fehler = nameFolgtDemRezept(kopie);
  assert.deepEqual(fehler, ['b zeigt Praxis Aurelia'], 'die Prüfung aus [Rezept] fällt für die Kopie');
});

/* Der Dateiname beim Backen ist auch ein voller Pfad (die Kampagne bäckt den Kern aus seinem Pfad): die Zieldatei folgt dem
   Namen am Ende des Pfads; jede andere Bezeichnung meint den Kern. Ein wörtlicher Vergleich ließe den Kern ungebacken. */
const PTE = require('../tools/lib/produkt-text-erzeugen.js');
const KERN = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
function brandingKlassifiziert(name) {
  return [PTE._unsigniertesModulKlassifizieren({ modulTyp: 'branding', moduleVersion: 1, name, domain: 'praxis.example', herkunft: 'partner' }, 'probe.json')];
}
test('[Lese-App·Konfektion·Pfad] mit vollem Pfad backt der Kern und die Lese-App je ihr Modul', () => {
  const kern = PTE._abWerkModuleAufText(KERN, brandingKlassifiziert('Praxis Aurelia'), path.join(REPO, 'vivodepot.html'));
  assert.equal(kern.ergebnis.module.length, 1, 'der Kern aus seinem vollen Pfad trägt das Modul');
  assert.match(kern.quelle, /"name":"Praxis Aurelia"/);
  const bezeichnung = PTE._abWerkModuleAufText(KERN, brandingKlassifiziert('Praxis Aurelia'), 'vivodepot-privat-de.html');
  assert.equal(bezeichnung.ergebnis.module.length, 1, 'eine andere Bezeichnung meint den Kern');
  const lese = PTE._abWerkModuleAufText(LESE, brandingKlassifiziert('Praxis Birkenhain'), path.join(REPO, 'vivodepot-lesen.html'));
  assert.equal(lese.ergebnis.module.length, 1, 'die Lese-App aus ihrem vollen Pfad trägt das Modul');
  assert.match(lese.quelle, /"name":"Praxis Birkenhain"/);
});
test('[Lese-App·Konfektion·Pfad·Rot-Beweis] ein wörtlicher Vergleich mit dem vollen Pfad hätte keine Region gefunden', () => {
  const region = PTE.AB_WERK_REGIONEN.find((r) => r.kennung === 'AB_WERK_BRANDING_PRODUKT');
  assert.equal(PTE._regionDateien(region).includes(path.join(REPO, 'vivodepot.html')), false,
    'der volle Pfad steht in keiner Dateiliste: ohne den Namen am Ende des Pfads bliebe der Kern ungebacken');
});

/* Ein Produkt ist eine html-Datei (Produktentscheidung 10.09.2026): das Produkt aus demselben Rezept trägt die Lese-App nicht in
   seinem Ordner; sie entsteht getrennt. Rot-Beweis: läge sie im Produktordner, fiele diese Probe (und die Einzeldatei-Probe). */
test('[Lese-App·Konfektion·Getrennt] das Produkt bleibt eine Datei, die Lese-App ist ein eigenes Erzeugnis', () => {
  assert.deepEqual(PRODUKT_DATEISATZ, ['vivodepot.html']);
  assert.equal(PRODUKT_DATEISATZ.includes('vivodepot-lesen.html'), false);
  const VP = require('../tools/lib/vier-produkte.js');
  const r = konfektionieren({ ziel: path.join(TEMP, 'produkt'), slug: 'lk-produkt', modulauswahl: [], vorDepotKonfigurationInhaltFn: fn,
    unsignierteModulDateien: VP.modulDateienFuer(VP.PRODUKTE.find((p) => p.slug === 'privat-de')) });
  assert.deepEqual(fs.readdirSync(r.ordner), ['vivodepot.html']);
  assert.deepEqual(r.dateien, ['vivodepot.html']);
});
