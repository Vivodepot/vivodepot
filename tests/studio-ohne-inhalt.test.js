'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════════════════════
   Studio ohne eingebaute Inhalte (Wagen 1, 13.12.2026)
   ───────────────────────────────────────────────────────────────────────────────────────────────
   Die Quelldatei vivodepot-studio.html trägt keine Beispiele, keine Fachlisten, keine Bausteingruppen und keine Feldnamen;
   die Region STUDIO-INHALTE ist leer. tools/lib/studio-fertigen.js setzt die Module ein (Auslieferung, Lader der Proben).
     1. Quelle: Region leer, die Inhaltskonstanten lesen aus STUDIO_INHALT, keine Beispielkachel im Markup (mit Rot-Beweis).
     2. Eine neue Sprache entsteht durch ein neues Beispielmodul, ohne Änderung an der Quelldatei.
     3. Englische Beispiele sind eigene, ohne deutsche Wörter.
     4. Ohne Module startet das Studio ohne Beispiele und ohne Fehler; die Auslieferung bricht ab (pflicht).
     5. Ein älteres Studio (ohne die Region) geht unverändert durch.
   ═══════════════════════════════════════════════════════════════════════════════════════════════ */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { ladeGenerator } = require('./load-generator.js');
const F = require('../tools/lib/studio-fertigen.js');
const { seiteFertigen } = require('../tools/lib/app-angaben.js');

const REPO = path.join(__dirname, '..');
const mitIcons = (t) => seiteFertigen(t, { toolsOrdner: path.join(REPO, 'tools'), datei: 'das Studio' });
const QUELLE = fs.readFileSync(path.join(REPO, 'vivodepot-studio.html'), 'utf8');
// Die Quelle mit eingesetzten Schemata und Register (beides auch ohne Module); hier geht es um die Region STUDIO-INHALTE.
const { kernMitBibliotheken } = require('../tools/lib/bibliotheken-einsetzen.js');
const { schriftEinsetzen } = require('../tools/studio-pdf-schrift-bauen.js');
const ohneInhalte = (t) => require('../tools/lib/csp-nach-bau.js').cspNachBau(require('../tools/lib/studio-register.js')
  .registerEinsetzen(require('../tools/lib/schemata-einsetzen.js').schemataEinsetzen(t)));
const OHNE_MODULE = ohneInhalte(schriftEinsetzen(F.mitStudioGrundstil(require('../tools/lib/ab-werk-listen.js').listenFuellen(kernMitBibliotheken(QUELLE)))));
// Konstanten, deren Inhalt aus den Modulen kommt (Name → Feld in STUDIO_INHALT).
const AUS_MODUL = Object.freeze({
  VD_CODE_LISTEN: 'codeListen', BEREICH_CODESYSTEME: 'bereichCodesysteme', STUDIO_ANZEIGENAMEN: 'anzeigenamen', STUDIO_GRUPPEN: 'gruppen',
  ANSCHRIFT_KENNUNGEN: 'anschriftKennungen', FREIWILLIGE_KENNUNGEN: 'freiwilligeKennungen', ASSISTENT_REGISTER: 'assistentRegister',
  ASSISTENT_MUSS: 'assistentMuss', ANF_AS_HINZU: 'anfrageHinzu', VORLAGE_AUSGABE_NACH_BEREICH: 'vorlageAusgabeNachBereich',
  BEITRAG_LIZENZTEXT: 'beitragLizenztext', BLATT_INSTRUMENTE: 'blattInstrumente', RECHTSRAUM_AUSWAHL: 'rechtsraumAuswahl', BLATT_OHNE_EINTRAG: 'blattOhneEintrag', ANF_AS_GRUNDLAGEN: 'anfrageGrundlagen',
});

/** Befunde in einem Studio-Quelltext: was nicht aus den Modulen kommt. */
function quelleBefunde(text) {
  const b = [];
  if (!F.regionLeer(text)) b.push('Region STUDIO-INHALTE nicht leer');
  for (const [name, feld] of Object.entries(AUS_MODUL)) {
    if (!new RegExp('^const ' + name + ' = Object\\.freeze\\(\\(?STUDIO_INHALT\\.' + feld + ' \\|\\| ', 'm').test(text)) b.push(name + ' nicht aus STUDIO_INHALT');
  }
  if (/^const (BEISPIEL_TEMPLATES|ASSISTENT_BEISPIELE|ANF_AS_BEISPIELE)\b/m.test(text)) b.push('Beispielkonstante im Code');
  const markup = text.slice(0, text.indexOf('<script>'));
  for (const m of markup.matchAll(/\sid="bsp-([a-z]+)"/g)) if (!/^(start|weitere)(-|$)/.test(m[1])) b.push('Beispielkachel im Markup: bsp-' + m[1]);
  return b;
}

test('1. Quelle: Region leer, Inhalte aus STUDIO_INHALT, keine Beispielkachel im Markup', () => {
  assert.deepEqual(quelleBefunde(QUELLE), []);
});

test('1. Rot-Beweis: ein eingesetztes Beispiel, eine feste Liste oder eine Kachel im Markup macht rot', () => {
  // Erfundenes Modul (weiter unten), damit der Rot-Beweis auch im öffentlichen Zuschnitt ohne Produktmodule trägt.
  const gefuellt = F.studioFertigen(QUELLE, { module: { inhalt: null, beispiele: { xx: erfundenesModul('xx', 'Zork') }, rechtsraeume: [] } });
  assert.ok(quelleBefunde(gefuellt).includes('Region STUDIO-INHALTE nicht leer'), 'gefertigte Fassung als Quelle wird erkannt');
  const feste = QUELLE.replace('const ASSISTENT_MUSS = Object.freeze(STUDIO_INHALT.assistentMuss || []);', "const ASSISTENT_MUSS = Object.freeze(['a']);");
  assert.ok(quelleBefunde(feste).includes('ASSISTENT_MUSS nicht aus STUDIO_INHALT'));
  const bsp = QUELLE.replace('function beispielVorlagen()', 'const BEISPIEL_TEMPLATES = Object.freeze({ x: {} });\nfunction beispielVorlagen()');
  assert.ok(quelleBefunde(bsp).includes('Beispielkonstante im Code'));
  const kachel = QUELLE.replace('<div class="kacheln kacheln-beispiel" id="bsp-start"></div>', '<div class="kacheln kacheln-beispiel" id="bsp-start"><button id="bsp-erfunden"></button></div>');
  assert.ok(quelleBefunde(kachel).includes('Beispielkachel im Markup: bsp-erfunden'));
});

// Ein erfundenes Beispielmodul (öffentlich lauffähig: kein Wortlaut aus einem Produktmodul).
function erfundenesModul(sprache, wort) {
  return { modulTyp: 'studioBeispiele', sprache, moduleVersion: 1, anbieterId: 'probe',
    vorlagen: { probe: { ort: 'start', kachelTitel: wort + ' A', titel: wort + ' B', kachelText: wort + ' C', symbol: { d: 'M1 1h2' },
      felder: [{ feldname: wort + ' D', feldtyp: 'text', pflicht: true, bereich: 'identity', gruppe: wort + ' E' }] } },
    assistent: { andere: { titel: wort + ' F', fragen: [{ frage: wort + ' G' }] } },
    anfrage: { kontakt: { titel: wort + ' H', zweck: wort + ' I', felder: [] } } };
}

test('2. Neue Sprache: ein drittes Beispielmodul ergibt Beispiele in dieser Sprache, die Quelle bleibt gleich', () => {
  const module = { inhalt: null, beispiele: { xx: erfundenesModul('xx', 'Zork') }, rechtsraeume: [] };
  const gefertigt = F.studioFertigen(QUELLE, { module });
  assert.equal(F.studioFertigen(QUELLE, { module }), gefertigt, 'gleiche Module, gleiche Bytes');
  const g = ladeGenerator({ html: gefertigt });
  vm.runInContext('LANG = "xx"', g.sandbox);
  assert.deepEqual(vm.runInContext('JSON.stringify(Object.keys(beispielVorlagen()))', g.sandbox), '["probe"]');
  assert.equal(vm.runInContext('beispielKachelText("probe")', g.sandbox), 'Zork C');
  assert.equal(vm.runInContext('assistentBeispiele().andere.titel', g.sandbox), 'Zork F');
  vm.runInContext('LANG = "de"', g.sandbox);
  assert.equal(vm.runInContext('Object.keys(beispielVorlagen()).length', g.sandbox), 0, 'keine Sprache leiht sich die Beispiele einer anderen');
  // Außerhalb der Region, der Schemata und des Registers ändert die Fertigung nur die CSP-Hashes und setzt die Icons der App-Angaben ein.
  const ohneRegion = (t) => t.slice(0, t.indexOf(F.BEGIN)) + t.slice(t.indexOf(F.ENDE));
  const ohneCsp = (t) => t.replace(/'sha256-[^']*'/g, '');
  assert.equal(ohneCsp(ohneRegion(gefertigt)), ohneCsp(ohneRegion(mitIcons(OHNE_MODULE))));
});

test('3. Englisch: eigene Beispiele ohne deutsche Wörter', () => {
  const m = F.moduleLesen(path.join(REPO, 'tools'));
  if (!m.beispiele.en || !m.beispiele.de) return;   // öffentlicher Zuschnitt: die Beispielmodule bleiben drinnen
  const texte = (o, aus = []) => { if (typeof o === 'string') aus.push(o); else if (o && typeof o === 'object') Object.entries(o).forEach(([k, v]) => { if (k !== 'symbol' && k !== 'reg' && k !== 'code' && k !== 'bereich' && k !== 'feldtyp' && k !== 'ort') texte(v, aus); }); return aus; };
  const en = texte({ v: m.beispiele.en.vorlagen, a: m.beispiele.en.assistent, f: m.beispiele.en.anfrage });
  const de = new Set(texte({ v: m.beispiele.de.vorlagen, a: m.beispiele.de.assistent, f: m.beispiele.de.anfrage }).filter((s) => /[A-Za-zÄÖÜäöüß]/.test(s)));
  assert.ok(en.length > 50);
  assert.deepEqual(en.filter((s) => /[ÄÖÜäöüß]/.test(s)), [], 'keine Umlaute');
  // Kurzkennungen der Angaben (vorname, anschrift …) sind keine Texte; „Person“ ist in beiden Sprachen dasselbe Wort.
  const keinText = new Set(Object.keys((m.inhalt && m.inhalt.assistentRegister) || {}).concat(['anschrift', 'Person']));
  assert.deepEqual(en.filter((s) => de.has(s) && !keinText.has(s)), [], 'kein Text wortgleich mit dem deutschen Modul');
  const titel = Object.values(m.beispiele.en.assistent).map((b) => b.titel);
  assert.equal(new Set(titel).size, titel.length, 'jedes einfache Beispiel hat seinen eigenen Titel');
});

test('4. Ohne Module: das Studio startet ohne Beispiele und ohne Fehler; die Auslieferung bricht ab', () => {
  const leer = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-studio-ohne-module-'));
  process.once('exit', () => fs.rmSync(leer, { recursive: true, force: true }));
  assert.equal(F.studioFertigen(QUELLE, { modulOrdner: leer }), ohneInhalte(kernMitBibliotheken(QUELLE)), 'ohne Module auch kein Grundstil und keine PDF-Schrift');
  assert.throws(() => F.studioFertigen(QUELLE, { modulOrdner: leer, pflicht: true }), /ohne Schutz-CSS nicht hinaus/);
  assert.throws(() => F.studioFertigen(QUELLE, { modulOrdner: leer, oberflaecheOrdner: path.join(REPO, 'tools'), pflicht: true }), /studio-inhalt-modul\.json fehlt/);
  const g = ladeGenerator({ html: QUELLE, modulOrdner: leer });
  assert.equal(vm.runInContext('JSON.stringify([Object.keys(beispielVorlagen()).length, Object.keys(VD_CODE_LISTEN).length, STUDIO_GRUPPEN.length])', g.sandbox), '[0,0,0]');
  vm.runInContext('beispielKachelnBauen(); spracheWaehlen("en")', g.sandbox);
});

test('5. Ein älteres Studio ohne die Region geht unverändert durch', () => {
  // Ein älteres Studio trägt seine Icons noch selbst.
  const voll = mitIcons(OHNE_MODULE);
  const alt = voll.slice(0, voll.indexOf(F.BEGIN)) + voll.slice(voll.indexOf(F.ENDE) + F.ENDE.length);
  assert.equal(F.studioFertigen(alt, { pflicht: true }), alt);
});
