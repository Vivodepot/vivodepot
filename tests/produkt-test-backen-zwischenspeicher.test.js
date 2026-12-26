'use strict';
/* Der Zwischenspeicher des Test-Backens (tests/produkt-test-backen.js).
   Jeder ladeKern()-Aufruf ohne eigene Kern-Angabe bäckt das Standardprodukt. Das Backen ist eine reine Funktion seiner
   Eingaben (Kern-Text, Produkt, Optionen, Inhalt der Moduldateien) und kostet ein Vielfaches des Ladens; es wird darum
   je Prozess einmal je Eingabe gerechnet. Diese Probe hält fest, was dabei nicht verloren gehen darf:
     · gleiche Eingaben: gebacken wird einmal, der Text ist derselbe wie ohne Zwischenspeicher;
     · JEDE geänderte Eingabe bäckt neu: Kern-Text, Produkt, Option, Inhalt einer Moduldatei;
     · ladeKern() gibt weiter je Aufruf einen frischen Kern, Zustand wandert nicht von einem zum nächsten.
   Rot-Beweis: ein Vergleich ohne die Modul-Inhalte liefert nach einer Moduländerung den alten Text. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');

const REPO = path.join(__dirname, '..');
const BACKEN_PFAD = path.join(__dirname, 'produkt-test-backen.js');
const B = require('./produkt-test-backen.js');
const KERN = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
const TEXTSATZ_DE = path.join(REPO, 'tools', 'textsatz-de-modul.json');

/* Wie oft `fn` wirklich bäckt. */
function backvorgaenge(fn) {
  const vorher = B.backZaehler();
  const ergebnis = fn();
  return { ergebnis, gebacken: B.backZaehler() - vorher };
}

/* Ein Kern-Text, der sich vom echten nur in einem angehängten Kommentar unterscheidet. */
const kernMitMarke = (marke) => KERN + '\n<!-- ' + marke + ' -->\n';

/* Eine Wegwerf-Kopie des deutschen Sprachmoduls, in der ein Text ersetzt ist (opts.textsatzDeModulPfad biegt nur diesen Pfad um). */
function sprachmodulKopie(dir, ersetze, durch) {
  const text = fs.readFileSync(TEXTSATZ_DE, 'utf8');
  assert.ok(text.includes(ersetze), 'das deutsche Sprachmodul enthält „' + ersetze + '“ nicht; die Probe hätte nichts verändert');
  const ziel = path.join(dir, 'textsatz-de-modul.json');
  fs.writeFileSync(ziel, text.replace(ersetze, durch));
  return ziel;
}

test('[Zwischenspeicher] gleicher Kern, gleiches Produkt: gebacken wird einmal, der Text ist derselbe', () => {
  B.zwischenspeicherLeeren();
  const erster = backvorgaenge(() => B.testProduktText(KERN, { slug: 'privat-de' }));
  const zweiter = backvorgaenge(() => B.testProduktText(KERN, { slug: 'privat-de' }));
  assert.equal(erster.gebacken, 1);
  assert.equal(zweiter.gebacken, 0);
  assert.equal(zweiter.ergebnis, erster.ergebnis);
});

test('[Zwischenspeicher] der Text aus dem Zwischenspeicher ist der, den ein frisches Backen liefert', () => {
  B.zwischenspeicherLeeren();
  const frisch = B.testProduktText(KERN, { slug: 'privat-de' });
  const ausSpeicher = B.testProduktText(KERN, { slug: 'privat-de' });
  B.zwischenspeicherLeeren();
  const wiederFrisch = backvorgaenge(() => B.testProduktText(KERN, { slug: 'privat-de' }));
  assert.equal(wiederFrisch.gebacken, 1);
  assert.equal(ausSpeicher, frisch);
  assert.equal(wiederFrisch.ergebnis, frisch);
});

test('[Zwischenspeicher] ein anderes Produkt bäckt neu und liefert einen anderen Text', () => {
  B.zwischenspeicherLeeren();
  const de = B.testProduktText(KERN, { slug: 'privat-de' });
  const en = backvorgaenge(() => B.testProduktText(KERN, { slug: 'privat-en' }));
  assert.equal(en.gebacken, 1);
  assert.notEqual(en.ergebnis, de);
});

test('[Zwischenspeicher] jede Option ist Teil der Eingabe: ohneBereiche und entwicklerleiste backen je neu', () => {
  B.zwischenspeicherLeeren();
  const voll = B.testProduktText(KERN, { slug: 'privat-de' });
  const ohneBereiche = backvorgaenge(() => B.testProduktText(KERN, { slug: 'privat-de', ohneBereiche: true }));
  const ohneLeiste = backvorgaenge(() => B.testProduktText(KERN, { slug: 'privat-de', entwicklerleiste: false }));
  assert.equal(ohneBereiche.gebacken, 1);
  assert.equal(ohneLeiste.gebacken, 1);
  assert.notEqual(ohneBereiche.ergebnis, voll);
  assert.notEqual(ohneLeiste.ergebnis, voll);
  assert.notEqual(ohneLeiste.ergebnis, ohneBereiche.ergebnis);
});

test('[Zwischenspeicher] ein veränderter Kern-Text bäckt neu und steht im Ergebnis', () => {
  B.zwischenspeicherLeeren();
  B.testProduktText(KERN, { slug: 'privat-de' });
  const mutiert = backvorgaenge(() => B.testProduktText(kernMitMarke('zwischenspeicher-probe'), { slug: 'privat-de' }));
  assert.equal(mutiert.gebacken, 1);
  assert.ok(mutiert.ergebnis.includes('<!-- zwischenspeicher-probe -->'), 'der gebackene Text trägt die Marke des veränderten Kerns nicht');
});

test('[Zwischenspeicher] eine geänderte Moduldatei bäckt neu, auch unter demselben Pfad', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backen-modul-'));
  try {
    B.zwischenspeicherLeeren();
    const pfad = sprachmodulKopie(dir, 'Depot', 'Depot');   // unveränderte Kopie
    const vorher = backvorgaenge(() => B.testProduktText(KERN, { slug: 'privat-de', textsatzDeModulPfad: pfad }));
    assert.equal(vorher.gebacken, 1);
    assert.ok(!vorher.ergebnis.includes('ZWISCHENSPEICHERPROBE'));
    sprachmodulKopie(dir, 'Depot', 'ZWISCHENSPEICHERPROBE');   // derselbe Pfad, anderer Inhalt
    const nachher = backvorgaenge(() => B.testProduktText(KERN, { slug: 'privat-de', textsatzDeModulPfad: pfad }));
    assert.equal(nachher.gebacken, 1, 'nach der Änderung der Moduldatei wurde nicht neu gebacken');
    assert.ok(nachher.ergebnis.includes('ZWISCHENSPEICHERPROBE'), 'der gebackene Text trägt die Änderung der Moduldatei nicht');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('[Zwischenspeicher] höchstens GEBACKEN_HOECHSTENS Texte bleiben liegen, der am längsten ungenutzte geht zuerst', () => {
  B.zwischenspeicherLeeren();
  const n = B.GEBACKEN_HOECHSTENS;
  assert.ok(Number.isInteger(n) && n >= 2, 'GEBACKEN_HOECHSTENS ist keine ganze Zahl ab 2: ' + n);
  for (let i = 0; i < n; i++) B.testProduktText(kernMitMarke('grenze-' + i), { slug: 'privat-de' });
  // den ältesten noch einmal nutzen: er ist danach der jüngste
  assert.equal(backvorgaenge(() => B.testProduktText(kernMitMarke('grenze-0'), { slug: 'privat-de' })).gebacken, 0);
  // ein weiterer Text verdrängt den jetzt ältesten (grenze-1), nicht grenze-0
  B.testProduktText(kernMitMarke('grenze-neu'), { slug: 'privat-de' });
  assert.equal(backvorgaenge(() => B.testProduktText(kernMitMarke('grenze-0'), { slug: 'privat-de' })).gebacken, 0, 'der zuletzt genutzte Text wurde verdrängt');
  assert.equal(backvorgaenge(() => B.testProduktText(kernMitMarke('grenze-1'), { slug: 'privat-de' })).gebacken, 1, 'der am längsten ungenutzte Text lag noch im Zwischenspeicher');
});

test('[Zwischenspeicher] ein Backen, das wirft, hinterlässt keinen Eintrag', () => {
  B.zwischenspeicherLeeren();
  assert.throws(() => B.testProduktText(KERN, { slug: 'gibt-es-nicht' }), /unbekanntes Produkt/);
  assert.equal(backvorgaenge(() => B.testProduktText(KERN, { slug: 'privat-de' })).gebacken, 1);
});

test('[Zwischenspeicher] ladeKern(): zwei Aufrufe backen einmal und geben doch zwei getrennte Kerne', () => {
  const { ladeKern } = require('./load-kern.js');
  B.zwischenspeicherLeeren();
  const beide = backvorgaenge(() => [ladeKern(), ladeKern()]);
  assert.equal(beide.gebacken, 1);
  const [a, b] = beide.ergebnis;
  assert.equal(a.html, b.html);
  assert.notEqual(a.V, b.V);
  assert.notEqual(a.V.depotAnlegen, b.V.depotAnlegen, 'beide Kerne teilen dieselbe Funktion: der Kern lief nicht je Aufruf neu');
  a.V.setData({ marke: 'nur im ersten Kern' });
  assert.notDeepEqual(b.V.getData(), { marke: 'nur im ersten Kern' }, 'Zustand des ersten Kerns steht im zweiten');
});

test('[Zwischenspeicher] ladeKern({ blank: true }) und ein eigener Kern-Pfad backen nicht', () => {
  const { ladeKern } = require('./load-kern.js');
  B.zwischenspeicherLeeren();
  assert.equal(backvorgaenge(() => ladeKern({ blank: true })).gebacken, 0);
  assert.equal(backvorgaenge(() => ladeKern({ htmlPfad: path.join(REPO, 'vivodepot.html') })).gebacken, 0);
  assert.equal(backvorgaenge(() => ladeKern({ htmlPfad: path.join(REPO, 'vivodepot.html'), backen: true })).gebacken, 1);
});

/* ── Die zwei Schritte vor dem Backen: Fremdbibliotheken einsetzen, Ab-Werk-Listen füllen ── */
const EINSETZEN = require('../tools/lib/bibliotheken-einsetzen.js');
const LISTEN = require('../tools/lib/ab-werk-listen.js');
function vorbereitungen(fn) {
  const vorher = B.vorbereitungsZaehler();
  const ergebnis = fn();
  return { ergebnis, gerechnet: B.vorbereitungsZaehler() - vorher };
}
const beideSchritte = (text, wurzel) => B.listenFuellenGemerkt(B.mitBibliothekenGemerkt(text, wurzel), wurzel);
/* Ein Wegwerf-Stand mit genau den Dateien, die die zwei Schritte lesen. */
function wegwerfStand(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vorbereitet-'));
  try {
    fs.cpSync(path.join(REPO, 'bibliotheken'), path.join(dir, 'bibliotheken'), { recursive: true });
    // Which files these are the build itself says: the reader notes each path it is asked for.
    const lesen = (rel) => { gelesen.add(rel); return fs.existsSync(path.join(REPO, rel)) ? fs.readFileSync(path.join(REPO, rel), 'utf8') : null; };
    const gelesen = new Set([LISTEN.MODUL_REL]);
    EINSETZEN.kernMitBibliotheken(KERN, { holen: Object.assign((name) => lesen('bibliotheken/' + name + '.js'), { datei: lesen }) });
    for (const rel of gelesen) {
      if (!fs.existsSync(path.join(REPO, rel))) continue;
      fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
      fs.copyFileSync(path.join(REPO, rel), path.join(dir, rel));
    }
    return fn(dir);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const HINWEIS_ALT = /"fassung": "v1\.0\.\d+"/;
function hinweisAendern(dir) {
  const p = path.join(dir, EINSETZEN.HINWEIS_DATEI);
  const alt = fs.readFileSync(p, 'utf8');
  const neu = alt.replace(HINWEIS_ALT, '"fassung": "v1.0.99999"');
  assert.notEqual(neu, alt, 'Vorbedingung: der Vorlagen-Hinweis nennt eine Fassung');
  fs.writeFileSync(p, neu);
}

test('[Zwischenspeicher·Vorbereitung] die gemerkten Schritte liefern dieselben Bytes wie die des Baus, gerechnet wird je einmal', () => {
  B.zwischenspeicherLeeren();
  const soll = LISTEN.listenFuellen(EINSETZEN.kernMitBibliotheken(KERN));
  const erster = vorbereitungen(() => beideSchritte(KERN));
  // Ein eigenes Zeichenketten-Objekt gleichen Inhalts, wie es jedes neue Lesen der Datei liefert.
  const zweiter = vorbereitungen(() => beideSchritte(Buffer.from(KERN, 'utf8').toString('utf8')));
  assert.equal(erster.gerechnet, 2);
  assert.equal(zweiter.gerechnet, 0);
  assert.equal(erster.ergebnis, soll);
  assert.equal(zweiter.ergebnis, soll);
});

test('[Zwischenspeicher·Vorbereitung] ein veränderter Kern bekommt seinen veränderten Text, auch unter demselben Pfad', () => {
  const { ladeKern } = require('./load-kern.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kern-veraendert-'));
  try {
    const p = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(p, kernMitMarke('fassung-eins'));
    assert.ok(ladeKern({ htmlPfad: p }).html.includes('<!-- fassung-eins -->'));
    fs.writeFileSync(p, kernMitMarke('fassung-zwei'));
    const zwei = ladeKern({ htmlPfad: p }).html;
    assert.ok(zwei.includes('<!-- fassung-zwei -->') && !zwei.includes('<!-- fassung-eins -->'), 'der zweite Aufruf bekam den Text des ersten');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('[Zwischenspeicher·Vorbereitung] jede geänderte Datei zählt: Vorlagen-Hinweis, eine Bibliothek, das Listen-Modul', () => {
  wegwerfStand((dir) => {
    B.zwischenspeicherLeeren();
    const alt = beideSchritte(KERN, dir);
    hinweisAendern(dir);
    const neu = beideSchritte(KERN, dir);
    assert.notEqual(neu, alt);
    assert.ok(neu.includes('v1.0.99999'), 'der geänderte Vorlagen-Hinweis steht nicht im Text');
    // Eine Bibliothek mit anderen Bytes weist der Bau ab; ein Treffer im Speicher darf das nicht verdecken.
    const bibliothek = path.join(dir, 'bibliotheken', EINSETZEN.plaetze(KERN)[0].name + '.js');
    fs.appendFileSync(bibliothek, '\n');
    assert.throws(() => B.mitBibliothekenGemerkt(KERN, dir), /hat die Prüfsumme/);
  });
  wegwerfStand((dir) => {
    B.zwischenspeicherLeeren();
    beideSchritte(KERN, dir);
    fs.rmSync(path.join(dir, LISTEN.MODUL_REL));
    assert.throws(() => beideSchritte(KERN, dir), /fehlt; ohne die Listen entsteht kein Produkt/);
  });
});

test('[Rot-Beweis·Vorbereitung] ein Vergleich ohne die gelesenen Dateien liefert nach einer Änderung den alten Text', () => {
  const text = fs.readFileSync(BACKEN_PFAD, 'utf8');
  const ohneDateien = text.replace('return eintrag.gelesen.every(([pfad, inhalt]) => lesen(pfad) === inhalt);', 'return true;');
  assert.notEqual(ohneDateien, text, 'die Zeile, die die gelesenen Dateien vergleicht, steht nicht mehr so in der Datei');
  const m = new Module(BACKEN_PFAD, module);
  m.filename = BACKEN_PFAD;
  m.paths = Module._nodeModulePaths(path.dirname(BACKEN_PFAD));
  m._compile(ohneDateien, BACKEN_PFAD);
  wegwerfStand((dir) => {
    const alt = m.exports.mitBibliothekenGemerkt(KERN, dir);
    hinweisAendern(dir);
    assert.equal(m.exports.mitBibliothekenGemerkt(KERN, dir), alt, 'der veränderte Vergleich hat doch neu gerechnet; der Rot-Beweis misst nichts');
  });
});

test('[Rot-Beweis] ein Vergleich ohne die Modul-Inhalte liefert nach einer Moduländerung den alten Text', () => {
  // Dieselbe Datei, im Speicher verändert: die Inhalte der Moduldateien werden nicht mehr verglichen.
  const text = fs.readFileSync(BACKEN_PFAD, 'utf8');
  const ohneInhalte = text.replace('return eintrag.inhalte.every((inhalt, i) => inhalt === inhalte[i]);', 'return true;');
  assert.notEqual(ohneInhalte, text, 'die Zeile, die die Modul-Inhalte vergleicht, steht nicht mehr so in der Datei; der Rot-Beweis hätte nichts verändert');
  const m = new Module(BACKEN_PFAD, module);
  m.filename = BACKEN_PFAD;
  m.paths = Module._nodeModulePaths(path.dirname(BACKEN_PFAD));
  m._compile(ohneInhalte, BACKEN_PFAD);
  const Kaputt = m.exports;

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backen-rot-'));
  try {
    const pfad = sprachmodulKopie(dir, 'Depot', 'Depot');
    Kaputt.testProduktText(KERN, { slug: 'privat-de', textsatzDeModulPfad: pfad });
    sprachmodulKopie(dir, 'Depot', 'ZWISCHENSPEICHERPROBE');
    const vorher = Kaputt.backZaehler();
    const alt = Kaputt.testProduktText(KERN, { slug: 'privat-de', textsatzDeModulPfad: pfad });
    assert.equal(Kaputt.backZaehler() - vorher, 0, 'der veränderte Vergleich hat doch neu gebacken; der Rot-Beweis misst nichts');
    assert.ok(!alt.includes('ZWISCHENSPEICHERPROBE'), 'der veränderte Vergleich lieferte doch den neuen Text');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
