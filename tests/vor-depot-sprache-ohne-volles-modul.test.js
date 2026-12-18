'use strict';
/* ═════════════════════════════════════════════════════════════════
   Befund VOR-DEPOT-SPRACHE-OHNE-VOLLES-MODUL (14.12.2026, HOCH).
   Im deutschen Produkt schaltet die Person vor dem Depot auf Englisch. Die Schirme vor dem Depot sprechen dann Englisch, das
   Produkt trägt aber nur das deutsche Modul voll (Wächter 2, U2-ADR-428). Ein angelegtes Depot wurde still deutsch.
   Jetzt sagt der Willkommensschirm in der gewählten Sprache, womit ein Depot in dieser Sprache angelegt wird, und führt zur
   Adresse der Marke. Der Text steht im Angebot vor dem Depot (Modul), der Kern trägt nur den Mechanismus. Für eine Sprache,
   die als signiertes Modul kommt (Entscheid 21.10.2026), sagt derselbe Text ihres Angebots, wie das Modul eingelassen wird.
   ROT-BEWEIS (14.12.2026, g3-Kopf 6f075f838 ohne diesen Wagen): vorDepotSpracheOhneModulHTML fehlt, jede Probe unten fällt.
   ═════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { produktHtml, kernAus } = require('./produkt-html-erzeugen.js');
const { SPRACHANGEBOT_EN_PFAD } = require('../tools/lib/vier-produkte.js');

const EN_ANGEBOT = JSON.parse(fs.readFileSync(SPRACHANGEBOT_EN_PFAD, 'utf8'));
const SATZ = 'strings:vorDepotSpracheOhneModul.text';
const LINK = 'strings:vorDepotSpracheOhneModulLink.text';

function kernMitAngebot(angebot) {
  const roh = fs.readFileSync(produktHtml('privat-de'), 'utf8');
  const html = roh.replace(/(\/\* AB_WERK_SPRACHANGEBOT_QUELLEN:BEGIN \*\/\s*const AB_WERK_SPRACHANGEBOT_QUELLEN = (?:Object\.freeze\()?\[)/,
    (_, a) => a + JSON.stringify(angebot) + ',');
  assert.notEqual(html, roh, 'Vorbedingung: das Angebot steht in der Region');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'vor-depot-ohne-modul-'));
  try {
    const pfad = path.join(ordner, 'vivodepot.html');
    fs.writeFileSync(pfad, html);
    return kernAus(pfad);
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
}

test('[Vor-Depot·ohne Modul] das englische Angebot trägt Satz und Verweis, das deutsche Modul dieselben Kennungen', () => {
  for (const k of [SATZ, LINK]) assert.equal(typeof EN_ANGEBOT.texte[k], 'string', 'Angebot en: ' + k);
  assert.match(EN_ANGEBOT.texte[LINK], /\{adresse\}/);
  const de = require('../tools/lib/textsatz-de-quelle.js').deTexte();
  for (const k of [SATZ, LINK]) assert.equal(typeof de[k], 'string', 'Modul de: ' + k);
});

test('[Vor-Depot·ohne Modul] deutsches Produkt, auf Englisch geschaltet: der Schirm sagt es auf Englisch und führt zur Adresse der Marke', () => {
  const { V } = kernAus(produktHtml('privat-de'));
  assert.equal(V.vorDepotSpracheOhneModulHTML(), '', 'nicht umgeschaltet: kein Hinweis');
  V.vorDepotSpracheUmschalten('en');
  assert.deepEqual([...V.textsatzVolleSprachen()], ['de'], 'Vorbedingung: Englisch ist hier nicht voll');
  const html = V.vorDepotSpracheOhneModulHTML();
  const marke = (s) => s.replace(/\{marke\}/g, 'Vivodepot');   // die Marke des Produkts, aufgelöst wie in vorDepotText
  assert.ok(html.includes(V.escapeHTML(marke(EN_ANGEBOT.texte[SATZ]))), 'der englische Satz aus dem Angebot');
  assert.ok(html.includes(V.escapeHTML(marke(EN_ANGEBOT.texte[LINK]).replace('{adresse}', 'vivodepot.de'))), 'der Verweis mit dem Host der Marke');
  assert.match(html, /id="w-sprache-fassung"/);
  V.vorDepotSpracheUmschalten('de');
  assert.equal(V.vorDepotSpracheOhneModulHTML(), '', 'zurück auf Deutsch: kein Hinweis');
});

test('[Vor-Depot·ohne Modul] englisches Produkt: Englisch ist voll, kein Hinweis', () => {
  const { V } = kernAus(produktHtml('privat-en'));
  assert.equal(V.vorDepotSpracheOhneModulHTML(), '');
});

test('[Vor-Depot·ohne Modul] dieselbe Mechanik für ein weiteres Angebot: der Text kommt aus dessen Modul', () => {
  const fr = Object.assign({}, EN_ANGEBOT, {
    sprache: 'fr',
    texte: Object.assign({}, EN_ANGEBOT.texte, { [SATZ]: 'Pour un dépôt en français, importez le module de langue.', [LINK]: 'Module sur {adresse}' }),
    regeln: Object.assign({}, EN_ANGEBOT.regeln || {}, { sprachkennung: 'fr-FR' }),
  });
  const { V } = kernMitAngebot(fr);
  V.vorDepotSpracheUmschalten('fr');
  const html = V.vorDepotSpracheOhneModulHTML();
  assert.ok(html.includes(V.escapeHTML('Pour un dépôt en français, importez le module de langue.')));
  assert.ok(html.includes('Module sur vivodepot.de'));
});

test('[Vor-Depot·ohne Modul] der Willkommensschirm setzt den Hinweis über die Knöpfe und verdrahtet den Verweis', () => {
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const start = kern.indexOf('function renderWelcome(');
  const ende = kern.indexOf('\nfunction ', start + 10);
  const koerper = kern.slice(start, ende);
  const hinweis = koerper.indexOf('vorDepotSpracheOhneModulHTML()');
  assert.ok(hinweis > 0, 'renderWelcome ruft den Hinweis');
  assert.ok(hinweis < koerper.indexOf('id="w-anlegen"'), 'der Hinweis steht vor dem Anlegen-Knopf');
  assert.match(koerper, /'w-sprache-fassung'[^\n]*_aktualisierungsSeiteOeffnen/);
});
